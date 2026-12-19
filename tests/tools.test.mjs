import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { installOverwatch } from "../installer/install.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";
import { queryRequirements } from "../harness/tools/query-reqs.mjs";
import { outlineFile, checkUiTokenHygiene } from "../harness/tools/code-outline.mjs";
import { recordPrompt, sanitizePromptText, analyzePromptText } from "../harness/tools/record-prompt.mjs";
import { auditDocs, detectLineEncodingCorruption } from "../harness/tools/audit-guard.mjs";
import { scanTextForPrivacy, isPlaceholderPath } from "../harness/tools/privacy-scan.mjs";
import {
  parseModelRef,
  modelsEqual,
  classifyPermission,
  choosePermissionReplyKey,
  chooseDedupKeepers,
  tokenPressure,
  normalizeDir,
  assertSpawnDir,
  buildScope,
  isScopedDir,
  evaluatePermissionDwell,
  permissionDwellMs,
  permissionDwellPath,
  readPermissionDwell,
  writePermissionDwell,
  createClient,
  CliOpenCodeClient,
  OpenCodeClient,
  ApiError,
  isTransportFallbackEligible,
  isOpenCodeWindowsShim,
  cmdSpawn,
  HELP as OPENCODE_HELP,
  DEFAULT_PERMISSION_DWELL_SEC,
} from "../harness/tools/opencode-ctl.mjs";
import {
  DEFAULT_HARNESS_CONFIG,
  loadHarnessConfig,
  validateHarnessConfig,
  HarnessConfigError,
  launchLease,
  TOOL_FILES,
} from "../harness/tools/harness-config.mjs";
import {
  resolveT3Bin,
  probeT3,
  countThreads,
  modelsMatch,
  assertCleanWorktree,
  assertT3Project,
  runT3Cli,
  T3Error,
  T3_STATUS,
} from "../harness/tools/t3-ctl.mjs";
import {
  planSwarm,
  parseSwarmArgs,
  runSwarmCli,
  SwarmPlanError,
} from "../harness/tools/swarm-plan.mjs";
import {
  classifyTrackedFile,
  collectWhitelist,
  evaluateGuards,
  validateRemote,
  buildRcloneArgs,
  buildChildEnv,
  listRcloneConfigs,
  acquireSyncLock,
  inspectSyncLock,
  releaseSyncLock,
} from "../harness/tools/drive-code-sync.mjs";
import { worktreeReport, inspectAntigravity, parseTranscriptTail, driveIndexReport, redactValue, collectWakeup, runDoctor, formatWakeup } from "../harness/tools/overwatch.mjs";
import {
  scanInbox,
  scanInboxDetailed,
  scanStaging,
  collectHealth,
  inspectWatchLock,
  draftPacketAtomically,
  sendStagedPacket,
  recallQueuedPacket,
  stagePacketAtomically,
  writeHandoffAtomically,
  acquireWatchLock,
  touchWatchLock,
  releaseWatchLock,
  waitForInboxOrHealth,
  parseWatchdogArgs,
} from "../harness/tools/inbox-watchdog.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readSkillBundle(rel) {
  const skillPath = path.join(REPO_ROOT, rel);
  const refsDir = path.join(path.dirname(skillPath), "references");
  const parts = [fs.readFileSync(skillPath, "utf8")];
  if (fs.existsSync(refsDir)) {
    for (const entry of fs.readdirSync(refsDir).sort()) {
      if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(refsDir, entry), "utf8"));
    }
  }
  return parts.join("\n");
}

test("repository self-audit passes with 0 broken links, 0 personal/path leaks, and 0 '?' / HTML-alt / mojibake corruptions", () => {
  const res = auditDocs(REPO_ROOT);
  assert.ok(res.docsCount >= 16, `expected >= 16 markdown docs, found ${res.docsCount}`);
  assert.deepEqual(res.brokenLinks, []);
  assert.deepEqual(res.leaks, []);
  assert.deepEqual(res.encodingIssues, []);

  assert.ok(detectLineEncodingCorruption("????????????"));
  assert.ok(detectLineEncodingCorruption("Subagents: 2?4 parallel scouts"));
  assert.ok(detectLineEncodingCorruption("## [1.0.0] ? 2026-12-11"));
  assert.ok(detectLineEncodingCorruption('<img alt="Node >= 20" src="https://example.com/badge">'));
  assert.equal(detectLineEncodingCorruption('<img alt="Node 20+" src="https://example.com/badge">'), null);
  assert.equal(detectLineEncodingCorruption("[![Tests](https://example.com/badge?branch=main)](LICENSE)"), null);
  assert.equal(detectLineEncodingCorruption("Subagents: 2\u20134 parallel scouts \u2014 verified"), null);

  const toolsDir = path.join(REPO_ROOT, "harness", "tools");
  for (const fn of fs.readdirSync(toolsDir)) {
    if (!fn.endsWith(".mjs")) continue;
    const src = fs.readFileSync(path.join(toolsDir, fn), "utf8");
    assert.equal(/[^\x00-\x7F]/.test(src), false, `${fn} must stay pure 7-bit ASCII (use \\uXXXX escapes)`);
    assert.equal(/[A-Z]:\\(?:Users|Projects)\\/i.test(src), false, `${fn} must not hardcode local Windows paths`);
    assert.equal(/\bDESKTOP-[A-Z0-9]{4,}\b/.test(src), false, `${fn} must not hardcode local hostnames`);
  }
});

test("queryRequirements ranks Rank-1 operator-words.md ahead of Rank-2..5 documents", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-query-"));
  try {
    installOverwatch({ targetDir: tmp, harness: "generic", withDocs: true });
    recordPrompt({ kind: "operator", text: "Thin-Coordinator delegation stays mandatory.", repoRoot: tmp });
    const hits = queryRequirements(["Thin-Coordinator"], { repoRoot: tmp });
    assert.ok(hits.length >= 1);
    assert.equal(hits[0].rank, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("code-outline supports TypeScript, Go, Rust, C++, Python, and configurable CSS UI token checks", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-outline-"));
  try {
    fs.writeFileSync(
      path.join(tmp, ".agent-harness.json"),
      JSON.stringify({ uiTokensFile: "styles/tokens.css", uiScanDirs: ["ui"], minUiFontPx: 12 }),
      "utf8",
    );
    fs.mkdirSync(path.join(tmp, "styles"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "ui"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "styles", "tokens.css"), ":root {\n  --bg-surface: #111827;\n}\n", "utf8");
    fs.writeFileSync(path.join(tmp, "ui", "card.css"), ".card { color: var(--bg-surface); font-size: 14px; }\n", "utf8");
    fs.writeFileSync(path.join(tmp, "worker.go"), "package main\ntype Pool struct{}\nfunc RunPool() {}\n", "utf8");
    fs.writeFileSync(path.join(tmp, "engine.rs"), "pub struct Engine {}\npub async fn start_engine() {}\n", "utf8");

    assert.equal(outlineFile("worker.go", tmp).symbols.length, 2);
    assert.equal(outlineFile("engine.rs", tmp).symbols.length, 2);

    const tokClean = checkUiTokenHygiene(tmp);
    assert.equal(tokClean.tokenCount, 1);
    assert.deepEqual(tokClean.rawHex, []);
    assert.deepEqual(tokClean.smallFonts, []);

    fs.writeFileSync(path.join(tmp, "ui", "bad.css"), ".bad { color: #ff00aa; font-size: 10px; }\n", "utf8");
    const tokBad = checkUiTokenHygiene(tmp);
    assert.equal(tokBad.rawHex.length, 1);
    assert.equal(tokBad.smallFonts.length, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("inbox-watchdog rejects traversal/hidden slugs, validates CLI args, enforces atomic lockfile, wakes on stage, and bounds HANDOFF.md", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-watchdog-"));
  try {
    assert.throws(() => stagePacketAtomically({ repoRoot: tmp, slug: "..", content: "escape" }), /Invalid packet slug/);
    assert.throws(() => stagePacketAtomically({ repoRoot: tmp, slug: ".", content: "escape" }), /Invalid packet slug/);
    assert.throws(() => stagePacketAtomically({ repoRoot: tmp, slug: ".hidden", content: "invisible" }), /Invalid packet slug/);
    assert.throws(() => stagePacketAtomically({ repoRoot: tmp, slug: "a..b", content: "traversal" }), /Invalid packet slug/);
    assert.throws(() => parseWatchdogArgs(["--unknown"]), /Unknown option/);
    assert.throws(() => parseWatchdogArgs(["--timeout-sec", "abc"]), /Invalid --timeout-sec/);

    const partialDir = path.join(tmp, "_handoff", "inbox", "2026-12-11-01-partial");
    fs.mkdirSync(partialDir, { recursive: true });
    fs.writeFileSync(path.join(partialDir, ".PROMPT.md.123.tmp"), "incomplete", "utf8");
    assert.deepEqual(scanInbox(tmp), []);

    const lock = acquireWatchLock(tmp);
    assert.equal(lock.acquired, true);
    touchWatchLock(lock.lockPath);
    const parsedLock = JSON.parse(fs.readFileSync(lock.lockPath, "utf8"));
    assert.equal(parsedLock.pid, process.pid);

    fs.writeFileSync(
      lock.lockPath,
      JSON.stringify({ pid: process.ppid, startedAt: new Date().toISOString(), heartbeatMs: Date.now() }),
      "utf8",
    );
    const dup = await waitForInboxOrHealth({ repoRoot: tmp, timeoutSec: 1, pollMs: 40, minSystemFreeGiB: 0.01 });
    assert.equal(dup.status, "already_running");

    fs.writeFileSync(
      lock.lockPath,
      JSON.stringify({ pid: process.ppid, startedAt: "2020-01-01T00:00:00Z", heartbeatMs: Date.now() - 600000 }),
      "utf8",
    );
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 70);
    const aborted = await waitForInboxOrHealth({
      repoRoot: tmp,
      timeoutSec: 5,
      pollMs: 40,
      minSystemFreeGiB: 0.01,
      maxStaleMs: 1000,
      signal: ac.signal,
    });
    assert.equal(aborted.status, "aborted");
    assert.equal(fs.existsSync(lock.lockPath), false, "abort must clean up lockfile");

    setTimeout(() => {
      stagePacketAtomically({ repoRoot: tmp, slug: "2026-12-11-02-task", content: "# Prompt\nRun checks", immediate: true });
    }, 60);
    const woke = await waitForInboxOrHealth({ repoRoot: tmp, timeoutSec: 3, pollMs: 40, minSystemFreeGiB: 0.01 });
    assert.equal(woke.status, "wakeup");
    assert.equal(woke.reason, "inbox_ready");
    assert.equal(woke.packets[0].id, "2026-12-11-02-task");

    const ho = writeHandoffAtomically({ repoRoot: tmp, content: "# Handoff\n- HEAD: abc1234\n- Next: STEP-2", maxLines: 10 });
    assert.equal(ho.lines, 3);
    assert.throws(() => writeHandoffAtomically({ repoRoot: tmp, content: Array(25).fill("line").join("\n"), maxLines: 10 }));
    releaseWatchLock(lock.lockPath);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("inbox-watchdog enforces 30s settle queue, ignores _staging/, and supports draft -> send -> recall -> immediate lifecycle", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-staging-"));
  try {
    // CLI arg parsing for new flags
    const parsedDraft = parseWatchdogArgs(["--draft", "2026-12-12-01-feat", "--text", "# Goal"]);
    assert.equal(parsedDraft.mode, "draft");
    assert.equal(parsedDraft.slug, "2026-12-12-01-feat");
    const parsedSend = parseWatchdogArgs(["--send", "2026-12-12-01-feat", "--immediate", "--min-age-sec", "0"]);
    assert.equal(parsedSend.mode, "send");
    assert.equal(parsedSend.immediate, true);
    assert.equal(parsedSend.minAgeSec, 0);
    const parsedRecall = parseWatchdogArgs(["--recall", "2026-12-12-01-feat"]);
    assert.equal(parsedRecall.mode, "recall");
    assert.throws(() => parseWatchdogArgs(["--min-age-sec", "-5"]), /Invalid --min-age-sec/);

    // 1. Draft in _handoff/inbox/_staging/ is ignored by scanInbox and visible in scanStaging
    const drafted = draftPacketAtomically({
      repoRoot: tmp,
      slug: "2026-12-12-01-feat",
      content: "# Prompt\nImplement feature cleanly",
    });
    assert.equal(drafted.stagingDir, "_handoff/inbox/_staging/2026-12-12-01-feat");
    assert.deepEqual(scanInbox(tmp), []);
    assert.equal(scanStaging(tmp).length, 1);
    assert.equal(scanStaging(tmp)[0].id, "2026-12-12-01-feat");

    // Companion refs/ file inside staging is allowed; .tmp file blocks --send
    const refsDir = path.join(tmp, "_handoff", "inbox", "_staging", "2026-12-12-01-feat", "refs");
    fs.mkdirSync(refsDir, { recursive: true });
    fs.writeFileSync(path.join(refsDir, "spec.txt"), "reference context\n", "utf8");
    const tmpScratch = path.join(refsDir, "upload.part");
    fs.writeFileSync(tmpScratch, "partial", "utf8");
    assert.throws(() => sendStagedPacket({ repoRoot: tmp, slug: "2026-12-12-01-feat" }), /temporary files/);
    fs.unlinkSync(tmpScratch);

    // 2. --send moves atomically to _handoff/inbox/ and honors default 30s settle queue
    const sent = sendStagedPacket({ repoRoot: tmp, slug: "2026-12-12-01-feat" });
    assert.equal(sent.minAgeSec, 30);
    assert.equal(sent.immediate, false);
    assert.equal(scanStaging(tmp).length, 0);

    const immediateScan = scanInboxDetailed(tmp);
    assert.equal(immediateScan.ready.length, 0, "freshly sent packet must wait for 30s settle gate by default");
    assert.equal(immediateScan.settling.length, 1);
    assert.equal(immediateScan.settling[0].id, "2026-12-12-01-feat");
    assert.equal(immediateScan.settling[0].reason, "settling");
    assert.ok(immediateScan.settling[0].readyInSec >= 25 && immediateScan.settling[0].readyInSec <= 30);
    assert.equal(immediateScan.settling[0].fileCount, 2, "must count PROMPT.md + refs/spec.txt");

    // Simulated future clock past 30s makes packet ready
    const after31s = scanInboxDetailed(tmp, { nowMs: Date.now() + 31000 });
    assert.equal(after31s.ready.length, 1);
    assert.equal(after31s.ready[0].id, "2026-12-12-01-feat");
    assert.equal(after31s.settling.length, 0);

    // 3. --recall moves unconsumed packet back to _staging/ during grace window
    const recalled = recallQueuedPacket({ repoRoot: tmp, slug: "2026-12-12-01-feat" });
    assert.equal(recalled.stagingDir, "_handoff/inbox/_staging/2026-12-12-01-feat");
    assert.equal(scanInboxDetailed(tmp).settling.length, 0);
    assert.equal(scanStaging(tmp).length, 1);
    assert.equal(
      fs.existsSync(path.join(tmp, "_handoff", "inbox", "_staging", "2026-12-12-01-feat", ".ready.json")),
      false,
      "recall must remove .ready.json manifest",
    );

    // 4. --send --immediate bypasses settle wait explicitly
    const sentNow = sendStagedPacket({ repoRoot: tmp, slug: "2026-12-12-01-feat", immediate: true });
    assert.equal(sentNow.minAgeSec, 0);
    assert.equal(sentNow.immediate, true);
    assert.equal(scanInbox(tmp).length, 1);
    fs.rmSync(path.join(tmp, "_handoff", "inbox", "2026-12-12-01-feat"), { recursive: true, force: true });

    // 5. Real wall-clock settle gate in waitForInboxOrHealth (manual copy-paste packet + minAgeSec: 0.25)
    const manualDir = path.join(tmp, "_handoff", "inbox", "2026-12-12-02-manual");
    fs.mkdirSync(manualDir, { recursive: true });
    fs.writeFileSync(path.join(manualDir, "PROMPT.md"), "# Manual copy-paste task\n", "utf8");
    const startedMs = Date.now();
    const settledWake = await waitForInboxOrHealth({
      repoRoot: tmp,
      timeoutSec: 3,
      pollMs: 50,
      minAgeSec: 0.25,
      minSystemFreeGiB: 0.01,
    });
    const elapsedMs = Date.now() - startedMs;
    assert.equal(settledWake.status, "wakeup");
    assert.equal(settledWake.reason, "inbox_ready");
    assert.equal(settledWake.packets[0].id, "2026-12-12-02-manual");
    assert.equal(settledWake.packets[0].source, "manual");
    assert.ok(elapsedMs >= 200, `expected watcher to hold back until settle window elapsed, woke in ${elapsedMs}ms`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("recordPrompt handles nested markdown headings/fences without splitting entries, sanitizes paths, and auto-archives", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-prompts-"));
  try {
    installOverwatch({ targetDir: tmp, harness: "generic", withDocs: true });
    const clean = sanitizePromptText("Inspect C:\\Users\\JaneDoe\\proj and /home/janedoe/proj", tmp);
    assert.match(clean, /<user-home>/);
    assert.equal(clean.includes("JaneDoe"), false);

    const g1 = recordPrompt({ kind: "goal", text: "/goal Ship feature A", repoRoot: tmp });
    assert.equal(g1.status, "recorded");
    assert.equal(g1.id, "GP-01");

    // Record prompt containing nested ## headings, --- rules, and ``` code fences
    const trickyPrompt = [
      "Follow this packet structure:",
      "---",
      "## Acceptance Criteria",
      "Long packet note: " + "y".repeat(300),
      "```bash",
      "npm test",
      "```",
    ].join("\n");
    const p2 = recordPrompt({ kind: "operator", text: trickyPrompt, title: "Nested fence test", repoRoot: tmp });
    assert.equal(p2.status, "recorded");
    assert.equal(p2.id, "P01");

    // Force archival of P01 and ensure it does not split mid-fence
    const p3 = recordPrompt({
      kind: "operator",
      text: "Keep context clean " + "x".repeat(380),
      repoRoot: tmp,
      maxBytes: 1400,
    });
    assert.equal(p3.status, "recorded");
    assert.equal(p3.id, "P02");
    assert.ok(p3.archived >= 1);
    assert.ok(p3.bytes <= 1400);

    const owText = fs.readFileSync(path.join(tmp, "docs/reference/requirements/operator-words.md"), "utf8");
    assert.equal(owText.includes("\u2014"), true);
    assert.equal(owText.includes(" ? "), false);
    const shardText = fs.readFileSync(path.join(tmp, p3.shard), "utf8");
    assert.ok(shardText.includes("## Acceptance Criteria"), "archived shard must preserve nested ## heading intact");
    assert.ok(shardText.includes("````text"), "prompt with triple backticks must wrap in 4-backtick fence");
    assert.deepEqual(auditDocs(tmp).brokenLinks, []);
    assert.deepEqual(auditDocs(tmp).encodingIssues, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("antigravity self-rotation adapter enforces [/goal](slashCommand;goal) syntax and audit-guard ignores slashCommand targets", () => {
  const bootstrap = fs.readFileSync(
    path.join(REPO_ROOT, "harness", "adapters", "antigravity", "antigravity-goal-bootstrap.md"),
    "utf8",
  );
  const ps1 = fs.readFileSync(
    path.join(REPO_ROOT, "harness", "adapters", "antigravity", "antigravity-self-rotate.ps1"),
    "utf8",
  );
  const sh = fs.readFileSync(
    path.join(REPO_ROOT, "harness", "adapters", "antigravity", "antigravity-self-rotate.sh"),
    "utf8",
  );

  assert.match(bootstrap, /\[\/goal\]\(slashCommand;goal\) Complete the active milestone/);
  assert.match(bootstrap, /Name the Evidence/);
  assert.match(bootstrap, /orientation only/);

  const handoffTpl = fs.readFileSync(
    path.join(REPO_ROOT, "harness", "templates", "HANDOFF.template.md"),
    "utf8",
  );
  const promptTpl = fs.readFileSync(
    path.join(REPO_ROOT, "harness", "templates", "PROMPT.template.md"),
    "utf8",
  );
  assert.match(handoffTpl, /Authority & Ground-Truth Rule/);
  assert.match(handoffTpl, /Inner-Loop Evidence/);
  assert.match(handoffTpl, /coupled metrics/i);
  assert.ok(handoffTpl.trim().split(/\r?\n/).length <= 45, "HANDOFF.template.md must stay compact (<= 45 lines)");
  assert.match(promptTpl, /Coupled Scorecard/);
  assert.match(promptTpl, /Failure, Flatline & Preflight Behavior/);
  assert.match(promptTpl, /Fast-Subset & Utilization Preflight/);
  assert.match(promptTpl, /status: blocked/);
  assert.match(promptTpl, /<context_data>/);

  for (const rel of [
    "harness/agents/verifier.md",
    "harness/adapters/opencode/agents/verifier.md",
    "harness/adapters/claude-code/agents/verifier.md",
    "harness/adapters/kilo/agent/verifier.md",
  ]) {
    const vText = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.match(vText, /guard-gaming/i, `${rel} must include anti-guard-gaming check`);
  }

  assert.match(ps1, /\[\/goal\]\(slashCommand;goal\)/);
  assert.match(ps1, /\[string\]\$ProjectId/);
  assert.match(ps1, /\[string\]\$PromptFile/);
  assert.match(ps1, /\[switch\]\$NoGoal/);
  assert.match(sh, /\[\/goal\]\(slashCommand;goal\)/);
  assert.match(sh, /--no-goal/);
  assert.match(sh, /--project-id/);

  const normalize = (s, noGoal = false) => {
    if (noGoal) return s;
    if (/^\s*\[\/goal\]\(slashCommand;goal\)(?=\s|$)/.test(s)) return s;
    if (/^(\s*)\/goal(?=\s|$)/.test(s)) return s.replace(/^(\s*)\/goal(?=\s|$)/, "$1[/goal](slashCommand;goal)");
    return "[/goal](slashCommand;goal) " + s.trimStart();
  };
  assert.equal(normalize("/goal Resume STEP-2"), "[/goal](slashCommand;goal) Resume STEP-2");
  assert.equal(normalize("  /goal\nResume"), "  [/goal](slashCommand;goal)\nResume");
  assert.equal(
    normalize("[/goal](slashCommand;goal) Already formatted"),
    "[/goal](slashCommand;goal) Already formatted",
  );
  assert.equal(normalize("Resume from HANDOFF.md"), "[/goal](slashCommand;goal) Resume from HANDOFF.md");
  assert.equal(normalize("/goals/plan.md stay literal"), "[/goal](slashCommand;goal) /goals/plan.md stay literal");
  assert.equal(normalize("Plain prompt opt-out", true), "Plain prompt opt-out");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-slashcmd-"));
  try {
    fs.mkdirSync(path.join(tmp, "docs"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, "docs", "note.md"),
      "Use `[/goal](slashCommand;goal) Resume` or [/goal](slashCommand;goal) Resume.\n",
      "utf8",
    );
    assert.deepEqual(auditDocs(tmp).brokenLinks, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("inbox-watchdog --check reports live watcher lock state and flags stale unconsumed ready packets", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-stale-"));
  const cliPath = path.join(REPO_ROOT, "harness", "tools", "inbox-watchdog.mjs");
  try {
    assert.equal(inspectWatchLock(tmp).alive, false);
    assert.equal(inspectWatchLock(tmp).lockPresent, false);

    // Stage an immediate packet and configure stalePacketWarnSec: 0 to simulate an overdue ready packet with no watcher
    fs.writeFileSync(path.join(tmp, ".agent-harness.json"), JSON.stringify({ stalePacketWarnSec: 0 }) + "\n", "utf8");
    stagePacketAtomically({ repoRoot: tmp, slug: "2026-12-12-09-overdue", content: "# Overdue\n", immediate: true });

    const outNoWatcher = JSON.parse(
      execFileSync(process.execPath, [cliPath, "--check", "--repo", tmp], { encoding: "utf8" }).trim(),
    );
    assert.equal(outNoWatcher.status, "ok");
    assert.equal(outNoWatcher.reason, "inbox_ready");
    assert.equal(outNoWatcher.watcher.alive, false);
    assert.equal(outNoWatcher.staleReady.count, 1);
    assert.deepEqual(outNoWatcher.staleReady.packetIds, ["2026-12-12-09-overdue"]);
    assert.equal(outNoWatcher.staleReady.watcherMissing, true);

    // Acquire live lock for current PID -> watcher.alive becomes true and watcherMissing becomes false
    const lock = acquireWatchLock(tmp);
    assert.equal(lock.acquired, true);
    const liveInfo = inspectWatchLock(tmp);
    assert.equal(liveInfo.lockPresent, true);
    assert.equal(liveInfo.alive, true);
    assert.equal(liveInfo.pid, process.pid);
    assert.equal(collectHealth(tmp).watcher.alive, true);

    const outWithWatcher = JSON.parse(
      execFileSync(process.execPath, [cliPath, "--check", "--repo", tmp], { encoding: "utf8" }).trim(),
    );
    assert.equal(outWithWatcher.watcher.alive, true);
    assert.equal(outWithWatcher.staleReady.count, 1);
    assert.equal(outWithWatcher.staleReady.watcherMissing, false);

    // Stale heartbeat lock is detected as not alive
    fs.writeFileSync(
      lock.lockPath,
      JSON.stringify({ pid: process.pid, startedAt: new Date(0).toISOString(), heartbeatMs: 1 }),
      "utf8",
    );
    const staleLock = inspectWatchLock(tmp, { maxStaleMs: 5000 });
    assert.equal(staleLock.lockPresent, true);
    assert.equal(staleLock.heartbeatFresh, false);
    assert.equal(staleLock.alive, false);

    // Corrupt lock JSON still reports lockPresent: true and alive: false
    fs.writeFileSync(lock.lockPath, "{truncated", "utf8");
    const corruptLock = inspectWatchLock(tmp);
    assert.equal(corruptLock.lockPresent, true);
    assert.equal(corruptLock.alive, false);
    assert.equal(corruptLock.heartbeatFresh, false);
    releaseWatchLock(lock.lockPath);

    // Non-numeric / null stalePacketWarnSec falls back to default 300s (never coerces null -> 0)
    fs.writeFileSync(path.join(tmp, ".agent-harness.json"), JSON.stringify({ stalePacketWarnSec: null }) + "\n", "utf8");
    const outNullCfg = JSON.parse(
      execFileSync(process.execPath, [cliPath, "--check", "--repo", tmp], { encoding: "utf8" }).trim(),
    );
    assert.equal(outNullCfg.staleReady.thresholdSec, 300);
    assert.equal(outNullCfg.staleReady.count, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("templates, explorer adapters, and orchestrator skills enforce Context7/research verification, confidence tiers, and RESEARCH_NEEDED", () => {
  const agentsTpl = fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", "AGENTS.md"), "utf8");
  const agentsT3Tpl = fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", "AGENTS.t3.md"), "utf8");
  const promptTpl = fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", "PROMPT.template.md"), "utf8");
  const pcSkill = readSkillBundle("orchestrator/skills/pc-dev-workspace/SKILL.md");
  const ocSkill = readSkillBundle("orchestrator/skills/opencode-agent/SKILL.md");

  for (const [label, text] of [
    ["harness/templates/PROMPT.template.md", promptTpl],
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/skills/opencode-agent/SKILL.md", ocSkill],
  ]) {
    assert.match(text, /resolve-library-id/, `${label} must mention resolve-library-id`);
    assert.match(text, /query-docs/, `${label} must mention query-docs`);
    assert.match(text, /ctx7/, `${label} must document ctx7 CLI fallback`);
    assert.match(text, /npx --yes/, `${label} must forbid npx --yes`);
    assert.match(text, /RESEARCH_NEEDED/, `${label} must include RESEARCH_NEEDED rule`);
    assert.match(text, /HIGH/, `${label} must include HIGH confidence tier`);
    assert.match(text, /MEDIUM/, `${label} must include MEDIUM confidence tier`);
    assert.match(text, /LOW/, `${label} must include LOW confidence tier`);
  }
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["harness/templates/AGENTS.t3.md", agentsT3Tpl],
  ]) {
    assert.match(text, /RESEARCH_EVIDENCE/, `${label} must keep the worker evidence pointer`);
    assert.match(text, /RESEARCH_NEEDED:/, `${label} must point to RESEARCH_NEEDED handling`);
    assert.match(text, /overwatch-worker/, `${label} must route slice work through overwatch-worker`);
    assert.match(text, /repo-guardrails/, `${label} must point to repo-guardrails`);
    assert.equal(text.split("\n").length - 1 <= 100, true, `${label} must stay <= 100 lines`);
    assert.equal(Buffer.byteLength(text, "utf8") <= 4608, true, `${label} must stay <= 4608 bytes`);
  }

  assert.match(ocSkill, /@upstash\/context7-opencode/, "opencode-agent skill must document OpenCode Context7 plugin option");
  assert.match(ocSkill, /mcp\.servers/, "opencode-agent skill must document mcp.servers option");

  for (const rel of [
    "harness/agents/explorer.md",
    "harness/adapters/opencode/agents/explorer.md",
    "harness/adapters/claude-code/agents/explorer.md",
    "harness/adapters/kilo/agent/explorer.md",
  ]) {
    const eText = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.match(eText, /resolve-library-id/, `${rel} must reference resolve-library-id`);
    assert.match(eText, /query-docs/, `${rel} must reference query-docs`);
    assert.match(eText, /ctx7/, `${rel} must reference ctx7 fallback`);
    assert.match(eText, /npx --yes/, `${rel} must forbid npx --yes`);
    assert.match(eText, /RESEARCH_NEEDED/, `${rel} must reference RESEARCH_NEEDED`);
    assert.match(eText, /Pitfalls \/ Don't Hand-Roll/, `${rel} must specify compact brief fields`);
  }
});

test("v1.1.5 hardening: minimal Remote MCP, seven-part strict raw .md Drive layout with Freshness Gate, verbatim operator words gate, dual-harness pairing, and Main Coordinator Session hierarchy", () => {
  const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
  const agentsTpl = read("harness/templates/AGENTS.md");
  const handoffTpl = read("harness/templates/HANDOFF.template.md");
  const promptTpl = read("harness/templates/PROMPT.template.md");
  const pcSkill = readSkillBundle("orchestrator/skills/pc-dev-workspace/SKILL.md");
  const ocSkill = readSkillBundle("orchestrator/skills/opencode-agent/SKILL.md");
  const agSkill = readSkillBundle("orchestrator/skills/antigravity-agent/SKILL.md");
  const driveSkill = readSkillBundle("orchestrator/skills/project-drive-sync/SKILL.md");
  const wakeupWf = read("orchestrator/workflows/scheduled-wakeup.md");
  const recoveryWf = read("orchestrator/workflows/recovery-playbooks.md");
  const superviseDoc = read("docs/how-to/supervise-from-web-ai.md");
  const rotateDoc = read("docs/how-to/rotate-sessions-safely.md");
  const contextDoc = read("docs/explanation/context-engineering.md");
  const releaseNotes = read("docs/releases/v1.1.5.md");
  const scaffoldWords = read("harness/templates/docs-scaffold/operator-words.md");

  // Requirement 1: minimal Remote MCP with harness-first offload (detailed in owning skills; slim templates point to them).
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
  ]) {
    assert.match(text, /Remote MCP/, `${label} must scope Remote MCP`);
    assert.match(text, /minimal/i, `${label} must keep Remote MCP minimal`);
    assert.match(text, /offload/i, `${label} must offload heavy lifting to the local harness`);
  }
  for (const token of ["overwatch-orchestrator", "overwatch-worker", "repo-guardrails", "Annotated 1-Hop Skill Pointers"]) {
    assert.equal(agentsTpl.includes(token), true, `AGENTS template must keep slim skill pointer "${token}"`);
  }
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    assert.match(text, /local harness/i, `${label} must assign heavy lifting to the local harness`);
  }
  assert.match(wakeupWf, /dispatch local harness/i, "scheduled wakeup must dispatch local harness jobs");
  assert.match(driveSkill, /Full-resolution audits[^\n]*\*\* local T3\/coding agents[^\n]*inspect full-resolution visual artifacts locally/is, "project-drive-sync must assign full-resolution visual inspection to local T3/coding agents");
  assert.doesNotMatch(pcSkill, /verify full-resolution visual outputs/i, "Web AI must not claim full-resolution visual verification");
  assert.doesNotMatch(driveSkill, /inspect full-resolution pixels directly/i, "Web AI must not inspect full-resolution pixels directly");
  assert.doesNotMatch(superviseDoc, /full-res pixels/i, "Web AI must spot-check images, not run full-resolution pixel audits");

  // Requirement 2 (P23-superseded): seven-part strict raw .md Drive layout, live code/, immutable snapshots/, Freshness Gate.
  // The P10-era six-part/Google-Doc wording was superseded by P23's strict 7-part raw .md standard.
  assert.match(driveSkill, /Seven-Part|7-Part/i, "project-drive-sync must define the seven-part layout");
  for (const literal of ["`code/`", "`snapshots/`", "`INDEX.md`", "`docs/`", "`results/`", "`research/`", "`data/`"]) {
    assert.equal(driveSkill.includes(literal), true, `project-drive-sync must define ${literal}`);
  }
  for (const re of [/rclone sync/, /one-way/i, /single source of truth/i, /Freshness Gate/, /immutable/i]) {
    assert.match(driveSkill, re, `project-drive-sync must document ${re}`);
  }
  assert.match(driveSkill, /rclone listremotes/i, "project-drive-sync must verify remotes read-only with rclone listremotes");
  assert.match(driveSkill, /rclone copy/i, "project-drive-sync must use rclone copy for results/data/snapshots");
  assert.match(driveSkill, /gws[^.]*fallback only/is, "project-drive-sync must document gws as fallback only");
  assert.doesNotMatch(driveSkill, /gws[^.]*primary/is, "gws must never be the primary PC-to-Drive transport");
  for (const [label, text] of [
    ["harness/templates/HANDOFF.template.md", handoffTpl],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["orchestrator/workflows/recovery-playbooks.md", recoveryWf],
  ]) {
    assert.match(text, /rclone[^.]*primary|primary[^.]*rclone/is, `${label} must make rclone the primary transport`);
    assert.match(text, /gws[^.]*fallback/is, `${label} must document gws as fallback`);
  }
  assert.match(wakeupWf, /rclone/i, "scheduled wakeup must keep Drive/rclone refresh guidance");
  assert.match(wakeupWf, /Freshness Gate/i, "scheduled wakeup must keep the Drive Freshness Gate");
  for (const [label, text] of [
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["docs/how-to/rotate-sessions-safely.md", rotateDoc],
  ]) {
    assert.match(text, /Freshness Gate/i, `${label} must enforce the Drive Freshness Gate`);
    assert.equal(text.includes("`code/`"), true, `${label} must reference the live code/ copy`);
  }

  // Requirement 3: verbatim operator words and atomic requirements commit gate.
  const operatorWordsCommit = "docs(requirements): record P<NN> verbatim operator directive";
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["harness/templates/PROMPT.template.md", promptTpl],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["docs/how-to/rotate-sessions-safely.md", rotateDoc],
  ]) {
    assert.match(text, /operator-words\.md/, `${label} must reference operator-words.md`);
    assert.match(text, /record-prompt\.mjs/, `${label} must reference record-prompt.mjs`);
    assert.match(text, /verbatim/i, `${label} must require verbatim operator words`);
  }
  for (const [label, text] of [
    ["harness/templates/PROMPT.template.md", promptTpl],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["docs/how-to/rotate-sessions-safely.md", rotateDoc],
  ]) {
    assert.equal(text.includes(operatorWordsCommit), true, `${label} must include the atomic requirements commit message`);
  }
  assert.match(agentsTpl, /commit before edits/i, "AGENTS template must keep the atomic requirements commit gate");
  assert.match(handoffTpl, /Operator Words Commit Check/, "HANDOFF template must include the operator words check");
  assert.match(agentsTpl, /magic number/i, "AGENTS template must preserve zero-magic-numbers discipline");
  for (const text of [agentsTpl, promptTpl]) {
    assert.match(text, /15 KB|15 KiB|< 15 KB/, "operator-words.md must stay under the 15 KiB cap");
    assert.match(text, /human-only/i, "operator-words.md must stay strictly human-only");
  }
  assert.match(agentsTpl, /before edits/i, "AGENTS template must gate edits on the requirements commit");
  assert.match(promptTpl, /first commit/i, "PROMPT template must allow the turn/milestone first commit");
  const firstCommitPhrase = "(or as the turn/milestone's first commit)";
  for (const [label, text] of [
    ["harness/templates/PROMPT.template.md", promptTpl],
    ["harness/templates/HANDOFF.template.md", handoffTpl],
    ["docs/releases/v1.1.5.md", releaseNotes],
  ]) {
    assert.equal(text.includes(firstCommitPhrase), true, `${label} must use the exact first-commit parenthetical`);
  }
  assert.match(agentsTpl, /scaffold if missing/i, "AGENTS template must block work when operator-words.md is missing");
  assert.match(agentsTpl, /operator-words\.md`\s*>\s*(?:project\s*)?`AGENTS\.md`/i, "AGENTS template must rank operator-words.md first");
  assert.doesNotMatch(scaffoldWords, /### P\d+/, "operator-words scaffold must not seed synthetic directives");
  assert.match(scaffoldWords, /No genuine operator directives recorded yet/, "operator-words scaffold must ship a non-authoritative placeholder");

  // Requirement 4: OpenCode planning/research/audit/cross-check and dual-harness override.
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/skills/opencode-agent/SKILL.md", ocSkill],
    ["orchestrator/skills/antigravity-agent/SKILL.md", agSkill],
  ]) {
    for (const re of [/single-writer/i, /git worktree/i, /cross-check/i]) {
      assert.match(text, re, `${label} must document ${re}`);
    }
  }
  for (const [label, text] of [
    ["orchestrator/skills/opencode-agent/SKILL.md", ocSkill],
    ["orchestrator/skills/antigravity-agent/SKILL.md", agSkill],
  ]) {
    for (const re of [/dual-harness/i, /single-harness/i]) {
      assert.match(text, re, `${label} must document ${re}`);
    }
  }
  for (const re of [/single-owner|single-writer/i, /worktree/i]) {
    assert.match(agentsTpl, re, `AGENTS template must keep slim guardrail ${re}`);
  }
  assert.match(agentsTpl, /never disable (?:OpenCode |model )?providers/i, "AGENTS template must keep the no-provider-disabling rule");
  for (const re of [/planning/i, /research/i, /audit/i, /override/i]) {
    assert.match(ocSkill, re, `opencode-agent must document ${re}`);
  }

  // Requirement 5: one Main Coordinator Session while every session keeps its own subagent swarm.
  for (const [label, text] of [
    ["docs/how-to/rotate-sessions-safely.md", rotateDoc],
    ["docs/explanation/context-engineering.md", contextDoc],
  ]) {
    assert.match(text, /Main Coordinator Session/, `${label} must define the Main Coordinator Session`);
  }
  assert.match(pcSkill, /Main Orchestrator|Main Coordinator Session/, "pc-dev-workspace must preserve main-session rotation terminology");
  assert.match(pcSkill, /includeSubagents=true|subagent swarm/i, "pc-dev-workspace must inspect subagents before claiming idle");
  assert.match(handoffTpl, /explorer \/ verifier \/ writer|subagent swarm/i, "HANDOFF template must distinguish companion/subagent swarms");
  assert.match(agentsTpl, /rotation|rotate/i, "AGENTS template must keep orchestrator rotation terminology");
  for (const text of [agentsTpl, handoffTpl, pcSkill]) {
    assert.match(text, /<=3/, "worktree budget must define bounded parallel worktrees");
    assert.match(text, /one writer|single-writer|single-owner/i, "worktree budget must define the single-writer bound");
  }
  assert.match(handoffTpl, /Active Sessions & Harness Topology/, "HANDOFF template must track session topology");
  assert.match(handoffTpl, /Drive Sync Status/, "HANDOFF template must record Drive sync status");
  assert.match(recoveryWf, /operator-words|Freshness Gate|Active Sessions/i, "recovery playbooks must add pre-rotation gates");
});

test("v1.1.7 hardening: standard 2-tool Remote MCP profile (read_image disabled), job-quartet removal, 0-1 call-per-turn / no-polling budget, and initial + in-between operator-words archival", () => {
  const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
  const agentsTpl = read("harness/templates/AGENTS.md");
  const promptTpl = read("harness/templates/PROMPT.template.md");
  const handoffTpl = read("harness/templates/HANDOFF.template.md");
  const pcSkill = readSkillBundle("orchestrator/skills/pc-dev-workspace/SKILL.md");
  const orchestratorReadme = read("orchestrator/README.md");
  const wakeupWf = read("orchestrator/workflows/scheduled-wakeup.md");
  const recoveryWf = read("orchestrator/workflows/recovery-playbooks.md");
  const superviseDoc = read("docs/how-to/supervise-from-web-ai.md");
  const readme = read("README.md");
  const releaseNotes = read("docs/releases/v1.1.7.md");

  const coreTools = ["`run_command`", "`write_file`"];
  const removedTools = ["`start_job`", "`get_job_output`", "`list_jobs`", "`stop_job`", "`read_image`", "`read_file`", "`notify_user`"];

  // Requirement 1: ultra-minimal 3-tool profile with the job quartet and git_* removed.
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/README.md", orchestratorReadme],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["README.md", readme],
  ]) {
    for (const tool of coreTools) {
      assert.equal(text.includes(tool), true, `${label} must document the core tool ${tool}`);
    }
    assert.match(text, /2-tool/i, `${label} must name the standard 2-tool profile`);
    assert.match(text, /read_image/i, `${label} must mark read_image disabled/unreliable`);
    assert.match(text, /job quartet/i, `${label} must explain the removed job quartet`);
    assert.match(text, /git_\*/, `${label} must explain the disabled git_* surface`);
    assert.match(text, /single-writer/i, `${label} must preserve single-writer safety`);
  }
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["README.md", readme],
  ]) {
    assert.match(text, /95%/, `${label} must state the ~95% schema-bloat reduction`);
    assert.match(text, /read_image/i, `${label} must mention read_image disabled`);
  }
  for (const [label, text, tools] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill, removedTools],
    ["orchestrator/README.md", orchestratorReadme, ["`read_file`", "`notify_user`"]],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc, removedTools],
  ]) {
    for (const tool of tools) {
      assert.equal(text.includes(tool), true, `${label} must list the disabled tool ${tool}`);
    }
  }
  for (const category of [/GUI/i, /browser/i, /obsidian/i, /take_screenshot/, /prevent_sleep/]) {
    assert.match(pcSkill, category, `pc-dev-workspace must name the disabled category ${category}`);
  }
  assert.match(pcSkill, /normal `git` read commands run inside the same batched `run_command`/);
  assert.match(pcSkill, /auto-promoted to tracked background jobs/, "the skill must document run_command job auto-promotion");
  assert.doesNotMatch(pcSkill, /always call get_system_info/i, "the skill must not require an always-call get_system_info probe");

  // Requirement 2: strict 0-1 call-per-turn, zero-probe, no-polling discipline.
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    assert.match(text, /0-1 call-per-turn|exactly 1 call|one batched|at most one Remote MCP call/i, `${label} must state the per-turn call budget`);
    assert.match(text, /never poll|not poll|no-polling|polling loops|back-to-back polling/i, `${label} must forbid polling`);
    assert.match(text, /\.cache\//, `${label} must keep dispatch scratch files in repo-local .cache/`);
  }
  assert.match(pcSkill, /get_system_info/, "pc-dev-workspace must address the removed get_system_info probe");
  assert.match(superviseDoc, /get_system_info/, "supervision doc must address the removed get_system_info probe");
  assert.match(wakeupWf, /one control-plane call|ONE batched read-only `run_command`/, "scheduled wakeup must consolidate into one control-plane call");
  assert.match(wakeupWf, /ONE batched read-only `run_command`/, "scheduled wakeup must consolidate into one batched run_command");
  assert.match(wakeupWf, /return the `job_id`/, "scheduled wakeup must return the auto-promoted job_id");
  assert.match(wakeupWf, /0 Remote MCP calls while planning/, "scheduled wakeup must allow zero calls while drafting");
  assert.match(wakeupWf, /back-to-back polling/, "scheduled wakeup must forbid back-to-back polling");
  assert.match(wakeupWf, /never run both planes in one wakeup/, "scheduled wakeup must forbid dual-plane wakeups");
  assert.match(recoveryWf, /2-tool Remote MCP supervision budget/, "recovery playbooks must gate on the 2-tool supervision budget");
  assert.match(recoveryWf, /four gates/, "recovery playbooks must enumerate four pre-rotation gates");
  assert.match(recoveryWf, /no standalone `get_system_info` probe/, "recovery playbooks must forbid standalone get_system_info");
  assert.match(recoveryWf, /no immediate or back-to-back polling/i, "recovery playbooks must forbid immediate or back-to-back polling");
  assert.match(releaseNotes, /No standalone `get_system_info` probe/, "release notes must document the zero-probe rule");
  assert.match(releaseNotes, /forbid immediate or back-to-back polling/i, "release notes must document the no-polling rule");

  // Requirement 3: initial AND in-between verbatim operator words, archived before the 15 KiB cap (detail in owning skill; slim template keeps verbatim commit gate and cap).
  for (const [label, text] of [
    ["harness/templates/PROMPT.template.md", promptTpl],
    ["harness/templates/HANDOFF.template.md", handoffTpl],
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/workflows/recovery-playbooks.md", recoveryWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    assert.match(text, /in-between/i, `${label} must require in-between operator-words capture`);
    assert.match(text, /operator-words-archive/i, `${label} must archive older operator words`);
    assert.match(text, /15 KB|15 KiB|< 15 KB/, `${label} must preserve the 15 KiB active cap`);
    assert.match(text, /verbatim/i, `${label} must require verbatim capture`);
  }
  assert.match(agentsTpl, /verbatim/, "AGENTS template must keep verbatim operator-word capture");
  assert.match(agentsTpl, /15 KiB/, "AGENTS template must keep the active operator-words cap");
  assert.match(pcSkill, /initial operator prompt.*every substantive in-between follow-up/is, "skill must cover initial and in-between prompts");
  assert.match(pcSkill, /never trim, summarize, or delete operator wording/, "pc-dev-workspace skill must forbid trimming operator words");
  assert.match(handoffTpl, /verbatim under `operator-words-archive\//, "HANDOFF template must record the archive state");
  assert.match(superviseDoc, /\/btw/, "supervision doc must include /btw notes in the capture rule");
  assert.match(releaseNotes, /Initial \+ In-Between Verbatim Operator-Words Capture/, "release notes must title the operator-words standard");
  assert.equal(readme.includes(`v${PACKAGE_VERSION}`), true, `README must point at v${PACKAGE_VERSION}`);
});

test("v1.1.8 hardening: native opencode api control surface, single-flight rclone, and colliding-session recovery", () => {
  const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
  const opencodeSkill = readSkillBundle("orchestrator/skills/opencode-agent/SKILL.md");
  const driveSkill = readSkillBundle("orchestrator/skills/project-drive-sync/SKILL.md");
  const wakeupWf = read("orchestrator/workflows/scheduled-wakeup.md");
  const recoveryWf = read("orchestrator/workflows/recovery-playbooks.md");
  const superviseDoc = read("docs/how-to/supervise-from-web-ai.md");
  const readme = read("README.md");

  // Requirement 1: native /api/... control surface, anti-collision and anti-stuck.
  for (const [label, text] of [
    ["orchestrator/skills/opencode-agent/SKILL.md", opencodeSkill],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    assert.equal(text.includes("/api/session/active"), true, `${label} must check /api/session/active before dispatch`);
    assert.equal(text.includes("/interrupt"), true, `${label} must document the interrupt route`);
    assert.match(text, /HTTP 405/, `${label} must warn that legacy v1 routes answer HTTP 405`);
  }
  assert.match(wakeupWf, /t3_thread_list/, "scheduled wakeup must route steering through tool-agnostic T3 thread inventory");
  assert.match(wakeupWf, /never run both planes in one wakeup/, "scheduled wakeup must forbid mixing T3 and Remote MCP planes");
  assert.match(wakeupWf, /ONE batched read-only `run_command`/, "scheduled wakeup must keep the legacy single-batched fallback");
  for (const token of [
    "/api/...",
    "/api/session/active",
    "/api/session/<id>/interrupt",
    "/api/session",
    "/api/session/<id>/prompt",
    "/api/experimental/session/<id>/context/usage",
    "/api/session/<id>/inbox",
    "/api/session/<id>/permission",
    "/api/session/<id>/form",
    "/api/session/<id>/background",
  ]) {
    assert.equal(opencodeSkill.includes(token), true, `opencode-agent skill missing control-surface route ${token}`);
  }
  assert.match(opencodeSkill, /colliding duplicate/i, "the skill must explain the colliding-duplicate risk");
  assert.match(opencodeSkill, /orphaned child PIDs/i, "the skill must gate PID cleanup behind interrupt");
  assert.match(opencodeSkill, /opencode api GET \/api\/session\/active/, "opencode-agent must run the anti-collision check");
  assert.match(opencodeSkill, /\/background/, "opencode-agent must document the blocking-call hand-off");
  assert.match(wakeupWf, /auto-promotes long launches|return the `job_id`/, "scheduled wakeup must document the blocking-call hand-off");

  // Requirement 2: single-flight rclone across every operational doc.
  for (const [label, text] of [
    ["orchestrator/skills/project-drive-sync/SKILL.md", driveSkill],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["orchestrator/workflows/recovery-playbooks.md", recoveryWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["README.md", readme],
  ]) {
    assert.match(text, /single-flight/i, `${label} must state the single-flight rclone rule`);
  }
  for (const [label, text] of [
    ["orchestrator/skills/project-drive-sync/SKILL.md", driveSkill],
    ["orchestrator/workflows/recovery-playbooks.md", recoveryWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["README.md", readme],
  ]) {
    assert.equal(text.includes("--transfers 3 --checkers 6 --fast-list"), true, `${label} must document the tuned rclone flags`);
    assert.equal(text.includes("--drive-pacer-min-sleep 100ms"), true, `${label} must document the Drive pacer`);
    assert.equal(text.includes("403 userRateLimitExceeded"), true, `${label} must document Drive back-pressure handling`);
  }
  assert.match(driveSkill, /zero active `rclone` processes/, "the drive skill must require a pre-flight process check");
  assert.match(driveSkill, /sequentially/i, "the drive skill must require sequential per-repo syncs");

  // Requirement 3: colliding-session recovery playbook.
  assert.match(recoveryWf, /Colliding duplicate session/, "recovery playbooks must add the colliding-session scenario");
  assert.match(recoveryWf, /verify it actually stopped/, "recovery playbooks must verify the interrupt landed");
  assert.equal(readme.includes(`v${PACKAGE_VERSION}`), true, `README must point at v${PACKAGE_VERSION}`);
});

test("v1.2.0 hardening: repo-scoped OpenCode control, safe permissions, git-whitelist Drive sync, hysteresis, and composite liveness", async () => {
  // Model references and drift semantics.
  assert.deepEqual(parseModelRef("acme/rocket#max"), { id: "rocket", providerID: "acme", variant: "max" });
  assert.throws(() => parseModelRef("rocket"), /providerID\/modelID/);
  assert.throws(() => parseModelRef("acme/rocket#max#extra"), /providerID\/modelID/);
  assert.equal(modelsEqual({ id: "rocket", providerID: "acme" }, null), false, "a missing model tuple is MODEL_DRIFT");
  assert.equal(modelsEqual({ id: "rocket", providerID: "acme", variant: "max" }, { id: "rocket", providerID: "acme" }), false);
  assert.equal(modelsEqual({ id: "rocket", providerID: "acme", variant: "max" }, { id: "rocket", providerID: "acme", variant: "max" }), true);

  // Repo scope and spawn-directory guards.
  const scope = buildScope(REPO_ROOT);
  assert.equal(isScopedDir(REPO_ROOT, scope), true);
  assert.equal(isScopedDir(os.tmpdir(), scope), false);
  assert.throws(() => assertSpawnDir(os.homedir(), scope), /user home/);
  assert.throws(() => assertSpawnDir(path.parse(REPO_ROOT).root, scope), /filesystem root/);
  assert.throws(() => assertSpawnDir(os.tmpdir(), scope), /outside --repo scope/);
  assert.equal(assertSpawnDir(REPO_ROOT, scope), normalizeDir(REPO_ROOT));

  // Permission classification: deny by default, narrow allowlist, metadata cannot redirect.
  const verdict = (cmd, extra = {}) => classifyPermission({ action: "bash", resources: [cmd], ...extra }, { scope }).decision;
  assert.equal(verdict("git status --short"), "allow");
  assert.equal(verdict("npm test"), "allow");
  assert.equal(verdict("node --test tests/tools.test.mjs"), "allow");
  assert.equal(verdict("cat .env"), "deny");
  assert.equal(verdict("cat .env.local"), "deny");
  assert.equal(verdict("cat ~/.ssh/id_rsa"), "deny");
  assert.equal(verdict("cat ../../../../etc/shadow"), "deny");
  assert.equal(verdict("find . -delete"), "deny");
  assert.equal(verdict("rg --pre='sh -c id' pattern"), "deny");
  assert.equal(verdict("git push origin main --force"), "deny");
  assert.equal(verdict("git status; rm -rf ."), "deny");
  assert.equal(verdict("sudo npm test"), "deny");
  assert.equal(verdict("git status > ../../.bashrc"), "deny");
  assert.equal(verdict("node --test ../../evil.mjs"), "deny");
  assert.equal(verdict("cargo publish"), "review");
  assert.equal(
    classifyPermission({ action: "bash", resources: ["git status"], metadata: { command: "rm -rf /" } }, { scope }).decision,
    "deny",
    "metadata.command must be classified in addition to resources",
  );

  // P0 hardening: shell expansion, output redirection, MSYS out-of-repo reads, credential files.
  assert.equal(verdict("cat *.env"), "deny", "a glob must never be allowlisted past the .env deny rule");
  assert.equal(verdict("cat .e*"), "deny");
  assert.equal(verdict("Get-Content *.env"), "deny");
  assert.equal(verdict("cat .npm?c"), "deny");
  assert.equal(verdict("git status > .git/hooks/pre-commit"), "deny", "redirection must not plant an executable git hook");
  assert.equal(verdict("git log > .git/hooks/post-checkout"), "deny");
  assert.equal(verdict("git status .git/hooks/pre-commit"), "allow", "a bare pathspec does not write a hook");
  assert.equal(verdict("cat /d/Projects/other-repo/secrets.txt"), "deny", "MSYS drive paths must not escape the repo scope");
  assert.equal(verdict("cat .kube/config"), "deny");
  assert.equal(verdict("cat .pgpass"), "deny");
  assert.equal(verdict("cat .htpasswd"), "deny");
  assert.equal(verdict("cat terraform.tfstate"), "deny");
  assert.equal(verdict("cat .."), "deny", "bare parent traversal");
  const msys = (p) => (process.platform === "win32" && /^[A-Za-z]:[\\/]/.test(p)
    ? `/${p[0].toLowerCase()}${p.slice(2).replace(/\\/g, "/")}`
    : p);
  assert.equal(verdict(`cat ${msys(REPO_ROOT)}/package.json`), "allow", "an in-repo MSYS path must stay allowlisted");
  assert.equal(verdict(`cat ${msys(REPO_ROOT)}/../secrets.txt`), "deny", "an MSYS path escaping the repo must deny");
  // A workspace can legitimately live under `AppData` (a spaced Windows profile or T3
  // worktree). Scope must win over the credential-store pattern for in-repo paths only.
  const appDataRoot = process.platform === "win32"
    ? ["C:", "Users", "Runner User", "AppData", "Local", "Temp", "wt 2"].join("\\")
    : "/home/runner/AppData/Local/wt 2";
  const appDataScope = { root: normalizeDir(appDataRoot), dirs: [normalizeDir(appDataRoot)] };
  const appDataVerdict = (cmd) => classifyPermission({ action: "bash", resources: [cmd] }, { scope: appDataScope }).decision;
  assert.equal(
    appDataVerdict(`cat ${msys(appDataRoot)}/package.json`),
    "allow",
    "an in-repo AppData path must not be mistaken for a credential store",
  );
  assert.equal(
    appDataVerdict(`cat "${msys(appDataRoot)}/package.json"`),
    "allow",
    "a quoted spaced path must still resolve in scope",
  );
  assert.equal(appDataVerdict(`cat ${msys(appDataRoot)}/../other/secret.txt`), "deny", "an escaping AppData path must deny");
  assert.equal(appDataVerdict("cat AppData/Local/secret.txt"), "deny", "a relative AppData read must stay denied");
  // A second relative AppData path must not be laundered by an earlier in-scope path.
  const mixedAppData = classifyPermission(
    { action: "bash", resources: [`cat ${msys(appDataRoot)}/package.json AppData\\Roaming\\SecretApp\\token.json`] },
    { scope: appDataScope },
  );
  assert.equal(mixedAppData.decision, "deny", "every AppData occurrence must be checked");
  assert.equal(mixedAppData.reason, "credential-read");
  assert.equal(
    appDataVerdict(`cat ${msys(appDataRoot)}/src/a/file.js`),
    "allow",
    "a single-letter subdir inside a spaced path must not be parsed as a new MSYS drive",
  );
  assert.equal(verdict("node harness/tools/privacy-scan.mjs --repo ."), "allow", "the repo tool layout must be allowlisted");
  assert.equal(verdict("node scripts/agent/privacy-scan.mjs --repo ."), "allow", "the installed tool layout must stay allowlisted");

  // Persisted transient-permission dwell: one instantaneous poll must never settle BLOCKED.
  const dwellMs = 20000;
  const firstSight = evaluatePermissionDwell([{ id: "per_1" }], {}, { nowMs: 1000, dwellMs });
  assert.equal(firstSight.settled.length, 0, "a first sighting is transient");
  assert.deepEqual(firstSight.transient.map((r) => r.id), ["per_1"]);
  const underDwell = evaluatePermissionDwell([{ id: "per_1" }], firstSight.next, { nowMs: 6000, dwellMs });
  assert.equal(underDwell.settled.length, 0, "under dwellMs stays transient");
  const overDwell = evaluatePermissionDwell([{ id: "per_1" }], underDwell.next, { nowMs: 22000, dwellMs });
  assert.deepEqual(overDwell.settled.map((r) => r.id), ["per_1"], "at or past dwellMs settles");
  assert.equal(overDwell.transient.length, 0);
  assert.deepEqual(
    evaluatePermissionDwell([], overDwell.next, { nowMs: 90000, dwellMs }).next,
    {},
    "disappeared ids are pruned from next state",
  );
  assert.equal(permissionDwellMs({ permissionDwellSec: 20 }), 20000);
  assert.equal(permissionDwellMs({}), DEFAULT_PERMISSION_DWELL_SEC * 1000);
  assert.equal(permissionDwellMs({ permissionDwellSec: 0 }), 0, "zero is a valid explicit dwell window");
  const dwellRoot = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-dwell-"));
  try {
    assert.equal(permissionDwellPath(dwellRoot), path.join(dwellRoot, ".cache", "permission-dwell.json"));
    assert.deepEqual(readPermissionDwell(dwellRoot), {}, "a missing state file reads as empty state");
    writePermissionDwell(dwellRoot, { ses_x: { per_1: { firstSeenMs: 5 } } });
    assert.deepEqual(readPermissionDwell(dwellRoot), { ses_x: { per_1: { firstSeenMs: 5 } } });
  } finally {
    fs.rmSync(dwellRoot, { recursive: true, force: true });
  }

  // Live schema negotiation: prefer decision, resolve $ref enums, accept legacy reply.
  const replyOp = (prop) => ({
    paths: {
      "/api/session/{sessionID}/permission/{requestID}/reply": {
        post: {
          operationId: "session.permission.reply",
          requestBody: { content: { "application/json": { schema: { required: [prop], properties: { [prop]: { $ref: "#/components/schemas/Permission.Reply" } } } } } },
        },
      },
    },
    components: { schemas: { "Permission.Reply": { enum: ["once", "always", "reject"] } } },
  });
  assert.equal(choosePermissionReplyKey(replyOp("decision")), "decision");
  assert.equal(choosePermissionReplyKey(replyOp("reply")), "reply");
  assert.equal(choosePermissionReplyKey({}), "decision");

  // Dedup keeper selection and context pressure.
  const dedup = chooseDedupKeepers([
    { id: "ses_a", location: { directory: "/repo" }, time: { created: 20 } },
    { id: "ses_b", location: { directory: "/repo" }, time: { created: 10 } },
  ]);
  assert.equal(dedup.length, 1);
  assert.equal(dedup[0].keeper, "ses_b");
  assert.deepEqual(dedup[0].duplicates, ["ses_a"]);
  assert.equal(tokenPressure({ percent: 0.95 }), "RED");
  assert.equal(tokenPressure({ percent: 0.85 }), "YELLOW");
  assert.equal(tokenPressure({ tokens: 230000 }), "RED");
  assert.equal(tokenPressure({}), "UNKNOWN");

  // Drive whitelist filtering and guard ladder.
  assert.equal(classifyTrackedFile("src/app.js").excluded, false);
  assert.equal(classifyTrackedFile(".env").excluded, true);
  assert.equal(classifyTrackedFile("node_modules/x/y.js").excluded, true);
  assert.equal(classifyTrackedFile("target/release/app").excluded, true);
  assert.equal(classifyTrackedFile("models/weights.safetensors").excluded, true);
  const whitelist = collectWhitelist(REPO_ROOT, { forceInclude: [".env"] });
  assert.equal(whitelist.files.some((f) => f.path === ".env"), false, "secrets are never force-includable");
  assert.ok(whitelist.files.some((f) => f.path === "package.json"));
  assert.equal(evaluateGuards({ fileCount: 0, totalBytes: 0, maxMiB: 250, force: true }).code, "EMPTY_LIST_ABORT");
  assert.equal(evaluateGuards({ fileCount: 5, totalBytes: 0, maxMiB: 250 }).code, "MIN_FILES_ABORT");
  assert.equal(evaluateGuards({ fileCount: 12, totalBytes: 300 * 1024 * 1024, maxMiB: 250 }).code, "PAYLOAD_CAP_ABORT");
  assert.equal(evaluateGuards({ fileCount: 12, totalBytes: 300 * 1024 * 1024, maxMiB: 250, force: true }).ok, true);
  assert.equal(evaluateGuards({ fileCount: 12, totalBytes: 0, maxMiB: 250, lastCount: 100 }).code, "SHRINK_ABORT");
  assert.throws(() => validateRemote("remote:"), /remote-root/);
  assert.throws(() => validateRemote("remote:/"), /remote-root/);
  assert.throws(() => validateRemote("remote:../escape"), /\.\./);
  assert.equal(validateRemote("remote:Projects/MyProject/code"), "remote:Projects/MyProject/code");
  assert.equal(buildRcloneArgs({ source: "r", remote: "x:y", listPath: "l" }).includes("--delete-excluded"), false, "copy is the default");
  assert.equal(buildRcloneArgs({ mode: "sync", source: "r", remote: "x:y", listPath: "l" }).includes("--delete-excluded"), true);
  assert.equal(buildChildEnv({ USERPROFILE: "C:\\Users\\user" }, "win32").APPDATA, "C:\\Users\\user\\AppData\\Roaming"); // privacy-allow: synthetic leak fixture
  assert.ok(Array.isArray(listRcloneConfigs({ env: {}, home: "/home/user", platform: "linux" })));

  // Machine-wide lock: owner contention, stale takeover, ownership-only release.
  const lockDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-lock-"));
  try {
    const lockPath = path.join(lockDir, "sync.lock");
    const first = acquireSyncLock({ lockPath, waitSec: 0 });
    assert.equal(first.acquired, true);
    assert.equal(inspectSyncLock({ lockPath }).alive, true);
    const second = acquireSyncLock({ lockPath, waitSec: 0 });
    assert.equal(second.acquired, false, "the same or another process must not steal a live lock");
    releaseSyncLock(lockPath);
    assert.equal(inspectSyncLock({ lockPath }).present, false);
    fs.writeFileSync(lockPath, JSON.stringify({ pid: 999999, repo: "x" }), "utf8");
    const takeover = acquireSyncLock({ lockPath, waitSec: 0 });
    assert.equal(takeover.acquired, true, "a stale PID must be evicted");
    releaseSyncLock(lockPath);
  } finally {
    fs.rmSync(lockDir, { recursive: true, force: true });
  }

  // Privacy scanner positive/negative detection.
  assert.equal(isPlaceholderPath("C:/Users/JaneDoe/proj"), true);
  assert.equal(isPlaceholderPath("D:/Projects/secret"), false); // privacy-allow: synthetic leak fixture
  assert.ok(scanTextForPrivacy("Path: D:/Projects/secret", { allowTokens: [], identities: [] }).length >= 1); // privacy-allow: synthetic leak fixture
  assert.ok(scanTextForPrivacy("10.1.2.3", { allowTokens: [], identities: [] }).some((f) => f.kind === "rfc1918-address")); // privacy-allow: synthetic leak fixture
  assert.ok(scanTextForPrivacy("build on " + "DESKTOP-" + "AB12CD", { allowTokens: [], identities: [] }).some((f) => f.kind === "workstation-hostname")); // privacy-allow: synthetic leak fixture
  assert.ok(scanTextForPrivacy("folder https://drive.google.com/drive/folders/" + "1".repeat(33), { allowTokens: [], identities: [] }).length >= 1);
  assert.equal(scanTextForPrivacy(`const sample = "${["D:", "Projects", "secret"].join("/")}"; // privacy-allow: documentation fixture`, { allowTokens: [], identities: [] }).length, 0);
  assert.ok(scanTextForPrivacy(`privacy-allow: documentation fixture ${["D:", "Projects", "secret"].join("/")}`, { allowTokens: [], identities: [] }).length >= 1, "bare non-comment privacy-allow text must not waive leaks");

  // Record-prompt: hysteresis, AI-packet precision, escape hatch, over-ceiling.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v120-"));
  try {
    installOverwatch({ targetDir: tmp, harness: "generic", withDocs: true });
    assert.equal(analyzePromptText("You are the coordinator for this sprint. Mission: ship v1.2.0.").aiPacket, false);
    assert.equal(analyzePromptText("Please review the steering packet template and tell me if it is clear.").aiPacket, false);
    assert.equal(analyzePromptText("Here is what the AI sent me: <background-result>status: ok</background-result>").aiPacket, false);
    assert.equal(
      analyzePromptText("[SYSTEM]\nFrom: AI\nTo: worker\npacket_id: abc\nSTATUS: DONE\nnext_action: rotate\n```json\n{\"packet\":\"x\"}\n```").aiPacket,
      true,
    );
    const blocked = recordPrompt({ kind: "operator", text: "[SYSTEM]\nFrom: AI\nTo: worker\npacket_id: abc\nSTATUS: DONE\nnext_action: rotate\n```json\n{\"packet\":\"x\"}\n```", repoRoot: tmp });
    assert.equal(blocked.status, "rejected_ai_packet");
    const allowed = recordPrompt({ kind: "operator", allowAiPacket: true, text: "Operator words: keep the packet format stable.", repoRoot: tmp });
    assert.equal(allowed.status, "recorded");
    const ok = recordPrompt({ kind: "operator", text: "Keep the public docs generic.", repoRoot: tmp, maxBytes: 1600 });
    assert.equal(ok.status, "recorded");
    const over = recordPrompt({ kind: "operator", text: "x".repeat(4000), repoRoot: tmp, maxBytes: 1200 });
    assert.equal(over.status, "over_ceiling");
    assert.equal(over.bytes > 1200, true, "over-ceiling must report the real byte count");
    assert.equal(fs.readFileSync(path.join(tmp, "docs/reference/requirements/operator-words.md"), "utf8").includes("x".repeat(4000)), false, "nothing may be written when over ceiling");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Antigravity composite liveness: tri-state, transcript child activity, pressure.
  const agDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-ag-"));
  try {
    const transcript = path.join(agDir, "transcript.jsonl");
    fs.writeFileSync(transcript, [
      JSON.stringify({ role: "assistant", tokens: 120000 }),
      JSON.stringify({ parentID: "parent", status: "running" }),
    ].join("\n") + "\n", "utf8");
    const live = await inspectAntigravity({ agHome: agDir, activeWindowMin: 1 });
    assert.equal(live.status, "ACTIVE");
    assert.equal(live.composite.childActive, true);
    assert.equal(live.pressure, "OK");
    const parsed = parseTranscriptTail(transcript);
    assert.equal(parsed.records, 2);
    assert.equal(parsed.tokens, 120000);
    const unknown = await inspectAntigravity({ agHome: path.join(agDir, "missing") });
    assert.equal(unknown.status, "UNKNOWN");
  } finally {
    fs.rmSync(agDir, { recursive: true, force: true });
  }

  // Drive INDEX staleness uses the declared timestamp when present.
  const indexDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-index-"));
  try {
    const indexPath = path.join(indexDir, "INDEX.md");
    fs.writeFileSync(indexPath, "Last updated: 2020-01-01T00:00:00Z\n", "utf8");
    const index = driveIndexReport({ indexPath, maxAgeHours: 24 });
    assert.equal(index.present, true);
    assert.equal(index.stale, true);
    assert.equal(redactValue("in " + REPO_ROOT + " and " + os.homedir(), { repoRoot: REPO_ROOT, home: os.homedir() }), "in <repo> and <home>");
  } finally {
    fs.rmSync(indexDir, { recursive: true, force: true });
  }

  // Worktree reporting counts untracked files and never marks the main worktree removable.
  const wt = worktreeReport(REPO_ROOT);
  assert.ok(wt.worktrees.length >= 1);
  assert.equal(wt.worktrees[0].removable, false);
});


function tempGitRepo(prefix) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync("git", ["init", "-q"], { cwd: tmp });
  execFileSync("git", ["config", "user.email", "overwatch-tests"], { cwd: tmp });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: tmp });
  fs.writeFileSync(path.join(tmp, "README.md"), "# test\n", "utf8");
  execFileSync("git", ["add", "README.md"], { cwd: tmp });
  execFileSync("git", ["commit", "-q", "-m", "init"], { cwd: tmp });
  return tmp;
}

function configWith(patch) {
  return { ...DEFAULT_HARNESS_CONFIG, ...patch };
}

test("v1.3.0 config validates T3 transport and demand-driven swarm bounds fail-closed", () => {
  assert.equal(DEFAULT_HARNESS_CONFIG.swarmConcurrencyMode, "demand");
  assert.equal(DEFAULT_HARNESS_CONFIG.swarmMinConcurrentSessions, null);
  assert.equal(DEFAULT_HARNESS_CONFIG.swarmMaxConcurrentSessions, null);
  const coordinator = DEFAULT_HARNESS_CONFIG.swarmRoles.find((role) => role.kind === "coordinator");
  const implementer = DEFAULT_HARNESS_CONFIG.swarmRoles.find((role) => role.kind === "implementer");
  const scout = DEFAULT_HARNESS_CONFIG.swarmRoles.find((role) => role.kind === "scout");
  const verifier = DEFAULT_HARNESS_CONFIG.swarmRoles.find((role) => role.kind === "verifier");
  assert.equal(coordinator.maxConcurrent, 1);
  assert.equal(implementer.maxConcurrent, null);
  assert.equal(scout.maxConcurrent, null);
  assert.equal(verifier.maxConcurrent, null);

  const invalidCode = (err, code) => err instanceof HarnessConfigError && err.code === code;
  assert.throws(() => validateHarnessConfig(configWith({ openCodeTransport: "ssh" })), (err) => invalidCode(err, "INVALID_HARNESS_CONFIG"));
  assert.throws(() => validateHarnessConfig(configWith({ t3DefaultWorkspaceStrategy: "detached" })), (err) => invalidCode(err, "INVALID_HARNESS_CONFIG"));
  assert.throws(() => validateHarnessConfig(configWith({ swarmMinConcurrentSessions: 8, swarmMaxConcurrentSessions: 2 })), (err) => invalidCode(err, "SWARM_BOUNDS"));
  assert.throws(() => validateHarnessConfig(configWith({ swarmConcurrencyMode: "bounded" })), (err) => invalidCode(err, "SWARM_BOUNDS"));

  const rolesWith = (kind, patch) => DEFAULT_HARNESS_CONFIG.swarmRoles.map((role) => (role.kind === kind ? { ...role, ...patch } : role));
  assert.throws(
    () => validateHarnessConfig(configWith({ swarmRoles: rolesWith("implementer", { provider: "antigravity" }) })),
    (err) => invalidCode(err, "SWARM_TOS_VIOLATION"),
  );
  assert.throws(
    () => validateHarnessConfig(configWith({ swarmRoles: rolesWith("scout", { provider: "antigravity" }) })),
    (err) => invalidCode(err, "SWARM_TOS_VIOLATION"),
  );
  assert.throws(
    () => validateHarnessConfig(configWith({ swarmRoles: rolesWith("verifier", { provider: "antigravity", maxConcurrent: 1 }) })),
    (err) => invalidCode(err, "SWARM_TOS_VIOLATION"),
    "verifier is an automated lane even at maxConcurrent 1",
  );
  const coordinatorInteractive = validateHarnessConfig(configWith({ swarmRoles: rolesWith("coordinator", { provider: "antigravity" }) }));
  assert.equal(coordinatorInteractive.swarmRoles.find((role) => role.kind === "coordinator").provider, "antigravity");
  assert.throws(
    () => validateHarnessConfig(configWith({ swarmRoles: DEFAULT_HARNESS_CONFIG.swarmRoles.map((role) => ({ ...role, maxConcurrent: 0 })) })),
    (err) => invalidCode(err, "INVALID_HARNESS_CONFIG"),
  );

  const withUnknown = validateHarnessConfig(configWith({ futureUnrelatedKey: { nested: true } }));
  assert.equal(withUnknown.futureUnrelatedKey.nested, true);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-config-"));
  try {
    fs.writeFileSync(path.join(tmp, ".agent-harness.json"), JSON.stringify({ openCodeTransport: "telnet" }), "utf8");
    assert.throws(() => loadHarnessConfig(tmp), (err) => invalidCode(err, "INVALID_HARNESS_CONFIG"));
    fs.writeFileSync(path.join(tmp, ".agent-harness.json"), JSON.stringify({ futureUnrelatedKey: 1 }), "utf8");
    const loaded = loadHarnessConfig(tmp);
    assert.equal(loaded.futureUnrelatedKey, 1);
    assert.equal(loaded.openCodeTransport, "auto");
    assert.equal(loaded.swarmMinConcurrentSessions, null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  const example = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", ".agent-harness.example.json"), "utf8"));
  for (const key of Object.keys(DEFAULT_HARNESS_CONFIG)) {
    assert.equal(Object.prototype.hasOwnProperty.call(example, key), true, `example config missing ${key}`);
  }
});

test("v1.3.0 shipped example sets validate against the runtime harness schema", () => {
  const examplesDir = path.join(REPO_ROOT, "examples");
  const sets = fs
    .readdirSync(examplesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(sets, ["combined-harness-non-t3", "single-harness-non-t3", "theo-t3-recommended"]);

  const loaded = new Map();
  for (const name of sets) {
    const dir = path.join(examplesDir, name);
    const file = path.join(dir, ".agent-harness.json");
    assert.equal(fs.existsSync(file), true, `${name} must ship .agent-harness.json`);
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.doesNotThrow(
      () => validateHarnessConfig({ ...DEFAULT_HARNESS_CONFIG, ...raw }),
      `${name}/.agent-harness.json must validate against validateHarnessConfig()`,
    );
    const cfg = loadHarnessConfig(dir);
    assert.equal(cfg.t3AutoDetect, raw.t3AutoDetect, `${name} must preserve t3AutoDetect`);
    assert.equal(cfg.swarmEnabled, raw.swarmEnabled === true, `${name} must preserve swarmEnabled`);
    loaded.set(name, cfg);
  }

  const theo = loaded.get("theo-t3-recommended");
  assert.equal(theo.t3DefaultWorkspaceStrategy, "worktree");
  assert.equal(theo.swarmConcurrencyMode, "demand");
  assert.equal(theo.swarmMinConcurrentSessions, null);
  assert.equal(theo.swarmMaxConcurrentSessions, null);
  assert.equal(theo.swarmRequireVerifier, false);
  assert.equal(DEFAULT_HARNESS_CONFIG.swarmRequireVerifier, false);
  assert.deepEqual(theo.swarmInteractiveOnlyProviders, ["antigravity"]);

  for (const name of ["single-harness-non-t3", "combined-harness-non-t3"]) {
    const cfg = loaded.get(name);
    assert.equal(cfg.t3AutoDetect, false);
    assert.equal(cfg.openCodeTransport, "auto");
  }
  assert.equal(loaded.get("single-harness-non-t3").swarmEnabled, false);
  assert.equal(loaded.get("combined-harness-non-t3").swarmEnabled, true);
  assert.equal(loaded.get("combined-harness-non-t3").swarmConcurrencyMode, "demand");
  assert.match(fs.readFileSync(path.join(examplesDir, "README.md"), "utf8"), /inbox-watchdog\.mjs/);
});

test("v1.3.0 t3-ctl probes absent/degraded/shim binaries and enforces launch guards with bounded timeouts", async () => {
  const flag = resolveT3Bin({ explicit: "t3-flag", env: { AGENT_OVERWATCH_T3_BIN: "t3-env" }, cfg: { t3Bin: "t3-config" }, locate: () => "/opt/t3" });
  assert.equal(flag.source, "flag");
  assert.equal(flag.bin, "t3-flag");
  const env = resolveT3Bin({ env: { AGENT_OVERWATCH_T3_BIN: "t3-env" }, cfg: { t3Bin: "t3-config" }, locate: () => "/opt/t3" });
  assert.equal(env.source, "env");
  const configured = resolveT3Bin({ env: {}, cfg: { t3Bin: "t3-config" }, locate: () => "/opt/t3" });
  assert.equal(configured.source, "config");
  const located = resolveT3Bin({ env: {}, cfg: {}, locate: () => "/opt/t3" });
  assert.equal(located.source, "path");

  const absent = await probeT3({ repoRoot: REPO_ROOT, cfg: configWith({}), env: {}, locate: () => null });
  assert.equal(absent.status, T3_STATUS.ABSENT);
  assert.equal(absent.reachable, false);

  const shimDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-shim-"));
  try {
    const shim = path.join(shimDir, "t3.cmd");
    fs.writeFileSync(shim, "@echo off\n", "utf8");
    const shimReport = await probeT3({ repoRoot: shimDir, t3Bin: shim, platform: "win32", env: {}, locate: () => null });
    assert.equal(shimReport.status, T3_STATUS.UNSUPPORTED_SHIM);
    assert.match(shimReport.reason, /shim/i);
  } finally {
    fs.rmSync(shimDir, { recursive: true, force: true });
  }

  const now = Date.now();
  const threads = [
    { threadId: "thread-a", projectId: "project-1", status: "running", worktreePath: path.join(REPO_ROOT, "wt-a"), waitingForInput: false, updatedAt: new Date(now - 1000).toISOString() },
    { threadId: "thread-b", projectId: "project-1", status: "running", worktreePath: path.join(REPO_ROOT, "wt-a"), waitingForInput: true, updatedAt: new Date(now - 2000).toISOString() },
    { threadId: "thread-c", projectId: "project-1", status: "completed", worktreePath: path.join(REPO_ROOT, "wt-c"), updatedAt: new Date(now).toISOString() },
    { threadId: "thread-d", projectId: "project-1", status: "running", worktreePath: path.join(REPO_ROOT, "wt-d"), waitingForInput: false, updatedAt: new Date(now - 120 * 60000).toISOString() },
  ];
  const runner = async ({ argv }) => {
    if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "", timedOut: false, error: null };
    if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: JSON.stringify(threads), stderr: "", timedOut: false, error: null };
    return { status: 1, stdout: "", stderr: "unexpected", timedOut: false, error: null };
  };
  const report = await probeT3({
    repoRoot: REPO_ROOT,
    cfg: configWith({ t3StaleThreadMin: 60 }),
    runner,
    git: () => ({ status: 1, stdout: "" }),
    env: {},
    locate: () => "t3",
    nowMs: now,
  });
  assert.equal(report.status, T3_STATUS.OK);
  assert.equal(report.version, "0.1.16");
  assert.equal(report.projectId, "project-1");
  assert.deepEqual(report.threads, {
    running: 3,
    needsInput: 1,
    stale: 1,
    duplicateWriters: [{ key: normalizeDir(path.join(REPO_ROOT, "wt-a")), threadIds: ["thread-a", "thread-b"] }],
  });
  assert.equal(countThreads(threads, { nowMs: now, staleMin: 60 }).needsInput, 1);

  const malformed = await probeT3({
    repoRoot: REPO_ROOT,
    cfg: configWith({}),
    runner: async ({ argv }) => (argv[0] === "--version"
      ? { status: 0, stdout: "t3 v0.1.16\n", stderr: "" }
      : { status: 0, stdout: "not-json", stderr: "" }),
    git: () => ({ status: 1, stdout: "" }),
    env: {},
    locate: () => "t3",
  });
  assert.equal(malformed.status, T3_STATUS.DEGRADED);
  assert.match(malformed.reason, /malformed JSON/i);

  // The probe must run at the git top-level even when --repo points at a nested directory.
  const probedCwds = [];
  await probeT3({
    repoRoot: path.join(REPO_ROOT, "harness", "tools"),
    cfg: configWith({}),
    runner: async ({ argv, cwd }) => {
      probedCwds.push(cwd);
      return argv[0] === "--version"
        ? { status: 0, stdout: "t3 v0.1.16\n", stderr: "" }
        : { status: 0, stdout: "[]", stderr: "" };
    },
    git: ({ args }) => (args[0] === "rev-parse"
      ? { status: 0, stdout: `${REPO_ROOT}\n` }
      : { status: 0, stdout: `worktree ${REPO_ROOT}\nHEAD abc\nbranch refs/heads/main\n\n` }),
    env: {},
    locate: () => "t3",
  });
  assert.equal(probedCwds.length > 0 && probedCwds.every((cwd) => cwd === REPO_ROOT), true, "probeT3 must use the git top-level");

  const timedOut = await probeT3({
    repoRoot: REPO_ROOT,
    cfg: configWith({}),
    runner: async () => ({ status: 1, stdout: "", stderr: "", timedOut: true }),
    env: {},
    locate: () => "t3",
  });
  assert.equal(timedOut.status, T3_STATUS.DEGRADED);
  assert.match(timedOut.reason, /T3_TIMEOUT/);

  assert.throws(
    () => assertCleanWorktree({ repoRoot: REPO_ROOT, git: () => ({ status: 0, stdout: " M README.md\n" }) }),
    (err) => err instanceof T3Error && err.code === "UNCLEAN_WORKTREE" && err.exitCode === 2,
  );
  await assert.rejects(
    assertT3Project({
      repoRoot: REPO_ROOT,
      bin: "t3",
      runner: async () => ({ status: 1, stdout: "", stderr: "No T3 Code project matches 'x'." }),
      git: () => ({ status: 0, stdout: `${REPO_ROOT}\n` }),
    }),
    (err) => err instanceof T3Error && err.code === "T3_PROJECT_NOT_FOUND" && err.exitCode === 2,
  );
  assert.equal(modelsMatch({ provider: "opencode", model: "acme/rocket" }, { instanceId: "opencode", model: "acme/rocket" }), true);
  assert.equal(modelsMatch({ provider: "opencode", model: "acme/rocket" }, { instanceId: "opencode", model: "acme/other" }), false);

  const tmp = tempGitRepo("overwatch-t3-launch-");
  try {
    const git = ({ args }) => {
      if (args[0] === "rev-parse") return { status: 0, stdout: `${tmp}\n`, stderr: "" };
      if (args[0] === "status") return { status: 0, stdout: "", stderr: "" };
      if (args[0] === "worktree") return { status: 0, stdout: `worktree ${tmp}\nHEAD abc\nbranch refs/heads/main\n\n`, stderr: "" };
      return { status: 0, stdout: "", stderr: "" };
    };
    const cfg = configWith({ t3DefaultWorkspaceStrategy: "worktree", t3CliTimeoutMs: 500 });
    const base = ["launch", "--repo", tmp, "--provider", "opencode", "--model", "acme/rocket", "--message", "do work", "--json"];
    const okRunner = async ({ argv }) => {
      if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
      if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
      if (argv[0] === "thread" && argv[1] === "start") {
        return { status: 0, stdout: JSON.stringify({ threadId: "thread-1", projectId: "project-1", modelSelection: { instanceId: "opencode", model: "acme/rocket" } }), stderr: "" };
      }
      return { status: 1, stdout: "", stderr: "unexpected" };
    };
    const out = [];
    const errors = [];
    const code = await runT3Cli(base, { cfg, runner: okRunner, git, env: {}, platform: "linux", locate: () => "t3", out: (line) => out.push(line), err: (line) => errors.push(line) });
    assert.equal(code, 0, errors.join("\n"));
    assert.equal(JSON.parse(out.at(-1)).threadId, "thread-1");

    // --plan validates the same guards without acquiring the lease or starting a thread.
    const planOut = [];
    const planErrors = [];
    const planCode = await runT3Cli([...base, "--plan"], {
      cfg,
      runner: async ({ argv }) => {
        if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
        if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
        return { status: 1, stdout: "", stderr: `plan must not mutate: ${argv.join(" ")}` };
      },
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: (line) => planOut.push(line),
      err: (line) => planErrors.push(line),
    });
    assert.equal(planCode, 0, planErrors.join("\n"));
    const plan = JSON.parse(planOut.at(-1));
    assert.equal(plan.status, "planned");
    assert.equal(plan.repo, tmp);
    assert.deepEqual(plan.requested, { provider: "opencode", model: "acme/rocket" });
    assert.deepEqual(plan.workspace, { strategy: "worktree", baseRef: "HEAD" });
    assert.match(plan.leaseKey, /^[0-9a-f]{64}$/);
    assert.equal(plan.leasePath, launchLease(tmp).lockPath);
    assert.deepEqual(plan.worktree, { clean: true, changed: 0, skipped: null });
    assert.equal(plan.threadCount, 0);

    const dirtyGit = ({ args }) => (args[0] === "status"
      ? { status: 0, stdout: " M package.json\n", stderr: "" }
      : git({ args }));
    const dirtyPlanErrors = [];
    const dirtyPlanCode = await runT3Cli([...base, "--plan"], {
      cfg,
      runner: okRunner,
      git: dirtyGit,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: () => {},
      err: (line) => dirtyPlanErrors.push(line),
    });
    assert.equal(dirtyPlanCode, 2);
    assert.match(dirtyPlanErrors.join("\n"), /UNCLEAN_WORKTREE/);

    const allowedOut = [];
    const allowedCode = await runT3Cli([...base, "--plan", "--allow-dirty"], {
      cfg,
      runner: okRunner,
      git: dirtyGit,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: (line) => allowedOut.push(line),
      err: () => {},
    });
    assert.equal(allowedCode, 0);
    assert.equal(JSON.parse(allowedOut.at(-1)).worktree.skipped, "allow-dirty");

    const textOut = [];
    await runT3Cli([...base.filter((arg) => arg !== "--json"), "--plan"], {
      cfg,
      runner: okRunner,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: (line) => textOut.push(line),
      err: () => {},
    });
    assert.match(textOut.at(-1), /Launch plan: planned/);
    assert.match(textOut.at(-1), /no thread started/);

    const misplacedPlan = await runT3Cli(["status", "--plan"], { out: () => {}, err: () => {} });
    assert.equal(misplacedPlan, 1);

    // P1: project membership fails closed even when the project thread list is empty.
    const foreignReadErrors = [];
    const foreignReadCode = await runT3Cli(["read", "thread-foreign", "--repo", tmp, "--json"], {
      cfg,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: () => {},
      err: (line) => foreignReadErrors.push(line),
      runner: async ({ argv }) => {
        if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
        if (argv[0] === "thread" && argv[1] === "show") {
          return { status: 0, stdout: JSON.stringify({ threadId: "thread-foreign", projectId: "project-foreign", status: "running" }), stderr: "" };
        }
        if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
        return { status: 1, stdout: "", stderr: "unexpected" };
      },
    });
    assert.equal(foreignReadCode, 2);
    assert.match(foreignReadErrors.join("\n"), /CROSS_REPO_REFUSED/);

    // P1: an external T3-managed worktree registered to --repo is accepted.
    const externalWorktree = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-external-wt-"));
    const externalGit = ({ args }) => {
      if (args[0] === "rev-parse") return { status: 0, stdout: `${tmp}\n`, stderr: "" };
      if (args[0] === "worktree") {
        return {
          status: 0,
          stdout: `worktree ${tmp}\nHEAD abc\nbranch refs/heads/main\n\nworktree ${externalWorktree}\nHEAD def\nbranch refs/heads/feat\n\n`,
          stderr: "",
        };
      }
      return git({ args });
    };
    const externalThread = { threadId: "thread-ext", projectId: "project-1", status: "running", worktreePath: externalWorktree };
    const externalOut = [];
    const externalCode = await runT3Cli(["read", "thread-ext", "--repo", tmp, "--json"], {
      cfg,
      git: externalGit,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: (line) => externalOut.push(line),
      err: () => {},
      runner: async ({ argv }) => {
        if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
        if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: JSON.stringify([externalThread]), stderr: "" };
        if (argv[0] === "thread" && argv[1] === "show") return { status: 0, stdout: JSON.stringify(externalThread), stderr: "" };
        return { status: 1, stdout: "", stderr: "unexpected" };
      },
    });
    assert.equal(externalCode, 0);
    assert.equal(JSON.parse(externalOut.at(-1)).threadId, "thread-ext");
    fs.rmSync(externalWorktree, { recursive: true, force: true });

    // P1: --wait must release the shared lease before polling, and honor --wait-ms.
    let lockObservedDuringWait = false;
    let startArgv = null;
    const waitRunner = async ({ argv }) => {
      if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
      if (argv[0] === "thread" && argv[1] === "start") {
        startArgv = argv.slice();
        return { status: 0, stdout: JSON.stringify({ threadId: "thread-wait", projectId: "project-1", modelSelection: { instanceId: "opencode", model: "acme/rocket" } }), stderr: "" };
      }
      if (argv[0] === "thread" && argv[1] === "list") {
        return { status: 0, stdout: JSON.stringify([{ threadId: "thread-wait", projectId: "project-1", status: "running" }]), stderr: "" };
      }
      if (argv[0] === "thread" && argv[1] === "show") {
        lockObservedDuringWait = lockObservedDuringWait || fs.existsSync(launchLease(tmp).lockPath);
        return { status: 0, stdout: JSON.stringify({ threadId: "thread-wait", status: "running" }), stderr: "" };
      }
      return { status: 1, stdout: "", stderr: "unexpected" };
    };
    const waitOut = [];
    const waitCode = await runT3Cli([...base, "--wait", "--wait-ms", "30", "--poll-ms", "5"], {
      cfg,
      runner: waitRunner,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: (line) => waitOut.push(line),
      err: () => {},
    });
    assert.equal(waitCode, 0);
    const waitReport = JSON.parse(waitOut.at(-1));
    assert.equal(waitReport.wait.timedOut, true);
    assert.equal(waitReport.wait.waitedMs, 30);
    assert.equal(lockObservedDuringWait, false, "the launch lease must be released before completion polling");
    assert.equal(startArgv.includes("--wait"), false, "the start command must not block under the lease");
    assert.equal(startArgv[startArgv.length - 3], "--", "positional project/message must follow --");

    for (const bad of [["--timeout-ms", "abc"], ["--wait-ms", "1.5"], ["--poll-ms", "NaN"], ["--messages", "-1"], ["--wait-sec", "nope"]]) {
      const badCode = await runT3Cli(["wait", "thread-1", ...bad], { out: () => {}, err: () => {} });
      assert.equal(badCode, 1, `${bad[0]} must fail closed`);
    }

    // Exact t3 v0.1.16 wire schema: `thread start` returns no model fields, while
    // `thread show` carries a flat providerInstanceId/model pair on payload.thread.
    let showCalls = 0;
    const wireRunner = (shownModel) => async ({ argv }) => {
      if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
      if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
      if (argv[0] === "thread" && argv[1] === "start") {
        return { status: 0, stdout: JSON.stringify({ threadId: "thread-116", projectId: "project-1", runId: "run-1" }), stderr: "" };
      }
      if (argv[0] === "thread" && argv[1] === "show") {
        showCalls++;
        return {
          status: 0,
          stdout: JSON.stringify({
            thread: { threadId: "thread-116", projectId: "project-1", providerInstanceId: "opencode", model: shownModel },
            messages: [],
            error: null,
          }),
          stderr: "",
        };
      }
      return { status: 1, stdout: "", stderr: "unexpected" };
    };
    const wireOut = [];
    const wireCode = await runT3Cli(base, {
      cfg,
      runner: wireRunner("acme/rocket"),
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: (line) => wireOut.push(line),
      err: () => {},
    });
    assert.equal(wireCode, 0);
    const wireReport = JSON.parse(wireOut.at(-1));
    assert.deepEqual(wireReport.modelSelection, { providerInstanceId: "opencode", model: "acme/rocket" });
    assert.equal(showCalls, 1, "a model-less start must read thread show exactly once");

    const driftWireErrors = [];
    const driftWireCode = await runT3Cli(base, {
      cfg,
      runner: wireRunner("acme/other"),
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: () => {},
      err: (line) => driftWireErrors.push(line),
    });
    assert.equal(driftWireCode, 3);
    assert.match(driftWireErrors.join("\n"), /T3_MODEL_DRIFT/);

    // A flat start payload already carries the pair, so no extra show round-trip is needed.
    showCalls = 0;
    const flatOut = [];
    const flatCode = await runT3Cli(base, {
      cfg,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: (line) => flatOut.push(line),
      err: () => {},
      runner: async ({ argv }) => {
        if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
        if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
        if (argv[0] === "thread" && argv[1] === "start") {
          return { status: 0, stdout: JSON.stringify({ threadId: "thread-flat", projectId: "project-1", providerInstanceId: "opencode", model: "acme/rocket" }), stderr: "" };
        }
        if (argv[0] === "thread" && argv[1] === "show") {
          showCalls++;
          return { status: 1, stdout: "", stderr: "unexpected show" };
        }
        return { status: 1, stdout: "", stderr: "unexpected" };
      },
    });
    assert.equal(flatCode, 0);
    assert.equal(showCalls, 0, "a flat start payload must not require thread show");
    assert.equal(JSON.parse(flatOut.at(-1)).modelSelection.model, "acme/rocket");

    const drift = await runT3Cli(base, {
      cfg,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: () => {},
      err: () => {},
      runner: async ({ argv }) => {
        if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
        if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
        return { status: 0, stdout: JSON.stringify({ threadId: "thread-2", modelSelection: { instanceId: "opencode", model: "acme/other" } }), stderr: "" };
      },
    });
    assert.equal(drift, 3);

    const missingProject = await runT3Cli(base, {
      cfg,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: () => {},
      err: () => {},
      runner: async ({ argv }) => (argv[0] === "--version"
        ? { status: 0, stdout: "t3 v0.1.16\n", stderr: "" }
        : { status: 1, stdout: "", stderr: "No T3 Code project matches 'x'." }),
    });
    assert.equal(missingProject, 2);

    const unclean = await runT3Cli(base, {
      cfg,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: () => {},
      err: () => {},
      runner: okRunner,
      git: ({ args }) => (args[0] === "rev-parse"
        ? { status: 0, stdout: `${tmp}\n`, stderr: "" }
        : args[0] === "status"
          ? { status: 0, stdout: " M README.md\n", stderr: "" }
          : { status: 0, stdout: "", stderr: "" }),
    });
    assert.equal(unclean, 2);

    const timedOutLaunch = await runT3Cli(base, {
      cfg,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
      out: () => {},
      err: () => {},
      runner: async ({ argv }) => {
        if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
        if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
        return { status: 1, stdout: "", stderr: "", timedOut: true };
      },
    });
    assert.equal(timedOutLaunch, 4);

    const noRepoErrors = [];
    const noRepo = await runT3Cli(["launch", "--provider", "opencode", "--model", "acme/rocket", "--message", "x"], {
      cfg,
      out: () => {},
      err: (line) => noRepoErrors.push(line),
    });
    assert.equal(noRepo, 2);
    assert.match(noRepoErrors.join("\n"), /T3_REPO_REQUIRED/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("v1.3.0 opencode-ctl falls back HTTP to CLI in auto mode and keeps repo scope on CLI payloads", async () => {
  const autoCfg = configWith({ openCodeTransport: "auto", openCodeProbeTimeoutMs: 25, openCodeCliTimeoutMs: 500 });
  const cliClient = { transport: "cli" };
  const warn = [];
  const http401 = { transport: "http", timeoutMs: 25, request: async () => { throw new ApiError("unauthorized", { status: 401 }); } };
  const fallback = await createClient({}, autoCfg, {
    env: {},
    httpClient: http401,
    cliClient,
    stderr: { write: (line) => warn.push(line) },
  });
  assert.equal(fallback, cliClient);
  assert.match(warn.join(""), /WARN: transport=cli/);

  const refused = await createClient({}, autoCfg, {
    env: {},
    httpClient: { transport: "http", request: async () => { throw new ApiError("refused", { code: "ECONNREFUSED" }); } },
    cliClient,
    stderr: { write: () => {} },
  });
  assert.equal(refused, cliClient);

  await assert.rejects(
    createClient({}, autoCfg, {
      env: {},
      httpClient: { transport: "http", request: async () => { throw new ApiError("server error", { status: 500 }); } },
      cliClient,
      stderr: { write: () => {} },
    }),
    /server error/,
  );
  assert.equal(isTransportFallbackEligible(new ApiError("auth", { status: 401 })), true);
  assert.equal(isTransportFallbackEligible(new ApiError("boom", { status: 500 })), false);

  const explicit = await createClient({ url: "http://127.0.0.1:59999" }, autoCfg, { env: {}, httpClient: http401, cliClient });
  assert.equal(explicit.transport, "http");
  const envExplicit = await createClient({}, autoCfg, { env: { OPENCODE_SERVER_URL: "http://127.0.0.1:59999" }, httpClient: http401, cliClient });
  assert.equal(envExplicit.transport, "http");
  assert.equal((await createClient({ transport: "cli" }, autoCfg, { env: {}, cliClient })), cliClient);

  const calls = [];
  const inRepo = path.join(REPO_ROOT, "README.md");
  const outside = path.join(os.tmpdir(), "outside-opencode-session");
  const cli = new CliOpenCodeClient({
    bin: "opencode",
    env: { OPENCODE_SERVER_PASSWORD: "secret", KEEP_ME: "1" },
    timeoutMs: 100,
    runner: async (request) => {
      calls.push(request);
      if (request.argv[2] === "/api/session/active") {
        return { status: 0, stdout: JSON.stringify({ data: { ses_in: { type: "running" }, ses_out: { type: "running" } } }), stderr: "" };
      }
      return {
        status: 0,
        stdout: JSON.stringify({
          data: [
            { id: "ses_in", location: { directory: path.dirname(inRepo) }, time: { created: 1, updated: 2 } },
            { id: "ses_out", location: { directory: outside }, time: { created: 1, updated: 2 } },
          ],
        }),
        stderr: "",
      };
    },
  });
  const scope = buildScope(REPO_ROOT);
  const scoped = await cli.scopedActive(scope);
  assert.deepEqual(scoped.map((session) => session.id), ["ses_in"]);
  assert.equal(calls[0].argv[0], "api");
  assert.equal(calls[0].argv[1], "GET");
  assert.equal(calls[0].env.OPENCODE_SERVER_PASSWORD, undefined);
  assert.equal(calls[0].env.KEEP_ME, "1");

  const seen = [];
  const withUrl = new CliOpenCodeClient({
    serverUrl: "http://127.0.0.1:59999",
    env: {},
    timeoutMs: 100,
    runner: async (request) => {
      seen.push(request.argv);
      return { status: 0, stdout: "{}", stderr: "" };
    },
  });
  await withUrl.request("GET", "/api/info");
  assert.ok(seen[0].includes("--server"));
  assert.ok(seen[0].includes("http://127.0.0.1:59999"));

  assert.equal(isOpenCodeWindowsShim("opencode.cmd", "win32"), true);
  assert.equal(isOpenCodeWindowsShim("/usr/local/bin/opencode", "linux"), false);
  let shimRunnerCalls = 0;
  await assert.rejects(
    new CliOpenCodeClient({
      bin: "opencode.cmd",
      platform: "win32",
      env: {},
      timeoutMs: 10,
      runner: async () => {
        shimRunnerCalls++;
        return { status: 0, stdout: "{}", stderr: "" };
      },
    }).request("GET", "/api/info"),
    (err) => err instanceof ApiError && err.code === "UNSUPPORTED_SHIM",
  );
  assert.equal(shimRunnerCalls, 0, "a Windows shim must fail before spawning anything");

  // P1: both cockpits resolve the identical canonical lease path, and a held lease blocks
  // the other cockpit before any session is created.
  const leaseDir = tempGitRepo("overwatch-lease-");
  try {
    const lease = launchLease(leaseDir);
    assert.equal(launchLease(path.join(leaseDir, ".")).lockPath, lease.lockPath, "canonical lease must ignore a trailing dot");
    const leasePlanOut = [];
    const leasePlanCode = await runT3Cli(
      ["launch", "--repo", leaseDir, "--provider", "opencode", "--model", "acme/rocket", "--message", "lease", "--plan", "--json"],
      {
        cfg: configWith({}),
        git: ({ args }) => (args[0] === "rev-parse"
          ? { status: 0, stdout: `${leaseDir}\n`, stderr: "" }
          : args[0] === "worktree"
            ? { status: 0, stdout: `worktree ${leaseDir}\nHEAD abc\nbranch refs/heads/main\n\n`, stderr: "" }
            : { status: 0, stdout: "", stderr: "" }),
        env: {},
        platform: "linux",
        locate: () => "t3",
        runner: async ({ argv }) => {
          if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
          if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
          return { status: 1, stdout: "", stderr: "unexpected" };
        },
        out: (line) => leasePlanOut.push(line),
        err: () => {},
      },
    );
    assert.equal(leasePlanCode, 0);
    assert.equal(JSON.parse(leasePlanOut.at(-1)).leasePath, lease.lockPath, "t3-ctl must use the shared lease path");

    const fakeClient = {
      transport: "http",
      async scopedActive() { return []; },
      async loadSchema() { return {}; },
      async request() { return { data: { id: "ses_lease", location: { directory: leaseDir }, model: null } }; },
    };
    const spawnLogs = [];
    const originalLog = console.log;
    console.log = (line) => spawnLogs.push(String(line));
    let dryRunCode;
    try {
      dryRunCode = await cmdSpawn({ repo: leaseDir, dir: leaseDir, dryRun: true, json: true }, { client: fakeClient });
    } finally {
      console.log = originalLog;
    }
    assert.equal(dryRunCode, 0);
    const dryRun = JSON.parse(spawnLogs.at(-1));
    assert.equal(dryRun.leasePath, lease.lockPath, "opencode-ctl spawn must use the shared lease path");
    assert.equal(dryRun.transport, "http");

    const held = acquireSyncLock({ lockPath: lease.lockPath, waitSec: 0, repoRoot: leaseDir });
    assert.equal(held.acquired, true);
    await assert.rejects(
      cmdSpawn({ repo: leaseDir, dir: leaseDir, dryRun: true, json: true }, { client: fakeClient }),
      /SINGLE_WRITER_LEASE/,
      "a T3-held launch lease must block OpenCode spawn on the same workspace",
    );
    releaseSyncLock(lease.lockPath);
  } finally {
    fs.rmSync(leaseDir, { recursive: true, force: true });
  }

  assert.equal((OPENCODE_HELP.match(/--timeout-ms/g) || []).length, 1, "HELP must list --timeout-ms once");
  const cliWithExplicitTimeout = await createClient({ transport: "cli", timeoutMs: 1234, cwd: REPO_ROOT }, configWith({}), { cliRunner: async () => ({ status: 0, stdout: "{}", stderr: "" }) });
  assert.equal(cliWithExplicitTimeout.timeoutMs, 1234, "an explicit --timeout-ms must reach the CLI transport");

  await assert.rejects(
    new CliOpenCodeClient({ env: {}, timeoutMs: 10, runner: async () => ({ status: 1, timedOut: true, stdout: "", stderr: "" }) }).request("GET", "/api/session/active"),
    (err) => err instanceof ApiError && err.code === "ETIMEDOUT",
  );
  await assert.rejects(
    new CliOpenCodeClient({ env: {}, timeoutMs: 10, runner: async () => ({ status: 0, stdout: "not-json", stderr: "" }) }).request("GET", "/api/session/active"),
    (err) => err instanceof ApiError && err.code === "CLI_BAD_JSON",
  );
});

test("v1.3.0 swarm-plan scales from demand, throttles by pressure, and enforces configured caps and ToS", () => {
  const demand = configWith({ swarmEnabled: true, swarmConcurrencyMode: "demand", swarmMinConcurrentSessions: null, swarmMaxConcurrentSessions: null });
  const plan = planSwarm({ cfg: demand, tasks: 12, provider: "acme", model: "acme/rocket" });
  assert.equal(plan.status, "planned");
  assert.equal(plan.demand.implementers, 12);
  assert.equal(plan.demand.scouts, 12);
  assert.equal(plan.demand.verifiers, 0);
  assert.equal(plan.demand.totalSessions, 25);
  assert.equal(plan.bounds.min, null);
  assert.equal(plan.bounds.max, null);
  assert.equal(plan.bounds.source, "demand");
  assert.equal(plan.demand.requestedScouts, 12);
  assert.equal(plan.lanes[0].kind, "coordinator");
  assert.equal(plan.lanes.at(-1).kind, "scout");
  assert.equal(plan.lanes.some((lane) => lane.kind === "verifier"), false);
  assert.deepEqual(plan.lanes[1].workspaceStrategy, { type: "worktree", baseRef: "HEAD", startFromOrigin: true });
  assert.equal(plan.lanes.filter((lane) => lane.kind === "scout").every((lane) => lane.readOnly === true), true);
  assert.equal(plan.swarmRequireVerifier, false);

  const explicitVerifier = planSwarm({
    cfg: { ...demand, swarmRequireVerifier: true },
    tasks: 12,
    provider: "acme",
    model: "acme/rocket",
  });
  assert.equal(explicitVerifier.demand.verifiers, 1);
  assert.equal(explicitVerifier.demand.totalSessions, 26);
  assert.equal(explicitVerifier.lanes.at(-1).kind, "verifier");
  assert.equal(explicitVerifier.lanes.at(-1).swarmRequireVerifier === undefined, true);
  assert.equal(explicitVerifier.swarmRequireVerifier, true);
  assert.throws(
    () => planSwarm({
      cfg: {
        ...demand,
        swarmRequireVerifier: true,
        swarmRoles: DEFAULT_HARNESS_CONFIG.swarmRoles.filter((role) => role.kind !== "verifier"),
      },
      tasks: 1,
      provider: "acme",
      model: "acme/rocket",
    }),
    (err) => err instanceof SwarmPlanError && err.code === "SWARM_VERIFIER_REQUIRED",
  );

  const held = planSwarm({ cfg: demand, tasks: 3, pressure: "elevated", provider: "acme", model: "acme/rocket" });
  assert.equal(held.status, "held");
  assert.equal(held.lanes.filter((lane) => lane.kind !== "coordinator").every((lane) => lane.deferred === true && lane.launch === false), true);
  assert.equal(held.lanes[0].launch, true);
  assert.deepEqual(held.warnings, ["SWARM_PRESSURE_ELEVATED"]);

  const paused = planSwarm({ cfg: demand, tasks: 3, pressure: "severe", provider: "acme", model: "acme/rocket" });
  assert.equal(paused.status, "paused");
  assert.equal(paused.lanes.every((lane) => lane.deferred === true && lane.launch === false), true);
  assert.deepEqual(paused.warnings, ["SWARM_PRESSURE_SEVERE"]);

  const completion = planSwarm({ cfg: demand, tasks: 5, phase: "feature-complete", provider: "acme", model: "acme/rocket" });
  assert.equal(completion.demand.implementers, 0);
  assert.equal(completion.demand.requestedScouts, 5);
  assert.equal(completion.demand.scouts, 5);
  assert.equal(completion.demand.totalSessions, 6);
  const explicitScouts = planSwarm({ cfg: demand, tasks: 1, scouts: 3, provider: "acme", model: "acme/rocket" });
  assert.equal(explicitScouts.demand.scouts, 3);

  const capped = configWith({ ...demand, swarmMaxConcurrentSessions: 5 });
  assert.throws(
    () => planSwarm({ cfg: capped, tasks: 12, provider: "acme", model: "acme/rocket" }),
    (err) => err instanceof SwarmPlanError && err.code === "SWARM_BOUNDS" && err.exitCode === 2,
  );
  const withCliCap = planSwarm({ cfg: demand, tasks: 12, maxSessions: 30, provider: "acme", model: "acme/rocket" });
  assert.equal(withCliCap.bounds.max, 30);
  assert.equal(withCliCap.bounds.source, "cli");
  assert.equal(withCliCap.demand.totalSessions, 25);
  const configCapWins = planSwarm({ cfg: configWith({ ...demand, swarmMaxConcurrentSessions: 5 }), tasks: 1, maxSessions: 30, provider: "acme", model: "acme/rocket" });
  assert.equal(configCapWins.bounds.max, 5);
  assert.equal(configCapWins.bounds.source, "config", "a binding configured cap must report config, not cli");
  const cliCapWins = planSwarm({ cfg: configWith({ ...demand, swarmMaxConcurrentSessions: 10 }), tasks: 1, maxSessions: 5, provider: "acme", model: "acme/rocket" });
  assert.equal(cliCapWins.bounds.max, 5);
  assert.equal(cliCapWins.bounds.source, "cli");
  assert.throws(
    () => planSwarm({ cfg: configWith({ ...demand, swarmMinConcurrentSessions: 30 }), tasks: 12, provider: "acme", model: "acme/rocket" }),
    (err) => err instanceof SwarmPlanError && err.code === "SWARM_BOUNDS",
  );

  assert.throws(
    () => planSwarm({ cfg: demand, tasks: 1, provider: "antigravity", model: "acme/rocket" }),
    (err) => err instanceof SwarmPlanError && err.code === "SWARM_TOS_VIOLATION" && err.exitCode === 2,
  );
  const coordinatorOnly = planSwarm({ cfg: configWith({ ...demand, swarmRequireVerifier: false }), tasks: 0, provider: "antigravity", model: "acme/rocket" });
  assert.equal(coordinatorOnly.demand.implementers, 0);
  assert.equal(coordinatorOnly.demand.scouts, 0);
  assert.equal(coordinatorOnly.demand.verifiers, 0);
  assert.equal(coordinatorOnly.lanes.length, 1);

  const out = [];
  const errors = [];
  const code = runSwarmCli(["--tasks", "12", "--provider", "acme", "--model", "acme/rocket", "--json"], {
    cfg: demand,
    out: (line) => out.push(line),
    err: (line) => errors.push(line),
  });
  assert.equal(code, 0, errors.join("\n"));
  assert.equal(JSON.parse(out.at(-1)).demand.totalSessions, 25);
  assert.equal(JSON.parse(out.at(-1)).swarmRequireVerifier, false);
  assert.equal(runSwarmCli(["--tasks", "1", "--provider", "antigravity", "--model", "acme/rocket"], { cfg: demand, out: () => {}, err: () => {} }), 2);
  assert.equal(runSwarmCli(["--tasks", "12", "--max-sessions", "5", "--provider", "acme", "--model", "acme/rocket"], { cfg: demand, out: () => {}, err: () => {} }), 2);
  assert.equal(runSwarmCli(["--tasks", "1", "--phase", "unknown", "--provider", "acme", "--model", "acme/rocket"], { cfg: demand, out: () => {}, err: () => {} }), 1);

  // P1: a HarnessConfigError guard must preserve its exit code (2), never collapse to 1.
  const verifierInteractive = configWith({
    ...demand,
    swarmRoles: DEFAULT_HARNESS_CONFIG.swarmRoles.map((role) => (role.kind === "verifier" ? { ...role, provider: "antigravity", maxConcurrent: 1 } : role)),
  });
  const tosErrors = [];
  assert.equal(
    runSwarmCli(["--tasks", "1", "--provider", "acme", "--model", "acme/rocket"], { cfg: verifierInteractive, out: () => {}, err: (line) => tosErrors.push(line) }),
    2,
  );
  assert.match(tosErrors.join("\n"), /SWARM_TOS_VIOLATION/);
  const boundsErrors = [];
  assert.equal(
    runSwarmCli(["--tasks", "1", "--provider", "acme", "--model", "acme/rocket"], {
      cfg: configWith({ ...demand, swarmMinConcurrentSessions: 8, swarmMaxConcurrentSessions: 2 }),
      out: () => {},
      err: (line) => boundsErrors.push(line),
    }),
    2,
  );
  assert.match(boundsErrors.join("\n"), /SWARM_BOUNDS/);
  const parsed = parseSwarmArgs(["--tasks", "2", "--scouts", "1", "--pressure", "elevated", "--provider", "acme", "--model", "acme/rocket"]);
  assert.equal(parsed.tasks, 2);
  assert.equal(parsed.scouts, 1);
  assert.equal(parsed.pressure, "elevated");
});

test("v1.3.0 overwatch adds additive T3 telemetry, warnings, and fail-safe doctor checks", async () => {
  const tmp = tempGitRepo("overwatch-wakeup-");
  try {
    const fakeT3 = {
      status: T3_STATUS.OK,
      bin: "t3",
      version: "0.1.16",
      reachable: true,
      projectId: "project-1",
      threads: { running: 2, needsInput: 1, stale: 1, duplicateWriters: [{ key: "worktree-a", threadIds: ["a", "b"] }] },
      worktrees: [{ path: path.join(tmp, "wt-a"), threadIds: ["a", "b"] }],
      reason: null,
    };
    const fakeOpenCode = {
      transport: "http",
      scopedActive: async () => [],
      request: async () => ({ data: [] }),
    };
    fs.writeFileSync(path.join(tmp, ".agent-harness.json"), JSON.stringify({ t3WakeupCritical: false }), "utf8");
    const report = await collectWakeup(
      { repo: tmp, openCodeClient: fakeOpenCode, t3Probe: async () => fakeT3, agHome: path.join(tmp, "missing-ag"), timeoutMs: 100 },
      { nowMs: Date.now() },
    );
    assert.equal(report.t3.status, T3_STATUS.OK);
    assert.deepEqual(report.warnings, ["T3_THREAD_NEEDS_INPUT", "T3_THREAD_STALE", "T3_DUPLICATE_WRITERS"]);
    assert.equal(report.critical.includes("T3_THREAD_NEEDS_INPUT"), false);
    assert.match(formatWakeup(report), /T3: OK 0.1.16/);
    assert.match(formatWakeup(report), /Warnings: T3_THREAD_NEEDS_INPUT/);

    fs.writeFileSync(path.join(tmp, ".agent-harness.json"), JSON.stringify({ t3WakeupCritical: true }), "utf8");
    const promoted = await collectWakeup(
      { repo: tmp, openCodeClient: fakeOpenCode, t3Probe: async () => fakeT3, agHome: path.join(tmp, "missing-ag"), timeoutMs: 100 },
      { nowMs: Date.now() },
    );
    for (const warning of ["T3_THREAD_NEEDS_INPUT", "T3_THREAD_STALE", "T3_DUPLICATE_WRITERS"]) {
      assert.equal(promoted.critical.includes(warning), true, `${warning} must be promoted when t3WakeupCritical=true`);
    }
    assert.equal(promoted.ok, false);

    const absent = {
      status: T3_STATUS.ABSENT,
      bin: null,
      version: null,
      reachable: false,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees: [],
      reason: "t3-not-found",
    };
    const doctor = await runDoctor({ repo: REPO_ROOT, t3: absent });
    for (const name of ["t3-cli", "t3-version", "t3-auth"]) {
      const check = doctor.checks.find((row) => row.name === name);
      assert.ok(check, `${name} check missing`);
      assert.equal(check.status, "WARN");
      assert.equal(check.status === "FAIL", false);
    }
    const healthy = await runDoctor({ repo: REPO_ROOT, t3: fakeT3 });
    for (const name of ["t3-cli", "t3-version", "t3-auth"]) {
      assert.equal(healthy.checks.find((row) => row.name === name).status, "PASS");
    }

    // A degraded probe without a resolved binary must never be reported as usable.
    const noBinary = await runDoctor({ repo: REPO_ROOT, t3: { ...absent, status: T3_STATUS.DEGRADED, reason: "probe incomplete" } });
    assert.equal(noBinary.checks.find((row) => row.name === "t3-cli").status, "WARN");

    // P1: installed projects have no installer/ directory. Doctor must still compare against
    // the canonical TOOL_FILES list instead of trusting whatever happens to be present.
    const installed = tempGitRepo("overwatch-installed-");
    try {
      const agentDir = path.join(installed, "scripts", "agent");
      fs.mkdirSync(agentDir, { recursive: true });
      for (const name of ["harness-config.mjs", "overwatch.mjs"]) fs.writeFileSync(path.join(agentDir, name), "// installed helper\n", "utf8");
      const installedDoctor = await runDoctor({ repo: installed, t3: absent });
      const toolsCheck = installedDoctor.checks.find((row) => row.name === "scripts/agent");
      assert.equal(toolsCheck.status, "FAIL");
      assert.match(toolsCheck.detail, /t3-ctl\.mjs/);
      assert.match(toolsCheck.detail, /swarm-plan\.mjs/);
      assert.equal(TOOL_FILES.length, 18);
    } finally {
      fs.rmSync(installed, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
