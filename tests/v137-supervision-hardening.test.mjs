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
    "task-first L3",
    "edit: deny",
    "Fresh artifacts",
    "tracked-source mtime <= binary mtime",
    ".cache/build-stamp.json",
    "operator-words.md",
    "privacy-clean",
    "<= 12-15",
    "Always allow",
    "<= 20",
    "Blocked`/`PARTIAL`/`STUB`/`DEFERRED`",
    "Dedicated T3 Cron Supervisor",
    "OFF by default",
    "session-record --successor-running true",
    "SUCCESSOR_NOT_RUNNING",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "<=3",
    "single-owner hotspot",
    "clean `.cache/briefs/`",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "MODEL_TIER_UNRESOLVED",
    "Never guess models",
    "_handoff/HANDOFF.md",
    "everyMs: 1200000",
    "freshSession: true",
    "t3_thread_list",
    "agent-harness",
  ],
  "harness/templates/AGENTS.t3.md": [
    "task-first L3",
    "edit: deny",
    "Fresh artifacts",
    "tracked-source mtime <= binary mtime",
    ".cache/build-stamp.json",
    "operator-words.md",
    "privacy-clean",
    "<= 12-15",
    "Always allow",
    "<= 20",
    "Blocked`/`PARTIAL`/`STUB`/`DEFERRED`",
    "Dedicated T3 Cron Supervisor",
    "OFF by default",
    "session-record --successor-running true",
    "SUCCESSOR_NOT_RUNNING",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "<=3",
    "single-owner hotspot",
    "clean `.cache/briefs/`",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "MODEL_TIER_UNRESOLVED",
    "Never guess models",
    "_handoff/HANDOFF.md",
    "everyMs: 1200000",
    "freshSession: true",
    "t3_thread_list",
    "agent-harness",
  ],
  "examples/theo-t3-recommended/AGENTS.md": [
    "task-first L3",
    "edit: deny",
    "Fresh artifacts",
    "tracked-source mtime <= binary mtime",
    ".cache/build-stamp.json",
    "operator-words.md",
    "privacy-clean",
    "<= 12-15",
    "Always allow",
    "<= 20",
    "Blocked`/`PARTIAL`/`STUB`/`DEFERRED`",
    "Dedicated T3 Cron Supervisor",
    "OFF by default",
    "session-record --successor-running true",
    "SUCCESSOR_NOT_RUNNING",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "<=3",
    "single-owner hotspot",
    "clean `.cache/briefs/`",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "MODEL_TIER_UNRESOLVED",
    "MODEL_TIER_MISMATCH",
    "_handoff/HANDOFF.md",
    "everyMs: 1200000",
    "freshSession: true",
    "t3_thread_list",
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
    "compacted",
    "queuedStaleCount",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-session-handoff",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
  ],
  "orchestrator/skills/pc-dev-workspace/SKILL.md": [
    ...CHECKLIST_TOKENS,
    ...VERIFIER_GATE_TOKENS,
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "NO_NEW_WAVE_DELTA",
    "1x hourly max",
    "12-15",
    "web-session-handoff",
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
  assert.deepEqual(health.warnings, ["SESSION_ROTATION_REQUIRED", "SESSION_COMPACTED", "SUCCESSOR_NOT_RUNNING"]);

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
    "1x/hour Web",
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
    "t3_thread_list(includeSubagents=true)",
    "models --verify",
    "session-record",
    "< 500",
    'mode: "steer"',
    "never Main Orchestrator",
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
  assert.equal(squash(pointer).includes("measure before/after."), true);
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
  for (const gate of ["Omission Audit", "Wiring & Default-Path", "Fresh-Artifact"]) {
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
    ">=150m",
    ">=800",
    ">=30",
    "coordinate only",
    "edit: deny",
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
    "agent-overwatch session-record [--repo|--target <dir>] [--started-at <iso>] [--run-count <n>] [--item-count <n>] [--cron-role <role>] [--compacted <true|false>] [--queued-stale <n>] [--successor-running <true|false>] [--violation <code>] [--reset] [--json]";
  assert.equal(HELP_TEXT.includes(expectedLine), true, "HELP_TEXT must document session-record --compacted and --queued-stale");
  for (const token of ["--compacted <true|false>", "--queued-stale <n>", "--successor-running <true|false>", "--violation <code>"]) {
    assert.equal(HELP_TEXT.includes(token), true, `HELP_TEXT missing ${token}`);
  }
  const res = spawnSync(process.execPath, [BIN_PATH, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
  assert.equal(res.stdout.includes(expectedLine), true, "agent-overwatch --help must include the session-record telemetry flags");
  for (const token of ["--compacted <true|false>", "--queued-stale <n>", "--successor-running <true|false>", "--violation <code>"]) {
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
    const forbiddenForFile = rel === "docs/how-to/upgrade-prompts.md"
      ? forbiddenSlugs.filter((slug) => slug !== "deepseek")
      : forbiddenSlugs;
    for (const slug of forbiddenForFile) {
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

test("v1.3.10 Slice 3B: web supervisor workflow embeds 21 lean @skill prompts, 4-part formula, and slim fallback cards under 1800 chars", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const lines = text.split("\n");
  assert.equal(lines[0], "# Lean Web AI Supervisor Prompts (21 @skill Catalog + Fallback Cards)");
  assert.equal(text.includes("\r"), false, `${WEB_PROMPT_WORKFLOW_REL} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${WEB_PROMPT_WORKFLOW_REL} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${WEB_PROMPT_WORKFLOW_REL} must end with a newline`);
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${WEB_PROMPT_WORKFLOW_REL} must stay pure 7-bit ASCII`);
  assert.equal(/\bPrompts?\s+[1-8]\b/.test(text), false, "workflow must not use positional Prompt 1..8 references");
  assert.equal(text.includes("Prompts 5-6"), false, "workflow must not use positional Prompts 5-6 references");
  assert.equal(/^\|\s*#\s*\|/m.test(text), false, "workflow must not use a # numbered picker column");

  const blocks = [...text.matchAll(/```text\n([\s\S]*?)```/g)].map((match) => match[1]);
  assert.equal(blocks.length === 30, true, `workflow must expose 30 text blocks (formula + 21 prompts + 8 fallback cards), got ${blocks.length}`);
  for (const block of blocks) {
    assert.equal(block.trim().length < 1800, true, `every fenced card must stay under 1800 chars, got ${block.trim().length}`);
  }
  assert.equal(blocks[0].trim(), "@<skill> + <PROJECT> ONLY + <exact action / file pointer> + <output cap & gate>");

  for (const token of [
    "@<skill>",
    "<PROJECT> ONLY",
    "<output cap & gate>",
    "4-Part Formula",
    "## 21 Lean & Mean `@skill` Prompt Examples",
    "### Start, Status & Pulse Checks",
    "### Research, Features & Pre-Live Hardening",
    "### Debugging, Failures & Recovery",
    "### Parallelism, Bookkeeping & Drive Hygiene",
    "### Schedules, Audits, Upgrades & Handoff",
    "## Fallback Cards (Runtimes Without Skill Loading)",
    "INDEX.md",
    "--audit-workspace",
    "overwatch.mjs models",
    "overwatch-orchestrator",
    "overwatch-cron-sweep",
    "skills sync --apply",
    "duplicate-skill-dirs",
    "overwatch.mjs archive",
    "DRIVE_CODE_MIDWAVE_LAG",
    "DRIVE_CODE_STALE_HEAD",
    "delegate_task",
    "single-project scope lock",
    "delta-only",
    "1x/hour",
  ]) {
    assert.equal(text.includes(token), true, `${WEB_PROMPT_WORKFLOW_REL} missing capability token "${token}"`);
  }
});

test("v1.3.10 Slice 3B: lean @skill catalog covers all five categories with minimal-word prompts and placeholders", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const catalog = text.slice(text.indexOf("## 21 Lean & Mean"), text.indexOf("## Capability Notes"));
  assert.equal((catalog.match(/^### /gm) || []).length, 5, "catalog must contain five category headings");
  const prompts = [...catalog.matchAll(/```text\n([\s\S]*?)```/g)].map((match) => match[1].trim());
  assert.equal(prompts.length, 21, "catalog must embed exactly 21 lean @skill prompt examples");
  for (const prompt of prompts) {
    assert.equal(prompt.startsWith("@"), true, `every lean prompt must open with its @skill mention: ${prompt.slice(0, 60)}`);
    assert.equal(prompt.includes("<PROJECT> ONLY"), true, `every lean prompt must pin <PROJECT> ONLY: ${prompt.slice(0, 60)}`);
    assert.equal(prompt.split("\n").length <= 3, true, `every lean prompt must stay 1-3 lines: ${prompt.slice(0, 60)}`);
  }
  for (const token of [
    "Cold-start takeover (brand-new chat only)",
    "@supervisor-workflows supervision-check for <PROJECT> ONLY",
    "Pulse check <PROJECT> ONLY",
    "verify live prereq scripts",
    "research-and-plan for <PROJECT> ONLY on <TOPIC>",
    "pre-live-audit for <PROJECT> ONLY on <MILESTONE>",
    "record this verbatim in operator-words.md first",
    "build <PHASE_1> headless/API first, then <PHASE_2> UI/preview",
    "read `.cache/<error>.log` (do not guess)",
    "host network blip cleared",
    "quota/account restored",
    "VIOLATION check - active worker used wrong model",
    "delegate_task parallelism",
    "inspect `t3_queue` + unsettled completed threads",
    "run read-only `--audit-workspace` (INDEX.md, docs/",
    "shared `<SHARED_DATASET>` first",
    "Run `hourly-wakeup` for <PROJECT> ONLY",
    "Run `unattended-wakeup` for <PROJECT> ONLY",
    "deep-compliance-audit for <PROJECT> ONLY",
    "harness-upgrade for <PROJECT> ONLY",
    "Close <PROJECT> ONLY: flush unsaved decisions/research",
  ]) {
    assert.equal(catalog.includes(token), true, `21-prompt catalog missing canonical token "${token}"`);
  }
});

test("v1.3.10 Slice 3B: semantic fallback cards cover all playbooks with 5-field hourly/unattended safety and single-owner pointers", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const fallback = text.slice(text.indexOf("## Fallback Cards"));
  const cards = [...fallback.matchAll(/^### ([a-z-]+)\n\n```text\n([\s\S]*?)```/gm)].map((match) => ({ slug: match[1], body: match[2] }));
  const expectedSlugs = [
    "supervision-check",
    "research-and-plan",
    "pre-live-audit",
    "hourly-wakeup",
    "unattended-wakeup",
    "deep-compliance-audit",
    "harness-upgrade",
    "web-session-handoff",
  ];
  assert.deepEqual(cards.map((card) => card.slug), expectedSlugs, "fallback cards must use semantic slugs only");
  for (const card of cards) {
    assert.equal(card.body.trim().length < 1800, true, `${card.slug} fallback card must stay under 1800 chars (got ${card.body.trim().length})`);
    assert.equal(card.body.includes("@supervisor-workflows"), true, `${card.slug} fallback card must include @supervisor-workflows`);
    assert.equal(card.body.includes("t3-code-agent"), true, `${card.slug} fallback card must point to single-owner t3-code-agent`);
  }
  const bySlug = Object.fromEntries(cards.map((card) => [card.slug, squash(card.body)]));
  for (const field of CHECKLIST_TOKENS) {
    assert.equal(bySlug["hourly-wakeup"].includes(field), true, `hourly-wakeup card missing checklist field ${field}`);
    assert.equal(bySlug["unattended-wakeup"].includes(field), true, `unattended-wakeup card missing checklist field ${field}`);
  }
  for (const token of [
    "1x hourly max",
    "12-15",
    "web-handoff",
    "NO_NEW_WAVE_DELTA",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "high-reasoning tier",
    "bulk tier",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_MIDWAVE_LAG",
    "DRIVE_CODE_RECEIPT_STALE",
    "_handoff/HANDOFF.md",
    "1x/hour Web cadence when a 20m T3 cron is active",
  ]) {
    assert.equal(bySlug["hourly-wakeup"].includes(token), true, `hourly-wakeup card missing "${token}"`);
  }
  for (const token of [
    "operator is away",
    "Autonomous decision rule",
    "safest reversible",
    "operator-words.md",
    "edit: deny",
    "rollback",
    "Halt only on hard safety boundaries",
    "Provider-Blip Hysteresis",
  ]) {
    assert.equal(bySlug["unattended-wakeup"].includes(token), true, `unattended-wakeup card missing autonomous boundary token "${token}"`);
  }
  assert.equal(bySlug["hourly-wakeup"].includes("Autonomous decision rule"), false, "operator-gated hourly-wakeup card must not carry the autonomous decision rule");
});

test("v1.3.10 Slice 3B: deep-compliance-audit fallback card keeps omission, research, wiring, artifact, and Drive guardrails", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const fallback = text.slice(text.indexOf("## Fallback Cards"));
  const match = fallback.match(/^### deep-compliance-audit\n\n```text\n([\s\S]*?)```/m);
  assert.ok(match, "deep-compliance-audit fallback card must exist");
  const flat = squash(match[1]);
  assertContainsAll("deep-compliance-audit", flat, [
    "High-reasoning deep compliance audit companion",
    "hourly-wakeup",
    "unattended-wakeup",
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
});

test("v1.3.10 Slice 3B: harness-upgrade fallback card keeps zero-interference upgrade guardrails", () => {
  const text = readRepoFile(WEB_PROMPT_WORKFLOW_REL);
  const fallback = text.slice(text.indexOf("## Fallback Cards"));
  const match = fallback.match(/^### harness-upgrade\n\n```text\n([\s\S]*?)```/m);
  assert.ok(match, "harness-upgrade fallback card must exist");
  const flat = squash(match[1]);
  assertContainsAll("harness-upgrade", flat, [
    "t3_thread_list(includeSubagents=true)",
    "active workloads are never disrupted",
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
});

test("v1.3.10 Slice 3B: web-supervisor-prompts how-to mirrors the 21-prompt catalog and cross-links operator guide", () => {
  const text = readRepoFile(WEB_PROMPT_HOWTO_REL);
  assert.equal(text.split("\n")[0], "# Use Lean Web AI Supervisor Prompts");
  assert.equal(text.includes("\r"), false, `${WEB_PROMPT_HOWTO_REL} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${WEB_PROMPT_HOWTO_REL} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${WEB_PROMPT_HOWTO_REL} must end with a newline`);
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${WEB_PROMPT_HOWTO_REL} must stay pure 7-bit ASCII`);
  assert.equal(/\bPrompts?\s+[1-8]\b/.test(text), false, "how-to must not use positional prompt numbers");
  assert.equal(text.includes("Prompts 5-6"), false, "how-to must not use positional Prompts 5-6 references");
  assert.equal(/\bCopy-Paste Prompts\)/.test(text), false, "how-to must not advertise the old 8-prompt pack");
  assertContainsAll(WEB_PROMPT_HOWTO_REL, text, [
    "## Prerequisites",
    "## Procedure",
    "## Verify Prompt Hygiene",
    "## Related Guides",
    "orchestrator/workflows/web-supervisor-prompts.md",
    "operator-prompting-guide.md",
    "21-prompt lean `@skill` catalog",
    "4-part formula",
    "supervisor-workflows",
    "web-session-handoff",
    "INDEX.md",
    "--audit-workspace",
    "native Google Docs",
    "brand-new chat",
    "overwatch.mjs models",
    "DRIVE_CODE_MIDWAVE_LAG",
    "DRIVE_CODE_STALE_HEAD",
    "delegate_task",
    "1x/hour",
    "overwatch-orchestrator",
    "skills sync",
    "duplicate-skill-dirs",
    "archive",
    "semantic slugs",
    "1,800 characters",
  ]);
  assert.equal(text.includes("supervisor-workflows"), true, "how-to must lead with the supervisor-workflows primary path");
  assertNoStalePromptCounts(WEB_PROMPT_HOWTO_REL, text);
});

test("v1.3.7 P15 historical 8-prompt references stay in release notes while current docs advertise the 21-prompt catalog", () => {
  const expectedCurrentTokens = {
    "orchestrator/workflows/web-supervisor-prompts.md": [
      "# Lean Web AI Supervisor Prompts (21 @skill Catalog + Fallback Cards)",
      "21 Lean & Mean `@skill` Prompt Examples",
    ],
    "docs/how-to/web-supervisor-prompts.md": [
      "# Use Lean Web AI Supervisor Prompts",
      "21-prompt lean `@skill` catalog",
    ],
    "docs/README.md": [
      "- [Use Lean Web AI Supervisor Prompts (21-Prompt @skill Catalog + Fallback Cards)](how-to/web-supervisor-prompts.md)",
      "- [Operator Prompting Guide (Formula, Scorecard, and Library)](how-to/operator-prompting-guide.md)",
    ],
    "README.md": [
      "21 lean `@skill` prompts plus fallback cards",
      "docs/how-to/operator-prompting-guide.md",
    ],
    "orchestrator/README.md": [
      "21-prompt lean `@skill` catalog",
    ],
    "examples/theo-t3-recommended/SKILLS.md": [
      "21-prompt lean `@skill` catalog",
    ],
  };
  for (const [rel, tokens] of Object.entries(expectedCurrentTokens)) {
    const text = readRepoFile(rel);
    assertContainsAll(rel, text, tokens);
    assertNoStalePromptCounts(rel, text, { keepV136History: rel === "README.md" });
    assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
    assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
    assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
  }
  const historicalUpgrade = readRepoFile("docs/how-to/upgrade-prompts.md");
  assertContainsAll("docs/how-to/upgrade-prompts.md", historicalUpgrade, [
    "## v1.3.10 Upgrade Notes",
    "21-prompt Lean & Mean `@skill` catalog",
    "docs/how-to/operator-prompting-guide.md",
    "## Project & Harness Auto-Upgrade Prompt",
    "## Web AI Orchestrator Auto-Upgrade Prompt",
  ]);
  assert.equal(/\bPrompts?\s+[1-8]\b/.test(historicalUpgrade), false, "upgrade-prompts.md must not use positional prompt numbers");
  assert.equal(historicalUpgrade.includes("Prompts 5-6"), false, "upgrade-prompts.md must not use positional Prompts 5-6 references");
  assert.equal(
    /\b(?:8|eight)[- ](?:lean|copy-paste|prompt|prompts|Web AI|supervisor)/i.test(historicalUpgrade),
    false,
    "upgrade-prompts.md must not advertise the stale 8-prompt pack",
  );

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
});

test("v1.3.10 active docs, workflows, and prompts carry zero positional Prompt 1..8 or Prompts 5-6 references", () => {
  const roots = ["docs", "orchestrator", "harness", "examples"];
  const isExcluded = (rel) => {
    if (/(?:^|\/)(?:archives?|operator-words-archive|__fixtures__|fixtures?)(?:\/|$)/i.test(rel)) return true;
    if (rel === "docs/reference/requirements/operator-words.md") return true;
    const releaseMatch = rel.match(/^docs\/releases\/v(\d+)\.(\d+)\.(\d+)\.md$/);
    if (releaseMatch) {
      const [major, minor, patch] = releaseMatch.slice(1).map(Number);
      if (major < 1 || (major === 1 && (minor < 3 || (minor === 3 && patch <= 9)))) return true;
    }
    return false;
  };
  const walk = (dirRel) => {
    const fullDir = path.join(REPO_ROOT, ...dirRel.split("/"));
    if (!fs.existsSync(fullDir) || !fs.statSync(fullDir).isDirectory()) return [];
    const out = [];
    for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const rel = `${dirRel}/${entry.name}`;
      if (entry.isDirectory()) out.push(...walk(rel));
      else if (entry.isFile() && entry.name.endsWith(".md")) out.push(rel);
    }
    return out;
  };
  const activeDocs = roots.flatMap(walk).filter((rel) => !isExcluded(rel)).sort();
  assert.equal(activeDocs.includes("docs/how-to/upgrade-prompts.md"), true, "upgrade-prompts.md must be scanned as an active doc");
  assert.equal(activeDocs.includes("docs/releases/v1.3.10.md"), true, "v1.3.10 release notes must be scanned as an active doc");
  assert.equal(activeDocs.includes("docs/releases/v1.3.7.md"), false, "historical v1.3.9-and-earlier release notes are exempt");
  const offenders = [];
  for (const rel of activeDocs) {
    const lines = readRepoFile(rel).split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (/\bprompts?\s+[1-8]\b/i.test(line) || /prompts?\s+5-6/i.test(line)) {
        offenders.push(`${rel}:${index + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `active docs/workflows/prompts must not use positional prompt numbers:\n${offenders.join("\n")}`);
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
    "compacted",
    "queuedStaleCount",
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    'mode: "steer"',
    "active timer-loop thread(s)",
    "t3_queue",
    "handled-callback/stale/duplicate",
    "targetRunId",
    "never blind-cancel all queued entries",
    "promote",
    "clear stale telemetry only after a genuine drain",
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
    assert.equal(text.includes("never blind-cancel all queued entries or live/unhandled/mid-flight callbacks"), false, `${rel} must not duplicate full queue-drain procedure`);
  }
});
