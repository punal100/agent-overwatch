// v1.3.11 Slice 4: runtime accelerator proof gate (config/wakeup/format) and
// launch-successor-before-settle session-record/evaluateSessionHealth/wakeup wiring.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_HARNESS_CONFIG,
  HarnessConfigError,
  cleanGitEnv,
  loadHarnessConfig,
  validateHarnessConfig,
} from "../harness/tools/harness-config.mjs";
import { detectUnknownConfigKeys } from "../harness/tools/control-plane.mjs";
import {
  SESSION_RECORD_HELP,
  buildRuntimeProofReport,
  collectWakeup,
  evaluateSessionHealth,
  formatWakeup,
  readSessionState,
  recordSessionState,
  redactValue,
} from "../harness/tools/overwatch.mjs";
import { SUBCOMMAND_HELP } from "../harness/tools/cli-ux.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };
const NOW_MS = Date.parse("2026-12-18T12:00:00.000Z");
const PROOF_REL = ".cache/overwatch-runtime-proof.json";

function withTemp(prefix, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const cleanup = () => fs.rmSync(dir, RM_OPTS);
  let result;
  try {
    result = fn(dir);
  } catch (err) {
    cleanup();
    throw err;
  }
  if (result && typeof result.then === "function") return result.finally(cleanup);
  cleanup();
  return result;
}

function writeFile(root, rel, content) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
  return full;
}

function writeJson(root, rel, value) {
  return writeFile(root, rel, `${JSON.stringify(value, null, 2)}\n`);
}

function readRepoFile(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
}

function runNode(args, { cwd = REPO_ROOT } = {}) {
  return spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    timeout: 180000,
    windowsHide: true,
    env: process.env,
  });
}

function runGit(cwd, args) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
    env: cleanGitEnv(),
  });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  return res.stdout.trim();
}

function tempGitRepo(parent, name = "repo") {
  const repo = path.join(parent, name);
  fs.mkdirSync(repo, { recursive: true });
  runGit(repo, ["init", "-q"]);
  runGit(repo, ["config", "core.autocrlf", "false"]);
  runGit(repo, ["config", "user.email", "tests@example.com"]);
  runGit(repo, ["config", "user.name", "v1311 Test"]);
  writeFile(repo, "README.md", "# fixture repo\n");
  runGit(repo, ["add", "-A"]);
  runGit(repo, ["commit", "-q", "-m", "chore: fixture"]);
  return repo;
}

function proofConfig(overrides = {}) {
  return { ...structuredClone(DEFAULT_HARNESS_CONFIG.runtimeProof), ...overrides };
}

function proofEntry(overrides = {}) {
  return {
    checkedAt: new Date(NOW_MS - 5 * 60000).toISOString(),
    device: "Synthetic Accelerator 1",
    runtimes: { gpu: true, cuda: true, trt: true },
    gpuUtilizationPercent: 42,
    cpuFallback: false,
    ...overrides,
  };
}

function writeProof(repo, hosts, { schemaVersion = 1, rel = PROOF_REL } = {}) {
  return writeJson(repo, rel, { schemaVersion, hosts });
}

function parseCliJson(res) {
  for (const stream of [res.stdout, res.stderr]) {
    const text = String(stream || "").trim();
    if (!text) continue;
    try {
      return JSON.parse(text);
    } catch {
      const lines = text.split(/\r?\n/).filter(Boolean);
      for (let index = lines.length - 1; index >= 0; index -= 1) {
        try {
          return JSON.parse(lines[index]);
        } catch {
          // continue scanning earlier lines
        }
      }
    }
  }
  return null;
}

test("v1.3.11 runtimeProof config: locked defaults, template parity, fail-closed validation, deep merge, and unknown keys", () => {
  const expectedDefault = {
    enabled: false,
    hosts: [],
    requireAccelerator: false,
    requiredRuntimes: [],
    minGpuUtilizationPercent: 0,
    proofPath: ".cache/overwatch-runtime-proof.json",
    maxProofAgeHours: 24,
  };
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.runtimeProof, expectedDefault);
  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(example.runtimeProof, expectedDefault);
  validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));
  assert.deepEqual(detectUnknownConfigKeys(DEFAULT_HARNESS_CONFIG), { ok: true, unknownKeys: [] });

  const unknown = detectUnknownConfigKeys({ runtimeProof: { proofPaths: "x" } });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.unknownKeys.length, 1);
  assert.equal(unknown.unknownKeys[0].path, "runtimeProof.proofPaths");
  assert.equal(unknown.unknownKeys[0].suggestion, "proofPath");

  const partial = structuredClone(DEFAULT_HARNESS_CONFIG);
  partial.runtimeProof = { enabled: false };
  validateHarnessConfig(partial);

  const invalidPatches = [
    null,
    "yes",
    [],
    { enabled: "yes" },
    { requireAccelerator: 1 },
    { hosts: "compute-a" },
    { hosts: [""] },
    { hosts: ["  padded  "] },
    { hosts: [42] },
    { requiredRuntimes: "gpu" },
    { requiredRuntimes: [""] },
    { requiredRuntimes: [1] },
    { minGpuUtilizationPercent: -1 },
    { minGpuUtilizationPercent: 101 },
    { minGpuUtilizationPercent: Number.NaN },
    { minGpuUtilizationPercent: Infinity },
    { minGpuUtilizationPercent: "1" },
    { maxProofAgeHours: 0 },
    { maxProofAgeHours: -2 },
    { maxProofAgeHours: Number.NaN },
    { maxProofAgeHours: Infinity },
    { maxProofAgeHours: "24" },
    { proofPath: "" },
    { proofPath: "  " },
    { proofPath: "/tmp/proof.json" },
    { proofPath: "C:" + "\\proof.json" },
    { proofPath: "../proof.json" },
    { proofPath: "cache/../../proof.json" },
    { proofPath: "cache\\..\\..\\proof.json" },
    { proofPath: "cache/\u0000proof.json" },
    { proofPath: "cache/file:ads.json" },
  ];
  for (const patch of invalidPatches) {
    const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
    cfg.runtimeProof = patch;
    assert.throws(
      () => validateHarnessConfig(cfg),
      (err) => err instanceof HarnessConfigError
        && err.code === "INVALID_HARNESS_CONFIG"
        && /runtimeProof/.test(err.message),
      JSON.stringify(patch),
    );
  }

  const validEdge = structuredClone(DEFAULT_HARNESS_CONFIG);
  validEdge.runtimeProof = {
    ...expectedDefault,
    enabled: false,
    hosts: ["compute-a", "compute-b"],
    minGpuUtilizationPercent: 0,
    maxProofAgeHours: 0.5,
    proofPath: "cache\\runtime-proof.json",
  };
  validateHarnessConfig(validEdge);

  withTemp("v1311-runtime-config-", (dir) => {
    const repo = path.join(dir, "repo");
    writeJson(repo, ".agent-harness.json", {
      runtimeProof: {
        hosts: ["compute-a"],
        minGpuUtilizationPercent: 5,
        requiredRuntimes: ["gpu", "cuda"],
      },
    });
    const merged = loadHarnessConfig(repo);
    assert.deepEqual(merged.runtimeProof, {
      ...expectedDefault,
      hosts: ["compute-a"],
      requiredRuntimes: ["gpu", "cuda"],
      minGpuUtilizationPercent: 5,
    });
  });
});

test("v1.3.11 buildRuntimeProofReport: disabled or empty hosts are skipped cleanly", () => {
  withTemp("v1311-runtime-skip-", (dir) => {
    const repo = path.join(dir, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const skipped = buildRuntimeProofReport(repo, { runtimeProof: proofConfig(), nowMs: NOW_MS });
    assert.deepEqual(skipped, {
      enabled: false,
      configured: false,
      declaredHosts: [],
      hosts: [],
      status: "not-configured",
      ok: true,
      warnings: [],
      checks: [],
    });
    const defaulted = buildRuntimeProofReport(repo, { nowMs: NOW_MS });
    assert.equal(defaulted.enabled, false);
    assert.equal(defaulted.configured, false);
    assert.equal(defaulted.status, "not-configured");
    assert.equal(defaulted.ok, true);
    assert.deepEqual(defaulted.warnings, []);
    assert.deepEqual(defaulted.checks, []);
    const disabled = buildRuntimeProofReport(repo, {
      runtimeProof: proofConfig({ enabled: false, hosts: ["compute-a"] }),
      nowMs: NOW_MS,
    });
    assert.deepEqual(disabled, {
      enabled: false,
      configured: false,
      declaredHosts: ["compute-a"],
      hosts: [],
      status: "not-configured",
      ok: true,
      warnings: [],
      checks: [],
    });
  });
});

test("v1.3.11 buildRuntimeProofReport: good proof across declared hosts passes, with freshness tolerance", () => {
  withTemp("v1311-runtime-good-", (dir) => {
    const repo = path.join(dir, "repo");
    fs.mkdirSync(repo, { recursive: true });
    writeProof(repo, {
      "compute-a": proofEntry(),
      "compute-b": proofEntry({ checkedAt: new Date(NOW_MS - 23 * 3600000).toISOString() }),
    });
    const cfg = proofConfig({ enabled: true, hosts: ["compute-a", "compute-b"] });
    const report = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(report.enabled, true);
    assert.equal(report.configured, true);
    assert.deepEqual(report.declaredHosts, ["compute-a", "compute-b"]);
    assert.equal(report.proofPath, PROOF_REL);
    assert.equal(report.status, "pass");
    assert.equal(report.ok, true);
    assert.deepEqual(report.warnings, []);
    assert.deepEqual(report.checks.map((check) => [check.host, check.ok, check.problems]), [
      ["compute-a", true, []],
      ["compute-b", true, []],
    ]);

    const tolerance = buildRuntimeProofReport(repo, {
      runtimeProof: proofConfig({ enabled: true, hosts: ["compute-a"] }),
      nowMs: NOW_MS - 5 * 60000 - 6 * 60000,
    });
    assert.equal(tolerance.ok, false);
    assert.deepEqual(tolerance.warnings, ["RUNTIME_PROOF_STALE"]);

    writeProof(repo, {
      "compute-a": proofEntry({ checkedAt: new Date(NOW_MS + 2 * 60000).toISOString() }),
    });
    const nearFuture = buildRuntimeProofReport(repo, {
      runtimeProof: proofConfig({ enabled: true, hosts: ["compute-a"] }),
      nowMs: NOW_MS,
    });
    assert.equal(nearFuture.ok, true);
  });
});

test("v1.3.11 buildRuntimeProofReport: missing, invalid, missing-host, local-only, stale, future, unlinked, idle, and CPU fallback fail closed", () => {
  withTemp("v1311-runtime-fail-", (dir) => {
    const repo = path.join(dir, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const cfg = proofConfig({
      enabled: true,
      hosts: ["compute-a"],
      requireAccelerator: true,
      requiredRuntimes: ["gpu", "cuda", "trt"],
      minGpuUtilizationPercent: 1,
    });

    const missing = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(missing.status, "fail");
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.warnings, ["RUNTIME_PROOF_MISSING"]);
    assert.equal(missing.checks.length, 1);
    assert.equal(missing.checks[0].host, "compute-a");
    assert.equal(missing.checks[0].ok, false);
    assert.equal(missing.checks[0].problems[0].code, "RUNTIME_PROOF_MISSING");

    writeFile(repo, PROOF_REL, "{ malformed\n");
    const malformed = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(malformed.ok, false);
    assert.deepEqual(malformed.warnings, ["RUNTIME_PROOF_INVALID"]);
    assert.equal(malformed.checks[0].problems[0].code, "RUNTIME_PROOF_INVALID");

    writeProof(repo, { "compute-a": proofEntry() }, { schemaVersion: 2 });
    const wrongSchema = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(wrongSchema.ok, false);
    assert.deepEqual(wrongSchema.warnings, ["RUNTIME_PROOF_INVALID"]);

    writeJson(repo, PROOF_REL, { schemaVersion: 1, hosts: [] });
    const hostsArray = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(hostsArray.ok, false);
    assert.deepEqual(hostsArray.warnings, ["RUNTIME_PROOF_INVALID"]);

    fs.rmSync(path.join(repo, PROOF_REL));
    fs.mkdirSync(path.join(repo, PROOF_REL), { recursive: true });
    const directoryProof = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(directoryProof.ok, false);
    assert.deepEqual(directoryProof.warnings, ["RUNTIME_PROOF_INVALID"]);
    fs.rmSync(path.join(repo, PROOF_REL), { recursive: true, force: true });

    const escapedPath = buildRuntimeProofReport(repo, {
      runtimeProof: proofConfig({ enabled: true, hosts: ["compute-a"], proofPath: "../outside-proof.json" }),
      nowMs: NOW_MS,
    });
    assert.equal(escapedPath.ok, false);
    assert.deepEqual(escapedPath.warnings, ["RUNTIME_PROOF_INVALID"]);

    const twoHostsCfg = proofConfig({ enabled: true, hosts: ["compute-a", "compute-b"] });
    writeProof(repo, { local: proofEntry() });
    const localOnly = buildRuntimeProofReport(repo, { runtimeProof: twoHostsCfg, nowMs: NOW_MS });
    assert.equal(localOnly.ok, false);
    assert.deepEqual(localOnly.warnings, ["RUNTIME_PROOF_MISSING_HOST"]);
    assert.deepEqual(localOnly.checks.map((check) => check.host), ["compute-a", "compute-b"]);
    assert.ok(localOnly.checks.every((check) => check.problems[0].code === "RUNTIME_PROOF_MISSING_HOST"));

    writeProof(repo, { "compute-a": proofEntry({ checkedAt: new Date(NOW_MS - 25 * 3600000).toISOString() }) });
    const stale = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(stale.ok, false);
    assert.deepEqual(stale.warnings, ["RUNTIME_PROOF_STALE"]);

    writeProof(repo, { "compute-a": proofEntry({ checkedAt: new Date(NOW_MS + 10 * 60000).toISOString() }) });
    const future = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(future.ok, false);
    assert.deepEqual(future.warnings, ["RUNTIME_PROOF_STALE"]);

    writeProof(repo, { "compute-a": proofEntry({ checkedAt: "not-a-timestamp" }) });
    const badStamp = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(badStamp.ok, false);
    assert.deepEqual(badStamp.warnings, ["RUNTIME_PROOF_STALE"]);

    writeProof(repo, { "compute-a": proofEntry({ runtimes: { gpu: true, cuda: false, trt: true } }) });
    const unlinked = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(unlinked.ok, false);
    assert.deepEqual(unlinked.warnings, ["RUNTIME_ACCELERATOR_UNLINKED"]);
    assert.match(unlinked.checks[0].problems[0].message, /cuda/);

    writeProof(repo, { "compute-a": proofEntry({ gpuUtilizationPercent: 0 }) });
    const zeroIdle = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(zeroIdle.ok, false);
    assert.deepEqual(zeroIdle.warnings, ["RUNTIME_GPU_IDLE"]);

    writeProof(repo, { "compute-a": proofEntry({ gpuUtilizationPercent: 4 }) });
    const minIdle = buildRuntimeProofReport(repo, {
      runtimeProof: proofConfig({
        enabled: true,
        hosts: ["compute-a"],
        requireAccelerator: true,
        requiredRuntimes: ["gpu", "cuda", "trt"],
        minGpuUtilizationPercent: 5,
      }),
      nowMs: NOW_MS,
    });
    assert.equal(minIdle.ok, false);
    assert.deepEqual(minIdle.warnings, ["RUNTIME_GPU_IDLE"]);

    writeProof(repo, { "compute-a": proofEntry({ cpuFallback: true }) });
    const cpuFallback = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(cpuFallback.ok, false);
    assert.deepEqual(cpuFallback.warnings, ["RUNTIME_CPU_FALLBACK"]);

    writeProof(repo, { "compute-a": proofEntry({ device: "  " }) });
    const emptyDevice = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(emptyDevice.ok, false);
    assert.deepEqual(emptyDevice.warnings, ["RUNTIME_CPU_FALLBACK"]);

    writeProof(repo, {
      "compute-a": proofEntry({
        device: "",
        cpuFallback: true,
        runtimes: { gpu: true, cuda: false },
        gpuUtilizationPercent: 0,
      }),
    });
    const combined = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(combined.ok, false);
    assert.deepEqual(
      [...new Set(combined.warnings)].sort(),
      ["RUNTIME_ACCELERATOR_UNLINKED", "RUNTIME_CPU_FALLBACK", "RUNTIME_GPU_IDLE"],
    );
    assert.deepEqual(
      [...new Set(combined.checks[0].problems.map((problem) => problem.code))].sort(),
      ["RUNTIME_ACCELERATOR_UNLINKED", "RUNTIME_CPU_FALLBACK", "RUNTIME_GPU_IDLE"],
    );
  });
});

test("v1.4.0 runtimeProof enforces generic declared capabilities and requires accelerator checks only when declared", () => {
  withTemp("v1311-runtime-generic-", (dir) => {
    const repo = path.join(dir, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const checkedAt = new Date(NOW_MS - 5 * 60000).toISOString();
    writeJson(repo, PROOF_REL, {
      schemaVersion: 1,
      hosts: {
        "node-host": {
          checkedAt,
          runtimes: { node: true, docker: true },
        },
      },
    });
    const cfg = proofConfig({ enabled: true, hosts: ["node-host"], requiredRuntimes: ["node", "docker"] });
    const passed = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(passed.status, "pass");
    assert.equal(passed.ok, true);
    assert.deepEqual(passed.warnings, []);
    assert.deepEqual(passed.checks.map((check) => [check.host, check.ok, check.problems]), [["node-host", true, []]]);

    writeJson(repo, PROOF_REL, {
      schemaVersion: 1,
      hosts: {
        "node-host": {
          checkedAt,
          runtimes: { node: true, docker: false },
        },
      },
    });
    const missing = buildRuntimeProofReport(repo, { runtimeProof: cfg, nowMs: NOW_MS });
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.warnings, ["RUNTIME_ACCELERATOR_UNLINKED"]);
    assert.match(missing.checks[0].problems[0].message, /docker/);

    // declared "gpu" capability triggers accelerator checks even when requireAccelerator is false
    writeJson(repo, PROOF_REL, {
      schemaVersion: 1,
      hosts: {
        "node-host": {
          checkedAt,
          device: "Synthetic Device 1",
          runtimes: { gpu: true },
          gpuUtilizationPercent: 0,
          cpuFallback: true,
        },
      },
    });
    const gpu = buildRuntimeProofReport(repo, {
      runtimeProof: proofConfig({ enabled: true, hosts: ["node-host"], requiredRuntimes: ["gpu"] }),
      nowMs: NOW_MS,
    });
    assert.equal(gpu.ok, false);
    assert.deepEqual([...new Set(gpu.warnings)].sort(), ["RUNTIME_CPU_FALLBACK", "RUNTIME_GPU_IDLE"]);
  });
});

test("v1.3.11 wakeup runtimeProof wiring: skipped clean, good pass, and fail-closed critical even without --strict", async () => {
  await withTemp("v1311-runtime-wakeup-", async (dir) => {
    const repo = tempGitRepo(dir, "repo");
    writeJson(repo, ".agent-harness.json", {
      cockpit: "t3",
      t3: { mode: "mcp" },
      minSystemFreeGiB: 0.001,
      runtimeProof: { enabled: true, hosts: [] },
    });
    runGit(repo, ["add", "-A"]);
    runGit(repo, ["commit", "-q", "-m", "chore: config"]);

    const skipped = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: NOW_MS });
    assert.equal(skipped.runtimeProof.status, "not-configured");
    assert.equal(skipped.runtimeProof.ok, true);
    assert.equal(skipped.warnings.some((code) => code.startsWith("RUNTIME_")), false);
    assert.equal(skipped.critical.some((code) => code.startsWith("RUNTIME_")), false);
    assert.equal(skipped.ok, true);
    const skippedText = formatWakeup(skipped);
    assert.match(skippedText, /Runtime Proof: not-configured hosts=none/);

    writeJson(repo, ".agent-harness.json", {
      cockpit: "t3",
      t3: { mode: "mcp" },
      minSystemFreeGiB: 0.001,
      runtimeProof: { enabled: true, hosts: ["compute-a"], requireAccelerator: true },
    });
    writeJson(repo, PROOF_REL, {
      schemaVersion: 1,
      hosts: { "compute-a": proofEntry({ checkedAt: new Date().toISOString() }) },
    });
    const good = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: Date.now() });
    assert.equal(good.runtimeProof.status, "pass");
    assert.equal(good.runtimeProof.ok, true);
    assert.equal(good.warnings.some((code) => code.startsWith("RUNTIME_")), false);
    assert.equal(good.critical.some((code) => code.startsWith("RUNTIME_")), false);
    assert.equal(good.ok, true);
    const goodText = formatWakeup(good);
    assert.match(goodText, /Runtime Proof: pass hosts=compute-a proof=\.cache\/overwatch-runtime-proof\.json/);
    const redacted = redactValue(good, { repoRoot: repo });
    const redactedText = formatWakeup(redacted);
    assert.match(redactedText, /Runtime Proof: pass hosts=compute-a proof=\.cache\/overwatch-runtime-proof\.json/);
    assert.equal(redactedText.includes(repo), false);

    fs.rmSync(path.join(repo, PROOF_REL));
    const missing = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: NOW_MS });
    assert.equal(missing.runtimeProof.status, "fail");
    assert.equal(missing.runtimeProof.ok, false);
    assert.deepEqual(missing.runtimeProof.warnings, ["RUNTIME_PROOF_MISSING"]);
    assert.equal(missing.warnings.includes("RUNTIME_PROOF_MISSING"), true);
    assert.equal(missing.critical.includes("RUNTIME_PROOF_MISSING"), true);
    assert.equal(missing.ok, false);
    const missingText = formatWakeup(missing);
    assert.match(missingText, /Runtime Proof: fail hosts=compute-a proof=\.cache\/overwatch-runtime-proof\.json codes=RUNTIME_PROOF_MISSING/);

    writeJson(repo, PROOF_REL, {
      schemaVersion: 1,
      hosts: { "compute-a": proofEntry({ cpuFallback: true, gpuUtilizationPercent: 0, checkedAt: new Date().toISOString() }) },
    });
    const strictFail = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true }, { nowMs: Date.now() });
    assert.equal(strictFail.runtimeProof.ok, false);
    assert.equal(strictFail.critical.includes("RUNTIME_CPU_FALLBACK"), true);
    assert.equal(strictFail.critical.includes("RUNTIME_GPU_IDLE"), true);
    assert.equal(strictFail.ok, false);
    assert.ok(strictFail.warnings.filter((code) => code === "RUNTIME_CPU_FALLBACK").length <= 1);
  });
});

function sessionFixture(overrides = {}) {
  return {
    startedAt: new Date(NOW_MS - 10 * 60000).toISOString(),
    updatedAt: new Date(NOW_MS - 1 * 60000).toISOString(),
    runCount: 0,
    itemCount: 0,
    activeWorkers: 2,
    activeVerifiers: 1,
    workerIdleMin: {},
    backlogOpen: false,
    lastResearchAt: new Date(NOW_MS - 5 * 60000).toISOString(),
    lastRotationAt: null,
    cronThreadRole: "dedicated-supervisor",
    ...overrides,
  };
}

test("v1.3.11 evaluateSessionHealth: SUCCESSOR_NOT_RUNNING warning and successorGap semantics", () => {
  const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
  const fresh = evaluateSessionHealth(sessionFixture(), { cfg, nowMs: NOW_MS });
  assert.equal(fresh.rotationRequired, false);
  assert.equal(fresh.successorRunning, false);
  assert.equal(fresh.successorGap, false);
  assert.deepEqual(fresh.warnings, []);

  const rotationDue = sessionFixture({ startedAt: new Date(NOW_MS - 200 * 60000).toISOString() });
  const gap = evaluateSessionHealth(rotationDue, { cfg, nowMs: NOW_MS });
  assert.equal(gap.rotationRequired, true);
  assert.equal(gap.successorRunning, false);
  assert.equal(gap.successorGap, true);
  assert.equal(gap.warnings.includes("SUCCESSOR_NOT_RUNNING"), true);
  assert.equal(gap.warnings.filter((code) => code === "SUCCESSOR_NOT_RUNNING").length, 1);
  assert.match(gap.successor.message, /confirm successor thread status is running via t3_thread_list before settle/);

  const covered = evaluateSessionHealth(
    sessionFixture({ startedAt: rotationDue.startedAt, successorRunning: true }),
    { cfg, nowMs: NOW_MS },
  );
  assert.equal(covered.rotationRequired, true);
  assert.equal(covered.successorRunning, true);
  assert.equal(covered.successorGap, false);
  assert.equal(covered.warnings.includes("SUCCESSOR_NOT_RUNNING"), false);
  assert.equal(covered.warnings.includes("SESSION_ROTATION_REQUIRED"), true);

  const compactedGap = evaluateSessionHealth(sessionFixture({ compacted: true }), { cfg, nowMs: NOW_MS });
  assert.equal(compactedGap.successorGap, true);
  assert.equal(compactedGap.warnings.includes("SESSION_COMPACTED"), true);
  assert.equal(compactedGap.warnings.includes("SUCCESSOR_NOT_RUNNING"), true);

  const compactedCovered = evaluateSessionHealth(
    sessionFixture({ compacted: true, successorRunning: true }),
    { cfg, nowMs: NOW_MS },
  );
  assert.equal(compactedCovered.successorGap, false);
  assert.equal(compactedCovered.warnings.includes("SUCCESSOR_NOT_RUNNING"), false);
});

test("v1.3.11 session-record --successor-running: validation, persistence, preserve, reset, CLI, and help", async () => {
  await withTemp("v1311-successor-record-", async (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const recorded = recordSessionState({ repo, session: { successorRunning: "true", runCount: "1" } });
    assert.equal(recorded.state.successorRunning, true);
    assert.equal(readSessionState(repo).state.successorRunning, true);

    const preserved = recordSessionState({ repo, session: { runCount: "2" } });
    assert.equal(preserved.state.successorRunning, true);
    assert.equal(preserved.state.runCount, 2);

    const flipped = recordSessionState({ repo, session: { successorRunning: "false" } });
    assert.equal(flipped.state.successorRunning, false);
    assert.equal(readSessionState(repo).state.successorRunning, false);

    const reset = recordSessionState({ repo, reset: true, session: { runCount: "0" } });
    assert.equal(Object.prototype.hasOwnProperty.call(reset.state, "successorRunning"), false);

    const resetWithFlag = recordSessionState({ repo, reset: true, session: { successorRunning: "true" } });
    assert.equal(resetWithFlag.state.successorRunning, true);

    for (const bad of ["yes", "no", "1", "0", "TRUE", "", true, false, 123]) {
      assert.throws(
        () => recordSessionState({ repo, session: { successorRunning: bad } }),
        (err) => err && err.code === "SESSION_INVALID_ARGS" && /--successor-running/.test(err.message),
        JSON.stringify(bad),
      );
    }

    const cliOk = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--successor-running", "true", "--json"]);
    assert.equal(cliOk.status, 0, cliOk.stderr || cliOk.stdout);
    const cliPayload = JSON.parse(cliOk.stdout);
    assert.equal(cliPayload.state.successorRunning, true);
    const persisted = JSON.parse(fs.readFileSync(path.join(repo, ".cache", "overwatch-session.json"), "utf8"));
    assert.equal(persisted.successorRunning, true);

    const cliBad = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--successor-running", "yes", "--json"]);
    assert.notEqual(cliBad.status, 0);
    const badPayload = parseCliJson(cliBad);
    assert.ok(badPayload);
    assert.equal(badPayload.code, "SESSION_INVALID_ARGS");
    assert.match(badPayload.message, /--successor-running/);

    const cliMissing = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--successor-running", "--json"]);
    assert.notEqual(cliMissing.status, 0);
    const missingPayload = parseCliJson(cliMissing);
    assert.ok(missingPayload);
    assert.equal(missingPayload.code, "SESSION_INVALID_ARGS");
    assert.match(missingPayload.message, /--successor-running/);

    const help = runNode([OVERWATCH_BIN, "session-record", "--help"]);
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /--successor-running <true\|false>/);
    assert.match(SESSION_RECORD_HELP, /--successor-running <true\|false>/);
    const entry = SUBCOMMAND_HELP["session-record"];
    assert.ok(entry);
    assert.equal(entry.usage.includes("--successor-running <true|false>"), true);
    assert.equal(entry.options.some((opt) => opt.flag === "--successor-running <true|false>"), true);
  });
});

test("v1.3.11 wakeup SUCCESSOR_NOT_RUNNING: advisory without --strict, critical with --strict, and format output", async () => {
  await withTemp("v1311-successor-wakeup-", async (dir) => {
    const repo = tempGitRepo(dir, "repo");
    writeJson(repo, ".agent-harness.json", {
      cockpit: "t3",
      t3: { mode: "mcp" },
      minSystemFreeGiB: 0.001,
    });
    runGit(repo, ["add", "-A"]);
    runGit(repo, ["commit", "-q", "-m", "chore: config"]);
    recordSessionState({
      repo,
      reset: true,
      session: {
        startedAt: new Date(Date.now() - 200 * 60000).toISOString(),
        runCount: "1",
        itemCount: "10",
        successorRunning: "false",
      },
    });

    const advisory = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(advisory.sessionHealth.rotationRequired, true);
    assert.equal(advisory.sessionHealth.successorRunning, false);
    assert.equal(advisory.sessionHealth.successorGap, true);
    assert.equal(advisory.sessionHealth.warnings.includes("SUCCESSOR_NOT_RUNNING"), true);
    assert.equal(advisory.warnings.includes("SUCCESSOR_NOT_RUNNING"), true);
    assert.equal(advisory.critical.includes("SUCCESSOR_NOT_RUNNING"), false);
    assert.equal(advisory.ok, true);
    const formatted = formatWakeup(advisory);
    assert.match(formatted, /SUCCESSOR_NOT_RUNNING\(confirm successor thread status is running via t3_thread_list before settle\)/);

    const strict = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(strict.warnings.includes("SUCCESSOR_NOT_RUNNING"), true);
    assert.equal(strict.critical.includes("SUCCESSOR_NOT_RUNNING"), true);
    assert.equal(strict.ok, false);

    recordSessionState({ repo, session: { successorRunning: "true" } });
    const covered = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(covered.sessionHealth.successorRunning, true);
    assert.equal(covered.sessionHealth.successorGap, false);
    assert.equal(covered.sessionHealth.warnings.includes("SUCCESSOR_NOT_RUNNING"), false);
    assert.equal(covered.warnings.includes("SUCCESSOR_NOT_RUNNING"), false);
    assert.equal(covered.critical.includes("SUCCESSOR_NOT_RUNNING"), false);
    assert.equal(covered.ok, true);
    const coveredFormatted = formatWakeup(covered);
    assert.equal(coveredFormatted.includes("SUCCESSOR_NOT_RUNNING"), false);

    recordSessionState({ repo, session: { compacted: "true", successorRunning: "false" } });
    const compacted = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(compacted.sessionHealth.compacted, true);
    assert.equal(compacted.sessionHealth.successorGap, true);
    assert.equal(compacted.warnings.includes("SUCCESSOR_NOT_RUNNING"), true);
    assert.equal(compacted.critical.includes("SUCCESSOR_NOT_RUNNING"), false);
  });
});

test("v1.3.11 runtimeProof and successor docs cover config, proof schema, codes, and CLI flags", () => {
  const cfgDoc = readRepoFile("docs/reference/configuration.md");
  for (const token of [
    "`runtimeProof`",
    "proofPath",
    "maxProofAgeHours",
    "minGpuUtilizationPercent",
    "requireAccelerator",
    "requiredRuntimes",
    "schemaVersion",
    "checkedAt",
    "gpuUtilizationPercent",
    "cpuFallback",
    "RUNTIME_PROOF_MISSING",
    "RUNTIME_PROOF_INVALID",
    "RUNTIME_PROOF_MISSING_HOST",
    "RUNTIME_PROOF_STALE",
    "RUNTIME_ACCELERATOR_UNLINKED",
    "RUNTIME_GPU_IDLE",
    "RUNTIME_CPU_FALLBACK",
    "--successor-running",
    "SUCCESSOR_NOT_RUNNING",
  ]) {
    assert.equal(cfgDoc.includes(token), true, `configuration reference must document ${token}`);
  }
  const cliDoc = readRepoFile("docs/reference/cli/overwatch-and-models.md");
  for (const token of [
    "Runtime Proof:",
    "runtimeProof",
    "RUNTIME_PROOF_MISSING",
    "RUNTIME_PROOF_INVALID",
    "RUNTIME_PROOF_MISSING_HOST",
    "RUNTIME_PROOF_STALE",
    "RUNTIME_ACCELERATOR_UNLINKED",
    "RUNTIME_GPU_IDLE",
    "RUNTIME_CPU_FALLBACK",
    "--successor-running <true|false>",
    "SUCCESSOR_NOT_RUNNING",
    "successorGap",
  ]) {
    assert.equal(cliDoc.includes(token), true, `CLI reference must document ${token}`);
  }
});

test("v1.3.11 evaluateSessionHealth: violation escalation fields and VIOLATION_ESCALATION_REQUIRED at streak >= 2", () => {
  const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
  const fresh = evaluateSessionHealth(sessionFixture(), { cfg, nowMs: NOW_MS });
  assert.equal(fresh.violationCode, null);
  assert.equal(fresh.violationStreak, 0);
  assert.equal(fresh.violationEscalationRequired, false);
  assert.equal(fresh.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), false);

  const legacy = evaluateSessionHealth(sessionFixture({ violationStreak: "bad", violationCode: 7 }), { cfg, nowMs: NOW_MS });
  assert.equal(legacy.violationCode, null);
  assert.equal(legacy.violationStreak, 0);
  assert.equal(legacy.violationEscalationRequired, false);

  const once = evaluateSessionHealth(
    sessionFixture({ violationCode: "DRIVE_NON_MARKDOWN_DOC", violationStreak: 1 }),
    { cfg, nowMs: NOW_MS },
  );
  assert.equal(once.violationCode, "DRIVE_NON_MARKDOWN_DOC");
  assert.equal(once.violationStreak, 1);
  assert.equal(once.violationEscalationRequired, false);
  assert.equal(once.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(once, "violation"), false);

  const twice = evaluateSessionHealth(
    sessionFixture({ violationCode: " DRIVE_NON_MARKDOWN_DOC ", violationStreak: 2 }),
    { cfg, nowMs: NOW_MS },
  );
  assert.equal(twice.violationCode, "DRIVE_NON_MARKDOWN_DOC");
  assert.equal(twice.violationStreak, 2);
  assert.equal(twice.violationEscalationRequired, true);
  assert.equal(twice.warnings.filter((code) => code === "VIOLATION_ESCALATION_REQUIRED").length, 1);
  assert.equal(twice.violation.code, "VIOLATION_ESCALATION_REQUIRED");
  assert.equal(twice.violation.violationCode, "DRIVE_NON_MARKDOWN_DOC");
  assert.equal(twice.violation.streak, 2);
  assert.match(twice.violation.message, /VIOLATION_ESCALATION_REQUIRED/);
  assert.match(twice.violation.message, /DRIVE_NON_MARKDOWN_DOC/);
  assert.match(twice.violation.message, /bounded cleanup worker/);
  assert.match(twice.violation.message, /CRON_ROTATION_DUE/);
  assert.match(twice.violation.message, /stale research\//);
});

test("v1.3.11 session-record --violation: validation, persistence, increment, reset, preserve, CLI, and help", async () => {
  await withTemp("v1311-violation-record-", async (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const recorded = recordSessionState({ repo, session: { violation: "DRIVE_NON_MARKDOWN_DOC", runCount: "1" } });
    assert.equal(recorded.state.violationCode, "DRIVE_NON_MARKDOWN_DOC");
    assert.equal(recorded.state.violationStreak, 1);
    assert.equal(readSessionState(repo).state.violationStreak, 1);

    const preserved = recordSessionState({ repo, session: { runCount: "2" } });
    assert.equal(preserved.state.violationCode, "DRIVE_NON_MARKDOWN_DOC");
    assert.equal(preserved.state.violationStreak, 1);
    assert.equal(preserved.state.runCount, 2);

    const repeatedNormalized = recordSessionState({ repo, session: { violation: "  drive_non_markdown_doc  " } });
    assert.equal(repeatedNormalized.state.violationCode, "drive_non_markdown_doc");
    assert.equal(repeatedNormalized.state.violationStreak, 2);

    const changed = recordSessionState({ repo, session: { violation: "CRON_ROTATION_DUE" } });
    assert.equal(changed.state.violationCode, "CRON_ROTATION_DUE");
    assert.equal(changed.state.violationStreak, 1);
    const changedTwice = recordSessionState({ repo, session: { violation: "CRON_ROTATION_DUE" } });
    assert.equal(changedTwice.state.violationStreak, 2);
    assert.equal(readSessionState(repo).state.violationStreak, 2);

    const reset = recordSessionState({ repo, reset: true, session: { runCount: "0" } });
    assert.equal(reset.state.violationCode, null);
    assert.equal(reset.state.violationStreak, 0);
    const resetWithFlag = recordSessionState({ repo, reset: true, session: { violation: "STALE_RESEARCH" } });
    assert.equal(resetWithFlag.state.violationCode, "STALE_RESEARCH");
    assert.equal(resetWithFlag.state.violationStreak, 1);

    writeJson(repo, ".cache/overwatch-session.json", {
      startedAt: new Date(NOW_MS - 60000).toISOString(),
      updatedAt: new Date(NOW_MS - 30000).toISOString(),
      runCount: 3,
    });
    const legacy = recordSessionState({ repo, session: { itemCount: "9" } });
    assert.equal(legacy.state.violationCode, null);
    assert.equal(legacy.state.violationStreak, 0);
    assert.equal(legacy.state.runCount, 3);

    for (const bad of ["", "   ", "bad\0code", "X".repeat(121), true, false, 123, [], {}]) {
      assert.throws(
        () => recordSessionState({ repo, session: { violation: bad } }),
        (err) => err && err.code === "SESSION_INVALID_ARGS" && /--violation/.test(err.message),
        JSON.stringify(bad),
      );
    }

    const cliOk = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--violation", "DRIVE_NON_MARKDOWN_DOC", "--json"]);
    assert.equal(cliOk.status, 0, cliOk.stderr || cliOk.stdout);
    const cliPayload = JSON.parse(cliOk.stdout);
    assert.equal(cliPayload.state.violationCode, "DRIVE_NON_MARKDOWN_DOC");
    assert.equal(cliPayload.state.violationStreak, 1);
    const cliRepeat = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--violation", "drive_non_markdown_doc", "--json"]);
    assert.equal(cliRepeat.status, 0, cliRepeat.stderr || cliRepeat.stdout);
    const repeatPayload = JSON.parse(cliRepeat.stdout);
    assert.equal(repeatPayload.state.violationCode, "drive_non_markdown_doc");
    assert.equal(repeatPayload.state.violationStreak, 2);
    const persisted = JSON.parse(fs.readFileSync(path.join(repo, ".cache", "overwatch-session.json"), "utf8"));
    assert.equal(persisted.violationCode, "drive_non_markdown_doc");
    assert.equal(persisted.violationStreak, 2);

    const cliBad = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--violation", "   ", "--json"]);
    assert.notEqual(cliBad.status, 0);
    const badPayload = parseCliJson(cliBad);
    assert.ok(badPayload);
    assert.equal(badPayload.code, "SESSION_INVALID_ARGS");
    assert.match(badPayload.message, /--violation/);

    const cliMissing = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--violation", "--json"]);
    assert.notEqual(cliMissing.status, 0);
    const missingPayload = parseCliJson(cliMissing);
    assert.ok(missingPayload);
    assert.equal(missingPayload.code, "SESSION_INVALID_ARGS");
    assert.match(missingPayload.message, /--violation/);

    const cliTooLong = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--violation", "Y".repeat(121), "--json"]);
    assert.notEqual(cliTooLong.status, 0);
    const tooLongPayload = parseCliJson(cliTooLong);
    assert.ok(tooLongPayload);
    assert.equal(tooLongPayload.code, "SESSION_INVALID_ARGS");
    assert.match(tooLongPayload.message, /--violation/);

    const help = runNode([OVERWATCH_BIN, "session-record", "--help"]);
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /--violation <code>/);
    assert.match(SESSION_RECORD_HELP, /--violation <code>/);
    const entry = SUBCOMMAND_HELP["session-record"];
    assert.ok(entry);
    assert.equal(entry.usage.includes("--violation <code>"), true);
    assert.equal(entry.options.some((opt) => opt.flag === "--violation <code>"), true);
  });
});

test("v1.3.11 wakeup VIOLATION_ESCALATION_REQUIRED: advisory without --strict, critical with --strict, and format output", async () => {
  await withTemp("v1311-violation-wakeup-", async (dir) => {
    const repo = tempGitRepo(dir, "repo");
    writeJson(repo, ".agent-harness.json", {
      cockpit: "t3",
      t3: { mode: "mcp" },
      minSystemFreeGiB: 0.001,
    });
    runGit(repo, ["add", "-A"]);
    runGit(repo, ["commit", "-q", "-m", "chore: config"]);
    recordSessionState({
      repo,
      reset: true,
      session: {
        startedAt: new Date(Date.now() - 10 * 60000).toISOString(),
        runCount: "1",
        itemCount: "10",
        violation: "DRIVE_NON_MARKDOWN_DOC",
      },
    });

    const once = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(once.sessionHealth.violationCode, "DRIVE_NON_MARKDOWN_DOC");
    assert.equal(once.sessionHealth.violationStreak, 1);
    assert.equal(once.sessionHealth.violationEscalationRequired, false);
    assert.equal(once.sessionHealth.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), false);
    assert.equal(once.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), false);
    assert.equal(formatWakeup(once).includes("VIOLATION_ESCALATION_REQUIRED"), false);

    recordSessionState({ repo, session: { violation: "drive_non_markdown_doc", runCount: "2" } });
    const advisory = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(advisory.sessionHealth.violationCode, "drive_non_markdown_doc");
    assert.equal(advisory.sessionHealth.violationStreak, 2);
    assert.equal(advisory.sessionHealth.violationEscalationRequired, true);
    assert.equal(advisory.sessionHealth.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), true);
    assert.equal(advisory.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), true);
    assert.equal(advisory.critical.includes("VIOLATION_ESCALATION_REQUIRED"), false);
    assert.equal(advisory.ok, true);
    const formatted = formatWakeup(advisory);
    assert.match(formatted, /violation=drive_non_markdown_doc violationStreak=2/);
    assert.match(formatted, /VIOLATION_ESCALATION_REQUIRED\(drive_non_markdown_doc streak=2; dispatch a bounded cleanup worker\)/);

    const strict = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(strict.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), true);
    assert.equal(strict.critical.includes("VIOLATION_ESCALATION_REQUIRED"), true);
    assert.equal(strict.ok, false);

    recordSessionState({ repo, session: { violation: "CRON_ROTATION_DUE" } });
    const changed = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(changed.sessionHealth.violationCode, "CRON_ROTATION_DUE");
    assert.equal(changed.sessionHealth.violationStreak, 1);
    assert.equal(changed.sessionHealth.violationEscalationRequired, false);
    assert.equal(changed.warnings.includes("VIOLATION_ESCALATION_REQUIRED"), false);
    assert.equal(changed.critical.includes("VIOLATION_ESCALATION_REQUIRED"), false);
    assert.equal(changed.ok, true);

    recordSessionState({ repo, session: { runCount: "5" } });
    const preserved = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(preserved.sessionHealth.violationCode, "CRON_ROTATION_DUE");
    assert.equal(preserved.sessionHealth.violationStreak, 1);
  });
});

test("v1.3.11 violation escalation docs cover config, CLI reference, and installer lifecycle", () => {
  for (const rel of [
    "docs/reference/configuration.md",
    "docs/reference/cli/overwatch-and-models.md",
    "docs/reference/cli/installer-and-lifecycle.md",
  ]) {
    const text = readRepoFile(rel);
    for (const token of ["--violation <code>", "VIOLATION_ESCALATION_REQUIRED", "violationStreak"]) {
      assert.equal(text.includes(token), true, `${rel} must document ${token}`);
    }
  }
});
