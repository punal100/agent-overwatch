// v1.3.5: cron-governance, build-cache-env, and stale-worktrees doctor detectors,
// advisory-to-strict exit codes, redaction, and release/docs invariants.
// Zero dependencies; Windows/Linux/macOS parity.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BUILD_CACHE_DIR_ENV_VARS,
  BUILD_CACHE_LAUNCHER_ENV_VARS,
  DEFAULT_T3_CRON_INTERVAL_MIN,
  DEFAULT_T3_CRON_INTERVAL_MS,
  HELP as OVERWATCH_HELP,
  auditBuildCacheEnv,
  auditCronGovernance,
  auditStaleWorktrees,
  classifyStaleWorktrees,
  generatePrompt,
  runCli,
  runDoctor,
  worktreeReport,
} from "../harness/tools/overwatch.mjs";
import { initRepo } from "../installer/install.mjs";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(PACKAGE_ROOT, "harness", "tools", "overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };
const WIN_SEP = path.win32.sep;
const T3_ABSENT = {
  status: "ABSENT",
  bin: null,
  version: null,
  reachable: false,
  projectId: null,
  threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
  worktrees: [],
  reason: "t3-not-found",
};

function read(rel) {
  return fs.readFileSync(path.join(PACKAGE_ROOT, rel), "utf8");
}

function readCliReference() {
  const parts = [read("docs/reference/cli-tools.md")];
  const cliDir = path.join(PACKAGE_ROOT, "docs", "reference", "cli");
  if (fs.existsSync(cliDir)) {
    for (const entry of fs.readdirSync(cliDir).sort()) {
      if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(cliDir, entry), "utf8"));
    }
  }
  return parts.join("\n");
}

function readSkillBundle(rel) {
  const skillPath = path.join(PACKAGE_ROOT, rel);
  const skillDir = path.dirname(skillPath);
  const parts = [fs.readFileSync(skillPath, "utf8")];
  const refsDir = path.join(skillDir, "references");
  if (fs.existsSync(refsDir)) {
    for (const entry of fs.readdirSync(refsDir).sort()) {
      if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(refsDir, entry), "utf8"));
    }
  }
  return parts.join("\n");
}

function readContent(rel) {
  return rel.startsWith("orchestrator/skills/") && rel.endsWith("/SKILL.md") ? readSkillBundle(rel) : read(rel);
}

function assertAsciiLfHygiene(rel, text) {
  assert.equal([...text].every((ch) => ch.charCodeAt(0) < 128), true, `${rel} must stay pure 7-bit ASCII`);
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(text.startsWith("\uFEFF"), false, `${rel} must not carry a UTF-8 BOM`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a single trailing newline`);
  assert.equal(text.endsWith("\n\n"), false, `${rel} must not end with a blank line`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
}

function winAbs(...parts) {
  return "D:" + WIN_SEP + parts.join(WIN_SEP);
}

function posixAbs(...parts) {
  return "/" + parts.join("/");
}

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  }).trim();
}

function tempGitRepo(prefix = "overwatch-v135-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test User"]);
  fs.writeFileSync(path.join(dir, "README.md"), "# test\n", "utf8");
  git(dir, ["add", "README.md"]);
  git(dir, ["commit", "-m", "init"]);
  return dir;
}

function runOverwatch(args) {
  return spawnSync(process.execPath, [OVERWATCH_BIN, ...args], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 180000,
  });
}

function assertNoLocalPaths(text) {
  for (const localPath of [PACKAGE_ROOT, os.homedir(), os.tmpdir()]) {
    assert.equal(text.includes(localPath), false, `redacted output must not contain ${localPath}`);
    const jsonEscaped = JSON.stringify(localPath).slice(1, -1);
    assert.equal(text.includes(jsonEscaped), false, `redacted output must not contain the JSON-escaped form of ${localPath}`);
  }
  assert.equal(/[\\/]Users[\\/]/.test(text), false, "redacted output must not contain a user home directory");
  assert.equal(/[\\/]home[\\/]/.test(text), false, "redacted output must not contain a POSIX home directory");
  assert.equal(text.toLowerCase().includes("t3.codes"), false, "redacted output must not contain a T3 Connect URL");
}

function findingPairs(result) {
  return result.findings.map((finding) => `${finding.code}:${finding.envVar}`).sort();
}

test("v1.3.5 auditCronGovernance flags positive prescriptions and ignores prohibition, migration, floor, and timeout text", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v135-cron-"));
  const docRel = "docs/how-to/t3-self-rotation-and-cron.md";
  const docPath = path.join(repo, docRel);
  try {
    fs.mkdirSync(path.dirname(docPath), { recursive: true });
    fs.writeFileSync(docPath, [
      "Create a schedule with bindToCurrentThread: true + freshSession: true on the Main Orchestrator.",
      "Bind freshSession: true to the Main Orchestrator.",
      "Run schedule_task with { type: \"interval\", everyMs: 7200000 }.",
      "Never call schedule_task with bindToCurrentThread: true + freshSession: true on the Main Orchestrator.",
      "Do not set everyMs: 3600000 for a Dedicated T3 Cron Supervisor.",
      "Updated from everyMs: 3600000 to everyMs: 900000.",
      "Legacy runbooks used everyMs: 7200000; keep them deprecated.",
      "Gemini Web only supports a 1-hour (3600000 ms) recurring floor.",
      "Set timeoutMs: 3600000 for the slow build probe.",
      "Run everyMs: 900000 and everyMs: 60000 for the supported defaults.",
      "",
    ].join("\n"), "utf8");

    const result = auditCronGovernance(repo);
    assert.equal(result.status, "WARN");
    const codes = result.findings.map((finding) => finding.code);
    assert.equal(codes.includes("CRON_MAIN_FRESH_SESSION"), true, "positive orchestrator binding must be flagged");
    assert.equal(codes.includes("CRON_T3_INTERVAL_TOO_LONG"), true, "positive oversized interval must be flagged");
    assert.equal(result.findings.filter((finding) => finding.code === "CRON_MAIN_FRESH_SESSION").length, 2);
    assert.equal(result.findings.filter((finding) => finding.code === "CRON_T3_INTERVAL_TOO_LONG").length, 1);
    assert.equal(result.findings.every((finding) => finding.file === docRel && Number.isInteger(finding.line) && finding.line > 0), true);

    // A standalone prohibition-only file is clean, including wrapped prose, HANDOFF topology tables, and adjacent bullets.
    fs.writeFileSync(docPath, [
      "Never call schedule_task with",
      "bindToCurrentThread: true + freshSession: true on the Main Orchestrator.",
      "",
      "| Role | Thread | Mode |",
      "| --- | --- | --- |",
      "| Main Orchestrator | thread-1 | active |",
      "| Dedicated T3 Cron Supervisor | thread-2 | freshSession: true |",
      "",
      "- Main Orchestrator coordinates slices.",
      "- Dedicated T3 Cron Supervisor runs with freshSession: true.",
      "",
    ].join("\n"), "utf8");
    assert.deepEqual(auditCronGovernance(repo), { status: "PASS", findings: [] });

    // A single line combining both violations must report BOTH codes, and upward migrations are flagged.
    fs.writeFileSync(docPath, [
      "schedule_task({ bindToCurrentThread: true, freshSession: true, everyMs: 3600000 })",
      "Changed from everyMs: 1200000 to everyMs: 3600000.",
      "",
    ].join("\n"), "utf8");
    const combined = auditCronGovernance(repo);
    assert.equal(combined.status, "WARN");
    assert.deepEqual(
      combined.findings.map((finding) => `${finding.code}@${finding.line}`),
      ["CRON_MAIN_FRESH_SESSION@1", "CRON_T3_INTERVAL_TOO_LONG@1", "CRON_T3_INTERVAL_TOO_LONG@2"],
    );

    // A missing or non-regular governance file is ignored without throwing.
    fs.rmSync(docPath);
    fs.mkdirSync(docPath);
    assert.deepEqual(auditCronGovernance(repo), { status: "PASS", findings: [] });

    fs.rmSync(path.join(repo, "docs"), RM_OPTS);
    fs.mkdirSync(path.join(repo, ".cache"), { recursive: true });
    const sessionPath = path.join(repo, ".cache", "overwatch-session.json");
    fs.writeFileSync(sessionPath, JSON.stringify({ cronThreadRole: "main-orchestrator" }, null, 2) + "\n", "utf8");
    const hijacked = auditCronGovernance(repo);
    assert.equal(hijacked.status, "WARN");
    assert.equal(hijacked.findings.length, 1);
    assert.equal(hijacked.findings[0].code, "CRON_MAIN_FRESH_SESSION");
    assert.equal(hijacked.findings[0].file, ".cache/overwatch-session.json");

    fs.writeFileSync(sessionPath, JSON.stringify({ cronThreadRole: "dedicated-supervisor" }, null, 2) + "\n", "utf8");
    assert.deepEqual(auditCronGovernance(repo), { status: "PASS", findings: [] });

    // The real repository itself must stay clean.
    assert.deepEqual(auditCronGovernance(PACKAGE_ROOT), { status: "PASS", findings: [] });
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.5 auditBuildCacheEnv reports exact finding codes for Windows and POSIX fixtures and never leaks paths when redacted", () => {
  assert.deepEqual([...BUILD_CACHE_DIR_ENV_VARS], ["SCCACHE_DIR", "GRADLE_USER_HOME", "CARGO_TARGET_DIR", "GOCACHE"]);
  assert.deepEqual([...BUILD_CACHE_LAUNCHER_ENV_VARS], [
    "RUSTC_WRAPPER",
    "CMAKE_C_COMPILER_LAUNCHER",
    "CMAKE_CXX_COMPILER_LAUNCHER",
    "CMAKE_CUDA_COMPILER_LAUNCHER",
  ]);
  assert.equal(Object.isFrozen(BUILD_CACHE_DIR_ENV_VARS), true);
  assert.equal(Object.isFrozen(BUILD_CACHE_LAUNCHER_ENV_VARS), true);

  const token = "v135cache";
  const osDir = "C:" + WIN_SEP + "os-cache-" + token;
  const goodDir = winAbs("good-cache-" + token);
  const missingDir = winAbs("missing-cache-" + token);
  const goodLauncher = winAbs("tools-" + token, "ccache.exe");
  const missingLauncher = winAbs("tools-" + token, "missing.exe");
  const quotedLauncher = '"' + winAbs("program files-" + token, "ccache.exe") + '"';
  const env = {
    SystemDrive: "C:",
    SCCACHE_DIR: goodDir,
    GRADLE_USER_HOME: "relative-" + token,
    CARGO_TARGET_DIR: missingDir,
    GOCACHE: osDir,
    RUSTC_WRAPPER: "sccache",
    CMAKE_C_COMPILER_LAUNCHER: "ccache --with flag-" + token,
    CMAKE_CXX_COMPILER_LAUNCHER: quotedLauncher,
    CMAKE_CUDA_COMPILER_LAUNCHER: '"' + missingLauncher + '"',
    CMAKE_FORTRAN_COMPILER_LAUNCHER: "",
    CMAKE_OBJC_COMPILER_LAUNCHER: "   ",
  };
  const existing = new Set([goodDir, osDir, winAbs("program files-" + token, "ccache.exe")]);
  const resolvable = new Set(["sccache", "ccache"]);
  const result = auditBuildCacheEnv(env, {
    platform: "win32",
    pathExists: (target) => existing.has(target),
    resolveCommand: (command) => resolvable.has(command),
  });
  assert.equal(result.status, "WARN");
  assert.deepEqual([...result.checkedVars].sort(), [
    "CARGO_TARGET_DIR",
    "CMAKE_CUDA_COMPILER_LAUNCHER",
    "CMAKE_CXX_COMPILER_LAUNCHER",
    "CMAKE_C_COMPILER_LAUNCHER",
    "CMAKE_FORTRAN_COMPILER_LAUNCHER",
    "CMAKE_OBJC_COMPILER_LAUNCHER",
    "GOCACHE",
    "GRADLE_USER_HOME",
    "RUSTC_WRAPPER",
    "SCCACHE_DIR",
  ].sort());
  assert.deepEqual(findingPairs(result), [
    "CACHE_DIR_MISSING:CARGO_TARGET_DIR",
    "CACHE_DIR_ON_OS_DRIVE:GOCACHE",
    "CACHE_DIR_RELATIVE:GRADLE_USER_HOME",
    "CACHE_ENV_EMPTY:CMAKE_FORTRAN_COMPILER_LAUNCHER",
    "CACHE_ENV_EMPTY:CMAKE_OBJC_COMPILER_LAUNCHER",
    "LAUNCHER_BINARY_MISSING:CMAKE_CUDA_COMPILER_LAUNCHER",
    "LAUNCHER_UNQUOTED_SPACES:CMAKE_C_COMPILER_LAUNCHER",
  ].sort());

  // POSIX classification plus the sccache pairing.
  const posixEnv = {
    SCCACHE_DIR: "",
    GOCACHE: posixAbs("cache-" + token),
    GRADLE_USER_HOME: "relative-" + token,
    CARGO_TARGET_DIR: posixAbs("missing-" + token),
    RUSTC_WRAPPER: posixAbs("opt-" + token, "sccache"),
    CMAKE_C_COMPILER_LAUNCHER: "ccache",
  };
  const posix = auditBuildCacheEnv(posixEnv, {
    platform: "linux",
    pathExists: (target) => target === posixAbs("cache-" + token),
    resolveCommand: (command) => command === "ccache",
  });
  assert.deepEqual(findingPairs(posix), [
    "CACHE_DIR_MISSING:CARGO_TARGET_DIR",
    "CACHE_DIR_RELATIVE:GRADLE_USER_HOME",
    "CACHE_ENV_EMPTY:SCCACHE_DIR",
    "LAUNCHER_BINARY_MISSING:RUSTC_WRAPPER",
    "SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER",
  ].sort());

  // A wrapper that invokes sccache without SCCACHE_DIR defaults onto the OS drive.
  const wrapper = auditBuildCacheEnv({ RUSTC_WRAPPER: "sccache" }, {
    platform: "win32",
    pathExists: () => false,
    resolveCommand: () => true,
  });
  assert.deepEqual(findingPairs(wrapper), ["SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER"]);
  assert.equal(wrapper.findings[0].message.includes("OS drive"), true);

  // Unquoted Windows explicit path with spaces pointing to sccache.exe must report BOTH spaces and missing SCCACHE_DIR.
  const spacedSccache = "C:" + WIN_SEP + "Program Files" + WIN_SEP + "sccache" + WIN_SEP + "sccache.exe";
  const spacedWrapper = auditBuildCacheEnv({ RUSTC_WRAPPER: spacedSccache }, {
    platform: "win32",
    pathExists: (target) => target === spacedSccache,
    resolveCommand: () => false,
  });
  assert.deepEqual(findingPairs(spacedWrapper), [
    "LAUNCHER_UNQUOTED_SPACES:RUSTC_WRAPPER",
    "SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER",
  ]);

  // Multi-token quoted launcher and quoted empty values are flagged accurately.
  const quotedEdge = auditBuildCacheEnv(
    {
      RUSTC_WRAPPER: '""',
      CMAKE_CXX_COMPILER_LAUNCHER: '"' + goodLauncher + '" "--flag"',
    },
    {
      platform: "win32",
      pathExists: () => false,
      resolveCommand: () => false,
    },
  );
  assert.deepEqual(findingPairs(quotedEdge), [
    "CACHE_ENV_EMPTY:RUSTC_WRAPPER",
    "LAUNCHER_BINARY_MISSING:CMAKE_CXX_COMPILER_LAUNCHER",
    "LAUNCHER_UNQUOTED_SPACES:CMAKE_CXX_COMPILER_LAUNCHER",
  ]);

  // Redaction removes every configured path from findings and messages.
  const redacted = auditBuildCacheEnv(env, {
    platform: "win32",
    redactPaths: true,
    pathExists: () => false,
    resolveCommand: () => false,
  });
  const redactedJson = JSON.stringify(redacted);
  for (const rawValue of [osDir, goodDir, missingDir, goodLauncher, missingLauncher, "relative-" + token, "flag-" + token]) {
    assert.equal(redactedJson.includes(rawValue), false, `redacted output must not contain ${rawValue}`);
  }
  assert.equal(redacted.findings.every((finding) => !finding.message.includes(WIN_SEP + "os-cache-")), true);

  // An empty environment is a clean PASS with no checked variables.
  assert.deepEqual(auditBuildCacheEnv({}, { platform: "linux" }), { status: "PASS", checkedVars: [], findings: [] });

  // Quoted-empty SCCACHE_DIR (either quote style) must still fire SCCACHE_WRAPPER_MISSING_DIR.
  for (const quotedEmpty of ['""', "''"]) {
    const quoted = auditBuildCacheEnv(
      { SCCACHE_DIR: quotedEmpty, RUSTC_WRAPPER: "sccache" },
      { platform: "win32", pathExists: () => false, resolveCommand: () => true },
    );
    assert.deepEqual(findingPairs(quoted), [
      "CACHE_ENV_EMPTY:SCCACHE_DIR",
      "SCCACHE_WRAPPER_MISSING_DIR:RUSTC_WRAPPER",
    ], `quoted-empty SCCACHE_DIR=${quotedEmpty} must report both empty dir and missing wrapper dir`);
  }
});

test("v1.3.5 classifyStaleWorktrees partitions non-main worktrees disjointly and never marks active, locked, dirty, or main worktrees removable", () => {
  const worktrees = [
    { path: "main", main: true, locked: false, prunable: false, missingPath: false, superseded: true, dirtyTracked: 3, untracked: 0 },
    { path: "active", main: false, locked: false, prunable: false, missingPath: false, superseded: false, dirtyTracked: 0, untracked: 0 },
    { path: "locked", main: false, locked: true, prunable: false, missingPath: false, superseded: true, dirtyTracked: 0, untracked: 0 },
    { path: "dirty", main: false, locked: false, prunable: false, missingPath: false, superseded: true, dirtyTracked: 1, untracked: 0 },
    { path: "untracked", main: false, locked: false, prunable: false, missingPath: false, superseded: true, dirtyTracked: 0, untracked: 2 },
    { path: "removable", main: false, locked: false, prunable: false, missingPath: false, superseded: true, dirtyTracked: 0, untracked: 0 },
    { path: "prunable", main: false, locked: false, prunable: true, missingPath: false, superseded: true, dirtyTracked: 0, untracked: 0 },
    { path: "missing", main: false, locked: false, prunable: false, missingPath: true, superseded: true, dirtyTracked: 0, untracked: 0 },
    { path: "locked-missing", main: false, locked: true, prunable: false, missingPath: true, superseded: true, dirtyTracked: 0, untracked: 0 },
  ];
  const classified = classifyStaleWorktrees(worktrees);
  assert.deepEqual(classified.prunable.map((wt) => wt.path).sort(), ["missing", "prunable"]);
  assert.deepEqual(classified.removable.map((wt) => wt.path), ["removable"]);
  assert.deepEqual(classified.dirtySuperseded.map((wt) => wt.path).sort(), ["dirty", "untracked"]);

  const all = [...classified.prunable, ...classified.removable, ...classified.dirtySuperseded];
  assert.equal(new Set(all).size, all.length, "classification categories must be disjoint");
  assert.equal(classified.removable.some((wt) => wt.main || wt.locked || wt.prunable || wt.missingPath), false);
  assert.equal(classifyStaleWorktrees(worktrees).removable.length, 1, "classification must be deterministic");
  assert.deepEqual(classifyStaleWorktrees(null), { prunable: [], removable: [], dirtySuperseded: [] });
  assert.deepEqual(classifyStaleWorktrees([]), { prunable: [], removable: [], dirtySuperseded: [] });
});

test("v1.3.5 worktreeReport parses prunable porcelain and detects merged, removable, and missing worktrees without probing missing paths", () => {
  const repo = tempGitRepo("overwatch-v135-worktree-");
  const branch = "feat/merged-" + path.basename(repo).slice(-6);
  const worktreePath = path.join(path.dirname(repo), path.basename(repo) + "-merged");
  try {
    git(repo, ["worktree", "add", "-b", branch, worktreePath]);
    fs.writeFileSync(path.join(worktreePath, "feature.txt"), "feature\n", "utf8");
    git(worktreePath, ["add", "feature.txt"]);
    git(worktreePath, ["commit", "-m", "feat: merged slice"]);
    git(repo, ["merge", "--ff-only", branch]);

    const merged = worktreeReport(repo);
    const mergedEntry = merged.worktrees.find((wt) => wt.branch === branch);
    assert.ok(mergedEntry, "the extra worktree must be reported");
    assert.equal(mergedEntry.main, false);
    assert.equal(mergedEntry.missingPath, false);
    assert.equal(mergedEntry.prunable, false);
    assert.equal(mergedEntry.merged, true);
    assert.equal(mergedEntry.superseded, true);
    assert.equal(mergedEntry.removable, true);
    assert.equal(merged.worktrees[0].removable, false, "the main worktree must never be removable");

    const mergedAudit = auditStaleWorktrees(repo);
    assert.equal(mergedAudit.status, "WARN");
    assert.equal(mergedAudit.removable.length, 1);
    assert.equal(mergedAudit.prunable.length, 0);
    assert.equal(mergedAudit.detail.includes("1 removable"), true);
    assert.equal(mergedAudit.detail.includes(path.sep), false, "the detail line must be path-free");

    fs.rmSync(worktreePath, RM_OPTS);
    const missing = worktreeReport(repo);
    const missingEntry = missing.worktrees.find((wt) => wt.branch === branch);
    assert.ok(missingEntry, "the deleted worktree must still be listed until pruned");
    assert.equal(missingEntry.prunable, true);
    assert.equal(missingEntry.missingPath, true);
    assert.equal(typeof missingEntry.prunableReason, "string");
    assert.equal(missingEntry.prunableReason.length > 0, true);
    assert.equal(missingEntry.removable, false);
    assert.equal(missingEntry.dirtyTracked, 0);
    assert.equal(missingEntry.untracked, 0);

    const missingAudit = auditStaleWorktrees(repo, { redactPaths: true });
    assert.equal(missingAudit.status, "WARN");
    assert.equal(missingAudit.prunable.length, 1);
    assert.equal(missingAudit.prunable[0].path, "<path>");
    assert.equal(missingAudit.prunable[0].prunableReason, "<reason>");
    assert.equal(missingAudit.detail.includes("1 prunable"), true);
    assertNoLocalPaths(JSON.stringify(missingAudit));
  } finally {
    try {
      git(repo, ["worktree", "prune"]);
    } catch {}
    fs.rmSync(repo, RM_OPTS);
    fs.rmSync(worktreePath, RM_OPTS);
  }
});

test("v1.3.5 runDoctor keeps WARN exit 0 by default and promotes only hardening findings to FAIL under strict", async () => {
  const repo = tempGitRepo("overwatch-v135-doctor-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const injected = {
      worktrees: [
        {
          path: "<injected-worktree>",
          branch: "feat/injected",
          main: false,
          locked: false,
          prunable: false,
          missingPath: false,
          superseded: true,
          dirtyTracked: 0,
          untracked: 0,
        },
      ],
    };

    const warn = await runDoctor({ repo, t3: T3_ABSENT, buildCacheEnv: {}, worktreeData: injected });
    for (const check of warn.checks) {
      assert.equal(typeof check.name, "string");
      assert.equal(["PASS", "WARN", "FAIL"].includes(check.status), true);
      assert.equal(typeof check.detail, "string");
      assert.equal(typeof check.durationMs, "number");
    }
    const stale = warn.checks.find((check) => check.name === "stale-worktrees");
    assert.equal(stale.status, "WARN");
    assert.equal(warn.status, "ok", "advisory hardening warnings must keep the default exit 0 shape");
    assert.equal(warn.failed.includes("stale-worktrees"), false);
    assert.equal(warn.warnings.includes("stale-worktrees"), true);
    assert.equal(warn.checks.find((check) => check.name === "cron-governance").status, "PASS");
    assert.equal(warn.checks.find((check) => check.name === "build-cache-env").status, "PASS");

    const strict = await runDoctor({ repo, t3: T3_ABSENT, buildCacheEnv: {}, worktreeData: injected, strict: true });
    assert.equal(strict.checks.find((check) => check.name === "stale-worktrees").status, "FAIL");
    assert.equal(strict.status, "failed");
    assert.equal(strict.failed.includes("stale-worktrees"), true);
    assert.equal(strict.warnings.includes("stale-worktrees"), false);

    // A deterministic build-cache finding follows the same advisory-to-strict promotion.
    const cacheWarn = await runDoctor({ repo, t3: T3_ABSENT, buildCacheEnv: { SCCACHE_DIR: "" }, worktreeData: { worktrees: [] } });
    assert.equal(cacheWarn.checks.find((check) => check.name === "build-cache-env").status, "WARN");
    assert.equal(cacheWarn.status, "ok");
    const cacheStrict = await runDoctor({ repo, t3: T3_ABSENT, buildCacheEnv: { SCCACHE_DIR: "" }, worktreeData: { worktrees: [] }, strict: true });
    assert.equal(cacheStrict.checks.find((check) => check.name === "build-cache-env").status, "FAIL");
    assert.equal(cacheStrict.status, "failed");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.5 doctor CLI keeps advisory exit 0, strict exit 1, and redacted JSON free of local paths", () => {
  const repo = tempGitRepo("overwatch-v135-cli-");
  const branch = "feat/cli-" + path.basename(repo).slice(-6);
  const worktreePath = path.join(path.dirname(repo), path.basename(repo) + "-cli");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    git(repo, ["worktree", "add", "-b", branch, worktreePath, "main"]);

    const warn = runOverwatch(["doctor", "--repo", repo, "--redact-paths", "--json"]);
    assert.equal(warn.status, 0, warn.stderr || warn.stdout);
    const warnPayload = JSON.parse(warn.stdout);
    assert.equal(warnPayload.checks.find((check) => check.name === "stale-worktrees").status, "WARN");
    assert.equal(warnPayload.warnings.includes("stale-worktrees"), true);
    assertNoLocalPaths(warn.stdout);

    const strict = runOverwatch(["doctor", "--repo", repo, "--redact-paths", "--strict", "--json"]);
    assert.equal(strict.status, 1);
    const strictPayload = JSON.parse(strict.stdout);
    assert.equal(strictPayload.checks.find((check) => check.name === "stale-worktrees").status, "FAIL");
    assert.equal(strictPayload.failed.includes("stale-worktrees"), true);
    assertNoLocalPaths(strict.stdout);
  } finally {
    try {
      git(repo, ["worktree", "remove", "--force", worktreePath]);
    } catch {}
    try {
      git(repo, ["worktree", "prune"]);
    } catch {}
    try {
      git(repo, ["branch", "-D", branch]);
    } catch {}
    fs.rmSync(repo, RM_OPTS);
    fs.rmSync(worktreePath, RM_OPTS);
  }
});

test("v1.3.5 doctor on the real agent-overwatch repository reports cron-governance PASS and leaks zero local paths", () => {
  const result = runOverwatch(["doctor", "--repo", PACKAGE_ROOT, "--redact-paths", "--json"]);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.checks.find((check) => check.name === "cron-governance").status, "PASS");
  assert.equal(payload.checks.find((check) => check.name === "cron-governance").detail, "0 findings");
  assertNoLocalPaths(result.stdout);
});

test("v1.3.5 CLI help documents --strict and all three hardening detectors", async () => {
  for (const token of ["doctor", "--strict", "cron-governance", "build-cache-env", "stale-worktrees"]) {
    assert.equal(OVERWATCH_HELP.includes(token), true, `OVERWATCH_HELP must document ${token}`);
  }
  const out = [];
  const err = [];
  const code = await runCli(["--help"], { out: (line) => out.push(line), err: (line) => err.push(line) });
  assert.equal(code, 0);
  const text = out.join("\n");
  for (const token of ["--strict", "cron-governance", "build-cache-env", "stale-worktrees"]) {
    assert.equal(text.includes(token), true, `doctor help must document ${token}`);
  }
  assert.equal(err.length, 0, err.join("\n"));
});

test("v1.3.5 release notes, docs index, CLI reference, upgrade guide, changelog, and metadata stay in sync", () => {
  const pkg = JSON.parse(read("package.json"));
  const shipVersion = pkg.version;
  const [shipMajor, shipMinor, shipPatch] = shipVersion.split(".").map((part) => Number.parseInt(part, 10));
  const atLeastV135 =
    shipMajor > 1 || (shipMajor === 1 && (shipMinor > 3 || (shipMinor === 3 && shipPatch >= 5)));
  assert.equal(atLeastV135, true, `package.json must stay at v1.3.5 or newer (got ${shipVersion})`);
  assert.equal(pkg.scripts.test.includes("tests/v135-doctor-hardening.test.mjs"), true);
  for (const suite of [
    "tests/tools.test.mjs",
    "tests/v131.test.mjs",
    "tests/properties.test.mjs",
    "tests/release.test.mjs",
    "tests/v133-lifecycle.test.mjs",
    "tests/v133-privacy-outline.test.mjs",
    "tests/v133-audit-config-cli.test.mjs",
    "tests/v133-docs-templates.test.mjs",
    "tests/v134-web-handoff.test.mjs",
    "tests/v135-doctor-hardening.test.mjs",
  ]) {
    assert.equal(pkg.scripts.test.includes(suite), true, `npm test must run ${suite}`);
  }

  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md", "examples/theo-t3-recommended/AGENTS.md"]) {
    assert.equal(read(rel).split("\n")[0], `<!-- overwatch:managed:start version="${shipVersion}" -->`, `${rel} must track the shipped managed-block version`);
  }

  const releaseRel = "docs/releases/v1.3.5.md";
  const release = read(releaseRel);
  assertAsciiLfHygiene(releaseRel, release);
  for (const heading of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(release.includes(heading), true, `${releaseRel} missing ${heading}`);
  }
  assert.equal(release.includes("2026-12-14"), true);
  assert.equal(release.includes("`v1.3.5`"), true);
  for (const token of ["cron-governance", "build-cache-env", "stale-worktrees", "--strict", "--redact-paths", "tests/v135-doctor-hardening.test.mjs"]) {
    assert.equal(release.includes(token), true, `${releaseRel} must cover ${token}`);
  }
  assert.equal(release.includes("C:\\"), false);
  assert.equal(release.includes("/Users/"), false);
  assert.equal(release.includes("/home/"), false);
  assert.equal(release.toLowerCase().includes("t3.codes"), false);

  assert.equal(read("docs/README.md").includes("- [Agent Overwatch v1.3.5 Release Notes](releases/v1.3.5.md)"), true);
  assert.equal(read("docs/README.md").includes("releases/v1.3.4.md"), true);
  assert.equal(read("README.md").includes(`releases/tag/v${shipVersion}`), true);
  assert.equal(read("README.md").includes(`git clone --branch v${shipVersion} `), true);
  assert.equal(read("README.md").includes(`verify-release.mjs --tag v${shipVersion}`), true);
  assert.equal(read("README.md").includes("docs/releases/v1.3.5.md"), true);

  const cliDoc = readCliReference();
  for (const token of ["cron-governance", "build-cache-env", "stale-worktrees", "doctor [--strict]", `--tag v${shipVersion}`, "### Payload, Compaction & Brief Caps\n"]) {
    assert.equal(cliDoc.includes(token), true, `CLI reference must document ${token}`);
  }

  const upgrade = read("docs/how-to/upgrade-prompts.md");
  for (const version of ["v1.3.5", "v1.3.4", "v1.3.3"]) {
    assert.equal(upgrade.includes(`## ${version} Upgrade Notes`), true, `upgrade-prompts.md must keep ${version} notes`);
  }

  const changelog = read("CHANGELOG.md");
  assert.equal(changelog.includes("## [1.3.5] - 2026-12-14"), true);
  assert.equal(changelog.includes("Full release notes: [`docs/releases/v1.3.5.md`](docs/releases/v1.3.5.md)"), true);
  assert.equal(changelog.includes(`[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v${shipVersion}...HEAD`), true);
  assert.equal(changelog.includes("[1.3.5]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.5"), true);

  const harnessConfig = JSON.parse(read(".agent-harness.json"));
  const standing = harnessConfig.standingPureDocs || [];
  const v135Index = standing.indexOf("docs/releases/v1.3.5.md");
  const v134Index = standing.indexOf("docs/releases/v1.3.4.md");
  assert.equal(v135Index >= 0, true, ".agent-harness.json must list the v1.3.5 release notes");
  assert.equal(v135Index, v134Index - 1, "the v1.3.5 release notes must sit directly above v1.3.4");

  const verifyRelease = read("scripts/verify-release.mjs");
  for (const token of ["cron-governance", "build-cache-env", "stale-worktrees"]) {
    assert.equal(verifyRelease.includes(token), true, `verify-release.mjs must require ${token} coverage`);
  }
});

test("v1.3.5 templates, examples, and cron prompts keep the 20-minute default and preserve operator words", () => {
  const prompt = generatePrompt("cron-supervisor");
  assert.equal(prompt.includes("Always-ON Single T3-Side Skeptical Supervisor"), true);
  assert.equal(prompt.includes("15m"), true);
  assert.equal(prompt.includes(`everyMs: ${DEFAULT_T3_CRON_INTERVAL_MS}`), true);
  assert.equal(prompt.includes("freshSession: true"), true);
  assert.equal(DEFAULT_T3_CRON_INTERVAL_MIN, 15);
  assert.equal(DEFAULT_T3_CRON_INTERVAL_MS, 900000);
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md", "examples/theo-t3-recommended/AGENTS.md"]) {
    const text = read(rel);
    assert.equal(text.includes("900000"), true, `${rel} must state the 15m supervisor default`);
    assert.equal(text.includes("freshSession: true"), true, `${rel} must keep the supervisor guardrail`);
  }
  const exampleAgents = read("examples/theo-t3-recommended/AGENTS.md");
  assert.equal(exampleAgents.includes("Always-ON 15m Single T3-Side Skeptical Supervisor"), true, "example AGENTS must name the Always-ON 15m Single T3-Side Skeptical Supervisor");
  assert.equal(exampleAgents.includes("everyMs: 900000"), true, "example AGENTS must state the 15m default");
  assert.equal(exampleAgents.includes("ALL_MILESTONES_VERIFIED_IDLE"), true, "example AGENTS must report ALL_MILESTONES_VERIFIED_IDLE");
  assert.equal(read("examples/theo-t3-recommended/SKILLS.md").includes("web-session-handoff"), true);

  const operatorWords = read("docs/reference/requirements/operator-words.md");
  const archiveDir = path.join(PACKAGE_ROOT, "docs", "reference", "requirements", "operator-words-archive");
  const allWords = [operatorWords, ...fs.readdirSync(archiveDir).filter((name) => name.endsWith(".md")).sort().map((name) => fs.readFileSync(path.join(archiveDir, name), "utf8"))].join("\n");
  for (const marker of ["P01", "P02", "P03", "P04", "P05", "P06", "P07"]) {
    assert.equal(allWords.includes(marker), true, `operator-words.md/archive must preserve ${marker}`);
  }
  assert.equal(allWords.includes("option b sounds good"), true, "operator-words.md/archive must preserve verbatim P07 text");
  assert.equal(operatorWords.includes("\r"), false, "operator-words.md must keep LF line endings");

  // P07 Option B: Split-by-Audit-Type verifier routing lives in the owning skills, release notes, and changelog; the slim template points to the verifier role skill.
  const slimT3 = read("harness/templates/AGENTS.t3.md");
  for (const token of ["overwatch-verifier", "edit: deny", "task-first L3", "milestone/release/UI"]) {
    assert.equal(slimT3.includes(token), true, `AGENTS.t3.md must point to verifier routing token "${token}"`);
  }
  for (const rel of ["docs/releases/v1.3.5.md", "CHANGELOG.md"]) {
    const text = readContent(rel);
    for (const token of [
      "Split-by-Audit-Type",
      "bulk tier",
      "Round-2+",
      "geometry",
      "visual/UI audits",
      "doc-alignment/Diataxis audits",
      "milestone/release code audits",
      "Read-Only high-reasoning tier auditor",
    ]) {
      assert.equal(text.includes(token), true, `${rel} must preserve historical Option B token "${token}"`);
    }
  }
  for (const rel of [
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
  ]) {
    const text = readContent(rel);
    for (const token of ["bulk tier", "Round-2+", "high-reasoning", "visual/UI", "Diataxis", "milestone/release", "read-only", "L3"]) {
      assert.equal(text.includes(token), true, `${rel} must cover generalized verifier routing token "${token}"`);
    }
  }
  const expectedSkillByKind = {
    "web-schedule": "supervisor-workflows",
    "orchestrator-goal": "overwatch-orchestrator",
    "adversarial-verifier": "overwatch-verifier",
  };
  for (const [kind, skill] of Object.entries(expectedSkillByKind)) {
    const text = generatePrompt(kind);
    assert.equal(text.includes(skill), true, `generatePrompt("${kind}") must invoke the owning skill "${skill}"`);
  }
  for (const token of ["bulk tier", "Round-2+", "high-reasoning", "visual/UI", "Diataxis", "milestone/release", "read-only", "L3"]) {
    assert.equal(readSkillBundle("orchestrator/skills/pc-dev-workspace/SKILL.md").includes(token), true, `pc-dev-workspace skill bundle must cover generalized routing token "${token}"`);
    assert.equal(readSkillBundle("orchestrator/skills/t3-code-agent/SKILL.md").includes(token), true, `t3-code-agent skill bundle must cover generalized routing token "${token}"`);
  }
  const agentsT3 = read("harness/templates/AGENTS.t3.md").toLowerCase();
  for (const forbidden of ["opencode", "antigravity", "inbox-watchdog"]) {
    assert.equal(agentsT3.includes(forbidden), false, `AGENTS.t3.md must stay free of "${forbidden}"`);
  }
});
