// v1.3.11 Slice 3: models --lock-tier / --provider-override quota-lock helper tests
// (resolver lock precedence and fail-closed behavior, atomic writer safety, CLI flags,
// redaction, dry-run/unlock, docs/help coverage, and live-repo safety).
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
  MODEL_CODES,
  parseModelSpec,
  resolveModelTier,
  resolveAllModelTiers,
  lockModelTier,
} from "../harness/tools/model-resolver.mjs";
import { MODELS_HELP } from "../harness/tools/overwatch.mjs";
import { SUBCOMMAND_HELP } from "../harness/tools/cli-ux.mjs";
import { cleanGitEnv } from "../harness/tools/harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(root, rel, content) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
  return full;
}

function writeJsonAt(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  return filePath;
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

function runGit(cwd, args, { allowFail = false } = {}) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
    env: cleanGitEnv(),
  });
  if (!allowFail) assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  return res;
}

function tempGitRepo(parent, name = "repo", gitignore = ".agent-harness.local.json\n") {
  const repo = path.join(parent, name);
  fs.mkdirSync(repo, { recursive: true });
  runGit(repo, ["init", "-q"]);
  runGit(repo, ["config", "core.autocrlf", "false"]);
  runGit(repo, ["config", "user.email", "tests@example.com"]);
  runGit(repo, ["config", "user.name", "v1311 Test"]);
  writeFile(repo, "README.md", "# fixture repo\n");
  if (gitignore !== null) writeFile(repo, ".gitignore", gitignore);
  runGit(repo, ["add", "-A"]);
  runGit(repo, ["commit", "-q", "-m", "chore: fixture"]);
  return repo;
}

function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch (err) {
    assert.fail(`${label} did not emit valid JSON: ${err.message}\n${text}`);
  }
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

test("v1.3.11 model lock resolver: providerOverride, lockedTier, precedence, policy, fail-closed, unlock", () => {
  const root = tempDir("v1311-lock-resolver-");
  try {
    const repo = path.join(root, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const home = path.join(root, "home");
    fs.mkdirSync(home, { recursive: true });
    const localPath = path.join(repo, LOCAL_CONFIG_FILENAME);
    const globalPath = path.join(root, "global.json");
    const t3Path = path.join(root, "t3-settings.json");
    const base = {
      repoRoot: repo,
      homedir: home,
      env: {},
      localConfigPath: localPath,
      globalConfigPath: globalPath,
      t3SettingsPath: t3Path,
    };
    const baseTiers = {
      orchestrator: "provider-a/orch-a#variant=high",
      bulk: "provider-b/bulk-b#variant=low",
      "verifier-high": "provider-a/vh-a#variant=high",
      "verifier-bulk": "provider-b/vb-b#variant=low",
      cron: "provider-b/bulk-b#variant=low",
    };
    const writeGlobal = () => writeJsonAt(globalPath, {
      tiers: {
        orchestrator: "global-a/global-orch#variant=max",
        bulk: "global-b/global-bulk#variant=low",
      },
      projects: {
        "project-a": { tiers: { orchestrator: "project-a/proj-orch#variant=max" } },
      },
    });
    const writeT3 = () => writeJsonAt(t3Path, {
      defaultModelSelection: { instanceId: "t3-a", model: "t3-default", options: { variant: "high" } },
      fallbackModelSelection: { instanceId: "t3-b", model: "t3-fallback", options: { variant: "low" } },
    });
    writeJsonAt(localPath, { tiers: baseTiers });
    writeGlobal();
    writeT3();

    // providerOverride locks all five requested tiers to the exact selection.
    const lockSpec = "lock-a/lock-model#variant=high";
    const lockedSelection = { instanceId: "lock-a", model: "lock-model", options: { variant: "high" } };
    writeJsonAt(localPath, { tiers: baseTiers, providerOverride: lockSpec });
    for (const tier of VALID_MODEL_TIERS) {
      const res = resolveModelTier({ ...base, tier });
      assert.equal(res.ok, true, `${tier}: ${res.error}`);
      assert.equal(res.code, "MODEL_TIER_RESOLVED");
      assert.equal(res.tier, tier);
      assert.equal(res.source, "repo-local-lock");
      assert.equal(res.sourcePath, localPath);
      assert.equal(res.lockSource, "provider-override");
      assert.equal(Object.prototype.hasOwnProperty.call(res, "lockedTier"), false);
      assert.deepEqual(res.modelSelection, lockedSelection);
    }

    // Lock beats OVERWATCH_MODEL_CRON, global-local tiers, repo-local tiers, and T3 settings.
    const envCron = resolveModelTier({
      ...base,
      env: { OVERWATCH_MODEL_CRON: "env-a/env-cron#variant=low" },
      tier: "cron",
    });
    assert.equal(envCron.ok, true, envCron.error);
    assert.equal(envCron.source, "repo-local-lock");
    assert.deepEqual(envCron.modelSelection, lockedSelection);
    writeJsonAt(localPath, { providerOverride: lockSpec });
    const noLocalTiers = resolveAllModelTiers({ ...base, env: { OVERWATCH_MODEL_CRON: "env-a/env-cron#variant=low" } });
    assert.equal(noLocalTiers.ok, true);
    for (const tier of VALID_MODEL_TIERS) {
      assert.equal(noLocalTiers.tiers[tier].source, "repo-local-lock");
      assert.deepEqual(noLocalTiers.tiers[tier].modelSelection, lockedSelection);
    }

    // providerOverride also accepts an object accepted by parseModelSpec and keeps lockedTier metadata.
    writeJsonAt(localPath, {
      tiers: baseTiers,
      lockedTier: "bulk",
      providerOverride: { instanceId: "obj-a", model: "obj-model", thoughtLevel: "high", variant: "medium" },
    });
    const objectLock = resolveModelTier({ ...base, tier: "orchestrator" });
    assert.equal(objectLock.ok, true, objectLock.error);
    assert.equal(objectLock.source, "repo-local-lock");
    assert.equal(objectLock.lockedTier, "bulk");
    assert.equal(objectLock.lockSource, "provider-override");
    assert.deepEqual(objectLock.modelSelection, {
      instanceId: "obj-a",
      model: "obj-model",
      options: { variant: "medium", thought_level: "high" },
    });

    // lockedTier derives a single selection from the normal non-lock path and applies it to every tier.
    writeJsonAt(localPath, {
      tiers: {
        orchestrator: "provider-a/orch-a#variant=high",
        bulk: "provider-b/bulk-b#variant=low",
      },
      lockedTier: "bulk",
    });
    const derivedBulk = { instanceId: "provider-b", model: "bulk-b", options: { variant: "low" } };
    for (const tier of VALID_MODEL_TIERS) {
      const res = resolveModelTier({ ...base, tier });
      assert.equal(res.ok, true, `${tier}: ${res.error}`);
      assert.equal(res.source, "repo-local-lock");
      assert.equal(res.sourcePath, localPath);
      assert.equal(res.lockedTier, "bulk");
      assert.equal(res.lockSource, "locked-tier");
      assert.deepEqual(res.modelSelection, derivedBulk);
    }
    writeJsonAt(localPath, { lockedTier: "orchestrator" });
    const fromGlobal = resolveModelTier({ ...base, tier: "bulk" });
    assert.equal(fromGlobal.ok, true, fromGlobal.error);
    assert.equal(fromGlobal.source, "repo-local-lock");
    assert.equal(fromGlobal.lockedTier, "orchestrator");
    assert.deepEqual(fromGlobal.modelSelection, {
      instanceId: "global-a",
      model: "global-orch",
      options: { variant: "max" },
    });
    fs.rmSync(globalPath);
    const fromT3 = resolveModelTier({ ...base, tier: "bulk" });
    assert.equal(fromT3.ok, true, fromT3.error);
    assert.equal(fromT3.source, "repo-local-lock");
    assert.deepEqual(fromT3.modelSelection, {
      instanceId: "t3-a",
      model: "t3-default",
      options: { variant: "high" },
    });
    writeJsonAt(localPath, { lockedTier: "cron" });
    const fromEnvCron = resolveModelTier({
      ...base,
      env: { OVERWATCH_MODEL_CRON: "env-a/env-cron#variant=low" },
      tier: "orchestrator",
    });
    assert.equal(fromEnvCron.ok, true, fromEnvCron.error);
    assert.equal(fromEnvCron.source, "repo-local-lock");
    assert.deepEqual(fromEnvCron.modelSelection, {
      instanceId: "env-a",
      model: "env-cron",
      options: { variant: "low" },
    });

    // Allow/deny policy evaluation still applies to locked selections.
    writeJsonAt(localPath, {
      providerOverride: "blocked-a/blocked-model#variant=high",
      denylist: ["blocked-a/*"],
    });
    const deniedOverride = resolveModelTier({ ...base, tier: "bulk" });
    assert.equal(deniedOverride.ok, false);
    assert.equal(deniedOverride.code, MODEL_CODES.BLOCKED);
    assert.equal(deniedOverride.blockedBy, "denylist");
    assert.equal(deniedOverride.source, "repo-local-lock");
    assert.equal(deniedOverride.sourcePath, localPath);
    assert.match(deniedOverride.remediation, /allowlist|denylist/i);
    assert.match(deniedOverride.remediation, /--unlock/);
    writeJsonAt(localPath, {
      tiers: { bulk: "provider-b/bulk-b#variant=low" },
      lockedTier: "bulk",
    });
    writeJsonAt(globalPath, { allowlist: ["other-a/*"], tiers: { bulk: "provider-b/bulk-b#variant=low" } });
    const deniedTier = resolveModelTier({ ...base, tier: "orchestrator" });
    assert.equal(deniedTier.ok, false);
    assert.equal(deniedTier.code, MODEL_CODES.BLOCKED);
    assert.equal(deniedTier.blockedBy, "allowlist");
    assert.equal(deniedTier.lockedTier, "bulk");
    assert.equal(deniedTier.lockSource, "locked-tier");
    assert.equal(deniedTier.source, "repo-local-lock");

    // Malformed or invalid stored lock keys fail closed with MODEL_TIER_UNRESOLVED and unlock remediation.
    for (const badConfig of [
      { providerOverride: "missing-slash" },
      { providerOverride: "" },
      { providerOverride: 42 },
      { tiers: baseTiers, lockedTier: "bogus-tier" },
      { lockedTier: 42 },
      { providerOverride: "lock-a/lock-model#variant=high", lockedTier: "bogus-tier" },
    ]) {
      writeJsonAt(localPath, badConfig);
      const bad = resolveModelTier({ ...base, tier: "bulk" });
      assert.equal(bad.ok, false, JSON.stringify(badConfig));
      assert.equal(bad.code, MODEL_CODES.UNRESOLVED, JSON.stringify(badConfig));
      assert.match(bad.remediation, /--unlock/);
      assert.match(bad.remediation, /fix|malformed|invalid/i);
      assert.match(`${bad.error}\n${bad.remediation}`, /providerOverride|lockedTier/);
    }

    // resolveAllModelTiers reflects lock success and error codes.
    writeJsonAt(localPath, { tiers: baseTiers, providerOverride: lockSpec });
    writeGlobal();
    const allLocked = resolveAllModelTiers({ ...base });
    assert.equal(allLocked.ok, true);
    assert.equal(allLocked.code, "MODEL_TIER_RESOLVED");
    for (const tier of VALID_MODEL_TIERS) {
      assert.equal(allLocked.tiers[tier].source, "repo-local-lock");
      assert.deepEqual(allLocked.tiers[tier].modelSelection, lockedSelection);
    }
    writeJsonAt(localPath, { providerOverride: "bad-spec" });
    const allBad = resolveAllModelTiers({ ...base });
    assert.equal(allBad.ok, false);
    assert.equal(allBad.code, MODEL_CODES.UNRESOLVED);
    assert.deepEqual(allBad.failed, [...VALID_MODEL_TIERS]);
    writeJsonAt(localPath, { providerOverride: lockSpec, denylist: ["lock-a/*"] });
    const allBlocked = resolveAllModelTiers({ ...base });
    assert.equal(allBlocked.ok, false);
    assert.equal(allBlocked.code, MODEL_CODES.BLOCKED);
    assert.deepEqual(allBlocked.failed, [...VALID_MODEL_TIERS]);

    // Removing the lock keys restores normal repo-local precedence.
    writeJsonAt(localPath, { tiers: baseTiers });
    writeGlobal();
    const restored = resolveModelTier({ ...base, tier: "orchestrator" });
    assert.equal(restored.ok, true, restored.error);
    assert.equal(restored.source, "repo-local");
    assert.equal(restored.sourcePath, localPath);
    assert.deepEqual(restored.modelSelection, parseModelSpec(baseTiers.orchestrator));
    assert.equal(Object.prototype.hasOwnProperty.call(restored, "lockSource"), false);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.11 model lock writer: atomic locked/unlock/dry-run, normalized spec, sibling preservation, mode", () => {
  const root = tempDir("v1311-lock-writer-");
  try {
    const repo = tempGitRepo(root, "repo");
    const home = path.join(root, "home");
    fs.mkdirSync(home, { recursive: true });
    const localPath = path.join(repo, LOCAL_CONFIG_FILENAME);
    const missingGlobal = path.join(root, "missing-global.json");
    const missingT3 = path.join(root, "missing-t3.json");
    const baseOpts = {
      repoRoot: repo,
      homedir: home,
      env: {},
      globalConfigPath: missingGlobal,
      t3SettingsPath: missingT3,
    };
    const baseConfig = {
      projectId: "project-a",
      tiers: {
        bulk: "provider-b/bulk-b#variant=low",
        orchestrator: "provider-a/orch-a#variant=high",
        "verifier-high": "provider-a/vh-a#variant=high",
        "verifier-bulk": "provider-b/vb-b#variant=low",
        cron: "provider-b/bulk-b#variant=low",
      },
      allowlist: ["provider-a/*", "provider-b/*", "provider-c/*"],
      denylist: [],
      projects: { "project-a": { tiers: { bulk: "provider-b/bulk-b#variant=low" } } },
      rcloneConfigPath: ".config/rclone/rclone.conf",
      customKey: { nested: [1, true, "x"] },
    };
    writeJsonAt(localPath, baseConfig);

    const locked = lockModelTier({ ...baseOpts, lockTier: "bulk" });
    assert.equal(locked.ok, true, locked.message);
    assert.equal(locked.code, MODEL_CODES.LOCKED);
    assert.equal(locked.dryRun, false);
    assert.equal(locked.changed, true);
    assert.equal(locked.lockedTier, "bulk");
    assert.equal(locked.lockSource, "locked-tier");
    assert.equal(locked.source, "repo-local-lock");
    assert.equal(locked.sourcePath, localPath);
    assert.equal(locked.localConfigPath, localPath);
    assert.deepEqual(locked.modelSelection, {
      instanceId: "provider-b",
      model: "bulk-b",
      options: { variant: "low" },
    });
    const rawLocked = fs.readFileSync(localPath, "utf8");
    assert.equal(rawLocked.endsWith("\n"), true);
    assert.equal(rawLocked, `${JSON.stringify(readJson(localPath), null, 2)}\n`);
    assert.equal(fs.readdirSync(repo).some((name) => name.includes(".tmp")), false, "atomic write must leave no temp files");
    if (process.platform !== "win32") {
      assert.equal(fs.statSync(localPath).mode & 0o777, 0o600, "local lock config must be mode 0600");
    }
    const lockedConfig = readJson(localPath);
    for (const key of Object.keys(baseConfig)) {
      assert.deepEqual(lockedConfig[key], baseConfig[key], `sibling key ${key} must be preserved`);
    }
    assert.equal(lockedConfig.lockedTier, "bulk");
    assert.equal(lockedConfig.providerOverride, "provider-b/bulk-b#variant=low");

    // Subsequent resolution uses the lock for every tier.
    for (const tier of VALID_MODEL_TIERS) {
      const res = resolveModelTier({ ...baseOpts, tier });
      assert.equal(res.ok, true, `${tier}: ${res.error}`);
      assert.equal(res.source, "repo-local-lock");
      assert.equal(res.lockedTier, "bulk");
      assert.equal(res.lockSource, "provider-override");
      assert.deepEqual(res.modelSelection, locked.modelSelection);
    }

    // providerOverride alone normalizes object specs (sorted options, no spaces) and removes stale lockedTier.
    const overrideOnly = lockModelTier({
      ...baseOpts,
      providerOverride: { instanceId: "provider-c", model: "custom-c", thoughtLevel: "high", variant: "medium" },
    });
    assert.equal(overrideOnly.ok, true, overrideOnly.message);
    assert.equal(overrideOnly.code, MODEL_CODES.LOCKED);
    assert.equal(overrideOnly.lockedTier, null);
    assert.equal(overrideOnly.lockSource, "provider-override");
    assert.deepEqual(overrideOnly.modelSelection, {
      instanceId: "provider-c",
      model: "custom-c",
      options: { variant: "medium", thought_level: "high" },
    });
    const overrideConfig = readJson(localPath);
    assert.equal(overrideConfig.providerOverride, "provider-c/custom-c#thought_level=high,variant=medium");
    assert.equal(Object.prototype.hasOwnProperty.call(overrideConfig, "lockedTier"), false);
    for (const key of Object.keys(baseConfig)) {
      assert.deepEqual(overrideConfig[key], baseConfig[key], `sibling key ${key} must stay preserved after override`);
    }

    // providerOverride + lockTier together writes both keys and uses the explicit spec.
    const both = lockModelTier({
      ...baseOpts,
      lockTier: "orchestrator",
      providerOverride: "provider-c/custom-c#variant=max,thought_level=high",
    });
    assert.equal(both.ok, true, both.message);
    assert.equal(both.lockedTier, "orchestrator");
    assert.equal(both.lockSource, "provider-override");
    assert.deepEqual(both.modelSelection, {
      instanceId: "provider-c",
      model: "custom-c",
      options: { variant: "max", thought_level: "high" },
    });
    const bothConfig = readJson(localPath);
    assert.equal(bothConfig.lockedTier, "orchestrator");
    assert.equal(bothConfig.providerOverride, "provider-c/custom-c#thought_level=high,variant=max");

    // lockTier without an explicit override ignores existing lock keys when resolving the tier.
    const rederived = lockModelTier({ ...baseOpts, lockTier: "bulk" });
    assert.equal(rederived.ok, true, rederived.message);
    assert.equal(rederived.lockSource, "locked-tier");
    assert.equal(rederived.lockedTier, "bulk");
    assert.deepEqual(rederived.modelSelection, {
      instanceId: "provider-b",
      model: "bulk-b",
      options: { variant: "low" },
    });
    assert.equal(readJson(localPath).providerOverride, "provider-b/bulk-b#variant=low");

    // dry-run computes results without mutating the file.
    const beforeDry = fs.readFileSync(localPath, "utf8");
    const dryLock = lockModelTier({ ...baseOpts, lockTier: "orchestrator", dryRun: true });
    assert.equal(dryLock.ok, true, dryLock.message);
    assert.equal(dryLock.code, MODEL_CODES.LOCKED);
    assert.equal(dryLock.dryRun, true);
    assert.equal(dryLock.changed, true);
    assert.equal(dryLock.lockedTier, "orchestrator");
    assert.equal(fs.readFileSync(localPath, "utf8"), beforeDry, "dry-run lock must not write");
    const dryUnlock = lockModelTier({ ...baseOpts, unlock: true, dryRun: true });
    assert.equal(dryUnlock.ok, true, dryUnlock.message);
    assert.equal(dryUnlock.code, MODEL_CODES.UNLOCKED);
    assert.equal(dryUnlock.dryRun, true);
    assert.equal(dryUnlock.changed, true);
    assert.equal(fs.readFileSync(localPath, "utf8"), beforeDry, "dry-run unlock must not write");

    // unlock removes only lock keys and preserves siblings.
    const unlocked = lockModelTier({ ...baseOpts, unlock: true });
    assert.equal(unlocked.ok, true, unlocked.message);
    assert.equal(unlocked.code, MODEL_CODES.UNLOCKED);
    assert.equal(unlocked.dryRun, false);
    assert.equal(unlocked.changed, true);
    assert.equal(unlocked.lockedTier, null);
    assert.equal(unlocked.modelSelection, null);
    assert.equal(unlocked.source, "repo-local-lock");
    assert.equal(unlocked.sourcePath, localPath);
    assert.equal(unlocked.localConfigPath, localPath);
    const afterUnlock = readJson(localPath);
    assert.equal(Object.prototype.hasOwnProperty.call(afterUnlock, "lockedTier"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(afterUnlock, "providerOverride"), false);
    assert.equal(Object.keys(afterUnlock).length, Object.keys(baseConfig).length);
    for (const key of Object.keys(baseConfig)) {
      assert.deepEqual(afterUnlock[key], baseConfig[key], `sibling key ${key} must be preserved after unlock`);
    }
    const unlockAgain = lockModelTier({ ...baseOpts, unlock: true });
    assert.equal(unlockAgain.ok, true, unlockAgain.message);
    assert.equal(unlockAgain.changed, false);

    // Dry-run on an absent local config and unlock on an absent local config do not create the file.
    const repoAbsent = tempGitRepo(root, "repo-absent");
    const absentPath = path.join(repoAbsent, LOCAL_CONFIG_FILENAME);
    const dryAbsent = lockModelTier({
      ...baseOpts,
      repoRoot: repoAbsent,
      providerOverride: "provider-a/model-a#variant=high",
      dryRun: true,
    });
    assert.equal(dryAbsent.ok, true, dryAbsent.message);
    assert.equal(dryAbsent.changed, true);
    assert.equal(fs.existsSync(absentPath), false, "dry-run must not create the local config");
    const unlockAbsent = lockModelTier({ ...baseOpts, repoRoot: repoAbsent, unlock: true });
    assert.equal(unlockAbsent.ok, true, unlockAbsent.message);
    assert.equal(unlockAbsent.code, MODEL_CODES.UNLOCKED);
    assert.equal(unlockAbsent.changed, false);
    assert.equal(fs.existsSync(absentPath), false, "unlock no-op must not create the local config");
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.11 model lock writer safety: tracked, unignored, symlink, malformed, invalid, global/T3 isolation", () => {
  const root = tempDir("v1311-lock-safety-");
  try {
    const home = path.join(root, "home");
    fs.mkdirSync(home, { recursive: true });
    const missingGlobal = path.join(root, "missing-global.json");
    const missingT3 = path.join(root, "missing-t3.json");
    const baseOpts = {
      homedir: home,
      env: {},
      globalConfigPath: missingGlobal,
      t3SettingsPath: missingT3,
    };

    // Tracked local config fails closed without writing.
    const trackedRepo = tempGitRepo(root, "tracked");
    const trackedPath = path.join(trackedRepo, LOCAL_CONFIG_FILENAME);
    writeJsonAt(trackedPath, { tiers: { bulk: "provider-b/bulk-b#variant=low" } });
    runGit(trackedRepo, ["add", "-f", LOCAL_CONFIG_FILENAME]);
    const trackedBefore = fs.readFileSync(trackedPath, "utf8");
    const trackedRes = lockModelTier({ ...baseOpts, repoRoot: trackedRepo, lockTier: "bulk" });
    assert.equal(trackedRes.ok, false);
    assert.equal(trackedRes.code, MODEL_CODES.LOCAL_CONFIG_TRACKED);
    assert.match(trackedRes.message, /LOCAL_CONFIG_TRACKED/);
    assert.equal(fs.readFileSync(trackedPath, "utf8"), trackedBefore);

    // Unignored local config fails closed (existing and absent targets) without writing.
    const unignoredRepo = tempGitRepo(root, "unignored", "node_modules/\n");
    const unignoredPath = path.join(unignoredRepo, LOCAL_CONFIG_FILENAME);
    writeJsonAt(unignoredPath, { tiers: { bulk: "provider-b/bulk-b#variant=low" } });
    const unignoredBefore = fs.readFileSync(unignoredPath, "utf8");
    const unignoredRes = lockModelTier({ ...baseOpts, repoRoot: unignoredRepo, lockTier: "bulk" });
    assert.equal(unignoredRes.ok, false);
    assert.equal(unignoredRes.code, MODEL_CODES.LOCAL_CONFIG_UNIGNORED);
    assert.match(unignoredRes.message, /LOCAL_CONFIG_UNIGNORED/);
    assert.equal(fs.readFileSync(unignoredPath, "utf8"), unignoredBefore);
    fs.rmSync(unignoredPath);
    const unignoredAbsent = lockModelTier({
      ...baseOpts,
      repoRoot: unignoredRepo,
      providerOverride: "provider-a/model-a#variant=high",
    });
    assert.equal(unignoredAbsent.ok, false);
    assert.equal(unignoredAbsent.code, MODEL_CODES.LOCAL_CONFIG_UNIGNORED);
    assert.equal(fs.existsSync(unignoredPath), false);

    // Symlink target fails closed without touching target or link when symlinks are available.
    const symlinkRepo = tempGitRepo(root, "symlink");
    const symlinkPath = path.join(symlinkRepo, LOCAL_CONFIG_FILENAME);
    const symlinkTarget = path.join(root, "outside-local.json");
    writeJsonAt(symlinkTarget, { tiers: { bulk: "provider-b/bulk-b#variant=low" } });
    let symlinkCreated = false;
    try {
      fs.symlinkSync(symlinkTarget, symlinkPath, "file");
      symlinkCreated = true;
    } catch (err) {
      if (!["EPERM", "EACCES", "UNKNOWN", "ENOSYS"].includes(err && err.code)) throw err;
    }
    if (symlinkCreated) {
      const symlinkBefore = fs.readFileSync(symlinkTarget, "utf8");
      const symlinkRes = lockModelTier({ ...baseOpts, repoRoot: symlinkRepo, lockTier: "bulk" });
      assert.equal(symlinkRes.ok, false);
      assert.equal(symlinkRes.code, "LOCAL_CONFIG_UNSAFE");
      assert.equal(fs.lstatSync(symlinkPath).isSymbolicLink(), true);
      assert.equal(fs.readFileSync(symlinkTarget, "utf8"), symlinkBefore);
    }

    // Non-regular target (directory) fails closed.
    const dirRepo = tempGitRepo(root, "dir-target");
    const dirTarget = path.join(dirRepo, LOCAL_CONFIG_FILENAME);
    fs.mkdirSync(dirTarget);
    const dirRes = lockModelTier({ ...baseOpts, repoRoot: dirRepo, lockTier: "bulk" });
    assert.equal(dirRes.ok, false);
    assert.equal(dirRes.code, "LOCAL_CONFIG_UNSAFE");
    assert.equal(fs.lstatSync(dirTarget).isDirectory(), true);

    // Malformed JSON fails closed without writing.
    const malformedRepo = tempGitRepo(root, "malformed");
    const malformedPath = path.join(malformedRepo, LOCAL_CONFIG_FILENAME);
    writeFile(malformedRepo, LOCAL_CONFIG_FILENAME, "{not-json");
    const malformedRes = lockModelTier({ ...baseOpts, repoRoot: malformedRepo, lockTier: "bulk" });
    assert.equal(malformedRes.ok, false);
    assert.equal(malformedRes.code, "LOCAL_CONFIG_MALFORMED");
    assert.equal(fs.readFileSync(malformedPath, "utf8"), "{not-json");

    // Invalid tier/spec, unresolved tier, and policy-blocked tier fail closed without writing.
    const invalidRepo = tempGitRepo(root, "invalid");
    const invalidPath = path.join(invalidRepo, LOCAL_CONFIG_FILENAME);
    const invalidTier = lockModelTier({ ...baseOpts, repoRoot: invalidRepo, lockTier: "bogus-tier" });
    assert.equal(invalidTier.ok, false);
    assert.equal(invalidTier.code, "MODELS_INVALID_ARGS");
    const invalidSpec = lockModelTier({ ...baseOpts, repoRoot: invalidRepo, providerOverride: "missing-slash" });
    assert.equal(invalidSpec.ok, false);
    assert.equal(invalidSpec.code, MODEL_CODES.UNRESOLVED);
    assert.equal(fs.existsSync(invalidPath), false);
    const unresolvedTier = lockModelTier({ ...baseOpts, repoRoot: invalidRepo, lockTier: "bulk" });
    assert.equal(unresolvedTier.ok, false);
    assert.equal(unresolvedTier.code, MODEL_CODES.UNRESOLVED);
    assert.match(unresolvedTier.remediation, /\.agent-harness\.local\.json/);
    assert.equal(fs.existsSync(invalidPath), false);

    const deniedRepo = tempGitRepo(root, "denied");
    const deniedPath = path.join(deniedRepo, LOCAL_CONFIG_FILENAME);
    writeJsonAt(deniedPath, {
      tiers: { bulk: "provider-b/bulk-b#variant=low" },
      denylist: ["provider-b/*"],
    });
    const deniedBefore = fs.readFileSync(deniedPath, "utf8");
    const denied = lockModelTier({ ...baseOpts, repoRoot: deniedRepo, lockTier: "bulk" });
    assert.equal(denied.ok, false);
    assert.equal(denied.code, MODEL_CODES.BLOCKED);
    assert.equal(denied.blockedBy, "denylist");
    assert.equal(fs.readFileSync(deniedPath, "utf8"), deniedBefore);

    // Global config and T3 settings are never written.
    const isoRepo = tempGitRepo(root, "isolated");
    const isoLocal = path.join(isoRepo, LOCAL_CONFIG_FILENAME);
    writeJsonAt(isoLocal, {
      tiers: { bulk: "provider-b/bulk-b#variant=low" },
      allowlist: ["provider-b/*"],
    });
    const globalPath = path.join(root, "global.json");
    const t3Path = path.join(root, "t3-settings.json");
    const globalBefore = writeJsonAt(globalPath, { tiers: { bulk: "global-b/global-bulk#variant=low" } });
    const t3Before = writeJsonAt(t3Path, { fallbackModelSelection: { instanceId: "t3-b", model: "t3-fallback" } });
    const globalRaw = fs.readFileSync(globalBefore, "utf8");
    const t3Raw = fs.readFileSync(t3Before, "utf8");
    const isoLock = lockModelTier({
      ...baseOpts,
      repoRoot: isoRepo,
      globalConfigPath: globalPath,
      t3SettingsPath: t3Path,
      lockTier: "bulk",
    });
    assert.equal(isoLock.ok, true, isoLock.message);
    assert.equal(fs.readFileSync(globalPath, "utf8"), globalRaw, "global config must stay untouched");
    assert.equal(fs.readFileSync(t3Path, "utf8"), t3Raw, "T3 settings must stay untouched");
    const refuseGlobal = lockModelTier({
      ...baseOpts,
      repoRoot: isoRepo,
      localConfigPath: globalPath,
      globalConfigPath: globalPath,
      t3SettingsPath: t3Path,
      providerOverride: "provider-b/bulk-b#variant=low",
    });
    assert.equal(refuseGlobal.ok, false);
    assert.equal(refuseGlobal.code, "LOCAL_CONFIG_UNSAFE");
    assert.equal(fs.readFileSync(globalPath, "utf8"), globalRaw);
    const defaultGlobal = path.join(home, ".config", "agent-overwatch", "local.json");
    const defaultGlobalRaw = JSON.stringify({ tiers: { bulk: "provider-b/bulk-b#variant=low" } }, null, 2) + "\n";
    fs.mkdirSync(path.dirname(defaultGlobal), { recursive: true });
    fs.writeFileSync(defaultGlobal, defaultGlobalRaw, "utf8");
    const refuseDefaultGlobal = lockModelTier({
      ...baseOpts,
      repoRoot: isoRepo,
      localConfigPath: defaultGlobal,
      providerOverride: "provider-b/bulk-b#variant=low",
    });
    assert.equal(refuseDefaultGlobal.ok, false);
    assert.equal(refuseDefaultGlobal.code, "LOCAL_CONFIG_UNSAFE");
    assert.equal(fs.readFileSync(defaultGlobal, "utf8"), defaultGlobalRaw);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.11 model lock CLI: lock, provider override, dry-run, redact, unlock, help, unchanged verify/all", () => {
  const root = tempDir("v1311-lock-cli-");
  try {
    const repo = tempGitRepo(root, "repo");
    const home = path.join(root, "home");
    fs.mkdirSync(home, { recursive: true });
    const missingGlobal = path.join(root, "missing-global.json");
    const missingT3 = path.join(root, "missing-t3.json");
    const localPath = path.join(repo, LOCAL_CONFIG_FILENAME);
    const baseConfig = {
      projectId: "project-a",
      tiers: {
        bulk: "provider-b/bulk-b#variant=low",
        orchestrator: "provider-a/orch-a#variant=high",
        "verifier-high": "provider-a/vh-a#variant=high",
        "verifier-bulk": "provider-b/vb-b#variant=low",
        cron: "provider-b/bulk-b#variant=low",
      },
      allowlist: ["provider-a/*", "provider-b/*", "provider-c/*"],
      rcloneConfigPath: ".config/rclone.conf",
      customKey: { keep: "yes", count: 2 },
    };
    writeJsonAt(localPath, baseConfig);
    const cliEnv = {
      ...process.env,
      OVERWATCH_LOCAL_CONFIG: path.join(home, "env-missing-global.json"),
      T3_SETTINGS_PATH: path.join(home, "env-missing-t3.json"),
    };
    const modelArgs = ["--repo", repo, "--global-config", missingGlobal, "--t3-settings", missingT3, "--json"];
    const runModels = (extra, env = cliEnv) => runNode([OVERWATCH_BIN, "models", ...modelArgs, ...extra], { env });

    const lockCli = runModels(["--lock-tier", "bulk"]);
    assert.equal(lockCli.status, 0, lockCli.stderr || lockCli.stdout);
    const lockJson = parseJson(lockCli.stdout, "lock cli");
    assert.equal(lockJson.ok, true);
    assert.equal(lockJson.code, MODEL_CODES.LOCKED);
    assert.equal(lockJson.dryRun, false);
    assert.equal(lockJson.changed, true);
    assert.equal(lockJson.lockedTier, "bulk");
    assert.equal(lockJson.source, "repo-local-lock");
    assert.equal(lockJson.sourcePath, localPath);
    assert.equal(lockJson.localConfigPath, localPath);
    assert.deepEqual(lockJson.modelSelection, {
      instanceId: "provider-b",
      model: "bulk-b",
      options: { variant: "low" },
    });
    const lockedConfig = readJson(localPath);
    for (const key of Object.keys(baseConfig)) {
      assert.deepEqual(lockedConfig[key], baseConfig[key], `CLI lock must preserve sibling ${key}`);
    }
    assert.equal(lockedConfig.lockedTier, "bulk");
    assert.equal(lockedConfig.providerOverride, "provider-b/bulk-b#variant=low");

    // Every tier resolves to the lock, even with OVERWATCH_MODEL_CRON set.
    const lockedTierCli = runModels(["--tier", "orchestrator"], { ...cliEnv, OVERWATCH_MODEL_CRON: "env-a/env-cron#variant=low" });
    assert.equal(lockedTierCli.status, 0, lockedTierCli.stderr || lockedTierCli.stdout);
    const lockedTierJson = parseJson(lockedTierCli.stdout, "locked tier cli");
    assert.equal(lockedTierJson.ok, true);
    assert.equal(lockedTierJson.source, "repo-local-lock");
    assert.equal(lockedTierJson.lockedTier, "bulk");
    assert.equal(lockedTierJson.lockSource, "provider-override");
    assert.deepEqual(lockedTierJson.modelSelection, lockJson.modelSelection);
    const lockedAllCli = runModels(["--all"], { ...cliEnv, OVERWATCH_MODEL_CRON: "env-a/env-cron#variant=low" });
    assert.equal(lockedAllCli.status, 0, lockedAllCli.stderr || lockedAllCli.stdout);
    const lockedAllJson = parseJson(lockedAllCli.stdout, "locked all cli");
    assert.equal(lockedAllJson.ok, true);
    for (const tier of VALID_MODEL_TIERS) {
      assert.equal(lockedAllJson.tiers[tier].ok, true, `${tier}: ${lockedAllJson.tiers[tier].error}`);
      assert.equal(lockedAllJson.tiers[tier].source, "repo-local-lock");
      assert.deepEqual(lockedAllJson.tiers[tier].modelSelection, lockJson.modelSelection);
    }

    // providerOverride alone normalizes options, removes stale lockedTier, and preserves siblings.
    const overrideCli = runModels(["--provider-override", "provider-c/custom-c#variant=max,thought_level=high"]);
    assert.equal(overrideCli.status, 0, overrideCli.stderr || overrideCli.stdout);
    const overrideJson = parseJson(overrideCli.stdout, "override cli");
    assert.equal(overrideJson.ok, true);
    assert.equal(overrideJson.code, MODEL_CODES.LOCKED);
    assert.equal(overrideJson.lockedTier, null);
    assert.equal(overrideJson.lockSource, "provider-override");
    assert.deepEqual(overrideJson.modelSelection, {
      instanceId: "provider-c",
      model: "custom-c",
      options: { variant: "max", thought_level: "high" },
    });
    const overrideConfig = readJson(localPath);
    assert.equal(overrideConfig.providerOverride, "provider-c/custom-c#thought_level=high,variant=max");
    assert.equal(Object.prototype.hasOwnProperty.call(overrideConfig, "lockedTier"), false);
    for (const key of Object.keys(baseConfig)) {
      assert.deepEqual(overrideConfig[key], baseConfig[key], `CLI override must preserve sibling ${key}`);
    }

    // providerOverride with lockTier writes both keys; lockTier alone later ignores the old lock.
    const bothCli = runModels(["--lock-tier", "orchestrator", "--provider-override", "provider-c/custom-c#variant=low,thought_level=high"]);
    assert.equal(bothCli.status, 0, bothCli.stderr || bothCli.stdout);
    const bothJson = parseJson(bothCli.stdout, "both cli");
    assert.equal(bothJson.ok, true);
    assert.equal(bothJson.lockedTier, "orchestrator");
    assert.equal(bothJson.lockSource, "provider-override");
    assert.deepEqual(bothJson.modelSelection, {
      instanceId: "provider-c",
      model: "custom-c",
      options: { variant: "low", thought_level: "high" },
    });
    const bothConfig = readJson(localPath);
    assert.equal(bothConfig.lockedTier, "orchestrator");
    assert.equal(bothConfig.providerOverride, "provider-c/custom-c#thought_level=high,variant=low");
    const rederivedCli = runModels(["--lock-tier", "bulk"]);
    assert.equal(rederivedCli.status, 0, rederivedCli.stderr || rederivedCli.stdout);
    const rederivedJson = parseJson(rederivedCli.stdout, "rederived cli");
    assert.equal(rederivedJson.ok, true);
    assert.equal(rederivedJson.lockedTier, "bulk");
    assert.equal(rederivedJson.lockSource, "locked-tier");
    assert.deepEqual(rederivedJson.modelSelection, {
      instanceId: "provider-b",
      model: "bulk-b",
      options: { variant: "low" },
    });
    assert.equal(readJson(localPath).providerOverride, "provider-b/bulk-b#variant=low");

    // --dry-run leaves the local config unchanged.
    const beforeDry = fs.readFileSync(localPath, "utf8");
    const dryCli = runModels(["--lock-tier", "orchestrator", "--dry-run"]);
    assert.equal(dryCli.status, 0, dryCli.stderr || dryCli.stdout);
    const dryJson = parseJson(dryCli.stdout, "dry cli");
    assert.equal(dryJson.ok, true);
    assert.equal(dryJson.code, MODEL_CODES.LOCKED);
    assert.equal(dryJson.dryRun, true);
    assert.equal(dryJson.changed, true);
    assert.equal(dryJson.lockedTier, "orchestrator");
    assert.equal(fs.readFileSync(localPath, "utf8"), beforeDry, "CLI --dry-run must not write");

    // --redact / --redact-paths hide model slugs and paths while preserving codes.
    const redactedCli = runModels(["--lock-tier", "orchestrator", "--dry-run", "--redact"]);
    assert.equal(redactedCli.status, 0, redactedCli.stderr || redactedCli.stdout);
    assert.equal(redactedCli.stdout.includes("provider-a"), false, "--redact must not leak provider slug");
    assert.equal(redactedCli.stdout.includes("orch-a"), false, "--redact must not leak model slug");
    assert.equal(redactedCli.stdout.includes(repo), false, "--redact must not leak repo path");
    const redactedJson = parseJson(redactedCli.stdout, "redacted cli");
    assert.equal(redactedJson.ok, true);
    assert.equal(redactedJson.code, MODEL_CODES.LOCKED);
    assert.equal(redactedJson.modelSelection.instanceId, "<redacted-model>");
    assert.equal(redactedJson.modelSelection.model, "<redacted-model>");
    const redactedUnlockCli = runModels(["--unlock", "--dry-run", "--redact-paths"]);
    assert.equal(redactedUnlockCli.status, 0, redactedUnlockCli.stderr || redactedUnlockCli.stdout);
    assert.equal(redactedUnlockCli.stdout.includes(repo), false, "--redact-paths must not leak repo path");
    const redactedUnlockJson = parseJson(redactedUnlockCli.stdout, "redacted unlock cli");
    assert.equal(redactedUnlockJson.ok, true);
    assert.equal(redactedUnlockJson.code, MODEL_CODES.UNLOCKED);
    assert.equal(redactedUnlockJson.sourcePath.includes("<repo>"), true);
    assert.equal(fs.readFileSync(localPath, "utf8"), beforeDry, "redacted dry-run must not write");

    // --unlock removes only lock keys and restores normal resolution.
    const unlockCli = runModels(["--unlock"]);
    assert.equal(unlockCli.status, 0, unlockCli.stderr || unlockCli.stdout);
    const unlockJson = parseJson(unlockCli.stdout, "unlock cli");
    assert.equal(unlockJson.ok, true);
    assert.equal(unlockJson.code, MODEL_CODES.UNLOCKED);
    assert.equal(unlockJson.changed, true);
    assert.equal(unlockJson.lockedTier, null);
    assert.equal(unlockJson.modelSelection, null);
    assert.equal(unlockJson.source, "repo-local-lock");
    const afterUnlock = readJson(localPath);
    assert.equal(Object.prototype.hasOwnProperty.call(afterUnlock, "lockedTier"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(afterUnlock, "providerOverride"), false);
    assert.equal(Object.keys(afterUnlock).length, Object.keys(baseConfig).length);
    for (const key of Object.keys(baseConfig)) {
      assert.deepEqual(afterUnlock[key], baseConfig[key], `CLI unlock must preserve sibling ${key}`);
    }
    const unlockAgainCli = runModels(["--unlock"]);
    assert.equal(unlockAgainCli.status, 0, unlockAgainCli.stderr || unlockAgainCli.stdout);
    assert.equal(parseJson(unlockAgainCli.stdout, "unlock again cli").changed, false);

    // Unlock on a repo without a local config is an ok no-op and creates nothing.
    const repoAbsent = tempGitRepo(root, "repo-cli-absent");
    const absentPath = path.join(repoAbsent, LOCAL_CONFIG_FILENAME);
    const absentUnlockCli = runNode([OVERWATCH_BIN, "models", "--repo", repoAbsent, "--global-config", missingGlobal, "--t3-settings", missingT3, "--json", "--unlock"], { env: cliEnv });
    assert.equal(absentUnlockCli.status, 0, absentUnlockCli.stderr || absentUnlockCli.stdout);
    const absentUnlockJson = parseJson(absentUnlockCli.stdout, "absent unlock cli");
    assert.equal(absentUnlockJson.ok, true);
    assert.equal(absentUnlockJson.code, MODEL_CODES.UNLOCKED);
    assert.equal(absentUnlockJson.changed, false);
    assert.equal(fs.existsSync(absentPath), false);

    // Existing --tier, --all, and --verify behavior stays unchanged after unlock.
    const normalTier = runModels(["--tier", "orchestrator"]);
    assert.equal(normalTier.status, 0, normalTier.stderr || normalTier.stdout);
    const normalTierJson = parseJson(normalTier.stdout, "normal tier cli");
    assert.equal(normalTierJson.ok, true);
    assert.equal(normalTierJson.source, "repo-local");
    assert.deepEqual(normalTierJson.modelSelection, parseModelSpec(baseConfig.tiers.orchestrator));
    const normalAll = runModels(["--all"]);
    assert.equal(normalAll.status, 0, normalAll.stderr || normalAll.stdout);
    assert.equal(parseJson(normalAll.stdout, "normal all cli").ok, true);
    const matchCli = runModels(["--verify", "--tier", "bulk", "--actual", "provider-b/bulk-b#variant=low"]);
    assert.equal(matchCli.status, 0, matchCli.stderr || matchCli.stdout);
    assert.equal(parseJson(matchCli.stdout, "verify match cli").code, MODEL_CODES.MATCH);
    const mismatchCli = runModels(["--verify", "--tier", "bulk", "--actual", "provider-a/orch-a#variant=high"]);
    assert.equal(mismatchCli.status, 1);
    assert.equal(parseJson(mismatchCli.stdout, "verify mismatch cli").code, MODEL_CODES.MISMATCH);

    // Help surfaces document the new flags and lock behavior.
    for (const token of [
      "--lock-tier",
      "--provider-override",
      "--unlock",
      "--dry-run",
      "lockedTier",
      "providerOverride",
      "repo-local-lock",
      "MODEL_TIER_LOCKED",
      "MODEL_TIER_UNLOCKED",
      "LOCAL_CONFIG_TRACKED",
      "LOCAL_CONFIG_UNIGNORED",
      "OVERWATCH_MODEL_CRON",
    ]) {
      assert.equal(MODELS_HELP.includes(token), true, `MODELS_HELP missing ${token}`);
    }
    assert.equal(SUBCOMMAND_HELP.models.usage.includes("--lock-tier"), true);
    assert.equal(SUBCOMMAND_HELP.models.usage.includes("--provider-override"), true);
    assert.equal(SUBCOMMAND_HELP.models.usage.includes("--unlock"), true);
    assert.equal(SUBCOMMAND_HELP.models.usage.includes("--dry-run"), true);
    const optionsText = [
      ...SUBCOMMAND_HELP.models.options.map((entry) => `${entry.flag} ${entry.description}`),
      ...SUBCOMMAND_HELP.models.exitCodes.map((entry) => `${entry.code} ${entry.meaning}`),
    ].join("\n");
    for (const token of ["--lock-tier", "--provider-override", "--unlock", "--dry-run", "MODEL_TIER_LOCKED", "MODEL_TIER_UNLOCKED", "LOCAL_CONFIG_UNIGNORED"]) {
      assert.equal(optionsText.includes(token), true, `SUBCOMMAND_HELP.models options/exit codes missing ${token}`);
    }
    const modelsHelpCli = runNode([OVERWATCH_BIN, "models", "--help"]);
    assert.equal(modelsHelpCli.status, 0);
    for (const token of ["--lock-tier", "--provider-override", "--unlock", "--dry-run", "repo-local-lock"]) {
      assert.equal(modelsHelpCli.stdout.includes(token), true, `models --help missing ${token}`);
    }
    const helpModelsCli = runNode([OVERWATCH_BIN, "help", "models"]);
    assert.equal(helpModelsCli.status, 0);
    assert.equal(helpModelsCli.stdout.includes("--lock-tier"), true);
    const globalHelp = runNode([OVERWATCH_BIN, "--help"]);
    assert.equal(globalHelp.status, 0);
    for (const token of ["--lock-tier", "--provider-override", "--unlock", "--dry-run"]) {
      assert.equal(globalHelp.stdout.includes(token), true, `top-level help missing ${token}`);
    }
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.11 model lock CLI safety: tracked/unignored/malformed fail closed and invalid args exit 1", () => {
  const root = tempDir("v1311-lock-cli-safety-");
  try {
    const home = path.join(root, "home");
    fs.mkdirSync(home, { recursive: true });
    const missingGlobal = path.join(root, "missing-global.json");
    const missingT3 = path.join(root, "missing-t3.json");
    const cliEnv = {
      ...process.env,
      OVERWATCH_LOCAL_CONFIG: path.join(home, "env-missing-global.json"),
      T3_SETTINGS_PATH: path.join(home, "env-missing-t3.json"),
    };
    const runFor = (repo, extra = []) => runNode([
      OVERWATCH_BIN, "models", "--repo", repo,
      "--global-config", missingGlobal, "--t3-settings", missingT3,
      "--json", ...extra,
    ], { env: cliEnv });

    // Tracked local config.
    const trackedRepo = tempGitRepo(root, "tracked");
    const trackedPath = path.join(trackedRepo, LOCAL_CONFIG_FILENAME);
    writeJsonAt(trackedPath, { tiers: { bulk: "provider-b/bulk-b#variant=low" } });
    runGit(trackedRepo, ["add", "-f", LOCAL_CONFIG_FILENAME]);
    const trackedBefore = fs.readFileSync(trackedPath, "utf8");
    const trackedCli = runFor(trackedRepo, ["--lock-tier", "bulk"]);
    assert.equal(trackedCli.status, 1);
    const trackedJson = parseJson(trackedCli.stdout, "tracked cli");
    assert.equal(trackedJson.ok, false);
    assert.equal(trackedJson.code, MODEL_CODES.LOCAL_CONFIG_TRACKED);
    assert.equal(fs.readFileSync(trackedPath, "utf8"), trackedBefore);
    assert.equal(trackedCli.stdout.includes(trackedBefore), false, "CLI must never print local config contents");

    // Unignored local config (existing and absent).
    const unignoredRepo = tempGitRepo(root, "unignored", "node_modules/\n");
    const unignoredPath = path.join(unignoredRepo, LOCAL_CONFIG_FILENAME);
    writeJsonAt(unignoredPath, { tiers: { bulk: "provider-b/bulk-b#variant=low" } });
    const unignoredBefore = fs.readFileSync(unignoredPath, "utf8");
    const unignoredCli = runFor(unignoredRepo, ["--lock-tier", "bulk"]);
    assert.equal(unignoredCli.status, 1);
    const unignoredJson = parseJson(unignoredCli.stdout, "unignored cli");
    assert.equal(unignoredJson.ok, false);
    assert.equal(unignoredJson.code, MODEL_CODES.LOCAL_CONFIG_UNIGNORED);
    assert.equal(fs.readFileSync(unignoredPath, "utf8"), unignoredBefore);
    fs.rmSync(unignoredPath);
    const unignoredAbsentCli = runFor(unignoredRepo, ["--provider-override", "provider-a/model-a#variant=high"]);
    assert.equal(unignoredAbsentCli.status, 1);
    assert.equal(parseJson(unignoredAbsentCli.stdout, "unignored absent cli").code, MODEL_CODES.LOCAL_CONFIG_UNIGNORED);
    assert.equal(fs.existsSync(unignoredPath), false);

    // Malformed JSON.
    const malformedRepo = tempGitRepo(root, "malformed");
    const malformedPath = path.join(malformedRepo, LOCAL_CONFIG_FILENAME);
    writeFile(malformedRepo, LOCAL_CONFIG_FILENAME, "{not-json");
    const malformedCli = runFor(malformedRepo, ["--lock-tier", "bulk"]);
    assert.equal(malformedCli.status, 1);
    assert.equal(parseJson(malformedCli.stdout, "malformed cli").code, "LOCAL_CONFIG_MALFORMED");
    assert.equal(fs.readFileSync(malformedPath, "utf8"), "{not-json");

    // Symlink target when the platform permits creating one.
    const symlinkRepo = tempGitRepo(root, "symlink");
    const symlinkPath = path.join(symlinkRepo, LOCAL_CONFIG_FILENAME);
    const symlinkTarget = path.join(root, "outside-local.json");
    writeJsonAt(symlinkTarget, { tiers: { bulk: "provider-b/bulk-b#variant=low" } });
    try {
      fs.symlinkSync(symlinkTarget, symlinkPath, "file");
      const symlinkCli = runFor(symlinkRepo, ["--lock-tier", "bulk"]);
      assert.equal(symlinkCli.status, 1);
      assert.equal(parseJson(symlinkCli.stdout, "symlink cli").code, "LOCAL_CONFIG_UNSAFE");
      assert.equal(fs.lstatSync(symlinkPath).isSymbolicLink(), true);
    } catch (err) {
      if (!["EPERM", "EACCES", "UNKNOWN", "ENOSYS"].includes(err && err.code)) throw err;
    }

    // Invalid arguments and fail-closed resolution.
    const validRepo = tempGitRepo(root, "valid");
    const invalidTierCli = runFor(validRepo, ["--lock-tier", "bogus-tier"]);
    assert.equal(invalidTierCli.status, 1);
    const invalidTierPayload = parseJson(invalidTierCli.stderr, "invalid lock tier cli");
    assert.equal(invalidTierPayload.ok, false);
    assert.equal(invalidTierPayload.code, "MODELS_INVALID_ARGS");
    const mixedTierCli = runFor(validRepo, ["--lock-tier", "bulk", "--tier", "orchestrator"]);
    assert.equal(mixedTierCli.status, 1);
    assert.equal(parseJson(mixedTierCli.stderr, "mixed lock+tier cli").code, "MODELS_INVALID_ARGS");
    const mixedUnlockCli = runFor(validRepo, ["--unlock", "--tier", "bulk"]);
    assert.equal(mixedUnlockCli.status, 1);
    assert.equal(parseJson(mixedUnlockCli.stderr, "mixed unlock+tier cli").code, "MODELS_INVALID_ARGS");
    const mixedVerifyCli = runFor(validRepo, ["--provider-override", "provider-a/model-a#variant=high", "--verify", "--tier", "bulk"]);
    assert.equal(mixedVerifyCli.status, 1);
    assert.equal(parseJson(mixedVerifyCli.stderr, "mixed override+verify cli").code, "MODELS_INVALID_ARGS");
    const invalidSpecCli = runFor(validRepo, ["--provider-override", "missing-slash"]);
    assert.equal(invalidSpecCli.status, 1);
    const invalidSpecJson = parseJson(invalidSpecCli.stdout, "invalid spec cli");
    assert.equal(invalidSpecJson.ok, false);
    assert.equal(invalidSpecJson.code, MODEL_CODES.UNRESOLVED);
    assert.equal(fs.existsSync(path.join(validRepo, LOCAL_CONFIG_FILENAME)), false);
    const unresolvedCli = runFor(validRepo, ["--lock-tier", "bulk"]);
    assert.equal(unresolvedCli.status, 1);
    const unresolvedJson = parseJson(unresolvedCli.stdout, "unresolved lock cli");
    assert.equal(unresolvedJson.ok, false);
    assert.equal(unresolvedJson.code, MODEL_CODES.UNRESOLVED);
    assert.match(unresolvedJson.remediation, /\.agent-harness\.local\.json/);
    assert.equal(fs.existsSync(path.join(validRepo, LOCAL_CONFIG_FILENAME)), false);

    // Text-mode output still reports lock results and errors without JSON.
    const textRepo = tempGitRepo(root, "text");
    const textLock = runNode([
      OVERWATCH_BIN, "models", "--repo", textRepo,
      "--global-config", missingGlobal, "--t3-settings", missingT3,
      "--lock-tier", "bulk", "--provider-override", "provider-a/model-a#variant=high",
    ], { env: cliEnv });
    assert.equal(textLock.status, 0, textLock.stderr || textLock.stdout);
    assert.match(textLock.stdout, /MODEL_TIER_LOCKED/);
    assert.match(textLock.stdout, /repo-local-lock/);
    assert.match(textLock.stdout, /Selection:/);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.11 model lock tests never create a .agent-harness.local.json in the live repository", () => {
  assert.equal(fs.existsSync(path.join(REPO_ROOT, LOCAL_CONFIG_FILENAME)), false);
});
