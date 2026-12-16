// v1.3.7 Slice C1: compaction/stale-queue telemetry and hardened prompt templates.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  SESSION_STATE_REL,
  SessionRecordError,
  VALID_PROMPT_KINDS,
  buildPromptPointer,
  collectWakeup,
  evaluateSessionHealth,
  formatWakeup,
  generatePrompt,
  readSessionState,
  recordSessionState,
  runAudit,
  runCli,
  sessionStatePath,
  writePromptBrief,
} from "../harness/tools/overwatch.mjs";
import { SUBCOMMAND_HELP, getSubcommandHelp } from "../harness/tools/cli-ux.mjs";
import { HELP_TEXT } from "../installer/cli.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN_PATH = path.join(REPO_ROOT, "bin", "agent-overwatch.mjs");
const NOW_MS = Date.parse("2026-06-15T12:00:00.000Z");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };
const TEMP_CONFIG_JSON = `${JSON.stringify({ cockpit: "t3", t3: { mode: "mcp" }, minSystemFreeGiB: 0.001 }, null, 2)}\n`;
const COMPACT_POINTER_KINDS = new Set([
  "web-instructions",
  "web-handoff",
  "orchestrator-goal",
  "worker-slice",
  "adversarial-verifier",
]);
const FORBIDDEN_PROMPT_TOKENS = [
  "neon",
  "hydrogen",
  "deepseek",
  "gemini-4",
  "punal",
  "t3.codes",
  "http://",
  "https://",
  "C:\\",
  "/Users/",
  "harness/tools/",
];

function isoMinutesAgo(minutes, nowMs = Date.now()) {
  return new Date(nowMs - minutes * 60000).toISOString();
}

function stateFixture(overrides = {}) {
  return {
    startedAt: isoMinutesAgo(10, NOW_MS),
    updatedAt: isoMinutesAgo(1, NOW_MS),
    runCount: 0,
    itemCount: 0,
    activeWorkers: 2,
    activeVerifiers: 1,
    workerIdleMin: {},
    backlogOpen: false,
    lastResearchAt: isoMinutesAgo(5, NOW_MS),
    lastRotationAt: null,
    cronThreadRole: "dedicated-supervisor",
    ...overrides,
  };
}

function squash(text) {
  return String(text).replace(/\s+/g, " ").trim();
}

function briefRefOfLength(total, stem) {
  const prefix = ".cache/briefs/";
  const suffix = ".md";
  const stemLength = total - prefix.length - suffix.length;
  assert.ok(stem.length <= stemLength, `stem ${stem} is too long for a ${total}-char brief reference`);
  const ref = `${prefix}${stem}${"-".repeat(stemLength - stem.length)}${suffix}`;
  assert.equal(ref.length, total);
  return ref;
}

function tempGitRepo(prefix = "overwatch-v137-") {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const git = (args) => execFileSync("git", args, { cwd: repo, windowsHide: true, stdio: "pipe" });
  git(["init", "-q"]);
  git(["config", "core.autocrlf", "false"]);
  git(["config", "user.email", "tests@example.com"]);
  git(["config", "user.name", "Supervision Hardening Test"]);
  fs.writeFileSync(path.join(repo, "README.md"), "# temp supervision repo\n", "utf8");
  fs.writeFileSync(path.join(repo, ".agent-harness.json"), TEMP_CONFIG_JSON, "utf8");
  git(["add", "-A"]);
  git(["commit", "-qm", "chore: temp fixture"]);
  return repo;
}

function cleanupRepo(repo) {
  fs.rmSync(repo, { ...RM_OPTS });
}

function captureCli() {
  const out = [];
  const err = [];
  const io = {
    out: (line) => out.push(String(line)),
    err: (line) => err.push(String(line)),
  };
  return { out, err, io };
}

function parseErrorEnvelope(cap) {
  const text = cap.err.join("\n");
  assert.notEqual(text, "", "expected JSON error envelope on stderr");
  const envelope = JSON.parse(text);
  assert.deepEqual(Object.keys(envelope).sort(), ["code", "message", "ok", "status"]);
  assert.equal(envelope.status, "error");
  assert.equal(envelope.ok, false);
  return envelope;
}

function assertSessionInvalid(fn, flag) {
  assert.throws(fn, (err) => {
    assert.equal(err instanceof SessionRecordError, true);
    assert.equal(err.name, "SessionRecordError");
    assert.equal(err.code, "SESSION_INVALID_ARGS");
    assert.equal(err.exitCode, 1);
    assert.equal(err.message.includes(flag), true, `message should name ${flag}: ${err.message}`);
    return true;
  });
}

function assertPromptHygiene(label, text) {
  assert.equal(typeof text, "string");
  assert.ok(text.length > 0, `${label} must be non-empty`);
  assert.equal(text.includes("\r"), false, `${label} must use LF only`);
  assert.equal(text.endsWith("\n"), true, `${label} must be newline-terminated`);
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${label} must be pure 7-bit ASCII`);
  const lower = text.toLowerCase();
  for (const token of FORBIDDEN_PROMPT_TOKENS) {
    assert.equal(lower.includes(token.toLowerCase()), false, `${label} leaked forbidden token ${token}`);
  }
}

function readRepoFile(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
}

function readSkillBundle(rel) {
  const skillPath = path.join(REPO_ROOT, rel);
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

function readSkillOrFile(rel) {
  if (rel.startsWith("orchestrator/skills/") && rel.endsWith("/SKILL.md")) return readSkillBundle(rel);
  if (rel === "docs/reference/cli-tools.md") {
    const parts = [readRepoFile(rel)];
    const cliDir = path.join(REPO_ROOT, "docs", "reference", "cli");
    if (fs.existsSync(cliDir)) {
      for (const entry of fs.readdirSync(cliDir).sort()) {
        if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(cliDir, entry), "utf8"));
      }
    }
    return parts.join("\n");
  }
  return readRepoFile(rel);
}

function assertContainsAll(rel, text, tokens) {
  for (const token of tokens) {
    assert.equal(text.includes(token), true, `${rel} must cover "${token}"`);
  }
}

const WEB_PROMPT_WORKFLOW_REL = "orchestrator/workflows/web-supervisor-prompts.md";
const WEB_PROMPT_HOWTO_REL = "docs/how-to/web-supervisor-prompts.md";
const WEB_PROMPT_PACK_TITLES = [
  "Pre-Live-Testing Deep Audit & Edge-Case Kickoff",
  "Full Supervision Check (Interactive Standard)",
  "Full Supervision Check (Quick-Ping)",
  "Manual Web Session Handoff (Lean Pointer-Only)",
  "Scheduled Supervision Wakeup (Operator-Gated)",
  "Unattended Scheduled Wakeup (Autonomous Decision + T3 Peer Review)",
  "High-Reasoning Deep Compliance & Omission Audit",
  "Zero-Interference Harness Upgrade",
];
const STALE_WEB_PROMPT_COUNT_PATTERNS = [
  /\b6[- ]prompt\b/i,
  /\b(?:six|6)[- ]lean\b/i,
  /\b(?:six|6)\s+copy-paste\s+(?:Web AI\s+)?(?:supervisor\s+)?prompts?\b/i,
  /\b(?:six|6)\s+(?:Web AI\s+)?supervisor\s+prompts?\b/i,
  /\b(?:six|6)\s+lean\s+(?:copy-paste\s+)?(?:Web AI\s+)?(?:supervisor\s+)?prompts?\b/i,
];
const V136_HISTORY_RE = /v1\.3\.6/i;

function webPromptSections(text) {
  const headingRe = /^## (\d)\. ([^\n]+)$/gm;
  const matches = [...text.matchAll(headingRe)];
  const sections = new Map();
  for (const [index, match] of matches.entries()) {
    const end = index + 1 < matches.length ? matches[index + 1].index : text.length;
    sections.set(Number(match[1]), { title: match[2], body: text.slice(match.index, end) });
  }
  return sections;
}

function fencedTextBlocks(body) {
  const fence = "```";
  const blocks = [];
  let cursor = 0;
  for (;;) {
    const start = body.indexOf(`${fence}text\n`, cursor);
    if (start === -1) return blocks;
    const contentStart = start + `${fence}text\n`.length;
    const end = body.indexOf(`\n${fence}`, contentStart);
    assert.notEqual(end, -1, "fenced text block must terminate with a closing fence");
    blocks.push(body.slice(contentStart, end));
    cursor = end + `\n${fence}`.length;
  }
}

function quickPickerRows(text) {
  return [...text.matchAll(/^\| (\d+) \| \[([^\]]+)\]\(([^)]+)\) \| ([^|]+) \|/gm)].map((match) => ({
    number: Number(match[1]),
    title: match[2].trim(),
    link: match[3].trim(),
    mode: match[4].trim(),
  }));
}

function assertPickerNumbers(label, rows) {
  assert.equal(rows.length, 8, `${label} must expose exactly 8 prompt rows`);
  assert.deepEqual(rows.map((row) => row.number), [1, 2, 3, 4, 5, 6, 7, 8], `${label} rows must be numbered 1-8 in order`);
  assert.deepEqual(rows.map((row) => row.title), WEB_PROMPT_PACK_TITLES, `${label} row titles must match the canonical pack`);
}

// Historical v1.3.6 upgrade notes and release paragraphs stay intentionally historical.
function currentVersionPromptCountText(text) {
  return text.split(/(?<=[.!?])\s+/).filter((sentence) => !V136_HISTORY_RE.test(sentence)).join(" ");
}

function assertNoStalePromptCounts(rel, text, { keepV136History = false } = {}) {
  const live = keepV136History ? currentVersionPromptCountText(text) : text;
  const hits = [];
  for (const pattern of STALE_WEB_PROMPT_COUNT_PATTERNS) {
    for (const match of live.matchAll(new RegExp(pattern.source, "gi"))) hits.push(match[0]);
  }
  assert.deepEqual(hits, [], `${rel} still advertises a stale Web supervisor prompt count: ${hits.join(", ")}`);
}

function changelogVersionSection(text, version) {
  const marker = `## [${version}]`;
  const start = text.indexOf(marker);
  assert.notEqual(start, -1, `CHANGELOG.md must document ${marker}`);
  const remainder = text.slice(start + marker.length);
  const next = remainder.search(/^## \[/m);
  assert.notEqual(next, -1, `CHANGELOG.md must close ${marker} with the previous release section`);
  return text.slice(start, start + marker.length + next);
}

const CHECKLIST_TOKENS = [
  "QUEUE_CLEANUP",
  "DRIVE_RECEIPT",
  "ORCHESTRATOR_GATE",
  "STALL_&_PARALLEL",
  "EXTERNAL_SEARCH",
];
const VERIFIER_GATE_TOKENS = [
  "Omission Audit",
  "Wiring & Default-Path Check",
  "Fresh-Artifact Check",
];
const TELEMETRY_TOKENS = [
  "--compacted <true|false>",
  "--queued-stale <n>",
  "compacted",
  "queuedStaleCount",
  "SESSION_COMPACTED",
  "STALE_QUEUE_CALLBACKS",
];
const SYNCED_V137_FILES = {
  "AGENTS.md": [
    ...VERIFIER_GATE_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "bulk tier",
    "high-reasoning tier",
    "_handoff/HANDOFF.md",
    "Strict Thin-Coordinator",
  ],
  "harness/templates/AGENTS.md": [
    ...VERIFIER_GATE_TOKENS,
    ...TELEMETRY_TOKENS,
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "MODEL_TIER_UNRESOLVED",
    "MODEL_TIER_MISMATCH",
    "Never guess models",
    "never blind-cancel",
    "_handoff/HANDOFF.md",
    "t3_thread_launch",
    "everyMs: 1200000",
    "freshSession: true",
    "t3_thread_list",
    "11-scenario",
    "25 min",
    "agent-harness",
  ],
  "harness/templates/AGENTS.t3.md": [
    ...VERIFIER_GATE_TOKENS,
    ...TELEMETRY_TOKENS,
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "MODEL_TIER_UNRESOLVED",
    "MODEL_TIER_MISMATCH",
    "Never guess models",
    "never blind-cancel",
    "_handoff/HANDOFF.md",
    "t3_thread_launch",
    "everyMs: 1200000",
    "freshSession: true",
    "t3_thread_list",
    "11-scenario",
    "25 min",
    "agent-harness",
  ],
  "examples/theo-t3-recommended/AGENTS.md": [
    ...VERIFIER_GATE_TOKENS,
    ...TELEMETRY_TOKENS,
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "MODEL_TIER_UNRESOLVED",
    "MODEL_TIER_MISMATCH",
    "never blind-cancel",
    "_handoff/HANDOFF.md",
    "t3_thread_launch",
    "everyMs: 1200000",
    "freshSession: true",
    "t3_thread_list",
    "11-scenario",
    "25 min",
    "agent-harness",
  ],
  "orchestrator/workflows/scheduled-wakeup.md": [
    ...CHECKLIST_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "compacted",
    "queuedStaleCount",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "high-reasoning tier",
    "bulk tier",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "orchestrator/workflows/recovery-playbooks.md": [
    "## Scenario 9",
    "## Scenario 10",
    "## Scenario 11",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "high-reasoning tier",
    "bulk tier",
  ],
  "orchestrator/workflows/web-supervisor-prompts.md": [
    ...CHECKLIST_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "high-reasoning tier",
    "bulk tier",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "orchestrator/skills/t3-code-agent/SKILL.md": [
    ...CHECKLIST_TOKENS,
    ...VERIFIER_GATE_TOKENS,
    ...TELEMETRY_TOKENS,
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "orchestrator/skills/pc-dev-workspace/SKILL.md": [
    ...CHECKLIST_TOKENS,
    ...VERIFIER_GATE_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "--compacted true",
    "--queued-stale <n>",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "orchestrator/skills/project-drive-sync/SKILL.md": [
    "DRIVE_RECEIPT",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
    "DRIVE_CODE_DIRTY_SYNC",
    "_DRIVE_SYNC_RECEIPT.json",
  ],
  "docs/how-to/web-supervision-schedule.md": [
    ...CHECKLIST_TOKENS,
    ...VERIFIER_GATE_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "compacted",
    "queuedStaleCount",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "docs/how-to/t3-self-rotation-and-cron.md": [
    ...TELEMETRY_TOKENS,
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "high-reasoning tier",
    "bulk tier",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
    "DRIVE_CODE_DIRTY_SYNC",
  ],
  "docs/how-to/rotate-sessions-safely.md": [
    ...VERIFIER_GATE_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "docs/how-to/supervise-from-web-ai.md": [
    ...CHECKLIST_TOKENS,
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "SESSION_COMPACTED",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "docs/how-to/upgrade-prompts.md": [
    ...CHECKLIST_TOKENS,
    ...VERIFIER_GATE_TOKENS,
    ...TELEMETRY_TOKENS,
    "## v1.3.7 Upgrade Notes",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
  ],
  "docs/reference/cli-tools.md": [
    ...TELEMETRY_TOKENS,
    "--tag v1.3.7",
  ],
  "docs/explanation/why-dedicated-cron-and-rotation.md": [
    ...CHECKLIST_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "session-record --compacted true",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "high-reasoning tier",
    "bulk tier",
    "_handoff/HANDOFF.md",
  ],
  "docs/explanation/multi-stage-audit-and-invariants.md": [
    ...VERIFIER_GATE_TOKENS,
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "operator-words.md",
    "default-OFF",
  ],
  "docs/explanation/context-engineering.md": [
    "sessionHealth.compacted",
    "SESSION_COMPACTED",
    "1x hourly max",
    "12-15",
    "web-handoff",
    "STALE_QUEUE_CALLBACKS",
    "scheduled/fast tier",
    "settle",
  ],
};

test("v1.3.7 legacy session state defaults compacted false and queuedStaleCount 0 and merges cleanly", async () => {
  const repo = tempGitRepo();
  try {
    const now = Date.now();
    const legacyState = {
      startedAt: isoMinutesAgo(10, now),
      updatedAt: isoMinutesAgo(1, now),
      runCount: 4,
      itemCount: 40,
      activeWorkers: 2,
      activeVerifiers: 1,
      workerIdleMin: {},
      backlogOpen: false,
      lastResearchAt: isoMinutesAgo(5, now),
      lastRotationAt: null,
      cronThreadRole: "dedicated-supervisor",
    };
    assert.equal(Object.prototype.hasOwnProperty.call(legacyState, "compacted"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(legacyState, "queuedStaleCount"), false);

    const target = sessionStatePath(repo);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const legacyText = `${JSON.stringify(legacyState, null, 2)}\n`;
    fs.writeFileSync(target, legacyText, "utf8");

    const loaded = readSessionState(repo);
    assert.equal(loaded.present, true);
    assert.equal(loaded.parseError, null);
    assert.equal("compacted" in loaded.state, false);
    assert.equal("queuedStaleCount" in loaded.state, false);

    const health = evaluateSessionHealth(loaded.state, { nowMs: Date.now() });
    assert.equal(health.present, true);
    assert.equal(health.compacted, false);
    assert.equal(health.queuedStaleCount, 0);
    assert.equal(health.rotationRequired, false);
    assert.equal(health.rotationDue, false);
    assert.deepEqual(health.rotationReasons, []);
    assert.deepEqual(health.warnings, []);
    assert.equal(health.warnings.includes("SESSION_COMPACTED"), false);
    assert.equal(health.warnings.includes("STALE_QUEUE_CALLBACKS"), false);

    const wakeup = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(wakeup.sessionHealth.present, true);
    assert.equal(wakeup.sessionHealth.compacted, false);
    assert.equal(wakeup.sessionHealth.queuedStaleCount, 0);
    assert.deepEqual(wakeup.sessionHealth.warnings, []);
    assert.equal(wakeup.warnings.includes("SESSION_COMPACTED"), false);
    assert.equal(wakeup.warnings.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(wakeup.critical.includes("SESSION_COMPACTED"), false);
    assert.equal(wakeup.ok, true);

    const merged = recordSessionState({ repo, session: { runCount: "5" } });
    assert.equal(merged.ok, true);
    assert.equal(merged.state.runCount, 5);
    assert.equal(merged.state.itemCount, 40);
    assert.equal(merged.state.startedAt, legacyState.startedAt);
    assert.equal(merged.state.cronThreadRole, "dedicated-supervisor");
    assert.equal(merged.state.compacted, false);
    assert.equal(merged.state.queuedStaleCount, 0);
    const afterMerge = JSON.parse(fs.readFileSync(target, "utf8"));
    assert.deepEqual(afterMerge, merged.state);
    assert.equal(evaluateSessionHealth(afterMerge, { nowMs: Date.now() }).warnings.includes("SESSION_COMPACTED"), false);
    assert.equal(evaluateSessionHealth(afterMerge, { nowMs: Date.now() }).warnings.includes("STALE_QUEUE_CALLBACKS"), false);
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 session-record persists compacted and queued-stale through merge, reset, and explicit reset flags", async () => {
  const repo = tempGitRepo();
  try {
    const target = sessionStatePath(repo);
    assert.equal(target, path.join(repo, ".cache", "overwatch-session.json"));
    assert.equal(SESSION_STATE_REL, ".cache/overwatch-session.json");

    const initialStartedAt = "2026-01-02T03:04:05Z";
    const first = recordSessionState({
      repo,
      session: {
        startedAt: initialStartedAt,
        runCount: "4",
        itemCount: "40",
        activeWorkers: "2",
        activeVerifiers: "1",
        compacted: "true",
        queuedStale: "3",
        cronRole: "dedicated-supervisor",
      },
    });
    assert.equal(first.status, "ok");
    assert.equal(first.ok, true);
    assert.equal(first.state.startedAt, "2026-01-02T03:04:05.000Z");
    assert.equal(first.state.compacted, true);
    assert.equal(first.state.queuedStaleCount, 3);
    const rawFirst = fs.readFileSync(target, "utf8");
    assert.equal(rawFirst.endsWith("\n"), true);
    assert.equal(rawFirst.includes("\r"), false);
    assert.deepEqual(JSON.parse(rawFirst), first.state);

    const mergeCap = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--run-count", "5", "--json"], mergeCap.io), 0, mergeCap.err.join("\n"));
    const mergedPayload = JSON.parse(mergeCap.out.join("\n"));
    assert.equal(mergedPayload.ok, true);
    assert.equal(mergedPayload.state.runCount, 5);
    assert.equal(mergedPayload.state.itemCount, 40);
    assert.equal(mergedPayload.state.startedAt, "2026-01-02T03:04:05.000Z");
    assert.equal(mergedPayload.state.cronThreadRole, "dedicated-supervisor");
    assert.equal(mergedPayload.state.compacted, true);
    assert.equal(mergedPayload.state.queuedStaleCount, 3);
    assert.deepEqual(JSON.parse(fs.readFileSync(target, "utf8")), mergedPayload.state);

    const clearCap = captureCli();
    assert.equal(
      await runCli(["session-record", "--repo", repo, "--compacted", "false", "--queued-stale", "0", "--json"], clearCap.io),
      0,
      clearCap.err.join("\n"),
    );
    const cleared = JSON.parse(clearCap.out.join("\n"));
    assert.equal(cleared.state.compacted, false);
    assert.equal(cleared.state.queuedStaleCount, 0);
    assert.equal(cleared.state.runCount, 5);
    assert.equal(cleared.state.itemCount, 40);
    assert.equal(cleared.state.cronThreadRole, "dedicated-supervisor");
    assert.deepEqual(JSON.parse(fs.readFileSync(target, "utf8")), cleared.state);

    const plainCap = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--compacted", "true", "--queued-stale", "2"], plainCap.io), 0, plainCap.err.join("\n"));
    const plainText = plainCap.out.join("\n");
    assert.equal(plainText.includes("compacted=true"), true);
    assert.equal(plainText.includes("queuedStale=2"), true);
    const plainState = JSON.parse(fs.readFileSync(target, "utf8"));
    assert.equal(plainState.compacted, true);
    assert.equal(plainState.queuedStaleCount, 2);
    assert.equal(plainState.runCount, 5);

    const reset = recordSessionState({ repo, reset: true });
    assert.equal(reset.state.compacted, false);
    assert.equal(reset.state.queuedStaleCount, 0);
    assert.equal(reset.state.runCount, 0);
    assert.equal(reset.state.itemCount, 0);
    assert.notEqual(reset.state.startedAt, "2026-01-02T03:04:05.000Z");

    recordSessionState({ repo, session: { runCount: "9", itemCount: "90", compacted: "true", queuedStale: "5" } });
    const resetWithFlags = recordSessionState({
      repo,
      reset: true,
      session: { runCount: "1", compacted: "true", queuedStale: "4" },
    });
    assert.equal(resetWithFlags.state.runCount, 1);
    assert.equal(resetWithFlags.state.itemCount, 0);
    assert.equal(resetWithFlags.state.compacted, true);
    assert.equal(resetWithFlags.state.queuedStaleCount, 4);

    const resetCliCap = captureCli();
    assert.equal(
      await runCli(
        ["session-record", "--repo", repo, "--reset", "--compacted", "true", "--queued-stale", "7", "--run-count", "2", "--json"],
        resetCliCap.io,
      ),
      0,
      resetCliCap.err.join("\n"),
    );
    const resetCli = JSON.parse(resetCliCap.out.join("\n"));
    assert.equal(resetCli.state.runCount, 2);
    assert.equal(resetCli.state.itemCount, 0);
    assert.equal(resetCli.state.compacted, true);
    assert.equal(resetCli.state.queuedStaleCount, 7);
    assert.deepEqual(JSON.parse(fs.readFileSync(target, "utf8")), resetCli.state);
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 session-record --help and SUBCOMMAND_HELP parity document compacted and queued-stale", async () => {
  const cap = captureCli();
  assert.equal(await runCli(["session-record", "--help"], cap.io), 0);
  const cliHelp = cap.out.join("\n");
  assert.equal(cliHelp.includes("--compacted <true|false>"), true);
  assert.equal(cliHelp.includes("--queued-stale <n>"), true);

  const entry = SUBCOMMAND_HELP["session-record"];
  assert.ok(entry, "SUBCOMMAND_HELP must define session-record");
  assert.equal(entry.usage.includes("--compacted <true|false>"), true);
  assert.equal(entry.usage.includes("--queued-stale <n>"), true);
  const optionFlags = entry.options.map((option) => option.flag);
  assert.equal(optionFlags.includes("--compacted <true|false>"), true);
  assert.equal(optionFlags.includes("--queued-stale <n>"), true);
  const registryHelp = getSubcommandHelp("session-record", { binName: "node scripts/agent/overwatch.mjs" });
  assert.ok(registryHelp);
  assert.equal(registryHelp.includes("--compacted <true|false>"), true);
  assert.equal(registryHelp.includes("--queued-stale <n>"), true);
});

test("v1.3.7 compacted true forces early rotation and compacted false clears it on merge", () => {
  const early = stateFixture({
    startedAt: isoMinutesAgo(5, NOW_MS),
    updatedAt: isoMinutesAgo(1, NOW_MS),
    runCount: 1,
    itemCount: 10,
    compacted: true,
    queuedStaleCount: 0,
  });
  const health = evaluateSessionHealth(early, { nowMs: NOW_MS });
  assert.equal(health.ageMin < 150, true);
  assert.equal(health.itemCount < 800, true);
  assert.equal(health.runCount < 30, true);
  assert.equal(health.compacted, true);
  assert.equal(health.queuedStaleCount, 0);
  assert.equal(health.rotationRequired, true);
  assert.equal(health.rotationDue, true);
  assert.deepEqual(health.rotationReasons, ["compaction"]);
  assert.deepEqual(health.warnings, ["SESSION_ROTATION_REQUIRED", "SESSION_COMPACTED"]);

  const repo = tempGitRepo();
  try {
    const saved = recordSessionState({
      repo,
      session: {
        startedAt: isoMinutesAgo(5),
        runCount: "1",
        itemCount: "10",
        activeWorkers: "2",
        lastResearchAt: new Date().toISOString(),
        compacted: "true",
        queuedStale: "0",
      },
    });
    assert.equal(saved.state.compacted, true);
    assert.equal(saved.state.queuedStaleCount, 0);

    const persistedHealth = evaluateSessionHealth(readSessionState(repo).state, { nowMs: Date.now() });
    assert.equal(persistedHealth.rotationRequired, true);
    assert.equal(persistedHealth.rotationDue, true);
    assert.equal(persistedHealth.rotationReasons.includes("compaction"), true);
    assert.equal(persistedHealth.warnings.includes("SESSION_ROTATION_REQUIRED"), true);
    assert.equal(persistedHealth.warnings.includes("SESSION_COMPACTED"), true);

    const cleared = recordSessionState({ repo, session: { compacted: "false" } });
    assert.equal(cleared.state.compacted, false);
    assert.equal(cleared.state.queuedStaleCount, 0);
    const clearedHealth = evaluateSessionHealth(cleared.state, { nowMs: Date.now() });
    assert.equal(clearedHealth.compacted, false);
    assert.equal(clearedHealth.rotationRequired, false);
    assert.equal(clearedHealth.rotationDue, false);
    assert.equal(clearedHealth.rotationReasons.includes("compaction"), false);
    assert.deepEqual(clearedHealth.rotationReasons, []);
    assert.equal(clearedHealth.warnings.includes("SESSION_ROTATION_REQUIRED"), false);
    assert.equal(clearedHealth.warnings.includes("SESSION_COMPACTED"), false);
    assert.deepEqual(clearedHealth.warnings, []);
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 queuedStaleCount emits STALE_QUEUE_CALLBACKS only when positive", () => {
  const stale = evaluateSessionHealth(stateFixture({ compacted: false, queuedStaleCount: 3 }), { nowMs: NOW_MS });
  assert.equal(stale.compacted, false);
  assert.equal(stale.queuedStaleCount, 3);
  assert.equal(stale.rotationRequired, false);
  assert.equal(stale.rotationDue, false);
  assert.deepEqual(stale.rotationReasons, []);
  assert.equal(stale.warnings.includes("STALE_QUEUE_CALLBACKS"), true);
  assert.equal(stale.warnings.filter((code) => code === "STALE_QUEUE_CALLBACKS").length, 1);
  assert.equal(stale.warnings.includes("SESSION_COMPACTED"), false);

  const clean = evaluateSessionHealth(stateFixture({ compacted: false, queuedStaleCount: 0 }), { nowMs: NOW_MS });
  assert.equal(clean.queuedStaleCount, 0);
  assert.equal(clean.warnings.includes("STALE_QUEUE_CALLBACKS"), false);
  assert.deepEqual(clean.warnings, []);
});

test("v1.3.7 invalid compacted and queued-stale values fail closed with SESSION_INVALID_ARGS and JSON envelopes", async () => {
  const repo = tempGitRepo();
  try {
    const target = sessionStatePath(repo);
    const invalidCompacted = ["yes", "no", "1", "0", "TRUE", "FALSE", "", 123];
    for (const bad of invalidCompacted) {
      assertSessionInvalid(() => recordSessionState({ repo, session: { compacted: bad } }), "--compacted");
    }
    const invalidQueuedStale = ["-1", "1.5", "NaN", "Infinity", "abc", "", true, false, "9007199254740993"];
    for (const bad of invalidQueuedStale) {
      assertSessionInvalid(() => recordSessionState({ repo, session: { queuedStale: bad } }), "--queued-stale");
    }
    assert.equal(fs.existsSync(target), false, "invalid API calls must not create session state");

    for (const raw of ["yes", "no", "1", "0", "TRUE", "FALSE", "", "123"]) {
      const cap = captureCli();
      const code = await runCli(["session-record", "--repo", repo, "--compacted", raw, "--json"], cap.io);
      assert.equal(code, 1, `compacted=${JSON.stringify(raw)} must exit 1`);
      const envelope = parseErrorEnvelope(cap);
      assert.equal(envelope.code, "SESSION_INVALID_ARGS");
      assert.equal(envelope.message.includes("--compacted"), true);
      assert.equal(fs.existsSync(target), false);
    }

    for (const raw of ["-1", "1.5", "NaN", "Infinity", "abc", "", "true", "false", "9007199254740993"]) {
      const cap = captureCli();
      const code = await runCli(["session-record", "--repo", repo, "--queued-stale", raw, "--json"], cap.io);
      assert.equal(code, 1, `queued-stale=${JSON.stringify(raw)} must exit 1`);
      const envelope = parseErrorEnvelope(cap);
      assert.equal(envelope.code, "SESSION_INVALID_ARGS");
      assert.equal(envelope.message.includes("--queued-stale"), true);
      assert.equal(fs.existsSync(target), false);
    }

    for (const flag of ["--compacted", "--queued-stale"]) {
      const cap = captureCli();
      const code = await runCli(["session-record", "--repo", repo, flag, "--json"], cap.io);
      assert.equal(code, 1, `missing value for ${flag} must exit 1`);
      const envelope = parseErrorEnvelope(cap);
      assert.equal(envelope.code, "OVERWATCH_INVALID_ARGS");
      assert.equal(envelope.message, `Missing value for ${flag}.`);
      assert.equal(fs.existsSync(target), false);
    }
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 evaluateSessionHealth and collectWakeup never mutate state and failed writes preserve bytes", async () => {
  const repo = tempGitRepo();
  try {
    const target = sessionStatePath(repo);
    assert.equal(fs.existsSync(target), false);
    evaluateSessionHealth(null, { nowMs: NOW_MS });
    assert.equal(fs.existsSync(target), false);
    const absentReport = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: NOW_MS });
    assert.equal(absentReport.sessionHealth.present, false);
    assert.equal(absentReport.sessionHealth.compacted, false);
    assert.equal(absentReport.sessionHealth.queuedStaleCount, 0);
    assert.equal(fs.existsSync(target), false);

    const seededState = stateFixture({ compacted: true, queuedStaleCount: 2 });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const seededText = `${JSON.stringify(seededState, null, 2)}\n`;
    fs.writeFileSync(target, seededText, "utf8");
    const beforeBytes = fs.readFileSync(target);
    const beforeStat = fs.statSync(target);

    const health = evaluateSessionHealth(readSessionState(repo).state, { nowMs: NOW_MS });
    assert.equal(health.compacted, true);
    assert.equal(health.queuedStaleCount, 2);
    const presentReport = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: NOW_MS });
    assert.equal(presentReport.sessionHealth.compacted, true);
    assert.equal(presentReport.sessionHealth.queuedStaleCount, 2);
    assert.equal(presentReport.critical.includes("SESSION_COMPACTED"), true);
    assert.equal(fs.readFileSync(target).equals(beforeBytes), true);
    assert.equal(fs.statSync(target).mtimeMs, beforeStat.mtimeMs);

    assertSessionInvalid(() => recordSessionState({ repo, session: { compacted: "TRUE" } }), "--compacted");
    assert.equal(fs.readFileSync(target).equals(beforeBytes), true);
    assertSessionInvalid(() => recordSessionState({ repo, session: { queuedStale: "1.5" } }), "--queued-stale");
    assert.equal(fs.readFileSync(target).equals(beforeBytes), true);

    const compactedCli = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--compacted", "yes", "--json"], compactedCli.io), 1);
    assert.equal(parseErrorEnvelope(compactedCli).code, "SESSION_INVALID_ARGS");
    assert.equal(fs.readFileSync(target).equals(beforeBytes), true);
    const queuedCli = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--queued-stale", "-1", "--json"], queuedCli.io), 1);
    assert.equal(parseErrorEnvelope(queuedCli).code, "SESSION_INVALID_ARGS");
    assert.equal(fs.readFileSync(target).equals(beforeBytes), true);

    const corruptText = "{broken-json\n";
    fs.writeFileSync(target, corruptText, "utf8");
    const corruptBytes = fs.readFileSync(target);
    assert.throws(
      () => recordSessionState({ repo, session: { runCount: "1" } }),
      (err) => err instanceof SessionRecordError && err.code === "SESSION_STATE_INVALID",
    );
    assert.equal(fs.readFileSync(target).equals(corruptBytes), true);
    const corruptCli = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--run-count", "1", "--json"], corruptCli.io), 1);
    assert.equal(parseErrorEnvelope(corruptCli).code, "SESSION_STATE_INVALID");
    assert.equal(fs.readFileSync(target).equals(corruptBytes), true);
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 property: 200 deterministic LCG trials preserve compaction and stale-queue rotation semantics", () => {
  let seed = 0x137c1;
  const nextRandom = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let trial = 0; trial < 200; trial++) {
    const age = Math.floor(nextRandom() * 360);
    const itemCount = Math.floor(nextRandom() * 1600);
    const runCount = Math.floor(nextRandom() * 60);
    const compacted = nextRandom() < 0.35;
    const queuedStaleCount = nextRandom() < 0.4 ? 0 : 1 + Math.floor(nextRandom() * 8);
    const state = stateFixture({
      startedAt: isoMinutesAgo(age, NOW_MS),
      updatedAt: isoMinutesAgo(Math.min(age, 1), NOW_MS),
      itemCount,
      runCount,
      compacted,
      queuedStaleCount,
    });
    const health = evaluateSessionHealth(state, { nowMs: NOW_MS });
    const expectedReasons = [];
    if (age >= 150) expectedReasons.push("age");
    if (itemCount >= 800) expectedReasons.push("items");
    if (runCount >= 30) expectedReasons.push("runs");
    if (compacted) expectedReasons.push("compaction");
    const label = `trial ${trial}: age=${age} items=${itemCount} runs=${runCount} compacted=${compacted} queuedStale=${queuedStaleCount}`;
    assert.deepEqual(health.rotationReasons, expectedReasons, label);
    assert.equal(health.rotationRequired, expectedReasons.length > 0, label);
    assert.equal(health.rotationDue, expectedReasons.length > 0, label);
    assert.equal(health.compacted, compacted, label);
    assert.equal(health.queuedStaleCount, queuedStaleCount, label);
    assert.equal(health.warnings.filter((code) => code === "SESSION_ROTATION_REQUIRED").length, expectedReasons.length > 0 ? 1 : 0, label);
    assert.equal(health.warnings.filter((code) => code === "SESSION_COMPACTED").length, compacted ? 1 : 0, label);
    assert.equal(health.warnings.filter((code) => code === "STALE_QUEUE_CALLBACKS").length, queuedStaleCount > 0 ? 1 : 0, label);
  }
});

test("v1.3.7 wakeup marks compaction critical and fails --strict while non-strict exits 0", async () => {
  const repo = tempGitRepo();
  try {
    recordSessionState({
      repo,
      session: {
        startedAt: isoMinutesAgo(5),
        runCount: "1",
        itemCount: "10",
        activeWorkers: "2",
        lastResearchAt: new Date().toISOString(),
        compacted: "true",
        queuedStale: "0",
      },
    });
    const report = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    const health = report.sessionHealth;
    assert.equal(health.compacted, true);
    assert.equal(health.queuedStaleCount, 0);
    assert.equal(health.ageMin < 150, true);
    assert.equal(health.itemCount < 800, true);
    assert.equal(health.runCount < 30, true);
    assert.equal(health.rotationRequired, true);
    assert.equal(health.rotationDue, true);
    assert.deepEqual(health.rotationReasons, ["compaction"]);
    assert.equal(health.warnings.includes("SESSION_ROTATION_REQUIRED"), true);
    assert.equal(health.warnings.includes("SESSION_COMPACTED"), true);
    assert.equal(health.warnings.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(report.warnings.includes("SESSION_COMPACTED"), true);
    assert.equal(report.warnings.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(report.critical.includes("SESSION_COMPACTED"), true);
    assert.equal(report.critical.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(report.ok, false);

    const text = formatWakeup(report);
    for (const expected of ["ROTATE(compaction)", "compacted=true", "SESSION_COMPACTED", "Status: ATTENTION (SESSION_COMPACTED)"]) {
      assert.equal(text.includes(expected), true, `formatWakeup missing ${expected}`);
    }

    const strict = captureCli();
    assert.equal(
      await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--strict", "--json"], strict.io),
      1,
      strict.err.join("\n"),
    );
    const strictJson = JSON.parse(strict.out.join("\n"));
    assert.equal(strictJson.ok, false);
    assert.equal(strictJson.sessionHealth.compacted, true);
    assert.equal(strictJson.warnings.includes("SESSION_COMPACTED"), true);
    assert.equal(strictJson.warnings.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(strictJson.critical.includes("SESSION_COMPACTED"), true);

    const relaxed = captureCli();
    assert.equal(
      await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001"], relaxed.io),
      0,
      relaxed.err.join("\n"),
    );
    const relaxedText = relaxed.out.join("\n");
    for (const expected of ["ROTATE(compaction)", "compacted=true", "SESSION_COMPACTED", "Status: ATTENTION (SESSION_COMPACTED)"]) {
      assert.equal(relaxedText.includes(expected), true, `CLI text missing ${expected}`);
    }
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 wakeup surfaces stale queue callbacks as non-critical warnings and passes --strict", async () => {
  const repo = tempGitRepo();
  try {
    recordSessionState({
      repo,
      session: {
        startedAt: isoMinutesAgo(5),
        runCount: "1",
        itemCount: "10",
        activeWorkers: "2",
        lastResearchAt: new Date().toISOString(),
        compacted: "false",
        queuedStale: "3",
      },
    });
    const report = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    const health = report.sessionHealth;
    assert.equal(health.compacted, false);
    assert.equal(health.queuedStaleCount, 3);
    assert.equal(health.rotationRequired, false);
    assert.equal(health.rotationDue, false);
    assert.deepEqual(health.rotationReasons, []);
    assert.equal(health.warnings.includes("STALE_QUEUE_CALLBACKS"), true);
    assert.equal(health.warnings.includes("SESSION_COMPACTED"), false);
    assert.equal(report.warnings.includes("STALE_QUEUE_CALLBACKS"), true);
    assert.equal(report.warnings.includes("SESSION_COMPACTED"), false);
    assert.equal(report.critical.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(report.critical.includes("SESSION_COMPACTED"), false);
    assert.equal(report.ok, true);

    const text = formatWakeup(report);
    assert.equal(text.includes("queuedStale=3"), true);
    assert.equal(text.includes("STALE_QUEUE_CALLBACKS"), true);
    assert.equal(text.includes("Status: OK"), true);
    assert.equal(text.includes("ROTATE("), false);

    const strict = captureCli();
    assert.equal(
      await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--strict", "--json"], strict.io),
      0,
      strict.err.join("\n"),
    );
    const strictJson = JSON.parse(strict.out.join("\n"));
    assert.equal(strictJson.ok, true);
    assert.equal(strictJson.sessionHealth.queuedStaleCount, 3);
    assert.equal(strictJson.warnings.includes("STALE_QUEUE_CALLBACKS"), true);
    assert.equal(strictJson.critical.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(strictJson.critical.includes("SESSION_COMPACTED"), false);
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 wakeup combines compaction and stale queue signals and fails --strict", async () => {
  const repo = tempGitRepo();
  try {
    recordSessionState({
      repo,
      session: {
        startedAt: isoMinutesAgo(5),
        runCount: "1",
        itemCount: "10",
        activeWorkers: "2",
        lastResearchAt: new Date().toISOString(),
        compacted: "true",
        queuedStale: "2",
      },
    });
    const report = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(report.ok, false);
    assert.equal(report.sessionHealth.compacted, true);
    assert.equal(report.sessionHealth.queuedStaleCount, 2);
    assert.equal(report.warnings.includes("SESSION_COMPACTED"), true);
    assert.equal(report.warnings.includes("STALE_QUEUE_CALLBACKS"), true);
    assert.equal(report.critical.includes("SESSION_COMPACTED"), true);
    assert.equal(report.critical.includes("STALE_QUEUE_CALLBACKS"), false);
    assert.equal(report.sessionHealth.rotationReasons.includes("compaction"), true);
    assert.equal(report.sessionHealth.warnings.includes("STALE_QUEUE_CALLBACKS"), true);

    const text = formatWakeup(report);
    for (const expected of [
      "ROTATE(compaction)",
      "compacted=true",
      "queuedStale=2",
      "SESSION_COMPACTED",
      "STALE_QUEUE_CALLBACKS",
      "Status: ATTENTION (SESSION_COMPACTED)",
    ]) {
      assert.equal(text.includes(expected), true, `formatWakeup missing ${expected}`);
    }

    const strict = captureCli();
    assert.equal(
      await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--strict", "--json"], strict.io),
      1,
      strict.err.join("\n"),
    );
    const strictJson = JSON.parse(strict.out.join("\n"));
    assert.equal(strictJson.ok, false);
    assert.equal(strictJson.sessionHealth.compacted, true);
    assert.equal(strictJson.sessionHealth.queuedStaleCount, 2);
    assert.equal(strictJson.warnings.includes("SESSION_COMPACTED"), true);
    assert.equal(strictJson.warnings.includes("STALE_QUEUE_CALLBACKS"), true);
    assert.equal(strictJson.critical.includes("SESSION_COMPACTED"), true);
    assert.equal(strictJson.critical.includes("STALE_QUEUE_CALLBACKS"), false);
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 web-schedule and cron-supervisor prompts enforce checklist, telemetry, and pointer caps", () => {
  const ref = briefRefOfLength(75, "prompt");
  const web = generatePrompt("web-schedule");
  const fields = [...web.matchAll(/^\d+\.\s+(QUEUE_CLEANUP|DRIVE_RECEIPT|ORCHESTRATOR_GATE|STALL_&_PARALLEL|EXTERNAL_SEARCH):/gm)].map((match) => match[1]);
  assert.deepEqual(fields, ["QUEUE_CLEANUP", "DRIVE_RECEIPT", "ORCHESTRATOR_GATE", "STALL_&_PARALLEL", "EXTERNAL_SEARCH"]);
  for (const token of [
    "QUEUE_CLEANUP",
    "DRIVE_RECEIPT",
    "ORCHESTRATOR_GATE",
    "STALL_&_PARALLEL",
    "EXTERNAL_SEARCH",
    "t3_queue",
    "code/_DRIVE_SYNC_RECEIPT.json",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "NO_NEW_WAVE_DELTA",
    "1x hourly",
    "12-15",
    "web-handoff",
    "scheduled/fast tier",
  ]) {
    assert.equal(web.includes(token), true, `web-schedule full prompt missing ${token}`);
  }
  assert.match(web, /12-15 wakeups via web-handoff/);
  const webPointer = buildPromptPointer("web-schedule", ref);
  assert.equal(webPointer.length < 1500, true, `web-schedule pointer too long: ${webPointer.length}`);
  for (const field of fields) {
    assert.equal(webPointer.includes(field), true, `web-schedule pointer missing ${field}`);
  }
  assert.equal(webPointer.includes(ref), true);

  const cron = generatePrompt("cron-supervisor");
  for (const token of [
    "t3_queue",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "drive.receipt",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
    "compacted",
    "queuedStaleCount",
  ]) {
    assert.equal(cron.includes(token), true, `cron-supervisor full prompt missing ${token}`);
  }
  for (const token of [
    "overwatch-cron-sweep",
    "wakeup --repo . --strict --redact-paths --json",
    "t3_thread_list(includeSubagents=true, limit=20)",
    "models --verify",
    "session-record",
    "< 500",
    'mode: "steer"',
    "never wipe",
  ]) {
    assert.equal(cron.includes(token), true, `cron-supervisor full prompt missing ${token}`);
  }
  const cronPointer = buildPromptPointer("cron-supervisor", ref);
  assert.equal(cronPointer.length < 1500, true, `cron-supervisor pointer too long: ${cronPointer.length}`);
  for (const token of [
    "t3_queue",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "drive.receipt",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
    "compacted",
    "queuedStaleCount",
  ]) {
    assert.equal(cronPointer.includes(token), true, `cron-supervisor pointer missing ${token}`);
  }
  assert.equal(cronPointer.includes(ref), true);
});

test("v1.3.7 worker-slice prompt enforces /goal safety, research evidence, and performance measurement", () => {
  const ref = briefRefOfLength(75, "worker-slice");
  const full = generatePrompt("worker-slice");
  const pointer = buildPromptPointer("worker-slice", ref);
  assert.equal(full.startsWith("## Session /goal\n"), true);
  assert.equal(full.startsWith("/goal"), false);
  assert.equal(/^\/goal\b/m.test(full), false);
  assert.equal(full.includes("RESEARCH_EVIDENCE"), true);
  assert.equal(full.includes("RESEARCH_NEEDED:"), true);
  for (const token of ["overwatch-worker", "single writer", "disjoint", "skeptical", "before/after", "targeted tests", "commit atomically", "Blocked", "PARTIAL", "STUB"]) {
    assert.equal(full.includes(token), true, `worker-slice missing ${token}`);
  }
  assert.equal(pointer.startsWith("## Session /goal\n"), true);
  assert.equal(pointer.length < 500, true, `worker-slice pointer too long: ${pointer.length}`);
  assert.equal(pointer.includes(ref), true);
  assert.equal(pointer.includes("RESEARCH_EVIDENCE"), true);
  assert.equal(pointer.includes("RESEARCH_NEEDED:"), true);
  assert.equal(squash(pointer).includes("measure before/after on runtime paths."), true);
});

test("v1.3.7 adversarial-verifier and orchestrator-goal prompts enforce gates, hysteresis, and thin coordinator", () => {
  const ref = briefRefOfLength(75, "verifier-orchestrator");
  const verifier = generatePrompt("adversarial-verifier");
  assert.equal(verifier.includes("overwatch-verifier"), true);
  for (const token of ["Omission Audit", "operator-words.md", "Wiring & Default-Path Check", "live production wiring", "non-mocked E2E", "default OFF", "Fresh-Artifact Check", "latest patch commit"]) {
    assert.equal(verifier.includes(token), true, `adversarial-verifier missing ${token}`);
  }
  const verifierPointer = buildPromptPointer("adversarial-verifier", ref);
  assert.equal(verifierPointer.length < 500, true, `adversarial-verifier pointer too long: ${verifierPointer.length}`);
  for (const gate of ["Omission Audit", "Wiring & Default-Path Check", "Fresh-Artifact Check"]) {
    assert.equal(squash(verifierPointer).includes(gate), true, `adversarial-verifier pointer missing ${gate}`);
  }
  assert.equal(verifierPointer.includes(ref), true);

  const orchestrator = generatePrompt("orchestrator-goal");
  for (const token of [
    "overwatch-orchestrator",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "clean retry",
    "bulk tier",
    "high-reasoning tier",
    "SESSION_COMPACTED",
    ">= 150m",
    ">= 800",
    ">= 30",
    "Coordinate only",
    "never implement",
    "_handoff/HANDOFF.md",
  ]) {
    assert.equal(orchestrator.includes(token), true, `orchestrator-goal missing ${token}`);
  }
  const orchestratorPointer = buildPromptPointer("orchestrator-goal", ref);
  assert.equal(orchestratorPointer.length < 500, true, `orchestrator-goal pointer too long: ${orchestratorPointer.length}`);
  for (const token of [
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "1 clean retry",
    "SESSION_COMPACTED",
    "Thin coordinator",
    "delegate all slices",
  ]) {
    assert.equal(orchestratorPointer.includes(token), true, `orchestrator-goal pointer missing ${token}`);
  }
  assert.equal(orchestratorPointer.includes(ref), true);
});

test("v1.3.7 all prompts and pointers are ASCII LF privacy-clean and vendor-agnostic", () => {
  assert.deepEqual([...VALID_PROMPT_KINDS], [
    "web-schedule",
    "web-instructions",
    "web-handoff",
    "cron-supervisor",
    "orchestrator-goal",
    "worker-slice",
    "adversarial-verifier",
  ]);
  for (const kind of VALID_PROMPT_KINDS) {
    const ref = briefRefOfLength(75, kind);
    const full = generatePrompt(kind);
    const pointer = buildPromptPointer(kind, ref);
    assertPromptHygiene(`${kind} full`, full);
    assertPromptHygiene(`${kind} pointer`, pointer);
    assert.equal(pointer.includes(ref), true, `${kind} pointer must reference its brief path`);
    const limit = COMPACT_POINTER_KINDS.has(kind) ? 500 : 1500;
    assert.equal(pointer.length < limit, true, `${kind} pointer length ${pointer.length} must be under ${limit}`);
  }
});

test("v1.3.7 prompt CLI and writePromptBrief write real temp-repo briefs with capped pointers", async () => {
  const repo = tempGitRepo();
  try {
    for (const kind of VALID_PROMPT_KINDS) {
      const ref = briefRefOfLength(75, kind);
      const direct = writePromptBrief({ kind, repo, briefOut: ref });
      const expectedPath = path.resolve(repo, ref);
      assert.equal(direct.kind, kind);
      assert.equal(direct.briefRef, ref);
      assert.equal(direct.briefPath, expectedPath);
      assert.equal(direct.fullPrompt, generatePrompt(kind));
      assert.equal(direct.fullPromptChars, direct.fullPrompt.length);
      const expectedFileText = direct.fullPrompt.endsWith("\n") ? direct.fullPrompt : `${direct.fullPrompt}\n`;
      assert.equal(fs.readFileSync(expectedPath, "utf8"), expectedFileText);

      const cap = captureCli();
      const code = await runCli(["prompt", "--kind", kind, "--repo", repo, "--brief-out", ref, "--json"], cap.io);
      assert.equal(code, 0, `${kind}: ${cap.err.join(" ")}`);
      const payload = JSON.parse(cap.out.join("\n"));
      const pointer = buildPromptPointer(kind, ref);
      assert.equal(payload.kind, kind);
      assert.equal(payload.privacyClean, true);
      assert.equal(payload.briefPath, expectedPath);
      assert.equal(payload.prompt, pointer);
      assert.equal(payload.pointerChars, pointer.length);
      assert.equal(payload.fullPromptChars, direct.fullPromptChars);
      const limit = COMPACT_POINTER_KINDS.has(kind) ? 500 : 1500;
      assert.equal(payload.pointerChars < limit, true, `${kind} CLI pointer length ${payload.pointerChars} must be under ${limit}`);
      assert.equal(fs.readFileSync(expectedPath, "utf8"), expectedFileText);
    }
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 malformed hand-edited session numbers fall back to 0 in health evaluation and merge", () => {
  const repo = tempGitRepo();
  try {
    const target = sessionStatePath(repo);
    const numericFields = ["runCount", "itemCount", "activeWorkers", "activeVerifiers", "queuedStaleCount"];
    const malformedValues = [true, false, [3], { value: 3 }, 2.9, 1e20, "4", "-1", null];
    for (const field of numericFields) {
      for (const bad of malformedValues) {
        const health = evaluateSessionHealth(
          stateFixture({
            startedAt: isoMinutesAgo(5, NOW_MS),
            updatedAt: isoMinutesAgo(1, NOW_MS),
            compacted: false,
            [field]: bad,
          }),
          { nowMs: NOW_MS },
        );
        const label = `${field}=${JSON.stringify(bad)}`;
        assert.equal(health[field], 0, `${label} must fall back to 0`);
        assert.equal(health.rotationRequired, false, `${label} must not trigger rotation`);
        assert.deepEqual(health.rotationReasons, [], `${label} must not add rotation reasons`);
        assert.equal(health.warnings.includes("SESSION_ROTATION_REQUIRED"), false, `${label} must not warn rotation`);
        assert.equal(health.warnings.includes("STALE_QUEUE_CALLBACKS"), false, `${label} must not emit false STALE_QUEUE_CALLBACKS`);
      }
    }

    const malformedOnDisk = {
      startedAt: isoMinutesAgo(5, NOW_MS),
      updatedAt: isoMinutesAgo(1, NOW_MS),
      runCount: true,
      itemCount: [3],
      activeWorkers: 2.9,
      activeVerifiers: 1e20,
      queuedStaleCount: "4",
      workerIdleMin: {},
      backlogOpen: false,
      compacted: false,
      lastResearchAt: isoMinutesAgo(5, NOW_MS),
      lastRotationAt: null,
      cronThreadRole: "dedicated-supervisor",
    };
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `${JSON.stringify(malformedOnDisk, null, 2)}\n`, "utf8");

    const loaded = readSessionState(repo);
    assert.equal(loaded.present, true);
    assert.equal(loaded.parseError, null);
    const health = evaluateSessionHealth(loaded.state, { nowMs: NOW_MS });
    for (const field of numericFields) {
      assert.equal(health[field], 0, `loaded ${field} must fall back to 0`);
    }
    assert.equal(health.rotationRequired, false);
    assert.deepEqual(health.rotationReasons, []);
    assert.deepEqual(health.warnings, []);
    assert.equal(health.warnings.includes("STALE_QUEUE_CALLBACKS"), false);

    const merged = recordSessionState({ repo, session: {} });
    assert.equal(merged.ok, true);
    for (const field of numericFields) {
      assert.equal(merged.state[field], 0, `merged ${field} must be normalized to 0`);
    }
    assert.equal(merged.state.compacted, false);
    assert.equal(merged.state.cronThreadRole, "dedicated-supervisor");
    assert.equal(merged.state.startedAt, malformedOnDisk.startedAt);
    const persisted = JSON.parse(fs.readFileSync(target, "utf8"));
    assert.deepEqual(persisted, merged.state);
    for (const field of numericFields) {
      assert.equal(persisted[field], 0, `persisted ${field} must stay normalized 0`);
    }
    assert.equal(evaluateSessionHealth(persisted, { nowMs: NOW_MS }).warnings.includes("STALE_QUEUE_CALLBACKS"), false);
  } finally {
    cleanupRepo(repo);
  }
});

test("v1.3.7 agent-overwatch --help and HELP_TEXT document session-record compacted and queued-stale parity", () => {
  const expectedLine =
    "agent-overwatch session-record [--repo|--target <dir>] [--started-at <iso>] [--run-count <n>] [--item-count <n>] [--cron-role <role>] [--compacted <true|false>] [--queued-stale <n>] [--reset] [--json]";
  assert.equal(HELP_TEXT.includes(expectedLine), true, "HELP_TEXT must document session-record --compacted and --queued-stale");
  for (const token of ["--compacted <true|false>", "--queued-stale <n>"]) {
    assert.equal(HELP_TEXT.includes(token), true, `HELP_TEXT missing ${token}`);
  }
  const res = spawnSync(process.execPath, [BIN_PATH, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
  assert.equal(res.stdout.includes(expectedLine), true, "agent-overwatch --help must include the session-record telemetry flags");
  for (const token of ["--compacted <true|false>", "--queued-stale <n>"]) {
    assert.equal(res.stdout.includes(token), true, `agent-overwatch --help missing ${token}`);
  }
});

test("v1.3.7 templates, workflows, skills, and Diataxis docs stay synced and vendor-neutral", () => {
  const forbiddenSlugs = ["neon", "hydrogen", "deepseek", "gemini-4"];
  for (const [rel, tokens] of Object.entries(SYNCED_V137_FILES)) {
    const text = readSkillOrFile(rel);
    assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
    assert.equal(text.endsWith("\n"), true, `${rel} must be newline-terminated`);
    assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
    assert.equal(text.trim().length > 0, true, `${rel} must stay non-empty`);
    assertContainsAll(rel, text, tokens);
    const lower = text.toLowerCase();
    for (const slug of forbiddenSlugs) {
      assert.equal(lower.includes(slug), false, `${rel} must not contain vendor/model slug ${slug}`);
    }
  }
});

test("v1.3.7 release metadata, managed templates, docs index, CHANGELOG, and P14 operator words stay in sync", () => {
  const pkg = JSON.parse(readRepoFile("package.json"));
  const shipVersion = pkg.version;
  const [shipMajor, shipMinor, shipPatch] = shipVersion.split(".").map((part) => Number.parseInt(part, 10));
  const atLeastV137 =
    shipMajor > 1 || (shipMajor === 1 && (shipMinor > 3 || (shipMinor === 3 && shipPatch >= 7)));
  assert.equal(atLeastV137, true, `package.json must stay at v1.3.7 or newer (got ${shipVersion})`);
  assert.equal(pkg.scripts.test.includes("tests/v137-supervision-hardening.test.mjs"), true, "npm test must run the v1.3.7 suite");

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(
      readRepoFile(rel).split("\n")[0],
      `<!-- overwatch:managed:start version="${shipVersion}" -->`,
      `${rel} line 1 must carry the shipped managed-block version`,
    );
  }

  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  const releaseRel = "docs/releases/v1.3.7.md";
  assert.equal(harnessCfg.standingPureDocs.includes(releaseRel), true, ".agent-harness.json must list v1.3.7 release notes");
  const v137Index = harnessCfg.standingPureDocs.indexOf(releaseRel);
  const v136Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.6.md");
  assert.equal(v136Index >= 0, true, ".agent-harness.json must keep the v1.3.6 release notes");
  assert.equal(v137Index, v136Index - 1, "v1.3.7 release notes must sit directly before v1.3.6");

  const docsIndex = readRepoFile("docs/README.md");
  assert.equal(docsIndex.includes("- [Agent Overwatch v1.3.7 Release Notes](releases/v1.3.7.md)"), true);
  assert.equal(docsIndex.indexOf("releases/v1.3.7.md") < docsIndex.indexOf("releases/v1.3.6.md"), true);

  const changelog = readRepoFile("CHANGELOG.md");
  assert.equal(changelog.includes("## [1.3.7]"), true, "CHANGELOG.md must include the v1.3.7 section");
  assert.equal(changelog.includes("docs/releases/v1.3.7.md"), true, "CHANGELOG.md must link the v1.3.7 release notes");

  const release = readRepoFile(releaseRel);
  assert.equal(release.startsWith("# Agent Overwatch v1.3.7 Release Notes\n"), true);
  const releaseLines = release.split("\n");
  for (const heading of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(releaseLines.includes(heading), true, `${releaseRel} missing mandatory heading ${heading}`);
  }

  const operatorWords = readRepoFile("docs/reference/requirements/operator-words.md");
  const operatorLines = operatorWords.split("\n");
  assert.equal(
    operatorLines.some((line) => line.startsWith("### P14 (2026-12-15 06:45 UTC)") && line.includes("v1.3.7 supervision hardening audit directive")),
    true,
    "operator-words.md must preserve P14 verbatim",
  );
  assert.equal(operatorWords.includes("Audit both my projects on old agent-harness"), true, "P14 directive body must stay verbatim");
  assert.equal(operatorWords.includes("T = task(formerly worker-tier), C = Chat."), true, "P14 directive body must stay verbatim");
});

test("v1.3.7 P15 web supervisor workflow states 8 prompts with exactly 8 fenced text blocks and 8 picker rows", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const lines = text.split("\n");
  assert.equal(lines[0], "# Lean Web AI Supervisor Prompts (8 Copy-Paste Prompts)");
  assert.equal(text.includes("\r"), false, `${WEB_PROMPT_WORKFLOW_REL} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${WEB_PROMPT_WORKFLOW_REL} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${WEB_PROMPT_WORKFLOW_REL} must end with a newline`);
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${WEB_PROMPT_WORKFLOW_REL} must stay pure 7-bit ASCII`);

  assert.equal((text.match(/^```text$/gm) || []).length, 8, "workflow must expose exactly 8 ```text prompt blocks");
  assert.equal((text.match(/^```$/gm) || []).length, 8, "each prompt block must close with exactly 8 closing fences");
  assert.equal((text.match(/^## \d+\. /gm) || []).length, 8, "workflow must carry exactly 8 numbered prompt sections");
  assert.equal(/^## 9\./m.test(text), false, "workflow must not define a ninth prompt");

  const sections = webPromptSections(text);
  assert.deepEqual([...sections.keys()], [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...sections.values()].map((section) => section.title), WEB_PROMPT_PACK_TITLES);
  for (const [number, section] of sections) {
    const blocks = fencedTextBlocks(section.body);
    assert.equal(blocks.length, 1, `Prompt ${number} must carry exactly one fenced text block`);
    assert.match(blocks[0], /^@/, `Prompt ${number} block must open with its skill mentions`);
    assert.equal(blocks[0].includes("<T3_CONNECTOR>"), true, `Prompt ${number} block must keep the T3 connector placeholder`);
    assert.equal(blocks[0].includes("<REMOTE_MCP_BRIDGE>"), true, `Prompt ${number} block must keep the Remote MCP bridge placeholder`);
  }

  const rows = quickPickerRows(text);
  assertPickerNumbers(`${WEB_PROMPT_WORKFLOW_REL} Quick Picker`, rows);
  for (const row of rows) {
    assert.equal(row.link.startsWith(`#${row.number}-`), true, `workflow picker row ${row.number} must anchor to its prompt heading`);
    assert.notEqual(row.mode, "", `workflow picker row ${row.number} must declare its mode`);
  }
  assert.equal(rows[4].mode.includes("fast/scheduled tier"), true, "Prompt 5 picker row must advertise the fast/scheduled tier");
  assert.equal(rows[5].mode.includes("fast/scheduled tier"), true, "Prompt 6 picker row must advertise the fast/scheduled tier");
  assert.equal(rows[6].mode.includes("high-reasoning tier"), true, "Prompt 7 picker row must advertise the high-reasoning tier");
  assert.equal(/^\| 9 \|/m.test(text), false, "workflow Quick Picker must not carry a ninth row");
});

test("v1.3.7 P15 prompts 1-4 keep v1.3.7 supervision checks and the lean 12-15 wakeup rollover", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const sections = webPromptSections(text);
  const coreTokens = [
    "t3_queue",
    "_DRIVE_SYNC_RECEIPT.json",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
    "Omission Audit",
    "Wiring & Default-Path Check",
    "Fresh-Artifact Check",
  ];
  for (const number of [1, 2, 3]) {
    const flat = squash(fencedTextBlocks(sections.get(number).body).join("\n"));
    assertContainsAll(`Prompt ${number}`, flat, coreTokens);
    assert.equal(flat.includes("don't spawn a colliding duplicate") || flat.includes("no duplicate spawns"), true, `Prompt ${number} must forbid duplicate T3 spawns`);
  }
  for (const number of [1, 2]) {
    const flat = squash(fencedTextBlocks(sections.get(number).body).join("\n"));
    assertContainsAll(`Prompt ${number}`, flat, ["Provider-Blip Hysteresis", "orchestrator_capabilities", "high-reasoning tier", "_handoff/HANDOFF.md"]);
  }
  for (const number of [2, 3]) {
    assert.equal(squash(fencedTextBlocks(sections.get(number).body).join("\n")).includes("Verified against:"), true, `Prompt ${number} must require Verified against:`);
  }

  const handoff = squash(fencedTextBlocks(sections.get(4).body).join("\n"));
  assertContainsAll(`Prompt 4 (${WEB_PROMPT_WORKFLOW_REL})`, handoff, [
    "@web-session-handoff",
    "`<= 20`-line pointer-only handoff",
    "`<= 5` constraints/dead ends with `WHY`",
    "never put AI prose in `operator-words.md`",
    "Use this handoff every 12-15 scheduled wakeups to rotate the Web supervision thread and clear template inertia, then re-arm the schedule with Prompt 5 or Prompt 6.",
    "t3_thread_list(includeSubagents=true)",
    "STOP for my next prompt",
  ]);
  assert.equal(sections.get(4).body.includes("web-handoff"), true, "Prompt 4 section must reference the web-handoff prompt kind");
  assert.equal(sections.get(4).body.includes("12-15 scheduled wakeups"), true, "Prompt 4 section notes the 12-15 wakeup rollover cadence");
});

test("v1.3.7 P15 prompts 5 and 6 force the 5-field fast-tier checklist, cadence, and rollover; Prompt 6 preserves autonomous safety boundaries", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const sections = webPromptSections(text);
  const fieldRe = /^\d+\.\s+(QUEUE_CLEANUP|DRIVE_RECEIPT|ORCHESTRATOR_GATE|STALL_&_PARALLEL|EXTERNAL_SEARCH):/gm;
  const sharedTokens = [
    "Forced 5-field structured output checklist",
    "emit ALL five fields non-empty on every tick",
    "1x hourly max",
    "12-15 wakeups via Prompt 4",
    "web-handoff",
    "hardened for fast/scheduled tier models",
    "scheduled/fast tier",
    "NO_NEW_WAVE_DELTA",
    "NEVER run cron on the Main Orchestrator",
    "all 5 fields non-empty",
    "Verified against:",
  ];
  for (const number of [5, 6]) {
    const block = fencedTextBlocks(sections.get(number).body).join("\n");
    const flat = squash(block);
    assert.deepEqual([...block.matchAll(fieldRe)].map((match) => match[1]), CHECKLIST_TOKENS, `Prompt ${number} must enumerate exactly the 5 checklist fields in order`);
    assertContainsAll(`Prompt ${number}`, flat, sharedTokens);
    assert.equal(flat.includes("one bounded steer") || flat.includes("one bounded steering action"), true, `Prompt ${number} must cap each tick to one bounded steer`);
  }

  const prompt5 = squash(fencedTextBlocks(sections.get(5).body).join("\n"));
  assertContainsAll("Prompt 5", prompt5, ["Operator-gated escalation", "pause and ask the operator", "never report `DONE` while any gap remains"]);
  assert.equal(prompt5.includes("edit: deny"), false, "Prompt 5 is operator-gated and must not delegate autonomous reversible decisions");
  assert.equal(prompt5.includes("Autonomous decision rule"), false, "Prompt 5 must not carry Prompt 6's autonomous decision rule");

  const prompt6 = squash(fencedTextBlocks(sections.get(6).body).join("\n"));
  assertContainsAll("Prompt 6", prompt6, [
    "operator is away",
    "Autonomous decision rule",
    "safest reversible",
    "operator-words.md",
    "independent read-only T3 peer-review session (`edit: deny`)",
    "edit: deny",
    "never mark synthetic/mocked proxies `DONE`",
    "never run destructive/irreversible actions or touch secrets/billing/remote pushes",
    "Halt only on hard safety boundaries",
    "rollback",
    "Provider-Blip Hysteresis",
    "never put AI prose in `operator-words.md`",
    "`<= 1` writer each",
  ]);
});

test("v1.3.7 P15 prompt 7 carries high-reasoning omission, research, wiring, artifact, and Drive integrity guardrails", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const sectionBody = webPromptSections(text).get(7).body;
  const flat = squash(fencedTextBlocks(sectionBody).join("\n"));
  assertContainsAll("Prompt 7", flat, [
    "High-reasoning tier deep compliance and omission audit",
    "Prompts 5-6",
    "docs/reference/requirements/operator-words.md",
    "Omission Audit",
    "not just diff lines",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "before/after performance measurements",
    "live production wiring",
    "non-mocked E2E enablement test",
    "default OFF",
    "Fresh-Artifact Check",
    "tested binaries and artifacts built after the latest patch commit",
    "_DRIVE_SYNC_RECEIPT.json",
    "--check-dedupe",
    "rclone dedupe --dedupe-mode list",
    "_COMPLETE.json",
    "snapshots/",
    "Verified against:",
    "zero duplicate spawns",
    "Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check",
  ]);
  assert.equal(sectionBody.includes("high-reasoning tier"), true, "Prompt 7 section must declare the high-reasoning tier");
  assert.equal(sectionBody.includes("Prompt 7"), true, "Prompt 7 section must identify itself in the guide cross-references");
});

test("v1.3.7 P15 prompt 8 carries zero-interference harness upgrade guardrails", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const sectionBody = webPromptSections(text).get(8).body;
  const flat = squash(fencedTextBlocks(sectionBody).join("\n"));
  assertContainsAll("Prompt 8", flat, [
    "t3_thread_list(includeSubagents=true)",
    "GPU/RAM workloads are never disrupted",
    "Do not spawn a colliding duplicate",
    "chore/overwatch-v<ver>",
    "agent-overwatch upgrade --repo .",
    "preserving `.agent-harness.json`",
    "node scripts/agent/overwatch.mjs verify --repo . --skip-hooks",
    "node scripts/agent/overwatch.mjs audit --repo . --stage all --strict",
    "node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict",
    "git worktree remove",
    "git worktree prune",
    "single-flight `drive-code-sync.mjs --check-dedupe --apply`",
    "never stack a second sync on the same folder",
    "Verified against:",
  ]);
  assert.equal(sectionBody.includes("Prompt 8"), true, "Prompt 8 section must identify itself in the upgrade guidance");
});

test("v1.3.7 P15 how-to picker mirrors all 8 prompts and the two-tier scheduled vs. high-reasoning audit split", () => {
  const text = readRepoFile(WEB_PROMPT_HOWTO_REL);
  assert.equal(text.split("\n")[0], "# Use Lean Web AI Supervisor Prompts (8 Copy-Paste Prompts)");
  assert.equal(text.includes("\r"), false, `${WEB_PROMPT_HOWTO_REL} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${WEB_PROMPT_HOWTO_REL} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${WEB_PROMPT_HOWTO_REL} must end with a newline`);
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${WEB_PROMPT_HOWTO_REL} must stay pure 7-bit ASCII`);
  assert.equal(text.includes("## Quick Picker"), true, "how-to must expose its Quick Picker section");

  const rows = quickPickerRows(text);
  assertPickerNumbers(`${WEB_PROMPT_HOWTO_REL} Quick Picker`, rows);
  for (const row of rows) {
    assert.equal(
      row.link.startsWith(`../../orchestrator/workflows/web-supervisor-prompts.md#${row.number}-`),
      true,
      `how-to picker row ${row.number} must link to the canonical prompt ${row.number} anchor`,
    );
  }
  for (const row of rows.slice(0, 4)) assert.equal(row.mode.includes("Interactive"), true, `how-to row ${row.number} must be interactive`);
  assert.equal(rows[4].mode.includes("fast/scheduled tier"), true);
  assert.equal(rows[5].mode.includes("fast/scheduled tier"), true);
  assert.equal(rows[6].mode.includes("high-reasoning tier"), true);
  assert.equal(rows[7].mode.includes("Maintenance"), true);

  assertContainsAll(WEB_PROMPT_HOWTO_REL, text, [
    "8-Prompt Pack",
    "the eight lean, vendor-neutral copy-paste prompts",
    "two-tier split",
    "Prompts 5 and 6",
    "Prompt 7",
    "Prompt 8",
    "`fast/scheduled tier`",
    "`high-reasoning tier`",
    "forced 5-field output checklist",
    "forced 5-field structured checklist",
    "1x hourly max",
    "12-15 wakeups",
    "`<= 20`-line pointer-only handoff",
    "verifies live state and stops for your next instruction",
  ]);
  assertContainsAll(`${WEB_PROMPT_HOWTO_REL} Prompt 8 procedure`, text, [
    "t3_thread_list(includeSubagents=true)",
    "overwatch.mjs verify --repo . --skip-hooks",
    "overwatch.mjs audit --repo . --stage all --strict",
    "overwatch.mjs doctor --repo . --redact-paths --strict",
    "prune the temporary worktree",
    "drive-code-sync.mjs --check-dedupe --apply",
  ]);
  assertNoStalePromptCounts(WEB_PROMPT_HOWTO_REL, text);
});

test("v1.3.7 P15 prompt counts stay at 8 across README, orchestrator, upgrade, release, skills docs, and CHANGELOG [1.3.7]", () => {
  const expectedCountTokens = {
    "orchestrator/workflows/web-supervisor-prompts.md": [
      "# Lean Web AI Supervisor Prompts (8 Copy-Paste Prompts)",
      "Eight lean, vendor-neutral copy-paste prompts",
      "these 8 prompts",
    ],
    "docs/how-to/web-supervisor-prompts.md": [
      "# Use Lean Web AI Supervisor Prompts (8 Copy-Paste Prompts)",
      "eight lean, vendor-neutral copy-paste prompts",
      "Canonical 8-Prompt Pack",
    ],
    "docs/README.md": ["- [Use Lean Web AI Supervisor Prompts (8 Copy-Paste Prompts)](how-to/web-supervisor-prompts.md)"],
    "README.md": ["the P15 Option A 8-prompt Web AI supervisor pack"],
    "orchestrator/README.md": ["Eight lean, vendor-neutral copy-paste Web AI supervisor prompts"],
    "docs/how-to/upgrade-prompts.md": [
      "(P15 Option A)",
      "the 8 lean copy-paste prompts",
      "upgrading the v1.3.6 Web AI prompt pack to 8 prompts",
    ],
    "docs/releases/v1.3.7.md": [
      "**P15 Option A 8-prompt Web AI supervisor pack",
      "from six to eight copy-paste prompts",
      "The quick picker expands to 8 rows",
    ],
    "examples/theo-t3-recommended/SKILLS.md": ["8 lean Web AI supervisor prompts (interactive checks"],
  };
  for (const [rel, tokens] of Object.entries(expectedCountTokens)) {
    const text = readRepoFile(rel);
    assertContainsAll(rel, text, tokens);
    assertNoStalePromptCounts(rel, text, { keepV136History: rel === "README.md" || rel === "docs/how-to/upgrade-prompts.md" });
    assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
    assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
    assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
  }

  const changelog = readRepoFile("CHANGELOG.md");
  const v137 = changelogVersionSection(changelog, "1.3.7");
  assert.equal(v137.startsWith("## [1.3.7] - 2026-12-15"), true, "CHANGELOG [1.3.7] section must keep its release heading");
  assertContainsAll("CHANGELOG.md [1.3.7]", v137, [
    "**P15 Option A 8-Prompt Web AI Supervisor Pack",
    "from six to eight copy-paste prompts",
    "Prompt 7",
    "Prompt 8",
    "sweeps all current-version 6/six prompt counts to 8/eight",
  ]);
  assertNoStalePromptCounts("CHANGELOG.md [1.3.7]", v137);
});

test("v1.3.7 P15 operator directive is captured verbatim in operator-words.md", () => {
  const operatorWords = readRepoFile("docs/reference/requirements/operator-words.md");
  const operatorLines = operatorWords.split("\n");
  assert.equal(
    operatorLines.some((line) => line.startsWith("### P15 (2026-12-15 08:14 UTC)") && line.includes("v1.3.7 Option A 8 lean Web AI supervisor prompts directive")),
    true,
    "operator-words.md must preserve the P15 heading verbatim",
  );
  const p15Index = operatorWords.indexOf("### P15 (2026-12-15 08:14 UTC)");
  assert.notEqual(p15Index, -1);
  assert.equal(p15Index > operatorWords.indexOf("### P14 (2026-12-15 06:45 UTC)"), true, "P15 must follow P14 chronologically");
  const p15Body = operatorWords.slice(p15Index);
  const block = p15Body.match(/```text\n([\s\S]*?)```/);
  assert.ok(block, "P15 directive must be captured inside a ```text fence");
  assert.equal(
    squash(block[1]),
    "shouldnt new template prompts be created for web? similar to the prompts i created `20698f42571d6ffdd5e3ba0ff803534f623e16a2`? Option A is clean",
    "P15 directive body must stay verbatim",
  );
});

test("v1.3.7 P15 web prompt docs stay privacy-clean and vendor-neutral and the repo privacy stage reports 0 findings", async () => {
  const privacyCheckedFiles = [WEB_PROMPT_WORKFLOW_REL, WEB_PROMPT_HOWTO_REL, "orchestrator/README.md", "examples/theo-t3-recommended/SKILLS.md"];
  const forbiddenVendorTokens = ["neon", "hydrogen", "deepseek", "gemini-4", "punal", "t3.codes", "c:\\", "d:\\", "/users/", "/home/", "file:///"];
  for (const rel of privacyCheckedFiles) {
    const text = readRepoFile(rel);
    const lower = text.toLowerCase();
    for (const token of forbiddenVendorTokens) {
      assert.equal(lower.includes(token), false, `${rel} must not leak vendor/model/personal token "${token}"`);
    }
    assert.equal(/\b[0-9a-f]{32,}\b/i.test(text), false, `${rel} must not leak a private identifier`);
    assert.equal(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(text), false, `${rel} must not leak a UUID`);
  }

  const audit = await runAudit({ repo: REPO_ROOT, stage: "privacy", strict: true });
  assert.equal(audit.ok, true, `repo privacy audit must pass with 0 findings (failed stages: ${audit.failed.join(", ")})`);
  assert.equal(audit.summary.failed, 0);
  const privacyStage = audit.stages.find((stage) => stage.id === "privacy");
  assert.ok(privacyStage, "audit must include the privacy stage");
  assert.equal(privacyStage.status, "PASS");
  assert.equal(privacyStage.findings.length, 0, `privacy stage findings: ${privacyStage.findings.join(" | ")}`);
  assert.equal(privacyStage.metrics.leaks, 0);
  assert.equal(privacyStage.metrics.privacyFiles > 0, true, "privacy stage must scan tracked files");
});

test("v1.3.10 single-owner skill pin: t3-code-agent owns full steer/queue protocol while non-owner skills point to it", () => {
  const owner = readSkillBundle("orchestrator/skills/t3-code-agent/SKILL.md");
  for (const token of [
    ...TELEMETRY_TOKENS,
    'mode: "steer"',
    "active timer-loop thread(s)",
    "t3_queue",
    "handled-callback/stale/duplicate",
    "targetRunId",
    "never blind-cancel all queued entries",
    "promote",
    "session-record --queued-stale 0",
    "_handoff/HANDOFF.md",
  ]) {
    assert.equal(owner.includes(token), true, `t3-code-agent must own full steer/queue token "${token}"`);
  }
  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
  ]) {
    const text = readSkillBundle(rel);
    assert.equal(text.includes("t3-code-agent"), true, `${rel} must point to sole-owner t3-code-agent`);
    assert.equal(text.includes("handled-callback/stale/duplicate"), false, `${rel} must not duplicate full callback classification boilerplate`);
    assert.equal(text.includes("never blind-cancel all queued entries or cancel a live/unhandled/mid-flight callback"), false, `${rel} must not duplicate full queue-drain procedure`);
  }
});
