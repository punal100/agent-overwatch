// v1.3.10 Slice 4: comprehensive unit, CLI subprocess, and edge-case tests for P24/P25/P26
// (cron tier, local-only rcloneConfigPath, tiered Drive freshness, living-doc archive P2 fixes,
// auditPromptHygiene wiring, cron rotation + protected cron worktree guardrails, lean @skill
// catalog, operator prompting guide, single-owner dedup, and release metadata parity).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  VALID_MODEL_TIERS,
  LOCAL_CONFIG_FILENAME,
  resolveModelTier,
  resolveAllModelTiers,
} from "../harness/tools/model-resolver.mjs";
import {
  DEFAULT_HARNESS_CONFIG,
  HarnessConfigError,
  cleanGitEnv,
  loadHarnessConfig,
  validateHarnessConfig,
} from "../harness/tools/harness-config.mjs";
import { detectUnknownConfigKeys } from "../harness/tools/control-plane.mjs";
import {
  buildSyncReceipt,
  inspectGitSyncState,
  parseSyncArgs,
  resolveRcloneConfig,
  runSync,
  writeLocalSyncReceipt,
} from "../harness/tools/drive-code-sync.mjs";
import {
  SESSION_RECORD_HELP,
  MODELS_HELP,
  auditStaleWorktrees,
  buildPromptPointer,
  collectWakeup,
  evaluateSessionHealth,
  formatWakeup,
  generatePrompt,
  readSessionState,
  recordSessionState,
  runAudit,
  runDoctor,
  sessionHealthThresholds,
  sessionStatePath,
} from "../harness/tools/overwatch.mjs";
import {
  ARCHIVE_HELP,
  archiveLivingDoc,
  runArchiveCli,
} from "../harness/tools/living-doc-archive.mjs";
import {
  auditDiataxis,
  auditDocs,
  auditPromptHygiene,
  auditSkillSpecs,
} from "../harness/tools/audit-guard.mjs";
import { scanTrackedFilesForPrivacy, scanTextForPrivacy } from "../harness/tools/privacy-scan.mjs";
import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const LIVING_ARCHIVE_BIN = path.join(REPO_ROOT, "harness", "tools", "living-doc-archive.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };
const NOW_MS = Date.parse("2026-12-16T12:00:00.000Z");
const REMOTE = "remote:Projects/App/code";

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

function writeJsonAt(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  return filePath;
}

function readRepoFile(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
}

function runNode(args, { cwd = REPO_ROOT, env } = {}) {
  return spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    timeout: 180000,
    windowsHide: true,
    env: env || process.env,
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
  runGit(repo, ["config", "user.name", "v1310 Test"]);
  writeFile(repo, "README.md", "# fixture repo\n");
  runGit(repo, ["add", "-A"]);
  runGit(repo, ["commit", "-q", "-m", "chore: fixture"]);
  return repo;
}

function captureConsole(fn) {
  const out = [];
  const err = [];
  const oldLog = console.log;
  const oldErr = console.error;
  const oldOutWrite = process.stdout.write;
  const oldErrWrite = process.stderr.write;
  console.log = (...args) => out.push(args.map(String).join(" "));
  console.error = (...args) => err.push(args.map(String).join(" "));
  process.stdout.write = (chunk) => {
    out.push(String(chunk));
    return true;
  };
  process.stderr.write = (chunk) => {
    err.push(String(chunk));
    return true;
  };
  try {
    const code = fn();
    let json = null;
    if (out.length > 0) {
      try {
        json = JSON.parse(out.join("\n"));
      } catch {
        json = null;
      }
    }
    return { code, out, err, json };
  } finally {
    console.log = oldLog;
    console.error = oldErr;
    process.stdout.write = oldOutWrite;
    process.stderr.write = oldErrWrite;
  }
}

function runSyncCaptured(opts) {
  return captureConsole(() => runSync(opts));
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

function extractFence(rel) {
  const text = readRepoFile(rel);
  const match = text.match(/```text\n([\s\S]*?)```/);
  assert.ok(match, `${rel} must contain a fenced text block`);
  return match[1];
}

function stateFixture(overrides = {}) {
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

// ---------------------------------------------------------------------------
// 1. Fifth cron model tier (P24 / Slice 1)
// ---------------------------------------------------------------------------

test("v1.3.10 cron tier: env > local > bulk fallback > T3 preference order, fail-closed errors, CLI shape, and 4-tier compatibility", () => {
  assert.deepEqual([...VALID_MODEL_TIERS], ["orchestrator", "bulk", "verifier-high", "verifier-bulk", "cron"]);
  withTemp("v1310-cron-tier-", (root) => {
    const repo = path.join(root, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const localPath = path.join(repo, LOCAL_CONFIG_FILENAME);
    const globalPath = path.join(root, "global.json");
    const t3Path = path.join(root, "settings.json");
    writeJsonAt(t3Path, {
      defaultModelSelection: { instanceId: "prov-default", model: "heavy", options: { thought_level: "xhigh" } },
      fallbackModelSelection: { instanceId: "prov-fast", model: "bulk-fast", options: { variant: "low" } },
    });
    const base = {
      repoRoot: repo,
      projectId: "p1",
      localConfigPath: localPath,
      globalConfigPath: globalPath,
      t3SettingsPath: t3Path,
      env: {},
      homedir: root,
    };
    writeJsonAt(localPath, {
      tiers: {
        orchestrator: "prov-local/orch#variant=high",
        bulk: "prov-local/bulk#variant=low",
        "verifier-high": "prov-local/vhigh",
        "verifier-bulk": "prov-local/vbulk",
        cron: "prov-cron/cron-model#variant=medium",
      },
    });

    for (const [tier, model] of [
      ["orchestrator", "orch"],
      ["bulk", "bulk"],
      ["verifier-high", "vhigh"],
      ["verifier-bulk", "vbulk"],
    ]) {
      const res = resolveModelTier({ ...base, tier });
      assert.equal(res.ok, true, `${tier}: ${res.error}`);
      assert.equal(res.source, "repo-local");
      assert.equal(res.modelSelection.instanceId, "prov-local");
      assert.equal(res.modelSelection.model, model);
    }

    const localCron = resolveModelTier({ ...base, tier: "cron" });
    assert.equal(localCron.ok, true, localCron.error);
    assert.equal(localCron.source, "repo-local");
    assert.deepEqual(localCron.modelSelection, {
      instanceId: "prov-cron",
      model: "cron-model",
      options: { variant: "medium" },
    });

    const envCron = resolveModelTier({
      ...base,
      tier: "cron",
      env: { OVERWATCH_MODEL_CRON: "prov-env/env-cron#variant=low" },
    });
    assert.equal(envCron.ok, true, envCron.error);
    assert.equal(envCron.source, "env");
    assert.deepEqual(envCron.modelSelection, {
      instanceId: "prov-env",
      model: "env-cron",
      options: { variant: "low" },
    });

    const badEnv = resolveModelTier({ ...base, tier: "cron", env: { OVERWATCH_MODEL_CRON: "not-a-valid-spec" } });
    assert.equal(badEnv.ok, false);
    assert.equal(badEnv.code, "MODEL_TIER_UNRESOLVED");
    assert.match(badEnv.error, /OVERWATCH_MODEL_CRON/);
    assert.match(badEnv.remediation, /OVERWATCH_MODEL_CRON/);

    const bulkWithCronEnv = resolveModelTier({
      ...base,
      tier: "bulk",
      env: { OVERWATCH_MODEL_CRON: "prov-env/env-cron" },
    });
    assert.equal(bulkWithCronEnv.ok, true, bulkWithCronEnv.error);
    assert.equal(bulkWithCronEnv.modelSelection.model, "bulk", "OVERWATCH_MODEL_CRON must only override cron");

    const common = [
      OVERWATCH_BIN,
      "models",
      "--repo",
      repo,
      "--local-config",
      localPath,
      "--global-config",
      globalPath,
      "--t3-settings",
      t3Path,
      "--json",
    ];
    const cli = runNode([...common, "--tier", "cron"]);
    assert.equal(cli.status, 0, cli.stderr || cli.stdout);
    const payload = JSON.parse(cli.stdout);
    assert.equal(payload.code, "MODEL_TIER_RESOLVED");
    assert.equal(payload.tier, "cron");
    assert.equal(payload.source, "repo-local");
    assert.deepEqual(payload.modelSelection, {
      instanceId: "prov-cron",
      model: "cron-model",
      options: { variant: "medium" },
    });

    const allCli = runNode([...common, "--all"]);
    assert.equal(allCli.status, 0, allCli.stderr || allCli.stdout);
    const allPayload = JSON.parse(allCli.stdout);
    assert.deepEqual(Object.keys(allPayload.tiers), [...VALID_MODEL_TIERS]);
    assert.equal(allPayload.tiers.cron.source, "repo-local");
    const allUnit = resolveAllModelTiers(base);
    assert.equal(allUnit.ok, true);
    assert.deepEqual(Object.keys(allUnit.tiers), [...VALID_MODEL_TIERS]);

    writeJsonAt(localPath, { tiers: { bulk: "prov-bulk/bulk-model#variant=low" } });
    const bulkFallback = resolveModelTier({ ...base, tier: "cron" });
    assert.equal(bulkFallback.ok, true, bulkFallback.error);
    assert.equal(bulkFallback.source, "repo-local");
    assert.equal(bulkFallback.modelSelection.model, "bulk-model");

    fs.rmSync(localPath, { force: true });
    const t3Fallback = resolveModelTier({ ...base, tier: "cron" });
    assert.equal(t3Fallback.ok, true, t3Fallback.error);
    assert.equal(t3Fallback.source, "t3-settings");
    assert.deepEqual(t3Fallback.modelSelection, {
      instanceId: "prov-fast",
      model: "bulk-fast",
      options: { variant: "low" },
    });
    assert.notEqual(t3Fallback.modelSelection.options.thought_level, "xhigh");

    writeJsonAt(t3Path, {
      defaultModelSelection: { instanceId: "prov-default", model: "heavy", options: { thought_level: "xhigh" } },
    });
    const noFallback = resolveModelTier({ ...base, tier: "cron" });
    assert.equal(noFallback.ok, false);
    assert.equal(noFallback.code, "MODEL_TIER_UNRESOLVED");
    assert.match(noFallback.remediation, /OVERWATCH_MODEL_CRON/);

    assert.match(MODELS_HELP, /cron/);
    assert.match(MODELS_HELP, /OVERWATCH_MODEL_CRON/);
  });
});

// ---------------------------------------------------------------------------
// 2. Local-only rcloneConfigPath (P24 / Slice 1)
// ---------------------------------------------------------------------------

test("v1.3.10 local-only rcloneConfigPath: precedence, tracked-config ignore, ambiguity/malformed fail-closed, and zero secret leakage", () => {
  withTemp("v1310-rclone-path-", (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const homeDir = path.join(dir, "home");
    const autoConfig = path.join(homeDir, ".config", "rclone", "rclone.conf");
    writeFile(homeDir, ".config/rclone/rclone.conf", "[auto]\ntype = drive\n");
    writeFile(repo, "cfg/local-rclone.conf", "[local]\ntype = drive\nsecret = SYNTHETIC_LOCAL_SECRET\n");
    writeFile(repo, "cfg/tracked-rclone.conf", "[tracked]\ntype = drive\n");
    writeFile(dir, "cli.conf", "[cli]\ntype = drive\nsecret = SYNTHETIC_CLI_SECRET\n");
    writeFile(dir, "env.conf", "[env]\ntype = drive\nsecret = SYNTHETIC_ENV_SECRET\n");
    const localConfigFile = path.join(repo, "cfg", "local-rclone.conf");
    const trackedConfigFile = path.join(repo, "cfg", "tracked-rclone.conf");
    const cliConfig = path.join(dir, "cli.conf");
    const envConfig = path.join(dir, "env.conf");
    writeJson(repo, ".agent-harness.json", { cockpit: "t3", rcloneConfigPath: "cfg/tracked-rclone.conf" });
    writeJson(repo, ".agent-harness.local.json", { rcloneConfigPath: "cfg/local-rclone.conf" });

    const base = { repo, env: {}, home: homeDir, platform: "linux" };
    assert.equal(resolveRcloneConfig(base), localConfigFile, "relative local rcloneConfigPath resolves against repo root");
    assert.equal(
      resolveRcloneConfig({ repoRoot: repo, env: {}, home: homeDir, platform: "linux" }),
      localConfigFile,
      "relative local rcloneConfigPath resolves against repoRoot callers",
    );
    assert.equal(
      resolveRcloneConfig({ ...base, env: { RCLONE_CONFIG: envConfig } }),
      envConfig,
      "RCLONE_CONFIG overrides local rcloneConfigPath",
    );
    assert.equal(
      resolveRcloneConfig({ ...base, config: cliConfig, env: { RCLONE_CONFIG: envConfig } }),
      cliConfig,
      "--config overrides env and local rcloneConfigPath",
    );
    assert.equal(resolveRcloneConfig({ ...base, config: path.join(dir, "missing-cli.conf") }), null);
    assert.equal(resolveRcloneConfig({ ...base, env: { RCLONE_CONFIG: path.join(dir, "missing-env.conf") } }), null);

    fs.rmSync(path.join(repo, ".agent-harness.local.json"), { force: true });
    assert.equal(resolveRcloneConfig(base), autoConfig, "tracked .agent-harness.json rcloneConfigPath must be ignored");
    assert.notEqual(resolveRcloneConfig(base), trackedConfigFile);

    const localCfgPath = path.join(repo, ".agent-harness.local.json");
    for (const badText of [
      "{not-json SYNTHETIC_BROKEN_JSON_SECRET",
      JSON.stringify({ rcloneConfigPath: "" }),
      JSON.stringify({ rcloneConfigPath: "   " }),
      JSON.stringify({ rcloneConfigPath: "cfg/missing.conf" }),
      JSON.stringify({ rcloneConfigPath: 42 }),
      JSON.stringify({ rcloneConfigPath: "cfg" }),
    ]) {
      fs.writeFileSync(localCfgPath, badText, "utf8");
      assert.equal(resolveRcloneConfig(base), null, `invalid local config must fail closed: ${badText}`);
    }

    fs.rmSync(localCfgPath, { force: true });
    fs.mkdirSync(localCfgPath, { recursive: true });
    assert.equal(resolveRcloneConfig(base), null, "non-file .agent-harness.local.json must fail closed");
    fs.rmSync(localCfgPath, { recursive: true, force: true });

    writeJsonAt(localCfgPath, { rcloneConfigPath: path.resolve(localConfigFile) });
    assert.equal(resolveRcloneConfig(base), path.resolve(localConfigFile), "absolute local rcloneConfigPath resolves as-is");

    const lockPath = path.join(dir, "sync.lock");
    const syncPlan = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--min-files", "1", "--json"]),
      lockPath,
      env: {},
      home: homeDir,
      platform: "linux",
    });
    assert.equal(syncPlan.code, 0, JSON.stringify(syncPlan));
    const planConfigIndex = syncPlan.json.command.indexOf("--config");
    assert.equal(syncPlan.json.command[planConfigIndex + 1], localConfigFile);
    const planText = `${syncPlan.out.join("\n")}\n${syncPlan.err.join("\n")}`;
    assert.equal(planText.includes("SYNTHETIC_LOCAL_SECRET"), false, "rclone credentials must never be printed");
    assert.equal(planText.includes("SYNTHETIC_CLI_SECRET"), false);

    fs.writeFileSync(localCfgPath, JSON.stringify({ rcloneConfigPath: "cfg/missing.conf" }), "utf8");
    const missingAudit = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--audit-workspace", "--json"]),
      env: {},
      home: homeDir,
      platform: "linux",
    });
    assert.equal(missingAudit.code, 4, JSON.stringify(missingAudit));
    assert.equal(missingAudit.json.code, "DRIVE_AUDIT_CONFIG_ERROR");
    assert.match(missingAudit.json.message, /rcloneConfigPath in \.agent-harness\.local\.json does not exist or is not a file/);
    assert.equal(`${missingAudit.out.join("\n")}\n${missingAudit.err.join("\n")}`.includes("SYNTHETIC_LOCAL_SECRET"), false);

    const syncApply = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--min-files", "1", "--apply", "--json"]),
      lockPath,
      rclone: [process.execPath, "-e", "0"],
      rcloneDetector: () => 0,
      env: {},
      home: homeDir,
      platform: "linux",
    });
    assert.equal(syncApply.code, 4, JSON.stringify(syncApply));
    assert.match(syncApply.json.message, /rcloneConfigPath in \.agent-harness\.local\.json does not exist or is not a file/);
    assert.equal(`${syncApply.out.join("\n")}\n${syncApply.err.join("\n")}`.includes("SYNTHETIC_LOCAL_SECRET"), false);

    fs.writeFileSync(localCfgPath, "{broken SYNTHETIC_BROKEN_JSON_SECRET", "utf8");
    const malformedAudit = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--audit-workspace", "--json"]),
      env: {},
      home: homeDir,
      platform: "linux",
    });
    assert.equal(malformedAudit.code, 4, JSON.stringify(malformedAudit));
    assert.equal(malformedAudit.json.code, "DRIVE_AUDIT_CONFIG_ERROR");
    assert.match(malformedAudit.json.message, /is malformed JSON/);
    assert.equal(malformedAudit.out.join("\n").includes("SYNTHETIC_BROKEN_JSON_SECRET"), false);

    const multiHome = path.join(dir, "home-multi");
    writeFile(multiHome, ".config/rclone/rclone.conf", "[one]\ntype = drive\nsecret = SYNTHETIC_MULTI_SECRET_ONE\n");
    writeFile(multiHome, ".rclone.conf", "[two]\ntype = drive\nsecret = SYNTHETIC_MULTI_SECRET_TWO\n");
    writeJsonAt(localCfgPath, {});
    const ambiguous = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--audit-workspace", "--json"]),
      env: {},
      home: multiHome,
      platform: "linux",
    });
    assert.equal(ambiguous.code, 4, JSON.stringify(ambiguous));
    assert.equal(ambiguous.json.code, "DRIVE_AUDIT_CONFIG_ERROR");
    assert.match(ambiguous.json.message, /Multiple rclone configs found/);
    assert.match(ambiguous.json.message, /--config <path>/);
    assert.match(ambiguous.json.message, /RCLONE_CONFIG/);
    assert.match(ambiguous.json.message, /rcloneConfigPath/);
    assert.match(ambiguous.json.message, /\.agent-harness\.local\.json/);
    const ambiguousText = `${ambiguous.out.join("\n")}\n${ambiguous.err.join("\n")}`;
    assert.equal(ambiguousText.includes("SYNTHETIC_MULTI_SECRET_ONE"), false);
    assert.equal(ambiguousText.includes("SYNTHETIC_MULTI_SECRET_TWO"), false);

    const singleHome = path.join(dir, "home-single");
    writeFile(singleHome, ".config/rclone/rclone.conf", "[single]\ntype = drive\n");
    fs.rmSync(localCfgPath, { force: true });
    assert.equal(resolveRcloneConfig({ ...base, home: singleHome }), path.join(singleHome, ".config", "rclone", "rclone.conf"));
    assert.ok(fs.existsSync(autoConfig));

    const ambiguityHome = path.join(dir, "home-ambiguous");
    writeFile(ambiguityHome, ".config/rclone/rclone.conf", "[one]\ntype = drive\n");
    writeFile(ambiguityHome, ".rclone.conf", "[two]\ntype = drive\n");
    assert.equal(
      resolveRcloneConfig({ ...base, home: ambiguityHome }),
      null,
      "exported resolver must fail closed on auto-discovery ambiguity",
    );

    writeJsonAt(localCfgPath, { rcloneConfigPath: "cfg/local-rclone.conf" });
    const bundleDir = path.join(dir, "complete-bundle");
    fs.mkdirSync(bundleDir, { recursive: true });
    writeFile(bundleDir, "summary.txt", "done\n");
    const mockLog = path.join(dir, "rclone-args.jsonl");
    const mockScript = writeFile(
      dir,
      "mock-rclone.cjs",
      `const fs = require("node:fs");\nfs.appendFileSync(${JSON.stringify(mockLog)}, JSON.stringify(process.argv.slice(2)) + "\\n");\n`,
    );
    const completeRun = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", "remote:Projects/App/results/run-1", "--write-complete", bundleDir, "--apply", "--json"]),
      lockPath,
      rclone: [process.execPath, mockScript],
      rcloneDetector: () => 0,
      env: {},
      home: homeDir,
      platform: "linux",
    });
    assert.equal(completeRun.code, 0, JSON.stringify(completeRun));
    assert.equal(completeRun.json.status, "uploaded");
    const completeCalls = fs.readFileSync(mockLog, "utf8").trim().split("\n").map((line) => JSON.parse(line));
    const bundleCall = completeCalls.find((args) => args[0] === "copy");
    assert.ok(bundleCall, "write-complete must copy the bundle to the remote");
    assert.equal(bundleCall[bundleCall.indexOf("--config") + 1], localConfigFile, "write-complete bundle copy must use local-only rcloneConfigPath");
    const markerCall = completeCalls.find((args) => args[0] === "copyto" && args.some((arg) => arg.includes("_COMPLETE.json")));
    assert.ok(markerCall, "write-complete must upload the completion marker last");
    assert.equal(markerCall[markerCall.indexOf("--config") + 1], localConfigFile, "write-complete marker copyto must use local-only rcloneConfigPath");
  });
});

test("v1.3.10 plan mode fails closed on invalid, malformed, ambiguous, and tracked local rclone config", () => {
  withTemp("v1310-plan-rclone-failclosed-", (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const emptyHome = path.join(dir, "home-empty");
    fs.mkdirSync(emptyHome, { recursive: true });
    writeFile(repo, "cfg/local-rclone.conf", "[local]\ntype = drive\nsecret = SYNTHETIC_LOCAL_SECRET\n");
    const localCfgPath = path.join(repo, ".agent-harness.local.json");
    const lockPath = path.join(dir, "sync.lock");
    const planOpts = (home = emptyHome) => ({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--min-files", "1", "--json"]),
      lockPath,
      env: {},
      home,
      platform: "linux",
    });
    const assertPlanError = (res, pattern, label) => {
      assert.equal(res.code, 4, `${label}: ${JSON.stringify(res)}`);
      assert.equal(res.json.status, "error", `${label}: plan mode must emit a structured error`);
      assert.match(res.json.message, pattern, `${label}: unexpected error message`);
      const text = `${res.out.join("\n")}\n${res.err.join("\n")}`;
      assert.equal(text.includes("SYNTHETIC_LOCAL_SECRET"), false, `${label}: plan errors must never leak config secrets`);
      assert.equal(text.includes("SYNTHETIC_BROKEN_JSON_SECRET"), false, `${label}: plan errors must never echo malformed local config contents`);
    };

    writeJsonAt(localCfgPath, { rcloneConfigPath: "cfg/missing.conf" });
    assertPlanError(runSyncCaptured(planOpts()), /rcloneConfigPath in \.agent-harness\.local\.json does not exist or is not a file/, "missing local config path");

    fs.writeFileSync(localCfgPath, "{broken SYNTHETIC_BROKEN_JSON_SECRET", "utf8");
    assertPlanError(runSyncCaptured(planOpts()), /is malformed JSON/, "malformed local config");

    writeJsonAt(localCfgPath, { rcloneConfigPath: 42 });
    assertPlanError(runSyncCaptured(planOpts()), /must be a non-empty string/, "invalid local config type");

    const multiHome = path.join(dir, "home-multi");
    writeFile(multiHome, ".config/rclone/rclone.conf", "[one]\ntype = drive\nsecret = SYNTHETIC_MULTI_SECRET_ONE\n");
    writeFile(multiHome, ".rclone.conf", "[two]\ntype = drive\nsecret = SYNTHETIC_MULTI_SECRET_TWO\n");
    writeJsonAt(localCfgPath, {});
    const ambiguous = runSyncCaptured(planOpts(multiHome));
    assertPlanError(ambiguous, /Multiple rclone configs found/, "ambiguous auto-discovery");
    const ambiguousText = `${ambiguous.out.join("\n")}\n${ambiguous.err.join("\n")}`;
    assert.equal(ambiguousText.includes("SYNTHETIC_MULTI_SECRET_ONE"), false);
    assert.equal(ambiguousText.includes("SYNTHETIC_MULTI_SECRET_TWO"), false);

    writeJsonAt(localCfgPath, { rcloneConfigPath: "cfg/local-rclone.conf" });
    runGit(repo, ["add", ".agent-harness.local.json"]);
    assert.equal(resolveRcloneConfig({ repo, env: {}, home: emptyHome, platform: "linux" }), null, "tracked .agent-harness.local.json must fail closed");
    assertPlanError(runSyncCaptured(planOpts()), /is tracked by git/, "tracked local config");

    const nonGit = path.join(dir, "plain-non-git");
    writeFile(nonGit, "cfg/local-rclone.conf", "[local]\ntype = drive\n");
    writeJsonAt(path.join(nonGit, ".agent-harness.local.json"), { rcloneConfigPath: "cfg/local-rclone.conf" });
    assert.equal(
      resolveRcloneConfig({ repo: nonGit, env: {}, home: emptyHome, platform: "linux" }),
      path.resolve(nonGit, "cfg", "local-rclone.conf"),
      "non-git temp directories keep resolving untracked local configs",
    );
  });
});

test("v1.3.10 doctor rclone-config: --repo <dir> from another cwd reads <dir>/.agent-harness.local.json and ambiguity fails closed", () => {
  withTemp("v1310-doctor-rclone-", (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const otherCwd = path.join(dir, "other-cwd");
    fs.mkdirSync(otherCwd, { recursive: true });
    const homeDir = path.join(dir, "home-empty");
    fs.mkdirSync(homeDir, { recursive: true });
    writeFile(repo, "cfg/local-rclone.conf", "[local]\ntype = drive\n");
    writeJson(repo, ".agent-harness.local.json", { rcloneConfigPath: "cfg/local-rclone.conf" });
    const baseEnv = {
      ...process.env,
      HOME: homeDir,
      USERPROFILE: homeDir,
      XDG_CONFIG_HOME: path.join(homeDir, ".config"),
      APPDATA: path.join(homeDir, "AppData", "Roaming"),
      RCLONE_CONFIG: "",
    };
    const doctor = runNode([OVERWATCH_BIN, "doctor", "--repo", repo, "--min-free-gib", "0.001", "--json"], { cwd: otherCwd, env: baseEnv });
    assert.ok(doctor.stdout.trim(), `doctor must emit JSON: ${doctor.stderr}`);
    const payload = JSON.parse(doctor.stdout);
    const rcloneCheck = payload.checks.find((check) => check.name === "rclone-config");
    assert.ok(rcloneCheck, "doctor JSON must include rclone-config check");
    assert.equal(rcloneCheck.status, "PASS", `doctor --repo from another cwd must resolve <repo>/.agent-harness.local.json (got ${JSON.stringify(rcloneCheck)})`);

    const ambiguousHome = path.join(dir, "home-ambiguous");
    writeFile(ambiguousHome, ".config/rclone/rclone.conf", "[one]\ntype = drive\n");
    writeFile(ambiguousHome, ".rclone.conf", "[two]\ntype = drive\n");
    writeJson(repo, ".agent-harness.local.json", {});
    const ambiguousEnv = {
      ...baseEnv,
      HOME: ambiguousHome,
      USERPROFILE: ambiguousHome,
      XDG_CONFIG_HOME: path.join(ambiguousHome, ".config"),
      APPDATA: path.join(ambiguousHome, "AppData", "Roaming"),
    };
    const ambiguousDoctor = runNode([OVERWATCH_BIN, "doctor", "--repo", repo, "--min-free-gib", "0.001", "--json"], { cwd: otherCwd, env: ambiguousEnv });
    assert.ok(ambiguousDoctor.stdout.trim(), `doctor must emit JSON on ambiguity: ${ambiguousDoctor.stderr}`);
    const ambiguousPayload = JSON.parse(ambiguousDoctor.stdout);
    const ambiguousCheck = ambiguousPayload.checks.find((check) => check.name === "rclone-config");
    assert.ok(ambiguousCheck, "doctor JSON must include rclone-config check on ambiguity");
    assert.equal(ambiguousCheck.status, "WARN", "ambiguous auto-discovered rclone configs must fail closed in doctor");
  });
});

// ---------------------------------------------------------------------------
// 3. Tiered Drive freshness (P24 / Slice 1)
// ---------------------------------------------------------------------------

test("v1.3.10 tiered Drive freshness: advisory midwave lag, STALE_HEAD escalation on age or dirtiness, and 24h RECEIPT_STALE", async () => {
  await withTemp("v1310-drive-freshness-", async (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const git = inspectGitSyncState(repo);
    assert.match(git.head, /^[0-9a-f]{7,40}$/i);
    const writeReceipt = (syncedAt, dirty = false, head = "0000000") => {
      writeLocalSyncReceipt(repo, buildSyncReceipt({
        head,
        branch: git.branch,
        dirty,
        mode: "copy",
        remote: REMOTE,
        files: ["file-00.txt"],
        bytes: 10,
        skipped: 0,
        skippedByReason: {},
        syncedAt,
      }));
    };
    const at = (iso) => new Date(iso).toISOString();

    writeReceipt(at("2026-12-16T10:00:00.000Z"), false);
    const lag = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true }, { nowMs: NOW_MS });
    assert.equal(lag.drive.receipt.present, true);
    assert.equal(lag.drive.receipt.stale, false);
    assert.equal(lag.drive.receipt.reason, null);
    assert.equal(lag.ok, true, "advisory midwave lag must not fail wakeup --strict");
    assert.equal(lag.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), true);
    assert.equal(lag.warnings.includes("DRIVE_CODE_STALE_HEAD"), false);
    assert.equal(lag.warnings.includes("DRIVE_CODE_RECEIPT_STALE"), false);
    assert.equal(lag.critical.includes("DRIVE_CODE_MIDWAVE_LAG"), false);
    const formattedLag = formatWakeup(lag);
    assert.match(formattedLag, /DRIVE_CODE_MIDWAVE_LAG/);
    assert.equal(/Drive Receipt:[^\n]*STALE/.test(formattedLag), false);

    writeReceipt(at("2026-12-16T06:00:00.000Z"), false);
    const exactBoundary = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: NOW_MS });
    assert.equal(exactBoundary.drive.receipt.ageHours, 6);
    assert.equal(exactBoundary.drive.receipt.stale, true, "age >= midwaveLagWarnHours escalates to stale head");
    assert.match(exactBoundary.drive.receipt.reason, /head-mismatch/);
    assert.equal(exactBoundary.warnings.includes("DRIVE_CODE_STALE_HEAD"), true);
    assert.equal(exactBoundary.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), false);
    assert.equal(exactBoundary.warnings.includes("DRIVE_CODE_RECEIPT_STALE"), false);

    writeReceipt(at("2026-12-16T11:00:00.000Z"), true);
    const dirty = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: NOW_MS });
    assert.equal(dirty.drive.receipt.stale, true);
    assert.equal(dirty.warnings.includes("DRIVE_CODE_STALE_HEAD"), true);
    assert.equal(dirty.warnings.includes("DRIVE_CODE_DIRTY_SYNC"), true);
    assert.equal(dirty.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), false);

    writeReceipt(at("2026-12-15T12:00:00.000Z"), false);
    const stale24 = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: NOW_MS });
    assert.equal(stale24.drive.receipt.stale, true);
    assert.match(stale24.drive.receipt.reason, /receipt-age/);
    assert.equal(stale24.warnings.includes("DRIVE_CODE_RECEIPT_STALE"), true);
    assert.equal(stale24.warnings.includes("DRIVE_CODE_STALE_HEAD"), true);
    assert.equal(stale24.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), false);

    assert.equal(DEFAULT_HARNESS_CONFIG.drive.midwaveLagWarnHours, 6);
    validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));
    const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
    assert.equal(example.drive.midwaveLagWarnHours, DEFAULT_HARNESS_CONFIG.drive.midwaveLagWarnHours);
    for (const bad of [0, -2, Infinity, NaN, "6", null]) {
      assert.throws(
        () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), drive: { midwaveLagWarnHours: bad } }),
        (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG" && /drive\.midwaveLagWarnHours/.test(err.message),
        `drive.midwaveLagWarnHours=${String(bad)} must fail closed`,
      );
    }
    const cfgRepo = path.join(dir, "cfg-repo");
    writeJson(cfgRepo, ".agent-harness.json", { cockpit: "t3", t3: { mode: "disabled" }, drive: { midwaveLagWarnHours: 2.5 } });
    assert.equal(loadHarnessConfig(cfgRepo).drive.midwaveLagWarnHours, 2.5);
    writeJson(cfgRepo, ".agent-harness.json", { cockpit: "t3", t3: { mode: "disabled" }, drive: {} });
    assert.equal(loadHarnessConfig(cfgRepo).drive.midwaveLagWarnHours, 6, "partial drive object deep-merges over defaults");
    const unknown = detectUnknownConfigKeys({ drive: { midwaveLagWarnHours: 6, bogus: 1 } });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.unknownKeys.some((entry) => entry.path === "drive.bogus"), true);
  });
});

// ---------------------------------------------------------------------------
// 4. living-doc-archive.mjs P2 fixes (P24 / Slice 1)
// ---------------------------------------------------------------------------

test("v1.3.10 living-doc-archive P2: open parent subtasks survive at every nesting depth and standalone CLI --redact-paths errors redact", () => {
  withTemp("v1310-archive-p2-", (repo) => {
    const lines = [
      "# TODO",
      "",
      "## Active",
      "",
      "- [ ] Open parent keep me",
      "  - [x] child done two spaces KEEP_CHILD_2",
      "    - [x] grandchild done four spaces KEEP_GRAND_4",
      "      - [ ] open grandchild KEEP_OPEN_GRAND",
      "        - [x] checked under nested open KEEP_DEEP_UNDER_OPEN",
      "\t- [x] tab child done KEEP_TAB_CHILD",
      "  plain continuation KEEP_CONTINUATION",
      "  - plain sub-bullet KEEP_PLAIN_SUB",
      "- [ ] Another open parent",
      "  - [x] nested checked KEEP_NESTED_CHECKED",
      "  - [ ] nested open child KEEP_NESTED_OPEN",
      "    - [x] checked under nested open child KEEP_UNDER_NESTED_OPEN",
      "",
      "## Done",
      "",
      "- [x] Completed top-level parent ARCHIVE_PARENT",
      "  - [x] Completed child of completed parent ARCHIVE_CHILD",
      ...Array.from({ length: 28 }, (_, i) => `- [x] Completed historical item ${i} ${"q".repeat(48)}`),
      "",
    ];
    writeFile(repo, "TODO.md", lines.join("\n"));

    const result = archiveLivingDoc({
      repoRoot: repo,
      filePath: "TODO.md",
      maxBytes: 900,
      watermarkBytes: 600,
      date: "2026-12-16",
      apply: true,
    });
    assert.equal(result.action, "archive");
    assert.equal(result.applied, true);
    assert.ok(result.archivedItems >= 1);
    const active = fs.readFileSync(path.join(repo, "TODO.md"), "utf8");
    const shard = fs.readFileSync(path.join(repo, result.archivePath), "utf8");
    for (const token of [
      "- [ ] Open parent keep me",
      "child done two spaces KEEP_CHILD_2",
      "grandchild done four spaces KEEP_GRAND_4",
      "open grandchild KEEP_OPEN_GRAND",
      "checked under nested open KEEP_DEEP_UNDER_OPEN",
      "tab child done KEEP_TAB_CHILD",
      "plain continuation KEEP_CONTINUATION",
      "plain sub-bullet KEEP_PLAIN_SUB",
      "- [ ] Another open parent",
      "nested checked KEEP_NESTED_CHECKED",
      "nested open child KEEP_NESTED_OPEN",
      "checked under nested open child KEEP_UNDER_NESTED_OPEN",
    ]) {
      assert.equal(active.includes(token), true, `open parent block must stay intact in active doc: ${token}`);
      const bare = token.replace(/^- \[[ x]\] /, "");
      assert.equal(shard.includes(bare), false, `nested task must never detach into the archive shard: ${token}`);
    }
    assert.equal(active.includes("ARCHIVE_PARENT"), false, "completed top-level block must still archive");
    assert.equal(shard.includes("Completed top-level parent ARCHIVE_PARENT"), true);
    assert.equal(shard.includes("Completed child of completed parent ARCHIVE_CHILD"), true);
    assert.ok(result.remainingOpenItems >= 4);

    const textError = spawnSync(
      process.execPath,
      [LIVING_ARCHIVE_BIN, "--repo", repo, "--file", "TODO.md", "--date", repo, "--redact-paths"],
      { encoding: "utf8", timeout: 180000, windowsHide: true },
    );
    assert.equal(textError.status, 1, textError.stdout);
    const textOut = `${textError.stdout}\n${textError.stderr}`;
    assert.equal(textOut.includes("ARCHIVE_INVALID_DATE"), true, textOut);
    assert.equal(textOut.includes(repo), false, "standalone text error output must redact the raw repo path");
    assert.equal(textOut.includes("<repo>"), true);

    const jsonError = spawnSync(
      process.execPath,
      [LIVING_ARCHIVE_BIN, "--repo", repo, "--file", "TODO.md", "--date", repo, "--redact-paths", "--json"],
      { encoding: "utf8", timeout: 180000, windowsHide: true },
    );
    assert.equal(jsonError.status, 1, jsonError.stdout);
    const payload = JSON.parse(jsonError.stderr);
    assert.equal(payload.code, "ARCHIVE_INVALID_DATE");
    assert.equal(payload.message.includes(repo), false, "standalone JSON error message must redact the raw repo path");
    assert.equal(payload.message.includes("<repo>"), true);
    assert.equal(`${jsonError.stdout}\n${jsonError.stderr}`.includes(repo), false);

    const parseOut = [];
    const parseErr = [];
    const parseCode = runArchiveCli(
      ["--repo", repo, "--file", "TODO.md", "--max-bytes", repo, "--redact-paths", "--json"],
      { out: (line) => parseOut.push(String(line)), err: (line) => parseErr.push(String(line)) },
    );
    assert.equal(parseCode, 1);
    const parsePayload = JSON.parse(parseErr.join("\n"));
    assert.equal(parsePayload.code, "ARCHIVE_INVALID_ARGS");
    assert.equal(parsePayload.message.includes(repo), false, "pre-option parse errors must also redact the repo path");
    assert.equal(parsePayload.message.includes("<repo>"), true);
    assert.equal(`${parseOut.join("\n")}\n${parseErr.join("\n")}`.includes(repo), false);
    assert.equal(ARCHIVE_HELP.includes("--redact-paths"), true, "archive help must document --redact-paths");
  });
});

// ---------------------------------------------------------------------------
// 5. auditPromptHygiene (P24 / Slice 2)
// ---------------------------------------------------------------------------

test("v1.3.10 auditPromptHygiene: three detectors, config validation/deep-merge, advisory vs --strict wiring, and live repo 0 findings", async () => {
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.audit.promptHygiene, {
    enabled: true,
    foreignProjectTerms: [],
    maxNegativeConstraintRatio: 0.35,
    maxNegativeLines: 12,
    maxInlinePromptChars: 1800,
  });
  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(example.audit.promptHygiene, DEFAULT_HARNESS_CONFIG.audit.promptHygiene);
  const cfgDoc = readRepoFile("docs/reference/configuration.md");
  for (const key of [
    "audit.promptHygiene",
    "foreignProjectTerms",
    "maxNegativeConstraintRatio",
    "maxNegativeLines",
    "maxInlinePromptChars",
    "PROMPT_FOREIGN_TERM_LEAK",
    "PROMPT_NEGATIVE_CONSTRAINT_DENSITY",
    "PROMPT_OVERSIZED_INLINE_CARD",
  ]) {
    assert.equal(cfgDoc.includes(key), true, `configuration reference must document ${key}`);
  }

  await withTemp("v1310-prompt-hygiene-", async (root) => {
    const repo = path.join(root, "repo");
    writeFile(repo, "AGENTS.md", "# Agents\n\nVerify live state first and always record evidence.\n");
    writeFile(repo, "orchestrator/workflows/wakeup.md", "```text\nObjective: supervise and verify live state.\n```\n");
    writeFile(repo, "orchestrator/skills/demo/SKILL.md", "---\nname: demo\ndescription: Use when demo.\n---\n# Demo\n\nPrefer pointers over inline prose.\n");
    writeFile(repo, "harness/skills/demo/SKILL.md", "---\nname: demo\ndescription: Use when demo.\n---\n# Demo\n\nRun verification.\n");
    writeFile(repo, "harness/templates/TEMPLATE.md", "Keep prompts pointer-first.\n");
    writeFile(repo, "docs/reference/requirements/operator-words.md", "NEVER edit this mirror; Acme foreign historical text.\n");
    writeFile(repo, "docs/releases/v1.3.9.md", "NEVER mention Acme in archived release notes.\n");
    writeFile(repo, "orchestrator/skills/demo/archive/old.md", "NEVER edit ACME archival notes.\n");

    const clean = auditPromptHygiene(repo, { strict: true });
    assert.equal(clean.ok, true, JSON.stringify(clean.findings));
    assert.equal(clean.filesScanned, 5, "only active prompt/skill/workflow/template surfaces are scanned");
    assert.equal(clean.cardsScanned, 1);
    assert.deepEqual(clean.findings, []);

    writeFile(repo, "harness/templates/TEMPLATE.md", "Keep Acme and go workflows; ACMECORP and Google stay clean.\n");
    const foreignCfg = {
      audit: { promptHygiene: { foreignProjectTerms: ["Acme", "go", "", "  "] } },
      strict: true,
    };
    const leaked = auditPromptHygiene(repo, foreignCfg);
    assert.equal(leaked.ok, false);
    const leaks = leaked.findings.filter((f) => f.code === "PROMPT_FOREIGN_TERM_LEAK");
    assert.deepEqual(
      leaks.map((f) => `${f.file}:${f.line}:${f.term}`),
      ["harness/templates/TEMPLATE.md:1:Acme", "harness/templates/TEMPLATE.md:1:go"],
      "terms are case-insensitive and boundary-safe; empty terms are skipped",
    );
    assert.match(leaks[0].message, /PROMPT_FOREIGN_TERM_LEAK/);
    assert.equal(leaks[0].line, 1);
    writeFile(repo, "harness/templates/TEMPLATE.md", "Keep prompts pointer-first.\n");

    const thirteenBare = Array.from({ length: 13 }, (_, i) => `NEVER edit frozen file ${i}.`).join("\n");
    writeFile(repo, "AGENTS.md", `# Agents\n\n${thirteenBare}\n`);
    const advisory = auditPromptHygiene(repo, { strict: false });
    assert.equal(advisory.ok, true, "non-strict findings stay advisory");
    assert.equal(advisory.findings.some((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY"), true);
    const dense = auditPromptHygiene(repo, { strict: true });
    assert.equal(dense.ok, false);
    const density = dense.findings.find((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY");
    assert.ok(density);
    assert.equal(density.file, "AGENTS.md");
    assert.equal(density.bareNegativeLines, 13);
    assert.equal(density.instructionLines, 13);
    assert.equal(density.ratio, 1);
    assert.match(density.message, /pair each prohibition with a positive alternative/i);

    const ratioLines = [
      "NEVER alter config.",
      "DO NOT touch frozen files.",
      "FORBIDDEN: edit schema.",
      "MUST NOT delete ledger.",
      "Always verify.",
      "Prefer pointers.",
      "Verify evidence.",
    ].join("\n");
    writeFile(repo, "AGENTS.md", `# Agents\n\n${ratioLines}\n`);
    const ratioFinding = auditPromptHygiene(repo, { strict: true }).findings.find((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY");
    assert.ok(ratioFinding, "four bare lines among seven instruction lines exceed the 0.35 ratio");
    assert.equal(ratioFinding.bareNegativeLines, 4);
    assert.equal(ratioFinding.instructionLines, 7);
    assert.equal(ratioFinding.ratio > 0.35, true);

    const manyPositive = Array.from({ length: 30 }, (_, i) => `Always verify evidence item ${i}.`).join("\n");
    writeFile(repo, "AGENTS.md", `# Agents\n\n${thirteenBare}\n${manyPositive}\n`);
    const lineCountFinding = auditPromptHygiene(repo, { strict: true }).findings.find((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY");
    assert.ok(lineCountFinding, "more than 12 bare lines must trigger even when ratio is low");
    assert.equal(lineCountFinding.bareNegativeLines, 13);
    assert.equal(lineCountFinding.instructionLines, 43);
    assert.equal(lineCountFinding.ratio < 0.35, true);

    writeFile(repo, "AGENTS.md", "# Agents\n\nNever edit frozen files; always prefer pointers instead.\nDO NOT touch schema; use the migration path instead.\n");
    const paired = auditPromptHygiene(repo, { strict: true });
    assert.equal(paired.findings.some((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY"), false, "paired positive alternatives clear density");

    writeFile(repo, "AGENTS.md", `# Agents\n\n${Array.from({ length: 12 }, () => "NEVER edit frozen file.").join("\n")}\n`);
    const boundaryNoFlag = auditPromptHygiene(repo, {
      audit: { promptHygiene: { maxNegativeConstraintRatio: 1 } },
      strict: true,
    });
    assert.equal(boundaryNoFlag.findings.some((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY"), false, "12 bare lines at maxLines 12 with ratio 1 must not flag");
    writeFile(repo, "AGENTS.md", `# Agents\n\n${thirteenBare}\n`);
    const boundaryFlag = auditPromptHygiene(repo, {
      audit: { promptHygiene: { maxNegativeConstraintRatio: 1 } },
      strict: true,
    });
    assert.equal(boundaryFlag.findings.some((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY"), true);
    writeFile(repo, "AGENTS.md", "# Agents\n\nVerify live state and always record evidence.\n");

    writeFile(repo, "orchestrator/workflows/wakeup.md", `\`\`\`text\n${"x".repeat(1800)}\n\`\`\`\n`);
    const atLimit = auditPromptHygiene(repo, { strict: true });
    assert.equal(atLimit.findings.some((f) => f.code === "PROMPT_OVERSIZED_INLINE_CARD"), false, "1800-char card is within the default cap");
    writeFile(repo, "orchestrator/workflows/wakeup.md", `\`\`\`text\n${"x".repeat(1801)}\n\`\`\`\n`);
    const oversized = auditPromptHygiene(repo, { strict: true });
    assert.equal(oversized.ok, false);
    const card = oversized.findings.find((f) => f.code === "PROMPT_OVERSIZED_INLINE_CARD");
    assert.ok(card);
    assert.equal(card.file, "orchestrator/workflows/wakeup.md");
    assert.equal(card.line, 1);
    assert.equal(card.chars, 1801);
    assert.equal(card.limit, 1800);
    assert.match(card.message, /pointer-first semantic skill/i);
    const customCard = auditPromptHygiene(repo, {
      audit: { promptHygiene: { maxInlinePromptChars: 100 } },
      strict: true,
    }).findings.find((f) => f.code === "PROMPT_OVERSIZED_INLINE_CARD");
    assert.ok(customCard);
    assert.equal(customCard.limit, 100);
    writeFile(repo, "docs/how-to/huge.md", `\`\`\`text\n${"y".repeat(5000)}\n\`\`\`\n`);
    assert.equal(
      auditPromptHygiene(repo, { strict: true }).findings.some((f) => f.code === "PROMPT_OVERSIZED_INLINE_CARD" && f.file === "docs/how-to/huge.md"),
      false,
      "only orchestrator/workflows/*.md cards are scanned for size",
    );
    writeFile(repo, "orchestrator/workflows/wakeup.md", "```text\nObjective: supervise and verify live state.\n```\n");

    const disabled = auditPromptHygiene(repo, { audit: { promptHygiene: { enabled: false } }, strict: true });
    assert.equal(disabled.ok, true);
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.filesScanned, 0);
    assert.equal(disabled.findings.length, 0);

    for (const bad of [
      { enabled: "yes" },
      { foreignProjectTerms: "Acme" },
      { foreignProjectTerms: [123] },
      { maxNegativeConstraintRatio: 0 },
      { maxNegativeConstraintRatio: 1.5 },
      { maxNegativeLines: 0 },
      { maxInlinePromptChars: 1.5 },
    ]) {
      assert.throws(
        () => auditPromptHygiene(repo, { audit: { promptHygiene: bad } }),
        (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG",
        JSON.stringify(bad),
      );
    }

    const cfgRepo = path.join(root, "cfg-repo");
    writeJson(cfgRepo, ".agent-harness.json", {
      audit: { promptHygiene: { foreignProjectTerms: ["Acme"], maxNegativeLines: 7 } },
    });
    const merged = loadHarnessConfig(cfgRepo);
    assert.deepEqual(merged.audit.promptHygiene, {
      enabled: true,
      foreignProjectTerms: ["Acme"],
      maxNegativeConstraintRatio: 0.35,
      maxNegativeLines: 7,
      maxInlinePromptChars: 1800,
    });
    validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));
    for (const patch of [
      { audit: { promptHygiene: null } },
      { audit: { promptHygiene: { enabled: "yes" } } },
      { audit: { promptHygiene: { foreignProjectTerms: "Acme" } } },
      { audit: { promptHygiene: { maxNegativeConstraintRatio: 0 } } },
      { audit: { promptHygiene: { maxNegativeLines: 0 } } },
      { audit: { promptHygiene: { maxInlinePromptChars: 1.5 } } },
    ]) {
      assert.throws(
        () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), ...patch }),
        (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG",
        JSON.stringify(patch),
      );
    }
    const unknown = detectUnknownConfigKeys({ audit: { promptHygiene: { enabled: true, bogus: 1 } } });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.unknownKeys.some((entry) => entry.path === "audit.promptHygiene.bogus"), true);

    const cliRepo = path.join(root, "cli-repo");
    writeFile(cliRepo, "AGENTS.md", `# Agents\n\n${thirteenBare}\n`);
    fs.mkdirSync(path.join(cliRepo, ".cache"), { recursive: true });
    const advisoryAudit = runNode([OVERWATCH_BIN, "audit", "--repo", cliRepo, "--stage", "invariants", "--json"]);
    assert.equal(advisoryAudit.status, 0, advisoryAudit.stderr);
    const advisoryPayload = JSON.parse(advisoryAudit.stdout);
    const advisoryStage = advisoryPayload.stages.find((s) => s.id === "invariants");
    assert.equal(advisoryStage.status, "WARN");
    assert.equal(advisoryStage.metrics.promptHygiene, 1);
    assert.match(advisoryStage.detail, /promptHygiene=1/);
    assert.equal(advisoryStage.promptHygiene.findings.some((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY"), true);

    const strictAudit = runNode([OVERWATCH_BIN, "audit", "--repo", cliRepo, "--stage", "invariants", "--strict", "--json"]);
    assert.equal(strictAudit.status, 1, strictAudit.stderr);
    const strictPayload = JSON.parse(strictAudit.stdout);
    const strictStage = strictPayload.stages.find((s) => s.id === "invariants");
    assert.equal(strictStage.status, "FAIL");
    assert.equal(strictStage.findings.some((line) => line.includes("PROMPT_NEGATIVE_CONSTRAINT_DENSITY")), true);

    const doctorAbsent = {
      status: "absent",
      bin: null,
      version: null,
      reachable: false,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees: [],
      reason: "t3-not-found",
    };
    const doctorCfg = loadHarnessConfig(cliRepo);
    const doctorAudit = auditDocs(cliRepo, { cfg: doctorCfg });
    const advisoryDoctor = await runDoctor({
      repo: cliRepo,
      minSystemFreeGiB: 0.001,
      redactPaths: true,
      t3: doctorAbsent,
      cfg: doctorCfg,
      worktreeData: { worktrees: [] },
      precomputedProbes: fastDoctorProbes(),
      precomputedAudit: doctorAudit,
    });
    const warnCheck = advisoryDoctor.checks.find((c) => c.name === "prompt-hygiene");
    assert.equal(warnCheck.status, "WARN");
    assert.match(warnCheck.detail, /PROMPT_NEGATIVE_CONSTRAINT_DENSITY/);

    const strictDoctor = await runDoctor({
      repo: cliRepo,
      minSystemFreeGiB: 0.001,
      redactPaths: true,
      strict: true,
      t3: doctorAbsent,
      cfg: doctorCfg,
      worktreeData: { worktrees: [] },
      precomputedProbes: fastDoctorProbes(),
      precomputedAudit: doctorAudit,
    });
    assert.equal(strictDoctor.checks.find((c) => c.name === "prompt-hygiene").status, "FAIL");
  });

  const live = auditPromptHygiene(REPO_ROOT, { strict: true });
  assert.equal(live.ok, true, JSON.stringify(live.findings.slice(0, 5)));
  assert.equal(live.findings.length, 0);
  assert.ok(live.filesScanned >= 5);
  assert.ok(live.cardsScanned >= 1);
});

test("v1.3.10 audit Stage 4 prompt-hygiene passes on the live repository under --strict", async () => {
  const audit = await runAudit({ repo: REPO_ROOT, stage: "invariants", strict: true });
  assert.equal(audit.ok, true, `audit invariants failed: ${audit.failed ? audit.failed.join(", ") : ""}`);
  const stage = audit.stages.find((s) => s.id === "invariants");
  assert.ok(stage);
  assert.equal(stage.metrics.promptHygiene, 0);
  assert.equal(stage.promptHygiene.findings.length, 0);
});

// ---------------------------------------------------------------------------
// 6. Cron hygiene thresholds + protected cron worktree (P24 / Slice 2)
// ---------------------------------------------------------------------------

test("v1.3.10 cron hygiene: CRON_ROTATION_DUE at >=100 runs or >=1500 items, session-record CLI persistence/validation, and wakeup --strict escalation", async () => {
  const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
  assert.equal(cfg.sessionHealth.maxCronRuns, 100);
  assert.equal(cfg.sessionHealth.maxCronItems, 1500);
  assert.deepEqual(cfg.sessionHealth.protectedCronWorktreeBranches, [
    "^(?:feat/)?t3-cron-supervisor$",
    "(?:^|[/-])cron(?:-supervisor)?$",
  ]);
  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(example.sessionHealth, cfg.sessionHealth);
  assert.deepEqual(sessionHealthThresholds(cfg).maxCronRuns, 100);
  assert.deepEqual(sessionHealthThresholds(cfg).maxCronItems, 1500);

  const below = evaluateSessionHealth(stateFixture({ cronRuns: 99, cronItems: 1499 }), { cfg, nowMs: NOW_MS });
  assert.equal(below.cronRuns, 99);
  assert.equal(below.cronItems, 1499);
  assert.equal(below.cronRotationDue, false);
  assert.equal(below.warnings.includes("CRON_ROTATION_DUE"), false);

  const runsDue = evaluateSessionHealth(stateFixture({ cronRuns: 100, cronItems: 0 }), { cfg, nowMs: NOW_MS });
  assert.equal(runsDue.cronRotationDue, true);
  assert.equal(runsDue.warnings.includes("CRON_ROTATION_DUE"), true);
  assert.equal(runsDue.cronRotation.code, "CRON_ROTATION_DUE");
  assert.equal(runsDue.cronRotation.due, true);
  assert.equal(runsDue.cronRotation.maxCronRuns, 100);
  assert.equal(runsDue.cronRotation.maxCronItems, 1500);
  assert.deepEqual(runsDue.cronRotation.reasons, ["cronRuns"]);
  assert.match(runsDue.cronRotation.message, /cronRuns=100 \(max 100\)/);
  assert.match(runsDue.cronRotation.message, /rotate the single T3-side supervisor thread and run read-only sweeps from repo root/);

  const itemsDue = evaluateSessionHealth(stateFixture({ cronRuns: 0, cronItems: 1500 }), { cfg, nowMs: NOW_MS });
  assert.equal(itemsDue.cronRotationDue, true);
  assert.deepEqual(itemsDue.cronRotation.reasons, ["cronItems"]);
  const bothDue = evaluateSessionHealth(stateFixture({ cronRuns: 101, cronItems: 1600 }), { cfg, nowMs: NOW_MS });
  assert.deepEqual(bothDue.cronRotation.reasons, ["cronRuns", "cronItems"]);

  const customCfg = {
    ...structuredClone(DEFAULT_HARNESS_CONFIG),
    sessionHealth: { ...DEFAULT_HARNESS_CONFIG.sessionHealth, maxCronRuns: 3, maxCronItems: 5 },
  };
  assert.equal(sessionHealthThresholds(customCfg).maxCronRuns, 3);
  assert.equal(evaluateSessionHealth(stateFixture({ cronRuns: 3 }), { cfg: customCfg, nowMs: NOW_MS }).cronRotationDue, true);
  assert.equal(evaluateSessionHealth(stateFixture({ cronItems: 5 }), { cfg: customCfg, nowMs: NOW_MS }).cronRotationDue, true);

  await withTemp("v1310-cron-hygiene-", async (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const recorded = recordSessionState({ repo, session: { cronRuns: "7", cronItems: "8" } });
    assert.equal(recorded.state.cronRuns, 7);
    assert.equal(recorded.state.cronItems, 8);
    assert.equal(readSessionState(repo).state.cronRuns, 7);
    const merged = recordSessionState({ repo, session: { runCount: "2" } });
    assert.equal(merged.state.cronRuns, 7);
    assert.equal(merged.state.cronItems, 8);
    const reset = recordSessionState({ repo, reset: true, session: { cronRuns: "1" } });
    assert.equal(reset.state.cronRuns, 1);
    assert.equal(reset.state.cronItems, 0);
    for (const bad of [{ cronRuns: "-1" }, { cronItems: "1.5" }, { cronRuns: true }]) {
      assert.throws(
        () => recordSessionState({ repo, session: bad }),
        (err) => err && err.code === "SESSION_INVALID_ARGS",
        JSON.stringify(bad),
      );
    }

    const cli = runNode([OVERWATCH_BIN, "session-record", "--repo", repo, "--cron-runs", "7", "--cron-items", "8", "--json"]);
    assert.equal(cli.status, 0, cli.stderr || cli.stdout);
    const cliPayload = JSON.parse(cli.stdout);
    assert.equal(cliPayload.state.cronRuns, 7);
    assert.equal(cliPayload.state.cronItems, 8);
    const persisted = JSON.parse(fs.readFileSync(sessionStatePath(repo), "utf8"));
    assert.equal(persisted.cronRuns, 7);
    assert.equal(persisted.cronItems, 8);

    assert.match(SESSION_RECORD_HELP, /--cron-runs <n>/);
    assert.match(SESSION_RECORD_HELP, /--cron-items <n>/);

    recordSessionState({ repo, reset: true, session: { cronRuns: "100", cronItems: "0" } });
    const strictWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(strictWake.sessionHealth.cronRotationDue, true);
    assert.equal(strictWake.sessionHealth.warnings.includes("CRON_ROTATION_DUE"), true);
    assert.match(strictWake.sessionHealth.cronRotation.message, /cronRuns=100 \(max 100\)/);
    assert.equal(strictWake.warnings.includes("CRON_ROTATION_DUE"), true);
    assert.equal(strictWake.critical.includes("CRON_ROTATION_DUE"), true);
    assert.equal(strictWake.ok, false);

    recordSessionState({ repo, reset: true, session: { cronRuns: "0", cronItems: "1500" } });
    const itemsWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(itemsWake.sessionHealth.cronRotationDue, true);
    assert.deepEqual(itemsWake.sessionHealth.cronRotation.reasons, ["cronItems"]);
    assert.equal(itemsWake.warnings.includes("CRON_ROTATION_DUE"), true);
    assert.equal(itemsWake.critical.includes("CRON_ROTATION_DUE"), false);
    const formatted = formatWakeup(itemsWake);
    assert.match(formatted, /CRON_ROTATION_DUE\(runs=0\/100,items=1500\/1500; rotate the single T3-side supervisor thread and run read-only sweeps from repo root\)/);
  });
});

test("v1.3.10 protected cron worktrees: clean merged cron worktrees PASS stale-worktrees with advisory while dirty, prunable, and non-cron stale worktrees still fail", async () => {
  await withTemp("v1310-protected-cron-wt-", async (dir) => {
    const repo = path.join(dir, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
    const cleanWorktree = (overrides = {}) => ({
      path: "wt-fixture",
      branch: "feat/t3-cron-supervisor",
      main: false,
      locked: false,
      prunable: false,
      missingPath: false,
      superseded: true,
      dirtyTracked: 0,
      untracked: 0,
      removable: true,
      ...overrides,
    });
    const cronWt = cleanWorktree({ path: "wt-cron", branch: "feat/t3-cron-supervisor" });
    const cronBareWt = cleanWorktree({ path: "wt-cron2", branch: "ops/cron" });
    const nonCronWt = cleanWorktree({ path: "wt-other", branch: "feat/cleanup" });
    const dirtyCronWt = cleanWorktree({ path: "wt-dirty-cron", dirtyTracked: 1, removable: false });
    const prunableCronWt = cleanWorktree({ path: "wt-prunable-cron", prunable: true });

    const protectedRes = auditStaleWorktrees(repo, {
      worktreeData: { worktrees: [cronWt] },
      cfg,
      redactPaths: true,
    });
    assert.equal(protectedRes.status, "PASS");
    assert.equal(protectedRes.removable.length, 0);
    assert.equal(protectedRes.prunable.length, 0);
    assert.equal(protectedRes.dirtySuperseded.length, 0);
    assert.equal(protectedRes.protectedCron.length, 1);
    assert.equal(protectedRes.protectedCron[0].path, "<path>");
    assert.equal(
      protectedRes.detail,
      "0 removable, 0 prunable, 0 dirty-superseded; 1 protected cron worktree (recommend running read-only cron sweeps from repo root)",
    );

    const bothDefaultPatterns = auditStaleWorktrees(repo, {
      worktreeData: { worktrees: [cronWt, cronBareWt] },
      cfg,
      redactPaths: true,
    });
    assert.equal(bothDefaultPatterns.status, "PASS");
    assert.equal(bothDefaultPatterns.protectedCron.length, 2);

    const nonCronRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [nonCronWt] }, cfg });
    assert.equal(nonCronRes.status, "WARN");
    assert.equal(nonCronRes.removable.length, 1);
    assert.equal(nonCronRes.protectedCron.length, 0);
    assert.match(nonCronRes.detail, /1 removable/);

    const dirtyRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [dirtyCronWt] }, cfg });
    assert.equal(dirtyRes.status, "WARN");
    assert.equal(dirtyRes.dirtySuperseded.length, 1);
    assert.equal(dirtyRes.removable.length, 0);
    assert.equal(dirtyRes.protectedCron.length, 0);
    assert.match(dirtyRes.detail, /1 dirty-superseded/);

    const prunableRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [prunableCronWt] }, cfg });
    assert.equal(prunableRes.status, "WARN");
    assert.equal(prunableRes.prunable.length, 1);
    assert.equal(prunableRes.removable.length, 0);
    assert.equal(prunableRes.protectedCron.length, 0);
    assert.match(prunableRes.detail, /1 prunable/);

    const mixedRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [cronWt, nonCronWt] }, cfg });
    assert.equal(mixedRes.status, "WARN");
    assert.equal(mixedRes.removable.length, 1);
    assert.equal(mixedRes.protectedCron.length, 1);
    assert.match(mixedRes.detail, /1 removable.*1 protected cron worktree/);

    const customCfg = {
      ...structuredClone(DEFAULT_HARNESS_CONFIG),
      sessionHealth: {
        ...DEFAULT_HARNESS_CONFIG.sessionHealth,
        protectedCronWorktreeBranches: ["^ops/custom-cron$"],
      },
    };
    const customRes = auditStaleWorktrees(repo, {
      worktreeData: { worktrees: [cronWt, cleanWorktree({ path: "wt-custom", branch: "ops/custom-cron" })] },
      cfg: customCfg,
    });
    assert.equal(customRes.removable.length, 1);
    assert.equal(customRes.protectedCron.length, 1);
    assert.equal(customRes.protectedCron[0].branch, "ops/custom-cron");

    validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));
    for (const patch of [
      { sessionHealth: null },
      { sessionHealth: { maxCronRuns: 0 } },
      { sessionHealth: { maxCronItems: 1.5 } },
      { sessionHealth: { protectedCronWorktreeBranches: "cron" } },
      { sessionHealth: { protectedCronWorktreeBranches: [""] } },
      { sessionHealth: { protectedCronWorktreeBranches: ["("] } },
    ]) {
      assert.throws(
        () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), ...patch }),
        (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG",
        JSON.stringify(patch),
      );
    }
    const unknown = detectUnknownConfigKeys({ sessionHealth: { maxCronRuns: 3, bogus: 2 } });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.unknownKeys.some((entry) => entry.path === "sessionHealth.bogus"), true);

    const absent = {
      status: "absent",
      bin: null,
      version: null,
      reachable: false,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees: [],
      reason: "t3-not-found",
    };
    const doctorAudit = auditDocs(repo, { cfg });
    const doctorOpts = (worktreeData) => ({
      repo,
      minSystemFreeGiB: 0.001,
      strict: true,
      t3: absent,
      cfg,
      worktreeData,
      precomputedProbes: fastDoctorProbes(),
      precomputedAudit: doctorAudit,
    });
    const doctorProtected = await runDoctor(doctorOpts({ worktrees: [cronWt] }));
    const protectedCheck = doctorProtected.checks.find((row) => row.name === "stale-worktrees");
    assert.equal(protectedCheck.status, "PASS");
    assert.match(protectedCheck.detail, /protected cron worktree/);
    const doctorNonCron = await runDoctor(doctorOpts({ worktrees: [nonCronWt] }));
    assert.equal(doctorNonCron.checks.find((row) => row.name === "stale-worktrees").status, "FAIL");
    const doctorDirtyCron = await runDoctor(doctorOpts({ worktrees: [dirtyCronWt] }));
    assert.equal(doctorDirtyCron.checks.find((row) => row.name === "stale-worktrees").status, "FAIL");
  });
});

// ---------------------------------------------------------------------------
// 7. Workflows, Skills, Single-Owner Dedup & Operator Prompting Guide (P24/P25/P26)
// ---------------------------------------------------------------------------

test("v1.3.10 workflows: web-supervisor-prompts embeds the 21-prompt lean @skill catalog, formula, slim fallback cards, and 0 hygiene findings", () => {
  const rel = "orchestrator/workflows/web-supervisor-prompts.md";
  const text = readRepoFile(rel);
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure 7-bit ASCII`);
  assert.equal(/\bPrompts?\s+[1-8]\b/.test(text), false, "workflow must not use positional Prompt 1..8 references");
  assert.equal(text.includes("Prompts 5-6"), false, "workflow must not use positional Prompts 5-6 references");
  assert.equal(/^\|\s*#\s*\|/m.test(text), false, "workflow must not use a # numbered picker column");

  const allBlocks = [...text.matchAll(/```text\n([\s\S]*?)```/g)].map((match) => match[1].trim());
  assert.ok(allBlocks.length >= 21, `expected at least 21 text blocks, got ${allBlocks.length}`);
  for (const block of allBlocks) {
    assert.equal(block.length < 1800, true, `every fenced card must stay under 1800 chars, got ${block.length}`);
  }
  assert.equal(allBlocks[0], "@<skill> + <PROJECT> ONLY + <exact action / file pointer> + <output cap & gate>");

  const catalog = text.slice(text.indexOf("## 20 Lean & Mean"), text.indexOf("## Capability Notes"));
  assert.equal((catalog.match(/^### /gm) || []).length, 5, "catalog must contain five category headings");
  const prompts = [...catalog.matchAll(/```text\n([\s\S]*?)```/g)].map((match) => match[1].trim());
  assert.equal(prompts.length, 20, "catalog must embed exactly 20 lean @skill prompt examples");
  for (const prompt of prompts) {
    assert.equal(prompt.startsWith("@"), true, `every lean prompt must open with @skill: ${prompt.slice(0, 60)}`);
    assert.equal(prompt.includes("<PROJECT> ONLY"), true, `every lean prompt must pin <PROJECT> ONLY: ${prompt.slice(0, 60)}`);
    assert.equal(prompt.split("\n").length <= 3, true, `every lean prompt must stay 1-3 lines: ${prompt.slice(0, 60)}`);
  }

  for (const token of [
    "4-Part Formula",
    "@<skill>",
    "<PROJECT> ONLY",
    "<output cap & gate>",
    "### Start, Status & Pulse Checks",
    "### Research, Features & Pre-Live Hardening",
    "### Debugging, Failures & Recovery",
    "### Parallelism, Bookkeeping & Drive Hygiene",
    "### Schedules, Audits, Upgrades & Handoff",
    "## Fallback Cards (Runtimes Without Skill Loading)",
    "INDEX.md",
    "--audit-workspace",
    "overwatch.mjs models",
    "overwatch-orchestrator",
    "overwatch-cron-sweep",
    "skills sync",
    "duplicate-skill-dirs",
    "overwatch.mjs archive",
    "DRIVE_CODE_MIDWAVE_LAG",
    "DRIVE_CODE_STALE_HEAD",
    "delegate_task",
    "single-project scope lock",
    "delta-only",
    "1x/hour",
  ]) {
    assert.equal(text.includes(token), true, `${rel} missing capability token "${token}"`);
  }
  for (const skill of ["@supervisor-workflows", "@pc-dev-workspace", "@t3-code-agent", "@project-drive-sync", "@web-session-handoff"]) {
    assert.equal(catalog.includes(skill), true, `20-prompt catalog must use ${skill}`);
  }

  const fallback = text.slice(text.indexOf("## Fallback Cards"));
  const slugs = [...fallback.matchAll(/^### ([a-z-]+)\n\n```text\n([\s\S]*?)```/gm)].map((match) => match[1]);
  assert.deepEqual(slugs, [
    "supervision-check",
    "research-and-plan",
    "pre-live-audit",
    "hourly-wakeup",
    "unattended-wakeup",
    "deep-compliance-audit",
    "web-session-handoff",
  ]);

  const hygiene = auditPromptHygiene(REPO_ROOT, { strict: true });
  assert.equal(hygiene.ok, true, JSON.stringify(hygiene.findings.slice(0, 5)));
  assert.equal(hygiene.findings.length, 0);
});

test("v1.3.10 web-custom-instructions: workflow/CLI byte parity, five standing skills, and single-project scope lock", () => {
  const workflow = readRepoFile("orchestrator/workflows/web-custom-instructions.md");
  const blocks = [...workflow.matchAll(/```text\n([\s\S]*?)```/g)];
  assert.equal(blocks.length, 1, "web-custom-instructions must contain exactly one copy-paste block");
  const block = blocks[0][1];
  assert.equal(generatePrompt("web-instructions"), block, "generated prompt must match the workflow block byte-for-byte");
  assert.deepEqual(
    [...block.matchAll(/^\d+\.\s/gm)].map((match) => match[0].trim()),
    ["1.", "2.", "3."],
    "custom instructions must keep exactly 3 numbered rules",
  );
  assert.equal(/^\s*4\./m.test(block), false, "custom instructions must not add a 4th rule");
  for (const token of [
    "pc-dev-workspace",
    "t3-code-agent",
    "project-drive-sync",
    "supervisor-workflows",
    "web-session-handoff",
    "Hard single-project scope lock: pass projectId always",
    "allProjects=true only for fleet view",
  ]) {
    assert.equal(block.includes(token), true, `web-custom-instructions block missing "${token}"`);
  }
  assert.equal(/\b(chat|tasks?)\b/i.test(workflow), false, "template must omit platform-specific mode names");

  const cli = runNode([OVERWATCH_BIN, "prompt", "--kind", "web-instructions", "--repo", REPO_ROOT, "--json"]);
  assert.equal(cli.status, 0, cli.stderr || cli.stdout);
  const payload = JSON.parse(cli.stdout);
  assert.equal(payload.kind, "web-instructions");
  assert.equal(payload.privacyClean, true);
  assert.equal(payload.prompt, block, "overwatch.mjs prompt --kind web-instructions must be byte-for-byte identical");
});

test("v1.3.10 R2: web-instructions and web-schedule pointers name all five skills, scope lock, Drive receipt tokens, and routing/cadence within caps", () => {
  const fiveSkills = [
    "pc-dev-workspace",
    "t3-code-agent",
    "project-drive-sync",
    "supervisor-workflows",
    "web-session-handoff",
  ];
  const pointerTokens = [
    ...fiveSkills,
    "scope lock",
    "projectId",
    "allProjects only if asked",
    "cron",
    "delegate_task",
    "1x/hour",
    "delta-only",
  ];
  const longRef = `.cache/briefs/${"r".repeat(75 - ".cache/briefs/".length - ".md".length)}.md`;
  assert.equal(longRef.length, 75);
  for (const [kind, cap] of [["web-instructions", 500], ["web-schedule", 1500]]) {
    const pointer = buildPromptPointer(kind, `.cache/briefs/${kind}.md`);
    assert.equal(pointer.length < cap, true, `${kind} default pointer must stay under ${cap} chars (got ${pointer.length})`);
    const longPointer = buildPromptPointer(kind, longRef);
    assert.equal(longPointer.length < cap, true, `${kind} 75-char-ref pointer must stay under ${cap} chars (got ${longPointer.length})`);
    assert.equal(longPointer.includes(longRef), true, `${kind} pointer must carry the brief path`);
    for (const token of pointerTokens) {
      assert.equal(pointer.includes(token), true, `${kind} pointer missing "${token}"`);
      assert.equal(longPointer.includes(token), true, `${kind} long pointer missing "${token}"`);
    }
  }

  const ws = generatePrompt("web-schedule");
  for (const token of [
    ...pointerTokens.filter((token) => token !== "allProjects only if asked"),
    "allProjects only fleet",
    "single-project scope lock",
    "web-session-handoff",
    "wakeup --repo . --json",
    "brand-new chat",
    "12-15 wakeups via web-handoff",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
    "session-record --queued-stale 0",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "_handoff/HANDOFF.md",
  ]) {
    assert.equal(ws.includes(token), true, `web-schedule full prompt missing "${token}"`);
  }
  assert.equal(ws.includes("models --repo"), false);
  assert.equal(/v1\.\d+\.\d+/.test(ws), false, "generated prompts must stay version-neutral");
});

test("v1.3.10 R2: --brief-out --pointer CLI returns current pointer content for web-instructions and web-schedule", () => {
  withTemp("v1310-r2-pointer-cli-", (dir) => {
    const repo = tempGitRepo(dir, "repo");
    const fiveSkills = [
      "pc-dev-workspace",
      "t3-code-agent",
      "project-drive-sync",
      "supervisor-workflows",
      "web-session-handoff",
    ];
    for (const [kind, cap] of [["web-instructions", 500], ["web-schedule", 1500]]) {
      const rel = `.cache/briefs/${kind}.md`;
      const res = runNode([
        OVERWATCH_BIN,
        "prompt",
        "--kind",
        kind,
        "--repo",
        repo,
        "--brief-out",
        rel,
        "--pointer",
        "--json",
      ]);
      assert.equal(res.status, 0, `${kind} --brief-out --pointer failed: ${res.stderr || res.stdout}`);
      const payload = JSON.parse(res.stdout);
      assert.equal(payload.kind, kind);
      assert.equal(payload.prompt, buildPromptPointer(kind, rel), `${kind} CLI pointer must match buildPromptPointer`);
      assert.equal(payload.prompt.length < cap, true, `${kind} CLI pointer must stay under ${cap} chars`);
      assert.equal(payload.privacyClean, true);
      assert.equal(fs.readFileSync(path.join(repo, ...rel.split("/")), "utf8"), generatePrompt(kind));
      for (const token of [...fiveSkills, "scope lock", "projectId", "allProjects only if asked", "cron", "delegate_task", "1x/hour", "delta-only"]) {
        assert.equal(payload.prompt.includes(token), true, `${kind} CLI pointer missing "${token}"`);
      }
    }
  });
});

test("v1.3.10 R2: five-skill contract is synced across schedule and CLI docs", () => {
  const schedule = readRepoFile("docs/how-to/web-supervision-schedule.md");
  const cliOverwatch = readRepoFile("docs/reference/cli/overwatch-and-models.md");
  const cliLifecycle = readRepoFile("docs/reference/cli/installer-and-lifecycle.md");
  const upgrade = readRepoFile("docs/how-to/upgrade-prompts.md");
  for (const [label, text] of [
    ["docs/how-to/web-supervision-schedule.md", schedule],
    ["docs/reference/cli/overwatch-and-models.md", cliOverwatch],
    ["docs/reference/cli/installer-and-lifecycle.md", cliLifecycle],
  ]) {
    for (const token of [
      "pc-dev-workspace",
      "t3-code-agent",
      "project-drive-sync",
      "supervisor-workflows",
      "web-session-handoff",
      "DRIVE_CODE_MIDWAVE_LAG",
      "cron",
      "delegate_task",
      "1x/hour",
      "delta-only",
    ]) {
      assert.equal(text.includes(token), true, `${label} missing five-skill/v1.3.10 token "${token}"`);
    }
  }
  for (const rel of [
    "docs/how-to/web-supervision-schedule.md",
    "docs/reference/cli/overwatch-and-models.md",
    "docs/reference/cli/installer-and-lifecycle.md",
    "docs/how-to/upgrade-prompts.md",
  ]) {
    const text = readRepoFile(rel);
    assert.equal(text.includes("all three standing"), false, `${rel} must not retain stale three-skill wording`);
    assert.equal(text.includes("three standing Skills"), false, `${rel} must not retain stale three-skill wording`);
    assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure 7-bit ASCII`);
  }
  assert.equal(upgrade.includes("five standing"), true, "upgrade-prompts must document the five-skill contract");
  assert.equal(schedule.includes("all five standing skills"), true, "schedule guide must verify all five standing skills");
});

test("v1.3.10 operator prompting guide: indexed, Diataxis-pure, privacy/encoding clean, research-backed, and cross-linked to the catalog", () => {
  const rel = "docs/how-to/operator-prompting-guide.md";
  const full = path.join(REPO_ROOT, ...rel.split("/"));
  assert.equal(fs.existsSync(full), true, `${rel} must exist`);
  const text = fs.readFileSync(full, "utf8");
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure 7-bit ASCII`);
  assert.equal(text.charCodeAt(0) === 0xFEFF, false, `${rel} must not contain a BOM`);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("(how-to/operator-prompting-guide.md)"), true, "docs/README.md must index the guide");
  const readme = readRepoFile("README.md");
  assert.equal(readme.includes("docs/how-to/operator-prompting-guide.md"), true, "README.md must link the guide");
  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  assert.equal(harnessCfg.standingPureDocs.includes(rel), true, ".agent-harness.json standingPureDocs must index the guide");
  assert.equal(harnessCfg.standingPureDocs.includes("docs/releases/v1.3.10.md"), true);
  const standingIndex = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.10.md");
  const previousIndex = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.9.md");
  assert.equal(standingIndex >= 0 && previousIndex > standingIndex, true);

  for (const section of [
    "## How to Write Lean & Mean Prompts",
    "## Prompt Engineering Best-Practices Scorecard",
    "## Ready-to-Use Lean `@skill` Prompt Library",
    "## Self-Check Command",
  ]) {
    assert.equal(text.includes(section), true, `${rel} missing section "${section}"`);
  }
  for (const token of [
    "4-part formula",
    "@supervisor-workflows",
    ".cache/<error>.log",
    "positive",
    "delta-only",
    "brand-new chat",
    "12-15",
    "models --tier <tier>",
    "Anthropic",
    "Context Rot",
    "Lost in the Middle",
    "ETH Zurich",
    "AGENTS.md",
    "ICLR 2026",
    "Broken:",
    "Replacement:",
    "web-supervisor-prompts.md",
    "audit --repo . --stage invariants --strict",
    "auditPromptHygiene()",
    "maxInlinePromptChars",
    "PROMPT_OVERSIZED_INLINE_CARD",
    "PROMPT_NEGATIVE_CONSTRAINT_DENSITY",
    "PROMPT_FOREIGN_TERM_LEAK",
  ]) {
    assert.equal(text.includes(token), true, `${rel} missing required token "${token}"`);
  }
  const ruleNumbers = [...text.slice(text.indexOf("## How to Write Lean & Mean Prompts"), text.indexOf("## Prompt Engineering Best-Practices Scorecard")).matchAll(/^(\d+)\.\s/gm)].map((m) => Number(m[1]));
  assert.deepEqual(ruleNumbers, [1, 2, 3, 4, 5, 6, 7], "guide must list the seven concrete prompting rules");

  const cfg = loadHarnessConfig(REPO_ROOT);
  const diataxis = auditDiataxis(REPO_ROOT, { cfg });
  assert.equal(diataxis.ok, true, `strict Diataxis must pass: ${diataxis.errors.join("; ")}`);
  assert.equal(diataxis.quadrants["how-to"].includes("how-to/operator-prompting-guide.md"), true, "guide must be indexed in the how-to quadrant");

  const docsAudit = auditDocs(REPO_ROOT, { cfg });
  assert.equal(docsAudit.encodingIssues.length, 0, "documentation encoding must stay clean");
  assert.equal(docsAudit.leaks.length, 0, "documentation privacy scan must stay zero-finding");
  assert.equal(docsAudit.brokenLinks.length, 0, "documentation links must stay unbroken");

  const guidePrivacy = scanTextForPrivacy(text, { allowTokens: [], identities: [] });
  assert.deepEqual(guidePrivacy, [], "guide must not leak personal paths, hostnames, IDs, or secrets");
  const trackedPrivacy = scanTrackedFilesForPrivacy(REPO_ROOT, { trackedOnly: true });
  assert.equal(trackedPrivacy.findings.length, 0, "tracked tree privacy scan must stay zero-finding");
  assert.equal(trackedPrivacy.truncated, false);
});

test("v1.3.10 single-owner skills: t3-code-agent owns steer/t3_queue, supervisor references stay slim, and every SKILL.md respects lean plane caps", () => {
  const owner = readRepoFile("orchestrator/skills/t3-code-agent/SKILL.md");
  for (const token of [
    'mode: "steer"',
    "active timer-loop thread(s)",
    "t3_queue",
    "handled-callback/stale/duplicate",
    "targetRunId",
    "never blind-cancel all queued entries or live/unhandled/mid-flight callbacks",
    "promote still-needed follow-ups",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "clear stale telemetry only after a genuine drain",
    "_handoff/HANDOFF.md",
    "delegate_task",
    "projectId",
    "allProjects=true",
  ]) {
    assert.equal(owner.includes(token), true, `t3-code-agent must own full steer/queue token "${token}"`);
  }
  const ownerRef = readRepoFile("orchestrator/skills/t3-code-agent/references/surface-and-mcp.md");
  assert.equal(ownerRef.includes('mode: "steer"'), true);
  assert.equal(ownerRef.includes("handled-callback/stale/duplicate"), true);

  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
  ]) {
    const text = readRepoFile(rel);
    const skillDir = path.dirname(path.join(REPO_ROOT, ...rel.split("/")));
    const refsDir = path.join(skillDir, "references");
    const bundleParts = [text];
    if (fs.existsSync(refsDir)) {
      for (const name of fs.readdirSync(refsDir).sort()) {
        if (name.endsWith(".md")) bundleParts.push(fs.readFileSync(path.join(refsDir, name), "utf8"));
      }
    }
    assert.equal(bundleParts.join("\n").includes("t3-code-agent"), true, `${rel} bundle must point to sole-owner t3-code-agent`);
    assert.equal(text.includes("handled-callback/stale/duplicate"), false, `${rel} must not duplicate callback classification boilerplate`);
    assert.equal(
      text.includes("never blind-cancel all queued entries or live/unhandled/mid-flight callbacks"),
      false,
      `${rel} must not duplicate the full queue-drain procedure`,
    );
  }
  const refDir = path.join(REPO_ROOT, "orchestrator", "skills", "supervisor-workflows", "references");
  const refFiles = fs.readdirSync(refDir).filter((name) => name.endsWith(".md")).sort();
  assert.equal(refFiles.length, 7, "supervisor-workflows must keep exactly seven semantic references");
  assert.equal(refFiles.includes("init-t3-supervisor.md"), true, "supervisor-workflows must keep init-t3-supervisor reference");
  assert.equal(refFiles.includes("harness-upgrade.md"), false, "supervisor-workflows must not restore the retired harness-upgrade reference");
  for (const name of refFiles) {
    const rel = `orchestrator/skills/supervisor-workflows/references/${name}`;
    const text = readRepoFile(rel);
    const lineCount = text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
    assert.ok(lineCount <= 120, `${rel} must stay within the 120-line reference cap (got ${lineCount})`);
    assert.ok(Buffer.byteLength(text, "utf8") <= 8192, `${rel} must stay within the 8192 B reference cap (got ${Buffer.byteLength(text, "utf8")})`);
    assert.equal(text.includes("t3-code-agent"), true, `${rel} must reference t3-code-agent for steer/queue rules`);
    assert.equal(text.includes("never blind-cancel all queued entries"), false, `${rel} must not duplicate the full drain procedure`);
  }

  const nonOwnerRefFiles = [];
  const orchestratorSkillsDir = path.join(REPO_ROOT, "orchestrator", "skills");
  for (const entry of fs.readdirSync(orchestratorSkillsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory() || entry.name === "t3-code-agent") continue;
    const refsDir = path.join(orchestratorSkillsDir, entry.name, "references");
    if (!fs.existsSync(refsDir)) continue;
    for (const name of fs.readdirSync(refsDir).sort()) {
      if (name.endsWith(".md")) nonOwnerRefFiles.push(`orchestrator/skills/${entry.name}/references/${name}`);
    }
  }
  assert.ok(nonOwnerRefFiles.length >= 10, `expected non-owner skill references, got ${nonOwnerRefFiles.length}`);
  const workflowDir = path.join(REPO_ROOT, "orchestrator", "workflows");
  const workflowFiles = fs.readdirSync(workflowDir).filter((name) => name.endsWith(".md")).sort();
  assert.equal(workflowFiles.length >= 5, true, "orchestrator/workflows must keep all workflow surfaces");
  const duplicateTokens = [
    "never blind-cancel all queued entries",
    "cancel a live/unhandled/mid-flight callback",
  ];
  for (const rel of [
    ...nonOwnerRefFiles,
    ...workflowFiles.map((name) => `orchestrator/workflows/${name}`),
  ]) {
    const text = readRepoFile(rel);
    for (const token of duplicateTokens) {
      assert.equal(text.includes(token), false, `${rel} must not duplicate sole-owner steer/queue boilerplate "${token}"`);
    }
    if (text.includes('mode: "steer"') || text.includes("t3_queue") || text.includes("STALE_QUEUE_CALLBACKS")) {
      assert.equal(text.includes("t3-code-agent"), true, `${rel} must point to sole-owner t3-code-agent`);
    }
  }

  const skillRoots = [
    path.join(REPO_ROOT, "orchestrator", "skills"),
    path.join(REPO_ROOT, "harness", "skills"),
  ];
  let skillCount = 0;
  for (const root of skillRoots) {
    for (const entry of fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory()) continue;
      const skillPath = path.join(root, entry.name, "SKILL.md");
      assert.equal(fs.existsSync(skillPath), true, `missing SKILL.md for ${entry.name}`);
      const text = fs.readFileSync(skillPath, "utf8");
      const bytes = Buffer.byteLength(text, "utf8");
      const lines = text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
      const rel = path.relative(REPO_ROOT, skillPath).replace(/\\/g, "/");
      const isOrchestratorSkill = root === skillRoots[0];
      const maxBytes = isOrchestratorSkill ? 12288 : DEFAULT_HARNESS_CONFIG.audit.maxSkillBytes;
      const maxLines = isOrchestratorSkill ? 240 : 150;
      assert.equal(bytes <= maxBytes, true, `${rel} must stay within ${maxBytes} B (got ${bytes} B)`);
      assert.equal(lines <= maxLines, true, `${rel} must stay <= ${maxLines} lines (got ${lines})`);
      skillCount += 1;
    }
  }
  assert.ok(skillCount >= 12, `expected at least 12 SKILL.md bundles, got ${skillCount}`);

  const specs = auditSkillSpecs(REPO_ROOT, { strict: true });
  assert.equal(specs.ok, true, `skill specs must pass strict audit: ${JSON.stringify(specs.findings.slice(0, 3))}`);
  assert.equal(specs.findings.length, 0);
  assert.equal(specs.skillsScanned, skillCount);
});

test("v1.3.10 operator-words: P24/P25/P26 verbatim under 15360 B with zero privacy leaks", () => {
  const rel = "docs/reference/requirements/operator-words.md";
  const text = readRepoFile(rel);
  const bytes = Buffer.byteLength(text, "utf8");
  assert.equal(bytes < 15360, true, `${rel} must stay under 15360 B (got ${bytes} B)`);
  const extractDirectiveBody = (id, headingToken) => {
    const headingIndex = text.indexOf(headingToken);
    assert.equal(headingIndex >= 0, true, `${rel} must preserve ${id} heading`);
    const match = text.slice(headingIndex).match(/```text\n([\s\S]*?)\n```/);
    assert.ok(match, `${rel} ${id} must keep a fenced text directive block`);
    return match[1];
  };
  const expectedDirectiveBodies = {
    P24: [
      "shipt 1.3.9",
      "audit this `https://drive.google.com/drive/folders/<REDACTED_DRIVE_FOLDER_ID>` and  all the t3code sessions if any improvements can be made",
      "any advices to the user who does the prompting as well",
      "",
      "ad most importantly prompt engineering best practices are being followed or broken",
      "",
      "this will be v1.3.10",
    ].join("\n"),
    P25: [
      "`<repo>/orchestrator/workflows/web-supervisor-prompts.md` seesm outdated?",
      "i dont see it mentioning the new skill?",
      "",
      "just to be sure check my previous operator prompts, it seems like you missed many things",
      "",
      "yes,",
      "and also instrucit on how to make propts for user,",
      "most importantly prompt engineering best practices are being followed or broken",
      "",
      "the user should just be calling the skill with minimal words,",
      "since you audited the sessions i given you earlier in gdrive based on that make Many Prompt example with the `at` skills and they have to be mean",
      "",
      "good you pasted the prompts here, put the examples inside agent-overwatch and git commit for 1.3.10 release",
    ].join("\n"),
    P26: [
      "good you pasted the prompts here, put the examples inside agent-overwatch and git commit for 1.3.10 release",
    ].join("\n"),
  };
  for (const [id, headingToken] of [
    ["P24", "### P24 (2026-12-16 12:43 UTC)"],
    ["P25", "### P25 (2026-12-16 14:15 UTC)"],
    ["P26", "### P26 (2026-12-16 15:47 UTC)"],
  ]) {
    assert.equal(
      extractDirectiveBody(id, headingToken),
      expectedDirectiveBodies[id],
      `${rel} must preserve the full verbatim ${id} directive body`,
    );
  }
  const p24Index = text.indexOf("### P24 (");
  const p25Index = text.indexOf("### P25 (");
  const p26Index = text.indexOf("### P26 (");
  assert.equal(p24Index > 0 && p25Index > p24Index && p26Index > p25Index, true, "P24/P25/P26 must stay chronological");
  const privacyFindings = scanTextForPrivacy(text, { allowTokens: [], identities: [] });
  assert.deepEqual(privacyFindings, [], `${rel} must have 0 privacy leaks`);
});

test("v1.3.10 release metadata: 1.3.10 package/version, release notes, changelog, indexes, managed markers, CLI docs, and verify-release parity", () => {
  assert.equal(PACKAGE_VERSION, "1.4.0");
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.4.0");
  assert.equal(pkg.scripts.test.includes("tests/v1310-prompt-hygiene-and-t3-efficiency.test.mjs"), true);
  assert.equal(readRepoFile("installer/version.mjs").includes("PACKAGE_VERSION"), true, "installer/version.mjs derives PACKAGE_VERSION from package.json");

  const releaseNotes = readRepoFile("docs/releases/v1.3.10.md");
  for (const section of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(releaseNotes.includes(section), true, `docs/releases/v1.3.10.md missing "${section}"`);
  }
  for (const token of [
    "P24",
    "P25",
    "P26",
    "cron",
    "OVERWATCH_MODEL_CRON",
    "rcloneConfigPath",
    "midwaveLagWarnHours",
    "DRIVE_CODE_MIDWAVE_LAG",
    "auditPromptHygiene()",
    "PROMPT_FOREIGN_TERM_LEAK",
    "PROMPT_NEGATIVE_CONSTRAINT_DENSITY",
    "PROMPT_OVERSIZED_INLINE_CARD",
    "CRON_ROTATION_DUE",
    "protectedCronWorktreeBranches",
    "21-prompt",
    "operator-prompting-guide.md",
    "tests/v1310-prompt-hygiene-and-t3-efficiency.test.mjs",
  ]) {
    assert.equal(releaseNotes.includes(token), true, `docs/releases/v1.3.10.md missing "${token}"`);
  }

  const changelog = readRepoFile("CHANGELOG.md");
  assert.match(changelog, /^## \[1\.3\.10\] - 2026-12-16$/m);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.4.0...HEAD"), true);
  assert.equal(changelog.includes("[1.3.10]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.10"), true);
  assert.equal(changelog.indexOf("## [1.3.10] - 2026-12-16") < changelog.indexOf("## [1.3.9] - 2026-12-15"), true);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.3.10 Release Notes](releases/v1.3.10.md)"), true);
  assert.equal(docsReadme.indexOf("releases/v1.3.10.md") < docsReadme.indexOf("releases/v1.3.9.md"), true);

  const upgrade = readRepoFile("docs/how-to/upgrade-prompts.md");
  assert.equal(upgrade.includes("## v1.3.10 Upgrade Notes"), true);
  assert.equal(upgrade.indexOf("## v1.3.10 Upgrade Notes") < upgrade.indexOf("## v1.3.9 Upgrade Notes"), true);

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.4.0" -->', `${rel} managed marker must be 1.4.0`);
  }

  const cliDir = path.join(REPO_ROOT, "docs", "reference", "cli");
  const cliDocs = [
    readRepoFile("docs/reference/cli-tools.md"),
    ...fs.readdirSync(cliDir).filter((name) => name.endsWith(".md")).sort().map((name) => fs.readFileSync(path.join(cliDir, name), "utf8")),
  ].join("\n");
  for (const token of [
    "cron",
    "OVERWATCH_MODEL_CRON",
    "rcloneConfigPath",
    "midwaveLagWarnHours",
    "DRIVE_CODE_MIDWAVE_LAG",
    "--cron-runs",
    "--cron-items",
    "CRON_ROTATION_DUE",
    "maxCronRuns",
    "maxCronItems",
    "protectedCronWorktreeBranches",
    "prompt-hygiene",
    "auditPromptHygiene",
    "PROMPT_FOREIGN_TERM_LEAK",
    "PROMPT_NEGATIVE_CONSTRAINT_DENSITY",
    "PROMPT_OVERSIZED_INLINE_CARD",
    "maxInlinePromptChars",
    "foreignProjectTerms",
    "operator-prompting-guide.md",
  ]) {
    assert.equal(cliDocs.includes(token), true, `CLI reference must document "${token}"`);
  }

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verify-release failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.4.0");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.4.0.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);
});
