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
import { recordPrompt, sanitizePromptText } from "../harness/tools/record-prompt.mjs";
import { auditDocs, detectLineEncodingCorruption } from "../harness/tools/audit-guard.mjs";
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
  assert.match(handoffTpl, /Verified Evidence/);
  assert.match(handoffTpl, /Coupled Metrics/);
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
  const promptTpl = fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", "PROMPT.template.md"), "utf8");
  const pcSkill = fs.readFileSync(path.join(REPO_ROOT, "orchestrator", "skills", "pc-dev-workspace", "SKILL.md"), "utf8");
  const ocSkill = fs.readFileSync(path.join(REPO_ROOT, "orchestrator", "skills", "opencode-agent", "SKILL.md"), "utf8");

  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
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

test("v1.1.5 hardening: minimal Remote MCP, six-part Drive layout with Freshness Gate, verbatim operator words gate, dual-harness pairing, and Main Coordinator Session hierarchy", () => {
  const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
  const agentsTpl = read("harness/templates/AGENTS.md");
  const handoffTpl = read("harness/templates/HANDOFF.template.md");
  const promptTpl = read("harness/templates/PROMPT.template.md");
  const pcSkill = read("orchestrator/skills/pc-dev-workspace/SKILL.md");
  const ocSkill = read("orchestrator/skills/opencode-agent/SKILL.md");
  const agSkill = read("orchestrator/skills/antigravity-agent/SKILL.md");
  const driveSkill = read("orchestrator/skills/project-drive-sync/SKILL.md");
  const wakeupWf = read("orchestrator/workflows/scheduled-wakeup.md");
  const recoveryWf = read("orchestrator/workflows/recovery-playbooks.md");
  const superviseDoc = read("docs/how-to/supervise-from-web-ai.md");
  const rotateDoc = read("docs/how-to/rotate-sessions-safely.md");
  const contextDoc = read("docs/explanation/context-engineering.md");
  const releaseNotes = read("docs/releases/v1.1.5.md");
  const scaffoldWords = read("harness/templates/docs-scaffold/operator-words.md");

  // Requirement 1: minimal Remote MCP with harness-first offload.
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
  ]) {
    assert.match(text, /Remote MCP/, `${label} must scope Remote MCP`);
    assert.match(text, /minimal/i, `${label} must keep Remote MCP minimal`);
    assert.match(text, /offload/i, `${label} must offload heavy lifting to the local harness`);
  }
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    assert.match(text, /local harness/i, `${label} must assign heavy lifting to the local harness`);
  }
  assert.match(wakeupWf, /dispatch local harness/i, "scheduled wakeup must dispatch local harness jobs");
  assert.match(driveSkill, /Full-resolution audits:\*\* The local harness runs the multi-image audit/is, "project-drive-sync must assign full-resolution audits to the local harness");
  assert.doesNotMatch(pcSkill, /verify full-resolution visual outputs/i, "Web AI must not claim full-resolution visual verification");
  assert.doesNotMatch(driveSkill, /inspect full-resolution pixels directly/i, "Web AI must not inspect full-resolution pixels directly");
  assert.doesNotMatch(superviseDoc, /full-res pixels/i, "Web AI must spot-check images, not run full-resolution pixel audits");

  // Requirement 2: six-part Drive layout, live code/, immutable snapshots/, Freshness Gate.
  assert.match(driveSkill, /Six-Part|6-Part/i, "project-drive-sync must define the six-part layout");
  for (const literal of ["`code/`", "`snapshots/`", "`INDEX`", "`results/`", "`research/`", "`data/`"]) {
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
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["orchestrator/workflows/recovery-playbooks.md", recoveryWf],
  ]) {
    assert.match(text, /rclone[^.]*primary|primary[^.]*rclone/is, `${label} must make rclone the primary transport`);
    assert.match(text, /gws[^.]*fallback/is, `${label} must document gws as fallback`);
  }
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
    assert.equal(text.includes(operatorWordsCommit), true, `${label} must include the atomic requirements commit message`);
  }
  assert.match(handoffTpl, /Operator Words Commit Check/, "HANDOFF template must include the operator words check");
  assert.match(agentsTpl, /magic number/i, "AGENTS template must preserve zero-magic-numbers discipline");
  for (const text of [agentsTpl, promptTpl]) {
    assert.match(text, /< 15 KB/, "operator-words.md must stay under the 15 KB cap");
    assert.match(text, /human-only/, "operator-words.md must stay strictly human-only");
  }
  assert.match(agentsTpl, /before any code edit/i, "AGENTS template must gate edits on the requirements commit");
  assert.match(promptTpl, /first commit/i, "PROMPT template must allow the turn/milestone first commit");
  const firstCommitPhrase = "(or as the turn/milestone's first commit)";
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["harness/templates/PROMPT.template.md", promptTpl],
    ["harness/templates/HANDOFF.template.md", handoffTpl],
    ["docs/releases/v1.1.5.md", releaseNotes],
  ]) {
    assert.equal(text.includes(firstCommitPhrase), true, `${label} must use the exact first-commit parenthetical`);
  }
  assert.match(agentsTpl, /missing[^.]*scaffold/i, "AGENTS template must block work when operator-words.md is missing");
  assert.match(agentsTpl, /never proceed without Rank-1 capture/i, "AGENTS template must enforce Rank-1 capture before work");
  assert.doesNotMatch(scaffoldWords, /### P\d+/, "operator-words scaffold must not seed synthetic directives");
  assert.match(scaffoldWords, /No genuine operator directives recorded yet/, "operator-words scaffold must ship a non-authoritative placeholder");

  // Requirement 4: OpenCode planning/research/audit/cross-check and dual-harness override.
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/skills/opencode-agent/SKILL.md", ocSkill],
    ["orchestrator/skills/antigravity-agent/SKILL.md", agSkill],
  ]) {
    for (const re of [/dual-harness/i, /single-harness/i, /single-writer/i, /git worktree/i, /cross-check/i]) {
      assert.match(text, re, `${label} must document ${re}`);
    }
  }
  for (const re of [/planning/i, /research/i, /audit/i, /override/i]) {
    assert.match(ocSkill, re, `opencode-agent must document ${re}`);
  }

  // Requirement 5: one Main Coordinator Session while every session keeps its own subagent swarm.
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["docs/how-to/rotate-sessions-safely.md", rotateDoc],
    ["docs/explanation/context-engineering.md", contextDoc],
  ]) {
    assert.match(text, /Main Coordinator Session/, `${label} must define the Main Coordinator Session`);
  }
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["harness/templates/HANDOFF.template.md", handoffTpl],
  ]) {
    assert.match(text, /subagent swarm/i, `${label} must distinguish per-session subagent swarms`);
  }
  for (const text of [agentsTpl, handoffTpl, pcSkill]) {
    assert.match(text, /2-4/, "session swarm must define parallel reader bounds");
    assert.match(text, /<= 1/, "session swarm must define the single-writer bound");
  }
  assert.match(handoffTpl, /Active Sessions & Harness Topology/, "HANDOFF template must track session topology");
  assert.match(handoffTpl, /Drive Sync Status/, "HANDOFF template must record Drive sync status");
  assert.match(recoveryWf, /operator-words|Freshness Gate|Active Sessions/i, "recovery playbooks must add pre-rotation gates");
});

test("v1.1.7 hardening: ultra-minimal 3-tool profile, job-quartet removal, 0-1 call-per-turn / no-polling budget, and initial + in-between operator-words archival", () => {
  const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
  const agentsTpl = read("harness/templates/AGENTS.md");
  const promptTpl = read("harness/templates/PROMPT.template.md");
  const handoffTpl = read("harness/templates/HANDOFF.template.md");
  const pcSkill = read("orchestrator/skills/pc-dev-workspace/SKILL.md");
  const orchestratorReadme = read("orchestrator/README.md");
  const wakeupWf = read("orchestrator/workflows/scheduled-wakeup.md");
  const recoveryWf = read("orchestrator/workflows/recovery-playbooks.md");
  const superviseDoc = read("docs/how-to/supervise-from-web-ai.md");
  const readme = read("README.md");
  const releaseNotes = read("docs/releases/v1.1.7.md");

  const coreTools = ["`run_command`", "`read_image`", "`write_file`"];
  const removedTools = ["`start_job`", "`get_job_output`", "`list_jobs`", "`stop_job`", "`read_file`", "`notify_user`"];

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
    assert.match(text, /3-tool/i, `${label} must name the ultra-minimal 3-tool profile`);
    assert.match(text, /job quartet/i, `${label} must explain the removed job quartet`);
    assert.match(text, /git_\*/, `${label} must explain the disabled git_* surface`);
    assert.match(text, /single-writer/i, `${label} must preserve single-writer safety`);
    assert.match(text, /95%/, `${label} must state the ~95% schema-bloat reduction`);
    assert.match(text, /2-tool/i, `${label} must mention the viable 2-tool variant`);
  }
  for (const [label, text] of [
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/README.md", orchestratorReadme],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    for (const tool of removedTools) {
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
    assert.match(text, /get_system_info/, `${label} must address the removed get_system_info probe`);
    assert.match(text, /never poll|not poll|no-polling/i, `${label} must forbid polling`);
    assert.match(text, /\.cache\//, `${label} must keep dispatch scratch files in repo-local .cache/`);
  }
  assert.match(wakeupWf, /ONE batched read-only `run_command`/, "scheduled wakeup must consolidate into one batched run_command");
  assert.match(wakeupWf, /return the `job_id`/, "scheduled wakeup must return the auto-promoted job_id");
  assert.match(wakeupWf, /0 Remote MCP calls while planning/, "scheduled wakeup must allow zero calls while drafting");
  assert.match(wakeupWf, /never both and never back-to-back polls/, "scheduled wakeup must forbid back-to-back polls");
  assert.match(recoveryWf, /Ultra-minimal supervision budget/, "recovery playbooks must gate on the ultra-minimal supervision budget");
  assert.match(recoveryWf, /four gates/, "recovery playbooks must enumerate four pre-rotation gates");
  assert.match(recoveryWf, /no standalone `get_system_info` probe/, "recovery playbooks must forbid standalone get_system_info");
  assert.match(releaseNotes, /No standalone `get_system_info` probe/, "release notes must document the zero-probe rule");
  assert.match(releaseNotes, /forbid immediate or back-to-back polling/i, "release notes must document the no-polling rule");

  // Requirement 3: initial AND in-between verbatim operator words, archived before the 15 KB cap.
  for (const [label, text] of [
    ["harness/templates/AGENTS.md", agentsTpl],
    ["harness/templates/PROMPT.template.md", promptTpl],
    ["harness/templates/HANDOFF.template.md", handoffTpl],
    ["orchestrator/skills/pc-dev-workspace/SKILL.md", pcSkill],
    ["orchestrator/workflows/recovery-playbooks.md", recoveryWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    assert.match(text, /in-between/i, `${label} must require in-between operator-words capture`);
    assert.match(text, /operator-words-archive/i, `${label} must archive older operator words`);
    assert.match(text, /15 KB|< 15 KB/, `${label} must preserve the 15 KB active cap`);
    assert.match(text, /verbatim/i, `${label} must require verbatim capture`);
  }
  assert.match(pcSkill, /initial operator prompt.*every substantive in-between follow-up/is, "skill must cover initial and in-between prompts");
  assert.match(agentsTpl, /never trim, summarize, or delete operator wording/, "AGENTS template must forbid trimming operator words");
  assert.match(handoffTpl, /archived verbatim under `operator-words-archive\//, "HANDOFF template must record the archive state");
  assert.match(superviseDoc, /\/btw/, "supervision doc must include /btw notes in the capture rule");
  assert.match(releaseNotes, /Initial \+ In-Between Verbatim Operator-Words Capture/, "release notes must title the operator-words standard");
  assert.equal(readme.includes(`v${PACKAGE_VERSION}`), true, `README must point at v${PACKAGE_VERSION}`);
});

test("v1.1.8 hardening: native opencode api control surface, single-flight rclone, and colliding-session recovery", () => {
  const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
  const opencodeSkill = read("orchestrator/skills/opencode-agent/SKILL.md");
  const driveSkill = read("orchestrator/skills/project-drive-sync/SKILL.md");
  const wakeupWf = read("orchestrator/workflows/scheduled-wakeup.md");
  const recoveryWf = read("orchestrator/workflows/recovery-playbooks.md");
  const superviseDoc = read("docs/how-to/supervise-from-web-ai.md");
  const readme = read("README.md");

  // Requirement 1: native /api/... control surface, anti-collision and anti-stuck.
  for (const [label, text] of [
    ["orchestrator/skills/opencode-agent/SKILL.md", opencodeSkill],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
  ]) {
    assert.equal(text.includes("/api/session/active"), true, `${label} must check /api/session/active before dispatch`);
    assert.equal(text.includes("/interrupt"), true, `${label} must document the interrupt route`);
    assert.match(text, /HTTP 405/, `${label} must warn that legacy v1 routes answer HTTP 405`);
  }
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
  assert.match(wakeupWf, /opencode api GET \/api\/session\/active/, "scheduled wakeup must run the anti-collision check");
  assert.match(wakeupWf, /\/background/, "scheduled wakeup must document the blocking-call hand-off");

  // Requirement 2: single-flight rclone across every operational doc.
  for (const [label, text] of [
    ["orchestrator/skills/project-drive-sync/SKILL.md", driveSkill],
    ["orchestrator/workflows/scheduled-wakeup.md", wakeupWf],
    ["orchestrator/workflows/recovery-playbooks.md", recoveryWf],
    ["docs/how-to/supervise-from-web-ai.md", superviseDoc],
    ["README.md", readme],
  ]) {
    assert.match(text, /single-flight/i, `${label} must state the single-flight rclone rule`);
    assert.equal(text.includes("--transfers 4 --checkers 8 --fast-list"), true, `${label} must document the tuned rclone flags`);
    assert.equal(text.includes("403 userRateLimitExceeded"), true, `${label} must document Drive back-pressure handling`);
  }
  assert.match(driveSkill, /zero active `rclone` processes/, "the drive skill must require a pre-flight process check");
  assert.match(driveSkill, /sequentially/i, "the drive skill must require sequential per-repo syncs");

  // Requirement 3: colliding-session recovery playbook.
  assert.match(recoveryWf, /Colliding duplicate session/, "recovery playbooks must add the colliding-session scenario");
  assert.match(recoveryWf, /verify it actually stopped/, "recovery playbooks must verify the interrupt landed");
  assert.equal(readme.includes(`v${PACKAGE_VERSION}`), true, `README must point at v${PACKAGE_VERSION}`);
});

