// v1.3.7 Slice C1: compaction/stale-queue telemetry and hardened prompt templates.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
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
  runCli,
  sessionStatePath,
  writePromptBrief,
} from "../harness/tools/overwatch.mjs";
import { SUBCOMMAND_HELP, getSubcommandHelp } from "../harness/tools/cli-ux.mjs";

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
  assert.equal(
    squash(cron).includes("Honor SESSION_COMPACTED for immediate rotation even when age < 150m, items < 800, and runs < 30."),
    true,
  );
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
  const flat = squash(full);
  assert.equal(
    flat.includes(
      "RESEARCH_EVIDENCE: before coding unfamiliar APIs or any Round-2+ fix, cite primary docs, Context7, or search sources. If a subagent lacks MCP research tools, emit explicit RESEARCH_NEEDED: <topic> instead. Silent parametric-memory fallback is forbidden.",
    ),
    true,
  );
  assert.equal(
    flat.includes(
      "PERFORMANCE: whenever runtime or compute paths are modified, record before and after measurements with exact commands and compare against the baseline.",
    ),
    true,
  );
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
  const verifierFlat = squash(verifier);
  assert.equal(verifier.includes("Omission Audit"), true);
  assert.equal(verifier.includes("operator-words.md"), true);
  assert.equal(verifier.includes("Wiring & Default-Path Check"), true);
  assert.equal(verifier.includes("default OFF"), true);
  assert.equal(verifier.includes("Fresh-Artifact Check"), true);
  assert.equal(
    verifierFlat.includes(
      "Omission Audit: cross-check changed areas against docs/reference/requirements/operator-words.md and pinned version/prerequisite manifests for missing items, not just diff lines.",
    ),
    true,
  );
  assert.equal(
    verifierFlat.includes(
      "Wiring & Default-Path Check: confirm live production wiring (no unmounted or tree-shaken dead code) and at least one non-mocked E2E enablement test for opt-in (default OFF) guards.",
    ),
    true,
  );
  assert.equal(
    verifierFlat.includes("Fresh-Artifact Check: verify tested binaries/artifacts were built after the latest patch commit."),
    true,
  );
  const verifierPointer = buildPromptPointer("adversarial-verifier", ref);
  assert.equal(verifierPointer.length < 500, true, `adversarial-verifier pointer too long: ${verifierPointer.length}`);
  for (const gate of ["Omission Audit", "Wiring & Default-Path Check", "Fresh-Artifact Check"]) {
    assert.equal(squash(verifierPointer).includes(gate), true, `adversarial-verifier pointer missing ${gate}`);
  }
  assert.equal(verifierPointer.includes(ref), true);

  const orchestrator = generatePrompt("orchestrator-goal");
  const orchestratorFlat = squash(orchestrator);
  assert.equal(
    orchestratorFlat.includes(
      "Provider-Blip Hysteresis: verify orchestrator_capabilities and run 1 clean retry before failing over bulk tier lanes to the high-reasoning tier; never write unverified transient outage claims into _handoff/HANDOFF.md.",
    ),
    true,
  );
  assert.equal(
    orchestratorFlat.includes("Early auto-compaction (SESSION_COMPACTED) triggers immediate rotation even below 150m / 800 / 30."),
    true,
  );
  assert.equal(
    orchestratorFlat.includes(
      "Strict Thin-Coordinator enforcement: delegate every implementation and cleanup slice; no solo-coding even in late cleanup phases.",
    ),
    true,
  );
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
