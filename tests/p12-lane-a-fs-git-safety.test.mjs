import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_ATOMIC_WRITE_BASE_DELAY_MS,
  DEFAULT_ATOMIC_WRITE_RETRIES,
  DEFAULT_GIT_LOCK_BASE_DELAY_MS,
  DEFAULT_GIT_LOCK_RETRIES,
  DEFAULT_GIT_MAX_BUFFER,
  DEFAULT_STALE_LOCK_AGE_MS,
  GIT_INHERITED_ENV_KEYS,
  WINDOWS_RESERVED_DEVICE_NAMES,
  classifyWorktreeSafety,
  cleanGitEnv,
  detectGitLockFiles,
  isTransientGitError,
  killProcessTree,
  runGitSync,
  validateSafePathSegment,
  validateSafeRelativePath,
  validateSafeSlug,
  writeFileAtomicSync,
} from "../harness/tools/fs-git-safety.mjs";
import { DEFAULT_HARNESS_CONFIG } from "../harness/tools/harness-config.mjs";
import {
  SHARED_LOCKFILES,
  SHARED_MANIFESTS,
  parseSwarmArgs,
  planSwarm,
  runSwarmCli,
} from "../harness/tools/swarm-plan.mjs";
import { inspectGitSyncState } from "../harness/tools/drive-code-sync.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RM_OPTS = { recursive: true, force: true, maxRetries: 8, retryDelay: 80 };
const WINDOWS_SEP = String.fromCharCode(92);

function createRng(seed) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    bool(prob = 0.5) {
      return this.next() < prob;
    },
    pick(items) {
      return items[this.int(0, items.length - 1)];
    },
    token(len, alphabet = "abcdefghijklmnopqrstuvwxyz0123456789") {
      let out = "";
      for (let i = 0; i < len; i++) out += alphabet[this.int(0, alphabet.length - 1)];
      return out;
    },
  };
}

function gitRun(cwd, args, allowedFailure = false) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    env: cleanGitEnv(),
  });
  if (!allowedFailure) assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  return res;
}

function initRepo(dir) {
  fs.mkdirSync(dir, { recursive: true });
  gitRun(dir, ["init", "-b", "main"]);
  gitRun(dir, ["config", "user.email", "p12@example.com"]);
  gitRun(dir, ["config", "user.name", "P12 Tester"]);
  fs.writeFileSync(path.join(dir, "README.md"), "# P12 fixture\n", "utf8");
  gitRun(dir, ["add", "README.md"]);
  gitRun(dir, ["commit", "-m", "chore: init fixture"]);
  return dir;
}

function normalizedPath(value) {
  let target = path.resolve(value);
  try {
    target = fs.realpathSync.native(target);
  } catch {
    try {
      target = fs.realpathSync(target);
    } catch {}
  }
  const resolved = target.replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function withProcessEnv(overrides, fn) {
  const previous = new Map();
  for (const key of Object.keys(overrides)) {
    previous.set(key, Object.prototype.hasOwnProperty.call(process.env, key) ? process.env[key] : undefined);
    if (overrides[key] === undefined) delete process.env[key];
    else process.env[key] = overrides[key];
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("P12 Lane A constants and exports match the shared safety contract", () => {
  assert.equal(DEFAULT_GIT_MAX_BUFFER, 16 * 1024 * 1024);
  assert.equal(DEFAULT_GIT_LOCK_RETRIES, 4);
  assert.equal(DEFAULT_GIT_LOCK_BASE_DELAY_MS, 60);
  assert.equal(DEFAULT_ATOMIC_WRITE_RETRIES, 5);
  assert.equal(DEFAULT_ATOMIC_WRITE_BASE_DELAY_MS, 50);
  assert.equal(DEFAULT_STALE_LOCK_AGE_MS, 60000);
  for (const key of [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_COMMON_DIR",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_NAMESPACE",
    "GIT_SUPER_PREFIX",
    "GIT_CONFIG_PARAMETERS",
    "GIT_CONFIG_COUNT",
  ]) {
    assert.equal(GIT_INHERITED_ENV_KEYS.has(key), true, `missing inherited env key ${key}`);
  }
  for (const name of ["CON", "PRN", "AUX", "NUL", "COM1", "COM9", "LPT1", "LPT9"]) {
    assert.equal(WINDOWS_RESERVED_DEVICE_NAMES.has(name), true, `missing reserved device name ${name}`);
  }
  const cleaned = cleanGitEnv({
    git_dir: "/tmp/evil",
    GIT_WORK_TREE: "/tmp/evil-worktree",
    Git_Index_File: "/tmp/evil-index",
    GIT_CONFIG_COUNT: "1",
    GIT_OPTIONAL_LOCKS: "1",
    PATH: "/usr/bin",
  });
  for (const key of Object.keys(cleaned)) {
    assert.equal(key.toUpperCase().startsWith("GIT_DIR"), false);
    assert.equal(key.toUpperCase() === "GIT_WORK_TREE" || key.toUpperCase() === "GIT_INDEX_FILE", false);
    assert.equal(key.toUpperCase() === "GIT_CONFIG_COUNT", false);
    assert.equal(key.toUpperCase() === "GIT_OPTIONAL_LOCKS" && key !== "GIT_OPTIONAL_LOCKS", false);
  }
  assert.equal(cleaned.GIT_OPTIONAL_LOCKS, "0");
  assert.equal(cleaned.PATH, "/usr/bin");
  assert.equal("git_dir" in cleaned, false, "cleanGitEnv must strip keys case-insensitively");
});

test("P12 Lane A empirical: poisoned GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE env cannot redirect git commands", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-env-"));
  try {
    const repoA = initRepo(path.join(root, "repo-a"));
    const repoB = initRepo(path.join(root, "repo-b"));
    fs.writeFileSync(path.join(repoB, "decoy.txt"), "decoy\n", "utf8");
    gitRun(repoB, ["add", "decoy.txt"]);
    gitRun(repoB, ["commit", "-m", "chore: decoy"]);
    const expectedHead = gitRun(repoA, ["rev-parse", "--short", "HEAD"]).stdout.trim();
    const decoyHead = gitRun(repoB, ["rev-parse", "--short", "HEAD"]).stdout.trim();
    assert.notEqual(expectedHead, decoyHead);

    withProcessEnv({
      GIT_DIR: path.join(repoB, ".git"),
      GIT_WORK_TREE: repoB,
      GIT_INDEX_FILE: path.join(repoB, ".git", "index"),
    }, () => {
      const inside = runGitSync(["rev-parse", "--is-inside-work-tree"], { cwd: repoA });
      assert.equal(inside.error, undefined);
      assert.equal(inside.status, 0, inside.stderr);
      assert.equal(String(inside.stdout).trim(), "true");
      const top = runGitSync(["rev-parse", "--show-toplevel"], { cwd: repoA });
      assert.equal(top.status, 0, top.stderr);
      assert.equal(normalizedPath(String(top.stdout).trim()), normalizedPath(repoA));
      const head = runGitSync(["rev-parse", "--short", "HEAD"], { cwd: repoA });
      assert.equal(String(head.stdout).trim(), expectedHead);
      const state = inspectGitSyncState(repoA);
      assert.equal(state.head, expectedHead, "inspectGitSyncState must ignore poisoned inherited git env");
    });

    const explicit = runGitSync(["rev-parse", "--short", "HEAD"], {
      cwd: repoA,
      env: {
        GIT_DIR: path.join(repoB, ".git"),
        GIT_WORK_TREE: repoB,
        GIT_INDEX_FILE: path.join(repoB, ".git", "index"),
      },
    });
    assert.equal(explicit.status, 0, explicit.stderr);
    assert.equal(String(explicit.stdout).trim(), expectedHead);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("P12 Lane A empirical: non-ASCII filenames are emitted raw via core.quotepath=false", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-unicode-"));
  try {
    const repo = initRepo(root);
    gitRun(repo, ["config", "core.quotepath", "true"]);
    const unicodeName = "caf\u00e9-\u00fcber.txt";
    fs.writeFileSync(path.join(repo, unicodeName), "unicode fixture\n", "utf8");
    gitRun(repo, ["add", "-A"]);
    gitRun(repo, ["commit", "-m", "chore: unicode fixture"]);

    const raw = runGitSync(["ls-files"], { cwd: repo });
    assert.equal(raw.status, 0, raw.stderr);
    assert.equal(String(raw.stdout).includes(unicodeName), true, "default runGitSync must set core.quotepath=false");
    assert.equal(String(raw.stdout).includes("\\303"), false, "non-ASCII path must not be octal-quoted");

    const quoted = runGitSync(["ls-files"], { cwd: repo, quotePath: true });
    assert.equal(quoted.status, 0, quoted.stderr);
    assert.equal(String(quoted.stdout).includes(unicodeName), false, "quotePath:true must preserve git quoting behavior");
    assert.equal(String(quoted.stdout).includes("\\303"), true);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("P12 Lane A empirical: real lock detection resolves linked worktrees, stale vs live git, and redacted paths", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-locks-"));
  try {
    const main = initRepo(path.join(root, "main"));
    fs.writeFileSync(path.join(main, "work.txt"), "worktree base\n", "utf8");
    gitRun(main, ["add", "work.txt"]);
    gitRun(main, ["commit", "-m", "chore: worktree base"]);
    const linked = path.join(root, "linked");
    gitRun(main, ["worktree", "add", "-b", "wt-p12", linked]);
    assert.equal(fs.statSync(path.join(linked, ".git")).isFile(), true, "linked worktree .git must be a gitfile");
    const commonDir = path.join(main, ".git");
    const worktreeEntries = fs.readdirSync(path.join(commonDir, "worktrees"), { withFileTypes: true }).filter((entry) => entry.isDirectory());
    assert.equal(worktreeEntries.length, 1);
    const linkedGitDir = path.join(commonDir, "worktrees", worktreeEntries[0].name);

    const oldTime = new Date("2020-01-01T00:00:00.000Z");
    const lockFiles = [
      path.join(commonDir, "index.lock"),
      path.join(commonDir, "config.lock"),
      path.join(commonDir, "HEAD.lock"),
      path.join(commonDir, "shallow.lock"),
      path.join(commonDir, "packed-refs.lock"),
      path.join(linkedGitDir, "index.lock"),
      path.join(linkedGitDir, "HEAD.lock"),
    ];
    for (const lockPath of lockFiles) {
      fs.writeFileSync(lockPath, "lock\n", "utf8");
      fs.utimesSync(lockPath, oldTime, oldTime);
    }

    const nowMs = Date.now();
    const staleMain = detectGitLockFiles(main, { _isGitProcessRunning: () => false, _nowMs: nowMs });
    assert.equal(staleMain.ok, true);
    assert.equal(staleMain.locks.length, lockFiles.length);
    assert.equal(staleMain.staleLocks.length, lockFiles.length);
    assert.equal(staleMain.activeLocks.length, 0);
    assert.equal(staleMain.hasStaleLocks, true);
    assert.equal(staleMain.hasLocks, true);
    for (const entry of staleMain.locks) {
      assert.equal(entry.stale, true);
      assert.equal(entry.active, false);
      assert.equal(entry.classification, "stale");
      assert.equal(entry.liveGitProcess, false);
      assert.ok(entry.ageMs >= DEFAULT_STALE_LOCK_AGE_MS);
    }
    const kinds = new Set(staleMain.locks.filter((entry) => entry.scope === "common").map((entry) => entry.kind));
    for (const kind of ["index.lock", "config.lock", "HEAD.lock", "shallow.lock", "packed-refs.lock"]) {
      assert.equal(kinds.has(kind), true, `missing common lock kind ${kind}`);
    }
    const worktreeLocks = staleMain.locks.filter((entry) => entry.scope === "worktree");
    assert.equal(worktreeLocks.length, 2);
    assert.equal(worktreeLocks.every((entry) => entry.worktree === worktreeEntries[0].name), true);
    assert.equal(worktreeLocks.some((entry) => entry.relativePath.endsWith("/index.lock")), true);
    assert.equal(worktreeLocks.some((entry) => entry.relativePath.endsWith("/HEAD.lock")), true);

    const linkedReport = detectGitLockFiles(linked, { _isGitProcessRunning: () => false, _nowMs: nowMs });
    assert.equal(linkedReport.ok, true);
    assert.equal(normalizedPath(linkedReport.commonDir), normalizedPath(commonDir));
    assert.equal(normalizedPath(linkedReport.gitDir), normalizedPath(linkedGitDir));
    assert.equal(linkedReport.locks.length, lockFiles.length, "linked worktree report must deduplicate shared and worktree locks");

    const liveReport = detectGitLockFiles(main, { _isGitProcessRunning: () => true, _nowMs: nowMs });
    assert.equal(liveReport.gitProcessRunning, true);
    assert.equal(liveReport.activeLocks.length, lockFiles.length);
    assert.equal(liveReport.staleLocks.length, 0);
    assert.equal(liveReport.locks.every((entry) => entry.active === true && entry.liveGitProcess === true), true);

    fs.utimesSync(path.join(commonDir, "index.lock"), new Date(), new Date());
    const freshReport = detectGitLockFiles(main, { _isGitProcessRunning: () => false, _nowMs: Date.now() + 500 });
    const freshEntry = freshReport.locks.find((entry) => entry.relativePath === "index.lock");
    assert.equal(freshEntry.stale, false, "fresh lock without live process is recent/active, not stale");
    assert.equal(freshEntry.reason, "recent-lock");
    const laterReport = detectGitLockFiles(main, { _isGitProcessRunning: () => false, _nowMs: Date.now() + 500 + DEFAULT_STALE_LOCK_AGE_MS });
    assert.equal(laterReport.locks.find((entry) => entry.relativePath === "index.lock").stale, true);

    const redactedMain = detectGitLockFiles(main, { _isGitProcessRunning: () => false, _nowMs: nowMs, redactPaths: true });
    const redactedLinked = detectGitLockFiles(linked, { _isGitProcessRunning: () => false, _nowMs: nowMs, redactPaths: true });
    assert.equal(redactedMain.repoRoot, "<repo>");
    assert.equal(redactedLinked.repoRoot, "<repo>");
    for (const report of [redactedMain, redactedLinked]) {
      const serialized = JSON.stringify(report);
      assert.equal(serialized.includes(path.resolve(root)), false, "redacted report must not leak absolute temp path");
      assert.equal(serialized.includes(path.resolve(main)), false, "redacted report must not leak main repo path");
      assert.equal(serialized.includes(path.resolve(linked)), false, "redacted report must not leak linked repo path");
      for (const entry of report.locks) {
        assert.equal(path.isAbsolute(entry.path), false);
        assert.match(entry.path, /^<(?:repo|git)>/);
        assert.equal(/^[A-Za-z]:/.test(entry.path), false);
      }
    }
    assert.equal(redactedMain.locks.some((entry) => entry.path === "<repo>/.git/index.lock"), true);
    assert.equal(redactedMain.locks.some((entry) => entry.path.startsWith("<repo>/.git/worktrees/")), true);

    const nonRepo = detectGitLockFiles(path.join(root, "not-a-repo"));
    assert.equal(nonRepo.ok, false);
    assert.equal(nonRepo.reason, "NOT_A_GIT_REPOSITORY");
    assert.deepEqual(nonRepo.locks, []);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("P12 Lane A empirical: dirty, untracked, and unpushed worktrees are never removable; clean merged/prunable are stale", () => {
  const dirtyCases = [
    { label: "modified tracked", wt: { dirtyTracked: 1, untracked: 0, merged: true, superseded: true, removable: true } },
    { label: "untracked", wt: { dirtyTracked: 0, untracked: 2, merged: true, superseded: true } },
    { label: "unique commits", wt: { dirtyTracked: 0, untracked: 0, uniqueCommits: 3, superseded: false } },
    { label: "ahead of upstream", wt: { dirtyTracked: 0, untracked: 0, aheadOfUpstream: 1 } },
    { label: "ahead alias", wt: { dirtyTracked: 0, untracked: 0, ahead: 2 } },
    { label: "explicit dirty flag", wt: { isDirty: true } },
  ];
  for (const { label, wt } of dirtyCases) {
    const verdict = classifyWorktreeSafety(wt);
    assert.equal(verdict.category, "dirty-worktree", `${label} must be dirty-worktree`);
    assert.equal(verdict.removable, false, `${label} must never be removable`);
    assert.equal(verdict.prunable, false, `${label} must never be prunable`);
    assert.equal(verdict.safeToRemove, false, `${label} must be unsafe to remove`);
    assert.equal(JSON.stringify(verdict).toLowerCase().includes("worktree remove"), false, `${label} must never recommend deletion`);
  }
  const cleanMerged = classifyWorktreeSafety({ dirtyTracked: 0, untracked: 0, merged: true, superseded: true });
  assert.equal(cleanMerged.category, "stale-worktree");
  assert.equal(cleanMerged.removable, true);
  assert.equal(cleanMerged.prunable, false);
  const cleanPrunable = classifyWorktreeSafety({ prunable: true, missingPath: true, dirtyTracked: 0, untracked: 0 });
  assert.equal(cleanPrunable.category, "stale-worktree");
  assert.equal(cleanPrunable.removable, true);
  assert.equal(cleanPrunable.prunable, true);
  const mainMerged = classifyWorktreeSafety({ main: true, merged: true, dirtyTracked: 0, untracked: 0 });
  assert.equal(mainMerged.removable, false, "main worktree is never removable");

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-worktree-"));
  try {
    const main = initRepo(path.join(root, "main"));
    const linked = path.join(root, "linked");
    gitRun(main, ["worktree", "add", "-b", "wt-dirty", linked]);
    fs.appendFileSync(path.join(linked, "README.md"), "\nlocal modification\n", "utf8");
    fs.writeFileSync(path.join(linked, "untracked.txt"), "untracked\n", "utf8");
    const statusLines = gitRun(linked, ["status", "--porcelain", "--untracked-files=all"]).stdout.split(/\r?\n/).filter(Boolean);
    assert.equal(statusLines.length >= 2, true);
    const dirtyVerdict = classifyWorktreeSafety({
      path: linked,
      branch: "wt-dirty",
      dirtyTracked: statusLines.filter((line) => !line.startsWith("??")).length,
      untracked: statusLines.filter((line) => line.startsWith("??")).length,
      merged: true,
      superseded: true,
    });
    assert.equal(dirtyVerdict.category, "dirty-worktree");
    assert.equal(dirtyVerdict.removable, false);

    gitRun(linked, ["add", "-A"]);
    gitRun(linked, ["commit", "-m", "feat: unpushed worktree commit"]);
    const cherry = gitRun(main, ["cherry", "main", "wt-dirty"]).stdout.split(/\r?\n/).filter((line) => line.startsWith("+"));
    assert.equal(cherry.length > 0, true, "unpushed commit must appear ahead of main");
    const aheadVerdict = classifyWorktreeSafety({
      path: linked,
      branch: "wt-dirty",
      dirtyTracked: 0,
      untracked: 0,
      uniqueCommits: cherry.length,
      superseded: cherry.length === 0,
    });
    assert.equal(aheadVerdict.category, "dirty-worktree");
    assert.equal(aheadVerdict.removable, false);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("P12 Lane A empirical: swarm-plan reports lockfile and manifest contention plus parallel hotspot warnings", () => {
  const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
  cfg.swarmEnabled = true;
  cfg.swarmConcurrencyMode = "demand";
  cfg.swarmMinConcurrentSessions = null;
  cfg.swarmMaxConcurrentSessions = null;
  const base = { cfg, tasks: 4, provider: "acme", model: "acme/rocket" };

  const noInputs = planSwarm(base);
  assert.deepEqual(noInputs.lockfileContentionWarnings, []);
  assert.deepEqual(noInputs.warnings, []);

  const contention = planSwarm({
    ...base,
    laneFiles: {
      "lane-a": ["package-lock.json", "package.json", "src/a.js"],
      "lane-b": ["package-lock.json", "package.json", "src/b.js"],
    },
  });
  assert.equal(contention.lockfileContentionWarnings.length, 2);
  const lockWarning = contention.lockfileContentionWarnings.find((warning) => warning.file === "package-lock.json");
  assert.ok(lockWarning);
  assert.equal(lockWarning.code, "LOCKFILE_CONTENTION");
  assert.equal(lockWarning.kind, "lockfile");
  assert.deepEqual(lockWarning.lanes, ["lane-a", "lane-b"]);
  assert.match(lockWarning.message, /package-lock\.json/);
  const manifestWarning = contention.lockfileContentionWarnings.find((warning) => warning.file === "package.json");
  assert.ok(manifestWarning);
  assert.equal(manifestWarning.code, "MANIFEST_CONTENTION");
  assert.equal(manifestWarning.kind, "manifest");
  assert.deepEqual(contention.warnings, [], "existing swarm warnings array must stay backward compatible");

  for (const lockName of SHARED_LOCKFILES) {
    const plan = planSwarm({
      ...base,
      laneFiles: { one: [`sub/${lockName}`], two: [`sub/${lockName}`] },
    });
    assert.equal(plan.lockfileContentionWarnings.some((warning) => warning.code === "LOCKFILE_CONTENTION" && warning.file === `sub/${lockName}`), true, `missing contention for ${lockName}`);
  }
  for (const manifestName of SHARED_MANIFESTS) {
    const plan = planSwarm({
      ...base,
      laneFiles: { one: [manifestName], two: [manifestName] },
    });
    assert.equal(plan.lockfileContentionWarnings.some((warning) => warning.code === "MANIFEST_CONTENTION" && warning.file === manifestName), true, `missing contention for ${manifestName}`);
  }

  const singleLane = planSwarm({ ...base, laneFiles: { solo: ["yarn.lock"] } });
  assert.deepEqual(singleLane.lockfileContentionWarnings, [], "a lockfile in only one lane is not cross-lane contention");

  const hotspot = planSwarm({ ...base, touchedFiles: ["package-lock.json", "src/a.js"] });
  assert.equal(hotspot.lockfileContentionWarnings.length, 1);
  assert.equal(hotspot.lockfileContentionWarnings[0].code, "LOCKFILE_HOTSPOT");
  assert.equal(hotspot.lockfileContentionWarnings[0].file, "package-lock.json");
  assert.match(hotspot.lockfileContentionWarnings[0].message, /package-lock\.json/);

  const parsed = parseSwarmArgs([
    "--tasks", "2",
    "--lane-files", "lane-a=package-lock.json",
    "--lane-files", "lane-b=package-lock.json,package.json",
    "--touched-files", "yarn.lock,go.sum",
    "--provider", "acme",
    "--model", "acme/rocket",
  ]);
  assert.deepEqual(parsed.laneFiles, ["lane-a=package-lock.json", "lane-b=package-lock.json,package.json"]);
  assert.deepEqual(parsed.touchedFiles, ["yarn.lock", "go.sum"]);
  assert.equal(parsed.tasks, 2);

  const out = [];
  const err = [];
  const code = runSwarmCli([
    "--tasks", "2",
    "--lane-files", "lane-a=package-lock.json",
    "--lane-files", "lane-b=package-lock.json,package.json",
    "--touched-files", "yarn.lock",
    "--provider", "acme",
    "--model", "acme/rocket",
    "--json",
  ], { cfg, out: (line) => out.push(line), err: (line) => err.push(line) });
  assert.equal(code, 0, err.join("\n"));
  const payload = JSON.parse(out.at(-1));
  const codes = payload.lockfileContentionWarnings.map((warning) => warning.code).sort();
  assert.deepEqual(codes, ["LOCKFILE_CONTENTION", "LOCKFILE_HOTSPOT"]);

  const invalidOut = [];
  const invalidErr = [];
  const invalidCode = runSwarmCli([
    "--tasks", "2",
    "--lane-files", "lane-a=../escape.js",
    "--provider", "acme",
    "--model", "acme/rocket",
    "--json",
  ], { cfg, out: (line) => invalidOut.push(line), err: (line) => invalidErr.push(line) });
  assert.equal(invalidCode, 1);
  assert.equal(JSON.parse(invalidErr.at(-1)).code, "SWARM_INVALID_ARGS");
});

test("P12 Lane A property: seeded path validation rejects reserved devices, NUL, ADS, trailing dots/spaces, traversal (60+ iterations)", () => {
  const rng = createRng(0x0a12f5e1);
  const reserved = [...WINDOWS_RESERVED_DEVICE_NAMES];
  const extensions = ["", ".txt", ".md", ".json", ".tar.gz"];
  for (const name of ["CON", "con", "Con.txt", "NUL.md", "nul", "PRN.log", "AUX", "COM1", "COM9.json", "com9", "LPT1", "lpt9.tar.gz", "con.txt", "nul.md", "com1.json", "lpt1"]) {
    const verdict = validateSafePathSegment(name);
    assert.equal(verdict.ok, false, `reserved device name must be rejected: ${name}`);
    assert.equal(verdict.reason, "RESERVED_DEVICE_NAME");
    assert.equal(verdict.value, null);
  }
  const fixedInvalidSegments = [
    "a\u0000b",
    "a:b",
    "stream.txt:ads",
    "trail.",
    "trail ",
    "control\u0001char",
    "line\nbreak",
    "..",
    ".",
    "a/b",
    "a\\b",
  ];
  for (const segment of fixedInvalidSegments) {
    const verdict = validateSafePathSegment(segment);
    assert.equal(verdict.ok, false, `invalid segment accepted: ${JSON.stringify(segment)}`);
    assert.equal(typeof verdict.reason, "string");
    assert.equal(verdict.value, null);
  }
  const fixedInvalidPaths = [
    "../escape.js",
    "a/../b",
    "a/..",
    "/etc/passwd",
    "//server/share/file.txt",
    `${WINDOWS_SEP}${WINDOWS_SEP}server${WINDOWS_SEP}share${WINDOWS_SEP}file.txt`,
    "C:/path/to/repo/file.txt",
    "a/b:c",
    "a/b.",
    "a/b ",
    "a//b",
    "./a",
    "CON/file.txt",
    "dir/NUL.md",
  ];
  for (const relPath of fixedInvalidPaths) {
    const verdict = validateSafeRelativePath(relPath);
    assert.equal(verdict.ok, false, `invalid relative path accepted: ${relPath}`);
    assert.equal(verdict.value, null);
  }
  const safePath = validateSafeRelativePath("docs/reference/guide.md");
  assert.deepEqual(safePath, { ok: true, reason: null, value: "docs/reference/guide.md" });
  const normalized = validateSafeRelativePath("docs\\reference\\guide.md");
  assert.deepEqual(normalized, { ok: true, reason: null, value: "docs/reference/guide.md" });

  for (let i = 0; i < 70; i++) {
    const device = rng.pick(reserved);
    const styled = rng.bool() ? device : device.toLowerCase();
    const invalidSegment = `${styled}${rng.pick(extensions)}`;
    const segVerdict = validateSafePathSegment(invalidSegment);
    assert.equal(segVerdict.ok, false, `trial ${i}: reserved device accepted: ${invalidSegment}`);
    assert.equal(segVerdict.reason, "RESERVED_DEVICE_NAME");
    assert.equal(segVerdict.value, null);

    const variantMode = rng.int(0, 5);
    let badSegment;
    if (variantMode === 0) badSegment = `${styled}${rng.pick(extensions)}`;
    else if (variantMode === 1) badSegment = `file-${rng.token(3)}\u0000tail`;
    else if (variantMode === 2) badSegment = `file-${rng.token(3)}:ads`;
    else if (variantMode === 3) badSegment = `file-${rng.token(3)}${rng.pick([".", " "])}`;
    else if (variantMode === 4) badSegment = `bad${String.fromCharCode(rng.int(1, 9))}ctl`;
    else badSegment = rng.pick(["..", ".", "a/b"]);
    const badVerdict = validateSafePathSegment(badSegment);
    assert.equal(badVerdict.ok, false, `trial ${i}: invalid segment accepted: ${JSON.stringify(badSegment)}`);
    assert.equal(badVerdict.value, null);

    const safeSegment = `file-${i}-${rng.token(5)}.txt`;
    const safeVerdict = validateSafePathSegment(safeSegment);
    assert.deepEqual(safeVerdict, { ok: true, reason: null, value: safeSegment });

    const traversalPath = rng.pick([
      `../${safeSegment}`,
      `a/../${safeSegment}`,
      `/abs/${safeSegment}`,
      `C:/path/to/repo/${safeSegment}`,
      `dir/${styled}${rng.pick(extensions)}`,
      `dir/${safeSegment}:stream`,
      `dir/${safeSegment}.`,
      `dir/${safeSegment} `,
    ]);
    const badPathVerdict = validateSafeRelativePath(traversalPath);
    assert.equal(badPathVerdict.ok, false, `trial ${i}: unsafe relative path accepted: ${traversalPath}`);
    assert.equal(badPathVerdict.value, null);

    const safeRelPath = `src/${rng.pick(["feature", "module", "worker"])}-${rng.token(4)}/${safeSegment}`;
    const safeRelVerdict = validateSafeRelativePath(safeRelPath);
    assert.deepEqual(safeRelVerdict, { ok: true, reason: null, value: safeRelPath });

    const invalidSlug = rng.pick([
      `..`,
      `a..b`,
      `.hidden-${rng.token(3)}`,
      `${styled}${rng.pick(extensions)}`,
      `slug-${rng.token(3)}:ads`,
      `slug-${rng.token(3)}.`,
      `slug-${rng.token(3)} `,
      `slug/${rng.token(3)}`,
    ]);
    assert.equal(validateSafeSlug(invalidSlug).ok, false, `trial ${i}: unsafe slug accepted: ${invalidSlug}`);
    const safeSlug = `2026-12-${String(rng.int(10, 28))}-${rng.token(4)}`;
    assert.deepEqual(validateSafeSlug(safeSlug), { ok: true, reason: null, value: safeSlug });
  }
});

test("P12 Lane A property: writeFileAtomicSync retries transient Windows rename errors and always cleans temp files (60+ iterations)", () => {
  const rng = createRng(0x0a12a70c);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-atomic-"));
  try {
    for (let i = 0; i < 60; i++) {
      const trialDir = path.join(root, `trial-${i}`);
      fs.mkdirSync(trialDir, { recursive: true });
      const target = path.join(trialDir, "state.json");
      const oldContent = `old-${i}\n`;
      fs.writeFileSync(target, oldContent, "utf8");
      const content = `new-${i}-${rng.token(8)}\n`;
      const failCount = rng.int(0, 3);
      const code = rng.pick(["EPERM", "EBUSY", "EACCES"]);
      const sleeps = [];
      let renameCalls = 0;
      let writeCalls = 0;
      let tempSeen = null;
      const result = writeFileAtomicSync(target, content, {
        _platform: "win32",
        baseDelayMs: 10,
        _sleepSync: (ms) => sleeps.push(ms),
        _writeFileSync: (filePath, data, opts) => {
          writeCalls++;
          tempSeen = filePath;
          assert.equal(path.dirname(filePath), trialDir, "temp file must live in target directory");
          assert.notEqual(path.basename(filePath), path.basename(target));
          assert.match(path.basename(filePath), /\.tmp$/);
          return fs.writeFileSync(filePath, data, opts);
        },
        _renameSync: (fromPath, toPath) => {
          renameCalls++;
          assert.equal(fromPath, tempSeen);
          assert.equal(toPath, target);
          if (renameCalls <= failCount) {
            const err = new Error(`${code}: transient rename failure`);
            err.code = code;
            throw err;
          }
          return fs.renameSync(fromPath, toPath);
        },
      });
      assert.equal(result, target);
      assert.equal(fs.readFileSync(target, "utf8"), content);
      assert.equal(writeCalls, 1);
      assert.equal(renameCalls, failCount + 1);
      assert.equal(sleeps.length, failCount);
      assert.equal(sleeps.every((ms) => Number.isInteger(ms) && ms > 0 && ms <= 1000), true, `trial ${i}: sleeps ${JSON.stringify(sleeps)}`);
      for (let s = 1; s < sleeps.length; s++) {
        assert.ok(sleeps[s] >= sleeps[s - 1], `trial ${i}: backoff must be non-decreasing`);
      }
      assert.deepEqual(fs.readdirSync(trialDir), ["state.json"], `trial ${i}: temp file leaked after success`);

      const terminalTarget = path.join(trialDir, "terminal.json");
      fs.writeFileSync(terminalTarget, oldContent, "utf8");
      const maxAttempts = rng.int(1, 4);
      const termSleeps = [];
      let unlinkCalls = 0;
      let terminalTemp = null;
      assert.throws(
        () => writeFileAtomicSync(terminalTarget, content, {
          _platform: "win32",
          retries: maxAttempts,
          baseDelayMs: 10,
          _sleepSync: (ms) => termSleeps.push(ms),
          _writeFileSync: (filePath, data, opts) => {
            terminalTemp = filePath;
            return fs.writeFileSync(filePath, data, opts);
          },
          _renameSync: () => {
            const err = new Error(`${code}: persistent rename failure`);
            err.code = code;
            throw err;
          },
          _unlinkSync: (filePath) => {
            unlinkCalls++;
            assert.equal(filePath, terminalTemp);
            try {
              fs.unlinkSync(filePath);
            } catch (err) {
              if (!err || err.code !== "ENOENT") throw err;
            }
          },
        }),
        (err) => err && err.code === code,
      );
      assert.equal(fs.readFileSync(terminalTarget, "utf8"), oldContent, `trial ${i}: failed atomic write must preserve old target`);
      assert.equal(termSleeps.length, maxAttempts - 1);
      assert.equal(unlinkCalls >= 1, true, `trial ${i}: temp cleanup must run on terminal failure`);
      assert.deepEqual(fs.readdirSync(trialDir).sort(), ["state.json", "terminal.json"], `trial ${i}: temp file leaked after failure`);
    }

    const nonTransientDir = path.join(root, "non-transient");
    fs.mkdirSync(nonTransientDir, { recursive: true });
    const nonTransientTarget = path.join(nonTransientDir, "x.txt");
    let nonTransientSleeps = 0;
    const missingCode = rng.pick(["ENOENT", "EXDEV"]);
    assert.throws(
      () => writeFileAtomicSync(nonTransientTarget, "data", {
        _platform: "win32",
        _sleepSync: () => { nonTransientSleeps++; },
        _renameSync: () => {
          const err = new Error("non-transient");
          err.code = missingCode;
          throw err;
        },
      }),
      (err) => err && err.code === missingCode,
    );
    assert.equal(nonTransientSleeps, 0, "non-transient errors must not be retried");
    assert.deepEqual(fs.readdirSync(nonTransientDir), [], "failed write must clean temp file even when target never existed");

    const encodingTarget = path.join(root, "encoding.bin");
    const bytes = Buffer.from("atomic-bytes", "utf8");
    writeFileAtomicSync(encodingTarget, bytes.toString("base64"), { encoding: "base64" });
    assert.deepEqual(fs.readFileSync(encodingTarget), bytes);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("P12 Lane A property: runGitSync retries transient locks and ENOBUFS/EAGAIN with bounded backoff (60+ iterations)", () => {
  const rng = createRng(0x0a12c17e);
  const transientFailure = (kind) => {
    if (kind === "index-lock") {
      return {
        status: 128,
        signal: null,
        stdout: "",
        stderr: "fatal: Unable to create '.git/index.lock': File exists.\n\nAnother git process seems to be running in this repository.",
      };
    }
    if (kind === "config-lock") {
      return {
        status: 128,
        signal: null,
        stdout: "",
        stderr: "error: could not lock config file .git/config.lock: File exists",
      };
    }
    if (kind === "create-lock") {
      return {
        status: 128,
        signal: null,
        stdout: "",
        stderr: "fatal: Unable to create '/repo/.git/HEAD.lock': File exists.",
      };
    }
    const error = new Error(`spawnSync git ${kind}`);
    error.code = kind;
    return { status: null, signal: null, stdout: "", stderr: "", error };
  };
  assert.equal(isTransientGitError(transientFailure("index-lock")), true);
  assert.equal(isTransientGitError(transientFailure("config-lock")), true);
  assert.equal(isTransientGitError(transientFailure("create-lock")), true);
  assert.equal(isTransientGitError(transientFailure("ENOBUFS")), true);
  assert.equal(isTransientGitError(transientFailure("EAGAIN")), true);
  assert.equal(isTransientGitError({ status: 128, stderr: "fatal: not a git repository" }), false);
  assert.equal(isTransientGitError(null), false);

  for (let i = 0; i < 60; i++) {
    const kind = rng.pick(["index-lock", "config-lock", "create-lock", "ENOBUFS", "EAGAIN"]);
    const failCount = rng.int(0, DEFAULT_GIT_LOCK_RETRIES);
    const sleeps = [];
    const calls = [];
    const result = runGitSync(["-C", "repo", "status"], {
      _spawnSync: (command, args, options) => {
        calls.push({ command, args, options });
        if (calls.length <= failCount) return transientFailure(kind);
        return { status: 0, signal: null, stdout: "ok\n", stderr: "" };
      },
      _sleepSync: (ms) => sleeps.push(ms),
      _random: () => rng.next(),
      baseDelayMs: 10,
      env: { GIT_DIR: path.join(rootPlaceholder(), "poison.git"), GIT_WORK_TREE: rootPlaceholder(), CUSTOM_FLAG: "kept" },
    });
    assert.equal(result.status, 0, `trial ${i}: expected eventual success`);
    assert.equal(result.stdout, "ok\n");
    assert.equal(calls.length, failCount + 1);
    assert.equal(sleeps.length, failCount);
    for (const call of calls) {
      assert.equal(call.command, "git");
      assert.equal(call.args[0], "-c");
      assert.equal(call.args[1], "core.quotepath=false");
      assert.equal(call.args.filter((arg) => /^core\.quotepath=/.test(arg)).length, 1, "quotepath flag must not be duplicated");
      assert.equal(call.options.windowsHide, true);
      assert.equal(call.options.shell, false);
      assert.equal(call.options.maxBuffer, DEFAULT_GIT_MAX_BUFFER);
      assert.equal(call.options.env.GIT_OPTIONAL_LOCKS, "0");
      assert.equal(call.options.env.CUSTOM_FLAG, "kept");
      assert.equal(Object.keys(call.options.env).some((key) => GIT_INHERITED_ENV_KEYS.has(key.toUpperCase())), false);
    }
    assert.equal(sleeps.every((ms) => Number.isInteger(ms) && ms >= 0 && ms <= 80), true, `trial ${i}: sleeps ${JSON.stringify(sleeps)}`);

    const retries = rng.int(0, 3);
    const exhaustedSleeps = [];
    let exhaustedCalls = 0;
    const exhausted = runGitSync(["status"], {
      maxRetries: retries,
      baseDelayMs: 10,
      _sleepSync: (ms) => exhaustedSleeps.push(ms),
      _random: () => 0.5,
      _spawnSync: () => {
        exhaustedCalls++;
        return transientFailure(rng.pick(["index-lock", "ENOBUFS"]));
      },
    });
    assert.equal(exhausted.status === 0, false);
    assert.equal(exhaustedCalls, retries + 1);
    assert.equal(exhaustedSleeps.length, retries);

    let nonTransientCalls = 0;
    const nonTransient = runGitSync(["status"], {
      _spawnSync: () => {
        nonTransientCalls++;
        return { status: 128, signal: null, stdout: "", stderr: "fatal: not a git repository" };
      },
      _sleepSync: () => assert.fail("non-transient failure must not sleep"),
    });
    assert.equal(nonTransient.status, 128);
    assert.equal(nonTransientCalls, 1);
  }

  const argsSeen = [];
  const hook = (command, args) => {
    argsSeen.push(args);
    return { status: 0, stdout: "ok\n", stderr: "" };
  };
  runGitSync(["status"], { _spawnSync: hook, quotePath: true });
  runGitSync(["-c", "core.quotepath=false", "status"], { _spawnSync: hook });
  runGitSync(["-c", "core.quotepath=true", "status"], { _spawnSync: hook });
  assert.deepEqual(argsSeen[0], ["status"], "quotePath:true must omit injected quotepath");
  assert.deepEqual(argsSeen[1], ["-c", "core.quotepath=false", "status"]);
  assert.deepEqual(argsSeen[2], ["-c", "core.quotepath=true", "status"]);
});

function rootPlaceholder() {
  return path.join(os.tmpdir(), "synthetic-git-env");
}

test("P12 Lane A property: killProcessTree rejects invalid PIDs and dispatches platform-safe kill commands (60+ iterations)", () => {
  const rng = createRng(0x0a12b111);
  for (let i = 0; i < 60; i++) {
    const invalid = rng.pick([
      0,
      -0,
      -1,
      -rng.int(1, 9999),
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      rng.next() + 0.5,
      "123",
      "-5",
      null,
      undefined,
      true,
      false,
      {},
      [],
    ]);
    let spawnCalls = 0;
    let killCalls = 0;
    const result = killProcessTree(invalid, {
      _platform: rng.pick(["win32", "linux"]),
      _spawnSync: () => { spawnCalls++; return { status: 0 }; },
      _kill: () => { killCalls++; },
    });
    assert.deepEqual(result, { ok: false, reason: "INVALID_PID" }, `trial ${i}: invalid pid accepted: ${String(invalid)}`);
    assert.equal(spawnCalls, 0);
    assert.equal(killCalls, 0);

    const pid = rng.int(1, 99999);
    const platform = rng.pick(["win32", "linux", "darwin"]);
    const spawnCallsWin = [];
    const killCallsPosix = [];
    if (platform === "win32") {
      const winResult = killProcessTree(pid, {
        _platform: "win32",
        _spawnSync: (command, args, options) => {
          spawnCallsWin.push({ command, args, options });
          return { status: 0 };
        },
        _kill: () => assert.fail("successful taskkill must not fall back"),
      });
      assert.deepEqual(winResult, { ok: true, pid, method: "taskkill" });
      assert.equal(spawnCallsWin.length, 1);
      assert.equal(spawnCallsWin[0].command, "taskkill");
      assert.deepEqual(spawnCallsWin[0].args, ["/T", "/F", "/PID", String(pid)]);
      assert.equal(spawnCallsWin[0].options.shell, false);
      assert.equal(spawnCallsWin[0].options.windowsHide, true);

      const fallbackKill = [];
      const fallbackResult = killProcessTree(pid, {
        _platform: "win32",
        signal: "SIGKILL",
        _spawnSync: () => ({ status: 128, error: null }),
        _kill: (target, signal) => {
          fallbackKill.push([target, signal]);
          return true;
        },
      });
      assert.equal(fallbackResult.ok, true);
      assert.equal(fallbackResult.method, "kill");
      assert.deepEqual(fallbackKill, [[pid, "SIGKILL"]]);
    } else {
      const groupResult = killProcessTree(pid, {
        _platform: platform,
        signal: "SIGTERM",
        _kill: (target, signal) => {
          killCallsPosix.push([target, signal]);
          return true;
        },
      });
      assert.equal(groupResult.ok, true);
      assert.equal(groupResult.method, "process-group");
      assert.deepEqual(killCallsPosix, [[-pid, "SIGTERM"]]);
      assert.notEqual(killCallsPosix[0][0], 0);

      const esrchCalls = [];
      const fallbackPid = killProcessTree(pid, {
        _platform: platform,
        _kill: (target, signal) => {
          esrchCalls.push([target, signal]);
          if (target < 0) {
            const err = new Error("no such process group");
            err.code = "ESRCH";
            throw err;
          }
          return true;
        },
      });
      assert.equal(fallbackPid.ok, true);
      assert.equal(fallbackPid.method, "pid");
      assert.deepEqual(esrchCalls, [[-pid, "SIGTERM"], [pid, "SIGTERM"]]);

      const failed = killProcessTree(pid, {
        _platform: platform,
        _kill: (target) => {
          const err = new Error("no such process");
          err.code = "ESRCH";
          if (target < 0) throw err;
          throw err;
        },
      });
      assert.equal(failed.ok, false);
      assert.equal(failed.reason, "ESRCH");
    }
  }
});

test("P12 Lane A tool integration: repository tools load shared safety helpers and keep existing CLI compatibility", () => {
  assert.ok(fs.existsSync(path.join(REPO_ROOT, "harness", "tools", "fs-git-safety.mjs")));
  const help = spawnSync(process.execPath, [path.join(REPO_ROOT, "harness", "tools", "swarm-plan.mjs"), "--help"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
  });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--lane-files/);
  assert.match(help.stdout, /--touched-files/);
});

test("P12 Lane A adversarial audit regressions (Findings 1-8)", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-lane-a-reg-"));
  try {
    // Finding 1 & 8: null opts handling, retries=0 single attempt, and no redundant unlink after rename
    const atomicTarget = path.join(root, "null-opts.txt");
    assert.equal(writeFileAtomicSync(atomicTarget, "ok", null), atomicTarget);
    assert.equal(fs.readFileSync(atomicTarget, "utf8"), "ok");
    let unlinkAfterSuccess = 0;
    writeFileAtomicSync(atomicTarget, "ok2", {
      _unlinkSync: () => { unlinkAfterSuccess++; },
    });
    assert.equal(unlinkAfterSuccess, 0, "successful atomic rename must not invoke redundant unlink");
    let zeroRetryAttempts = 0;
    assert.throws(
      () => writeFileAtomicSync(path.join(root, "zero-retry.txt"), "fail", {
        _platform: "win32",
        retries: 0,
        _sleepSync: () => { throw new Error("must not sleep when retries=0"); },
        _renameSync: () => {
          zeroRetryAttempts++;
          const err = new Error("EBUSY");
          err.code = "EBUSY";
          throw err;
        },
      }),
      (err) => err && err.code === "EBUSY",
    );
    assert.equal(zeroRetryAttempts, 1, "retries=0 must perform exactly 1 attempt");
    assert.doesNotThrow(() => runGitSync(["--version"], null));
    assert.equal(killProcessTree(0, null).ok, false);
    assert.equal(detectGitLockFiles(root, null).ok, false);

    // Finding 2 & 8: external gitDir relativePath redaction and no process probe on non-git dir
    let probedNonGit = false;
    const nonGitLocks = detectGitLockFiles(root, {
      redactPaths: true,
      _isGitProcessRunning: () => {
        probedNonGit = true;
        return true;
      },
    });
    assert.equal(nonGitLocks.ok, false);
    assert.equal(probedNonGit, false, "non-git dir must not spawn git process probe");
    assert.equal(nonGitLocks.gitProcessRunning, false);

    const extRepo = path.join(root, "ext-repo");
    const secretGitDir = path.join(root, "secret-user-dir", "real-git-dir");
    const commonDir = path.join(root, "common-git-dir");
    fs.mkdirSync(extRepo, { recursive: true });
    fs.mkdirSync(secretGitDir, { recursive: true });
    fs.mkdirSync(commonDir, { recursive: true });
    fs.writeFileSync(path.join(extRepo, ".git"), `gitdir: ${secretGitDir}\n`, "utf8");
    fs.writeFileSync(path.join(secretGitDir, "commondir"), `${commonDir}\n`, "utf8");
    fs.writeFileSync(path.join(secretGitDir, "index.lock"), "lock\n", "utf8");
    const redactedExt = detectGitLockFiles(extRepo, { redactPaths: true, _isGitProcessRunning: () => false });
    assert.equal(redactedExt.ok, true);
    assert.equal(redactedExt.locks.length, 1);
    assert.equal(JSON.stringify(redactedExt).includes("secret-user-dir"), false);
    assert.equal(JSON.stringify(redactedExt).includes("real-git-dir"), false);
    assert.equal(redactedExt.locks[0].relativePath, "<path>/index.lock");

    // Finding 3 & 8: classifyWorktreeSafety guards string-locked, bare, array-dirty, and explicit merged=false
    for (const [label, wt] of [
      ["string-locked", { locked: "manual pin", merged: true, dirtyTracked: 0, untracked: 0 }],
      ["bare", { bare: true, merged: true, dirtyTracked: 0, untracked: 0 }],
      ["array-modified", { modified: ["a.js"], merged: true }],
      ["array-untracked", { untracked: ["x.txt"], merged: true }],
      ["explicit-unmerged", { uniqueCommits: 0, merged: false, superseded: false, dirtyTracked: 0, untracked: 0 }],
    ]) {
      const verdict = classifyWorktreeSafety(wt);
      assert.equal(verdict.removable, false, `${label} must never be removable`);
      assert.notEqual(verdict.category, "stale-worktree", `${label} must not be classified stale-worktree`);
    }
    const aheadOnly = classifyWorktreeSafety({ dirtyTracked: 0, untracked: 0, uniqueCommits: 2 });
    assert.equal(aheadOnly.category, "dirty-worktree");
    assert.equal(aheadOnly.removable, false);
    assert.equal(aheadOnly.dirty, false);
    assert.equal(aheadOnly.ahead, true);

    // Finding 5: isTransientGitError ignores stdout; hasQuotepathArg ignores positional args & detects -ccore.quotepath=...
    assert.equal(isTransientGitError({ status: 1, stdout: "ENOBUFS index.lock", stderr: "" }), false);
    assert.equal(isTransientGitError({ status: 1, stdout: "", stderr: "Unable to create '.git/index.lock': File exists." }), true);
    const seenGitArgs = [];
    runGitSync(["grep", "core.quotepath=false"], {
      _spawnSync: (_bin, argv) => {
        seenGitArgs.push(argv);
        return { status: 0, stdout: "", stderr: "", error: null };
      },
    });
    assert.deepEqual(seenGitArgs[0].slice(0, 2), ["-c", "core.quotepath=false"]);
    runGitSync(["-ccore.quotepath=true", "status"], {
      _spawnSync: (_bin, argv) => {
        seenGitArgs.push(argv);
        return { status: 0, stdout: "", stderr: "", error: null };
      },
    });
    assert.deepEqual(seenGitArgs[1], ["-ccore.quotepath=true", "status"]);

    // Finding 7: killProcessTree rejects pid > 0x7fffffff and sets taskkill timeout
    assert.deepEqual(killProcessTree(4294967296, { _platform: "linux" }), { ok: false, reason: "INVALID_PID" });
    let taskkillOpts = null;
    killProcessTree(12345, {
      _platform: "win32",
      _spawnSync: (_bin, _argv, spawnOpts) => {
        taskkillOpts = spawnOpts;
        return { status: 0, error: null };
      },
    });
    assert.ok(taskkillOpts && Number.isFinite(taskkillOpts.timeout) && taskkillOpts.timeout > 0);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});
