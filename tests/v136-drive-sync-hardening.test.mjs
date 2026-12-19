// v1.3.6 P09: 10 Drive sync hardening edge cases + overwatch receipt freshness + SCCACHE_DIR quoting.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  DRIVE_SYNC_RECEIPT_FILE,
  LOCAL_SYNC_RECEIPT_REL,
  COMPLETE_MARKER_FILE,
  inspectGitSyncState,
  evaluateGuards,
  detectCaseCollisions,
  detectCaseRenameDrift,
  detectActiveRcloneProcesses,
  classifyRcloneError,
  buildRcloneArgs,
  buildDedupeCheckArgs,
  parseDedupeOutput,
  buildSyncReceipt,
  writeLocalSyncReceipt,
  readLocalSyncReceipt,
  buildBundleCompletePayload,
  writeBundleCompleteMarker,
  collectWhitelist,
  isUnsupportedWindowsShim,
  acquireSyncLock,
  releaseSyncLock,
  inspectSyncLock,
  parseSyncArgs,
  runSync,
  resolveRcloneConfig,
} from "../harness/tools/drive-code-sync.mjs";
import { collectWakeup, formatWakeup, auditBuildCacheEnv, BUILD_CACHE_DIR_ENV_VARS } from "../harness/tools/overwatch.mjs";
import { cleanGitEnv } from "../harness/tools/harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };
const REMOTE = "remote:Projects/App/code";

function runGit(cwd, args) {
  const res = execFileSync("git", args, { cwd, encoding: "utf8", env: cleanGitEnv(), windowsHide: true });
  return res.trim();
}

function tempGitRepo(prefix, { files = 12, dirty = false } = {}) {
  const parent = prefix && fs.existsSync(prefix) && fs.statSync(prefix).isDirectory() ? prefix : os.tmpdir();
  const template = parent === os.tmpdir() ? prefix : "repo-";
  const dir = fs.mkdtempSync(path.join(parent, template));
  runGit(dir, ["init", "-q"]);
  runGit(dir, ["config", "core.autocrlf", "false"]);
  runGit(dir, ["config", "user.email", "tests@example.com"]);
  runGit(dir, ["config", "user.name", "Drive Sync Test"]);
  for (let i = 0; i < files; i++) {
    fs.writeFileSync(path.join(dir, `file-${String(i).padStart(2, "0")}.txt`), `content ${i}\n`, "utf8");
  }
  fs.writeFileSync(path.join(dir, "README.md"), "# temp repo\n", "utf8");
  runGit(dir, ["add", "-A"]);
  runGit(dir, ["commit", "-q", "-m", "chore: fixture"]);
  if (dirty) fs.writeFileSync(path.join(dir, "README.md"), "# temp repo dirty\n", "utf8");
  return dir;
}

function tempConfig(dir) {
  const configPath = path.join(dir, "rclone.conf");
  fs.writeFileSync(configPath, "# synthetic test config\n[remote]\ntype = drive\n", "utf8");
  return configPath;
}

const MOCK_RCLONE_SCRIPT = `import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.join(here, "mock-rclone-calls.json");
const statePath = path.join(here, "mock-rclone-state.json");
const args = process.argv.slice(2);
let log = [];
try { log = JSON.parse(fs.readFileSync(logPath, "utf8")); } catch {}
log.push(args);
fs.writeFileSync(logPath, JSON.stringify(log, null, 2), "utf8");
let state = {};
try { state = JSON.parse(fs.readFileSync(statePath, "utf8")); } catch {}
let handler = { exit: 0, stdout: "", stderr: "", sleepMs: 0 };
if (args[0] === "version") {
  if (state.versionFail) handler = { exit: 1, stderr: "mock rclone unavailable\\n" };
  else handler = { exit: 0, stdout: "rclone v1.99.0-mock\\n" };
} else if (Array.isArray(state.handlers)) {
  const joined = args.join(" ");
  for (const rule of state.handlers) {
    if (Array.isArray(rule.contains) && rule.contains.every((token) => joined.includes(token))) {
      handler = { ...handler, ...rule };
      break;
    }
  }
}
if (Number(handler.sleepMs) > 0) {
  const end = Date.now() + Number(handler.sleepMs);
  while (Date.now() < end) {
    try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); } catch { break; }
  }
}
if (handler.stdout) process.stdout.write(String(handler.stdout));
if (handler.stderr) process.stderr.write(String(handler.stderr));
process.exit(Number.isInteger(handler.exit) ? handler.exit : 0);
`;

function createMockRclone(dir) {
  const script = path.join(dir, "mock-rclone.mjs");
  fs.writeFileSync(script, MOCK_RCLONE_SCRIPT, "utf8");
  const bin = [process.execPath, script];
  const statePath = path.join(dir, "mock-rclone-state.json");
  const logPath = path.join(dir, "mock-rclone-calls.json");
  return {
    bin,
    setState(state) {
      fs.writeFileSync(statePath, JSON.stringify(state), "utf8");
    },
    calls() {
      try {
        return JSON.parse(fs.readFileSync(logPath, "utf8"));
      } catch {
        return [];
      }
    },
    clearCalls() {
      try { fs.rmSync(logPath, { force: true }); } catch {}
    },
  };
}

function testLockPath(dir) {
  return path.join(dir, "test-drive-sync.lock");
}

function runSyncCaptured(argvOrOpts) {
  const opts = Array.isArray(argvOrOpts) ? parseSyncArgs(argvOrOpts) : argvOrOpts;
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
    const code = runSync(opts);
    let json = null;
    if (out.length > 0) {
      try { json = JSON.parse(out.join("\n")); } catch { json = null; }
    }
    return { code, out, err, json };
  } finally {
    console.log = oldLog;
    console.error = oldErr;
    process.stdout.write = oldOutWrite;
    process.stderr.write = oldErrWrite;
  }
}

function withTempDirs(prefix, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const cleanups = [];
  const cleanup = () => {
    for (const item of cleanups.reverse()) {
      try { item(); } catch {}
    }
    fs.rmSync(dir, { ...RM_OPTS, maxRetries: 5, retryDelay: 50 });
  };
  let result;
  try {
    result = fn(dir, cleanups);
  } catch (err) {
    cleanup();
    throw err;
  }
  if (result && typeof result.then === "function") {
    return result.finally(cleanup);
  }
  cleanup();
  return result;
}

test("v1.3.6 edge 1: dirty-tree guard aborts apply even with --force, allows explicit --allow-dirty, and surfaces plan git metadata + dirtyWarning", () => {
  withTempDirs("overwatch-v136-dirty-", (dir) => {
    const repo = tempGitRepo(dir, { dirty: true });
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const state = inspectGitSyncState(repo);
    assert.equal(state.isDirty, true);
    assert.equal(state.dirtyTrackedCount, 1);
    assert.deepEqual(state.dirtyFiles, ["README.md"]);
    assert.match(state.head, /^[0-9a-f]{7,}$/);
    assert.equal(typeof state.branch, "string");
    assert.equal(inspectGitSyncState(repo, { gitRunner: () => "" }).dirtyTrackedCount, 0, "custom gitRunner must be honored");

    const dirtyGuard = evaluateGuards({ fileCount: 20, totalBytes: 100, maxMiB: 250, dirtyTrackedCount: 2 });
    assert.equal(dirtyGuard.ok, false);
    assert.equal(dirtyGuard.code, "DIRTY_TREE_ABORT");
    assert.equal(evaluateGuards({ fileCount: 20, totalBytes: 100, maxMiB: 250, dirtyTrackedCount: 2, force: true }).code, "DIRTY_TREE_ABORT");
    assert.equal(evaluateGuards({ fileCount: 20, totalBytes: 100, maxMiB: 250, dirtyTrackedCount: 2, allowDirty: true }).ok, true);
    assert.equal(evaluateGuards({ fileCount: 20, totalBytes: 100, maxMiB: 250, dirtyTrackedCount: 2, allowDirty: true, force: true }).ok, true);

    const plan = runSyncCaptured({ ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--json"]), lockPath });
    assert.equal(plan.code, 0);
    assert.equal(plan.json.status, "plan");
    assert.equal(plan.json.git.isDirty, true);
    assert.equal(plan.json.git.head, state.head);
    assert.match(plan.json.dirtyWarning, /dirty tracked/i);
    assert.equal(Array.isArray(plan.json.submodules), true);
    assert.equal(typeof plan.json.skippedByReason, "object");

    const apply = runSyncCaptured({ ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--force", "--json"]), lockPath });
    assert.equal(apply.code, 2);
    assert.equal(apply.json.code, "DIRTY_TREE_ABORT");

    const mock = createMockRclone(dir);
    const allowed = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--allow-dirty", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(allowed.code, 0);
    assert.equal(allowed.json.status, "synced");
    assert.equal(allowed.json.git.isDirty, true);
  });
});

test("v1.3.6 edge 2: successful apply writes local + remote _DRIVE_SYNC_RECEIPT.json atomically and unlinks the temp upload file; --no-receipt opts out", () => {
  withTempDirs("overwatch-v136-receipt-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const mock = createMockRclone(dir);
    const lockPath = testLockPath(dir);
    mock.setState({ handlers: [] });
    const res = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(res.code, 0);
    assert.equal(res.json.status, "synced");
    const receipt = readLocalSyncReceipt(repo);
    assert.ok(receipt);
    assert.equal(receipt.schemaVersion, 1);
    assert.equal(receipt.head, inspectGitSyncState(repo).head);
    assert.equal(receipt.branch, inspectGitSyncState(repo).branch);
    assert.equal(receipt.dirty, false);
    assert.equal(receipt.mode, "copy");
    assert.equal(receipt.remote, REMOTE);
    assert.equal(receipt.files, res.json.files);
    assert.equal(receipt.bytes, res.json.bytes);
    assert.equal(receipt.skipped, res.json.skipped);
    assert.equal(typeof receipt.manifestSha256, "string");
    assert.equal(/^[0-9a-f]{64}$/.test(receipt.manifestSha256), true);
    const receiptPath = path.join(repo, LOCAL_SYNC_RECEIPT_REL);
    const raw = fs.readFileSync(receiptPath, "utf8");
    assert.equal(/[^\x00-\x7F]/.test(raw), false, "local receipt JSON must be pure ASCII");
    assert.equal(raw.includes(repo), false, "receipt must not leak local repo paths");
    const calls = mock.calls();
    const copyto = calls.find((args) => args[0] === "copyto" && args[2] === `${REMOTE}/${DRIVE_SYNC_RECEIPT_FILE}`);
    assert.ok(copyto, "receipt must be uploaded with rclone copyto");
    assert.equal(copyto[3], "--config");
    assert.equal(copyto[4], configPath);
    assert.equal(fs.existsSync(copyto[1]), false, "temporary receipt file must be unlinked in finally");
    const syncCall = calls.find((args) => args[0] === "copy");
    assert.ok(syncCall.includes("--drive-stop-on-upload-limit"), "stop-on-upload-limit flag is on by default");

    const built = buildSyncReceipt({
      head: "abc1234",
      branch: "main",
      dirty: true,
      mode: "copy",
      remote: REMOTE,
      files: ["z.js", "a.js"],
      bytes: 12,
      skipped: 3,
      skippedByReason: { binary: 2, submodule: 1 },
      syncedAt: "2026-12-14T00:00:00.000Z",
    });
    assert.equal(built.files, 2);
    assert.equal(built.manifestSha256, createHash("sha256").update("a.js\nz.js").digest("hex"));
    assert.equal(JSON.stringify(built).includes(repo), false);

    fs.rmSync(receiptPath, { force: true });
    mock.clearCalls();
    const noReceipt = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--no-receipt", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(noReceipt.code, 0);
    assert.equal(readLocalSyncReceipt(repo), null);
    assert.equal(mock.calls().some((args) => args[0] === "copyto" && args[2].endsWith(DRIVE_SYNC_RECEIPT_FILE)), false);
  });
});

test("v1.3.6 edge 2b: overwatch wakeup exposes drive.receipt and emits stale-head, stale-age, and dirty warnings only when present", async () => {
  return withTempDirs("overwatch-v136-wakeup-", async (dir) => {
    const repo = tempGitRepo(dir);
    const git = inspectGitSyncState(repo);
    const missing = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(missing.drive.receipt.present, false);
    assert.equal(missing.warnings.some((w) => w.startsWith("DRIVE_CODE_")), false);
    assert.equal(formatWakeup(missing).includes("Drive Receipt:"), false);

    const now = new Date("2026-12-14T12:00:00.000Z").getTime();
    writeLocalSyncReceipt(repo, buildSyncReceipt({
      head: git.head,
      branch: git.branch,
      dirty: false,
      mode: "copy",
      remote: REMOTE,
      files: ["file-00.txt"],
      bytes: 10,
      skipped: 0,
      skippedByReason: {},
      syncedAt: "2026-12-14T11:00:00.000Z",
    }));
    const fresh = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
    assert.equal(fresh.drive.receipt.present, true);
    assert.equal(fresh.drive.receipt.stale, false);
    assert.equal(fresh.drive.receipt.dirty, false);
    assert.equal(fresh.drive.receipt.head, git.head);
    assert.equal(fresh.drive.receipt.files, 1);
    assert.equal(typeof fresh.drive.receipt.manifestSha256, "string");
    assert.equal(fresh.warnings.some((w) => w.startsWith("DRIVE_CODE_")), false);
    assert.match(formatWakeup(fresh), /Drive Receipt: head=/);
    assert.equal(formatWakeup(fresh).includes("INDEX not found"), false, "fresh receipt must suppress INDEX not found");

    writeLocalSyncReceipt(repo, buildSyncReceipt({
      head: "0000000",
      branch: git.branch,
      dirty: true,
      mode: "copy",
      remote: REMOTE,
      files: ["file-00.txt"],
      bytes: 10,
      skipped: 0,
      skippedByReason: {},
      syncedAt: "2026-12-10T00:00:00.000Z",
    }));
    const stale = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
    assert.equal(stale.drive.receipt.present, true);
    assert.equal(stale.drive.receipt.stale, true);
    assert.equal(stale.drive.receipt.dirty, true);
    assert.match(stale.drive.receipt.reason, /head-mismatch/);
    assert.match(stale.drive.receipt.reason, /receipt-age/);
    for (const code of ["DRIVE_CODE_STALE_HEAD", "DRIVE_CODE_RECEIPT_STALE", "DRIVE_CODE_DIRTY_SYNC"]) {
      assert.equal(stale.warnings.includes(code), true, `${code} must be reported`);
    }
    const formattedStale = formatWakeup(stale);
    assert.match(formattedStale, /Drive Receipt:/);
    assert.match(formattedStale, /STALE/);
    assert.match(formattedStale, /DIRTY/);
    for (const badFiles of [null, ""]) {
      fs.writeFileSync(path.join(repo, LOCAL_SYNC_RECEIPT_REL), JSON.stringify({
        schemaVersion: 1,
        syncedAt: "2026-12-14T11:00:00.000Z",
        head: git.head,
        branch: git.branch,
        dirty: false,
        mode: "copy",
        remote: REMOTE,
        files: badFiles,
        bytes: 10,
        skipped: 0,
        skippedByReason: {},
        manifestSha256: "0".repeat(64),
      }), "utf8");
      const guarded = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
      assert.equal(guarded.drive.receipt.present, true);
      assert.equal(guarded.drive.receipt.files, null, `files=${JSON.stringify(badFiles)} must remain null instead of coercing to 0`);
    }
    fs.writeFileSync(path.join(repo, LOCAL_SYNC_RECEIPT_REL), "{broken", "utf8");
    const broken = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
    assert.equal(broken.drive.receipt.present, false);
    assert.equal(broken.drive.receipt.reason, "unreadable");
    assert.equal(broken.warnings.some((w) => w.startsWith("DRIVE_CODE_")), false);
  });
});

test("v1.3.6 edge 3: case-collision and case-rename drift helpers + guards and sync warnings", () => {
  const collisions = detectCaseCollisions(["src/File.js", "src/file.js", "README.md", "readme.md", "docs/a.md"]);
  assert.deepEqual(collisions, [
    { lower: "readme.md", paths: ["README.md", "readme.md"] },
    { lower: "src/file.js", paths: ["src/File.js", "src/file.js"] },
  ]);
  assert.deepEqual(detectCaseCollisions([{ path: "A.txt" }, { path: "a.txt" }]), [{ lower: "a.txt", paths: ["A.txt", "a.txt"] }]);
  const guard = evaluateGuards({ fileCount: 20, totalBytes: 100, maxMiB: 250, caseCollisions: collisions, force: true });
  assert.equal(guard.code, "CASE_COLLISION_ABORT");
  assert.equal(guard.ok, false);
  assert.match(guard.message, /readme\.md/i);
  assert.deepEqual(detectCaseCollisions(["a.js", "b.js"]), []);

  assert.deepEqual(detectCaseRenameDrift(["src/File.js", "same.js"], ["src/file.js", "same.js"]), [
    { current: "src/File.js", previous: "src/file.js" },
  ]);
  assert.deepEqual(detectCaseRenameDrift(["a.js"], []), []);
  assert.deepEqual(detectCaseRenameDrift(["a.js"], ["A.js"]), [{ current: "a.js", previous: "A.js" }]);

  withTempDirs("overwatch-v136-case-", (dir) => {
    const repo = fs.mkdtempSync(path.join(dir, "repo-"));
    runGit(repo, ["init", "-q"]);
    runGit(repo, ["config", "user.email", "tests@example.com"]);
    runGit(repo, ["config", "user.name", "Drive Sync Test"]);
    fs.writeFileSync(path.join(repo, "CaseFile.js"), "export const value = 1;\n", "utf8");
    runGit(repo, ["add", "-A"]);
    runGit(repo, ["commit", "-q", "-m", "chore: fixture"]);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    const first = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(first.code, 0);
    runGit(repo, ["mv", "CaseFile.js", "CaseFile.tmp.js"]);
    runGit(repo, ["mv", "CaseFile.tmp.js", "casefile.js"]);
    assert.equal(fs.readFileSync(path.join(repo, "casefile.js"), "utf8"), "export const value = 1;\n");
    const tracked = runGit(repo, ["ls-files"]).split(/\r?\n/).filter(Boolean);
    assert.equal(tracked.includes("casefile.js"), true);
    assert.equal(tracked.includes("CaseFile.js"), false);
    const staged = runGit(repo, ["diff", "--cached", "--name-only"]).split(/\r?\n/).filter(Boolean);
    assert.equal(staged.includes(".cache/drive-sync-receipt.json"), false, "receipt must never be staged by edge 3 rename");
    const plan = runSyncCaptured({ ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--json"]), lockPath });
    assert.equal(plan.code, 0);
    assert.equal(plan.json.caseRenameDrift.length, 1);
    assert.equal(plan.json.caseRenameDrift[0].current, "casefile.js");
    assert.equal(plan.json.caseRenameDrift[0].previous, "CaseFile.js");
    assert.deepEqual(plan.json.warnings, ["CASE_RENAME_DRIFT"]);
    const apply = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--allow-dirty", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(apply.code, 0);
    assert.equal(apply.json.caseRenameDrift.length, 1);
    assert.deepEqual(apply.json.warnings, ["CASE_RENAME_DRIFT"]);
    const prunePlan = runSyncCaptured({ ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--prune-remote", "--json"]), lockPath });
    assert.equal(prunePlan.code, 0);
    assert.equal(prunePlan.json.mode, "sync");
    assert.deepEqual(prunePlan.json.warnings, []);
  });
});

test("v1.3.6 edge 4: _COMPLETE.json bundle marker is atomic, relative-only, excludes dot/temp files, and uploads last", () => {
  withTempDirs("overwatch-v136-complete-", (dir) => {
    const bundle = path.join(dir, "bundle");
    fs.mkdirSync(path.join(bundle, "nested"), { recursive: true });
    fs.writeFileSync(path.join(bundle, "summary.md"), "# Summary\n", "utf8");
    fs.writeFileSync(path.join(bundle, "nested", "metrics.json"), "{\"ok\":true}\n", "utf8");
    fs.writeFileSync(path.join(bundle, ".hidden"), "skip", "utf8");
    fs.writeFileSync(path.join(bundle, "scratch.tmp"), "skip", "utf8");
    fs.writeFileSync(path.join(bundle, ".nested.swp"), "skip", "utf8");
    fs.writeFileSync(path.join(bundle, COMPLETE_MARKER_FILE), "{\"old\":true}\n", "utf8");

    const payload = buildBundleCompletePayload(bundle, { head: "abc1234", createdAt: "2026-12-14T00:00:00.000Z" });
    assert.equal(payload.schemaVersion, 1);
    assert.equal(payload.head, "abc1234");
    assert.equal(payload.createdAt, "2026-12-14T00:00:00.000Z");
    assert.equal(payload.fileCount, 2);
    assert.deepEqual(payload.files.map((row) => row.path), ["nested/metrics.json", "summary.md"]);
    assert.equal(payload.files.find((row) => row.path === "summary.md").sha256, createHash("sha256").update("# Summary\n").digest("hex"));
    const serialized = JSON.stringify(payload);
    assert.equal(serialized.includes(bundle), false);
    assert.equal(serialized.includes(bundle.replace(/\\/g, "/")), false);
    assert.equal(serialized.includes("scratch.tmp"), false);
    assert.equal(serialized.includes(".hidden"), false);

    const written = writeBundleCompleteMarker(bundle, { head: "abc1234", createdAt: "2026-12-14T00:00:00.000Z" });
    assert.deepEqual(written, payload);
    const markerPath = path.join(bundle, COMPLETE_MARKER_FILE);
    const onDisk = JSON.parse(fs.readFileSync(markerPath, "utf8"));
    assert.deepEqual(onDisk, payload);
    assert.equal(fs.readdirSync(bundle).some((name) => name.includes(".tmp.")), false, "atomic temp file must be renamed/cleaned");

    // CLI-style marker-only invocation writes the marker without requiring --remote.
    fs.rmSync(markerPath, { force: true });
    const lockPath = testLockPath(dir);
    const markerOnly = runSyncCaptured({ ...parseSyncArgs(["--write-complete", bundle, "--repo", dir, "--json"]), lockPath, rcloneDetector: () => 0 });
    assert.equal(markerOnly.code, 0);
    assert.equal(markerOnly.json.status, "complete");
    assert.equal(fs.existsSync(markerPath), true);

    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const mock = createMockRclone(dir);
    const uploaded = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--write-complete", bundle, "--remote", "remote:Projects/App/results/run-1", "--apply", "--config", configPath, "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(uploaded.code, 0);
    assert.equal(uploaded.json.status, "uploaded");
    const calls = mock.calls().filter((args) => args[0] !== "version");
    assert.equal(calls.length, 2);
    assert.equal(calls[0][0], "copy");
    assert.equal(calls[0][1], bundle);
    assert.equal(calls[0][2], "remote:Projects/App/results/run-1");
    assert.equal(calls[0].includes("--exclude"), true);
    assert.equal(calls[0].includes(COMPLETE_MARKER_FILE), true);
    for (const flag of ["--transfers", "--checkers", "--drive-pacer-min-sleep", "--tpslimit=8", "--drive-stop-on-upload-limit"]) {
      assert.equal(calls[0].includes(flag), true, `bundle copy must include ${flag}`);
    }
    assert.equal(calls[0][calls[0].indexOf("--transfers") + 1], "3");
    assert.equal(calls[0][calls[0].indexOf("--checkers") + 1], "6");
    assert.equal(calls[0][calls[0].indexOf("--drive-pacer-min-sleep") + 1], "100ms");
    assert.equal(calls[1].includes("--drive-stop-on-upload-limit"), true, "marker copyto must include stop-on-upload-limit by default");
    for (const pattern of [".*", "*.tmp", "*.temp", "*.part", "*.swp", "*.swx", "*~", COMPLETE_MARKER_FILE]) {
      let found = false;
      for (let i = 0; i < calls[0].length - 1; i++) {
        if (calls[0][i] === "--exclude" && calls[0][i + 1] === pattern) found = true;
      }
      assert.equal(found, true, `bundle copy must exclude ${pattern}`);
    }
    assert.equal(calls[1][0], "copyto");
    assert.equal(calls[1][1], markerPath);
    assert.equal(calls[1][2], `remote:Projects/App/results/run-1/${COMPLETE_MARKER_FILE}`);
    assert.equal(inspectSyncLock({ lockPath }).present, false, "lock must be released after complete upload");

    mock.clearCalls();
    const noStop = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--write-complete", bundle, "--remote", "remote:Projects/App/results/run-2", "--apply", "--no-stop-on-upload-limit", "--config", configPath, "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(noStop.code, 0);
    const noStopCalls = mock.calls().filter((args) => args[0] !== "version");
    assert.equal(noStopCalls.length, 2);
    assert.equal(noStopCalls[0].includes("--drive-stop-on-upload-limit"), false, "--no-stop-on-upload-limit must omit flag from bundle copy");
    assert.equal(noStopCalls[1].includes("--drive-stop-on-upload-limit"), false, "--no-stop-on-upload-limit must omit flag from marker copyto");

    fs.writeFileSync(markerPath, "{\"old\":true}\n", "utf8");
    const dryNoApply = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--write-complete", bundle, "--dry-run", "--json"]),
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(dryNoApply.code, 0);
    assert.equal(dryNoApply.json.status, "dry-run");
    assert.equal(fs.readFileSync(markerPath, "utf8"), "{\"old\":true}\n", "dry-run must not mutate _COMPLETE.json");

    mock.clearCalls();
    const dryUpload = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--write-complete", bundle, "--remote", "remote:Projects/App/results/run-3", "--apply", "--dry-run", "--config", configPath, "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(dryUpload.code, 0);
    assert.equal(dryUpload.json.status, "dry-run");
    assert.equal(fs.readFileSync(markerPath, "utf8"), "{\"old\":true}\n", "dry-run upload must not mutate _COMPLETE.json");
    const dryCalls = mock.calls().filter((args) => args[0] !== "version");
    assert.equal(dryCalls.length, 2);
    assert.equal(dryCalls[1][0], "copyto");
    assert.notEqual(dryCalls[1][1], markerPath, "dry-run upload must stage marker payload via temp file");
    assert.equal(fs.existsSync(dryCalls[1][1]), false, "dry-run temp marker must be unlinked in finally");
    assert.equal(dryCalls[0].includes("--dry-run"), true);
    assert.equal(dryCalls[1].includes("--dry-run"), true);

    assert.throws(() => runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--write-complete", bundle, "--remote", "remote:../escape", "--apply", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    }), /\.\./);
    assert.equal(fs.readFileSync(markerPath, "utf8"), "{\"old\":true}\n", "invalid remote must not mutate _COMPLETE.json");
  });
});

test("v1.3.6 edge 5: crash-safe lock nonce/heartbeat/maxAge + active rclone detection and apply guard", () => {
  withTempDirs("overwatch-v136-lock-", (dir) => {
    const lockPath = path.join(dir, "sync.lock");
    const first = acquireSyncLock({ lockPath, waitSec: 0, repoRoot: dir });
    assert.equal(first.acquired, true);
    const payload = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    assert.equal(payload.pid, process.pid);
    assert.equal(typeof payload.nonce, "string");
    assert.ok(payload.nonce.length >= 16);
    assert.equal(payload.nonce, first.nonce);
    assert.equal(payload.heartbeatMs, 30000);
    const inspected = inspectSyncLock({ lockPath });
    assert.equal(inspected.nonce, payload.nonce);
    assert.equal(inspected.heartbeatMs, 30000);
    releaseSyncLock(lockPath, { nonce: "wrong-nonce" });
    assert.equal(fs.existsSync(lockPath), true, "wrong nonce must not release the lock");
    releaseSyncLock(lockPath, { nonce: first.nonce });
    assert.equal(fs.existsSync(lockPath), false);

    const legacy = acquireSyncLock({ lockPath, waitSec: 0, repoRoot: dir });
    assert.equal(legacy.acquired, true);
    releaseSyncLock(lockPath);
    assert.equal(fs.existsSync(lockPath), false, "release without nonce keeps backward compatibility");

    fs.writeFileSync(lockPath, JSON.stringify({
      pid: process.pid,
      host: os.hostname(),
      repo: dir,
      startedAt: "2020-01-01T00:00:00.000Z",
      tool: "drive-code-sync",
      nonce: "now-nonce",
      heartbeatMs: 30000,
    }), "utf8");
    const freshByNow = acquireSyncLock({
      lockPath,
      waitSec: 0,
      repoRoot: dir,
      nowMs: Date.parse("2020-01-01T00:00:05.000Z"),
      maxAgeMs: 60000,
    });
    assert.equal(freshByNow.acquired, false, "maxAgeMs must be evaluated against injected nowMs, not raw Date.now()");
    releaseSyncLock(lockPath, { nonce: "now-nonce" });
    assert.equal(fs.existsSync(lockPath), false);

    fs.writeFileSync(lockPath, JSON.stringify({
      pid: process.pid,
      host: os.hostname(),
      repo: dir,
      startedAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
      tool: "drive-code-sync",
      nonce: "aged-nonce",
      heartbeatMs: 30000,
    }), "utf8");
    const takeover = acquireSyncLock({ lockPath, waitSec: 0, repoRoot: dir, maxAgeMs: 1000 });
    assert.equal(takeover.acquired, true, "maxAgeMs staleness fallback must evict an aged lock even when PID is alive");
    assert.notEqual(takeover.nonce, "aged-nonce");
    releaseSyncLock(lockPath, { nonce: takeover.nonce });
    assert.equal(fs.existsSync(lockPath), false);
  });

  const calls = [];
  const winRunner = (bin, args) => {
    calls.push([bin, args]);
    const stdout = args.includes("CSV")
      ? "\"rclone.exe\",\"111\",\"Console\",\"1\",\"10,000 K\"\r\n\"rclone.exe\",\"222\",\"Console\",\"1\",\"12,000 K\"\r\n"
      : "";
    return { status: 0, stdout, stderr: "" };
  };
  assert.equal(detectActiveRcloneProcesses({ platform: "win32", runner: winRunner }), 2);
  assert.equal(calls[0][0], "tasklist");
  assert.deepEqual(calls[0][1], ["/FI", "IMAGENAME eq rclone.exe", "/FO", "CSV", "/NH"]);
  assert.equal(detectActiveRcloneProcesses({
    platform: "win32",
    runner: () => ({ status: 0, stdout: "INFO: No tasks are running which match the specified criteria.\r\n", stderr: "" }),
  }), 0);
  const posixCalls = [];
  assert.equal(detectActiveRcloneProcesses({
    platform: "linux",
    runner: (bin, args) => {
      posixCalls.push([bin, args]);
      return { status: 0, stdout: "123\n456\n", stderr: "" };
    },
  }), 2);
  assert.deepEqual(posixCalls[0], ["pgrep", ["-x", "rclone"]]);
  assert.equal(detectActiveRcloneProcesses({ platform: "linux", runner: () => ({ status: 1, stdout: "", stderr: "" }) }), 0);

  withTempDirs("overwatch-v136-active-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    const blocked = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 1,
    });
    assert.equal(blocked.code, 3);
    assert.equal(blocked.json.code, "ACTIVE_RCLONE_RUNNING");
    assert.equal(mock.calls().length, 0, "rclone must not run when another rclone process is active");
    assert.equal(inspectSyncLock({ lockPath }).present, false, "lock must be released after active-rclone abort");

    const skipped = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--skip-rclone-check", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 1,
    });
    assert.equal(skipped.code, 0);
    assert.equal(skipped.json.status, "synced");
  });
});

test("v1.3.6 edge 6: --drive-stop-on-upload-limit default/opt-out and classifyRcloneError kinds in failure payloads", () => {
  const args = buildRcloneArgs({ source: "s", remote: "r:x", listPath: "l" });
  assert.equal(args.includes("--drive-stop-on-upload-limit"), true);
  assert.equal(buildRcloneArgs({ source: "s", remote: "r:x", listPath: "l", stopOnUploadLimit: false }).includes("--drive-stop-on-upload-limit"), false);
  assert.equal(parseSyncArgs([]).stopOnUploadLimit, true);
  assert.equal(parseSyncArgs(["--no-stop-on-upload-limit"]).stopOnUploadLimit, false);
  assert.equal(parseSyncArgs(["--drive-stop-on-upload-limit"]).stopOnUploadLimit, true);

  const cases = [
    ["none", "", "", 0, false],
    ["upload-limit", "googleapi: Error 403: upload limit reached", "", 1, false],
    ["upload-limit", "", "storageQuotaExceeded", 1, false],
    ["upload-limit", "googleapi: Error 403: User rate limit exceeded, userRateLimitExceeded (750 GB/day)", "", 1, false],
    ["upload-limit", "googleapi: Error 403: User rate limit exceeded, userRateLimitExceeded\n--drive-stop-on-upload-limit: Stopping because of upload limit", "", 1, false],
    ["rate-limit", "googleapi: Error 403: User rate limit exceeded, userRateLimitExceeded", "", 1, true],
    ["rate-limit", "googleapi: Error 403: Quota exceeded for quota metric 'Queries' and limit 'Queries per minute' of service 'drive.googleapis.com', rateLimitExceeded", "", 1, true],
    ["rate-limit", "HTTP 429 Too many requests", "", 1, true],
    ["auth-expired", "oauth2: token expired", "", 1, false],
    ["auth-expired", "", "invalid_grant", 1, false],
    ["remote-not-found", "directory not found", "", 1, false],
    ["remote-not-found", "", "didn't find section in config file", 1, false],
    ["permission-denied", "googleapi: Error 403: Forbidden", "", 1, false],
    ["permission-denied", "", "permission denied", 1, false],
    ["network", "dial tcp: i/o timeout", "", 1, true],
    ["network", "", "connection refused", 1, true],
    ["unknown", "mysterious backend failure", "", 1, false],
  ];
  const sharedQuotaFixture = "googleapi: Error 403: Quota exceeded for quota metric 'Queries' and limit 'Queries per minute' of service 'drive.googleapis.com', rateLimitExceeded";
  const sharedQuota = classifyRcloneError(sharedQuotaFixture, "", 1);
  assert.equal(sharedQuota.errorKind, "rate-limit");
  assert.equal(sharedQuota.retryable, true);
  assert.match(sharedQuota.advice, /client_id/);
  assert.match(sharedQuota.advice, /retry/i);
  const userUploadCap = classifyRcloneError("googleapi: Error 403: User rate limit exceeded, userRateLimitExceeded\n--drive-stop-on-upload-limit: Stopping because of upload limit", "", 1);
  assert.equal(userUploadCap.errorKind, "upload-limit");
  assert.equal(userUploadCap.retryable, false);
  assert.match(userUploadCap.advice, /750 GB\/day/);
  assert.match(userUploadCap.advice, /quota/i);
  const authExpired = classifyRcloneError("oauth2: token expired: invalid_grant", "", 1);
  assert.equal(authExpired.errorKind, "auth-expired");
  assert.equal(authExpired.retryable, false);
  assert.match(authExpired.advice, /rclone config reconnect/);
  for (const [kind, stderr, stdout, exitCode, retryable] of cases) {
    const classified = classifyRcloneError(stderr, stdout, exitCode);
    assert.equal(classified.errorKind, kind, `expected ${kind} for ${stderr || stdout}`);
    assert.equal(classified.retryable, retryable, `retryable mismatch for ${kind}`);
    assert.equal(typeof classified.advice, "string");
    assert.ok(classified.advice.length > 0);
  }

  withTempDirs("overwatch-v136-error-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    mock.setState({
      handlers: [{
        contains: ["copy"],
        exit: 1,
        stdout: "partial output line\n",
        stderr: "googleapi: Error 403: User rate limit exceeded, userRateLimitExceeded\n",
      }],
    });
    const jsonRes = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(jsonRes.code, 4);
    assert.equal(jsonRes.json.status, "failed");
    assert.equal(jsonRes.json.errorKind, "rate-limit");
    assert.equal(jsonRes.json.retryable, true);
    assert.ok(jsonRes.json.advice.includes("cool-down"));
    assert.equal(readLocalSyncReceipt(repo), null, "failed sync must not write a receipt");

    const humanRes = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(humanRes.code, 4);
    assert.equal(humanRes.out.join("\n").includes("partial output line"), true, "captured stdout must forward when not --json");
    assert.equal(humanRes.err.join("\n").includes("User rate limit exceeded"), true, "captured stderr must forward when not --json");
    assert.equal(humanRes.out.join("\n").includes("errorKind=rate-limit"), true);
  });
});

test("v1.3.6 edge 7: --check-dedupe uses read-only list args and aborts fail-closed with DRIVE_DUPLICATES_DETECTED", () => {
  assert.deepEqual(buildDedupeCheckArgs({ remote: REMOTE, configPath: "/tmp/rclone.conf" }), [
    "dedupe", "--dedupe-mode", "list", "--dry-run", REMOTE, "--config", "/tmp/rclone.conf",
  ]);
  assert.deepEqual(buildDedupeCheckArgs({ remote: REMOTE }), ["dedupe", "--dedupe-mode", "list", "--dry-run", REMOTE]);
  const dupOut = "2 files with duplicate names:\n   1) dir/dup.txt (10 Bytes)\n   2) dir/dup.txt (20 Bytes)\n";
  const parsed = parseDedupeOutput(dupOut);
  assert.equal(parsed.hasDuplicates, true);
  assert.equal(parsed.duplicateCount, 2);
  assert.deepEqual(parsed.samples, ["dir/dup.txt", "dir/dup.txt"]);
  assert.deepEqual(parseDedupeOutput(""), { hasDuplicates: false, duplicateCount: 0, samples: [] });
  assert.deepEqual(parseDedupeOutput("0 files with duplicate names:\n"), { hasDuplicates: false, duplicateCount: 0, samples: [] });
  const fileNoticeOut = [
    "2026/12/14 12:00:00 NOTICE: sub/file.txt: Found 2 files with duplicate names",
    "sub/file.txt: 2 duplicates",
    "   1) sub/file.txt (10 Bytes)",
    "   2) sub/file.txt (20 Bytes)",
  ].join("\n");
  const fileNotice = parseDedupeOutput(fileNoticeOut);
  assert.equal(fileNotice.hasDuplicates, true);
  assert.equal(fileNotice.duplicateCount, 2, "notice plus duplicates summary for the same path must not double-count");
  assert.equal(fileNotice.samples.includes("sub/file.txt"), true);
  assert.deepEqual(fileNotice.samples, ["sub/file.txt"]);
  const dirNotice = parseDedupeOutput([
    "2026/12/14 12:00:00 NOTICE: src: Found 2 duplicate directories",
    "2026/12/14 12:00:00 NOTICE: src/sub: Found 3 directories with duplicate names",
  ].join("\n"));
  assert.equal(dirNotice.hasDuplicates, true);
  assert.ok(dirNotice.duplicateCount >= 2);
  assert.equal(dirNotice.samples.includes("src"), true);
  assert.equal(dirNotice.samples.includes("src/sub"), true);
  const dirAlt = parseDedupeOutput("2026/12/14 12:00:00 NOTICE: src: Found 2 directories with duplicate names");
  assert.equal(dirAlt.hasDuplicates, true);
  assert.equal(dirAlt.duplicateCount, 2);
  assert.deepEqual(dirAlt.samples, ["src"]);
  const pathlessDirs = parseDedupeOutput("Found 2 duplicate directories");
  assert.equal(pathlessDirs.hasDuplicates, true);
  assert.equal(pathlessDirs.duplicateCount, 2);

  withTempDirs("overwatch-v136-dedupe-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    mock.setState({
      handlers: [{
        contains: ["dedupe"],
        exit: 0,
        stdout: "2 files with duplicate names:\n   1) dup.txt (10 Bytes)\n   2) dup.txt (20 Bytes)\n",
        stderr: "",
      }],
    });
    const blocked = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--check-dedupe", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(blocked.code, 2);
    assert.equal(blocked.json.code, "DRIVE_DUPLICATES_DETECTED");
    assert.equal(blocked.json.duplicateCount, 2);
    assert.deepEqual(blocked.json.samples, ["dup.txt", "dup.txt"]);
    const dedupeCall = mock.calls().find((args) => args[0] === "dedupe");
    assert.ok(dedupeCall);
    assert.equal(dedupeCall.includes("--dedupe-mode"), true);
    assert.equal(dedupeCall.includes("list"), true);
    assert.equal(dedupeCall.includes("--dry-run"), true);
    assert.equal(mock.calls().some((args) => args[0] === "copy"), false, "sync must not start when duplicates exist");
    assert.equal(inspectSyncLock({ lockPath }).present, false);

    mock.clearCalls();
    mock.setState({ handlers: [{ contains: ["dedupe"], exit: 0, stdout: "", stderr: "" }] });
    const clean = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--check-dedupe", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(clean.code, 0);
    assert.equal(clean.json.status, "synced");
    assert.equal(mock.calls().some((args) => args[0] === "dedupe"), true);
    assert.equal(mock.calls().some((args) => args[0] === "copy"), true);
  });
});

test("v1.3.6 edge 8: submodule 160000 and symlink 120000 entries are skipped with skippedByReason + submodules reporting", () => {
  withTempDirs("overwatch-v136-submodule-", (dir) => {
    const repo = fs.mkdtempSync(path.join(dir, "repo-"));
    runGit(repo, ["init", "-q"]);
    runGit(repo, ["config", "user.email", "tests@example.com"]);
    runGit(repo, ["config", "user.name", "Drive Sync Test"]);
    fs.writeFileSync(path.join(repo, "README.md"), "# submodule fixture\n", "utf8");
    fs.writeFileSync(path.join(repo, "notes.txt"), "tracked notes\n", "utf8");
    runGit(repo, ["add", "-A"]);
    runGit(repo, ["commit", "-q", "-m", "chore: fixture"]);
    const blob = runGit(repo, ["rev-parse", "HEAD:README.md"]);
    runGit(repo, ["update-index", "--add", "--cacheinfo", `160000,${blob},vendor/sub`]);
    runGit(repo, ["update-index", "--add", "--cacheinfo", `120000,${blob},link.txt`]);
    const whitelist = collectWhitelist(repo, { maxFileSize: 1024 * 1024 });
    assert.deepEqual(whitelist.submodules, ["vendor/sub"]);
    assert.equal(whitelist.skippedByReason.submodule, 1);
    assert.equal(whitelist.skippedByReason.symlink, 1);
    assert.deepEqual(whitelist.files.map((f) => f.path), ["README.md", "notes.txt"]);
    assert.deepEqual(whitelist.caseCollisions, []);
    assert.equal(whitelist.skipped.some((item) => item.path === "vendor/sub" && item.reason === "submodule"), true);
    assert.equal(whitelist.skipped.some((item) => item.path === "link.txt" && item.reason === "symlink"), true);

    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const plan = runSyncCaptured({ ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--json"]), lockPath });
    assert.equal(plan.code, 0);
    assert.deepEqual(plan.json.submodules, ["vendor/sub"]);
    assert.equal(plan.json.skippedByReason.submodule, 1);
    assert.equal(plan.json.skippedByReason.symlink, 1);
    assert.equal(plan.json.files, 2);
  });
});

test("v1.3.6 R1 P1-3: sync lock is acquired before checkActiveRcloneGuard and released on active-rclone abort", () => {
  withTempDirs("overwatch-v136-lock-order-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    mock.setState({ handlers: [] });
    const holderScript = path.join(dir, "lock-holder.mjs");
    fs.writeFileSync(holderScript, [
      "import fs from \"node:fs\";",
      "const lockPath = process.argv[2];",
      "const delay = Number(process.argv[3] || 250);",
      "setTimeout(() => { try { fs.unlinkSync(lockPath); } catch {} process.exit(0); }, delay);",
    ].join("\n") + "\n", "utf8");
    const holder = spawn(process.execPath, [holderScript, lockPath, "250"], { stdio: "ignore", windowsHide: true });
    fs.writeFileSync(lockPath, JSON.stringify({
      pid: holder.pid,
      host: os.hostname(),
      repo: dir,
      startedAt: new Date().toISOString(),
      tool: "drive-code-sync",
      nonce: "holder-nonce",
      heartbeatMs: 30000,
    }), "utf8");
    let guardCalls = 0;
    let lockPidAtGuard = null;
    let lockPresentAtGuard = false;
    try {
      const waitRes = runSyncCaptured({
        ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--wait-sec", "10", "--json"]),
        rclone: mock.bin,
        lockPath,
        rcloneDetector: () => {
          guardCalls++;
          lockPresentAtGuard = fs.existsSync(lockPath);
          if (lockPresentAtGuard) {
            try { lockPidAtGuard = JSON.parse(fs.readFileSync(lockPath, "utf8")).pid; } catch {}
          }
          return 0;
        },
      });
      assert.equal(waitRes.code, 0, "runSync must wait for the held lock then succeed");
      assert.equal(waitRes.json.status, "synced");
      assert.equal(guardCalls, 1, "rclone detector must be called once after lock acquisition");
      assert.equal(lockPresentAtGuard, true, "rclone guard must not run before the sync lock is acquired");
      assert.equal(lockPidAtGuard, process.pid, "guard must observe this process holding the sync lock");
      assert.equal(inspectSyncLock({ lockPath }).present, false, "lock must be released after success");
      assert.equal(fs.existsSync(lockPath), false);

      mock.clearCalls();
      let abortGuardCalls = 0;
      const abortRes = runSyncCaptured({
        ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--json"]),
        rclone: mock.bin,
        lockPath,
        rcloneDetector: () => { abortGuardCalls++; return 1; },
      });
      assert.equal(abortRes.code, 3);
      assert.equal(abortRes.json.code, "ACTIVE_RCLONE_RUNNING");
      assert.equal(abortGuardCalls, 1);
      assert.equal(fs.existsSync(lockPath), false, "lock must be released in finally when active-rclone abort fires");
      assert.equal(mock.calls().length, 0, "no rclone work runs after active-rclone abort");
    } finally {
      try { holder.kill(); } catch {}
      try { fs.rmSync(lockPath, { force: true }); } catch {}
    }
  });
});

test("v1.3.6 R1 P1-5: Windows .cmd/.bat rclone shims are refused with UNSUPPORTED_SHIM and never execute", () => {
  assert.equal(isUnsupportedWindowsShim("C:\\tools\\rclone.cmd", "win32"), true); // privacy-allow: synthetic shim fixture
  assert.equal(isUnsupportedWindowsShim("C:\\tools\\rclone.bat", "win32"), true); // privacy-allow: synthetic shim fixture
  assert.equal(isUnsupportedWindowsShim("rclone.BAT", "win32"), true);
  assert.equal(isUnsupportedWindowsShim("rclone.exe", "win32"), false);
  assert.equal(isUnsupportedWindowsShim("rclone.cmd", "linux"), false);
  assert.equal(isUnsupportedWindowsShim(["node.exe", "rclone.cmd"], "win32"), false);
  assert.equal(isUnsupportedWindowsShim(["rclone.cmd"], "win32"), true);
  if (process.platform !== "win32") return;
  withTempDirs("overwatch-v136-shim-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const marker = path.join(dir, "shim-executed.txt");
    const shimPath = path.join(dir, "rclone.cmd");
    fs.writeFileSync(shimPath, `@echo off\r\necho executed > "${marker}"\r\nexit /b 0\r\n`, "utf8");
    const res = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--json"]),
      rclone: shimPath,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(res.code, 4);
    assert.equal(res.json.status, "error");
    assert.equal(res.json.code, "UNSUPPORTED_SHIM");
    assert.match(res.json.message, /Refusing Windows batch shim/i);
    assert.match(res.json.message, /rclone\.exe/);
    assert.equal(fs.existsSync(marker), false, ".cmd shim must never be executed");
    assert.equal(fs.existsSync(lockPath), false, "lock must be released after shim refusal");
  });
});

test("v1.3.6 R1 P2-5: receipt upload failure surfaces RECEIPT_UPLOAD_FAILED in JSON and human output", () => {
  withTempDirs("overwatch-v136-receipt-fail-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    mock.setState({ handlers: [{ contains: [DRIVE_SYNC_RECEIPT_FILE], exit: 1, stderr: "mock receipt upload failure\n" }] });
    const jsonRes = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(jsonRes.code, 0);
    assert.equal(jsonRes.json.status, "synced");
    assert.equal(jsonRes.json.receipt.uploaded, false);
    assert.equal(jsonRes.json.warnings.includes("RECEIPT_UPLOAD_FAILED"), true);
    assert.equal(readLocalSyncReceipt(repo) !== null, true);
    const humanRes = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(humanRes.code, 0);
    assert.equal(
      humanRes.out.join("\n").includes(`WARNING (RECEIPT_UPLOAD_FAILED): remote ${DRIVE_SYNC_RECEIPT_FILE} upload failed; local receipt written=true.`),
      true,
    );
  });
});

test("v1.3.6 R1 P2-5: prune preflight excludes _DRIVE_SYNC_RECEIPT.json replacement delete from destructive count", () => {
  withTempDirs("overwatch-v136-prune-delete-", (dir) => {
    const repo = tempGitRepo(dir);
    const configPath = tempConfig(dir);
    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    mock.setState({ handlers: [{ contains: ["sync", "--dry-run"], exit: 0, stdout: "Deleted: 2\n" }] });
    const noNotice = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--prune-remote", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(noNotice.code, 2);
    assert.equal(noNotice.json.code, "DELETE_RATIO_ABORT");
    assert.equal(noNotice.json.deleted, 2);
    assert.equal(noNotice.json.message.includes("[object Object]"), false);
    assert.equal(noNotice.json.message.includes("of 13"), true);
    assert.equal(fs.existsSync(lockPath), false);

    mock.clearCalls();
    mock.setState({
      handlers: [{
        contains: ["sync", "--dry-run"],
        exit: 0,
        stdout: "Deleted: 2\nNOTICE: _DRIVE_SYNC_RECEIPT.json: Skipped delete as --dry-run is set\n",
      }],
    });
    const withNotice = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--config", configPath, "--min-files", "1", "--apply", "--prune-remote", "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    assert.equal(withNotice.code, 0);
    assert.equal(withNotice.json.status, "synced");
    assert.equal(fs.existsSync(lockPath), false);
  });
});

test("v1.3.6 R1 P2-6: collectWhitelist deduplicates merge-conflict stage entries", () => {
  withTempDirs("overwatch-v136-conflict-", (dir) => {
    const repo = fs.mkdtempSync(path.join(dir, "repo-"));
    runGit(repo, ["init", "-q"]);
    runGit(repo, ["config", "user.email", "tests@example.com"]);
    runGit(repo, ["config", "user.name", "Drive Sync Test"]);
    fs.writeFileSync(path.join(repo, "README.md"), "# conflict fixture\n", "utf8");
    runGit(repo, ["add", "-A"]);
    runGit(repo, ["commit", "-q", "-m", "chore: fixture"]);
    const blob = runGit(repo, ["rev-parse", "HEAD:README.md"]);
    fs.writeFileSync(path.join(repo, "conflict.txt"), "resolved content\n", "utf8");
    execFileSync("git", ["update-index", "--index-info"], {
      cwd: repo,
      encoding: "utf8",
      env: cleanGitEnv(),
      windowsHide: true,
      input: `100644 ${blob} 1\tconflict.txt\n100644 ${blob} 2\tconflict.txt\n100644 ${blob} 3\tconflict.txt\n`,
    });
    const whitelist = collectWhitelist(repo, { maxFileSize: 1024 * 1024 });
    assert.equal(whitelist.files.length, 2);
    assert.equal(whitelist.files.filter((f) => f.path === "conflict.txt").length, 1);
    assert.equal(whitelist.files.some((f) => f.path === "README.md"), true);
  });
});

test("v1.3.6 B: quoted-empty SCCACHE_DIR fires BOTH CACHE_ENV_EMPTY and SCCACHE_WRAPPER_MISSING_DIR", () => {
  assert.deepEqual([...BUILD_CACHE_DIR_ENV_VARS], ["SCCACHE_DIR", "GRADLE_USER_HOME", "CARGO_TARGET_DIR", "GOCACHE"]);
  for (const quotedEmpty of ['""', "''"]) {
    const res = auditBuildCacheEnv(
      { SCCACHE_DIR: quotedEmpty, RUSTC_WRAPPER: "sccache" },
      { platform: "win32", pathExists: () => false, resolveCommand: () => true },
    );
    const pairs = res.findings.map((f) => `${f.code}:${f.envVar}`).sort();
    assert.deepEqual(pairs, ["CACHE_ENV_EMPTY:SCCACHE_DIR", "SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER"]);
  }
});

test("v1.3.6 docs + help parity: every new drive-sync flag and receipt docs are present", () => {
  const help = fs.readFileSync(path.join(REPO_ROOT, "harness", "tools", "drive-code-sync.mjs"), "utf8");
  const cliDoc = readCliReference();
  const skill = readSkillBundle("orchestrator/skills/project-drive-sync/SKILL.md");
  const taxonomy = fs.readFileSync(path.join(REPO_ROOT, "docs", "explanation", "recovery-taxonomy.md"), "utf8");
  const newFlags = [
    "--allow-dirty",
    "--no-receipt",
    "--write-complete",
    "--skip-rclone-check",
    "--no-stop-on-upload-limit",
    "--drive-stop-on-upload-limit",
    "--check-dedupe",
  ];
  for (const flag of newFlags) {
    assert.equal(help.includes(flag), true, `SYNC_HELP/parseSyncArgs must contain ${flag}`);
    assert.equal(cliDoc.includes(flag), true, `cli-tools.md must document ${flag}`);
  }
  for (const token of ["DIRTY_TREE_ABORT", "DRIVE_SYNC_RECEIPT", "_DRIVE_SYNC_RECEIPT.json", "_COMPLETE.json", "CASE_COLLISION_ABORT", "CASE_RENAME_DRIFT", "ACTIVE_RCLONE_RUNNING", "DRIVE_DUPLICATES_DETECTED", "skippedByReason", "submodule", "errorKind", "upload-limit"]) {
    assert.equal((help + cliDoc + skill).includes(token), true, `docs must mention ${token}`);
  }
  for (const token of ["DRIVE_CODE_STALE_HEAD", "DRIVE_CODE_RECEIPT_STALE", "DRIVE_CODE_DIRTY_SYNC", "Drive Receipt:"]) {
    assert.equal(cliDoc.includes(token), true, `cli-tools.md wakeup docs must mention ${token}`);
  }
  assert.equal(taxonomy.includes("drive-code-sync.mjs"), true);
  assert.match(taxonomy, /^#\s+\S/m);
});

function readRepoFile(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
}

function readCliReference() {
  const parts = [readRepoFile("docs/reference/cli-tools.md")];
  const cliDir = path.join(REPO_ROOT, "docs", "reference", "cli");
  if (fs.existsSync(cliDir)) {
    for (const entry of fs.readdirSync(cliDir).sort()) {
      if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(cliDir, entry), "utf8"));
    }
  }
  return parts.join("\n");
}

function skillBundleFiles(rel) {
  const skillPath = path.join(REPO_ROOT, rel);
  const skillDir = path.dirname(skillPath);
  const files = [{ rel, text: fs.readFileSync(skillPath, "utf8") }];
  const refsDir = path.join(skillDir, "references");
  if (fs.existsSync(refsDir)) {
    for (const entry of fs.readdirSync(refsDir).sort()) {
      if (!entry.endsWith(".md")) continue;
      const refRel = `${path.posix.dirname(rel)}/references/${entry}`;
      files.push({ rel: refRel, text: fs.readFileSync(path.join(refsDir, entry), "utf8") });
    }
  }
  return files;
}

function readSkillBundle(rel) {
  return skillBundleFiles(rel).map((file) => file.text).join("\n");
}

function assertAsciiLfHygiene(rel, text, { requireAscii = true } = {}) {
  if (requireAscii) {
    assert.equal([...text].every((ch) => ch.charCodeAt(0) < 128), true, `${rel} must stay pure 7-bit ASCII`);
  }
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(text.startsWith("\uFEFF"), false, `${rel} must not carry a UTF-8 BOM`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a single trailing newline`);
  assert.equal(text.endsWith("\n\n"), false, `${rel} must not end with a blank line`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
}

function assertContainsAll(rel, text, tokens) {
  for (const token of tokens) {
    assert.equal(text.includes(token), true, `${rel} must cover "${token}"`);
  }
}

test("v1.3.6 P10: sanitized multi-project Web Skills carry every generic delta and stay ASCII/LF/privacy clean", () => {
  const skills = [
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
  ];
  const forbidden = ["C:\\", "/Users/", "/home/", "punal", "feat/", "DESKTOP-", "OneDrive", "t3.codes/"];
  for (const rel of skills) {
    for (const file of skillBundleFiles(rel)) {
      assertAsciiLfHygiene(file.rel, file.text);
      const lower = file.text.toLowerCase();
      for (const token of forbidden) {
        assert.equal(lower.includes(token.toLowerCase()), false, `${file.rel} must not leak the token "${token}"`);
      }
      assert.equal(/(^|[^A-Za-z])[A-Za-z]:[\\/]/.test(file.text), false, `${file.rel} must not embed an OS drive path or drive letter`);
      assert.equal(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(file.text), false, `${file.rel} must not embed an email address`);
    }
  }

  const drive = readSkillBundle("orchestrator/skills/project-drive-sync/SKILL.md");
  assertContainsAll("project-drive-sync bundle", drive, [
    "Expanded Zero-Parrot Gate",
    "stale raw `.md` `INDEX.md`/`docs/` or stale `code/`",
    "`snapshots/` left empty after major milestones",
    "dirty or unreceipted Drive sync",
    "VIOLATION",
    "Projects/_<Shared_Dataset>/",
    "schema_version",
    "legacy_folder_map",
    "post-edit checksum finalizer LAST",
    "rclone md5sum",
    "`0` mismatches",
    // P23 superseded the P10 Google-Doc-vs-raw-Markdown canon with the strict 7-part raw .md standard.
    "Strict 7-Part Raw `.md` Drive Standard",
    "Read-Only Workspace Hygiene Audit",
    "native Google Docs",
    "raw `.md`",
    "same-stem Google Doc + `.md`",
    "DRIVE_MISSING_INDEX_MD",
    "DRIVE_MISSING_DOCS_FOLDER",
    "DRIVE_NON_MARKDOWN_DOC",
    "DRIVE_DUPLICATE_STEM_FORMATS",
    "DRIVE_DOC_MONOLITH_OR_CATCHALL",
    "DRIVE_MISSING_COMPLETE_MARKER",
    "_DRIVE_SYNC_RECEIPT.json",
    "`.cache/drive-sync-receipt.json`",
    "`head`",
    "`branch`",
    "`dirty`",
    "`mode`",
    "`remote`",
    "`files`",
    "`bytes`",
    "`skipped`",
    "`skippedByReason`",
    "`manifestSha256`",
    "`syncedAt`",
    "`--allow-dirty`",
    "`--no-receipt`",
    "`DIRTY_TREE_ABORT`",
    "uncommitted edits labeled committed `HEAD`",
    "`_COMPLETE.json`",
    "results/YYYY-MM-DD-<label>/",
    "snapshots/YYYY-MM-DD-<milestone>/",
    "strictly LAST",
    "`docs/research/`",
    "`.cache/`",
    "`24h`",
    "`HEAD <sha>`",
    "settled or pre-rotation Main Orchestrator thread",
    "ONE designated sync host",
    "multiple workstations or nodes",
    "`--drive-stop-on-upload-limit`",
    "`--no-stop-on-upload-limit`",
    "transparently",
    "`5%`",
    "rateLimitExceeded",
    "userRateLimitExceeded",
    "750 GB/day",
    "invalid_grant",
    "dedicated personal OAuth `client_id`",
    "7-day Testing-mode",
    "`rclone config reconnect`",
    "`rclone dedupe --dedupe-mode list <remote:path>`",
    "NEVER run bare `rclone dedupe`",
    "`--dry-run` review and explicit operator confirmation",
    "`DRIVE_DUPLICATES_DETECTED`",
    "`--skip-rclone-check`",
  ]);

  const t3 = readSkillBundle("orchestrator/skills/t3-code-agent/SKILL.md");
  assertContainsAll("t3-code-agent bundle", t3, [
    "Hard `VIOLATION` List",
    "> 15m",
    "1-hour",
    "everyMs: 900000",
    "Diataxis",
    "bulk tier",
    "high-reasoning tier",
    "`modelSelection` on every launch",
    ">= 25m",
    "unreceipted Drive syncs",
    "_DRIVE_SYNC_RECEIPT.json",
    "_COMPLETE.json",
    "--drive-stop-on-upload-limit",
    "rclone dedupe --dedupe-mode list",
    "rateLimitExceeded",
    "userRateLimitExceeded",
    "invalid_grant",
    "3-way errors",
    "t3_thread_list(includeSubagents=true)",
    "git worktree remove",
    "git worktree prune",
  ]);
  assertContainsAll("docs/how-to/upgrade-prompts.md", readRepoFile("docs/how-to/upgrade-prompts.md"), [
    "chore/overwatch-v<ver>",
    "overwatch.mjs verify --repo . --skip-hooks",
    "--write-complete",
    "--check-dedupe",
  ]);

  const pc = readSkillBundle("orchestrator/skills/pc-dev-workspace/SKILL.md");
  assertContainsAll("pc-dev-workspace bundle", pc, [
    "Hard `VIOLATION` list",
    "> 15m",
    "1-hour",
    "everyMs: 900000",
    "visual/UI",
    "Diataxis",
    "bulk tier",
    "high-reasoning tier",
    "missing explicit `modelSelection`",
    ">= 25m",
    "skipped mandatory external research",
    "stale raw `.md` `INDEX.md`/`docs/` or `code/`",
    "`snapshots/` empty after a major milestone",
    "dirty/unreceipted Drive syncs",
    "Drive wakeup gate",
    "clean-tree `_DRIVE_SYNC_RECEIPT.json`",
    "missing `_COMPLETE.json`",
    "immutable `snapshots/YYYY-MM-DD-<milestone>/`",
    "ONE designated sync host",
    "--drive-stop-on-upload-limit",
    "rclone dedupe --dedupe-mode list",
    "rateLimitExceeded",
    "userRateLimitExceeded",
    "invalid_grant",
  ]);

  const handoffFiles = skillBundleFiles("orchestrator/skills/web-session-handoff/SKILL.md");
  const handoff = handoffFiles.map((file) => file.text).join("\n");
  assertContainsAll("web-session-handoff bundle", handoff, [
    "Context-Rotted Outgoing-Session Escape Hatch",
    "context-rotted",
    "blank template",
    "<Project Name>",
    "fresh session",
    "## Never",
    "recurring supervision loop",
    "periodic Web supervision prompt kind",
    "manual `web-handoff` prompt",
  ]);
  assert.equal(/\b(chat|tasks?)\b/i.test(handoff), false, "web-session-handoff must stay mode-neutral");
  assert.equal(/\b(wakeup|wake-up|wake up|schedule[ds]?|cron)\b/i.test(handoff), false, "web-session-handoff must stay free of recurring-schedule wording");
});

test("v1.3.6 release metadata, release notes, upgrade guide, docs index, README, and template versions stay in sync", () => {
  const pkg = JSON.parse(readRepoFile("package.json"));
  const shipVersion = pkg.version;
  const [shipMajor, shipMinor, shipPatch] = shipVersion.split(".").map((part) => Number.parseInt(part, 10));
  const atLeastV136 =
    shipMajor > 1 || (shipMajor === 1 && (shipMinor > 3 || (shipMinor === 3 && shipPatch >= 6)));
  assert.equal(atLeastV136, true, `package.json must stay at v1.3.6 or newer (got ${shipVersion})`);
  assert.equal(pkg.scripts.test.includes("tests/v136-drive-sync-hardening.test.mjs"), true, "npm test must run the v1.3.6 suite");

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], `<!-- overwatch:managed:start version="${shipVersion}" -->`, `${rel} line 1 must carry the shipped managed-block version`);
  }

  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  const releaseRel = "docs/releases/v1.3.6.md";
  assert.equal(harnessCfg.standingPureDocs.includes(releaseRel), true, ".agent-harness.json must list the v1.3.6 release notes");
  const v136Index = harnessCfg.standingPureDocs.indexOf(releaseRel);
  const v135Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.5.md");
  assert.equal(v135Index >= 0, true, ".agent-harness.json must keep the v1.3.5 release notes");
  assert.equal(v136Index, v135Index - 1, "the v1.3.6 release notes must sit directly above v1.3.5");

  const release = readRepoFile(releaseRel);
  assertAsciiLfHygiene(releaseRel, release);
  assert.equal(release.startsWith("# Agent Overwatch v1.3.6 Release Notes"), true);
  assertContainsAll(releaseRel, release, [
    "**Release Date:** 2026-12-14",
    "**Tag:** `v1.3.6`",
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
    "trimSnippet()",
    "Node 24/25",
    "isKillableChildProcess",
    "cleanupTrackedProbes",
    "repoRoot",
    "kill(0, SIGTERM)",
    "drive-code-sync.mjs",
    "wakeup",
    "_DRIVE_SYNC_RECEIPT.json",
    "_COMPLETE.json",
    "rclone dedupe --dedupe-mode list",
    "properties `17`",
    "property `18`",
    "property `19`",
    "tests/v136-drive-sync-hardening.test.mjs",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
    "SCCACHE_DIR",
    "Option B",
    "operator-words.md",
  ]);
  for (const localPath of ["C:\\", "/Users/", "/home/"]) {
    assert.equal(release.includes(localPath), false, `${releaseRel} must not leak a machine-local path`);
  }

  const docsIndex = readRepoFile("docs/README.md");
  assert.equal(docsIndex.includes("- [Agent Overwatch v1.3.6 Release Notes](releases/v1.3.6.md)"), true, "docs/README.md must index v1.3.6");
  assert.equal(docsIndex.indexOf("releases/v1.3.6.md") < docsIndex.indexOf("releases/v1.3.5.md"), true, "v1.3.6 must be indexed above v1.3.5");

  const upgrade = readRepoFile("docs/how-to/upgrade-prompts.md");
  assertContainsAll("docs/how-to/upgrade-prompts.md", upgrade, [
    "## v1.3.6 Upgrade Notes",
    "## v1.3.5 Upgrade Notes",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
    "--allow-dirty",
    "--write-complete",
    "--check-dedupe",
    "--drive-stop-on-upload-limit",
    "_DRIVE_SYNC_RECEIPT.json",
    "_COMPLETE.json",
    "operator-words.md",
  ]);

  const changelog = readRepoFile("CHANGELOG.md");
  assert.match(changelog, /^## \[1\.3\.6\] - 2026-12-14$/m);
  assert.equal(changelog.includes("Full release notes: [`docs/releases/v1.3.6.md`](docs/releases/v1.3.6.md)"), true);
  assert.equal(changelog.includes(`[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v${shipVersion}...HEAD`), true);
  assert.equal(changelog.includes("[1.3.6]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.6"), true);
  const v135Section = changelog.slice(changelog.indexOf("## [1.3.5]"), changelog.indexOf("## [1.3.4]"));
  for (const rel of ["harness/templates/AGENTS.md", "orchestrator/workflows/scheduled-wakeup.md"]) {
    assert.equal(v135Section.includes(`\`${rel}\``), true, `CHANGELOG v1.3.5 Option B file list must include ${rel}`);
    assert.equal(readRepoFile("docs/releases/v1.3.5.md").includes(`\`${rel}\``), true, `docs/releases/v1.3.5.md Option B file list must include ${rel}`);
  }

  const readme = readRepoFile("README.md");
  assertContainsAll("README.md", readme, [
    `https://github.com/punal100/agent-overwatch/releases/tag/v${shipVersion}`,
    `Release v${shipVersion}`,
    `git clone --branch v${shipVersion} `,
    `verify-release.mjs --tag v${shipVersion}`,
    "docs/releases/v1.3.6.md",
    "Lean Fast-Ship",
    "swarmRequireVerifier: false",
    "fresh-artifact",
    "bulk tier",
    "high-reasoning",
    "Diataxis",
    "operator-words.md",
  ]);

  const cliDoc = readCliReference();
  assertContainsAll("CLI reference", cliDoc, [
    `--tag v${shipVersion}`,
    "--allow-dirty",
    "--check-dedupe",
    "--write-complete",
    "--no-receipt",
    "--no-stop-on-upload-limit",
    "--skip-rclone-check",
  ]);

  const verifyRelease = readRepoFile("scripts/verify-release.mjs");
  for (const flag of ["--allow-dirty", "--check-dedupe", "--write-complete", "--no-receipt", "--no-stop-on-upload-limit", "--skip-rclone-check"]) {
    assert.equal(verifyRelease.includes(`"${flag}"`), true, `scripts/verify-release.mjs CLI doc coverage must include ${flag}`);
  }

  const words = readRepoFile("docs/reference/requirements/operator-words.md");
  const archiveDir = path.join(REPO_ROOT, "docs", "reference", "requirements", "operator-words-archive");
  const allWords = [words, ...fs.readdirSync(archiveDir).filter((name) => name.endsWith(".md")).sort().map((name) => fs.readFileSync(path.join(archiveDir, name), "utf8"))].join("\n");
  assert.equal(words.includes("_No genuine operator directives recorded yet"), false, "operator-words.md must not retain the stale placeholder above P01");
  for (const marker of ["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10"]) {
    assert.equal(allWords.includes(marker), true, `operator-words.md/archive must preserve ${marker}`);
  }
  const scaffold = readRepoFile("harness/templates/docs-scaffold/operator-words.md");
  assert.match(scaffold, /No genuine operator directives recorded yet/, "the docs scaffold must keep the placeholder for fresh repositories");
});

test("v1.3.10 Slice 1: local-only rcloneConfigPath resolves for sync, write-complete, and audit-workspace with CLI/env precedence", () => {
  withTempDirs("overwatch-v110-rclone-config-", (dir) => {
    const repo = tempGitRepo(dir);
    const homeDir = path.join(dir, "home-empty");
    fs.mkdirSync(path.join(homeDir, ".config", "rclone"), { recursive: true });
    const autoConfig = path.join(homeDir, ".config", "rclone", "rclone.conf");
    fs.writeFileSync(autoConfig, "[auto]\ntype = drive\n", "utf8");

    const cfgDir = path.join(repo, "cfg");
    fs.mkdirSync(cfgDir, { recursive: true });
    const localConfigFile = path.join(cfgDir, "local-rclone.conf");
    fs.writeFileSync(localConfigFile, "[local]\ntype = drive\n", "utf8");
    const trackedConfigFile = path.join(cfgDir, "tracked-rclone.conf");
    fs.writeFileSync(trackedConfigFile, "[tracked]\ntype = drive\n", "utf8");
    const cliConfig = path.join(dir, "cli.conf");
    fs.writeFileSync(cliConfig, "[cli]\ntype = drive\n", "utf8");
    const envConfig = path.join(dir, "env.conf");
    fs.writeFileSync(envConfig, "[env]\ntype = drive\n", "utf8");
    fs.writeFileSync(path.join(repo, ".agent-harness.json"), JSON.stringify({ rcloneConfigPath: "cfg/tracked-rclone.conf", cockpit: "t3" }), "utf8");
    fs.writeFileSync(path.join(repo, ".agent-harness.local.json"), JSON.stringify({ rcloneConfigPath: "cfg/local-rclone.conf" }), "utf8");

    const base = { repo, env: {}, home: homeDir, platform: "linux" };
    assert.equal(resolveRcloneConfig(base), localConfigFile, "relative local rcloneConfigPath resolves against repo root");
    assert.equal(resolveRcloneConfig({ ...base, env: {} }), localConfigFile, "tracked .agent-harness.json rcloneConfigPath must be ignored");
    assert.equal(resolveRcloneConfig({ ...base, env: { RCLONE_CONFIG: envConfig } }), envConfig, "RCLONE_CONFIG overrides local rcloneConfigPath");
    assert.equal(resolveRcloneConfig({ ...base, config: cliConfig, env: { RCLONE_CONFIG: envConfig } }), cliConfig, "--config overrides env and local rcloneConfigPath");

    const lockPath = testLockPath(dir);
    const mock = createMockRclone(dir);
    const syncOpts = (extra = []) => ({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--min-files", "1", ...extra, "--json"]),
      lockPath,
      rclone: mock.bin,
      rcloneDetector: () => 0,
      env: {},
      home: homeDir,
      platform: "linux",
    });

    const plan = runSyncCaptured(syncOpts());
    assert.equal(plan.code, 0, JSON.stringify(plan));
    const planConfigIndex = plan.json.command.indexOf("--config");
    assert.equal(plan.json.command[planConfigIndex + 1], localConfigFile, "sync plan must resolve local-only rcloneConfigPath");

    fs.writeFileSync(cliConfig, "[cli]\ntype = drive\nsecret = SYNTHETIC_CLI_TOKEN\n", "utf8");
    const cliPlan = runSyncCaptured({ ...syncOpts(), config: cliConfig });
    assert.equal(cliPlan.code, 0);
    assert.equal(cliPlan.json.command[cliPlan.json.command.indexOf("--config") + 1], cliConfig);
    assert.equal(cliPlan.out.join("\n").includes("SYNTHETIC_CLI_TOKEN"), false, "rclone config secrets must never be printed");

    mock.clearCalls();
    const applied = runSyncCaptured(syncOpts(["--apply"]));
    assert.equal(applied.code, 0, JSON.stringify(applied));
    const copyCall = mock.calls().find((call) => call[0] === "copy");
    assert.equal(copyCall[copyCall.indexOf("--config") + 1], localConfigFile, "sync apply must pass resolved local config");

    const bundleDir = path.join(dir, "complete-bundle");
    fs.mkdirSync(bundleDir, { recursive: true });
    fs.writeFileSync(path.join(bundleDir, "summary.txt"), "done\n", "utf8");
    mock.clearCalls();
    const complete = runSyncCaptured({
      ...syncOpts(["--write-complete", bundleDir, "--remote", "remote:Projects/App/results/run-1", "--apply"]),
    });
    assert.equal(complete.code, 0, JSON.stringify(complete));
    const completeCalls = mock.calls();
    assert.equal(completeCalls.some((call) => call[0] === "copy" && call.includes(localConfigFile)), true, "--write-complete must use resolved local config");
    assert.equal(completeCalls.some((call) => call[0] === "copyto" && call.includes(localConfigFile) && call.some((arg) => arg.includes(COMPLETE_MARKER_FILE))), true);

    mock.clearCalls();
    mock.setState({ handlers: [{ contains: ["lsjson"], exit: 0, stdout: "[]" }] });
    const audit = runSyncCaptured({
      ...syncOpts(["--audit-workspace", "--remote", REMOTE]),
      rcloneDetector: () => 0,
    });
    assert.equal(audit.code, 0, JSON.stringify(audit));
    const auditCall = mock.calls().find((call) => call[0] === "lsjson");
    assert.equal(auditCall[auditCall.indexOf("--config") + 1], localConfigFile, "--audit-workspace must use resolved local config");

    fs.writeFileSync(path.join(repo, ".gitignore"), ".rclone-rel/\n", "utf8");
    const absRelDir = path.join(repo, ".rclone-rel");
    fs.mkdirSync(absRelDir, { recursive: true });
    const absLocalConfig = path.join(dir, "abs-rclone.conf");
    fs.writeFileSync(absLocalConfig, "[abs]\ntype = drive\n", "utf8");
    fs.writeFileSync(path.join(repo, ".agent-harness.local.json"), JSON.stringify({ rcloneConfigPath: absLocalConfig }), "utf8");
    assert.equal(resolveRcloneConfig(base), path.resolve(absLocalConfig), "absolute local rcloneConfigPath resolves as-is");

    const emptyHome = path.join(dir, "home-multi");
    fs.mkdirSync(path.join(emptyHome, ".config", "rclone"), { recursive: true });
    fs.writeFileSync(path.join(emptyHome, ".config", "rclone", "rclone.conf"), "[one]\ntype = drive\n", "utf8");
    fs.writeFileSync(path.join(emptyHome, ".rclone.conf"), "[two]\ntype = drive\n", "utf8");
    fs.writeFileSync(path.join(repo, ".agent-harness.local.json"), JSON.stringify({}), "utf8");
    const ambiguous = runSyncCaptured({
      ...parseSyncArgs(["--repo", repo, "--remote", REMOTE, "--min-files", "1", "--apply", "--json"]),
      lockPath,
      rclone: mock.bin,
      rcloneDetector: () => 0,
      env: {},
      home: emptyHome,
      platform: "linux",
    });
    assert.equal(ambiguous.code, 4);
    assert.match(ambiguous.json.message, /Multiple rclone configs found/);
    assert.match(ambiguous.json.message, /--config <path>/);
    assert.match(ambiguous.json.message, /RCLONE_CONFIG/);
    assert.match(ambiguous.json.message, /rcloneConfigPath/);
    assert.match(ambiguous.json.message, /\.agent-harness\.local\.json/);

    fs.writeFileSync(path.join(repo, ".agent-harness.local.json"), JSON.stringify({ rcloneConfigPath: "cfg/missing.conf" }), "utf8");
    assert.equal(resolveRcloneConfig(base), null, "missing local rcloneConfigPath must not resolve");
    fs.writeFileSync(path.join(repo, ".agent-harness.local.json"), JSON.stringify({ rcloneConfigPath: "" }), "utf8");
    assert.equal(resolveRcloneConfig(base), null, "empty local rcloneConfigPath must not resolve");
  });
});

test("v1.3.10 Slice 1: drive receipt freshness tiers advisory midwave lag, stale head escalation, and stale receipt at 24h", async () => {
  return withTempDirs("overwatch-v110-receipt-", async (dir) => {
    const repo = tempGitRepo(dir);
    const git = inspectGitSyncState(repo);
    const now = new Date("2026-12-16T12:00:00.000Z").getTime();
    const writeReceipt = (syncedAt, dirty = false) => writeLocalSyncReceipt(repo, buildSyncReceipt({
      head: "0000000",
      branch: git.branch,
      dirty,
      mode: "copy",
      remote: REMOTE,
      files: ["file-00.txt"],
      bytes: 10,
      skipped: 0,
      skippedByReason: {},
      manifestSha256: "0".repeat(64),
      syncedAt,
    }));

    writeReceipt("2026-12-16T10:00:00.000Z", false);
    const lag = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true }, { nowMs: now });
    assert.equal(lag.drive.receipt.present, true);
    assert.equal(lag.drive.receipt.stale, false);
    assert.equal(lag.ok, true, "advisory midwave lag must not fail wakeup --strict");
    assert.equal(lag.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), true);
    assert.equal(lag.warnings.includes("DRIVE_CODE_STALE_HEAD"), false);
    assert.equal(lag.warnings.includes("DRIVE_CODE_RECEIPT_STALE"), false);
    assert.equal(lag.critical.includes("DRIVE_CODE_MIDWAVE_LAG"), false);
    const formattedLag = formatWakeup(lag);
    assert.match(formattedLag, /DRIVE_CODE_MIDWAVE_LAG/);
    assert.equal(/Drive Receipt:[^\n]*STALE/.test(formattedLag), false);

    writeReceipt("2026-12-16T04:00:00.000Z", false);
    const staleHead = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
    assert.equal(staleHead.drive.receipt.stale, true);
    assert.match(staleHead.drive.receipt.reason, /head-mismatch/);
    assert.equal(staleHead.warnings.includes("DRIVE_CODE_STALE_HEAD"), true);
    assert.equal(staleHead.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), false);
    assert.equal(staleHead.warnings.includes("DRIVE_CODE_RECEIPT_STALE"), false);

    writeReceipt("2026-12-16T11:00:00.000Z", true);
    const dirtyLag = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
    assert.equal(dirtyLag.drive.receipt.stale, true);
    assert.equal(dirtyLag.warnings.includes("DRIVE_CODE_STALE_HEAD"), true);
    assert.equal(dirtyLag.warnings.includes("DRIVE_CODE_DIRTY_SYNC"), true);
    assert.equal(dirtyLag.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), false);

    writeReceipt("2026-12-15T12:00:00.000Z", false);
    const aged = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
    assert.equal(aged.drive.receipt.stale, true);
    assert.match(aged.drive.receipt.reason, /receipt-age/);
    assert.equal(aged.warnings.includes("DRIVE_CODE_RECEIPT_STALE"), true);
    assert.equal(aged.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), false);

    writeReceipt("2026-12-16T10:00:00.000Z", false);
    const configured = await collectWakeup({ repo, minSystemFreeGiB: 0.001, midwaveLagWarnHours: 1 }, { nowMs: now });
    assert.equal(configured.drive.receipt.stale, true);
    assert.equal(configured.warnings.includes("DRIVE_CODE_STALE_HEAD"), true);
    assert.equal(configured.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), false);

    fs.writeFileSync(path.join(repo, ".agent-harness.json"), JSON.stringify({ cockpit: "t3", t3: { mode: "disabled" }, drive: { midwaveLagWarnHours: 1 } }), "utf8");
    const cfgConfigured = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: now });
    assert.equal(cfgConfigured.drive.receipt.stale, true);
    assert.equal(cfgConfigured.warnings.includes("DRIVE_CODE_STALE_HEAD"), true);

    const invalidThreshold = await collectWakeup({ repo, minSystemFreeGiB: 0.001, midwaveLagWarnHours: 0 }, { nowMs: now });
    assert.equal(invalidThreshold.drive.receipt.stale, false, "non-positive option threshold falls back to default 6h");
    assert.equal(invalidThreshold.warnings.includes("DRIVE_CODE_MIDWAVE_LAG"), true);
  });
});
