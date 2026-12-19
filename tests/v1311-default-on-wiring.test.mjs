// v1.3.11 Slice 2: Default-ON production wiring gate unit, config, audit/doctor wiring,
// CLI subprocess, docs/prompt parity, and live-repo tests.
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
  loadHarnessConfig,
  validateHarnessConfig,
} from "../harness/tools/harness-config.mjs";
import { detectUnknownConfigKeys } from "../harness/tools/control-plane.mjs";
import { auditDefaultOnWiring, auditDocs } from "../harness/tools/audit-guard.mjs";
import {
  buildPromptPointer,
  generatePrompt,
  runAudit,
  runDoctor,
} from "../harness/tools/overwatch.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function withTemp(prefix, fn) {
  const dir = tempDir(prefix);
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
  });
}

function fastDoctorProbes() {
  return {
    durationMs: 0,
    results: [
      "git version 2.0.0",
      { isRepo: false, branch: null, head: null, dirtyTracked: 0, untracked: 0, dirtyTotal: 0 },
      { ok: true, status: 0, stdout: "rclone v1.99.0-mock\n", stderr: "", error: null },
      null,
    ],
  };
}

function doctorAbsentT3() {
  return {
    status: "absent",
    bin: null,
    version: null,
    reachable: false,
    projectId: null,
    threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
    worktrees: [],
    reason: "t3-not-found",
  };
}

test("v1.3.11 auditDefaultOnWiring R1/R2 detectors: feature gates, upper-snake flags, destructured/const opt-in defaults, advisory vs strict, determinism", () => {
  withTemp("v1311-default-on-positive-", (root) => {
    const repo = path.join(root, "repo");
    writeFile(repo, "harness/tools/gates.mjs", [
      "export const config = {",
      "  featureEnabled: false,",
      "  diataxisEnforce: false,",
      "  parityGate: false,",
      "  liveWiring: false,",
      "  relayOn: false,",
      "};",
      "export const PAYMENTS_ENABLED = false;",
      "export const AUDIT_ENFORCE = false;",
      "export const RELAY_ON = false;",
      "export const SWARM_OPT_IN = false;",
      "export const OLD_LEGACY_PATH = false;",
      "export const OLD_DUAL_PATH = false;",
      "export function run({ useLegacy = false, optIn = false, dualPath = false, featureEnabled = false } = {}) {",
      "  return false;",
      "}",
      "export const legacyPath = false;",
      "export const dualPathMode = false;",
      "",
    ].join("\n"));

    const advisory = auditDefaultOnWiring(repo);
    assert.equal(advisory.enabled, true);
    assert.equal(advisory.strict, false);
    assert.equal(advisory.ok, true, "findings stay advisory without strict");
    assert.equal(advisory.findings.length, 17);
    assert.equal(advisory.filesScanned, 1);
    assert.deepEqual(Object.keys(advisory).sort(), ["durationMs", "enabled", "filesScanned", "findings", "ok", "strict"]);

    const strict = auditDefaultOnWiring(repo, { strict: true });
    assert.equal(strict.ok, false);
    assert.equal(strict.strict, true);
    assert.equal(strict.findings.length, advisory.findings.length);
    assert.deepEqual(strict.findings.map((f) => [f.line, f.kind, f.token]), [
      [2, "default-false-gate", "featureEnabled"],
      [3, "default-false-gate", "diataxisEnforce"],
      [4, "default-false-gate", "parityGate"],
      [5, "default-false-gate", "liveWiring"],
      [6, "default-false-gate", "relayOn"],
      [8, "default-false-gate", "PAYMENTS_ENABLED"],
      [9, "default-false-gate", "AUDIT_ENFORCE"],
      [10, "default-false-gate", "RELAY_ON"],
      [11, "default-false-gate", "SWARM_OPT_IN"],
      [12, "default-false-gate", "OLD_LEGACY_PATH"],
      [13, "default-false-gate", "OLD_DUAL_PATH"],
      [14, "default-false-parameter", "dualPath"],
      [14, "default-false-gate", "featureEnabled"],
      [14, "default-false-parameter", "optIn"],
      [14, "default-false-parameter", "useLegacy"],
      [17, "default-false-parameter", "legacyPath"],
      [18, "default-false-parameter", "dualPathMode"],
    ]);
    for (const finding of strict.findings) {
      assert.equal(finding.code, "DEFAULT_ON_WIRING_VIOLATION");
      assert.equal(typeof finding.file, "string");
      assert.equal(Number.isInteger(finding.line), true);
      assert.equal(typeof finding.kind, "string");
      assert.equal(typeof finding.token, "string");
      assert.match(finding.message, /DEFAULT_ON_WIRING_VIOLATION/);
      assert.match(finding.remediation, /default-on-allow/);
    }
    const again = auditDefaultOnWiring(repo, { strict: true });
    assert.deepEqual(again.findings, strict.findings, "findings must sort and serialize deterministically");
  });
});

test("v1.3.11 auditDefaultOnWiring negative cases: comments, comparisons, returns, result objects, prose strings, regex/templates, enabled true", () => {
  withTemp("v1311-default-on-negative-", (root) => {
    const repo = path.join(root, "repo");
    writeFile(repo, "harness/tools/negative.mjs", [
      "export const results = { ok: false, legacy: false, legacySchema: false };",
      "export function compare(value) {",
      "  if (value === false) return false;",
      "  return value !== false && value == false ? false : true;",
      "}",
      "export const prose = \"featureEnabled: false optIn = false default-on-allow: reason\";",
      "export const proseTwo = 'useLegacy = false opt-in default-on-allow';",
      "export const template = `useLegacy = false default-on-allow: reason`;",
      "export const regex = /featureEnabled: false/;",
      "// featureEnabled: false in a comment",
      "/* diataxisEnforce: false in a block comment */",
      "export const enabledFeature = true;",
      "export const config = { featureEnabled: true, diataxisEnforce: true, allowPatterns: [] };",
      "",
    ].join("\n"));
    const result = auditDefaultOnWiring(repo, { strict: true });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    assert.deepEqual(result.findings, []);
    assert.equal(result.filesScanned, 1);
  });
});

test("v1.3.11 auditDefaultOnWiring bare enabled: false flags config/default declarations but skips audit result return objects", () => {
  withTemp("v1311-default-on-enabled-", (root) => {
    const repo = path.join(root, "repo");
    writeFile(repo, "harness/tools/defaults.mjs", [
      "export const DEFAULTS = {",
      "  enabled: false,",
      "  other: true,",
      "};",
      "export function disabledResult() {",
      "  return { enabled: false, ok: true, filesScanned: 0, findings: [] };",
      "}",
      "export function enabledOnlyResult() {",
      "  return {",
      "    enabled: false,",
      "    ok: true,",
      "    strict: false,",
      "    findings: [],",
      "  };",
      "}",
      "export const enabledDeclaration = {",
      "  enabled: false,",
      "};",
      "",
    ].join("\n"));
    const strict = auditDefaultOnWiring(repo, { strict: true });
    assert.deepEqual(strict.findings.map((f) => [f.line, f.token]), [
      [2, "enabled"],
      [17, "enabled"],
    ]);
    assert.equal(strict.findings.every((f) => f.kind === "default-false-gate"), true);
  });
});

test("v1.3.11 auditDefaultOnWiring waivers: inline comment marker works, string literal marker never waives, empty reason ignored", () => {
  withTemp("v1311-default-on-waiver-", (root) => {
    const repo = path.join(root, "repo");
    writeFile(repo, "harness/tools/waivers.mjs", [
      "export const featureEnabled = false; // default-on-allow: deliberate operator opt-in",
      "export const diataxisEnforce = false; /* default-on-allow: brownfield incremental rollout */",
      "export const featureEnabled = false; const note = \"default-on-allow: string literal only\";",
      "export const legacyPath = false; // default-on-allow:",
      "",
    ].join("\n"));
    const strict = auditDefaultOnWiring(repo, { strict: true });
    assert.equal(strict.ok, false);
    assert.deepEqual(
      strict.findings.map((f) => [f.line, f.token]),
      [
        [3, "featureEnabled"],
        [4, "legacyPath"],
      ],
    );
    assert.match(strict.findings[0].message, /featureEnabled/);
  });
});

test("v1.3.11 auditDefaultOnWiring allowPatterns, include/exclude globs, test-file exclusion, disabled mode, and custom include/exclude", () => {
  withTemp("v1311-default-on-options-", (root) => {
    const repo = path.join(root, "repo");
    writeFile(repo, "harness/tools/allow.mjs", [
      "export const featureEnabled = false; // allow-me-legacy",
      "export const swarmEnabled = false;",
      "",
    ].join("\n"));
    writeFile(repo, "harness/tools/skip.test.mjs", "export const featureEnabled = false;\n");
    writeFile(repo, "src/outside.mjs", "export const featureEnabled = false;\n");

    const defaultResult = auditDefaultOnWiring(repo, { strict: true });
    assert.deepEqual(defaultResult.findings.map((f) => [f.file, f.line, f.token]), [
      ["harness/tools/allow.mjs", 1, "featureEnabled"],
      ["harness/tools/allow.mjs", 2, "swarmEnabled"],
    ], "default include ignores src/ and default exclude ignores *.test.mjs");

    const allowed = auditDefaultOnWiring(repo, {
      audit: { defaultOnWiring: { allowPatterns: ["ALLOW-ME-LEGACY"] } },
      strict: true,
    });
    assert.deepEqual(allowed.findings.map((f) => [f.file, f.line, f.token]), [
      ["harness/tools/allow.mjs", 2, "swarmEnabled"],
    ], "allowPatterns match raw lines case-insensitively");

    const excluded = auditDefaultOnWiring(repo, {
      audit: { defaultOnWiring: { exclude: ["**/allow.mjs", "**/*.test.mjs"] } },
      strict: true,
    });
    assert.deepEqual(excluded.findings, []);

    const custom = auditDefaultOnWiring(repo, {
      audit: { defaultOnWiring: { include: ["src"], exclude: [] } },
      strict: true,
    });
    assert.deepEqual(custom.findings.map((f) => [f.file, f.line, f.token]), [
      ["src/outside.mjs", 1, "featureEnabled"],
    ]);

    const disabled = auditDefaultOnWiring(repo, {
      audit: { defaultOnWiring: { enabled: false } },
      strict: true,
    });
    assert.deepEqual(disabled, {
      enabled: false,
      ok: true,
      strict: true,
      filesScanned: 0,
      findings: [],
      durationMs: disabled.durationMs,
    });

    const directDisabled = auditDefaultOnWiring(repo, { defaultOnWiring: { enabled: false }, strict: true });
    assert.equal(directDisabled.enabled, false);
    assert.equal(directDisabled.findings.length, 0);
  });
});

test("v1.3.11 auditDefaultOnWiring R3: tracked .agent-harness.json booleans ending Enforce/Enabled/Strict/DefaultOn set false, example skipped, allowPatterns waiver", () => {
  withTemp("v1311-default-on-config-", (root) => {
    const repo = path.join(root, "repo");
    writeFile(repo, ".agent-harness.json", [
      "{",
      "  \"diataxisEnforce\": false,",
      "  \"swarmEnabled\": false,",
      "  \"nested\": {",
      "    \"strictEnforce\": false,",
      "    \"featureDefaultOn\": false,",
      "    \"other\": true",
      "  },",
      "  \"diataxisAllowedExtraDirs\": [\"releases\"],",
      "  \"audit\": { \"defaultOnWiring\": { \"enabled\": true } }",
      "}",
      "",
    ].join("\n"));
    writeFile(repo, "harness/templates/.agent-harness.example.json", JSON.stringify({
      diataxisEnforce: false,
      swarmEnabled: false,
    }, null, 2));

    const result = auditDefaultOnWiring(repo, { strict: true });
    assert.equal(result.ok, false);
    assert.deepEqual(result.findings.map((f) => [f.file, f.line, f.kind, f.token]), [
      [".agent-harness.json", 2, "config-default-false", "diataxisEnforce"],
      [".agent-harness.json", 3, "config-default-false", "swarmEnabled"],
      [".agent-harness.json", 5, "config-default-false", "strictEnforce"],
      [".agent-harness.json", 6, "config-default-false", "featureDefaultOn"],
    ], "root config R3 findings sort by line then token; example template is skipped");
    for (const finding of result.findings) {
      assert.equal(finding.code, "DEFAULT_ON_WIRING_VIOLATION");
      assert.match(finding.message, /tracked config key/);
      assert.match(finding.remediation, /allowPatterns/);
    }

    const waived = auditDefaultOnWiring(repo, {
      audit: { defaultOnWiring: { allowPatterns: ["diataxisEnforce", "strictEnforce"] } },
      strict: true,
    });
    assert.deepEqual(waived.findings.map((f) => f.token).sort(), ["featureDefaultOn", "swarmEnabled"]);
  });
});

test("v1.3.11 defaultOnWiring config: locked defaults, example parity, fail-closed validation, partial deep merge, unknown-key typo paths, docs parity", () => {
  const expectedDefault = {
    enabled: true,
    include: ["harness/tools", "installer", "bin", "scripts"],
    exclude: ["**/*.test.mjs"],
    allowPatterns: [],
  };
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.audit.defaultOnWiring, expectedDefault);
  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(example.audit.defaultOnWiring, expectedDefault);
  assert.deepEqual(example.audit, DEFAULT_HARNESS_CONFIG.audit);

  const cfgDoc = readRepoFile("docs/reference/configuration.md");
  for (const token of [
    "audit.defaultOnWiring",
    "enabled",
    "include",
    "exclude",
    "allowPatterns",
    "DEFAULT_ON_WIRING_VIOLATION",
    "default-on-allow",
  ]) {
    assert.equal(cfgDoc.includes(token), true, `configuration reference must document ${token}`);
  }
  const cliDoc = [
    readRepoFile("docs/reference/cli/overwatch-and-models.md"),
    readRepoFile("docs/reference/cli/installer-and-lifecycle.md"),
  ].join("\n");
  for (const token of ["default-on-wiring", "auditDefaultOnWiring", "DEFAULT_ON_WIRING_VIOLATION", "audit.defaultOnWiring"]) {
    assert.equal(cliDoc.includes(token), true, `CLI reference must document ${token}`);
  }

  const cloneDefault = () => structuredClone(DEFAULT_HARNESS_CONFIG);
  validateHarnessConfig(cloneDefault());
  const base = cloneDefault();
  const partialValid = cloneDefault();
  partialValid.audit = { ...base.audit, defaultOnWiring: { enabled: false } };
  validateHarnessConfig(partialValid);

  for (const patch of [
    { defaultOnWiring: null },
    { defaultOnWiring: "yes" },
    { defaultOnWiring: [] },
    { defaultOnWiring: { enabled: "yes" } },
    { defaultOnWiring: { include: "harness/tools" } },
    { defaultOnWiring: { include: [""] } },
    { defaultOnWiring: { include: [42] } },
    { defaultOnWiring: { exclude: ["**/*.test.mjs", 4] } },
    { defaultOnWiring: { allowPatterns: "legacy" } },
    { defaultOnWiring: { allowPatterns: [""] } },
    { defaultOnWiring: { allowPatterns: ["["] } },
  ]) {
    const cfg = cloneDefault();
    cfg.audit = { ...base.audit, ...patch };
    assert.throws(
      () => validateHarnessConfig(cfg),
      (err) => err instanceof HarnessConfigError
        && err.code === "INVALID_HARNESS_CONFIG"
        && /audit\.defaultOnWiring/.test(err.message),
      JSON.stringify(patch),
    );
  }

  withTemp("v1311-default-on-config-merge-", (root) => {
    const cfgRepo = path.join(root, "cfg-repo");
    writeJson(cfgRepo, ".agent-harness.json", {
      audit: { defaultOnWiring: { allowPatterns: ["legacy"], include: ["src"] } },
    });
    const merged = loadHarnessConfig(cfgRepo);
    assert.deepEqual(merged.audit.defaultOnWiring, {
      enabled: true,
      include: ["src"],
      exclude: ["**/*.test.mjs"],
      allowPatterns: ["legacy"],
    });
    assert.deepEqual(merged.audit.promptHygiene, DEFAULT_HARNESS_CONFIG.audit.promptHygiene);
    assert.equal(merged.audit.maxLivingDocBytes, DEFAULT_HARNESS_CONFIG.audit.maxLivingDocBytes);

    writeJson(cfgRepo, ".agent-harness.json", {
      audit: { defaultOnWiring: { enabled: false } },
    });
    const mergedDisabled = loadHarnessConfig(cfgRepo);
    assert.deepEqual(mergedDisabled.audit.defaultOnWiring, {
      enabled: false,
      include: ["harness/tools", "installer", "bin", "scripts"],
      exclude: ["**/*.test.mjs"],
      allowPatterns: [],
    });

    assert.throws(
      () => auditDefaultOnWiring(cfgRepo, { audit: { defaultOnWiring: { allowPatterns: ["["] } } }),
      (err) => err instanceof HarnessConfigError
        && err.code === "INVALID_HARNESS_CONFIG"
        && /audit\.defaultOnWiring\.allowPatterns/.test(err.message),
    );
    for (const bad of [
      { enabled: "yes" },
      { include: "src" },
      { exclude: [""] },
      { allowPatterns: "legacy" },
    ]) {
      assert.throws(
        () => auditDefaultOnWiring(cfgRepo, { audit: { defaultOnWiring: bad } }),
        (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG",
        JSON.stringify(bad),
      );
    }
  });

  const unknown = detectUnknownConfigKeys({ audit: { defaultOnWiring: { enabled: true, bogus: 1 } } });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.unknownKeys.some((entry) => entry.path === "audit.defaultOnWiring.bogus"), true);
  const typo = detectUnknownConfigKeys({ audit: { defaultOnWirng: { enabled: false } } });
  assert.equal(typo.unknownKeys.some((entry) => entry.path === "audit.defaultOnWirng"), true);
});

test("v1.3.11 default-on-wiring wiring: runAudit invariants WARN/FAIL, metrics/detail/findings shape, doctor WARN/FAIL, CLI stage all exit codes", async () => {
  await withTemp("v1311-default-on-wiring-", async (root) => {
    const cliRepo = path.join(root, "cli-repo");
    writeFile(cliRepo, "AGENTS.md", "# Agents\n\nVerify live state and always record evidence.\n");
    writeFile(cliRepo, "harness/tools/feature.mjs", "export const featureEnabled = false;\n");
    fs.mkdirSync(path.join(cliRepo, ".cache"), { recursive: true });

    const advisoryAudit = await runAudit({ repo: cliRepo, stage: "invariants" });
    assert.equal(advisoryAudit.ok, true, JSON.stringify(advisoryAudit.failed || advisoryAudit.stages));
    const advisoryStage = advisoryAudit.stages.find((s) => s.id === "invariants");
    assert.equal(advisoryStage.status, "WARN");
    assert.equal(advisoryStage.metrics.defaultOnWiring, 1);
    assert.match(advisoryStage.detail, /default-on-wiring=1/);
    assert.equal(advisoryStage.defaultOnWiring.enabled, true);
    assert.equal(advisoryStage.defaultOnWiring.findings.length, 1);
    assert.equal(advisoryStage.defaultOnWiring.findings[0].code, "DEFAULT_ON_WIRING_VIOLATION");
    assert.equal(
      advisoryStage.findings.some((line) => line.startsWith("default-on-wiring: DEFAULT_ON_WIRING_VIOLATION")),
      true,
    );

    const strictAudit = await runAudit({ repo: cliRepo, stage: "invariants", strict: true });
    assert.equal(strictAudit.ok, false);
    const strictStage = strictAudit.stages.find((s) => s.id === "invariants");
    assert.equal(strictStage.status, "FAIL");
    assert.equal(strictStage.metrics.defaultOnWiring, 1);
    assert.equal(strictStage.findings.some((line) => line.includes("DEFAULT_ON_WIRING_VIOLATION")), true);

    const advisoryCli = runNode([OVERWATCH_BIN, "audit", "--repo", cliRepo, "--stage", "all", "--json"]);
    assert.equal(advisoryCli.status, 0, advisoryCli.stderr || advisoryCli.stdout);
    const advisoryPayload = JSON.parse(advisoryCli.stdout);
    assert.equal(advisoryPayload.ok, true);
    const advisoryCliStage = advisoryPayload.stages.find((s) => s.id === "invariants");
    assert.equal(advisoryCliStage.status, "WARN");
    assert.equal(advisoryCliStage.metrics.defaultOnWiring, 1);
    assert.match(advisoryCliStage.detail, /default-on-wiring=1/);

    const strictCli = runNode([OVERWATCH_BIN, "audit", "--repo", cliRepo, "--stage", "all", "--strict", "--json"]);
    assert.equal(strictCli.status, 1, strictCli.stderr || strictCli.stdout);
    const strictPayload = JSON.parse(strictCli.stdout);
    assert.equal(strictPayload.ok, false);
    const strictCliStage = strictPayload.stages.find((s) => s.id === "invariants");
    assert.equal(strictCliStage.status, "FAIL");
    assert.equal(strictCliStage.findings.some((line) => line.includes("DEFAULT_ON_WIRING_VIOLATION")), true);

    const doctorCfg = loadHarnessConfig(cliRepo);
    const doctorAudit = auditDocs(cliRepo, { cfg: doctorCfg });
    const baseDoctorOpts = {
      repo: cliRepo,
      minSystemFreeGiB: 0.001,
      redactPaths: true,
      t3: doctorAbsentT3(),
      cfg: doctorCfg,
      worktreeData: { worktrees: [] },
      precomputedProbes: fastDoctorProbes(),
      precomputedAudit: doctorAudit,
    };
    const advisoryDoctor = await runDoctor(baseDoctorOpts);
    const warnCheck = advisoryDoctor.checks.find((c) => c.name === "default-on-wiring");
    assert.ok(warnCheck);
    assert.equal(warnCheck.status, "WARN");
    assert.match(warnCheck.detail, /DEFAULT_ON_WIRING_VIOLATION/);

    const strictDoctor = await runDoctor({ ...baseDoctorOpts, strict: true });
    assert.equal(strictDoctor.checks.find((c) => c.name === "default-on-wiring").status, "FAIL");
  });
});

test("v1.3.11 default-on-wiring docs, skills, and adversarial-verifier prompt document Default-ON production wiring", () => {
  const verifierSkill = readRepoFile("harness/skills/overwatch-verifier/SKILL.md");
  for (const token of ["Operator-mandated production features must default ON once verified", "default = false", "legacy dual-path", "default-path non-mocked E2E proof"]) {
    assert.equal(verifierSkill.includes(token), true, `overwatch-verifier SKILL missing "${token}"`);
  }
  const gatesRef = readRepoFile("harness/skills/overwatch-verifier/references/adversarial-gates.md");
  assert.equal(gatesRef.includes("Default-ON production wiring"), true);
  assert.equal(gatesRef.includes("wiringCheck"), true);

  const pcSkill = readRepoFile("orchestrator/skills/pc-dev-workspace/SKILL.md");
  assert.equal(pcSkill.includes("research-and-verification"), true, "pc-dev-workspace must route verifier gates to its research/verification reference");
  assert.equal(pcSkill.includes("unwired/default-OFF"), true, "pc-dev-workspace must block unwired/default-OFF production code");
  const pcResearch = readRepoFile("orchestrator/skills/pc-dev-workspace/references/research-and-verification.md");
  for (const token of ["Wiring & Default-Path Check", "operator-mandated production features default ON once verified", "default = false", "legacy dual-path", "non-mocked E2E default-path proof"]) {
    assert.equal(pcResearch.includes(token), true, `pc-dev-workspace research reference missing "${token}"`);
  }
  const auditExplanation = readRepoFile("docs/explanation/multi-stage-audit-and-invariants.md");
  for (const token of ["default ON once verified", "default = false", "legacy dual-path", "auditDefaultOnWiring()", "DEFAULT_ON_WIRING_VIOLATION"]) {
    assert.equal(auditExplanation.includes(token), true, `explanation doc missing "${token}"`);
  }

  const fullPrompt = generatePrompt("adversarial-verifier");
  for (const token of ["Default-ON production wiring", "live production wiring", "non-mocked E2E", "default OFF"]) {
    assert.equal(fullPrompt.includes(token), true, `adversarial-verifier prompt missing "${token}"`);
  }
  const pointer = buildPromptPointer("adversarial-verifier", ".cache/briefs/example.md");
  assert.equal(pointer.length < 500, true, `pointer too long: ${pointer.length}`);
  assert.equal(pointer.includes("Default-ON play"), true);
});

test("v1.3.11 live repository passes strict auditDefaultOnWiring with zero findings", async () => {
  const live = auditDefaultOnWiring(REPO_ROOT, { strict: true });
  assert.equal(live.enabled, true);
  assert.equal(live.ok, true, JSON.stringify(live.findings.slice(0, 5)));
  assert.equal(live.findings.length, 0);
  assert.ok(live.filesScanned >= 5);
  assert.equal(
    readRepoFile("harness/tools/harness-config.mjs").includes("diataxisEnforce: false, // default-on-allow:"),
    true,
    "intentional brownfield Diataxis default must carry explicit inline waiver",
  );
  assert.equal(
    readRepoFile("harness/tools/harness-config.mjs").includes("swarmEnabled: false, // default-on-allow:"),
    true,
    "intentional opt-in swarm default must carry explicit inline waiver",
  );
  const audit = await runAudit({ repo: REPO_ROOT, stage: "invariants", strict: true });
  assert.equal(audit.ok, true, `audit invariants failed: ${audit.failed ? audit.failed.join(", ") : ""}`);
  const stage = audit.stages.find((s) => s.id === "invariants");
  assert.ok(stage);
  assert.equal(stage.metrics.defaultOnWiring, 0);
  assert.equal(stage.defaultOnWiring.findings.length, 0);
});
