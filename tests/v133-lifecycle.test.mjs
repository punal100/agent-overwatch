// v1.3.3 W1: session lifecycle, dedicated cron supervision, generic prompts, CLI hardening,
// and disk-drive alignment. Zero dependencies; runs on Windows, Linux, and macOS.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_SESSION_THRESHOLDS,
  HELP as OVERWATCH_HELP,
  PROMPT_HELP,
  PROMPT_VERSION,
  SESSION_RECORD_HELP,
  SESSION_STATE_REL,
  VALID_PROMPT_KINDS,
  auditStaleWorktrees,
  collectWakeup,
  diskReport,
  diskVolumeKey,
  evaluateSessionHealth,
  formatWakeup,
  generatePrompt,
  readSessionState,
  recordSessionState,
  resolveDiskTargets,
  resolveSystemRoot,
  runCli,
  runDoctor,
  sessionHealthThresholds,
  sessionStatePath,
} from "../harness/tools/overwatch.mjs";
import {
  DEFAULT_HARNESS_CONFIG,
} from "../harness/tools/harness-config.mjs";
import {
  T3_STATUS,
  THREAD_STALL_WARN_MIN,
  callTimedOut,
  evaluateThreadHealth,
  gitResultFromSpawn,
  probeT3,
  runT3Cli,
} from "../harness/tools/t3-ctl.mjs";
import {
  SwarmPlanError,
  parseSwarmArgs,
  planSwarm,
  runSwarmCli,
} from "../harness/tools/swarm-plan.mjs";
import { collectHealth } from "../harness/tools/inbox-watchdog.mjs";
import { SUBCOMMAND_HELP, getSubcommandHelp } from "../harness/tools/cli-ux.mjs";

const NOW_MS = Date.parse("2026-06-15T12:00:00.000Z");
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN_PATH = path.join(PACKAGE_ROOT, "bin", "agent-overwatch.mjs");

function minutesAgo(minutes) {
  return new Date(NOW_MS - minutes * 60000).toISOString();
}

function tempRepo(prefix = "overwatch-v133-") {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync("git", ["init", "-q"], { cwd: repo, windowsHide: true });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: repo, windowsHide: true });
  execFileSync("git", ["config", "user.name", "Lifecycle Test"], { cwd: repo, windowsHide: true });
  fs.writeFileSync(path.join(repo, "README.md"), "# fixture\n", "utf8");
  execFileSync("git", ["add", "-A"], { cwd: repo, windowsHide: true });
  execFileSync("git", ["commit", "-qm", "chore: fixture"], { cwd: repo, windowsHide: true });
  return repo;
}

function cleanup(repo) {
  fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

function captureCli() {
  const out = [];
  const err = [];
  return { out, err, io: { out: (line) => out.push(line), err: (line) => err.push(line) } };
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function stateFixture(overrides = {}) {
  return {
    startedAt: minutesAgo(10),
    updatedAt: minutesAgo(1),
    runCount: 0,
    itemCount: 0,
    activeWorkers: 2,
    activeVerifiers: 1,
    workerIdleMin: {},
    backlogOpen: false,
    lastResearchAt: minutesAgo(5),
    lastRotationAt: null,
    cronThreadRole: "dedicated-supervisor",
    ...overrides,
  };
}

test("v1.3.3 session health reports the documented absent-state shape with safe threshold fallbacks", () => {
  const health = evaluateSessionHealth(null, { cfg: {}, nowMs: NOW_MS });
  assert.deepEqual(health, {
    present: false,
    stateFile: SESSION_STATE_REL,
    updatedAt: null,
    ageMin: null,
    runCount: 0,
    itemCount: 0,
    cronRuns: 0,
    cronItems: 0,
    activeWorkers: 0,
    activeVerifiers: 0,
    backlogOpen: false,
    compacted: false,
    queuedStaleCount: 0,
    lastResearchAgeMin: null,
    lastRotationAt: null,
    cronThreadRole: null,
    thresholds: { ...DEFAULT_SESSION_THRESHOLDS },
    sessionActive: false,
    frozenTelemetry: false,
    rotationRequired: false,
    rotationDue: false,
    rotationReasons: [],
    stalledWorkers: [],
    parallelismDeficit: false,
    researchStale: false,
    cronHijackRisk: false,
    cronRotationDue: false,
    cronRotation: null,
    successorRunning: false,
    successorGap: false,
    violationCode: null,
    violationStreak: 0,
    violationEscalationRequired: false,
    warnings: [],
  });
  assert.deepEqual(sessionHealthThresholds(DEFAULT_HARNESS_CONFIG), { ...DEFAULT_SESSION_THRESHOLDS });
  assert.equal(SESSION_STATE_REL, ".cache/overwatch-session.json");
});

test("v1.3.3 rotation thresholds are inclusive at 150m, 800 items, and 30 runs", () => {
  const age149 = evaluateSessionHealth(stateFixture({ startedAt: minutesAgo(149) }), { nowMs: NOW_MS });
  assert.equal(age149.ageMin, 149);
  assert.equal(age149.rotationRequired, false);
  const age150 = evaluateSessionHealth(stateFixture({ startedAt: minutesAgo(150) }), { nowMs: NOW_MS });
  assert.equal(age150.ageMin, 150);
  assert.equal(age150.rotationRequired, true);
  assert.deepEqual(age150.rotationReasons, ["age"]);

  const items799 = evaluateSessionHealth(stateFixture({ itemCount: 799 }), { nowMs: NOW_MS });
  assert.equal(items799.rotationRequired, false);
  const items800 = evaluateSessionHealth(stateFixture({ itemCount: 800 }), { nowMs: NOW_MS });
  assert.deepEqual(items800.rotationReasons, ["items"]);

  const runs29 = evaluateSessionHealth(stateFixture({ runCount: 29 }), { nowMs: NOW_MS });
  assert.equal(runs29.rotationRequired, false);
  const runs30 = evaluateSessionHealth(stateFixture({ runCount: 30 }), { nowMs: NOW_MS });
  assert.deepEqual(runs30.rotationReasons, ["runs"]);

  const all = evaluateSessionHealth(stateFixture({
    startedAt: minutesAgo(200),
    itemCount: 900,
    runCount: 31,
  }), { nowMs: NOW_MS });
  assert.deepEqual(all.rotationReasons, ["age", "items", "runs"]);
  assert.equal(all.warnings.includes("SESSION_ROTATION_REQUIRED"), true);

  const custom = sessionHealthThresholds({
    agentAgeWarnMin: 10,
    sessionRotationMaxItems: 12,
    sessionRotationMaxRuns: 13,
    sessionHealth: { maxCronRuns: 17, maxCronItems: 18 },
    workerStallWarnMin: 14,
    researchStaleWarnMin: 15,
    minParallelWorkers: 16,
  });
  assert.deepEqual(custom, {
    agentAgeWarnMin: 10,
    sessionRotationMaxItems: 12,
    sessionRotationMaxRuns: 13,
    maxCronRuns: 17,
    maxCronItems: 18,
    workerStallWarnMin: 14,
    researchStaleWarnMin: 15,
    minParallelWorkers: 16,
  });
});

test("v1.3.3 property: rotation, stall, deficit, research, and hijack flags match their thresholds", () => {
  let seed = 0x1337;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const cfg = { ...DEFAULT_SESSION_THRESHOLDS };
  const roles = ["dedicated-supervisor", "main-orchestrator", "none"];
  for (let trial = 0; trial < 250; trial++) {
    const age = Math.floor(random() * 400);
    const items = Math.floor(random() * 1600);
    const runs = Math.floor(random() * 60);
    const idle = Math.floor(random() * 50);
    const active = Math.floor(random() * 5);
    const backlog = random() < 0.5;
    const researchAge = random() < 0.2 ? null : Math.floor(random() * 200);
    const role = roles[Math.floor(random() * roles.length)];
    const health = evaluateSessionHealth({
      startedAt: new Date(NOW_MS - age * 60000).toISOString(),
      updatedAt: new Date(NOW_MS).toISOString(),
      runCount: runs,
      itemCount: items,
      activeWorkers: active,
      activeVerifiers: 1,
      workerIdleMin: { w1: idle },
      backlogOpen: backlog,
      lastResearchAt: researchAge === null ? null : new Date(NOW_MS - researchAge * 60000).toISOString(),
      cronThreadRole: role,
    }, { cfg, nowMs: NOW_MS });
    const expectedReasons = [
      ...(age >= 150 ? ["age"] : []),
      ...(items >= 800 ? ["items"] : []),
      ...(runs >= 30 ? ["runs"] : []),
    ];
    assert.deepEqual(health.rotationReasons, expectedReasons, `trial ${trial}`);
    assert.equal(health.rotationRequired, expectedReasons.length > 0);
    assert.equal(health.stalledWorkers.length, idle >= 25 ? 1 : 0);
    assert.equal(health.parallelismDeficit, backlog && active < 2);
    assert.equal(health.researchStale, researchAge === null ? age >= 90 : researchAge >= 90);
    assert.equal(health.cronHijackRisk, role === "main-orchestrator");
  }
});

test("v1.3.3 property: every prompt kind stays ASCII, newline-terminated, and privacy-clean", () => {
  for (let trial = 0; trial < 5; trial++) {
    for (const kind of VALID_PROMPT_KINDS) {
      const prompt = generatePrompt(kind);
      assert.equal(prompt.endsWith("\n"), true);
      assert.equal(prompt.includes("\r"), false);
      assert.equal([...prompt].every((char) => char.charCodeAt(0) < 128), true);
      for (const token of ["t3.codes", "http://", "https://", "C:\\", "/Users/", "@", "feat/"]) {
        assert.equal(prompt.includes(token), false, `${kind} leaked ${token} on trial ${trial}`);
      }
    }
  }
});

test("v1.3.3 worker stall, parallelism, research staleness, and cron hijack boundaries", () => {
  const stalled = evaluateSessionHealth(stateFixture({
    workerIdleMin: { w1: 24, w2: 25, w3: 26 },
  }), { nowMs: NOW_MS });
  assert.deepEqual(stalled.stalledWorkers, [
    { name: "w2", idleMin: 25 },
    { name: "w3", idleMin: 26 },
  ]);
  assert.equal(stalled.warnings.includes("STALLED_WORKERS"), true);

  const arrayShape = evaluateSessionHealth(stateFixture({
    workerIdleMin: [{ name: "w1", idleMin: 30 }, { name: "w2", idleMin: 1 }],
  }), { nowMs: NOW_MS });
  assert.deepEqual(arrayShape.stalledWorkers, [{ name: "w1", idleMin: 30 }]);

  const deficit = evaluateSessionHealth(stateFixture({ backlogOpen: true, activeWorkers: 1 }), { nowMs: NOW_MS });
  assert.equal(deficit.parallelismDeficit, true);
  assert.equal(deficit.warnings.includes("PARALLELISM_DEFICIT"), true);
  assert.equal(evaluateSessionHealth(stateFixture({ backlogOpen: true, activeWorkers: 2 }), { nowMs: NOW_MS }).parallelismDeficit, false);
  assert.equal(evaluateSessionHealth(stateFixture({ backlogOpen: false, activeWorkers: 0 }), { nowMs: NOW_MS }).parallelismDeficit, false);

  assert.equal(evaluateSessionHealth(stateFixture({ lastResearchAt: minutesAgo(89) }), { nowMs: NOW_MS }).researchStale, false);
  assert.equal(evaluateSessionHealth(stateFixture({ lastResearchAt: minutesAgo(90) }), { nowMs: NOW_MS }).researchStale, true);
  assert.equal(evaluateSessionHealth(stateFixture({ lastResearchAt: null, startedAt: minutesAgo(89) }), { nowMs: NOW_MS }).researchStale, false);
  assert.equal(evaluateSessionHealth(stateFixture({ lastResearchAt: null, startedAt: minutesAgo(90) }), { nowMs: NOW_MS }).researchStale, true);

  const hijack = evaluateSessionHealth(stateFixture({ cronThreadRole: "main-orchestrator" }), { nowMs: NOW_MS });
  assert.equal(hijack.cronHijackRisk, true);
  assert.equal(hijack.warnings.includes("CRON_HIJACK_RISK"), true);
  assert.equal(evaluateSessionHealth(stateFixture({ cronThreadRole: "dedicated-supervisor" }), { nowMs: NOW_MS }).cronHijackRisk, false);
  assert.equal(evaluateSessionHealth(stateFixture({ cronThreadRole: "none" }), { nowMs: NOW_MS }).cronHijackRisk, false);
});

test("v1.3.3 session-record validates, merges, resets, and writes .cache/overwatch-session.json atomically", () => {
  const repo = tempRepo();
  try {
    const target = sessionStatePath(repo);
    assert.equal(target, path.join(repo, ".cache", "overwatch-session.json"));
    assert.deepEqual(readSessionState(repo), { present: false, state: null, parseError: null });

    const first = recordSessionState({
      repo,
      session: {
        startedAt: "2026-01-01T00:00:00Z",
        runCount: "4",
        itemCount: "40",
        activeWorkers: "2",
        activeVerifiers: "1",
        workerIdleMin: ["w1:24", "w2:25, w3:26"],
        backlogOpen: "true",
        lastResearchAt: "2026-01-01T00:10:00Z",
        lastRotationAt: "2026-01-01T00:20:00Z",
        cronRole: "dedicated-supervisor",
      },
    });
    assert.equal(first.status, "ok");
    assert.equal(first.ok, true);
    assert.equal(first.stateFile, SESSION_STATE_REL);
    assert.equal(first.state.startedAt, "2026-01-01T00:00:00.000Z");
    assert.deepEqual(first.state.workerIdleMin, { w1: 24, w2: 25, w3: 26 });
    assert.equal(first.state.backlogOpen, true);
    assert.equal(first.state.cronThreadRole, "dedicated-supervisor");
    assert.match(first.state.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
    const raw = fs.readFileSync(target, "utf8");
    assert.equal(raw.endsWith("\n"), true);
    assert.equal(raw.includes("\r"), false);
    assert.deepEqual(readJsonFile(target), first.state);
    assert.equal(fs.readdirSync(path.join(repo, ".cache")).some((name) => name.endsWith(".tmp")), false);

    const merged = recordSessionState({ repo, session: { runCount: "5", workerIdleMin: ["w2:31"] } });
    assert.equal(merged.state.runCount, 5);
    assert.equal(merged.state.itemCount, 40, "unmentioned fields must survive a merge");
    assert.equal(merged.state.startedAt, "2026-01-01T00:00:00.000Z");
    assert.equal(merged.state.workerIdleMin.w1, 24);
    assert.equal(merged.state.workerIdleMin.w2, 31);
    assert.equal(merged.state.workerIdleMin.w3, 26);

    const reset = recordSessionState({ repo, reset: true, session: { runCount: "1" } });
    assert.equal(reset.state.runCount, 1);
    assert.equal(reset.state.itemCount, 0);
    assert.deepEqual(reset.state.workerIdleMin, {});
    assert.equal(reset.state.backlogOpen, false);
    assert.notEqual(reset.state.startedAt, "2026-01-01T00:00:00.000Z");

    assert.throws(
      () => recordSessionState({ repo, session: { runCount: "2abc" } }),
      (err) => err && err.code === "SESSION_INVALID_ARGS",
    );
    for (const bad of [
      { startedAt: "yesterday" },
      { startedAt: "2026-02-31T00:00:00Z" },
      { itemCount: "-1" },
      { activeWorkers: "1.5" },
      { backlogOpen: "yes" },
      { cronRole: "supervisor" },
      { workerIdleMin: ["w1"] },
      { workerIdleMin: [""] },
      { workerIdleMin: [","] },
      { workerIdleMin: ["bad name:3"] },
      { lastResearchAt: "2026-13-40T00:00:00Z" },
    ]) {
      assert.throws(() => recordSessionState({ repo, session: bad }), (err) => err && err.code === "SESSION_INVALID_ARGS", JSON.stringify(bad));
    }

    // Corrupt state must refuse a silent merge and require an explicit --reset.
    fs.writeFileSync(target, "{not json", "utf8");
    assert.match(readSessionState(repo).parseError, /JSON/i);
    assert.throws(
      () => recordSessionState({ repo, session: {} }),
      (err) => err && err.code === "SESSION_STATE_INVALID",
    );
    assert.equal(recordSessionState({ repo, reset: true, session: {} }).status, "ok");
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 session-record CLI emits structured JSON errors on stderr and supports --help", async () => {
  const repo = tempRepo();
  try {
    const ok = captureCli();
    const okCode = await runCli([
      "session-record", "--repo", repo,
      "--started-at", "2026-01-01T00:00:00Z",
      "--run-count", "3",
      "--worker-idle-min", "w1:12,w2:31",
      "--backlog-open", "false",
      "--cron-role", "none",
      "--json",
    ], ok.io);
    assert.equal(okCode, 0, ok.err.join("\n"));
    const payload = JSON.parse(ok.out.at(-1));
    assert.equal(payload.ok, true);
    assert.equal(payload.state.runCount, 3);

    const badValue = captureCli();
    const badValueCode = await runCli(["session-record", "--repo", repo, "--run-count", "12xx", "--json"], badValue.io);
    assert.equal(badValueCode, 1);
    const badValuePayload = JSON.parse(badValue.err.at(-1));
    assert.deepEqual(Object.keys(badValuePayload).sort(), ["code", "message", "ok", "status"]);
    assert.equal(badValuePayload.status, "error");
    assert.equal(badValuePayload.ok, false);
    assert.equal(badValuePayload.code, "SESSION_INVALID_ARGS");
    assert.match(badValuePayload.message, /run-count/);

    const badFlag = captureCli();
    const badFlagCode = await runCli(["session-record", "--repo", repo, "--bogus", "--json"], badFlag.io);
    assert.equal(badFlagCode, 1);
    assert.equal(JSON.parse(badFlag.err.at(-1)).code, "OVERWATCH_INVALID_ARGS");

    for (const emptyWorker of ["", ","]) {
      const emptyWorkerCli = captureCli();
      assert.equal(await runCli(["session-record", "--repo", repo, "--worker-idle-min", emptyWorker, "--json"], emptyWorkerCli.io), 1);
      assert.equal(JSON.parse(emptyWorkerCli.err.at(-1)).code, "SESSION_INVALID_ARGS");
    }

    const impossibleDate = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--started-at", "2026-02-31T00:00:00Z", "--json"], impossibleDate.io), 1);
    assert.equal(JSON.parse(impossibleDate.err.at(-1)).code, "SESSION_INVALID_ARGS");

    const plain = captureCli();
    const plainCode = await runCli(["session-record", "--repo", repo, "--cron-role", "wrong"], plain.io);
    assert.equal(plainCode, 1);
    assert.match(plain.err.at(-1), /Invalid --cron-role/);

    const help = captureCli();
    assert.equal(await runCli(["session-record", "--help"], help.io), 0);
    assert.match(help.out.join("\n"), /--worker-idle-min/);
    assert.match(help.out.join("\n"), /--cron-role/);
    assert.match(OVERWATCH_HELP, /session-record/);
    assert.match(SESSION_RECORD_HELP, /overwatch-session\.json/);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 wakeup carries sessionHealth, warnings, and fail-closed strict cron hijack handling", async () => {
  const repo = tempRepo();
  try {
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ cockpit: "t3", t3: { mode: "mcp" }, minSystemFreeGiB: 0.001 }, null, 2)}\n`,
      "utf8",
    );
    const report = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(report.sessionHealth.present, false);
    assert.equal(report.warnings.includes("SESSION_ROTATION_REQUIRED"), false);

    fs.mkdirSync(path.join(repo, ".cache"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, ".cache", "overwatch-session.json"),
      `${JSON.stringify(stateFixture({
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        runCount: 30,
        itemCount: 800,
        activeWorkers: 1,
        backlogOpen: true,
        workerIdleMin: { w1: 25 },
        cronThreadRole: "main-orchestrator",
      }), null, 2)}\n`,
      "utf8",
    );

    const hijacked = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    for (const warning of ["SESSION_ROTATION_REQUIRED", "STALLED_WORKERS", "PARALLELISM_DEFICIT", "CRON_HIJACK_RISK"]) {
      assert.equal(hijacked.warnings.includes(warning), true, `${warning} must be reported`);
    }
    assert.equal(hijacked.sessionHealth.rotationRequired, true);
    assert.deepEqual(hijacked.sessionHealth.rotationReasons, ["items", "runs"]);
    assert.deepEqual(hijacked.sessionHealth.stalledWorkers, [{ name: "w1", idleMin: 25 }]);
    assert.equal(hijacked.sessionHealth.parallelismDeficit, true);
    assert.equal(hijacked.sessionHealth.cronHijackRisk, true);
    assert.equal(hijacked.critical.includes("CRON_HIJACK_RISK"), true);
    assert.equal(hijacked.ok, false);

    const cli = captureCli();
    const strictCode = await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--strict", "--json"], cli.io);
    assert.equal(strictCode, 1, "wakeup --strict must fail closed on an active cron hijack");
    const parsed = JSON.parse(cli.out.at(-1));
    assert.equal(parsed.critical.includes("CRON_HIJACK_RISK"), true);

    const relaxed = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--json"], relaxed.io), 0);
    assert.equal(JSON.parse(relaxed.out.at(-1)).ok, false);

    const human = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001"], human.io), 0);
    const text = human.out.join("\n");
    assert.match(text, /Session: age=/);
    assert.match(text, /ROTATE\(items,runs\)/);
    assert.match(text, /CRON_HIJACK_RISK/);

    fs.writeFileSync(path.join(repo, ".cache", "overwatch-session.json"), "{broken", "utf8");
    const corrupt = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--json"], corrupt.io), 0);
    const corruptReport = JSON.parse(corrupt.out.at(-1));
    assert.equal(corruptReport.sessionHealth.present, false);
    assert.ok(corruptReport.sessionHealth.parseError);
    assert.equal(corruptReport.warnings.includes("SESSION_STATE_UNREADABLE"), true);
    assert.match(human.out.join("\n"), /Session: /);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 wakeup escalates a T3 cron hijack risk into warnings and critical", async () => {
  const repo = tempRepo();
  try {
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ cockpit: "t3", t3: { mode: "mcp" }, minSystemFreeGiB: 0.001 }, null, 2)}\n`,
      "utf8",
    );
    const fakeT3 = {
      status: T3_STATUS.OK,
      bin: "t3",
      version: "0.1.16",
      reachable: true,
      projectId: "project-1",
      threads: { running: 1, needsInput: 0, stale: 0, duplicateWriters: [] },
      threadHealth: { stallMin: 25, stalled: [], maxIdleMin: 1, cronThreadRole: "main-orchestrator", cronHijackRisk: true },
      cronHijackRisk: true,
      worktrees: [],
      reason: null,
    };
    const report = await collectWakeup({ repo, minSystemFreeGiB: 0.001, t3Probe: async () => fakeT3 });
    assert.equal(report.t3.cronHijackRisk, true);
    assert.equal(report.warnings.filter((warning) => warning === "CRON_HIJACK_RISK").length, 1, "T3 hijack warning must be deduplicated");
    assert.equal(report.critical.includes("CRON_HIJACK_RISK"), true);
    assert.equal(report.ok, false);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 wakeup forwards --age-warn-min into session health evaluation", async () => {
  const repo = tempRepo();
  try {
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ cockpit: "t3", t3: { mode: "mcp" }, minSystemFreeGiB: 0.001 }, null, 2)}\n`,
      "utf8",
    );
    recordSessionState({
      repo,
      session: {
        startedAt: new Date(Date.now() - 15 * 60000).toISOString(),
        lastResearchAt: new Date().toISOString(),
      },
    });
    const baseline = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(baseline.sessionHealth.thresholds.agentAgeWarnMin, 150);
    assert.equal(baseline.sessionHealth.rotationReasons.includes("age"), false);

    const overridden = await collectWakeup({ repo, minSystemFreeGiB: 0.001, ageWarnMin: 10 });
    assert.equal(overridden.sessionHealth.thresholds.agentAgeWarnMin, 10);
    assert.equal(overridden.sessionHealth.rotationReasons.includes("age"), true);
    assert.equal(overridden.warnings.includes("SESSION_ROTATION_REQUIRED"), true);

    const cli = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--age-warn-min", "10", "--json"], cli.io), 0);
    const parsed = JSON.parse(cli.out.at(-1));
    assert.equal(parsed.sessionHealth.thresholds.agentAgeWarnMin, 10);
    assert.equal(parsed.sessionHealth.rotationReasons.includes("age"), true);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 prompt generator covers all seven kinds with privacy-clean generic content", () => {
  assert.deepEqual([...VALID_PROMPT_KINDS], [
    "web-schedule",
    "web-instructions",
    "web-handoff",
    "cron-supervisor",
    "orchestrator-goal",
    "worker-slice",
    "adversarial-verifier",
  ]);
  const forbidden = [
    "feat/",
    "v1.3.3",
    "f43718",
    "t3.codes",
    "C:\\",
    "/Users/",
    "http://",
    "https://",
    "@",
    "punal",
    "F43718",
  ];
  for (const kind of VALID_PROMPT_KINDS) {
    const prompt = generatePrompt(kind);
    assert.equal(typeof prompt, "string");
    assert.equal(prompt.length > 400, true, `${kind} prompt must be substantive`);
    assert.equal(prompt.endsWith("\n"), true);
    assert.equal(prompt.includes("\r"), false);
    assert.equal(/^[^\x00-\x7F]/.test(prompt), false);
    assert.equal([...prompt].every((char) => char.charCodeAt(0) < 128), true, `${kind} must be pure ASCII`);
    for (const token of forbidden) {
      const sanitized = prompt.replace(/\bNO_NEW_WAVE_DELTA\b/g, "").replace(/DRIVE_CODE_MIDWAVE_LAG/g, "");
      assert.equal(sanitized.toLowerCase().includes(token.toLowerCase()), false, `${kind} leaked ${token}`);
    }
    if (kind !== "web-instructions") {
      assert.equal(prompt.includes("<project-id>"), true);
    }
    assert.equal(prompt.includes("harness/tools/"), false, `${kind} must not hardcode the source-tree tool path`);
    if (prompt.includes("overwatch.mjs")) {
      assert.match(prompt, /(?:^|[\s(`])overwatch\.mjs/m, `${kind} must reference overwatch.mjs portably without a source-tree path`);
    }
  }

  const worker = generatePrompt("worker-slice");
  assert.equal(worker.startsWith("/goal "), true, "worker-slice must open with column-0 /goal ");
  assert.equal(/^[ \t\r\n]+/.test(worker), false, "worker-slice must have zero leading whitespace before /goal");
  for (const token of ["overwatch-worker", "single writer", "disjoint", "skeptical", "commit atomically", "RESEARCH_EVIDENCE", "RESEARCH_NEEDED:", "before/after", "PARTIAL", "STUB"]) {
    assert.equal(worker.includes(token), true, `worker-slice missing ${token}`);
  }

  const instructions = generatePrompt("web-instructions");
  assert.deepEqual(
    [...instructions.matchAll(/^\d+\.\s/gm)].map((match) => match[0].trim()),
    ["1.", "2.", "3."],
    "web-instructions must contain exactly 3 numbered rules",
  );
  assert.equal(/^\s*4\./m.test(instructions), false, "web-instructions must not add a 4th numbered rule");
  for (const token of [
    "Verified against:",
    "TODO.md",
    "active roadmaps",
    "t3_thread_list(includeSubagents=true)",
    "pc-dev-workspace",
    "t3-code-agent",
    "project-drive-sync",
    "should we / shouldn't we",
    "could we / can we / can't we",
    "is it / is X",
    "i assume...",
    "wait so...",
    "did you...",
    "why is...",
    "which is better",
    "seems like / looks idle / i noticed",
    "question...",
    "..., yes?",
    "docs/reference/requirements/operator-words.md",
    "freshSession: true",
    "Main Orchestrator",
    "VIOLATION",
  ]) {
    assert.equal(instructions.includes(token), true, `web-instructions missing ${token}`);
  }
  assert.equal(/\b(chat|tasks?)\b/i.test(instructions), false, "web-instructions must omit platform-specific mode names");

  const web = generatePrompt("web-schedule");
  for (const token of ["supervisor-workflows", "pc-dev-workspace", "t3-code-agent", "project-drive-sync", "wakeup --repo . --json", "NO_NEW_WAVE_DELTA", "150m", "800", "30", "2-4", "modelSelection", "25m", "Always-ON 15m Single T3-Side Supervisor", "Anti-Substitution", "PARTIAL", "STUB", "INDEX", "QUEUE_CLEANUP", "DRIVE_RECEIPT", "ORCHESTRATOR_GATE", "STALL_&_PARALLEL", "EXTERNAL_SEARCH", "1,500", "1-2", "#51506", "#53720", "4,000", "auto-compaction", "400"]) {
    assert.equal(web.includes(token), true, `web-schedule missing ${token}`);
  }
  for (const token of ["Always-ON 15m Single T3-Side Supervisor", "1x/hour Web", "wakeup --repo . --json", "session-record --queued-stale 0", "STALE_QUEUE_CALLBACKS"]) {
    assert.equal(web.includes(token), true, `web-schedule missing telemetry/control token ${token}`);
  }

  const cron = generatePrompt("cron-supervisor");
  for (const token of ["Always-ON Single T3-Side Skeptical Supervisor", "15m", "everyMs: 900000", "overwatch.mjs", 'mode: "steer"', "t3_thread_list(projectId=..., includeSubagents=true)", "includeSubagents=true", "projectId", "Main Orchestrator", "bindToCurrentThread: true", "freshSession: true", "ALL_MILESTONES_VERIFIED_IDLE", "Start-Sleep", "t3_thread_wait", "PARTIAL", "DONE", "operator-words.md", "git push", "merge main", "paid APIs", "Verified against:", "1,500", "1-2", "#51506", "#53720", "4,000", "auto-compaction", "400"]) {
    assert.equal(cron.includes(token), true, `cron-supervisor missing ${token}`);
  }
  for (const token of ["never freshSession: true on Main Orchestrator", "never disable/delete/settle schedule autonomously", "ALL_MILESTONES_VERIFIED_IDLE", "doubt every PASS"]) {
    assert.equal(cron.includes(token), true, `cron-supervisor must protect active orchestrator context and default-off cron (${token})`);
  }

  const orchestrator = generatePrompt("orchestrator-goal");
  for (const token of ["overwatch-orchestrator", "models --repo . --tier <tier> --json", "modelSelection", "MODEL_TIER_UNRESOLVED", "disjoint vertical slices", ".cache/briefs/<lane>.md", "< 1,500", "edit: deny", "150m", "SESSION_COMPACTED", "25m", "Provider-Blip Hysteresis", "orchestrator_capabilities", "high-reasoning tier", 'mode: "steer"', "t3_queue", "handled-callback", "targetRunId", "never blind-cancel", "STALE_QUEUE_CALLBACKS", "session-record --queued-stale 0", "_handoff/HANDOFF.md", "Blocked", "PARTIAL", "STUB", "DEFERRED", "1,500", "1-2", "#51506", "#53720", "4,000", "auto-compaction", "400"]) {
    assert.equal(orchestrator.includes(token), true, `orchestrator-goal missing ${token}`);
  }
  assert.equal(orchestrator.toLowerCase().includes("never guess models or disable providers"), true, "orchestrator-goal must forbid model guessing and provider disabling");

  const verifier = generatePrompt("adversarial-verifier");
  for (const token of ["overwatch-verifier", "edit: deny", "git diff", "Omission Audit", "Wiring & Default-Path Check", "Fresh-Artifact Check", "agent-harness", "APPROVE_MERGE", "APPROVE_RELEASE", "HOLD_FOR_FIX", "Diataxis"]) {
    assert.equal(verifier.includes(token), true, `adversarial-verifier missing ${token}`);
  }

  assert.throws(() => generatePrompt("nope"), (err) => err && err.code === "PROMPT_INVALID_KIND");
  assert.throws(() => generatePrompt(null), (err) => err && err.code === "PROMPT_INVALID_KIND");
});

test("v1.3.3 prompt CLI emits JSON and fail-closed errors with --help coverage", async () => {
  const json = captureCli();
  assert.equal(await runCli(["prompt", "--kind", "cron-supervisor", "--repo", ".", "--json"], json.io), 0);
  const payload = JSON.parse(json.out.at(-1));
  assert.equal(payload.kind, "cron-supervisor");
  assert.equal(payload.version, PROMPT_VERSION);
  assert.equal(payload.privacyClean, true);
  assert.equal(payload.prompt, generatePrompt("cron-supervisor"));

  const plain = captureCli();
  assert.equal(await runCli(["prompt", "--kind", "web-schedule"], plain.io), 0);
  assert.equal(plain.out.at(-1), generatePrompt("web-schedule"));
  assert.equal(plain.err.length, 0);

  const missing = captureCli();
  assert.equal(await runCli(["prompt", "--json"], missing.io), 1);
  assert.equal(JSON.parse(missing.err.at(-1)).code, "PROMPT_INVALID_KIND");

  const unknown = captureCli();
  assert.equal(await runCli(["prompt", "--kind", "unknown", "--json"], unknown.io), 1);
  assert.equal(JSON.parse(unknown.err.at(-1)).status, "error");

  const plainMissing = captureCli();
  assert.equal(await runCli(["prompt"], plainMissing.io), 1);
  assert.match(plainMissing.err.at(-1), /Invalid --kind/);

  const help = captureCli();
  assert.equal(await runCli(["prompt", "--help"], help.io), 0);
  assert.match(help.out.join("\n"), /web-schedule/);
  assert.match(help.out.join("\n"), /web-instructions/);
  assert.match(help.out.join("\n"), /--brief-out/);
  assert.match(PROMPT_HELP, /adversarial-verifier/);
  assert.match(PROMPT_HELP, /web-instructions/);
  assert.match(OVERWATCH_HELP, /prompt/);
  assert.match(OVERWATCH_HELP, /web-instructions/);
  assert.match(OVERWATCH_HELP, /--brief-out/);
});

test("v1.3.3 prompt --brief-out writes full briefs and emits strictly capped pointers", async () => {
  const repo = tempRepo();
  try {
    for (const kind of VALID_PROMPT_KINDS) {
      const relativePath = `.cache/briefs/${kind}.md`;
      const expectedPath = path.join(repo, ".cache", "briefs", `${kind}.md`);
      const cap = ["web-instructions", "web-handoff", "orchestrator-goal", "worker-slice", "adversarial-verifier"].includes(kind) ? 500 : 1500;
      const cli = captureCli();
      const code = await runCli([
        "prompt", "--kind", kind, "--repo", repo, "--brief-out", relativePath, "--json",
      ], cli.io);
      assert.equal(code, 0, cli.err.join("\n"));
      const payload = JSON.parse(cli.out.at(-1));
      assert.equal(payload.kind, kind);
      assert.equal(payload.version, PROMPT_VERSION);
      assert.equal(payload.privacyClean, true);
      assert.equal(payload.briefPath, expectedPath);
      assert.equal(fs.existsSync(expectedPath), true);
      const fullBrief = fs.readFileSync(expectedPath, "utf8");
      assert.equal(fullBrief, generatePrompt(kind));
      assert.equal(fullBrief.endsWith("\n"), true);
      assert.equal(payload.fullPromptChars, fullBrief.length);
      assert.equal(payload.pointerChars, payload.prompt.length);
      assert.equal(payload.prompt.length < cap, true, `${kind} pointer must be under ${cap} chars (got ${payload.prompt.length})`);
      assert.equal(payload.prompt.includes("harness/tools/"), false);
      for (const token of ["t3.codes", "http://", "https://", "@", "feat/", "C:\\"]) {
        assert.equal(payload.prompt.includes(token), false, `${kind} pointer leaked ${token}`);
      }
      if (kind === "worker-slice") {
        assert.equal(payload.prompt.startsWith("/goal "), true);
      }
      if (kind === "cron-supervisor") {
        assert.equal(fullBrief.includes("overwatch.mjs"), true);
      }
      if (kind === "web-schedule") {
        assert.equal(fullBrief.includes("wakeup --repo . --json"), true);
      }
      if (kind === "web-schedule" || kind === "cron-supervisor" || kind === "orchestrator-goal") {
        assert.equal(fullBrief.includes("Payload & compaction caps"), true);
        assert.equal(fullBrief.includes("harness/tools/"), false);
      }
    }

    const briefDir = path.join(repo, ".cache", "briefs");
    const directory = captureCli();
    assert.equal(await runCli(["prompt", "--kind", "worker-slice", "--repo", repo, "--brief-out", briefDir, "--json"], directory.io), 1);
    assert.equal(JSON.parse(directory.err.at(-1)).code, "PROMPT_INVALID_ARGS");

    const traversal = captureCli();
    const escapePath = ["..", "escape.md"].join(path.sep);
    assert.equal(await runCli(["prompt", "--kind", "worker-slice", "--repo", repo, "--brief-out", escapePath, "--json"], traversal.io), 1);
    assert.equal(JSON.parse(traversal.err.at(-1)).code, "PROMPT_INVALID_ARGS");

    const empty = captureCli();
    assert.equal(await runCli(["prompt", "--kind", "worker-slice", "--repo", repo, "--brief-out", "", "--json"], empty.io), 1);
    assert.equal(JSON.parse(empty.err.at(-1)).code, "PROMPT_INVALID_ARGS");

    const missing = captureCli();
    assert.equal(await runCli(["prompt", "--kind", "worker-slice", "--repo", repo, "--brief-out", "--json"], missing.io), 1);
    assert.equal(JSON.parse(missing.err.at(-1)).code, "OVERWATCH_INVALID_ARGS");

    const pointerOnly = captureCli();
    assert.equal(await runCli(["prompt", "--kind", "worker-slice", "--repo", repo, "--pointer", "--json"], pointerOnly.io), 1);
    assert.equal(JSON.parse(pointerOnly.err.at(-1)).code, "PROMPT_INVALID_ARGS");

    const plain = captureCli();
    assert.equal(await runCli(["prompt", "--kind", "worker-slice", "--repo", repo, "--brief-out", ".cache/briefs/plain.md"], plain.io), 0);
    assert.equal(plain.out.at(-1).startsWith("/goal "), true);
    assert.equal(fs.existsSync(path.join(repo, ".cache", "briefs", "plain.md")), true);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 t3-ctl distinguishes exit 110 from real timeouts and signal-killed git", () => {
  assert.equal(callTimedOut({ status: 110, stdout: "", stderr: "", error: { code: 110 } }), false);
  assert.equal(callTimedOut({ status: 110, stdout: "", stderr: "" }), false);
  assert.equal(callTimedOut({ status: null, stdout: "", stderr: "", error: { code: "ETIMEDOUT" } }), true);
  assert.equal(callTimedOut({ status: null, stdout: "", stderr: "", error: { killed: true, signal: "SIGTERM" } }), true);
  assert.equal(callTimedOut({ status: null, stdout: "", stderr: "", error: { killed: true, signal: "SIGKILL" } }), true);
  assert.equal(callTimedOut({ status: null, stdout: "", stderr: "", error: { killed: true, signal: "SIGINT" } }), false);
  assert.equal(callTimedOut({ status: 1, stdout: "", stderr: "", timedOut: true }), true);

  const killed = gitResultFromSpawn({ status: null, signal: "SIGTERM", stdout: "", stderr: "" });
  assert.notEqual(killed.status, 0);
  assert.equal(killed.status, 128);
  assert.equal(killed.signal, "SIGTERM");
  assert.equal(gitResultFromSpawn({ status: 0, stdout: "ok\n" }).status, 0);
  assert.equal(gitResultFromSpawn({ status: 2, stdout: "" }).status, 2);
  assert.equal(gitResultFromSpawn({ status: null, signal: null, stdout: "" }).status, 1);
  assert.equal(gitResultFromSpawn({ status: 0, signal: "SIGTERM", stdout: "" }).status, 128, "signal must be checked before numeric status");
  assert.equal(gitResultFromSpawn({ status: null, signal: null, error: { code: "ETIMEDOUT" } }).timedOut, true);
});

test("v1.3.3 t3-ctl probes exit 110 as a failure, not a timeout, and reports JSON errors", async () => {
  const repo = tempRepo();
  try {
    const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
    const git = ({ args }) => (args[0] === "rev-parse"
      ? { status: 0, stdout: `${repo}\n`, stderr: "" }
      : { status: 0, stdout: "", stderr: "" });
    const baseProbe = {
      repoRoot: repo,
      cfg,
      git,
      env: {},
      platform: "linux",
      locate: () => "t3",
    };

    const exit110 = await probeT3({
      ...baseProbe,
      runner: async ({ argv }) => {
        if (argv[0] === "--version") return { status: 110, stdout: "", stderr: "", error: { code: 110 } };
        return { status: 0, stdout: "[]", stderr: "" };
      },
    });
    assert.equal(exit110.status, T3_STATUS.DEGRADED);
    assert.match(exit110.reason, /exit 110/);
    assert.equal(/T3_TIMEOUT/.test(exit110.reason), false, "numeric exit 110 must never be classified as ETIMEDOUT");

    const realTimeout = await probeT3({
      ...baseProbe,
      runner: async () => ({ status: null, stdout: "", stderr: "", error: { killed: true, signal: "SIGTERM" } }),
    });
    assert.equal(realTimeout.status, T3_STATUS.DEGRADED);
    assert.match(realTimeout.reason, /T3_TIMEOUT/);

    const listThreads = (rows) => async ({ argv }) => {
      if (argv[0] === "--version") return { status: 0, stdout: "t3 v0.1.16\n", stderr: "" };
      if (argv[0] === "thread" && argv[1] === "list") return { status: 0, stdout: JSON.stringify(rows), stderr: "" };
      return { status: 0, stdout: "", stderr: "" };
    };
    const healthy = await probeT3({
      ...baseProbe,
      nowMs: NOW_MS,
      runner: listThreads([
        { threadId: "cron", status: "running", title: "Dedicated Cron Supervisor", lastActivityAt: minutesAgo(1), projectId: "project-1" },
        { threadId: "main", status: "running", title: "Main Orchestrator", lastActivityAt: minutesAgo(2), projectId: "project-1" },
      ]),
    });
    assert.equal(healthy.status, T3_STATUS.OK);
    assert.equal(healthy.cronHijackRisk, false);
    assert.equal(healthy.threadHealth.cronHijackRisk, false);
    assert.equal(healthy.threadHealth.cronThreadRole, "dedicated-supervisor");

    const nullStallCfg = { ...structuredClone(DEFAULT_HARNESS_CONFIG), workerStallWarnMin: null };
    const nullStall = await probeT3({
      ...baseProbe,
      cfg: nullStallCfg,
      nowMs: NOW_MS,
      runner: listThreads([
        { threadId: "worker", status: "running", title: "Worker", lastActivityAt: minutesAgo(10), projectId: "project-1" },
      ]),
    });
    assert.equal(nullStall.threadHealth.stallMin, THREAD_STALL_WARN_MIN, "null workerStallWarnMin must fall back to 25, not Number(null)=0");
    assert.deepEqual(nullStall.threadHealth.stalled, []);
    const emptyStallCfg = { ...structuredClone(DEFAULT_HARNESS_CONFIG), workerStallWarnMin: "" };
    const emptyStall = await probeT3({
      ...baseProbe,
      cfg: emptyStallCfg,
      nowMs: NOW_MS,
      runner: listThreads([
        { threadId: "worker", status: "running", title: "Worker", lastActivityAt: minutesAgo(10), projectId: "project-1" },
      ]),
    });
    assert.equal(emptyStall.threadHealth.stallMin, THREAD_STALL_WARN_MIN, "empty workerStallWarnMin must fall back to 25");
    assert.deepEqual(emptyStall.threadHealth.stalled, []);

    const hijacked = await probeT3({
      ...baseProbe,
      nowMs: NOW_MS,
      runner: listThreads([
        { threadId: "dual", status: "running", title: "Main Orchestrator / Cron Supervisor", lastActivityAt: minutesAgo(1), projectId: "project-1" },
      ]),
    });
    assert.equal(hijacked.status, T3_STATUS.OK);
    assert.equal(hijacked.cronHijackRisk, true);
    assert.equal(hijacked.threadHealth.cronThreadRole, "main-orchestrator");

    const jsonError = captureCli();
    const code = await runT3Cli(["status", "--bogus", "--json"], {
      cfg,
      out: (line) => jsonError.out.push(line),
      err: (line) => jsonError.err.push(line),
    });
    assert.equal(code, 1);
    const payload = JSON.parse(jsonError.err.at(-1));
    assert.equal(payload.status, "error");
    assert.equal(payload.ok, false);
    assert.equal(payload.code, "T3_INVALID_ARGS");
    assert.equal(typeof payload.message, "string");

    const runtimeError = captureCli();
    const runtimeCode = await runT3Cli(
      ["launch", "--provider", "acme", "--model", "acme/rocket", "--message", "x", "--json"],
      { cfg, out: (line) => runtimeError.out.push(line), err: (line) => runtimeError.err.push(line), env: {}, platform: "linux" },
    );
    assert.equal(runtimeCode, 2);
    const runtimePayload = JSON.parse(runtimeError.err.at(-1));
    assert.equal(runtimePayload.code, "T3_REPO_REQUIRED");

    const plainError = captureCli();
    assert.equal(await runT3Cli(["status", "--bogus"], {
      cfg,
      out: (line) => plainError.out.push(line),
      err: (line) => plainError.err.push(line),
    }), 1);
    assert.match(plainError.err.at(-1), /^ERROR T3_INVALID_ARGS:/);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 t3-ctl thread health detects 25m stalls and cron hijack risk", () => {
  assert.equal(THREAD_STALL_WARN_MIN, 25);
  const threads = [
    { threadId: "w1", status: "running", lastActivityAt: minutesAgo(24) },
    { threadId: "w2", status: "running", lastActivityAt: minutesAgo(25) },
    { threadId: "w3", status: "completed", lastActivityAt: minutesAgo(300) },
    { threadId: "cron", status: "running", lastActivityAt: minutesAgo(1), role: "dedicated-supervisor" },
  ];
  const health = evaluateThreadHealth(threads, { nowMs: NOW_MS });
  assert.deepEqual(health.stalled.map((row) => row.threadId), ["w2"]);
  assert.equal(health.stalled[0].idleMin, 25);
  assert.equal(health.maxIdleMin, 25);
  assert.equal(health.cronThreadRole, "dedicated-supervisor");
  assert.equal(health.cronHijackRisk, false);

  // P2-5: null and empty-string stallMin fall back to the 25m default instead of silently becoming 0.
  for (const fallback of [null, "", undefined]) {
    const fallbackHealth = evaluateThreadHealth(
      [{ threadId: "w1", status: "running", lastActivityAt: minutesAgo(1) }],
      { nowMs: NOW_MS, stallMin: fallback },
    );
    assert.equal(fallbackHealth.stallMin, 25, `stallMin=${JSON.stringify(fallback)} must fall back to 25`);
    assert.deepEqual(fallbackHealth.stalled, [], `stallMin=${JSON.stringify(fallback)} must not mark a 1m-idle thread stalled`);
  }
  assert.equal(evaluateThreadHealth([], { nowMs: NOW_MS, stallMin: 0 }).stallMin, 0);

  const hijack = evaluateThreadHealth([], { nowMs: NOW_MS, cronThreadId: "same", mainOrchestratorThreadId: "same" });
  assert.equal(hijack.cronHijackRisk, true);
  assert.equal(hijack.cronThreadRole, "main-orchestrator");

  const dual = evaluateThreadHealth([
    { threadId: "dual", status: "running", cronSupervisor: true, mainOrchestrator: true, lastActivityAt: minutesAgo(1) },
  ], { nowMs: NOW_MS });
  assert.equal(dual.cronHijackRisk, true);

  const settled = evaluateThreadHealth([
    { threadId: "settled", status: "completed", title: "Main Orchestrator / Cron Supervisor", lastActivityAt: minutesAgo(1) },
    { threadId: "failed", status: "failed", cronSupervisor: true, mainOrchestrator: true, lastActivityAt: minutesAgo(1) },
  ], { nowMs: NOW_MS });
  assert.equal(settled.cronHijackRisk, false, "historical settled threads must never false-trigger cron hijack risk");
  assert.equal(settled.cronThreadRole, null);
  assert.deepEqual(settled.stalled, []);
});

test("v1.3.3 swarm-plan rejects non-numeric counts and reports cron supervisor guidance", () => {
  assert.throws(() => parseSwarmArgs(["--tasks", "2abc"]), (err) => err instanceof SwarmPlanError && err.code === "SWARM_INVALID_ARGS");
  assert.throws(() => parseSwarmArgs(["--scouts", "1.5"]), (err) => err instanceof SwarmPlanError && err.code === "SWARM_INVALID_ARGS");
  assert.throws(() => parseSwarmArgs(["--max-sessions", "0x10"]), (err) => err instanceof SwarmPlanError && err.code === "SWARM_INVALID_ARGS");
  assert.throws(() => parseSwarmArgs(["--tasks", "-3"]), (err) => err instanceof SwarmPlanError && err.code === "SWARM_INVALID_ARGS");
  assert.equal(parseSwarmArgs(["--tasks", "12", "--max-sessions", "30", "--provider", "acme", "--model", "acme/rocket"]).maxSessions, 30);

  const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
  cfg.swarmEnabled = true;
  cfg.swarmConcurrencyMode = "demand";
  cfg.swarmMinConcurrentSessions = null;
  cfg.swarmMaxConcurrentSessions = null;
  const plan = planSwarm({ cfg, tasks: 3, provider: "acme", model: "acme/rocket" });
  assert.equal(plan.cronSupervisor.recommendation, "single-always-on-root-bound-supervisor");
  assert.equal(plan.cronSupervisor.boundToMainOrchestrator, false);
  assert.match(plan.cronSupervisor.note, /own thread/i);
  assert.match(plan.cronSupervisor.note, /Main Orchestrator/);

  const out = [];
  const err = [];
  const code = runSwarmCli(["--tasks", "2abc", "--provider", "acme", "--model", "acme/rocket", "--json"], {
    cfg,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  });
  assert.equal(code, 1);
  const payload = JSON.parse(err.at(-1));
  assert.equal(payload.status, "error");
  assert.equal(payload.ok, false);
  assert.equal(payload.code, "SWARM_INVALID_ARGS");
  assert.equal(out.length, 0);

  const okOut = [];
  assert.equal(runSwarmCli(["--tasks", "3", "--provider", "acme", "--model", "acme/rocket", "--json"], {
    cfg,
    out: (line) => okOut.push(line),
    err: () => {},
  }), 0);
  assert.equal(JSON.parse(okOut.at(-1)).cronSupervisor.recommendation, "single-always-on-root-bound-supervisor");
});

test("v1.3.3 disk checks cover system and repo drives without duplication on one volume", () => {
  const repo = tempRepo();
  try {
    const targets = resolveDiskTargets(repo);
    assert.equal(targets[0], resolveSystemRoot(repo));
    assert.equal(targets[1], path.resolve(repo));

    if (process.platform === "win32") {
      assert.equal(diskVolumeKey("C:\\"), diskVolumeKey(["C:", "Windows"].join("\\")));
      assert.notEqual(diskVolumeKey("C:\\"), diskVolumeKey("D:\\repo"));
      assert.notEqual(diskVolumeKey("D:\\repo"), diskVolumeKey("E:\\repo"));
      const synthetic = diskReport(["C:\\", "D:\\repo"], { minFreeGiB: 0.001 });
      assert.equal(synthetic.rows.length, 2, "different drive roots must both be checked");
      assert.equal(synthetic.rows[0].path.toLowerCase(), "c:\\");
      assert.equal(synthetic.rows[1].path.toLowerCase(), "d:\\repo");
    } else {
      assert.equal(diskVolumeKey("/"), diskVolumeKey("/"));
      assert.equal(diskVolumeKey("/definitely-not-a-real-lifecycle-path"), "/");
    }

    const sameVolume = diskReport([...targets, repo], { minFreeGiB: 0.001 });
    assert.equal(sameVolume.rows.length, 1, "system root and repo root on one volume must deduplicate");

    const report = collectHealth(repo, { minSystemFreeGiB: 25 });
    assert.equal(typeof report.diskLow, "boolean");
    assert.equal(report.repoFreeGiB !== null, true);

    const lowRepoOnly = collectHealth(repo, {
      minSystemFreeGiB: 25,
      freeSpace: (() => {
        let calls = 0;
        return () => {
          calls += 1;
          return calls === 1 ? 100 : 1;
        };
      })(),
    });
    assert.equal(lowRepoOnly.systemFreeGiB, 100);
    assert.equal(lowRepoOnly.repoFreeGiB, 1);
    assert.equal(lowRepoOnly.diskLow, true, "a low repo drive must not be masked by a spacious system drive");

    const lowSystemOnly = collectHealth(repo, {
      minSystemFreeGiB: 25,
      freeSpace: (() => {
        let calls = 0;
        return () => {
          calls += 1;
          return calls === 1 ? 1 : 100;
        };
      })(),
    });
    assert.equal(lowSystemOnly.systemFreeGiB, 1);
    assert.equal(lowSystemOnly.repoFreeGiB, 100);
    assert.equal(lowSystemOnly.diskLow, true, "a low system drive must not be masked by a spacious repo drive");

    const healthy = collectHealth(repo, { minSystemFreeGiB: 25, freeSpace: () => 100 });
    assert.equal(healthy.diskLow, false);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 wakeup exposes requirementBlockAudit and rotationDue, and strict fails on unacknowledged markers", async () => {
  const repo = tempRepo("overwatch-v133-wakeup-req-");
  try {
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ cockpit: "t3", t3: { mode: "mcp" }, minSystemFreeGiB: 0.001 }, null, 2)}\n`,
      "utf8",
    );
    fs.mkdirSync(path.join(repo, "docs", "progress"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, "docs", "progress", "TODO.md"),
      "# TODO\n\n| Requirement | Status |\n| --- | --- |\n| Auth flow | BLOCKED |\n- [PARTIAL] telemetry\n",
      "utf8",
    );

    const report = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(report.requirementBlockAudit.enabled, true);
    assert.equal(report.requirementBlockAudit.findings.length, 2);
    assert.equal(report.requirementBlockAudit.ok, true);
    assert.equal(report.sessionHealth.rotationDue, report.sessionHealth.rotationRequired);
    assert.equal(report.sessionHealth.rotationDue, false);
    assert.equal(report.warnings.some((w) => w.startsWith("REQUIREMENT_BLOCKS: 2 unacknowledged marker(s) (")), true);
    assert.equal(report.critical.includes("REQUIREMENT_BLOCKS"), false, "advisory wakeup must not mark markers critical");
    assert.equal(report.ok, true);

    const advisoryCli = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--json"], advisoryCli.io), 0);
    const advisoryPayload = JSON.parse(advisoryCli.out.at(-1));
    assert.equal(advisoryPayload.requirementBlockAudit.findings.length, 2);
    assert.equal(advisoryPayload.sessionHealth.rotationDue, advisoryPayload.sessionHealth.rotationRequired);

    const strictCli = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--strict", "--json"], strictCli.io), 1);
    const strictPayload = JSON.parse(strictCli.out.at(-1));
    assert.equal(strictPayload.critical.includes("REQUIREMENT_BLOCKS"), true);
    assert.equal(strictPayload.ok, false);

    const human = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001"], human.io), 0);
    const text = human.out.join("\n");
    assert.match(text, /Requirement Blocks: 2 unacknowledged marker\(s\)/);
    assert.match(text, /REQUIREMENT_BLOCKS: 2 unacknowledged marker\(s\)/);

    // rotationDue mirrors rotationRequired in a present, rotating session state.
    recordSessionState({
      repo,
      session: {
        startedAt: new Date(Date.now() - 15 * 60000).toISOString(),
        lastResearchAt: new Date().toISOString(),
        runCount: 30,
        successorRunning: "true",
      },
    });
    const rotating = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(rotating.sessionHealth.rotationRequired, true);
    assert.equal(rotating.sessionHealth.rotationDue, true);
    assert.equal(rotating.sessionHealth.rotationDue, rotating.sessionHealth.rotationRequired);

    // Clean requirement file passes wakeup --strict with zero requirement warnings.
    fs.writeFileSync(path.join(repo, "docs", "progress", "TODO.md"), "# TODO\n\nAll requirements verified with zero blockers.\n", "utf8");
    const cleanCli = captureCli();
    assert.equal(await runCli(["wakeup", "--repo", repo, "--min-free-gib", "0.001", "--strict", "--json"], cleanCli.io), 0);
    const cleanPayload = JSON.parse(cleanCli.out.at(-1));
    assert.equal(cleanPayload.requirementBlockAudit.findings.length, 0);
    assert.equal(cleanPayload.warnings.some((w) => w.startsWith("REQUIREMENT_BLOCKS:")), false);
    assert.equal(cleanPayload.critical.includes("REQUIREMENT_BLOCKS"), false);
    assert.equal(cleanPayload.ok, true);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 wakeup t3WakeupCritical promotes only t3Warnings and never sessionHealth or advisory requirement warnings", async () => {
  const repo = tempRepo("overwatch-v133-t3critical-");
  try {
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({
        cockpit: "t3",
        t3: { mode: "mcp" },
        minSystemFreeGiB: 0.001,
        t3WakeupCritical: true,
        requirementBlockAudit: {
          enabled: true,
          failOnFindings: false,
          scanPaths: ["docs/progress/TODO.md"],
          markers: ["BLOCKED"],
        },
      }, null, 2)}\n`,
      "utf8",
    );
    fs.mkdirSync(path.join(repo, "docs", "progress"), { recursive: true });
    fs.writeFileSync(path.join(repo, "docs", "progress", "TODO.md"), "# TODO\n\n- [BLOCKED] open item\n", "utf8");
    fs.mkdirSync(path.join(repo, ".cache"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, ".cache", "overwatch-session.json"),
      `${JSON.stringify(stateFixture({
        startedAt: new Date(Date.now() - 160 * 60000).toISOString(),
        updatedAt: new Date().toISOString(),
        lastResearchAt: new Date(Date.now() - 120 * 60000).toISOString(),
        runCount: 1,
        itemCount: 1,
      }), null, 2)}\n`,
      "utf8",
    );

    const advisory = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: false });
    assert.equal(advisory.ok, true, JSON.stringify(advisory));
    for (const token of ["SESSION_ROTATION_REQUIRED", "RESEARCH_STALE"]) {
      assert.equal(advisory.warnings.includes(token), true, `${token} must stay in warnings[]`);
      assert.equal(advisory.critical.includes(token), false, `${token} must not be promoted by t3WakeupCritical`);
    }
    const requirementWarning = advisory.warnings.find((warning) => warning.startsWith("REQUIREMENT_BLOCKS:"));
    assert.ok(requirementWarning, "advisory requirement-block warning must be present in warnings[]");
    assert.equal(advisory.critical.includes(requirementWarning), false);
    assert.equal(advisory.critical.includes("REQUIREMENT_BLOCKS"), false);

    const strict = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(strict.ok, false);
    assert.equal(
      strict.critical.filter((entry) => entry === "REQUIREMENT_BLOCKS").length,
      1,
      "strict wakeup must emit REQUIREMENT_BLOCKS exactly once in critical[]",
    );
    assert.equal(strict.critical.includes(requirementWarning), false, "the full warning string must not be duplicated into critical[]");
    assert.equal(strict.critical.includes("SESSION_ROTATION_REQUIRED"), false);
    assert.equal(strict.critical.includes("RESEARCH_STALE"), false);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 end-to-end bin agent-overwatch: prompt, session-record, audit --strict, and atomic pointer validation", () => {
  const repo = tempRepo("overwatch-v133-e2e-bin-");
  const runBin = (args, cwd = repo) => spawnSync(process.execPath, [BIN_PATH, ...args], {
    cwd,
    encoding: "utf8",
    windowsHide: true,
  });
  try {
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ cockpit: "t3", t3: { mode: "mcp" }, minSystemFreeGiB: 0.001 }, null, 2)}\n`,
      "utf8",
    );
    fs.mkdirSync(path.join(repo, "docs", "progress"), { recursive: true });
    fs.writeFileSync(path.join(repo, "docs", "progress", "TODO.md"), "# TODO\n\n- [BLOCKED] release gate\n", "utf8");

    const webPrompt = runBin(["prompt", "--kind", "web-schedule", "--repo", repo, "--json"]);
    assert.equal(webPrompt.status, 0, `${webPrompt.stdout}\n${webPrompt.stderr}`);
    assert.equal(JSON.parse(webPrompt.stdout).kind, "web-schedule");

    const briefOut = ".cache/briefs/e2e.md";
    const slicePrompt = runBin(["prompt", "--kind", "worker-slice", "--repo", repo, "--brief-out", briefOut, "--json"]);
    assert.equal(slicePrompt.status, 0, `${slicePrompt.stdout}\n${slicePrompt.stderr}`);
    const slicePayload = JSON.parse(slicePrompt.stdout);
    assert.equal(slicePayload.kind, "worker-slice");
    assert.equal(slicePayload.pointerChars < 500, true, `pointerChars must be < 500 (got ${slicePayload.pointerChars})`);
    assert.equal(slicePayload.pointerChars < 1500, true);
    assert.equal(fs.existsSync(path.join(repo, briefOut)), true);

    const session = runBin(["session-record", "--repo", repo, "--run-count", "2", "--item-count", "40", "--json"]);
    assert.equal(session.status, 0, `${session.stdout}\n${session.stderr}`);
    const sessionState = JSON.parse(fs.readFileSync(path.join(repo, ".cache", "overwatch-session.json"), "utf8"));
    assert.equal(sessionState.runCount, 2);
    assert.equal(sessionState.itemCount, 40);

    const auditStrict = runBin(["audit", "--repo", repo, "--strict", "--json"]);
    assert.equal(auditStrict.status, 1, `${auditStrict.stdout}\n${auditStrict.stderr}`);
    const auditPayload = JSON.parse(auditStrict.stdout);
    assert.equal(auditPayload.ok, false);
    const invStage = auditPayload.stages.find((s) => s.id === "invariants");
    assert.equal(invStage.status, "FAIL");
    assert.equal(invStage.requirementBlocks.findings.length, 1);

    // V1 P2 regression: oversized --brief-out pointer must fail closed before writing any file.
    const longRelative = `.cache/briefs/${["a", "b", "c", "d"].map((ch) => ch.repeat(120)).join("/")}/brief.md`;
    const briefDir = path.join(repo, ".cache", "briefs");
    const beforeFiles = fs.readdirSync(briefDir).sort();
    const tooLong = runBin(["prompt", "--kind", "orchestrator-goal", "--repo", repo, "--brief-out", longRelative, "--json"]);
    assert.equal(tooLong.status, 1, `${tooLong.stdout}\n${tooLong.stderr}`);
    const errorPayload = JSON.parse(tooLong.stderr.trim());
    assert.equal(errorPayload.code, "PROMPT_POINTER_TOO_LONG");
    assert.equal(fs.existsSync(path.join(repo, longRelative)), false, "oversized --brief-out must leave zero file at target path");
    assert.deepEqual(fs.readdirSync(briefDir).sort(), beforeFiles, "oversized --brief-out must not create any orphan file");
  } finally {
    cleanup(repo);
  }
});

test("v1.3.3 doctor raises one disk-headroom check across system and repo roots", async () => {
  const repo = tempRepo();
  try {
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
    const doctor = await runDoctor({ repo, minSystemFreeGiB: 0.001, t3: absent });
    const check = doctor.checks.find((row) => row.name === "disk-headroom");
    assert.ok(check, "doctor must report disk-headroom");
    assert.equal(check.status, "PASS");
    assert.match(check.detail, /GiB free/);
    assert.match(check.detail.toLowerCase(), new RegExp(`${path.parse(path.resolve(repo)).root.toLowerCase().replace(/\\/g, "\\\\")}`));

    const low = await runDoctor({ repo, minSystemFreeGiB: 1000000, t3: absent });
    const lowCheck = low.checks.find((row) => row.name === "disk-headroom");
    assert.equal(lowCheck.status, "FAIL");
    assert.match(lowCheck.detail, /LOW/);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.10 Slice 2: sessionHealth cron thresholds and session-record --cron-runs/--cron-items emit CRON_ROTATION_DUE", async () => {
  const repo = tempRepo("overwatch-v1310-cron-");
  try {
    const cfg = {
      ...structuredClone(DEFAULT_HARNESS_CONFIG),
      sessionHealth: { ...DEFAULT_HARNESS_CONFIG.sessionHealth, maxCronRuns: 3, maxCronItems: 5 },
    };
    assert.equal(sessionHealthThresholds(cfg).maxCronRuns, 3);
    assert.equal(sessionHealthThresholds(cfg).maxCronItems, 5);

    const below = evaluateSessionHealth(stateFixture({ cronRuns: 2, cronItems: 4 }), { cfg, nowMs: NOW_MS });
    assert.equal(below.cronRuns, 2);
    assert.equal(below.cronItems, 4);
    assert.equal(below.cronRotationDue, false);
    assert.equal(below.warnings.includes("CRON_ROTATION_DUE"), false);
    assert.equal(below.cronRotation, null);

    const runsDue = evaluateSessionHealth(stateFixture({ cronRuns: 3, cronItems: 0 }), { cfg, nowMs: NOW_MS });
    assert.equal(runsDue.cronRotationDue, true);
    assert.equal(runsDue.warnings.includes("CRON_ROTATION_DUE"), true);
    assert.equal(runsDue.cronRotation.code, "CRON_ROTATION_DUE");
    assert.deepEqual(runsDue.cronRotation.reasons, ["cronRuns"]);
    assert.match(runsDue.cronRotation.message, /cronRuns=3 \(max 3\)/);
    assert.match(runsDue.cronRotation.message, /rotate the single T3-side supervisor thread and run read-only sweeps from repo root/);

    const itemsDue = evaluateSessionHealth(stateFixture({ cronRuns: 0, cronItems: 5 }), { cfg, nowMs: NOW_MS });
    assert.equal(itemsDue.cronRotationDue, true);
    assert.deepEqual(itemsDue.cronRotation.reasons, ["cronItems"]);
    const bothDue = evaluateSessionHealth(stateFixture({ cronRuns: 4, cronItems: 6 }), { cfg, nowMs: NOW_MS });
    assert.deepEqual(bothDue.cronRotation.reasons, ["cronRuns", "cronItems"]);

    const legacy = stateFixture({});
    const legacyHealth = evaluateSessionHealth(legacy, { cfg, nowMs: NOW_MS });
    assert.equal(legacyHealth.cronRuns, 0);
    assert.equal(legacyHealth.cronItems, 0);
    assert.equal(legacyHealth.cronRotationDue, false);
    assert.equal(legacyHealth.warnings.includes("CRON_ROTATION_DUE"), false);

    const rec = recordSessionState({ repo, session: { cronRuns: "4", cronItems: "6" } });
    assert.equal(rec.state.cronRuns, 4);
    assert.equal(rec.state.cronItems, 6);
    assert.equal(readSessionState(repo).state.cronRuns, 4);
    const merged = recordSessionState({ repo, session: { runCount: "2" } });
    assert.equal(merged.state.cronRuns, 4);
    assert.equal(merged.state.cronItems, 6);
    const reset = recordSessionState({ repo, reset: true, session: { cronRuns: "1" } });
    assert.equal(reset.state.cronRuns, 1);
    assert.equal(reset.state.cronItems, 0);
    for (const bad of [{ cronRuns: "-1" }, { cronItems: "1.5" }, { cronRuns: true }]) {
      assert.throws(
        () => recordSessionState({ repo, session: bad }),
        (err) => err && err.code === "SESSION_INVALID_ARGS",
        JSON.stringify(bad),
      );
    }

    const cli = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--cron-runs", "7", "--cron-items", "8", "--json"], cli.io), 0, cli.err.join("\n"));
    const cliPayload = JSON.parse(cli.out.join("\n"));
    assert.equal(cliPayload.state.cronRuns, 7);
    assert.equal(cliPayload.state.cronItems, 8);
    assert.equal(readJsonFile(sessionStatePath(repo)).cronRuns, 7);
    const badCli = captureCli();
    assert.equal(await runCli(["session-record", "--repo", repo, "--cron-runs", "-1", "--json"], badCli.io), 1);
    assert.match(badCli.err.join("\n"), /SESSION_INVALID_ARGS/);

    assert.equal(SESSION_RECORD_HELP.includes("--cron-runs <n>"), true);
    assert.equal(SESSION_RECORD_HELP.includes("--cron-items <n>"), true);
    const helpEntry = SUBCOMMAND_HELP["session-record"];
    assert.ok(helpEntry);
    assert.equal(helpEntry.usage.includes("--cron-runs <n>"), true);
    assert.equal(helpEntry.usage.includes("--cron-items <n>"), true);
    assert.equal(helpEntry.options.some((opt) => opt.flag === "--cron-runs <n>"), true);
    assert.equal(helpEntry.options.some((opt) => opt.flag === "--cron-items <n>"), true);
    const renderedHelp = getSubcommandHelp("session-record", { binName: "node scripts/agent/overwatch.mjs" });
    assert.match(renderedHelp, /--cron-runs <n>/);
    assert.match(renderedHelp, /--cron-items <n>/);

    recordSessionState({ repo, reset: true, session: { cronRuns: "99", cronItems: "1499" } });
    const belowWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(belowWake.sessionHealth.cronRotationDue, false);
    assert.equal(belowWake.warnings.includes("CRON_ROTATION_DUE"), false);

    recordSessionState({ repo, session: { cronRuns: "100", cronItems: "0" } });
    const dueWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001 });
    assert.equal(dueWake.sessionHealth.cronRotationDue, true);
    assert.equal(dueWake.sessionHealth.warnings.includes("CRON_ROTATION_DUE"), true);
    assert.equal(dueWake.sessionHealth.cronRotation.message.includes("cronRuns=100 (max 100)"), true);
    assert.equal(dueWake.warnings.includes("CRON_ROTATION_DUE"), true);
    assert.equal(dueWake.critical.includes("CRON_ROTATION_DUE"), false);
    const formatted = formatWakeup(dueWake);
    assert.match(formatted, /CRON_ROTATION_DUE\(runs=100\/100,items=0\/1500; rotate the single T3-side supervisor thread and run read-only sweeps from repo root\)/);
    const strictWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(strictWake.critical.includes("CRON_ROTATION_DUE"), true);
    assert.equal(strictWake.ok, false);

    recordSessionState({ repo, reset: true, session: { cronRuns: "0", cronItems: "1500" } });
    const itemsWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001, strict: true });
    assert.equal(itemsWake.sessionHealth.cronRotationDue, true);
    assert.deepEqual(itemsWake.sessionHealth.cronRotation.reasons, ["cronItems"]);
    assert.equal(itemsWake.critical.includes("CRON_ROTATION_DUE"), true);
  } finally {
    cleanup(repo);
  }
});

test("v1.3.10 Slice 2: stale-worktrees buckets clean merged cron worktrees as protectedCron while still failing dirty, prunable, and non-cron worktrees", async () => {
  const repo = tempRepo("overwatch-v1310-cron-wt-");
  try {
    const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
    const cleanWorktree = (overrides = {}) => ({
      path: "wt-fixture",
      branch: "feat/t3-cron-supervisor",
      main: false,
      locked: false,
      prunable: false,
      missingPath: false,
      superseded: true,
      dirtyTracked: 0,
      untracked: 0,
      removable: true,
      ...overrides,
    });
    const cronWt = cleanWorktree({ path: "wt-cron", branch: "feat/t3-cron-supervisor" });
    const nonCronWt = cleanWorktree({ path: "wt-other", branch: "feat/cleanup" });
    const dirtyCronWt = cleanWorktree({ path: "wt-dirty-cron", dirtyTracked: 1, removable: false });
    const prunableCronWt = cleanWorktree({ path: "wt-prunable-cron", prunable: true });

    const protectedRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [cronWt] }, cfg, redactPaths: true });
    assert.equal(protectedRes.status, "PASS");
    assert.equal(protectedRes.removable.length, 0);
    assert.equal(protectedRes.prunable.length, 0);
    assert.equal(protectedRes.dirtySuperseded.length, 0);
    assert.equal(protectedRes.protectedCron.length, 1);
    assert.equal(protectedRes.protectedCron[0].path, "<path>");
    assert.equal(
      protectedRes.detail,
      "0 removable, 0 prunable, 0 dirty-superseded; 1 protected cron worktree (recommend running read-only cron sweeps from repo root)",
    );

    const nonCronRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [nonCronWt] }, cfg });
    assert.equal(nonCronRes.status, "WARN");
    assert.equal(nonCronRes.removable.length, 1);
    assert.equal(nonCronRes.protectedCron.length, 0);
    assert.match(nonCronRes.detail, /1 removable/);

    const dirtyRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [dirtyCronWt] }, cfg });
    assert.equal(dirtyRes.status, "WARN");
    assert.equal(dirtyRes.dirtySuperseded.length, 1);
    assert.equal(dirtyRes.removable.length, 0);
    assert.equal(dirtyRes.protectedCron.length, 0);
    assert.match(dirtyRes.detail, /1 dirty-superseded/);

    const prunableRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [prunableCronWt] }, cfg });
    assert.equal(prunableRes.status, "WARN");
    assert.equal(prunableRes.prunable.length, 1);
    assert.equal(prunableRes.removable.length, 0);
    assert.equal(prunableRes.protectedCron.length, 0);
    assert.match(prunableRes.detail, /1 prunable/);

    const mixedRes = auditStaleWorktrees(repo, { worktreeData: { worktrees: [cronWt, nonCronWt] }, cfg });
    assert.equal(mixedRes.status, "WARN");
    assert.equal(mixedRes.removable.length, 1);
    assert.equal(mixedRes.protectedCron.length, 1);
    assert.match(mixedRes.detail, /1 removable.*1 protected cron worktree/);

    const customCfg = {
      ...structuredClone(DEFAULT_HARNESS_CONFIG),
      sessionHealth: {
        ...DEFAULT_HARNESS_CONFIG.sessionHealth,
        protectedCronWorktreeBranches: ["^ops/custom-cron$"],
      },
    };
    const customRes = auditStaleWorktrees(repo, {
      worktreeData: { worktrees: [cronWt, cleanWorktree({ path: "wt-custom", branch: "ops/custom-cron" })] },
      cfg: customCfg,
    });
    assert.equal(customRes.removable.length, 1);
    assert.equal(customRes.protectedCron.length, 1);
    assert.equal(customRes.protectedCron[0].branch, "ops/custom-cron");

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
    const doctorProtected = await runDoctor({
      repo,
      minSystemFreeGiB: 0.001,
      strict: true,
      t3: absent,
      cfg,
      worktreeData: { worktrees: [cronWt] },
    });
    const staleCheck = doctorProtected.checks.find((row) => row.name === "stale-worktrees");
    assert.equal(staleCheck.status, "PASS");
    assert.match(staleCheck.detail, /protected cron worktree/);
    const doctorNonCron = await runDoctor({
      repo,
      minSystemFreeGiB: 0.001,
      strict: true,
      t3: absent,
      cfg,
      worktreeData: { worktrees: [nonCronWt] },
    });
    assert.equal(doctorNonCron.checks.find((row) => row.name === "stale-worktrees").status, "FAIL");
  } finally {
    cleanup(repo);
  }
});
