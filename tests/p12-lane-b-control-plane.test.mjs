// P12 Lane B: control-plane enforcement, MAST thrash/oscillation containment,
// and magic-number hoist guardrails. Zero dependencies; real temp git repos only.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHECKPOINT_SHA_RE,
  GIT_PROBE_MAX_BUFFER,
  GIT_PROBE_TIMEOUT_MS,
  STANDARD_GIT_HOOKS,
  STATE_OSCILLATION_LIMIT,
  THRASH_STRIKE_LIMIT,
  buildControlCoverageSummary,
  computeNextThrashState,
  detectUnknownConfigKeys,
  evaluateThrashAndOscillation,
  formatControlCoverageSummary,
  inspectGitHooksEnforcement,
  verifyCheckpointSha,
} from "../harness/tools/control-plane.mjs";
import { DEFAULT_HARNESS_CONFIG, cleanGitEnv } from "../harness/tools/harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };
const PROP_SEED = 0x0b1a7c0d;
const SEQUENCE_COUNT = 80;
const STEPS_PER_SEQUENCE = 25;

function createRng(seed = PROP_SEED) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    bool(probability = 0.5) {
      return this.next() < probability;
    },
    pick(items) {
      return items[this.int(0, items.length - 1)];
    },
  };
}

function canonicalPath(target) {
  try {
    return fs.realpathSync.native(target);
  } catch {
    return path.resolve(target);
  }
}

function runGit(cwd, args) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: cleanGitEnv(),
    windowsHide: true,
  });
  assert.equal(result.status, 0, `git ${args.join(" ")} failed: ${result.stderr}`);
  return String(result.stdout || "");
}

function createTempGitRepo(prefix = "overwatch-p12-lane-b-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  runGit(dir, ["init", "-b", "main"]);
  runGit(dir, ["config", "user.email", "lane-b@example.com"]);
  runGit(dir, ["config", "user.name", "Lane B Test"]);
  fs.writeFileSync(path.join(dir, "README.md"), "# Control plane fixture\n", "utf8");
  runGit(dir, ["add", "README.md"]);
  runGit(dir, ["commit", "-m", "chore: init"]);
  return dir;
}

function writeHook(hooksDir, name, content = "#!/bin/sh\nexit 0\n", { executable = true } = {}) {
  fs.mkdirSync(hooksDir, { recursive: true });
  const fullPath = path.join(hooksDir, name);
  if (process.platform === "win32" && !executable) {
    fs.writeFileSync(fullPath, "", "utf8");
  } else {
    fs.writeFileSync(fullPath, content, "utf8");
  }
  if (process.platform !== "win32") {
    fs.chmodSync(fullPath, executable ? 0o755 : 0o644);
  }
  return fullPath;
}

function normalizeSignature(value) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function normalizeCounter(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function expectedNextThrashState(prev, update) {
  const hasOwn = (objectValue, key) => Object.prototype.hasOwnProperty.call(objectValue, key);
  const previousFailures = normalizeCounter(prev.consecutiveFailures);
  const previousErrorSignature = normalizeSignature(prev.repeatErrorSignature);
  const previousErrorCount = normalizeCounter(prev.repeatErrorCount);
  const explicitFailures = hasOwn(update, "consecutiveFailures")
    && Number.isInteger(update.consecutiveFailures)
    && update.consecutiveFailures >= 0
    ? update.consecutiveFailures
    : null;
  let consecutiveFailures = previousFailures;
  if (update.resetFailures === true) consecutiveFailures = 0;
  else if (explicitFailures !== null) consecutiveFailures = explicitFailures;
  else if (update.recordFailure === true) consecutiveFailures = previousFailures + 1;

  const cleared = update.resetFailures === true || explicitFailures === 0;
  let repeatErrorSignature = previousErrorSignature;
  let repeatErrorCount = previousErrorCount;
  const errorKey = ["errorSignature", "repeatErrorSignature", "failureSignature"].find((key) => hasOwn(update, key));
  if (cleared) {
    repeatErrorSignature = null;
    repeatErrorCount = 0;
  } else if (errorKey) {
    const incoming = normalizeSignature(update[errorKey]);
    if (incoming === null) {
      repeatErrorSignature = null;
      repeatErrorCount = 0;
    } else if (previousErrorSignature !== null && incoming === previousErrorSignature) {
      repeatErrorSignature = incoming;
      repeatErrorCount = previousErrorCount + 1;
    } else {
      repeatErrorSignature = incoming;
      repeatErrorCount = 1;
    }
  }

  let lastCheckpointSha = normalizeSignature(prev.lastCheckpointSha);
  if (hasOwn(update, "lastCheckpointSha")) lastCheckpointSha = normalizeSignature(update.lastCheckpointSha);

  const previousStateSignature = normalizeSignature(prev.lastStateSignature);
  const previousStateCount = normalizeCounter(prev.repeatStateCount);
  const previousHeadSha = normalizeSignature(prev.lastStateHeadSha);
  let lastStateSignature = previousStateSignature;
  let repeatStateCount = previousStateCount;
  let lastStateHeadSha = previousHeadSha;
  const hasIncomingStateSignature = hasOwn(update, "stateSignature") || hasOwn(update, "lastStateSignature");
  const rawIncomingStateSignature = hasOwn(update, "stateSignature") ? update.stateSignature : update.lastStateSignature;
  const hasIncomingHead = hasOwn(update, "currentHeadSha") || hasOwn(update, "headSha");
  const rawIncomingHead = hasOwn(update, "currentHeadSha") ? update.currentHeadSha : update.headSha;
  const incomingHeadSha = hasIncomingHead ? normalizeSignature(rawIncomingHead) : previousHeadSha;

  if (hasIncomingStateSignature) {
    const incomingSignature = normalizeSignature(rawIncomingStateSignature);
    if (incomingSignature === null) {
      lastStateSignature = null;
      repeatStateCount = 0;
      lastStateHeadSha = incomingHeadSha;
    } else {
      const sameSignature = previousStateSignature !== null && incomingSignature === previousStateSignature;
      const sameHead = previousHeadSha === incomingHeadSha;
      lastStateSignature = incomingSignature;
      lastStateHeadSha = incomingHeadSha;
      repeatStateCount = sameSignature && sameHead ? previousStateCount + 1 : 1;
    }
  } else if (hasIncomingHead) {
    lastStateHeadSha = incomingHeadSha;
    if (previousStateSignature !== null) {
      repeatStateCount = previousHeadSha === incomingHeadSha ? previousStateCount : 1;
    } else {
      repeatStateCount = 0;
    }
  }

  return {
    ...prev,
    consecutiveFailures,
    repeatErrorSignature,
    repeatErrorCount,
    lastCheckpointSha,
    lastStateSignature,
    repeatStateCount,
    lastStateHeadSha,
  };
}

test("P12 Lane B exports documented control-plane constants", () => {
  assert.equal(THRASH_STRIKE_LIMIT, 2);
  assert.equal(STATE_OSCILLATION_LIMIT, 2);
  assert.deepEqual([...STANDARD_GIT_HOOKS], ["pre-commit", "pre-push", "commit-msg"]);
  assert.equal(CHECKPOINT_SHA_RE.test("abc1234"), true);
  assert.equal(CHECKPOINT_SHA_RE.test("123456"), false);
  assert.equal(CHECKPOINT_SHA_RE.test("g1234567"), false);
  assert.equal(GIT_PROBE_TIMEOUT_MS, 4000);
  assert.equal(GIT_PROBE_MAX_BUFFER, 4 * 1024 * 1024);
});

test("P12 Lane B unknown config keys detect top-level, nested, and array-item typos with suggestions", () => {
  const rawConfig = {
    cockpit: "t3",
    maxOperaterWordsBytes: 15360,
    strictMode: true,
    t3: { mode: "mcp", maxActiveThread: 4 },
    hardcodeAudit: { enabled: true, include: ["src"], exclude: [], allowPatterns: [], enabeld: true },
    requirementBlockAudit: {
      enabled: true,
      failOnFindings: false,
      scanPaths: [],
      markers: ["BLOCKED"],
      markres: ["X"],
    },
    verifyHooks: [
      { name: "lint", command: "node", args: ["-v"], comd: "oops" },
      {
        name: "ok",
        command: "node",
        args: ["-v"],
        cwd: ".",
        timeoutMs: 1000,
        maxBuffer: 1024,
        required: true,
        enabled: true,
      },
    ],
    swarmRoles: [
      {
        id: "coordinator",
        kind: "coordinator",
        maxConcurrent: 1,
        readOnly: false,
        providerID: "generic",
        maxConcurrant: 2,
      },
    ],
    buildGateScripts: [{ command: "node", args: ["-v"], withSourceDirr: true }],
    cmakeGateScripts: [{ script: "gate.cmake", withSourceDir: true, withSourceDirr: false }],
    privacyAllow: [
      { file: "tests/a.mjs", pattern: "synthetic", kinds: ["github-token"], reason: "fixture", patern: "typo" },
    ],
  };

  const result = detectUnknownConfigKeys(rawConfig);
  assert.equal(result.ok, false);
  const byPath = Object.fromEntries(result.unknownKeys.map((entry) => [entry.path, entry]));
  assert.equal(byPath.maxOperaterWordsBytes?.key, "maxOperaterWordsBytes");
  assert.equal(byPath.maxOperaterWordsBytes?.suggestion, "maxOperatorWordsBytes");
  assert.ok(byPath.strictMode, "top-level strictMode typo must be reported");
  assert.equal(byPath["t3.maxActiveThread"]?.key, "maxActiveThread");
  assert.equal(byPath["verifyHooks[0].comd"]?.suggestion, "command");
  assert.ok(byPath["hardcodeAudit.enabeld"]);
  assert.ok(byPath["requirementBlockAudit.markres"]);
  assert.ok(byPath["swarmRoles[0].maxConcurrant"]);
  assert.ok(byPath["buildGateScripts[0].withSourceDirr"]);
  assert.ok(byPath["cmakeGateScripts[0].withSourceDirr"]);
  assert.ok(byPath["privacyAllow[0].patern"]);
  assert.equal(result.unknownKeys.some((entry) => entry.path.startsWith("verifyHooks[1]")), false);
  assert.equal(result.unknownKeys.some((entry) => entry.path === "swarmRoles[0].providerID"), false);

  assert.deepEqual(detectUnknownConfigKeys(DEFAULT_HARNESS_CONFIG), { ok: true, unknownKeys: [] });
  assert.deepEqual(detectUnknownConfigKeys({ buildGateScripts: [{ command: "node", args: ["-v"], withSourceDir: true }] }), { ok: true, unknownKeys: [] });
  assert.deepEqual(detectUnknownConfigKeys({ cmakeGateScripts: [{ script: "legacy.cmake", withSourceDir: false }] }), { ok: true, unknownKeys: [] });
  const actualRaw = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".agent-harness.json"), "utf8"));
  assert.deepEqual(detectUnknownConfigKeys(actualRaw), { ok: true, unknownKeys: [] });
  assert.equal(detectUnknownConfigKeys(null).ok, true);
  assert.equal(detectUnknownConfigKeys([]).ok, false);
});

test("P12 Lane B git hooks inspection detects none, enforced, optional hooks, and redacts paths", () => {
  const repo = createTempGitRepo("overwatch-p12-hooks-");
  try {
    const none = inspectGitHooksEnforcement(repo);
    assert.equal(none.ok, false);
    assert.equal(none.status, "none");
    assert.deepEqual(none.activeHooks, []);
    assert.deepEqual(none.nonExecutableHooks, []);
    assert.equal(canonicalPath(none.hooksDir), canonicalPath(path.join(repo, ".git", "hooks")));

    writeHook(none.hooksDir, "pre-commit.sample", "#!/bin/sh\n", { executable: true });
    assert.equal(inspectGitHooksEnforcement(repo).status, "none", ".sample hooks must be ignored");

    writeHook(none.hooksDir, "pre-commit");
    writeHook(none.hooksDir, "post-checkout");
    const enforced = inspectGitHooksEnforcement(repo);
    assert.equal(enforced.ok, true);
    assert.equal(enforced.status, "enforced");
    assert.deepEqual(enforced.activeHooks, ["pre-commit", "post-checkout"]);
    assert.deepEqual(enforced.nonExecutableHooks, []);

    const redacted = inspectGitHooksEnforcement(repo, { redactPaths: true });
    assert.equal(redacted.status, "enforced");
    for (const localPath of [repo, os.homedir(), os.tmpdir()]) {
      assert.equal(redacted.detail.includes(localPath), false);
      assert.equal(redacted.hooksDir.includes(localPath), false);
    }
    assert.match(redacted.hooksDir, /<hooks>/);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 Lane B git hooks inspection respects relative and absolute custom core.hooksPath", () => {
  const repo = createTempGitRepo("overwatch-p12-custom-hooks-");
  const absoluteHooks = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-abs-hooks-"));
  try {
    const relativeDir = path.join(repo, ".githooks");
    writeHook(relativeDir, "commit-msg");
    runGit(repo, ["config", "core.hooksPath", ".githooks"]);
    const relativeResult = inspectGitHooksEnforcement(repo);
    assert.equal(relativeResult.status, "enforced");
    assert.equal(canonicalPath(relativeResult.hooksDir), canonicalPath(relativeDir));
    assert.deepEqual(relativeResult.activeHooks, ["commit-msg"]);

    writeHook(absoluteHooks, "pre-push");
    runGit(repo, ["config", "core.hooksPath", absoluteHooks]);
    const absoluteResult = inspectGitHooksEnforcement(repo);
    assert.equal(absoluteResult.status, "enforced");
    assert.equal(canonicalPath(absoluteResult.hooksDir), canonicalPath(absoluteHooks));
    assert.deepEqual(absoluteResult.activeHooks, ["pre-push"]);
  } finally {
    fs.rmSync(absoluteHooks, RM_OPTS);
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 Lane B POSIX non-executable git hook reports non-executable", { skip: process.platform === "win32" }, () => {
  const repo = createTempGitRepo("overwatch-p12-nonexec-");
  try {
    const hooksDir = path.join(repo, ".git", "hooks");
    writeHook(hooksDir, "pre-commit", "#!/bin/sh\nexit 0\n", { executable: false });
    const result = inspectGitHooksEnforcement(repo);
    assert.equal(result.ok, false);
    assert.equal(result.status, "non-executable");
    assert.deepEqual(result.activeHooks, []);
    assert.deepEqual(result.nonExecutableHooks, ["pre-commit"]);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 Lane B Windows empty git hook reports non-executable", { skip: process.platform !== "win32" }, () => {
  const repo = createTempGitRepo("overwatch-p12-winempty-");
  try {
    const hooksDir = path.join(repo, ".git", "hooks");
    writeHook(hooksDir, "pre-commit", "", { executable: false });
    const result = inspectGitHooksEnforcement(repo);
    assert.equal(result.ok, false);
    assert.equal(result.status, "non-executable");
    assert.deepEqual(result.nonExecutableHooks, ["pre-commit"]);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 Lane B git hooks inspection resolves linked worktree common hooks directory", () => {
  const mainRepo = createTempGitRepo("overwatch-p12-main-");
  const linkedParent = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-linked-"));
  const linkedRepo = path.join(linkedParent, "worktree");
  try {
    runGit(mainRepo, ["worktree", "add", "-b", "linked-lane", linkedRepo]);
    assert.equal(fs.statSync(path.join(linkedRepo, ".git")).isFile(), true, "linked worktree .git must be a file");
    const commonHooksDir = path.join(mainRepo, ".git", "hooks");
    writeHook(commonHooksDir, "pre-commit");
    const result = inspectGitHooksEnforcement(linkedRepo);
    assert.equal(result.status, "enforced");
    assert.equal(canonicalPath(result.hooksDir), canonicalPath(commonHooksDir));
    assert.deepEqual(result.activeHooks, ["pre-commit"]);
  } finally {
    fs.rmSync(linkedParent, RM_OPTS);
    fs.rmSync(mainRepo, RM_OPTS);
  }
});

test("P12 Lane B control coverage summary separates hard gates from advisory prose and gates missing evidence", () => {
  const repo = createTempGitRepo("overwatch-p12-coverage-");
  try {
    const gaps = buildControlCoverageSummary({ repoRoot: repo });
    assert.equal(gaps.ok, false);
    const hardIds = gaps.hardEnforcedGates.map((gate) => gate.id);
    for (const expected of ["audit-guard", "privacy-scan", "unknown-config-key-validator", "atomic-locks", "mast-thrash-oscillation"]) {
      assert.ok(hardIds.includes(expected), `expected hard gate ${expected}`);
    }
    assert.equal(hardIds.includes("verify-hooks"), false);
    assert.equal(hardIds.includes("git-hooks"), false);
    const advisoryIds = gaps.advisoryMarkdownRules.map((rule) => rule.id);
    for (const expected of [
      "agents-md-prose",
      "skill-md-prose",
      "handoff-md-prose",
      "verify-hooks-unconfigured",
      "git-hooks-missing",
    ]) {
      assert.ok(advisoryIds.includes(expected), `expected advisory ${expected}`);
    }
    assert.equal(gaps.evidenceGate.ok, false);
    assert.equal(gaps.evidenceGate.code, "MISSING_VERIFICATION_EVIDENCE");
    assert.deepEqual(gaps.unverifiedClaims, ["MISSING_VERIFICATION_EVIDENCE"]);
    assert.ok(gaps.warnings.includes("MISSING_VERIFICATION_EVIDENCE"));

    const formattedGaps = formatControlCoverageSummary(gaps);
    assert.match(formattedGaps, /Hard-Enforced Gates/);
    assert.match(formattedGaps, /Advisory Markdown Rules/);
    assert.match(formattedGaps, /MISSING_VERIFICATION_EVIDENCE/);
    assert.equal(/[^\x00-\x7F]/.test(formattedGaps), false);

    const skipped = buildControlCoverageSummary({
      repoRoot: repo,
      verifySteps: [
        { name: "audit-guard", status: "SKIP" },
        { name: "hook:optional", status: "SKIP" },
      ],
    });
    assert.equal(skipped.evidenceGate.ok, false);
    assert.equal(skipped.evidenceGate.executableChecksRun, 0);
    assert.equal(skipped.evidenceGate.skippedChecks, 2);
    assert.match(formatControlCoverageSummary(skipped), /MISSING_VERIFICATION_EVIDENCE/);

    const passed = buildControlCoverageSummary({
      repoRoot: repo,
      verifySteps: [
        { name: "audit-guard", status: "PASS" },
        { name: "hook:optional", status: "SKIP" },
      ],
    });
    assert.equal(passed.evidenceGate.ok, true);
    assert.equal(passed.evidenceGate.executableChecksRun, 1);
    assert.deepEqual(passed.unverifiedClaims, []);
    assert.equal(passed.ok, true);

    const testFile = path.join(repo, "tests", "agentScripts.test.mjs");
    fs.mkdirSync(path.dirname(testFile), { recursive: true });
    fs.writeFileSync(testFile, "// synthetic evidence marker\n", "utf8");
    const withAgentScripts = buildControlCoverageSummary({ repoRoot: repo });
    assert.equal(withAgentScripts.evidenceGate.agentScriptsTestPresent, true);
    assert.equal(withAgentScripts.evidenceGate.ok, true);
    assert.equal(withAgentScripts.ok, true);
    fs.rmSync(testFile, { force: true });

    writeHook(path.join(repo, ".git", "hooks"), "pre-commit");
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ verifyHooks: [{ name: "unit", command: "node", args: ["-v"] }] }, null, 2)}\n`,
      "utf8",
    );
    const enforced = buildControlCoverageSummary({ repoRoot: repo });
    assert.equal(enforced.ok, true);
    assert.ok(enforced.hardEnforcedGates.some((gate) => gate.id === "verify-hooks" && gate.status === "ENFORCED"));
    assert.ok(enforced.hardEnforcedGates.some((gate) => gate.id === "git-hooks" && gate.status === "ENFORCED"));
    assert.equal(enforced.advisoryMarkdownRules.some((rule) => rule.id === "verify-hooks-unconfigured"), false);
    assert.equal(enforced.advisoryMarkdownRules.some((rule) => rule.id === "git-hooks-missing"), false);
    assert.equal(enforced.evidenceGate.ok, true);
    assert.equal(enforced.evidenceGate.verifyHooksEnabled, 1);

    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ strictMode: true }, null, 2)}\n`,
      "utf8",
    );
    const unknown = buildControlCoverageSummary({ repoRoot: repo });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.unknownConfigKeys.ok, false);
    assert.equal(unknown.unknownConfigKeys.unknownKeys[0].path, "strictMode");
    assert.ok(unknown.warnings.includes("UNKNOWN_CONFIG_KEYS"));
    assert.match(formatControlCoverageSummary(unknown), /Unknown Config Keys: FAIL/);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 Lane B legacy session state emits zero warnings and THRASH_TWO_STRIKE triggers at two strikes", () => {
  const legacyState = {
    startedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:05:00.000Z",
    runCount: 4,
    itemCount: 40,
    activeWorkers: 2,
    activeVerifiers: 1,
    workerIdleMin: { w1: 2 },
    backlogOpen: false,
    lastResearchAt: null,
    lastRotationAt: null,
    cronThreadRole: "dedicated-supervisor",
  };
  for (const state of [null, undefined, {}, legacyState]) {
    const result = evaluateThrashAndOscillation(state);
    assert.equal(result.ok, true);
    assert.deepEqual(result.warnings, []);
    assert.deepEqual(result.warningCodes, []);
  }

  assert.equal(evaluateThrashAndOscillation({ consecutiveFailures: 1 }).warningCodes.includes("THRASH_TWO_STRIKE"), false);
  const two = evaluateThrashAndOscillation({ consecutiveFailures: 2 });
  assert.equal(two.ok, false);
  assert.equal(two.warningCodes.includes("THRASH_TWO_STRIKE"), true);
  assert.match(two.warnings[0].guidance, /Stop blind retries; escalate or rollback to verified checkpoint/);
  const three = evaluateThrashAndOscillation({ consecutiveFailures: 3 });
  assert.equal(three.warnings.filter((warning) => warning.code === "THRASH_TWO_STRIKE").length, 1);

  assert.equal(
    evaluateThrashAndOscillation({ repeatErrorSignature: "ERR_42", repeatErrorCount: 1 }).warningCodes.includes("THRASH_TWO_STRIKE"),
    false,
  );
  assert.equal(
    evaluateThrashAndOscillation({ repeatErrorSignature: "ERR_42", repeatErrorCount: 2 }).warningCodes.includes("THRASH_TWO_STRIKE"),
    true,
  );
  assert.equal(
    evaluateThrashAndOscillation({ repeatErrorSignature: "", repeatErrorCount: 5 }).warningCodes.includes("THRASH_TWO_STRIKE"),
    false,
  );

  let state = computeNextThrashState({}, { recordFailure: true });
  assert.equal(state.consecutiveFailures, 1);
  assert.equal(evaluateThrashAndOscillation(state).ok, true);
  state = computeNextThrashState(state, { recordFailure: true });
  assert.equal(state.consecutiveFailures, 2);
  assert.equal(evaluateThrashAndOscillation(state).warningCodes.includes("THRASH_TWO_STRIKE"), true);
  const reset = computeNextThrashState(state, { resetFailures: true });
  assert.equal(reset.consecutiveFailures, 0);
  assert.equal(evaluateThrashAndOscillation(reset).ok, true);

  let errorState = computeNextThrashState({}, { errorSignature: "ERR_X" });
  assert.equal(errorState.repeatErrorCount, 1);
  errorState = computeNextThrashState(errorState, { errorSignature: "ERR_X" });
  assert.equal(errorState.repeatErrorCount, 2);
  assert.equal(evaluateThrashAndOscillation(errorState).warningCodes.includes("THRASH_TWO_STRIKE"), true);
  const newError = computeNextThrashState(errorState, { errorSignature: "ERR_Y" });
  assert.equal(newError.repeatErrorSignature, "ERR_Y");
  assert.equal(newError.repeatErrorCount, 1);
  assert.equal(evaluateThrashAndOscillation(newError).ok, true);
  const explicitZero = computeNextThrashState(errorState, { consecutiveFailures: 0 });
  assert.equal(explicitZero.consecutiveFailures, 0);
  assert.equal(explicitZero.repeatErrorCount, 0);
  assert.equal(explicitZero.repeatErrorSignature, null);
});

test("P12 Lane B checkpoint SHA validation resolves real commits and flags unresolved SHAs", () => {
  const repo = createTempGitRepo("overwatch-p12-checkpoint-");
  try {
    const head = runGit(repo, ["rev-parse", "HEAD"]).trim();
    assert.match(head, /^[0-9a-f]{40}$/);
    const full = verifyCheckpointSha(repo, head);
    assert.equal(full.ok, true);
    assert.equal(full.resolvedSha, head);
    assert.equal(full.reason, null);
    const short = verifyCheckpointSha(repo, head.slice(0, 7));
    assert.equal(short.ok, true);
    assert.equal(short.resolvedSha, head);

    const badFormat = verifyCheckpointSha(repo, "xyz");
    assert.equal(badFormat.ok, false);
    assert.match(badFormat.reason, /invalid-sha-format/);
    const bogus = `deadbeef${"0".repeat(32)}`;
    const unresolved = verifyCheckpointSha(repo, bogus);
    assert.equal(unresolved.ok, false);
    assert.match(unresolved.reason, /unresolved-commit/);

    assert.equal(evaluateThrashAndOscillation({ lastCheckpointSha: head }, { repoRoot: repo }).ok, true);
    assert.equal(
      evaluateThrashAndOscillation({ lastCheckpointSha: bogus }, { repoRoot: repo }).warningCodes.includes("CHECKPOINT_SHA_UNRESOLVED"),
      true,
    );
    assert.equal(
      evaluateThrashAndOscillation({ lastCheckpointSha: "not-a-sha" }, { repoRoot: repo }).warningCodes.includes("CHECKPOINT_SHA_UNRESOLVED"),
      true,
    );

    const injected = verifyCheckpointSha(repo, "abcdef1", { _resolveSha: () => "1".repeat(40) });
    assert.equal(injected.ok, true);
    assert.equal(injected.resolvedSha, "1".repeat(40));
    const injectedFailure = verifyCheckpointSha(repo, "abcdef1", {
      _resolveSha: () => {
        throw new Error("synthetic resolver failure");
      },
    });
    assert.equal(injectedFailure.ok, false);
    assert.match(injectedFailure.reason, /unresolved-commit/);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P12 Lane B state oscillation loop triggers on repeated signature without HEAD progress and clears on advance", () => {
  const one = evaluateThrashAndOscillation(
    { lastStateSignature: "sig-a", repeatStateCount: 1, lastStateHeadSha: "aaa1111" },
    { currentHeadSha: "aaa1111" },
  );
  assert.equal(one.ok, true);
  const loop = evaluateThrashAndOscillation(
    { lastStateSignature: "sig-a", repeatStateCount: 2, lastStateHeadSha: "aaa1111" },
    { currentHeadSha: "aaa1111" },
  );
  assert.equal(loop.ok, false);
  assert.equal(loop.warningCodes.includes("STATE_OSCILLATION_LOOP"), true);
  const advanced = evaluateThrashAndOscillation(
    { lastStateSignature: "sig-a", repeatStateCount: 2, lastStateHeadSha: "aaa1111" },
    { currentHeadSha: "bbb2222" },
  );
  assert.equal(advanced.ok, true, "advanced HEAD must clear oscillation warning");
  const emptySignature = evaluateThrashAndOscillation(
    { lastStateSignature: "", repeatStateCount: 5, lastStateHeadSha: "aaa1111" },
    { currentHeadSha: "aaa1111" },
  );
  assert.equal(emptySignature.ok, true);
  const missingHead = evaluateThrashAndOscillation(
    { lastStateSignature: "sig-a", repeatStateCount: 2 },
    { currentHeadSha: "bbb2222" },
  );
  assert.equal(missingHead.warningCodes.includes("STATE_OSCILLATION_LOOP"), true);

  let state = computeNextThrashState({}, { stateSignature: "sig-a", currentHeadSha: "aaa1111" });
  assert.equal(state.repeatStateCount, 1);
  assert.equal(state.lastStateHeadSha, "aaa1111");
  assert.equal(evaluateThrashAndOscillation(state, { currentHeadSha: "aaa1111" }).ok, true);
  state = computeNextThrashState(state, { stateSignature: "sig-a", currentHeadSha: "aaa1111" });
  assert.equal(state.repeatStateCount, 2);
  assert.equal(
    evaluateThrashAndOscillation(state, { currentHeadSha: "aaa1111" }).warningCodes.includes("STATE_OSCILLATION_LOOP"),
    true,
  );
  const advancedState = computeNextThrashState(state, { stateSignature: "sig-a", currentHeadSha: "bbb2222" });
  assert.equal(advancedState.repeatStateCount, 1);
  assert.equal(advancedState.lastStateHeadSha, "bbb2222");
  assert.equal(evaluateThrashAndOscillation(advancedState, { currentHeadSha: "bbb2222" }).ok, true);
  const changedState = computeNextThrashState(state, { stateSignature: "sig-b", currentHeadSha: "aaa1111" });
  assert.equal(changedState.repeatStateCount, 1);
  assert.equal(changedState.lastStateSignature, "sig-b");
  assert.equal(evaluateThrashAndOscillation(changedState, { currentHeadSha: "aaa1111" }).ok, true);
  const headOnlyAdvance = computeNextThrashState(state, { currentHeadSha: "ccc3333" });
  assert.equal(headOnlyAdvance.repeatStateCount, 1);
  assert.equal(headOnlyAdvance.lastStateHeadSha, "ccc3333");
  assert.equal(headOnlyAdvance.lastStateSignature, "sig-a");
});

test("P12 Lane B seeded property sequences preserve computeNextThrashState invariants", () => {
  const rng = createRng();
  assert.ok(SEQUENCE_COUNT >= 50);

  for (let sequence = 0; sequence < SEQUENCE_COUNT; sequence++) {
    let state = {
      runCount: sequence,
      marker: "keep",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    for (let step = 0; step < STEPS_PER_SEQUENCE; step++) {
      const update = {};
      const failureMode = rng.int(0, 5);
      if (failureMode === 0 || failureMode === 1) update.recordFailure = true;
      else if (failureMode === 2) update.resetFailures = true;
      else if (failureMode === 3) update.consecutiveFailures = rng.int(0, 4);
      if (rng.bool(0.55)) {
        const errorKey = rng.pick(["errorSignature", "repeatErrorSignature", "failureSignature"]);
        update[errorKey] = rng.pick(["ERR_A", "ERR_B", "ERR_C", "", null]);
      }
      if (rng.bool(0.25)) {
        update.lastCheckpointSha = rng.pick(["abcdef1", "1234567", "", null]);
      }
      if (rng.bool(0.65)) {
        const signatureKey = rng.pick(["stateSignature", "lastStateSignature"]);
        update[signatureKey] = rng.pick(["sig-A", "sig-B", "sig-C", "", null]);
      }
      if (rng.bool(0.65)) {
        const headKey = rng.pick(["currentHeadSha", "headSha"]);
        update[headKey] = rng.pick(["h1", "h2", "h3", null]);
      }

      const previousSnapshot = JSON.parse(JSON.stringify(state));
      const updateSnapshot = JSON.parse(JSON.stringify(update));
      const next = computeNextThrashState(state, update);
      assert.deepEqual(state, previousSnapshot, `previous state mutated at sequence ${sequence} step ${step}`);
      assert.deepEqual(update, updateSnapshot, `update mutated at sequence ${sequence} step ${step}`);
      assert.equal(next.runCount, sequence);
      assert.equal(next.marker, "keep");
      assert.equal(next.updatedAt, "2026-01-01T00:00:00.000Z");
      for (const counterKey of ["consecutiveFailures", "repeatErrorCount", "repeatStateCount"]) {
        assert.equal(
          Number.isInteger(next[counterKey]) && next[counterKey] >= 0,
          true,
          `${counterKey} must stay a non-negative integer (${sequence}/${step})`,
        );
      }
      const expected = expectedNextThrashState(previousSnapshot, updateSnapshot);
      assert.deepEqual(next, expected, `transition mismatch at sequence ${sequence} step ${step}`);
      state = next;
    }
  }

  let repeatedState = {};
  for (let index = 1; index <= 6; index++) {
    repeatedState = computeNextThrashState(repeatedState, { stateSignature: "sig-loop", currentHeadSha: "head-loop" });
    assert.equal(repeatedState.repeatStateCount, index);
  }
  assert.equal(
    computeNextThrashState(repeatedState, { stateSignature: "sig-loop", currentHeadSha: "head-next" }).repeatStateCount,
    1,
  );
  assert.equal(
    computeNextThrashState(repeatedState, { stateSignature: "sig-other", currentHeadSha: "head-loop" }).repeatStateCount,
    1,
  );

  let repeatedError = {};
  for (let index = 1; index <= 5; index++) {
    repeatedError = computeNextThrashState(repeatedError, { errorSignature: "ERR_LOOP" });
    assert.equal(repeatedError.repeatErrorCount, index);
    assert.equal(repeatedError.repeatErrorSignature, "ERR_LOOP");
  }
  const switchedError = computeNextThrashState(repeatedError, { errorSignature: "ERR_NEW" });
  assert.equal(switchedError.repeatErrorCount, 1);
  assert.equal(switchedError.repeatErrorSignature, "ERR_NEW");
});

test("P12 Lane B adversarial audit regressions (Findings 1-9)", () => {
  // Finding 1 & 2: non-hook files in core.hooksPath & non-git directories
  const repo = createTempGitRepo("overwatch-p12-adv-hooks-");
  const nonGitDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-nongit-"));
  const outsideFile = path.join(nonGitDir, "outside-config.json");
  fs.writeFileSync(outsideFile, JSON.stringify({ bogusLeakKey: true }), "utf8");
  try {
    const nonGitHooks = inspectGitHooksEnforcement(nonGitDir);
    assert.equal(nonGitHooks.ok, false);
    assert.equal(nonGitHooks.status, "none");
    assert.equal(nonGitHooks.hooksDir, null);

    const customHooksDir = path.join(repo, ".githooks");
    fs.mkdirSync(customHooksDir, { recursive: true });
    fs.writeFileSync(path.join(customHooksDir, "README.md"), "# Hooks documentation\n", "utf8");
    fs.writeFileSync(path.join(customHooksDir, "common.sh"), "#!/bin/sh\necho helper\n", "utf8");
    runGit(repo, ["config", "core.hooksPath", ".githooks"]);
    const docsOnlyHooks = inspectGitHooksEnforcement(repo);
    assert.equal(docsOnlyHooks.ok, false);
    assert.equal(docsOnlyHooks.status, "none");
    assert.deepEqual(docsOnlyHooks.activeHooks, []);
    assert.deepEqual(docsOnlyHooks.nonExecutableHooks, []);

    // Finding 7: drive-relative or absolute core.hooksPath redaction
    runGit(repo, ["config", "core.hooksPath", "/nonexistent-redaction-probe/hooks"]);
    const redactedHooks = inspectGitHooksEnforcement(repo, { redactPaths: true });
    assert.equal(redactedHooks.hooksDir, "<hooks>");
    assert.equal(redactedHooks.detail.includes("nonexistent-redaction-probe"), false);

    // Finding 4: SKIPPED verifyHooks must not count as enabled hard gate
    const skippedOnly = buildControlCoverageSummary({
      repoRoot: repo,
      verifyHooks: [{ name: "h1", status: "SKIPPED" }],
      agentScriptsTestPresent: false,
    });
    assert.equal(skippedOnly.ok, false);
    assert.equal(skippedOnly.evidenceGate.ok, false);
    assert.equal(skippedOnly.evidenceGate.verifyHooksEnabled, 0);
    assert.equal(skippedOnly.warnings.includes("MISSING_VERIFICATION_EVIDENCE"), true);
    assert.equal(skippedOnly.hardEnforcedGates.some((gate) => gate.id === "verify-hooks"), false);

    // Finding 5: non-object rawConfig & malformed on-disk config fail consistently without "FAIL (0)"
    const arrayConfig = buildControlCoverageSummary({
      repoRoot: repo,
      rawConfig: [],
      agentScriptsTestPresent: true,
    });
    assert.equal(arrayConfig.ok, false);
    assert.equal(arrayConfig.warnings.includes("INVALID_HARNESS_CONFIG"), true);
    const arrayFormatted = formatControlCoverageSummary(arrayConfig);
    assert.equal(arrayFormatted.includes("FAIL (0)"), false);
    assert.match(arrayFormatted, /FAIL \(invalid configuration/);

    fs.writeFileSync(path.join(repo, ".agent-harness.json"), "{ invalid json", "utf8");
    const invalidJson = buildControlCoverageSummary({ repoRoot: repo, agentScriptsTestPresent: true, redactPaths: true });
    assert.equal(invalidJson.ok, false);
    assert.equal(invalidJson.warnings.includes("INVALID_HARNESS_CONFIG"), true);
    assert.equal(formatControlCoverageSummary(invalidJson).includes("FAIL (0)"), false);
    fs.unlinkSync(path.join(repo, ".agent-harness.json"));

    // Finding 6: symlinked .agent-harness.json refused & configError redacted
    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsideFile, path.join(repo, ".agent-harness.json"));
      symlinkCreated = true;
    } catch {}
    if (symlinkCreated) {
      const symlinkSummary = buildControlCoverageSummary({ repoRoot: repo, agentScriptsTestPresent: true, redactPaths: true });
      assert.equal(symlinkSummary.ok, false);
      assert.equal(symlinkSummary.warnings.includes("INVALID_HARNESS_CONFIG"), true);
      assert.deepEqual(symlinkSummary.unknownConfigKeys.unknownKeys, []);
      assert.equal(symlinkSummary.configError.includes(repo), false);
    }

    // Finding 3: undefined properties in update bag must not wipe persisted fields or shadow aliases
    const persisted = {
      consecutiveFailures: 1,
      repeatErrorSignature: "ERR_KEEP",
      repeatErrorCount: 1,
      lastCheckpointSha: "abcdef1",
      lastStateSignature: "sig-keep",
      repeatStateCount: 2,
      lastStateHeadSha: "1234567",
    };
    const preserved = computeNextThrashState(persisted, {
      errorSignature: undefined,
      lastCheckpointSha: undefined,
      stateSignature: undefined,
      currentHeadSha: undefined,
    });
    assert.deepEqual(preserved, persisted);
    const aliasFallback = computeNextThrashState(persisted, {
      errorSignature: undefined,
      failureSignature: "ERR_KEEP",
    });
    assert.equal(aliasFallback.repeatErrorSignature, "ERR_KEEP");
    assert.equal(aliasFallback.repeatErrorCount, 2);

    // Finding 8: short 7-char vs full 40-char SHA matching for same commit
    const fullSha = runGit(repo, ["rev-parse", "HEAD"]).trim();
    const shortSha = fullSha.slice(0, 7);
    const sameCommitOsc = evaluateThrashAndOscillation(
      { lastStateSignature: "sig-same", repeatStateCount: 2, lastStateHeadSha: shortSha },
      { currentHeadSha: fullSha },
    );
    assert.equal(sameCommitOsc.ok, false);
    assert.equal(sameCommitOsc.warningCodes.includes("STATE_OSCILLATION_LOOP"), true);
    const steppedSameCommit = computeNextThrashState(
      { lastStateSignature: "sig-same", repeatStateCount: 1, lastStateHeadSha: shortSha },
      { stateSignature: "sig-same", currentHeadSha: fullSha },
    );
    assert.equal(steppedSameCommit.repeatStateCount, 2);

    // Finding 9: prototype keys, git flag injection, tree SHA, and null opts safety
    const protoCheck = detectUnknownConfigKeys(JSON.parse('{"__proto__":{"polluted":true},"toString":1,"constructor":2}'));
    assert.equal(protoCheck.ok, false);
    assert.equal(({}).polluted, undefined);
    assert.equal(verifyCheckpointSha(repo, "--all").ok, false);
    assert.equal(verifyCheckpointSha(repo, "--verify").ok, false);
    const treeSha = runGit(repo, ["rev-parse", "HEAD^{tree}"]).trim();
    assert.equal(verifyCheckpointSha(repo, treeSha).ok, false);
    assert.equal(verifyCheckpointSha(repo, fullSha, null).ok, true);
    assert.doesNotThrow(() => inspectGitHooksEnforcement(repo, null));
    assert.doesNotThrow(() => buildControlCoverageSummary(null));
    assert.doesNotThrow(() => evaluateThrashAndOscillation({ consecutiveFailures: 0 }, null));
  } finally {
    fs.rmSync(repo, RM_OPTS);
    fs.rmSync(nonGitDir, RM_OPTS);
  }
});

test("P12 Lane B source files stay pure 7-bit ASCII with LF endings and no trailing whitespace", () => {
  for (const rel of [
    "harness/tools/control-plane.mjs",
    "harness/tools/code-outline.mjs",
    "harness/tools/query-reqs.mjs",
  ]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure 7-bit ASCII`);
    assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
    assert.equal(text.startsWith("\uFEFF"), false, `${rel} must not carry a UTF-8 BOM`);
    assert.equal(text.endsWith("\n"), true, `${rel} must end with a trailing newline`);
    assert.equal(text.endsWith("\n\n"), false, `${rel} must not end with a blank line`);
    assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
  }
});
