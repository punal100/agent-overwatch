import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { installOverwatch } from "../installer/install.mjs";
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
      "```bash",
      "npm test",
      "```",
    ].join("\n");
    const p2 = recordPrompt({ kind: "operator", text: trickyPrompt, title: "Nested fence test", repoRoot: tmp });
    assert.equal(p2.status, "recorded");
    assert.equal(p2.id, "P02");

    // Force archival of P01 AND P02 and ensure neither splits mid-fence
    const p3 = recordPrompt({
      kind: "operator",
      text: "Keep context clean " + "x".repeat(380),
      repoRoot: tmp,
      maxBytes: 1120,
    });
    assert.equal(p3.status, "recorded");
    assert.equal(p3.id, "P03");
    assert.ok(p3.archived >= 2);
    assert.ok(p3.bytes <= 1120);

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
