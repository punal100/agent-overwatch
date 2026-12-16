import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { initRepo } from "../installer/install.mjs";
import { T3_CORE_TOOL_FILES, TOOL_FILES, cleanGitEnv } from "../harness/tools/harness-config.mjs";
import { detectGitLockFiles } from "../harness/tools/fs-git-safety.mjs";
import { formatControlCoverageSummary } from "../harness/tools/control-plane.mjs";
import { writeLocalSyncReceipt } from "../harness/tools/drive-code-sync.mjs";
import {
  auditStaleWorktrees,
  collectWakeup,
  formatDoctor,
  formatWakeup,
  recordSessionState,
  runAudit,
  runCli,
  runDoctor,
  runExecFileAsync,
  writePromptBrief,
} from "../harness/tools/overwatch.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };

function git(cwd, args) {
  const res = spawnSync("git", args, {
    cwd,
    env: cleanGitEnv(),
    encoding: "utf8",
    windowsHide: true,
    shell: false,
  });
  if (res.error || res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${res.stderr || (res.error && res.error.message)}`);
  }
  return String(res.stdout || "").trim();
}

function makeTempGitRepo(prefix = "overwatch-p12-int-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "core.autocrlf", "false"]);
  git(dir, ["config", "user.name", "Test Bot"]);
  git(dir, ["config", "user.email", "test-bot@example.invalid"]);
  fs.writeFileSync(path.join(dir, "README.md"), "# Temp Project\n", "utf8");
  git(dir, ["add", "README.md"]);
  git(dir, ["commit", "-m", "chore: initial commit"]);
  return dir;
}

function runNode(scriptPath, args, { cwd = REPO_ROOT, env = process.env } = {}) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    env: cleanGitEnv(env),
    encoding: "utf8",
    windowsHide: true,
    shell: false,
  });
}

function assertNoLocalPaths(text, repoRoot) {
  const normalized = String(text || "");
  for (const sensitive of [repoRoot, os.homedir(), os.tmpdir()]) {
    if (!sensitive) continue;
    assert.equal(normalized.includes(sensitive), false, `Found unredacted path in output: ${sensitive}`);
    assert.equal(normalized.includes(sensitive.replace(/\\/g, "/")), false, `Found forward-slash path in output: ${sensitive}`);
  }
  assert.equal(/(?:[A-Za-z]:(?:\\\\|[\\/])[^\s"\\]|\/(?:Users|home)\/[^\s"]+)/m.test(normalized), false, `Found absolute local path in output:\n${normalized}`);
}

test("P12 integration: initRepo ships all 16 T3 core tools and standalone scripts/agent/overwatch.mjs runs cleanly", () => {
  assert.equal(TOOL_FILES.length, 18);
  assert.equal(T3_CORE_TOOL_FILES.length, 16);
  for (const helper of ["fs-git-safety.mjs", "control-plane.mjs", "cli-ux.mjs"]) {
    assert.equal(TOOL_FILES.includes(helper), true, `TOOL_FILES must include ${helper}`);
    assert.equal(T3_CORE_TOOL_FILES.includes(helper), true, `T3_CORE_TOOL_FILES must include ${helper}`);
  }

  const repo = makeTempGitRepo("overwatch-p12-standalone-");
  try {
    const res = initRepo({ targetDir: repo, cockpit: "t3" });
    assert.equal(res.dryRun, false);
    const installedOverwatch = path.join(repo, "scripts", "agent", "overwatch.mjs");
    assert.equal(fs.existsSync(installedOverwatch), true);
    for (const helper of ["fs-git-safety.mjs", "control-plane.mjs", "cli-ux.mjs"]) {
      assert.equal(fs.existsSync(path.join(repo, "scripts", "agent", helper)), true, `Installed repo must contain ${helper}`);
    }

    const docRun = runNode(installedOverwatch, ["doctor", "--repo", ".", "--min-free-gib", "0.01", "--redact-paths", "--json"], { cwd: repo });
    assert.equal(docRun.status, 0, docRun.stderr || docRun.stdout);
    const docPayload = JSON.parse(docRun.stdout);
    assert.equal(docPayload.status, "ok");
    assert.ok(docPayload.controlCoverage);
    assert.equal(docPayload.checks.some((c) => c.name === "git-locks" && c.status === "PASS"), true);
    assert.equal(docPayload.checks.some((c) => c.name === "config-keys" && c.status === "PASS"), true);
    assert.equal(docPayload.checks.some((c) => c.name === "git-hooks" && c.status === "PASS"), true);
    assertNoLocalPaths(docRun.stdout, repo);

    const auditRun = runNode(installedOverwatch, ["audit", "--repo", ".", "--stage", "all", "--json"], { cwd: repo });
    assert.equal(auditRun.status, 0, auditRun.stderr || auditRun.stdout);
    const auditPayload = JSON.parse(auditRun.stdout);
    assert.equal(auditPayload.ok, true);
    assert.ok(auditPayload.controlCoverage);

    const verifyRun = runNode(installedOverwatch, ["verify", "--repo", ".", "--min-free-gib", "0.01", "--skip-hooks", "--json"], { cwd: repo });
    assert.equal(verifyRun.status, 0, verifyRun.stderr || verifyRun.stdout);
    const verifyPayload = JSON.parse(verifyRun.stdout);
    assert.equal(verifyPayload.ok, true);
    assert.equal(verifyPayload.controlCoverage.evidenceGate.ok, true);

    const wakeupRun = runNode(installedOverwatch, ["wakeup", "--repo", ".", "--min-free-gib", "0.01", "--json"], { cwd: repo });
    assert.equal(wakeupRun.status, 0, wakeupRun.stderr || wakeupRun.stdout);
    const wakeupPayload = JSON.parse(wakeupRun.stdout);
    assert.equal(wakeupPayload.ok, true);

    const helpRun = runNode(installedOverwatch, ["session-record", "--help"], { cwd: repo });
    assert.equal(helpRun.status, 0, helpRun.stderr);
    assert.match(helpRun.stdout, /--record-failure/);
    assert.match(helpRun.stdout, /--state-signature/);
    assert.match(helpRun.stdout, /--checkpoint-sha/);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 integration: doctor and audit detect stale git locks, unknown config keys, and active git hooks", async () => {
  const repo = makeTempGitRepo("overwatch-p12-doctor-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });

    // 1. Stale .git/index.lock -> WARN default, FAIL under --strict, zero path leaks under --redact-paths
    const lockPath = path.join(repo, ".git", "index.lock");
    fs.writeFileSync(lockPath, "", "utf8");
    const oldTime = new Date(Date.now() - 20 * 60 * 1000);
    fs.utimesSync(lockPath, oldTime, oldTime);

    const lockWarn = await runDoctor({
      repo,
      minSystemFreeGiB: 0.01,
      redactPaths: true,
      gitLockOptions: { _isGitProcessRunning: () => false },
    });
    assert.equal(lockWarn.status, "ok");
    assert.equal(lockWarn.checks.find((c) => c.name === "git-locks").status, "WARN");
    assert.match(formatDoctor(lockWarn), /Control Coverage: hardEnforced=/);
    assertNoLocalPaths(JSON.stringify({ ...lockWarn, repo: "<repo>" }), repo);

    const lockStrict = await runDoctor({
      repo,
      minSystemFreeGiB: 0.01,
      strict: true,
      redactPaths: true,
      gitLockOptions: { _isGitProcessRunning: () => false },
    });
    assert.equal(lockStrict.status, "failed");
    assert.equal(lockStrict.checks.find((c) => c.name === "git-locks").status, "FAIL");
    fs.rmSync(lockPath, { force: true });

    // 2. Unknown config key typo -> WARN default, FAIL under --strict in both doctor and audit invariants
    const cfgPath = path.join(repo, ".agent-harness.json");
    const cfgRaw = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfgRaw.cockpt = "t3";
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfgRaw, null, 2)}\n`, "utf8");

    const cfgWarn = await runDoctor({ repo, minSystemFreeGiB: 0.01, redactPaths: true });
    const cfgWarnCheck = cfgWarn.checks.find((c) => c.name === "config-keys");
    assert.equal(cfgWarnCheck.status, "WARN");
    assert.match(cfgWarnCheck.detail, /cockpt/);
    assert.match(cfgWarnCheck.detail, /did you mean "cockpit"\?/);

    const cfgStrict = await runDoctor({ repo, minSystemFreeGiB: 0.01, strict: true, redactPaths: true });
    assert.equal(cfgStrict.checks.find((c) => c.name === "config-keys").status, "FAIL");
    assert.equal(cfgStrict.status, "failed");

    const invWarn = await runAudit({ repo, stage: "invariants" });
    assert.equal(invWarn.ok, true);
    assert.equal(invWarn.stages[0].status, "WARN");
    assert.equal(invWarn.stages[0].metrics.unknownConfigKeys, 1);
    assert.match(invWarn.stages[0].detail, /10\/11 invariants verified/);

    const invStrict = await runAudit({ repo, stage: "invariants", strict: true });
    assert.equal(invStrict.ok, false);
    assert.equal(invStrict.stages[0].status, "FAIL");

    // 3. Active git hook -> PASS & controlCoverage.gitHooks.status === "enforced"
    delete cfgRaw.cockpt;
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfgRaw, null, 2)}\n`, "utf8");
    const hookPath = path.join(repo, ".git", "hooks", "pre-commit");
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.writeFileSync(hookPath, "#!/bin/sh\nexit 0\n", { encoding: "utf8", mode: 0o755 });
    const hookDoc = await runDoctor({ repo, minSystemFreeGiB: 0.01, redactPaths: true });
    assert.equal(hookDoc.checks.find((c) => c.name === "git-hooks").status, "PASS");
    assert.equal(hookDoc.controlCoverage.gitHooks.status, "enforced");

    // 4. R2 A-P2-5: detectGitLockFiles resolves owning repo from subdirectory
    const subDir = path.join(repo, "scripts", "agent");
    const subLocks = detectGitLockFiles(subDir, { _isGitProcessRunning: () => false });
    assert.equal(subLocks.ok, true);
    assert.equal(subLocks.hasLocks, false);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 integration: auditStaleWorktrees never recommends git worktree remove for dirty-only worktrees", () => {
  const dirtyOnly = auditStaleWorktrees(REPO_ROOT, {
    redactPaths: true,
    worktreeData: {
      worktrees: [
        { path: "/repo", main: true, superseded: false, dirtyTracked: 0, untracked: 0 },
        { path: "/repo-wt", main: false, superseded: true, dirtyTracked: 2, untracked: 1, prunable: false, missingPath: false, locked: false },
      ],
    },
  });
  assert.equal(dirtyOnly.status, "WARN");
  assert.equal(dirtyOnly.dirtySuperseded.length, 1);
  assert.equal(dirtyOnly.detail.includes("git worktree remove"), false);
  assert.match(dirtyOnly.detail, /commit or stash before removal/);

  const removableCase = auditStaleWorktrees(REPO_ROOT, {
    redactPaths: true,
    worktreeData: {
      worktrees: [
        { path: "/repo", main: true, superseded: false, dirtyTracked: 0, untracked: 0 },
        { path: "/repo-wt2", main: false, superseded: true, dirtyTracked: 0, untracked: 0, prunable: false, missingPath: false, locked: false },
      ],
    },
  });
  assert.equal(removableCase.removable.length, 1);
  assert.match(removableCase.detail, /git worktree remove/);
});

test("P12 integration: auditStaleWorktrees fails closed for failed-status and bare worktrees (R2A2-P2-1)", () => {
  const failedStatus = auditStaleWorktrees(REPO_ROOT, {
    redactPaths: true,
    worktreeData: {
      worktrees: [
        { path: "/repo", main: true, superseded: false, dirtyTracked: 0, untracked: 0 },
        {
          path: "/repo-failed-status",
          main: false,
          superseded: true,
          dirtyTracked: 0,
          untracked: 0,
          clean: false,
          removable: false,
          safetyCategory: "dirty-worktree",
          prunable: false,
          missingPath: false,
          locked: false,
        },
      ],
    },
  });
  assert.equal(failedStatus.removable.length, 0);
  assert.equal(failedStatus.prunable.length, 0);
  assert.equal(failedStatus.dirtySuperseded.length, 1);
  assert.equal(failedStatus.detail.includes("git worktree remove"), false);

  const bareWithLegacyFlags = auditStaleWorktrees(REPO_ROOT, {
    redactPaths: true,
    worktreeData: {
      worktrees: [
        { path: "/repo", main: true, superseded: false, dirtyTracked: 0, untracked: 0 },
        {
          path: "/repo-bare",
          main: false,
          bare: true,
          superseded: true,
          dirtyTracked: 0,
          untracked: 0,
          clean: true,
          removable: true,
          prunable: false,
          missingPath: false,
          locked: false,
        },
      ],
    },
  });
  assert.equal(bareWithLegacyFlags.removable.length, 0);
  assert.equal(bareWithLegacyFlags.prunable.length, 0);

  const bareMinimal = auditStaleWorktrees(REPO_ROOT, {
    redactPaths: true,
    worktreeData: {
      worktrees: [
        { path: "/repo", main: true, superseded: false, dirtyTracked: 0, untracked: 0 },
        { path: "/repo-bare-minimal", main: false, bare: true, superseded: true },
        { path: "/repo-bare-prunable", main: false, bare: true, prunable: true, superseded: true, clean: false },
      ],
    },
  });
  assert.equal(bareMinimal.removable.length, 0);
  assert.equal(bareMinimal.prunable.length, 0);
  assert.equal(bareMinimal.dirtySuperseded.length, 0);
});

test("P12 integration: runExecFileAsync populates timedOut on a real timed-out child process (R2A2-P2-2)", async () => {
  const startedAt = Date.now();
  const timedOutRes = await runExecFileAsync(process.execPath, ["-e", "setTimeout(() => {}, 10000)"], { timeout: 150 });
  assert.equal(timedOutRes.ok, false);
  assert.equal(timedOutRes.timedOut, true);
  assert.ok(Date.now() - startedAt < 5000, "timed-out child process must be killed promptly");
  assert.equal(typeof timedOutRes.stdout, "string");
  assert.equal(typeof timedOutRes.stderr, "string");

  const okRes = await runExecFileAsync(process.execPath, ["-e", "process.stdout.write('ok')"], { timeout: 5000 });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.timedOut, false);
  assert.equal(okRes.stdout, "ok");
});

test("P12 integration: session-record and wakeup enforce MAST thrash, checkpoint SHA, and state oscillation gates", async () => {
  const repo = makeTempGitRepo("overwatch-p12-mast-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const headSha = git(repo, ["rev-parse", "HEAD"]);

    // Legacy record stays backward compatible (no thrash keys, zero thrash warnings)
    const legacy = recordSessionState({ repo, session: { runCount: "1", itemCount: "10" } });
    assert.equal(Object.prototype.hasOwnProperty.call(legacy.state, "consecutiveFailures"), false);
    const legacyWake = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(legacyWake.warnings.includes("THRASH_TWO_STRIKE"), false);
    assert.equal(legacyWake.warnings.includes("STATE_OSCILLATION_LOOP"), false);
    assert.equal(legacyWake.warnings.includes("CHECKPOINT_SHA_UNRESOLVED"), false);

    // R2 A-P1-1: 10-char core.abbrev receipt head must match 7-char gitReportAsync head without false DRIVE_CODE_STALE_HEAD
    writeLocalSyncReceipt(repo, {
      schemaVersion: 1,
      syncedAt: new Date().toISOString(),
      head: headSha.slice(0, 10),
      branch: "main",
      dirty: false,
      mode: "copy",
      remote: "remote:Projects/Test/code",
      files: 1,
      bytes: 10,
      skipped: 0,
      skippedByReason: {},
      manifestSha256: "0".repeat(64),
    });
    const receiptWake = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(receiptWake.warnings.includes("DRIVE_CODE_STALE_HEAD"), false, "10-char receipt SHA must match 7-char head prefix");
    assert.equal(receiptWake.drive.receipt.stale, false);

    // Two consecutive failures with same error signature -> THRASH_TWO_STRIKE
    assert.equal(
      await runCli(["session-record", "--repo", repo, "--record-failure", "--error-signature", "ERR_COMPILE_42", "--json"], { out: () => {}, err: () => {} }),
      0,
    );
    assert.equal(
      await runCli(["session-record", "--repo", repo, "--record-failure", "--error-signature", "ERR_COMPILE_42", "--json"], { out: () => {}, err: () => {} }),
      0,
    );
    const thrashWake = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(thrashWake.sessionHealth.warnings.includes("THRASH_TWO_STRIKE"), true);
    assert.equal(thrashWake.warnings.includes("THRASH_TWO_STRIKE"), true);
    assert.match(formatWakeup(thrashWake), /THRASH_TWO_STRIKE/);

    // Reset failures clears THRASH_TWO_STRIKE
    assert.equal(
      await runCli(["session-record", "--repo", repo, "--reset-failures", "--json"], { out: () => {}, err: () => {} }),
      0,
    );
    const resetWake = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(resetWake.warnings.includes("THRASH_TWO_STRIKE"), false);

    // Unresolved checkpoint SHA -> CHECKPOINT_SHA_UNRESOLVED; real HEAD resolves cleanly
    assert.equal(
      await runCli(["session-record", "--repo", repo, "--checkpoint-sha", "deadbeef1234", "--json"], { out: () => {}, err: () => {} }),
      0,
    );
    const badShaWake = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(badShaWake.warnings.includes("CHECKPOINT_SHA_UNRESOLVED"), true);

    assert.equal(
      await runCli(["session-record", "--repo", repo, "--checkpoint-sha", headSha, "--json"], { out: () => {}, err: () => {} }),
      0,
    );
    const goodShaWake = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(goodShaWake.warnings.includes("CHECKPOINT_SHA_UNRESOLVED"), false);

    // Repeated state signature without HEAD progress -> STATE_OSCILLATION_LOOP
    assert.equal(
      await runCli(["session-record", "--repo", repo, "--state-signature", "edit:noop-loop", "--head-sha", headSha, "--json"], { out: () => {}, err: () => {} }),
      0,
    );
    assert.equal(
      await runCli(["session-record", "--repo", repo, "--state-signature", "edit:noop-loop", "--head-sha", headSha, "--json"], { out: () => {}, err: () => {} }),
      0,
    );
    const oscWake = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(oscWake.warnings.includes("STATE_OSCILLATION_LOOP"), true);
    assert.match(formatWakeup(oscWake), /STATE_OSCILLATION_LOOP/);

    // Conflicting flags fail closed with exit 1 (R2 A-P2-2)
    for (const conflictArgs of [
      ["--reset-failures", "--record-failure"],
      ["--reset-failures", "--consecutive-failures", "2"],
      ["--reset-failures", "--error-signature", "ERR_X"],
      ["--record-failure", "--consecutive-failures", "2"],
    ]) {
      const errs = [];
      const conflictCode = await runCli(
        ["session-record", "--repo", repo, ...conflictArgs, "--json"],
        { out: () => {}, err: (line) => errs.push(line) },
      );
      assert.equal(conflictCode, 1, `Expected conflict error for ${conflictArgs.join(" ")}`);
      assert.match(errs.join("\n"), /SESSION_INVALID_ARGS/);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 integration: writePromptBrief rejects reserved devices, ADS, whitespace/control chars, and drive-relative/UNC forms", () => {
  const repo = makeTempGitRepo("overwatch-p12-brief-");
  try {
    const badPaths = [
      ".cache/briefs/CON.md",
      ".cache/briefs/NUL.txt",
      ".cache/briefs/brief.md:stream",
      ".cache/briefs/bad.",
      ".cache/briefs/brief.md ",
      " .cache/briefs/brief.md",
      ".cache/briefs/brief.md\n",
      "\t.cache/briefs/brief.md",
      ...(process.platform === "win32"
        ? ["C:brief.md"]
        : [["\\\\server", "share", "brief.md"].join("\\"), ["C:", "temp", "brief.md"].join("\\")]),
    ];
    for (const badPath of badPaths) {
      assert.throws(
        () => writePromptBrief({ kind: "worker-slice", repo, briefOut: badPath }),
        (err) => err && err.code === "PROMPT_INVALID_ARGS",
        `Expected PROMPT_INVALID_ARGS for ${JSON.stringify(badPath)}`,
      );
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 integration: overwatch.mjs UX features, R2 parity (--yes, --, help, status), and crisp 1-sentence skill frontmatter", async () => {
  const globalOut = [];
  assert.equal(await runCli(["--help"], { out: (l) => globalOut.push(l), err: () => {} }), 0);
  const globalText = globalOut.join("\n");
  assert.match(globalText, /What do you want to do\?/);
  assert.ok(globalText.indexOf("What do you want to do?") < globalText.indexOf("Everyday Commands:"));

  const subOut = [];
  assert.equal(await runCli(["doctor", "--help"], { out: (l) => subOut.push(l), err: () => {} }), 0);
  const subText = subOut.join("\n");
  assert.match(subText, /Purpose:/);
  assert.match(subText, /Usage: node scripts\/agent\/overwatch\.mjs doctor \[--repo\|--target <dir>\] \[--min-free-gib <N>\] \[--redact-paths\] \[--strict\] \[--json\]/);
  assert.match(subText, /Exit codes:/);

  // R2 B-P1-4 / B-P1-5 / B-P2-6 parity checks
  const yesDry = runNode(OVERWATCH_BIN, ["init", "--repo", REPO_ROOT, "--dry-run", "--yes"]);
  assert.equal(yesDry.status, 0, yesDry.stderr || yesDry.stdout);

  const dashDash = runNode(OVERWATCH_BIN, ["--", "--help"]);
  assert.equal(dashDash.status, 1);
  assert.equal(dashDash.stderr.includes("Did you mean"), false, `Unexpected suggestion: ${dashDash.stderr}`);

  const docDashDash = runNode(OVERWATCH_BIN, ["doctor", "--", "--help"]);
  assert.equal(docDashDash.status, 1);
  assert.equal(docDashDash.stderr.includes("Did you mean"), false, `Unexpected suggestion: ${docDashDash.stderr}`);

  const statusHelp = runNode(OVERWATCH_BIN, ["status", "--help"]);
  assert.equal(statusHelp.status, 0, statusHelp.stderr);
  assert.match(statusHelp.stdout, /Agent Overwatch status \(alias for doctor\)/);

  const helpDoctor = runNode(OVERWATCH_BIN, ["help", "doctor"]);
  assert.equal(helpDoctor.status, 0, helpDoctor.stderr);
  assert.match(helpDoctor.stdout, /Usage: node scripts\/agent\/overwatch\.mjs doctor/);

  const helpProto = runNode(OVERWATCH_BIN, ["help", "__proto__"]);
  assert.equal(helpProto.status, 1);

  // R2 A-P2-6: formatControlCoverageSummary must not duplicate MISSING_VERIFICATION_EVIDENCE prefix
  const formattedGap = formatControlCoverageSummary({
    ok: false,
    hardEnforcedGates: [],
    advisoryMarkdownRules: [],
    evidenceGate: {
      ok: false,
      code: "MISSING_VERIFICATION_EVIDENCE",
      message: "MISSING_VERIFICATION_EVIDENCE: zero executable checks ran",
    },
    unknownConfigKeys: { ok: true, unknownKeys: [] },
  });
  assert.equal(formattedGap.includes("MISSING_VERIFICATION_EVIDENCE: MISSING_VERIFICATION_EVIDENCE:"), false);

  // R2 B-P1-1: all 6 SKILL.md frontmatter descriptions must be crisp 1-sentence (< 260 chars)
  const skillsDir = path.join(REPO_ROOT, "orchestrator", "skills");
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const rawSkill = fs.readFileSync(path.join(skillsDir, entry.name, "SKILL.md"), "utf8");
    const descLine = rawSkill.split(/\r?\n/).find((line) => line.startsWith("description:"));
    assert.ok(descLine, `Missing description in ${entry.name}/SKILL.md`);
    const desc = descLine.slice("description:".length).trim();
    assert.equal(desc.length < 260, true, `${entry.name}/SKILL.md description too long (${desc.length} chars)`);
    assert.equal(desc.split(/\.\s+/).length, 1, `${entry.name}/SKILL.md description must be 1 sentence`);
  }

  const badCmd = runNode(OVERWATCH_BIN, ["doctr"]);
  assert.equal(badCmd.status, 1);
  assert.match(badCmd.stderr, /Did you mean `doctor`\?/);

  const badFlag = runNode(OVERWATCH_BIN, ["doctor", "--strct"]);
  assert.equal(badFlag.status, 1);
  assert.match(badFlag.stderr, /Did you mean `--strict`\?/);

  const noColorHelp = runNode(OVERWATCH_BIN, ["--help", "--no-color"]);
  assert.equal(noColorHelp.status, 0);
  assert.equal(/\x1b\[/.test(noColorHelp.stdout), false);

  // Real EPIPE test: destroy stdout reader early and verify clean exit 0 without EPIPE stack trace
  const epipeResult = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [OVERWATCH_BIN, "--help"], {
      cwd: REPO_ROOT,
      env: cleanGitEnv(),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdout.on("error", () => {});
    child.stdout.once("data", () => {
      child.stdout.destroy();
    });
    child.on("error", reject);
    child.on("close", (code, signal) => resolve({ code, signal, stderr }));
  });
  assert.equal(epipeResult.code, 0, `Expected clean exit 0 on EPIPE, got code=${epipeResult.code}, stderr=${epipeResult.stderr}`);
  assert.equal(/EPIPE|ERR_STREAM_DESTROYED|Error:/i.test(epipeResult.stderr), false, `Unexpected stderr on EPIPE: ${epipeResult.stderr}`);
});
