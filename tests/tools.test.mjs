import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { installOverwatch } from "../installer/install.mjs";
import { queryRequirements } from "../harness/tools/query-reqs.mjs";
import { outlineFile, checkUiTokenHygiene } from "../harness/tools/code-outline.mjs";
import { recordPrompt, sanitizePromptText } from "../harness/tools/record-prompt.mjs";
import { auditDocs, detectLineEncodingCorruption } from "../harness/tools/audit-guard.mjs";
import {
  scanInbox,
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
      stagePacketAtomically({ repoRoot: tmp, slug: "2026-12-11-02-task", content: "# Prompt\nRun checks" });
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
