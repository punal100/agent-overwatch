#!/usr/bin/env node
// Unified, versioned wakeup / doctor / verify / adoption CLI for Agent Overwatch (zero dependencies).
//
// One deterministic command replaces fragile inline shell one-liners across Windows,
// macOS, and Linux: T3 MCP-first status, disk headroom, git + worktree state, audit-guard,
// privacy-scan, manifest/managed-block verification, declarative verifyHooks, optional
// legacy probes, rclone lock state, Drive INDEX.md freshness, and safe init/adopt/upgrade flows.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  isMainModule,
  loadHarnessConfig,
  cleanGitEnv,
  validateHarnessConfig,
  DEFAULT_HARNESS_CONFIG,
  TOOL_FILES,
  resolveToolFilesForCockpit,
  readToolManifest,
  verifyManifestFiles,
  inspectManagedBlock,
  extractManagedBlock,
  reconcileManagedBlock,
  tokenPressure,
  HarnessConfigError,
} from "./harness-config.mjs";
import { auditDocs, auditDocsAsync, auditDiff, auditHardcodedValues, auditDiataxis, auditLivingDocs, auditPromptHygiene, auditDefaultOnWiring, auditRequirementBlocks, auditDuplicateSkillDirs, auditAgentsMdHygiene, auditSkillSpecs, runCustomAuditChecks } from "./audit-guard.mjs";
import {
  scanTrackedFilesForPrivacy,
  scanTrackedFilesForPrivacyAsync,
  scanTextForPrivacy,
  compilePrivacyAllow,
  isFindingAllowedByConfig,
  resolvePrivacyScanOptionsFromConfig,
  listTrackedFiles,
  walkRepoFiles,
  collectIdentityPatterns,
  HARD_ZERO_TOLERANCE_KINDS,
} from "./privacy-scan.mjs";
import {
  inspectSyncLock,
  resolveRcloneConfig,
  inspectLocalSyncReceipt,
  SYNC_RECEIPT_SCHEMA_VERSION,
  SYNC_RECEIPT_LEGACY_SCHEMA_CODE,
  SYNC_RECEIPT_SCHEMA_UNSUPPORTED_CODE,
} from "./drive-code-sync.mjs";
import { probeT3, compareT3Versions, T3_STATUS } from "./t3-ctl.mjs";
import {
  VALID_MODEL_TIERS,
  MODEL_CODES,
  resolveModelTier,
  resolveAllModelTiers,
  verifyModelDispatch,
  redactModelResult,
  checkLocalConfigPrivacy,
  parseModelSpec,
  lockModelTier,
} from "./model-resolver.mjs";
import { SKILLS_HELP } from "./skills-sync.mjs";
import { ARCHIVE_HELP, archiveLivingDoc } from "./living-doc-archive.mjs";
import {
  writeFileAtomicSync,
  runGitSync,
  killProcessTree,
  detectGitLockFiles,
  classifyWorktreeSafety,
  validateSafeRelativePath,
  validateSafePathSegment,
  BUILD_STAMP_REL,
  BUILD_STAMP_SCHEMA_VERSION,
  listTrackedInputFiles,
  computeInputTreeHash,
  writeBuildStamp,
  checkFreshArtifact,
} from "./fs-git-safety.mjs";

export {
  BUILD_STAMP_REL,
  BUILD_STAMP_SCHEMA_VERSION,
  listTrackedInputFiles,
  computeInputTreeHash,
  writeBuildStamp,
  checkFreshArtifact,
};
import {
  buildControlCoverageSummary,
  evaluateThrashAndOscillation,
  computeNextThrashState,
} from "./control-plane.mjs";
import {
  installEpipeHandler,
  OVERWATCH_REVERSE_INDEX,
  formatReverseIndex,
  getSubcommandHelp,
  formatUnknownCommandError,
  formatUnknownFlagError,
} from "./cli-ux.mjs";

const DEFAULT_ACTIVE_WINDOW_MIN = 5;
const DEFAULT_TOKEN_PRESSURE_YELLOW = 180000;
const DEFAULT_TOKEN_PRESSURE_RED = 220000;
const DEFAULT_AGENT_AGE_WARN_MIN = 150;
const DEFAULT_VERIFY_HOOK_TIMEOUT_MS = 120000;
const DEFAULT_SPAWN_MAX_BUFFER = 16 * 1024 * 1024;
const PROCESS_PROBE_MAX_BUFFER = 4 * 1024 * 1024;
const RCLONE_PROBE_TIMEOUT_MS = 5000;
const GIT_STATUS_TIMEOUT_MS = 15000;
const ANTIGRAVITY_PROBE_TIMEOUT_MS = 4000;
const DEFAULT_OPENCODE_CLI_TIMEOUT_MS = 60000;
const DEFAULT_OPENCODE_PROBE_TIMEOUT_MS = 4000;
const DEFAULT_PERMISSION_DWELL_MS = 20000;
const DEFAULT_T3_CLI_TIMEOUT_MS = 5000;
const DEFAULT_MIN_SYSTEM_FREE_GIB = 25;
const DEFAULT_DRIVE_INDEX_MAX_AGE_HOURS = 24;
const DEFAULT_DRIVE_MIDWAVE_LAG_WARN_HOURS = 6;
const RUNTIME_PROOF_FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
const SUCCESSOR_NOT_RUNNING_MESSAGE = "SUCCESSOR_NOT_RUNNING: confirm successor thread status is running via t3_thread_list before settle.";
const MAX_VIOLATION_CODE_LENGTH = 120;
const VIOLATION_ESCALATION_HINT = "dispatch a bounded cleanup worker (e.g. DRIVE_NON_MARKDOWN_DOC, CRON_ROTATION_DUE, stale research/).";
const MIN_QUIET_WINDOW_MIN = 30;
const MS_PER_MINUTE = 60000;
const MS_PER_HOUR = 3600000;
const EPOCH_MS_THRESHOLD = 1e12;
const SECONDS_TO_MS = 1000;
const SHORT_SHA_LENGTH = 7;
const PRIVATE_STATE_FILE_MODE = 0o600;
const MAX_DOCTOR_SAMPLE_ITEMS = 5;
const MAX_DOCTOR_SAMPLE_ERRORS = 3;
const MAX_AUDIT_FINDINGS_SHOWN = 10;
const OVERWATCH_COMMANDS = Object.freeze([
  "wakeup",
  "doctor",
  "status",
  "verify",
  "audit",
  "init",
  "adopt",
  "upgrade",
  "sync",
  "oc",
  "t3",
  "ag",
  "session-record",
  "prompt",
  "models",
  "skills",
  "archive",
  "fresh-artifact",
  "help",
]);
const OVERWATCH_KNOWN_FLAGS = Object.freeze([
  "--repo",
  "--target",
  "--json",
  "--no-color",
  "--strict",
  "--strict-diff",
  "--staged",
  "--stage",
  "--skip-hooks",
  "--skip-verify",
  "--include-legacy",
  "--cockpit",
  "--harness",
  "--dry-run",
  "--apply",
  "--force",
  "--yes",
  "--with-docs",
  "--no-docs",
  "--with-tests",
  "--no-tests",
  "--source",
  "--ag-home",
  "--index",
  "--index-max-age-h",
  "--yellow",
  "--red",
  "--age-warn-min",
  "--active-window-min",
  "--timeout-ms",
  "--min-free-gib",
  "--kind",
  "--brief-out",
  "--pointer",
  "--started-at",
  "--run-count",
  "--item-count",
  "--cron-runs",
  "--cron-items",
  "--active-workers",
  "--active-verifiers",
  "--worker-idle-min",
  "--backlog-open",
  "--compacted",
  "--queued-stale",
  "--successor-running",
  "--violation",
  "--last-research-at",
  "--last-rotation-at",
  "--cron-role",
  "--consecutive-failures",
  "--record-failure",
  "--reset-failures",
  "--error-signature",
  "--checkpoint-sha",
  "--state-signature",
  "--head-sha",
  "--reset",
  "--redact-paths",
  "--redact",
  "--tier",
  "--all",
  "--project-id",
  "--lock-tier",
  "--provider-override",
  "--unlock",
  "--local-config",
  "--global-config",
  "--t3-settings",
  "--verify",
  "--actual",
  "--actual-model",
  "--verify-model",
  "--dir",
  "--file",
  "--max-bytes",
  "--watermark-bytes",
  "--archive-dir",
  "--date",
  "--artifact",
  "--stamp",
  "--write",
  "--exclude",
  "--strict-mtime",
  "--help",
  "-h",
]);
const AUDIT_STAGES = new Set(["all", "privacy", "invariants", "hardcodes", "diataxis"]);
const AGENT_SCRIPTS_TEST_CANDIDATES = [
  "tests/agentScripts.test.mjs",
  "scripts/agent/agentScripts.test.mjs",
  "test/agentScripts.test.mjs",
  "agentScripts.test.mjs",
];
const CRON_AUDIT_FILES = Object.freeze([
  "AGENTS.md",
  "harness/templates/AGENTS.md",
  "harness/templates/AGENTS.t3.md",
  "_handoff/HANDOFF.md",
  "docs/how-to/t3-self-rotation-and-cron.md",
  "orchestrator/workflows/scheduled-wakeup.md",
  "orchestrator/skills/t3-code-agent/SKILL.md",
]);
const CRON_AUDIT_LINE_WINDOW = 1;
const CRON_NEGATIVE_FRAMING_RE = /\b(?:never|do\s+not|don't|dont|avoid|forbid(?:s|den)?|must\s+not|hijack(?:s|ed|ing)?|violation(?:s)?|anti-?pattern(?:s)?|prohibited|not\s+bound|instead\s+of|replac(?:e|ed|es|ing)|updated\s+from|legacy|deprecated)\b/i;
const FRESH_SESSION_TRUE_RE = /freshSession[`"']?\s*[:=]\s*[`"']?true\b/i;
const FRESH_SESSION_PAREN_TRUE_RE = /freshSession[`"']?\s*\(\s*[`"']?true[`"']?\s*\)/i;
const BIND_CURRENT_TRUE_RE = /bindToCurrentThread[`"']?\s*[:=]\s*[`"']?true\b/i;
const MAIN_ORCHESTRATOR_RE = /\bmain\s+orchestrator\b/i;
const EVERY_MS_LITERAL_RE = /everyMs[`"']?\s*[:=]\s*[`"']?(\d+)/gi;
export const BUILD_CACHE_DIR_ENV_VARS = Object.freeze(["SCCACHE_DIR", "GRADLE_USER_HOME", "CARGO_TARGET_DIR", "GOCACHE"]);
export const BUILD_CACHE_LAUNCHER_ENV_VARS = Object.freeze([
  "RUSTC_WRAPPER",
  "CMAKE_C_COMPILER_LAUNCHER",
  "CMAKE_CXX_COMPILER_LAUNCHER",
  "CMAKE_CUDA_COMPILER_LAUNCHER",
]);
const CMAKE_LAUNCHER_ENV_RE = /^CMAKE_[A-Z0-9_]+_COMPILER_LAUNCHER$/;
const CACHE_ENV_PROBE_TIMEOUT_MS = 5000;

function cleanChildTestEnv(baseEnv = process.env) {
  const env = {};
  for (const [key, value] of Object.entries(baseEnv || {})) {
    if (key.toUpperCase() === "NODE_TEST_CONTEXT") continue;
    env[key] = value;
  }
  return env;
}

function isRelativeEscape(rel) {
  return rel === ".." || rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || path.isAbsolute(rel);
}

export function isKillableChildProcess(child) {
  return Boolean(child && Number.isInteger(child.pid) && child.pid > 0 && child.exitCode === null && child.signalCode === null && !child.killed);
}

export function runExecFileAsync(bin, args, { cwd = process.cwd(), timeout = RCLONE_PROBE_TIMEOUT_MS, env, maxBuffer = DEFAULT_SPAWN_MAX_BUFFER, tracker = null } = {}) {
  return new Promise((resolve) => {
    let child = null;
    try {
      const execOpts = { cwd, encoding: "utf8", timeout, maxBuffer, windowsHide: true };
      if (env) execOpts.env = env;
      child = execFile(bin, args, execOpts, (error, stdout, stderr) => {
        if (tracker && child) tracker.delete(child);
        resolve({
          ok: !error,
          status: error ? (typeof error.code === "number" ? error.code : 1) : 0,
          stdout: String(stdout || ""),
          stderr: String(stderr || ""),
          error: error || null,
          timedOut: Boolean(error && (error.killed || error.code === "ETIMEDOUT")),
        });
      });
      if (tracker && isKillableChildProcess(child)) tracker.add(child);
    } catch (error) {
      if (tracker && child) tracker.delete(child);
      resolve({
        ok: false,
        status: 1,
        stdout: "",
        stderr: "",
        error,
        timedOut: Boolean(error && (error.killed || error.code === "ETIMEDOUT")),
      });
    }
  });
}

const DEFAULT_PROBE_RETRY_DELAY_MS = 50;
const MAX_PROBE_RETRIES = 5;

function defaultAsyncSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, Math.max(0, Number(ms) || 0));
  });
}

export async function runProbeWithRetry(
  probeFn,
  {
    retries = 1,
    isRetryable = (res) => Boolean(res && res.timedOut),
    sleepFn = defaultAsyncSleep,
    delayMs = DEFAULT_PROBE_RETRY_DELAY_MS,
  } = {},
) {
  if (typeof probeFn !== "function") {
    throw new TypeError("runProbeWithRetry requires a probeFn function.");
  }
  const boundedRetries = Number.isInteger(retries) && retries >= 0
    ? Math.min(retries, MAX_PROBE_RETRIES)
    : 1;
  const delay = Number.isFinite(Number(delayMs)) && Number(delayMs) >= 0
    ? Number(delayMs)
    : DEFAULT_PROBE_RETRY_DELAY_MS;
  const retryable = typeof isRetryable === "function" ? isRetryable : (res) => Boolean(res && res.timedOut);
  const sleep = typeof sleepFn === "function" ? sleepFn : defaultAsyncSleep;
  let lastResult = null;
  for (let attempt = 0; attempt <= boundedRetries; attempt++) {
    try {
      lastResult = await probeFn(attempt);
    } catch (error) {
      lastResult = {
        ok: false,
        status: 1,
        stdout: "",
        stderr: "",
        error,
        timedOut: Boolean(error && (error.killed || error.code === "ETIMEDOUT")),
      };
    }
    if (attempt >= boundedRetries || !retryable(lastResult)) return lastResult;
    if (delay > 0) await sleep(delay, attempt);
  }
  return lastResult;
}

function invokeProbeRunner(probeRunner, bin, args, options) {
  if (typeof probeRunner !== "function") return runExecFileAsync(bin, args, options);
  return Promise.resolve()
    .then(() => probeRunner(bin, args, options))
    .catch((error) => ({
      ok: false,
      status: 1,
      stdout: "",
      stderr: "",
      error,
      timedOut: Boolean(error && (error.killed || error.code === "ETIMEDOUT")),
    }));
}

async function probeGitVersion(repoRoot, tracker = null, probeRunner = null) {
  const result = await runProbeWithRetry(
    () => invokeProbeRunner(probeRunner, "git", ["--version"], {
      cwd: repoRoot,
      env: cleanGitEnv(),
      timeout: RCLONE_PROBE_TIMEOUT_MS,
      maxBuffer: DEFAULT_SPAWN_MAX_BUFFER,
      tracker,
    }),
    { retries: 1, delayMs: DEFAULT_PROBE_RETRY_DELAY_MS },
  );
  return result && result.ok ? String(result.stdout || "").trim() : null;
}

async function probeRcloneVersion(repoRoot, tracker = null, probeRunner = null) {
  return runProbeWithRetry(
    () => invokeProbeRunner(probeRunner, "rclone", ["version"], {
      cwd: repoRoot,
      timeout: RCLONE_PROBE_TIMEOUT_MS,
      tracker,
    }),
    { retries: 1, delayMs: DEFAULT_PROBE_RETRY_DELAY_MS },
  );
}

export async function cleanupTrackedProbes(tracker, probesPromise) {
  if (tracker) {
    for (const child of tracker) {
      if (!isKillableChildProcess(child)) continue;
      try {
        const res = killProcessTree(child.pid, { signal: "SIGTERM" });
        if (!res.ok) child.kill();
      } catch {
        try { child.kill(); } catch {}
      }
    }
    tracker.clear();
  }
  if (probesPromise) {
    await probesPromise.catch(() => {});
  }
}

async function runGitAsync(args, cwd, tracker = null) {
  const res = await runExecFileAsync("git", args, {
    cwd,
    env: cleanGitEnv(),
    timeout: RCLONE_PROBE_TIMEOUT_MS,
    maxBuffer: DEFAULT_SPAWN_MAX_BUFFER,
    tracker,
  });
  return res.ok ? res.stdout.trim() : null;
}

function hasGitDirAncestor(dir) {
  let current = path.resolve(dir);
  while (true) {
    if (fs.existsSync(path.join(current, ".git"))) return true;
    const parent = path.dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

async function gitReportAsync(repoRoot, tracker = null) {
  const res = await runExecFileAsync(
    "git",
    ["-c", "core.quotepath=false", "--no-optional-locks", "status", "--porcelain=v2", "--branch", "--untracked-files=all"],
    { cwd: repoRoot, env: cleanGitEnv(), timeout: GIT_STATUS_TIMEOUT_MS, maxBuffer: DEFAULT_SPAWN_MAX_BUFFER, tracker },
  );
  if (!res.ok) {
    if (res.timedOut || hasGitDirAncestor(repoRoot)) {
      return gitReport(repoRoot);
    }
    return { isRepo: false, branch: null, head: null, dirtyTracked: 0, untracked: 0, dirtyTotal: 0 };
  }
  let branch = null;
  let head = null;
  let dirtyTracked = 0;
  let untracked = 0;
  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line) continue;
    if (line.startsWith("# branch.oid ")) {
      const oid = line.slice(13).trim();
      head = oid && oid !== "(initial)" ? oid.slice(0, SHORT_SHA_LENGTH) : null;
    } else if (line.startsWith("# branch.head ")) {
      const name = line.slice(14).trim();
      branch = name === "(detached)" ? "HEAD" : (name || null);
    } else if (line.startsWith("? ")) {
      untracked++;
    } else if (line.startsWith("1 ") || line.startsWith("2 ") || line.startsWith("u ")) {
      dirtyTracked++;
    }
  }
  return {
    isRepo: true,
    branch,
    head,
    dirtyTracked,
    untracked,
    dirtyTotal: dirtyTracked + untracked,
  };
}

function runGit(args, cwd) {
  const res = runGitSync(args, { cwd, maxBuffer: DEFAULT_SPAWN_MAX_BUFFER });
  if (!res || res.error || res.status !== 0) return null;
  return String(res.stdout || "").trim();
}

async function tryImportSibling(fileName) {
  const siblingPath = path.join(path.dirname(fileURLToPath(import.meta.url)), fileName);
  if (!fs.existsSync(siblingPath)) return null;
  return import(pathToFileURL(siblingPath).href);
}

async function loadInstallerModule(sourceDir = null) {
  const candidates = [];
  if (sourceDir) {
    candidates.push(path.join(path.resolve(sourceDir), "installer", "install.mjs"));
  }
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  candidates.push(path.resolve(thisDir, "..", "..", "installer", "install.mjs"));
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return import(pathToFileURL(candidate).href);
    }
  }
  throw new Error(
    "Could not locate installer/install.mjs. Run init/adopt/upgrade from the agent-overwatch checkout or pass --source <agent-overwatch-dir>.",
  );
}

export function diskVolumeKey(targetPath) {
  const resolved = path.resolve(targetPath);
  if (process.platform === "win32") return path.parse(resolved).root.toLowerCase() || resolved.toLowerCase();
  try {
    return `dev:${fs.statSync(resolved).dev}`;
  } catch {
    return path.parse(resolved).root;
  }
}

export function resolveSystemRoot(repoRoot = process.cwd(), { platform = process.platform, env = process.env } = {}) {
  if (platform !== "win32") return "/";
  const drive = typeof env.SystemDrive === "string" && /^[A-Za-z]:$/.test(env.SystemDrive.trim())
    ? env.SystemDrive.trim()
    : path.parse(path.resolve(repoRoot)).root.replace(/[\\/]+$/, "");
  return drive ? `${drive}\\` : path.parse(path.resolve(repoRoot)).root;
}

export function resolveDiskTargets(repoRoot = process.cwd(), opts = {}) {
  return [resolveSystemRoot(repoRoot, opts), path.resolve(repoRoot)];
}

export function diskReport(targets, { minFreeGiB = DEFAULT_MIN_SYSTEM_FREE_GIB } = {}) {
  const seen = new Set();
  const rows = [];
  for (const target of targets) {
    if (!target) continue;
    const key = path.resolve(target);
    const volumeKey = diskVolumeKey(key);
    if (seen.has(volumeKey)) continue;
    seen.add(volumeKey);
    let freeGiB = null;
    try {
      const stat = fs.statfsSync(key);
      freeGiB = Number(((Number(stat.bavail) * Number(stat.bsize)) / 1024 ** 3).toFixed(2));
    } catch {}
    rows.push({
      path: key,
      freeGiB,
      low: freeGiB !== null && freeGiB < minFreeGiB,
    });
  }
  return { floorGiB: minFreeGiB, rows };
}

export function gitReport(repoRoot) {
  const inside = runGit(["rev-parse", "--is-inside-work-tree"], repoRoot);
  const isRepo = inside === "true";
  const branch = isRepo
    ? (runGit(["symbolic-ref", "--short", "HEAD"], repoRoot) || runGit(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot))
    : null;
  const head = isRepo ? runGit(["rev-parse", "--short", "HEAD"], repoRoot) : null;
  const status = isRepo ? runGit(["--no-optional-locks", "status", "--porcelain", "--untracked-files=all"], repoRoot) : null;
  const lines = status ? status.split(/\r?\n/).filter(Boolean) : [];
  return {
    isRepo,
    branch,
    head,
    dirtyTracked: lines.filter((line) => !line.startsWith("??")).length,
    untracked: lines.filter((line) => line.startsWith("??")).length,
    dirtyTotal: lines.length,
  };
}

function resolveDefaultBranch(repoRoot) {
  const remoteHead = runGit(["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], repoRoot);
  if (remoteHead) return remoteHead.replace(/^origin\//, "");
  for (const candidate of ["main", "master"]) {
    if (runGit(["rev-parse", "--verify", candidate], repoRoot)) return candidate;
  }
  return null;
}

export function worktreeReport(repoRoot) {
  const raw = runGit(["worktree", "list", "--porcelain"], repoRoot);
  if (!raw) return { worktrees: [], baseBranch: null };
  const baseBranch = resolveDefaultBranch(repoRoot);
  const mergedBranches = new Set();
  if (baseBranch) {
    const merged = runGit(["branch", "--merged", baseBranch], repoRoot) || "";
    for (const line of merged.split(/\r?\n/)) {
      const name = line.replace(/^[*+]?\s*/, "").trim();
      if (name) mergedBranches.add(name);
    }
  }
  const worktrees = [];
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("worktree ")) {
      current = {
        path: line.slice(9).trim(),
        head: null,
        branch: null,
        detached: false,
        bare: false,
        locked: false,
        prunable: false,
        prunableReason: null,
        missingPath: false,
        main: worktrees.length === 0,
      };
      worktrees.push(current);
    } else if (!current) {
      continue;
    } else if (line.startsWith("HEAD ")) current.head = line.slice(5).trim();
    else if (line.startsWith("branch ")) current.branch = line.slice(7).trim().replace(/^refs\/heads\//, "");
    else if (line === "detached") current.detached = true;
    else if (line === "bare") current.bare = true;
    else if (line.startsWith("locked")) current.locked = true;
    else if (line === "prunable" || line.startsWith("prunable ")) {
      current.prunable = true;
      current.prunableReason = line.slice("prunable".length).trim() || "prunable";
    }
  }
  for (const wt of worktrees) {
    wt.missingPath = !wt.bare && !fs.existsSync(wt.path);
    wt.merged = Boolean(wt.branch && mergedBranches.has(wt.branch));
    wt.superseded = false;
    if (wt.missingPath) {
      // Never spawn `git -C <missing>` probes: a deleted worktree directory is already
      // classified from the `prunable` porcelain entry and the filesystem check.
      wt.dirtyTracked = 0;
      wt.untracked = 0;
      wt.uniqueCommits = null;
      wt.evidence = "missing";
    } else {
      const status = runGit(["-C", wt.path, "--no-optional-locks", "status", "--porcelain", "--untracked-files=all"]);
      if (status === null) {
        wt.dirtyTracked = 0;
        wt.untracked = 0;
        wt.clean = false;
      } else {
        const lines = status.split(/\r?\n/).filter(Boolean);
        wt.dirtyTracked = lines.filter((line) => !line.startsWith("??")).length;
        wt.untracked = lines.filter((line) => line.startsWith("??")).length;
      }
      if (baseBranch && wt.branch && wt.branch !== baseBranch) {
        const cherry = runGit(["cherry", baseBranch, wt.branch], wt.path);
        if (cherry !== null) {
          const unique = cherry.split(/\r?\n/).filter((line) => line.startsWith("+")).length;
          wt.uniqueCommits = unique;
          wt.superseded = unique === 0;
          wt.evidence = wt.merged ? "ancestor" : unique === 0 ? "patch-id-equivalent" : "active";
        }
      }
    }
    const safety = classifyWorktreeSafety(wt);
    wt.safetyCategory = safety.category;
    wt.removable =
      safety.removable &&
      !wt.main &&
      !wt.bare &&
      !wt.locked &&
      !wt.prunable &&
      !wt.missingPath &&
      wt.dirtyTracked === 0 &&
      wt.untracked === 0 &&
      wt.superseded;
  }
  return { baseBranch, worktrees };
}

function findArtifact(rootDir, fileName, maxDepth = 6) {
  if (!rootDir) return null;
  const direct = path.join(rootDir, fileName);
  try {
    if (fs.statSync(direct).isFile()) return direct;
  } catch {}
  let found = null;
  function walk(dir, depth) {
    if (found || depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found) return;
      const full = path.join(dir, entry.name);
      if (entry.isFile() && entry.name === fileName) {
        found = full;
        return;
      }
      if (entry.isDirectory() && !entry.name.startsWith(".")) walk(full, depth + 1);
    }
  }
  walk(rootDir, 0);
  return found;
}

export function resolveAntigravityHome({ agHome = null, env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  const candidates = [];
  if (agHome) candidates.push(agHome);
  if (env.AGENT_OVERWATCH_AG_HOME) candidates.push(env.AGENT_OVERWATCH_AG_HOME);
  if (platform === "win32") {
    if (env.APPDATA) candidates.push(path.join(env.APPDATA, "Antigravity"));
    if (env.LOCALAPPDATA) candidates.push(path.join(env.LOCALAPPDATA, "Antigravity"));
    candidates.push(path.join(home, ".antigravity"));
  } else if (platform === "darwin") {
    candidates.push(path.join(home, "Library", "Application Support", "Antigravity"));
    candidates.push(path.join(home, ".antigravity"));
  } else {
    if (env.XDG_CONFIG_HOME) candidates.push(path.join(env.XDG_CONFIG_HOME, "Antigravity"));
    candidates.push(path.join(home, ".config", "Antigravity"));
    candidates.push(path.join(home, ".antigravity"));
  }
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) return candidate;
    } catch {}
  }
  return null;
}

export function parseTranscriptTail(transcriptPath, { tailBytes = 512 * 1024 } = {}) {
  if (!transcriptPath) return { records: 0, childActive: false, notFullyIdle: null, tokens: null, lastEventMs: null };
  let stat;
  try {
    stat = fs.statSync(transcriptPath);
  } catch {
    return { records: 0, childActive: false, notFullyIdle: null, tokens: null, lastEventMs: null };
  }
  const start = Math.max(0, stat.size - tailBytes);
  let chunk = "";
  try {
    const fd = fs.openSync(transcriptPath, "r");
    try {
      const buffer = Buffer.alloc(stat.size - start);
      fs.readSync(fd, buffer, 0, buffer.length, start);
      chunk = buffer.toString("utf8");
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return { records: 0, childActive: false, notFullyIdle: null, tokens: null, lastEventMs: stat.mtimeMs };
  }
  const lines = chunk.split(/\r?\n/).filter((line) => line.trim().startsWith("{"));
  let childActive = false;
  let notFullyIdle = null;
  let tokens = null;
  let lastEventMs = 0;
  const activeStates = new Set(["running", "active", "streaming", "working", "in_progress"]);
  for (const line of lines) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (record.not_fully_idle !== undefined) {
      notFullyIdle = Number(record.not_fully_idle) === 1 || record.not_fully_idle === true;
    } else if (record.notFullyIdle !== undefined) {
      notFullyIdle = Number(record.notFullyIdle) === 1 || record.notFullyIdle === true;
    }
    const state = String(record.status || record.state || "").toLowerCase();
    const isChild = Boolean(record.parentID || record.parentId || record.parent_id);
    if (isChild && activeStates.has(state)) childActive = true;
    const candidates = [
      record.tokens,
      record.totalTokens,
      record.tokenCount,
      record.contextTokens,
      record.usage && (record.usage.total_tokens || record.usage.totalTokens),
    ];
    for (const value of candidates) {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) tokens = n;
    }
    for (const key of ["timestamp", "ts", "time"]) {
      const value = record[key];
      const parsed = typeof value === "number" ? value : Date.parse(String(value || ""));
      if (Number.isFinite(parsed) && parsed > 0) {
        const ms = parsed < EPOCH_MS_THRESHOLD ? parsed * SECONDS_TO_MS : parsed;
        if (ms > lastEventMs) lastEventMs = ms;
      }
    }
  }
  return { records: lines.length, childActive, notFullyIdle, tokens, lastEventMs: lastEventMs || null };
}

export async function readNotFullyIdleFromDb(dbPath, { timeoutMs = ANTIGRAVITY_PROBE_TIMEOUT_MS } = {}) {
  if (!dbPath) return { value: null, driver: null, table: null };
  try {
    const sqlite = await import("node:sqlite");
    if (sqlite && sqlite.DatabaseSync) {
      const db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
      try {
        const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
        for (const row of tables) {
          const name = String((row && row.name) || "");
          if (!/^[A-Za-z0-9_]+$/.test(name)) continue;
          const columns = db.prepare(`PRAGMA table_info("${name}")`).all();
          const has = columns.some((column) => String((column && column.name) || "").toLowerCase() === "not_fully_idle");
          if (!has) continue;
          const last = db.prepare(`SELECT not_fully_idle AS v FROM "${name}" ORDER BY rowid DESC LIMIT 1`).get();
          return { value: Number(last && last.v) === 1, driver: "node:sqlite", table: name };
        }
      } finally {
        try { db.close(); } catch {}
      }
    }
  } catch {}

  try {
    const listTables = spawnSync("sqlite3", ["-readonly", "-json", dbPath, "SELECT name FROM sqlite_master WHERE type='table'"], {
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: PROCESS_PROBE_MAX_BUFFER,
      shell: false,
      windowsHide: true,
    });
    if (listTables.status === 0 && listTables.stdout) {
      const tables = JSON.parse(listTables.stdout);
      for (const row of tables) {
        const name = String((row && row.name) || "");
        if (!/^[A-Za-z0-9_]+$/.test(name)) continue;
        const info = spawnSync("sqlite3", ["-readonly", "-json", dbPath, `PRAGMA table_info("${name}")`], {
          encoding: "utf8",
          timeout: timeoutMs,
          maxBuffer: PROCESS_PROBE_MAX_BUFFER,
          shell: false,
          windowsHide: true,
        });
        if (info.status !== 0 || !info.stdout) continue;
        const columns = JSON.parse(info.stdout);
        const has = columns.some((column) => String((column && column.name) || "").toLowerCase() === "not_fully_idle");
        if (!has) continue;
        const last = spawnSync("sqlite3", ["-readonly", "-json", dbPath, `SELECT not_fully_idle AS v FROM "${name}" ORDER BY rowid DESC LIMIT 1`], {
          encoding: "utf8",
          timeout: timeoutMs,
          maxBuffer: PROCESS_PROBE_MAX_BUFFER,
          shell: false,
          windowsHide: true,
        });
        if (last.status !== 0 || !last.stdout) continue;
        const rows = JSON.parse(last.stdout);
        return { value: Number(rows[0] && rows[0].v) === 1, driver: "sqlite3", table: name };
      }
    }
  } catch {}
  return { value: null, driver: null, table: null };
}

export function isAntigravityRunning(platform = process.platform) {
  try {
    if (platform === "win32") {
      const res = spawnSync("tasklist", ["/FI", "IMAGENAME eq Antigravity.exe", "/NH"], {
        encoding: "utf8",
        timeout: ANTIGRAVITY_PROBE_TIMEOUT_MS,
        maxBuffer: PROCESS_PROBE_MAX_BUFFER,
        shell: false,
        windowsHide: true,
      });
      if (res.error || res.status !== 0) return null;
      return /Antigravity\.exe/i.test(res.stdout || "");
    }
    const res = spawnSync("pgrep", ["-fl", "Antigravity"], {
      encoding: "utf8",
      timeout: ANTIGRAVITY_PROBE_TIMEOUT_MS,
      maxBuffer: PROCESS_PROBE_MAX_BUFFER,
      shell: false,
      windowsHide: true,
    });
    if (res.error) return null;
    if (res.status === 0) return true;
    if (res.status === 1) return false;
    return null;
  } catch {
    return null;
  }
}

export async function inspectAntigravity({
  agHome = null,
  nowMs = Date.now(),
  activeWindowMin = DEFAULT_ACTIVE_WINDOW_MIN,
  yellow = DEFAULT_TOKEN_PRESSURE_YELLOW,
  red = DEFAULT_TOKEN_PRESSURE_RED,
  ageWarnMin = DEFAULT_AGENT_AGE_WARN_MIN,
} = {}) {
  const home = resolveAntigravityHome({ agHome });
  if (!home) {
    return { status: "UNKNOWN", reason: "no-antigravity-data-dir", home: null, active: null };
  }
  const dbPath = findArtifact(home, "conversation_summaries.db");
  const transcriptPath = findArtifact(home, "transcript.jsonl");
  if (!dbPath && !transcriptPath) {
    return { status: "UNKNOWN", reason: "no-antigravity-artifacts", home, active: null };
  }
  const quietMinutes = Math.max(MIN_QUIET_WINDOW_MIN, Number(activeWindowMin) || DEFAULT_ACTIVE_WINDOW_MIN);
  const windowMs = quietMinutes * MS_PER_MINUTE;
  const mtimes = [];
  for (const candidate of [dbPath, transcriptPath]) {
    if (!candidate) continue;
    try {
      mtimes.push(fs.statSync(candidate).mtimeMs);
    } catch {}
  }
  const recentWrite = mtimes.some((ms) => nowMs - ms <= windowMs);
  const transcript = parseTranscriptTail(transcriptPath);
  const dbIdle = await readNotFullyIdleFromDb(dbPath, { timeoutMs: ANTIGRAVITY_PROBE_TIMEOUT_MS });
  const notFullyIdle = transcript.notFullyIdle === true || dbIdle.value === true;
  const childActive = transcript.childActive;
  const parentActive = recentWrite;
  const active = Boolean(parentActive || notFullyIdle || childActive || recentWrite);
  const unknown = transcript.records === 0 && dbIdle.value === null && transcript.notFullyIdle === null && !recentWrite;
  const processRunning = isAntigravityRunning();
  const status = unknown ? "UNKNOWN" : active ? "ACTIVE" : (processRunning === false ? "STOPPED" : "IDLE");
  const tokens = Number.isFinite(transcript.tokens) ? transcript.tokens : null;
  const lastWriteMs = mtimes.length > 0 ? Math.max(...mtimes) : null;
  const lastWriteMinutes = lastWriteMs === null ? null : Math.round((nowMs - lastWriteMs) / MS_PER_MINUTE);
  return {
    status,
    active,
    home,
    dbPath,
    transcriptPath,
    dbDriver: dbIdle.driver,
    quietMinutes,
    processRunning,
    composite: { parentActive, notFullyIdle, childActive, recentWrite },
    lastWriteMinutes,
    tokens,
    pressure: tokenPressure(tokens, { yellow, red }),
    ageWarning: Boolean(active && lastWriteMinutes !== null && lastWriteMinutes >= ageWarnMin),
    ageWarnMin,
  };
}

export function driveIndexReport({ indexPath = null, maxAgeHours = DEFAULT_DRIVE_INDEX_MAX_AGE_HOURS, nowMs = Date.now() } = {}) {
  if (!indexPath) return { present: false, stale: null, path: null };
  try {
    const stat = fs.statSync(indexPath);
    const mtimeAgeHours = Number(((nowMs - stat.mtimeMs) / MS_PER_HOUR).toFixed(2));
    let declared = null;
    let declaredAgeHours = null;
    try {
      const text = fs.readFileSync(indexPath, "utf8");
      const match = text.match(/last\s+updated[^\n]*?(\d{4}-\d{2}-\d{2}[T ][0-9:.]+Z?)/i);
      if (match) {
        declared = match[1];
        const parsed = Date.parse(match[1]);
        if (Number.isFinite(parsed)) declaredAgeHours = Number(((nowMs - parsed) / MS_PER_HOUR).toFixed(2));
      }
    } catch {}
    const ageHours = declaredAgeHours !== null ? Math.max(mtimeAgeHours, declaredAgeHours) : mtimeAgeHours;
    return {
      present: true,
      path: indexPath,
      ageHours,
      mtimeAgeHours,
      stale: ageHours > maxAgeHours,
      maxAgeHours,
      declaredUpdatedAt: declared,
      declaredAgeHours,
    };
  } catch {
    return { present: false, path: indexPath, stale: null };
  }
}

const HEX_SHA_RE = /^[0-9a-f]{7,40}$/i;

function sameHexSha(left, right) {
  if (left === right) return true;
  if (typeof left !== "string" || typeof right !== "string") return false;
  if (HEX_SHA_RE.test(left) && HEX_SHA_RE.test(right)) {
    const a = left.toLowerCase();
    const b = right.toLowerCase();
    return a.startsWith(b) || b.startsWith(a);
  }
  return false;
}

function buildDriveReceiptReport(repoRoot, {
  git = null,
  maxAgeHours = DEFAULT_DRIVE_INDEX_MAX_AGE_HOURS,
  midwaveLagWarnHours = DEFAULT_DRIVE_MIDWAVE_LAG_WARN_HOURS,
  nowMs = Date.now(),
} = {}) {
  const empty = {
    present: false,
    stale: null,
    reason: null,
    schemaVersion: null,
    legacySchema: false,
    head: null,
    syncedAt: null,
    ageHours: null,
    dirty: null,
    mode: null,
    files: null,
    manifestSha256: null,
  };
  const inspected = inspectLocalSyncReceipt(repoRoot);
  if (!inspected.present) {
    return { report: { ...empty, reason: "missing" }, warnings: [] };
  }
  if (!inspected.readable || !inspected.receipt) {
    if (inspected.error === "unsupported-schema") {
      return {
        report: { ...empty, present: true, stale: true, reason: "unsupported-schema" },
        warnings: [SYNC_RECEIPT_SCHEMA_UNSUPPORTED_CODE],
      };
    }
    return { report: { ...empty, reason: "unreadable" }, warnings: [] };
  }
  const raw = inspected.receipt;
  const syncedAt = typeof raw.syncedAt === "string" ? raw.syncedAt : null;
  const parsedMs = syncedAt ? Date.parse(syncedAt) : NaN;
  const ageHours = Number.isFinite(parsedMs) ? Number(((nowMs - parsedMs) / MS_PER_HOUR).toFixed(2)) : null;
  const reasons = [];
  const warnings = [];
  if (inspected.legacy === true) {
    warnings.push(SYNC_RECEIPT_LEGACY_SCHEMA_CODE);
  }
  const lagWarnHours = Number.isFinite(midwaveLagWarnHours) && midwaveLagWarnHours > 0
    ? midwaveLagWarnHours
    : DEFAULT_DRIVE_MIDWAVE_LAG_WARN_HOURS;
  if (git && git.head && raw.head && !sameHexSha(raw.head, git.head)) {
    const inMidwaveWindow = ageHours !== null && ageHours < lagWarnHours && raw.dirty === false;
    if (inMidwaveWindow) {
      warnings.push("DRIVE_CODE_MIDWAVE_LAG");
    } else {
      reasons.push("head-mismatch");
      warnings.push("DRIVE_CODE_STALE_HEAD");
    }
  }
  if (ageHours !== null && Number.isFinite(maxAgeHours) && ageHours >= maxAgeHours) {
    reasons.push("receipt-age");
    warnings.push("DRIVE_CODE_RECEIPT_STALE");
  }
  if (raw.dirty === true) {
    warnings.push("DRIVE_CODE_DIRTY_SYNC");
  }
  const report = {
    present: true,
    stale: reasons.length > 0,
    reason: reasons.length > 0 ? reasons.join("+") : null,
    schemaVersion: SYNC_RECEIPT_SCHEMA_VERSION,
    legacySchema: inspected.legacy === true,
    head: raw.head ? String(raw.head) : null,
    syncedAt,
    ageHours,
    dirty: raw.dirty === true,
    mode: raw.mode ? String(raw.mode) : null,
    files: raw.files !== null && raw.files !== "" && Number.isFinite(Number(raw.files)) ? Number(raw.files) : null,
    manifestSha256: raw.manifestSha256 ? String(raw.manifestSha256) : null,
  };
  return { report, warnings };
}

function findDriveIndex(repoRoot, explicit) {
  if (explicit) return path.resolve(explicit);
  const envValue = process.env.OVERWATCH_DRIVE_INDEX;
  if (envValue) return path.resolve(envValue);
  for (const candidate of ["INDEX.md", "INDEX.json", path.join("_handoff", "INDEX.md"), path.join("_handoff", "drive-INDEX.md")]) {
    const full = path.join(repoRoot, candidate);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceAllTarget(text, target, replacement) {
  if (!target) return text;
  if (process.platform === "win32") {
    const variants = new Set([target, target.replace(/\\/g, "/"), target.replace(/\//g, "\\")]);
    let next = text;
    for (const variant of variants) {
      if (!variant) continue;
      next = next.replace(new RegExp(escapeRegex(variant), "gi"), replacement);
    }
    return next;
  }
  return text.split(target).join(replacement);
}

export function buildRedactor(repoRoot) {
  let username = null;
  try {
    username = os.userInfo().username || null;
  } catch {
    username = process.env.USERNAME || process.env.USER || null;
  }
  return {
    repoRoot: repoRoot ? path.resolve(repoRoot) : null,
    home: os.homedir(),
    username,
    tmpDir: os.tmpdir(),
  };
}

export function redactValue(value, { repoRoot = null, home = os.homedir(), username = null, tmpDir = os.tmpdir() } = {}) {
  const opts = { repoRoot, home, username, tmpDir };
  if (typeof value === "string") {
    let text = value;
    const pathTargets = [
      repoRoot ? { target: repoRoot, replacement: "<repo>" } : null,
      tmpDir ? { target: tmpDir, replacement: "<tmp>" } : null,
      home ? { target: home, replacement: "<home>" } : null,
    ]
      .filter(Boolean)
      .sort((a, b) => b.target.length - a.target.length);
    for (const item of pathTargets) {
      text = replaceAllTarget(text, item.target, item.replacement);
    }
    if (username && username.length >= 3) {
      if (username.length <= 4) {
        text = text.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRegex(username)}(?![A-Za-z0-9_])`, "gi"), "<user>");
      } else {
        text = replaceAllTarget(text, username, "<user>");
      }
    }
    return text;
  }
  if (Array.isArray(value)) return value.map((item) => redactValue(item, opts));
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = redactValue(item, opts);
    return out;
  }
  return value;
}

function buildMcpT3Report(worktrees, mode = "mcp") {
  return {
    status: T3_STATUS.MCP,
    mode,
    healthy: true,
    orchestratedBy: "mcp",
    bin: null,
    version: null,
    reachable: true,
    projectId: null,
    threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
    worktrees: (worktrees && Array.isArray(worktrees.worktrees) ? worktrees.worktrees : []).map((wt) => ({
      path: wt.path,
      branch: wt.branch,
      main: wt.main,
      threadIds: [],
    })),
    reason: null,
  };
}

export const SESSION_STATE_REL = ".cache/overwatch-session.json";
const SESSION_STATE_DIR = ".cache";
const SESSION_STATE_FILE = "overwatch-session.json";
const SESSION_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SESSION_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const SESSION_INT_RE = /^\d+$/;
const SESSION_DECIMAL_RE = /^(?:\d+|\d+\.\d+)$/;
export const CRON_THREAD_ROLES = Object.freeze(["dedicated-supervisor", "main-orchestrator", "none"]);
export const DEFAULT_T3_CRON_INTERVAL_MIN = 15;
export const DEFAULT_T3_CRON_INTERVAL_MS = DEFAULT_T3_CRON_INTERVAL_MIN * MS_PER_MINUTE;
export const DEFAULT_SESSION_THRESHOLDS = Object.freeze({
  agentAgeWarnMin: 150,
  sessionRotationMaxItems: 800,
  sessionRotationMaxRuns: 30,
  maxCronRuns: 100,
  maxCronItems: 1500,
  workerStallWarnMin: 25,
  researchStaleWarnMin: 90,
  minParallelWorkers: 2,
});

export class SessionRecordError extends Error {
  constructor(code, message, { exitCode = 1 } = {}) {
    super(message);
    this.name = "SessionRecordError";
    this.code = code;
    this.exitCode = exitCode;
  }
}

export function sessionStatePath(repoRoot = process.cwd()) {
  return path.join(path.resolve(repoRoot), SESSION_STATE_DIR, SESSION_STATE_FILE);
}

function sessionThreshold(cfg, key) {
  const raw = cfg && typeof cfg === "object" ? cfg[key] : undefined;
  const value = raw === undefined || raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : DEFAULT_SESSION_THRESHOLDS[key];
}

function sessionHealthConfigThreshold(cfg, key) {
  const nested = cfg && typeof cfg === "object" && cfg.sessionHealth && typeof cfg.sessionHealth === "object"
    ? cfg.sessionHealth[key]
    : undefined;
  const raw = nested !== undefined && nested !== null ? nested : (cfg && typeof cfg === "object" ? cfg[key] : undefined);
  const value = raw === undefined || raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : DEFAULT_SESSION_THRESHOLDS[key];
}

export function sessionHealthThresholds(cfg = {}) {
  return {
    agentAgeWarnMin: sessionThreshold(cfg, "agentAgeWarnMin"),
    sessionRotationMaxItems: sessionThreshold(cfg, "sessionRotationMaxItems"),
    sessionRotationMaxRuns: sessionThreshold(cfg, "sessionRotationMaxRuns"),
    maxCronRuns: sessionHealthConfigThreshold(cfg, "maxCronRuns"),
    maxCronItems: sessionHealthConfigThreshold(cfg, "maxCronItems"),
    workerStallWarnMin: sessionThreshold(cfg, "workerStallWarnMin"),
    researchStaleWarnMin: sessionThreshold(cfg, "researchStaleWarnMin"),
    minParallelWorkers: sessionThreshold(cfg, "minParallelWorkers"),
  };
}

function sessionNumber(value, fallback = 0) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function sessionIso(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
}

function sessionAgeMinutes(value, nowMs) {
  const iso = sessionIso(value);
  if (iso === null) return null;
  return Math.max(0, Math.floor((nowMs - Date.parse(iso)) / MS_PER_MINUTE));
}

function normalizeWorkerIdleRows(workerIdleMin) {
  const rows = [];
  const push = (name, idle) => {
    const idleMin = Number(idle);
    if (typeof name !== "string" || !name) return;
    if (!Number.isFinite(idleMin) || idleMin < 0) return;
    rows.push({ name, idleMin });
  };
  if (Array.isArray(workerIdleMin)) {
    for (const row of workerIdleMin) {
      if (row && typeof row === "object") push(row.name, row.idleMin);
    }
  } else if (workerIdleMin && typeof workerIdleMin === "object") {
    for (const [name, idle] of Object.entries(workerIdleMin)) push(name, idle);
  }
  return rows.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
}

function normalizeWorkerIdleMap(workerIdleMin) {
  const map = {};
  for (const row of normalizeWorkerIdleRows(workerIdleMin)) map[row.name] = row.idleMin;
  return map;
}

const SESSION_THRASH_KEYS = Object.freeze([
  "consecutiveFailures",
  "repeatErrorSignature",
  "repeatErrorCount",
  "lastCheckpointSha",
  "lastStateSignature",
  "repeatStateCount",
  "lastStateHeadSha",
]);

export function evaluateSessionHealth(state, { cfg = {}, nowMs = Date.now(), parseError = null, repoRoot = null, currentHeadSha = null } = {}) {
  const thresholds = sessionHealthThresholds(cfg);
  const usable = Boolean(state && typeof state === "object" && !Array.isArray(state));
  if (!usable) {
    const health = {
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
      thresholds,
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
    };
    if (parseError) {
      health.parseError = String(parseError);
      health.warnings.push("SESSION_STATE_UNREADABLE");
    }
    return health;
  }

  const updatedAt = sessionIso(state.updatedAt);
  const startedAgeMin = sessionAgeMinutes(state.startedAt, nowMs);
  const updatedAgeMin = sessionAgeMinutes(updatedAt, nowMs);
  const ageCandidates = [startedAgeMin, updatedAgeMin].filter((value) => value !== null);
  const ageMin = ageCandidates.length > 0 ? Math.max(...ageCandidates) : null;
  const runCount = sessionNumber(state.runCount);
  const itemCount = sessionNumber(state.itemCount);
  const cronRuns = sessionNumber(state.cronRuns);
  const cronItems = sessionNumber(state.cronItems);
  const activeWorkers = sessionNumber(state.activeWorkers);
  const activeVerifiers = sessionNumber(state.activeVerifiers);
  const backlogOpen = state.backlogOpen === true;
  const compacted = state.compacted === true;
  const queuedStaleCount = sessionNumber(state.queuedStaleCount);
  const lastResearchAgeMin = sessionAgeMinutes(state.lastResearchAt, nowMs);
  const lastRotationAt = sessionIso(state.lastRotationAt);
  const cronThreadRole = typeof state.cronThreadRole === "string" && CRON_THREAD_ROLES.includes(state.cronThreadRole)
    ? state.cronThreadRole
    : null;

  const recentSessionUpdate = updatedAgeMin !== null && updatedAgeMin < thresholds.agentAgeWarnMin;
  const sessionActive = recentSessionUpdate || activeWorkers > 0 || activeVerifiers > 0;
  const frozenTelemetry = !sessionActive;
  const rotationReasons = [];
  if (sessionActive) {
    if (ageMin !== null && ageMin >= thresholds.agentAgeWarnMin) rotationReasons.push("age");
    if (itemCount >= thresholds.sessionRotationMaxItems) rotationReasons.push("items");
    if (runCount >= thresholds.sessionRotationMaxRuns) rotationReasons.push("runs");
    if (compacted) rotationReasons.push("compaction");
  }

  const stalledWorkers = normalizeWorkerIdleRows(state.workerIdleMin)
    .filter((row) => row.idleMin >= thresholds.workerStallWarnMin);
  const parallelismDeficit = backlogOpen && activeWorkers < thresholds.minParallelWorkers;
  const researchStale = sessionActive && (
    (lastResearchAgeMin !== null && lastResearchAgeMin >= thresholds.researchStaleWarnMin)
    || (lastResearchAgeMin === null && ageMin !== null && ageMin >= thresholds.researchStaleWarnMin)
  );
  const cronHijackRisk = cronThreadRole === "main-orchestrator";
  const cronRotationReasons = [];
  if (cronRuns >= thresholds.maxCronRuns) cronRotationReasons.push("cronRuns");
  if (cronItems >= thresholds.maxCronItems) cronRotationReasons.push("cronItems");
  const cronRotationDue = cronRotationReasons.length > 0;
  const cronRotation = cronRotationDue
    ? {
      code: "CRON_ROTATION_DUE",
      due: true,
      cronRuns,
      cronItems,
      maxCronRuns: thresholds.maxCronRuns,
      maxCronItems: thresholds.maxCronItems,
      reasons: cronRotationReasons,
      message: `CRON_ROTATION_DUE: cronRuns=${cronRuns} (max ${thresholds.maxCronRuns}), cronItems=${cronItems} (max ${thresholds.maxCronItems}); rotate the single T3-side supervisor thread and run read-only sweeps from repo root.`,
    }
    : null;

  const rotationRequired = rotationReasons.length > 0;
  const rotationDue = rotationRequired;
  const successorRunning = state.successorRunning === true;
  const successorGap = (rotationRequired || rotationDue || compacted) && !successorRunning;
  const violationCode = typeof state.violationCode === "string" && state.violationCode.trim()
    ? state.violationCode.trim()
    : null;
  const violationStreak = sessionNumber(state.violationStreak);
  const violationEscalationRequired = violationStreak >= 2;

  const hasThrashFields = SESSION_THRASH_KEYS.some((key) => Object.prototype.hasOwnProperty.call(state, key));
  const thrash = hasThrashFields
    ? evaluateThrashAndOscillation(state, { repoRoot: repoRoot || process.cwd(), currentHeadSha })
    : { ok: true, warnings: [], warningCodes: [] };

  const health = {
    present: true,
    stateFile: SESSION_STATE_REL,
    updatedAt,
    ageMin,
    runCount,
    itemCount,
    cronRuns,
    cronItems,
    activeWorkers,
    activeVerifiers,
    backlogOpen,
    compacted,
    queuedStaleCount,
    lastResearchAgeMin,
    lastRotationAt,
    cronThreadRole,
    thresholds,
    sessionActive,
    frozenTelemetry,
    rotationRequired,
    rotationDue,
    rotationReasons,
    stalledWorkers,
    parallelismDeficit,
    researchStale,
    cronHijackRisk,
    cronRotationDue,
    cronRotation,
    successorRunning,
    successorGap,
    violationCode,
    violationStreak,
    violationEscalationRequired,
    warnings: [],
  };
  if (hasThrashFields) health.thrash = thrash;
  if (parseError) health.parseError = String(parseError);
  if (health.rotationRequired) health.warnings.push("SESSION_ROTATION_REQUIRED");
  if (compacted) health.warnings.push("SESSION_COMPACTED");
  if (queuedStaleCount > 0) health.warnings.push("STALE_QUEUE_CALLBACKS");
  if (stalledWorkers.length > 0) health.warnings.push("STALLED_WORKERS");
  if (parallelismDeficit) health.warnings.push("PARALLELISM_DEFICIT");
  if (researchStale) health.warnings.push("RESEARCH_STALE");
  if (cronHijackRisk) health.warnings.push("CRON_HIJACK_RISK");
  if (cronRotationDue) health.warnings.push("CRON_ROTATION_DUE");
  if (successorGap) {
    health.successor = {
      code: "SUCCESSOR_NOT_RUNNING",
      running: false,
      message: SUCCESSOR_NOT_RUNNING_MESSAGE,
    };
    health.warnings.push("SUCCESSOR_NOT_RUNNING");
  }
  if (violationEscalationRequired) {
    const label = violationCode ? ` (${violationCode})` : "";
    health.violation = {
      code: "VIOLATION_ESCALATION_REQUIRED",
      violationCode,
      streak: violationStreak,
      message: `VIOLATION_ESCALATION_REQUIRED: same VIOLATION${label} repeated across ${violationStreak} consecutive turns; ${VIOLATION_ESCALATION_HINT}`,
    };
    health.warnings.push("VIOLATION_ESCALATION_REQUIRED");
  }
  for (const code of thrash.warningCodes) {
    if (!health.warnings.includes(code)) health.warnings.push(code);
  }
  return health;
}

function readSessionStateFile(repoRoot) {
  const target = sessionStatePath(repoRoot);
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch (err) {
    if (err && err.code === "ENOENT") return { present: false, state: null, parseError: null };
    return { present: false, state: null, parseError: err && err.message ? err.message : String(err) };
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return { present: false, state: null, parseError: "state file must be a regular file" };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(target, "utf8").replace(/^\uFEFF/, ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { present: false, state: null, parseError: "root JSON value must be an object" };
    }
    return { present: true, state: parsed, parseError: null };
  } catch (err) {
    return { present: false, state: null, parseError: err && err.message ? err.message : String(err) };
  }
}

export function readSessionState(repoRoot = process.cwd()) {
  return readSessionStateFile(repoRoot);
}

function parseSessionIso(raw, flag) {
  const text = String(raw ?? "").trim();
  if (!SESSION_ISO_RE.test(text) || !Number.isFinite(Date.parse(text))) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid ${flag} "${raw}". Expected an ISO-8601 timestamp.`);
  }
  const [year, month, day] = text.slice(0, 10).split("-").map((part) => Number.parseInt(part, 10));
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (
    calendar.getUTCFullYear() !== year
    || calendar.getUTCMonth() !== month - 1
    || calendar.getUTCDate() !== day
  ) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid ${flag} "${raw}". That calendar date does not exist.`);
  }
  return new Date(text).toISOString();
}

function parseSessionCount(raw, flag) {
  const text = String(raw ?? "").trim();
  if (!SESSION_INT_RE.test(text)) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid ${flag} "${raw}". Expected a non-negative integer.`);
  }
  const value = Number.parseInt(text, 10);
  if (!Number.isSafeInteger(value)) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid ${flag} "${raw}". Expected a non-negative safe integer.`);
  }
  return value;
}

function parseSessionWorkerIdle(rawValues) {
  const map = {};
  for (const raw of Array.isArray(rawValues) ? rawValues : []) {
    for (const part of String(raw).split(",")) {
      const entry = part.trim();
      if (!entry) continue;
      const match = entry.match(/^([^:\s]+):([^:\s]+)$/);
      if (!match) {
        throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --worker-idle-min "${entry}". Expected <name>:<minutes>.`);
      }
      const name = match[1];
      if (!SESSION_NAME_RE.test(name)) {
        throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --worker-idle-min worker name "${name}". Use letters, digits, dot, dash, or underscore.`);
      }
      if (!SESSION_DECIMAL_RE.test(match[2])) {
        throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --worker-idle-min minutes "${match[2]}". Expected a non-negative number.`);
      }
      const idleMin = Number(match[2]);
      if (!Number.isFinite(idleMin)) {
        throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --worker-idle-min minutes "${match[2]}". Expected a finite number.`);
      }
      map[name] = idleMin;
    }
  }
  if (Array.isArray(rawValues) && rawValues.length > 0 && Object.keys(map).length === 0) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", "Invalid --worker-idle-min. Provide at least one <name>:<minutes> entry.");
  }
  return map;
}

function parseSessionNonEmptyText(raw, flag) {
  const text = String(raw ?? "").trim();
  if (!text || text.includes("\0")) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid ${flag} "${raw}". Expected a non-empty string.`);
  }
  return text;
}

function buildSessionFields(session = {}) {
  const fields = {};
  const thrashUpdate = {};
  if (session.startedAt !== null && session.startedAt !== undefined) fields.startedAt = parseSessionIso(session.startedAt, "--started-at");
  if (session.runCount !== null && session.runCount !== undefined) fields.runCount = parseSessionCount(session.runCount, "--run-count");
  if (session.itemCount !== null && session.itemCount !== undefined) fields.itemCount = parseSessionCount(session.itemCount, "--item-count");
  if (session.cronRuns !== null && session.cronRuns !== undefined) fields.cronRuns = parseSessionCount(session.cronRuns, "--cron-runs");
  if (session.cronItems !== null && session.cronItems !== undefined) fields.cronItems = parseSessionCount(session.cronItems, "--cron-items");
  if (session.activeWorkers !== null && session.activeWorkers !== undefined) fields.activeWorkers = parseSessionCount(session.activeWorkers, "--active-workers");
  if (session.activeVerifiers !== null && session.activeVerifiers !== undefined) fields.activeVerifiers = parseSessionCount(session.activeVerifiers, "--active-verifiers");
  if (session.backlogOpen !== null && session.backlogOpen !== undefined) {
    if (session.backlogOpen !== "true" && session.backlogOpen !== "false") {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --backlog-open "${session.backlogOpen}". Expected true or false.`);
    }
    fields.backlogOpen = session.backlogOpen === "true";
  }
  if (session.compacted !== null && session.compacted !== undefined) {
    if (typeof session.compacted === "boolean") {
      fields.compacted = session.compacted;
    } else if (session.compacted === "true") {
      fields.compacted = true;
    } else if (session.compacted === "false") {
      fields.compacted = false;
    } else {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --compacted "${session.compacted}". Expected true or false.`);
    }
  }
  if (session.queuedStale !== null && session.queuedStale !== undefined) {
    if (typeof session.queuedStale === "boolean") {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --queued-stale "${session.queuedStale}". Expected a non-negative integer.`);
    }
    fields.queuedStaleCount = parseSessionCount(session.queuedStale, "--queued-stale");
  }
  if (session.successorRunning !== null && session.successorRunning !== undefined) {
    if (session.successorRunning !== "true" && session.successorRunning !== "false") {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --successor-running "${session.successorRunning}". Expected true or false.`);
    }
    fields.successorRunning = session.successorRunning === "true";
  }
  if (session.violation !== null && session.violation !== undefined) {
    if (typeof session.violation !== "string") {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --violation "${String(session.violation)}". Expected a non-empty string.`);
    }
    const code = session.violation.trim();
    if (!code || code.includes("\0") || code.length > MAX_VIOLATION_CODE_LENGTH) {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --violation "${session.violation}". Expected a non-empty string up to ${MAX_VIOLATION_CODE_LENGTH} chars.`);
    }
    fields.violationCode = code;
  }
  if (session.lastResearchAt !== null && session.lastResearchAt !== undefined) fields.lastResearchAt = parseSessionIso(session.lastResearchAt, "--last-research-at");
  if (session.lastRotationAt !== null && session.lastRotationAt !== undefined) fields.lastRotationAt = parseSessionIso(session.lastRotationAt, "--last-rotation-at");
  if (session.cronRole !== null && session.cronRole !== undefined) {
    if (!CRON_THREAD_ROLES.includes(session.cronRole)) {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --cron-role "${session.cronRole}". Expected one of: ${CRON_THREAD_ROLES.join(", ")}.`);
    }
    fields.cronThreadRole = session.cronRole;
  }
  if (Array.isArray(session.workerIdleMin) && session.workerIdleMin.length > 0) {
    fields.workerIdleMin = parseSessionWorkerIdle(session.workerIdleMin);
  }
  const hasConsecutiveFailures = session.consecutiveFailures !== null && session.consecutiveFailures !== undefined;
  const hasErrorSignature = session.errorSignature !== null && session.errorSignature !== undefined;
  if (session.resetFailures === true && session.recordFailure === true) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", "Cannot combine --reset-failures and --record-failure.");
  }
  if (session.resetFailures === true && hasConsecutiveFailures) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", "Cannot combine --reset-failures and --consecutive-failures.");
  }
  if (session.resetFailures === true && hasErrorSignature) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", "Cannot combine --reset-failures and --error-signature.");
  }
  if (session.recordFailure === true && hasConsecutiveFailures) {
    throw new SessionRecordError("SESSION_INVALID_ARGS", "Cannot combine --record-failure and --consecutive-failures.");
  }
  if (hasConsecutiveFailures) {
    thrashUpdate.consecutiveFailures = parseSessionCount(session.consecutiveFailures, "--consecutive-failures");
  }
  if (session.recordFailure === true) thrashUpdate.recordFailure = true;
  if (session.resetFailures === true) thrashUpdate.resetFailures = true;
  if (hasErrorSignature) {
    thrashUpdate.errorSignature = parseSessionNonEmptyText(session.errorSignature, "--error-signature");
  }
  if (session.checkpointSha !== null && session.checkpointSha !== undefined) {
    thrashUpdate.lastCheckpointSha = parseSessionNonEmptyText(session.checkpointSha, "--checkpoint-sha");
  }
  if (session.stateSignature !== null && session.stateSignature !== undefined) {
    thrashUpdate.stateSignature = parseSessionNonEmptyText(session.stateSignature, "--state-signature");
  }
  if (session.headSha !== null && session.headSha !== undefined) {
    thrashUpdate.headSha = parseSessionNonEmptyText(session.headSha, "--head-sha");
  }
  if (session.modelTier !== null && session.modelTier !== undefined) {
    const tier = String(session.modelTier).trim();
    if (!VALID_MODEL_TIERS.includes(tier)) {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --tier "${session.modelTier}". Expected one of: ${VALID_MODEL_TIERS.join(", ")}.`);
    }
    fields.modelTier = tier;
  }
  if (session.actualModel !== null && session.actualModel !== undefined) {
    const spec = String(session.actualModel).trim();
    if (!spec || !parseModelSpec(spec)) {
      throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --actual-model "${session.actualModel}". Expected <instanceId>/<model>[#<option>].`);
    }
    fields.actualModel = spec;
  }
  return { fields, thrashUpdate };
}

function writeTextAtomic(targetPath, content) {
  writeFileAtomicSync(targetPath, content, { encoding: "utf8", mode: PRIVATE_STATE_FILE_MODE });
}

export function recordSessionState({ repo = process.cwd(), reset = false, session = {} } = {}) {
  const repoRoot = path.resolve(repo);
  const { fields, thrashUpdate } = buildSessionFields(session);
  const current = reset ? { present: false, state: null, parseError: null } : readSessionStateFile(repoRoot);
  if (current.parseError) {
    throw new SessionRecordError(
      "SESSION_STATE_INVALID",
      `Cannot merge into ${SESSION_STATE_REL}: ${current.parseError}. Pass --reset to start fresh.`,
    );
  }
  const base = current.state || {};
  const nowIso = new Date().toISOString();
  let next = {
    startedAt: sessionIso(base.startedAt),
    updatedAt: nowIso,
    runCount: sessionNumber(base.runCount),
    itemCount: sessionNumber(base.itemCount),
    cronRuns: sessionNumber(base.cronRuns),
    cronItems: sessionNumber(base.cronItems),
    activeWorkers: sessionNumber(base.activeWorkers),
    activeVerifiers: sessionNumber(base.activeVerifiers),
    workerIdleMin: normalizeWorkerIdleMap(base.workerIdleMin),
    backlogOpen: base.backlogOpen === true,
    compacted: base.compacted === true,
    queuedStaleCount: sessionNumber(base.queuedStaleCount),
    lastResearchAt: sessionIso(base.lastResearchAt),
    lastRotationAt: sessionIso(base.lastRotationAt),
    cronThreadRole: typeof base.cronThreadRole === "string" && CRON_THREAD_ROLES.includes(base.cronThreadRole) ? base.cronThreadRole : null,
    violationCode: typeof base.violationCode === "string" && base.violationCode.trim() ? base.violationCode.trim() : null,
    violationStreak: sessionNumber(base.violationStreak),
  };
  if (typeof base.modelTier === "string" && VALID_MODEL_TIERS.includes(base.modelTier)) next.modelTier = base.modelTier;
  if (typeof base.actualModel === "string" && base.actualModel.trim()) next.actualModel = base.actualModel.trim();
  if (typeof base.successorRunning === "boolean") next.successorRunning = base.successorRunning;
  for (const [key, value] of Object.entries(fields)) {
    if (key === "workerIdleMin") Object.assign(next.workerIdleMin, value);
    else next[key] = value;
  }
  if (Object.prototype.hasOwnProperty.call(fields, "violationCode")) {
    const incomingCode = fields.violationCode;
    const previousCode = typeof base.violationCode === "string" && base.violationCode.trim()
      ? base.violationCode.trim().toLowerCase()
      : null;
    const sameViolation = previousCode !== null && previousCode === incomingCode.toLowerCase();
    next.violationCode = incomingCode;
    next.violationStreak = sameViolation ? sessionNumber(base.violationStreak) + 1 : 1;
  }
  const hasPrevThrash = SESSION_THRASH_KEYS.some((key) => Object.prototype.hasOwnProperty.call(base, key));
  const hasThrashUpdate = Object.keys(thrashUpdate).length > 0;
  if (hasPrevThrash || hasThrashUpdate) {
    const thrashSeed = {};
    for (const key of SESSION_THRASH_KEYS) {
      if (Object.prototype.hasOwnProperty.call(base, key)) thrashSeed[key] = base[key];
    }
    const mergedThrash = computeNextThrashState(thrashSeed, thrashUpdate);
    for (const key of SESSION_THRASH_KEYS) {
      next[key] = mergedThrash[key];
    }
  }
  if (!next.startedAt) next.startedAt = nowIso;
  next.updatedAt = nowIso;
  writeTextAtomic(sessionStatePath(repoRoot), `${JSON.stringify(next, null, 2)}\n`);
  return { status: "ok", ok: true, stateFile: SESSION_STATE_REL, state: next };
}

export const PROMPT_VERSION = "1.0.0";
export const VALID_PROMPT_KINDS = Object.freeze([
  "web-schedule",
  "web-instructions",
  "web-handoff",
  "cron-supervisor",
  "orchestrator-goal",
  "worker-slice",
  "adversarial-verifier",
]);

const PROMPT_TEMPLATES = Object.freeze({
  "web-instructions": `1. **Zero-Parrot / Verify-First:** Verify live evidence first; open replies with "Verified against: <source>". Never call features complete without TODO.md + active roadmaps; inspect t3_thread_list(includeSubagents=true). Hard single-project scope lock: pass projectId always; allProjects=true only for fleet view. Lean Fast-Ship inner loop: git diff --check, privacy scan, targeted tests, verbatim docs/reference/requirements/operator-words.md check; heavy audit --strict/doctor --strict/Diataxis/Drive scans only milestone/release. Fresh sessions: bind scope Turn 1; run MCP Turn 2+.
2. **Always Load Project Skills:** Load pc-dev-workspace, t3-code-agent, project-drive-sync, supervisor-workflows, web-session-handoff on prompts including should we / shouldn't we, could we / can we / can't we, is it / is X, i assume..., wait so..., did you..., why is..., which is better, seems like / looks idle / i noticed, question..., ..., yes?.
3. **Superseded Terms & Hard Violations:** Newest docs/reference/requirements/operator-words.md entry wins; flag freshSession: true on Main Orchestrator, skipped read-only verification, or hidden Blocked/PARTIAL/STUB work as VIOLATION. Fast-ship: skip <=5-file/doc/comment-only/conflict sync/R2+ verifiers; merge green compiled/targeted tests; single L3 milestone/release/UI blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF, privacy/frozen-surface leaks, merge conflicts (never comments/doc phrasing); Always-ON 15m T3-side supervisor (everyMs: 900000, root-bound, /goal, supervisor-only freshSession, ALL_MILESTONES_VERIFIED_IDLE); no mid-wave rotation while child workers run; <=3 disjoint worktrees, single-owner hotspots, sequential merges, build locks when multiple queues exist, clean .cache/briefs/.
`,
  "web-handoff": `# Web Session Handoff (generic project)
Close Web session <project-id>: executable handoff, not narrative; continue in brand-new chat (fresh chat).
## Step 1 - Flush durable state
Save decisions, dead ends, verified research to docs/, research/, raw
.md Drive INDEX.md (docs/ folder) when project uses Drive/rclone. operator-words.md is human-only Rank-1 verbatim; never seed AI prose. Fast-ship inner loop: git diff --check, privacy scan, targeted tests, verbatim operator-words; heavy audits only milestone/release; clean .cache/briefs/.
## Step 2 - Pointer-only handoff (<= 20 lines)
- Pointers only: <project-id>, raw .md INDEX.md, docs/, active docs; no logs/code/status.
- <= 5 constraints/dead ends with WHY; one KNOWN GAP: per item.
- Stranger Test: fresh session orients from pointers + live tools.
## Step 3 - Incoming protocol
Open brand-new chat (bind scope on Turn 1; run live MCP checks starting on Turn 2): verify t3_thread_list(includeSubagents=true), INDEX.md, docs/, docs/reference/requirements/operator-words.md, TODO.md, active roadmaps; resolve tiers via \`node scripts/agent/overwatch.mjs models\`. Open with \`Verified against: ...\`; then STOP: never auto-dispatch, never auto-launch, never act unasked; act only on next prompt.
Generate: overwatch.mjs prompt --kind web-handoff
`,
  "web-schedule": `# Web Supervision Schedule (generic project)
Web Supervisor <project-id> (scheduled/fast tier). pc-dev-workspace, t3-code-agent, project-drive-sync, supervisor-workflows, web-session-handoff; single-project scope lock (projectId; allProjects only fleet).
Fast-Ship: git diff --check, privacy scan, targeted tests, operator-words; heavy audit --strict/doctor --strict/Diataxis/Drive scans only milestone/release; skip per-branch verifiers <=5 files, doc/comment-only, conflict syncs, R2+ fixups; task-first L3 milestone/release/UI blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF, privacy/frozen-surface leaks, merge conflicts (never comments/doc phrasing); <=3 disjoint worktrees, single-owner hotspot config files (package.json, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, clean .cache/briefs/; Always-ON 15m Single T3-Side Supervisor: everyMs: 900000, one root-bound projectId-pinned thread, /goal wakeup, .cache/briefs/t3-supervisor.md + .cache/t3-supervisor/state.json, bindToCurrentThread: true + freshSession: true supervisor-only (never on Main Orchestrator), 1 wakeup = 1 turn / ALL_MILESTONES_VERIFIED_IDLE, zero Start-Sleep/t3_thread_wait polling loops; no mid-wave rotation while child workers run (drain active wave first, confirm successor running before settle).
1. QUEUE_CLEANUP: t3_queue targetRunId; steer active timer-loop thread(s) t3_thread_send mode: "steer" (not on launch); cancel handled-callback/stale/duplicate only, never blind-cancel; drain STALE_QUEUE_CALLBACKS/queuedStaleCount; session-record --queued-stale 0 with _handoff/HANDOFF.md.
2. DRIVE_RECEIPT: code/_DRIVE_SYNC_RECEIPT.json; INDEX.md+docs/; DRIVE_CODE_STALE_HEAD; DRIVE_CODE_RECEIPT_STALE.
3. ORCHESTRATOR_GATE: wakeup --repo . --json; rotate 150m/800/30 or SESSION_COMPACTED; Always-ON cron 15m supervisor own root-bound thread; NEVER freshSession: true on Main Orchestrator; 1x/hour Web; confirm successor running (--successor-running true); 2-turn VIOLATION (--violation <code>, VIOLATION_ESCALATION_REQUIRED).
4. STALL_&_PARALLEL: 2-4 lanes; modelSelection; delegate_task; 25m; Anti-Substitution PARTIAL/STUB; runtimeProof.hosts when declared; required runtime capabilities; RUNTIME_CPU_FALLBACK; Never-Blame-Input raw; cold-start launchability (real end-to-end startup and execution appropriate to the project type; fresh rendered UI/output artifacts when UI/visual output exists).
5. EXTERNAL_SEARCH: 1 cited query or NO_NEW_WAVE_DELTA if HEAD unchanged.
delta-only <= 12-15 lines; Always allow Turn 2; <= 20-line handoffs; 12-15 wakeups via web-handoff in brand-new chat`,
  "cron-supervisor": `/goal Always-ON Single T3-Side Skeptical Supervisor for <project-id>: 15m supervision (everyMs: 900000; no fixed expiry unless operator adds).
Playbook .cache/briefs/t3-supervisor.md; state .cache/t3-supervisor/state.json (wakeups, lastWakeupUtc, lastReviewedHead, scheduledTaskId).
- Thread: one root-bound supervisor (workspaceStrategy: { type: "root" }); pin projectId in t3_thread_list(projectId=..., includeSubagents=true), never allProjects=true. Schedule on supervisor thread: bindToCurrentThread: true + freshSession: true; never freshSession: true on Main Orchestrator.
- Models: 100% bulk tier on supervisor+orchestrator+workers OR high-reasoning tier ONLY on single supervisor with 100% bulk on coding orchestrators/workers; overwatch.mjs models --tier <tier>; never guess models or disable providers.
- Anti-premature (1 wakeup = 1 turn): one tick/steer/closure never completes the always-ON goal; never disable/delete/settle schedule autonomously; all milestones verified green -> clean/idle, report ALL_MILESTONES_VERIFIED_IDLE.
- Spawn: EVERY spawn starts column-0 /goal naming Objective, Target Files, Constraints, Completion Conditions; delegate_task omit role or role: general (else prepends text breaks ^/goal), role rules inside /goal; missing = VIOLATION.
- Zero-sleep: no Start-Sleep or back-to-back t3_thread_wait loops; doubt every PASS, live diffs, compiled test outputs, target-host execution, visual/UI artifacts when UI exists, Default-ON wiring, Anti-Substitution (PARTIAL, never DONE), operator-words.md; steer active timer-loop thread(s) active Main Orchestrator mode: "steer" (not on launch; never spawn duplicate); milestone-only single-flight Drive sync; end turn.
- Allowed autonomously: interrupt/recover >= 25m stalls, drain verified stale t3_queue callbacks, rotate Main Orchestrator only at clean milestone boundary, 0 running children, compacted (confirm successor running via t3_thread_list before settle), cited web research, clean milestone Drive syncs. Forbidden: git push, merge main, release tags, deleting user data/caches, mutating rclone dedupe, relaxing operator-words/licenses, paid APIs.
- Fast-ship: inner loop <5s (git diff --check, privacy scan, targeted tests, operator-words); heavy audit --strict/doctor --strict/Diataxis/Drive milestone/release; milestone/release/UI L3 blocks ONLY functional bugs/failing tests/silent CPU fallback/unwired/default-OFF/privacy leaks/merge conflicts (never comments/doc phrasing); <=3 disjoint worktrees, clean .cache/briefs/; <= 12-15 lines, Verified against:.
- 2-turn VIOLATION (--violation <code>, VIOLATION_ESCALATION_REQUIRED); t3_queue targetRunId handled-callback/stale/duplicate; never blind-cancel.`,
  "orchestrator-goal": `/goal Main Orchestrator <project-id>: coordinate only via overwatch-orchestrator.
Every spawn (t3_thread_launch/delegate_task/rotation) starts column 0 /goal naming Objective, Target Files, Constraints, Completion Conditions; delegate_task omit role or role: general (non-general prepends text and breaks ^/goal), put role instructions inside /goal, interactionMode: "plan" for read-only; spawning without column-0 /goal = VIOLATION.
- overwatch.mjs models --repo . --tier <tier> --json -> modelSelection; MODEL_TIER_UNRESOLVED; never guess models or disable providers; --lock-tier/--provider-override/--unlock.
- Lean Fast-Ship: git diff --check, privacy scan, targeted tests, operator-words; heavy audit --strict/doctor --strict/Diataxis/Drive scans only milestone/release; skip per-branch verifiers <=5 files, doc/comment-only, conflict syncs, R2+ fixups; merge green compiled/targeted tests; task-first L3 milestone/release/UI blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF, privacy/frozen-surface leaks, merge conflicts (never comments/doc phrasing).
- Worktrees: <=3 disjoint vertical slices; single-owner hotspot config files (package.json, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist; clean .cache/briefs/; 1 writer/worktree; briefs .cache/briefs/<lane>.md (<1,500); edit: deny.
- Always-ON 15m Single T3-Side Supervisor (everyMs: 900000) on own root-bound projectId-pinned thread with /goal wakeup, .cache/briefs/t3-supervisor.md + .cache/t3-supervisor/state.json; bindToCurrentThread: true + freshSession: true supervisor-only, never freshSession: true on Main Orchestrator; flexible model lock (100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers); 1 wakeup = 1 turn, ALL_MILESTONES_VERIFIED_IDLE; no mid-wave rotation while child workers run (drain active wave first, confirm successor running before settle); zero Start-Sleep/t3_thread_wait polling loops.
- Rotate >=150m/>=800/>=30 or SESSION_COMPACTED; <= 40-line _handoff/HANDOFF.md; successor modelSelection; confirm running (--successor-running true; SUCCESSOR_NOT_RUNNING); 25m.
- Provider-Blip Hysteresis: orchestrator_capabilities + 1 clean retry before bulk tier -> high-reasoning tier.
- Steer active timer-loop thread(s) t3_thread_send mode: "steer" (not on launch).
- t3_queue targetRunId; cancel handled-callback/stale/duplicate only, never blind-cancel; drain STALE_QUEUE_CALLBACKS (session-record --queued-stale 0); 2-turn VIOLATION (--violation <code>, VIOLATION_ESCALATION_REQUIRED). Blocked/PARTIAL/STUB/DEFERRED block done.
- <= 12-15 lines; Always allow Turn 2.`,
  "worker-slice": `/goal Implement one slice <project-id>: <slice-name> via overwatch-worker; single writer, isolated worktree, disjoint, skeptical; column-0 /goal every spawn; delegate_task omit role or role: general (role prepends text breaks ^/goal); cite RESEARCH_EVIDENCE or RESEARCH_NEEDED:.
- Routine inner loop: git diff --check, privacy scan, targeted tests touched modules, verbatim operator-words; heavy audit --strict/doctor --strict/Diataxis/Drive workspace scans only explicit milestone/release; merge green compiled/targeted tests without per-branch verifier on <=5 files/doc/comment-only/conflict sync/R2+ fixups; commit atomically; clean .cache/briefs/.
- Raw artifacts + logs before blaming inputs/environment/hardware; when declared, verify target-host runtime proof (required runtimes, fail closed RUNTIME_CPU_FALLBACK); cancel/pre-stage queued runs on broken builds; cold-start launchability (real end-to-end startup/execution; fresh UI/output when UI exists).
- Record before/after on runtime paths; targeted tests; report SHA/files/counts + Blocked/PARTIAL/STUB.\n`,
  "adversarial-verifier": `/goal Adversarial Verifier <project-id> (edit: deny; read-only; use overwatch-verifier): column-0 /goal every spawn; delegate_task omit role or role: general (role prepends text breaks ^/goal); agent-harness gates. Doubt every PASS. Lean Fast-Ship: task-first L3 review milestone/release/UI; block ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF, privacy/frozen-surface leaks, merge conflicts (never comments/doc phrasing); heavy audit --strict/doctor --strict/Diataxis/Drive scans only milestone/release.
1. Inspect git diff.
2. Omission Audit: docs/reference/requirements/operator-words.md.
3. Wiring & Default-Path Check: live production wiring, Default-ON production wiring, non-mocked E2E default OFF guards + default-path E2E proof; Fresh-Artifact Check (latest patch commit); Target-Host Runtime Proof (when runtimeProof.hosts/required runtimes declared: every declared host on target, no local/degraded fallback, RUNTIME_PROOF_MISSING/RUNTIME_CPU_FALLBACK); Never-Blame-Input raw artifacts; Cold-Start Launchability (real end-to-end startup/execution, fresh UI/output when UI exists); successor running (--successor-running true).
4. Return APPROVE_MERGE, APPROVE_RELEASE, or HOLD_FOR_FIX.\n`,
});

export const PROMPT_POINTER_MAX_CHARS = 1500;
export const PROMPT_COMPACT_POINTER_MAX_CHARS = 500;
const PROMPT_COMPACT_POINTER_KINDS = new Set(["web-instructions", "web-handoff", "orchestrator-goal", "worker-slice", "adversarial-verifier"]);

const PROMPT_PAYLOAD_GUARDRAILS = `
## Payload & compaction caps
- t3_thread_launch/t3_thread_send/delegate_task/schedule_task < 1,500; briefs .cache/briefs/<lane>.md (--brief-out); pointers < 500.
- 1-2 MCP calls/step (pingdotgg/t3code#51506, #53720); OpenCode 4,000-char /goal; rotate before auto-compaction; never bare-retry 400.
`;

const PROMPT_CAPPED_KINDS = new Set(["web-schedule", "cron-supervisor", "orchestrator-goal"]);

const PROMPT_POINTER_TEMPLATES = Object.freeze({
  "web-instructions": `# Web AI Custom Instructions pointer
{{BRIEF}}
pc-dev-workspace, t3-code-agent, project-drive-sync, supervisor-workflows, web-session-handoff.
scope lock: pass projectId; allProjects only if asked. operator-words.
cron 15m always-ON single T3-side supervisor (everyMs: 900000, root-bound, freshSession: true supervisor-only), delegate_task, 1x/hour Web, delta-only; skip <=5-file/doc verifier; L3 milestone/release; no polling.
`,
  "web-handoff": `# Web Handoff pointer
Brief: {{BRIEF}}
Flush decisions/dead ends/research to docs/, research/, raw .md INDEX.md (operator-words.md human-only). Brand-new chat: emit <= 20-line pointer handoff with <project-id>, <= 5 constraints+WHY, KNOWN GAP:, Stranger Test. Incoming uses overwatch.mjs models, t3_thread_list(includeSubagents=true), INDEX.md, docs/, operator-words.md, TODO.md, opens with Verified against:, then STOP.
`,
  "web-schedule": `# Web Supervision Schedule pointer
Brief: {{BRIEF}}
scope lock/projectId; allProjects only if asked. Skills: pc-dev-workspace, t3-code-agent, project-drive-sync, supervisor-workflows, web-session-handoff.
git diff --check, privacy scan, targeted tests, operator-words; skip <=5-file/doc/conflict/R2+ verifier; task-first L3 milestone/release/UI blocks ONLY functional bugs/failing tests/silent CPU fallback/unwired/default-OFF/privacy leaks/conflicts (never doc phrasing); <=3 worktrees, single-owner configs/sequential merges/build locks, clean .cache/briefs/; Always-ON cron 15m single T3-side supervisor (everyMs: 900000, root-bound, projectId-pinned, /goal wakeup, bindToCurrentThread: true + freshSession: true supervisor-only; never on Main Orchestrator; 1 wakeup=1 turn, ALL_MILESTONES_VERIFIED_IDLE); no mid-wave rotation (drain active wave, confirm successor); zero Start-Sleep/t3_thread_wait polling.
delegate_task steer: active timer-loop thread(s) t3_thread_send mode: "steer" (not on launch); t3_queue targetRunId handled-callback/stale/duplicate only, never blind-cancel. Fields: QUEUE_CLEANUP, DRIVE_RECEIPT, ORCHESTRATOR_GATE (SESSION_COMPACTED; 1x/hour Web; 15m supervisor), STALL_&_PARALLEL (modelSelection; 25m), EXTERNAL_SEARCH (NO_NEW_WAVE_DELTA).
--successor-running true pre-settle; 2-turn VIOLATION (--violation <code>, VIOLATION_ESCALATION_REQUIRED); delta-only <=12-15; Always allow; <=20; brand-new chat
`,
  "cron-supervisor": `/goal Always-ON Single T3-Side Skeptical Supervisor pointer
Brief: {{BRIEF}}; state .cache/t3-supervisor/state.json.
Run every ${DEFAULT_T3_CRON_INTERVAL_MIN}m (everyMs: ${DEFAULT_T3_CRON_INTERVAL_MS}) always-ON, no fixed expiry; one root-bound projectId-pinned supervisor thread; schedule on supervisor thread ONLY bindToCurrentThread: true + freshSession: true; never on Main Orchestrator.
Model lock: 100% bulk OR high-reasoning supervisor-only + 100% bulk coding orchestrators/workers.
1 wakeup = 1 turn: never disable/delete/settle schedule autonomously; all milestones verified green -> clean/idle + ALL_MILESTONES_VERIFIED_IDLE.
No Start-Sleep/t3_thread_wait loops; doubt every PASS; live diffs/tests/target-host/UI/Default-ON/PARTIAL never DONE/operator-words; active timer-loop thread(s) t3_thread_send mode: "steer" (not on launch); t3_queue targetRunId handled-callback/stale/duplicate only, never blind-cancel; SESSION_COMPACTED; STALE_QUEUE_CALLBACKS/queuedStaleCount; drive.receipt code/_DRIVE_SYNC_RECEIPT.json; DRIVE_CODE_STALE_HEAD; DRIVE_CODE_RECEIPT_STALE; --successor-running true; VIOLATION_ESCALATION_REQUIRED; 12-15.
Allowed: >=25m stall recovery, stale t3_queue drain, clean-milestone rotate with 0 running children (successor running confirmed), cited research, clean Drive syncs. Forbidden: git push, merge main, tags, delete data/caches, mutate rclone dedupe, relax operator-words/licenses, paid APIs. Verified against:.
`,
  "orchestrator-goal": `/goal Thin coordinator: delegate all slices; SESSION_COMPACTED. {{BRIEF}}
Provider-Blip Hysteresis orchestrator_capabilities + 1 clean retry.
active timer-loop thread(s) t3_thread_send mode: "steer"; not on launch.
t3_queue targetRunId handled-callback/stale/duplicate; never blind-cancel.
--successor-running true;--violation <code>;<=12-15;Always allow.
column-0 /goal each spawn; delegate_task role omitted|general; VIOLATION.
`,
  "worker-slice": `/goal Worker slice <project-id>: {{BRIEF}}
Single writer, isolated worktree, disjoint; cite RESEARCH_EVIDENCE or RESEARCH_NEEDED:.
Raw artifacts; declared-host runtime proof; cold-start launchability (real startup; fresh UI/output when UI); measure before/after.
git diff --check, privacy scan, targeted tests, operator-words; Blocked/PARTIAL/STUB.
column-0 /goal each spawn; delegate_task role omitted|general; VIOLATION.
`,
  "adversarial-verifier": `/goal Verifier (edit: deny; read-only; role omitted|general; column-0 /goal every spawn; VIOLATION). {{BRIEF}}
Omission Audit; Wiring & Default-Path (Default-ON play); Fresh-Artifact; runtimeProof.hosts if declared, no local fallback, CPU fallback; Never-Blame-Input; cold-start (real startup; fresh UI/output when UI).
APPROVE_MERGE/APPROVE_RELEASE/HOLD_FOR_FIX.
`,
});

function promptError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function isPathInside(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function generatePrompt(kind) {
  const key = typeof kind === "string" ? kind.trim() : "";
  if (!VALID_PROMPT_KINDS.includes(key)) {
    throw promptError("PROMPT_INVALID_KIND", `Invalid --kind "${kind}". Expected one of: ${VALID_PROMPT_KINDS.join(", ")}.`);
  }
  return PROMPT_CAPPED_KINDS.has(key) ? `${PROMPT_TEMPLATES[key]}${PROMPT_PAYLOAD_GUARDRAILS}` : PROMPT_TEMPLATES[key];
}

export function buildPromptPointer(kind, briefRef) {
  const key = typeof kind === "string" ? kind.trim() : "";
  if (!VALID_PROMPT_KINDS.includes(key)) {
    throw promptError("PROMPT_INVALID_KIND", `Invalid --kind "${kind}". Expected one of: ${VALID_PROMPT_KINDS.join(", ")}.`);
  }
  const ref = typeof briefRef === "string" ? briefRef.trim() : "";
  if (!ref) throw promptError("PROMPT_INVALID_ARGS", "A non-empty brief path is required for pointer mode.");
  const pointer = PROMPT_POINTER_TEMPLATES[key].replace("{{BRIEF}}", ref);
  const limit = PROMPT_COMPACT_POINTER_KINDS.has(key) ? PROMPT_COMPACT_POINTER_MAX_CHARS : PROMPT_POINTER_MAX_CHARS;
  if (pointer.length >= limit) {
    throw promptError("PROMPT_POINTER_TOO_LONG", `Pointer for ${key} must be under ${limit} chars (got ${pointer.length}). Use a shorter --brief-out path.`);
  }
  if (key === "worker-slice" && !pointer.startsWith("/goal ")) {
    throw promptError("PROMPT_POINTER_INVALID", "The worker-slice pointer must open with column-0 /goal .");
  }
  return pointer;
}

function assertNoSymlinkBriefAncestors(repoRoot, resolvedTarget, briefOut) {
  let rootReal;
  try {
    rootReal = fs.realpathSync(repoRoot);
  } catch (err) {
    throw promptError("PROMPT_INVALID_ARGS", `Cannot resolve repository root for --brief-out "${briefOut}": ${err && err.code ? err.code : String(err)}`);
  }
  const relDir = path.relative(repoRoot, path.dirname(resolvedTarget));
  if (relDir.startsWith("..") || path.isAbsolute(relDir)) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out must stay inside the repository: "${briefOut}".`);
  }
  const parts = relDir ? relDir.split(path.sep).filter(Boolean) : [];
  let cursor = repoRoot;
  let deepestExisting = repoRoot;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    let st;
    try {
      st = fs.lstatSync(cursor);
    } catch (err) {
      if (err && err.code === "ENOENT") break;
      throw promptError("PROMPT_INVALID_ARGS", `Cannot inspect --brief-out parent directory "${briefOut}": ${err && err.code ? err.code : String(err)}`);
    }
    if (st.isSymbolicLink()) {
      throw promptError("PROMPT_INVALID_ARGS", `--brief-out refuses symlink ancestor directory: "${briefOut}".`);
    }
    if (!st.isDirectory()) {
      throw promptError("PROMPT_INVALID_ARGS", `--brief-out parent path is not a directory: "${briefOut}".`);
    }
    deepestExisting = cursor;
  }
  let ancestorReal;
  try {
    ancestorReal = fs.realpathSync(deepestExisting);
  } catch (err) {
    throw promptError("PROMPT_INVALID_ARGS", `Cannot resolve --brief-out ancestor directory "${briefOut}": ${err && err.code ? err.code : String(err)}`);
  }
  if (!isRealpathInsideOrEqual(rootReal, ancestorReal)) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out escapes repository root via symbolic link: "${briefOut}".`);
  }
}

export function writePromptBrief({ kind, repo = process.cwd(), briefOut = "" } = {}) {
  const prompt = generatePrompt(kind);
  if (typeof briefOut !== "string" || briefOut.length === 0 || briefOut.trim().length === 0) {
    throw promptError("PROMPT_INVALID_ARGS", "--brief-out requires a non-empty file path.");
  }
  const raw = briefOut;
  if (raw.includes("\0") || /[\x00-\x1f\x7f]/.test(raw)) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out contains invalid control characters: "${briefOut}".`);
  }
  if (raw !== raw.trim()) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out must not have leading or trailing whitespace: "${briefOut}".`);
  }
  if (/[\\/]$/.test(raw)) throw promptError("PROMPT_INVALID_ARGS", `--brief-out must be a file path, not a directory: "${briefOut}".`);
  const rawSegments = raw.split(/[\\/]+/);
  if (rawSegments.includes("..")) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out must not contain path traversal: "${briefOut}".`);
  }
  if (process.platform !== "win32" && (/^[A-Za-z]:/.test(raw) || /^\\\\/.test(raw))) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out rejects non-native Windows path form on POSIX: "${briefOut}".`);
  }
  if (process.platform === "win32" && /^[A-Za-z]:(?![\\/])/.test(raw)) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out rejects drive-relative Windows path: "${briefOut}".`);
  }
  const repoRoot = path.resolve(repo);
  const isAbs = path.isAbsolute(raw);
  if (!isAbs) {
    const trimmedRel = raw.replace(/^(?:\.[\\/])+/, "");
    const relCheck = validateSafeRelativePath(trimmedRel);
    if (!relCheck.ok) {
      throw promptError("PROMPT_INVALID_ARGS", `--brief-out rejected (${relCheck.reason}): "${briefOut}".`);
    }
  } else {
    const rootPart = path.parse(raw).root;
    const remainder = raw.slice(rootPart.length);
    const absSegments = remainder.split(/[\\/]+/);
    if (absSegments.length === 0 || absSegments.some((seg) => seg === "")) {
      throw promptError("PROMPT_INVALID_ARGS", `--brief-out contains empty path segment: "${briefOut}".`);
    }
    for (const seg of absSegments) {
      const segCheck = validateSafePathSegment(seg);
      if (!segCheck.ok) {
        throw promptError("PROMPT_INVALID_ARGS", `--brief-out segment rejected (${segCheck.reason}): "${briefOut}".`);
      }
    }
  }
  const resolved = isAbs ? path.resolve(raw) : path.resolve(repoRoot, raw);
  if (!isAbs && !isPathInside(repoRoot, resolved)) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out must stay inside the repository: "${briefOut}".`);
  }
  if (!isAbs) {
    assertNoSymlinkBriefAncestors(repoRoot, resolved, briefOut);
  }
  let stat = null;
  try {
    stat = fs.lstatSync(resolved);
  } catch (err) {
    if (!err || err.code !== "ENOENT") {
      throw promptError("PROMPT_INVALID_ARGS", `Cannot inspect --brief-out "${briefOut}": ${err && err.message ? err.message : String(err)}`);
    }
  }
  if (stat && (stat.isSymbolicLink() || !stat.isFile())) {
    throw promptError("PROMPT_INVALID_ARGS", `--brief-out must be a regular file path: "${briefOut}".`);
  }
  const inside = isPathInside(repoRoot, resolved);
  const briefRef = (inside ? path.relative(repoRoot, resolved) : resolved).split(path.sep).join("/");
  // Validate the pointer before writing so an oversized --brief-out path fails closed
  // without leaving an orphan brief file on disk.
  buildPromptPointer(kind, briefRef);
  writeTextAtomic(resolved, prompt.endsWith("\n") ? prompt : `${prompt}\n`);
  return {
    kind,
    briefPath: resolved,
    briefRef,
    fullPrompt: prompt,
    fullPromptChars: prompt.length,
  };
}

export const PROMPT_HELP = [
  "Usage: node scripts/agent/overwatch.mjs prompt --kind <kind> [--repo <path>] [--brief-out <path>] [--pointer] [--json]",
  "",
  "Print a privacy-clean, ready-to-paste supervision prompt.",
  "",
  "Kinds:",
  "  web-schedule          Standing Web Supervision Schedule tick checklist",
  "  web-instructions      Vendor-neutral Web AI custom instructions (3 rules)",
  "  web-handoff           Pointer-only manual session handoff prompt (<= 20 lines)",
  "  cron-supervisor       Always-ON 15m Single T3-Side Skeptical Supervisor thread prompt",
  "  orchestrator-goal     Thin Main Orchestrator goal prompt",
  "  worker-slice          Single-writer isolated worktree slice prompt",
  "  adversarial-verifier  Read-only skeptical verifier prompt",
  "",
  "Flags:",
  "  --kind <kind>       Required prompt kind",
  "  --brief-out <path>  Write the full brief to <path> and print a short pointer",
  "                      (under 1,500 chars; under 500 for compact kinds)",
  "  --pointer           Force pointer output (requires --brief-out)",
  "  --json              Emit JSON (includes briefPath and pointer metadata)",
].join("\n");

export const SESSION_RECORD_HELP = [
  "Usage: node scripts/agent/overwatch.mjs session-record [flags]",
  "",
  "Merge session health into .cache/overwatch-session.json (repo-local, gitignored).",
  "",
  "Flags:",
  "  --repo <path>                   Repository root (default: current directory)",
  "  --started-at <iso>              Session start timestamp",
  "  --run-count <n>                 Completed run count",
  "  --item-count <n>                Consumed item count",
  "  --cron-runs <n>                 Completed single T3-side supervisor run count",
  "  --cron-items <n>                Consumed single T3-side supervisor item count",
  "  --active-workers <n>            Active worker count",
  "  --active-verifiers <n>          Active verifier count",
  "  --worker-idle-min <name:min>    Repeatable or comma-separated worker idle minutes",
  "  --backlog-open <true|false>     Whether the backlog is open",
  "  --compacted <true|false>        Whether early auto-compaction was observed",
  "  --queued-stale <n>              Stale t3_queue callback count",
  "  --successor-running <true|false>  Whether the successor thread is confirmed running before settle",
  "  --violation <code>              VIOLATION code for this turn (same code streak >= 2 warns VIOLATION_ESCALATION_REQUIRED)",
  "  --last-research-at <iso>        Last external research timestamp",
  "  --last-rotation-at <iso>        Last orchestrator rotation timestamp",
  "  --cron-role <role>              dedicated-supervisor | main-orchestrator | none",
  "  --consecutive-failures <n>      Explicit consecutive failure counter",
  "  --record-failure                Increment consecutive failure counter by 1",
  "  --reset-failures                Reset consecutive failure counter and error signature",
  "  --error-signature <text>        Error signature for repeated-failure thrash detection",
  "  --checkpoint-sha <sha>          Verified git commit SHA for safe rollback checkpoint",
  "  --state-signature <text>        State transition signature for oscillation detection",
  "  --head-sha <sha>                Current git HEAD SHA paired with --state-signature",
  "  --tier <tier>                   orchestrator | bulk | cron | verifier-high | verifier-bulk (recorded as modelTier)",
  "  --actual-model <spec>           Actual model spec <instanceId>/<model>[#<option>] (recorded as actualModel)",
  "  --verify-model                  Fail fast when --actual-model does not match the resolved --tier model",
  "  --project-id <id>               Project key for --verify-model config resolution",
  "  --local-config <path>           Explicit repo-local model config path for --verify-model",
  "  --global-config <path>          Explicit global model config path for --verify-model",
  "  --t3-settings <path>            Explicit T3 settings path for --verify-model",
  "  --redact                        Redact model slugs and paths in CLI output",
  "  --reset                         Start a fresh state file before merging",
  "  --json                          Emit machine-readable JSON",
].join("\n");

export const MODELS_HELP = [
  "Usage: node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|cron|verifier-high|verifier-bulk> [--json] [--project-id <id>] [--local-config <path>] [--global-config <path>] [--t3-settings <path>] [--redact] [--redact-paths]",
  "       node scripts/agent/overwatch.mjs models --repo . --all [--json] [--project-id <id>] [--local-config <path>] [--global-config <path>] [--t3-settings <path>] [--redact] [--redact-paths]",
  "       node scripts/agent/overwatch.mjs models --repo . --verify --tier <tier> --actual <instanceId>/<model>[#<option>] [--json]",
  "       node scripts/agent/overwatch.mjs models --repo . --lock-tier <tier> [--provider-override <spec>] [--dry-run] [--json]",
  "       node scripts/agent/overwatch.mjs models --repo . --provider-override <spec> [--dry-run] [--json]",
  "       node scripts/agent/overwatch.mjs models --repo . --unlock [--dry-run] [--json]",
  "",
  "Resolve model tiers deterministically from untracked local sources, manage a repo-local quota lock, and verify dispatched model drift.",
  "",
  "Resolution precedence (fail-closed, never guesses from a model catalog):",
  "  LOCK. <repo>/.agent-harness.local.json lock keys: providerOverride (<instanceId>/<model>[#<option>]) wins, or",
  "        lockedTier resolves that single tier via the normal path below; every requested tier returns the locked",
  "        selection (source=repo-local-lock). When active, the lock overrides repo-local tiers for other tiers,",
  "        global-local tiers, OVERWATCH_MODEL_CRON, and T3 settings so no stray default leaks. Allow/deny policy",
  "        still applies (MODEL_TIER_BLOCKED on deny); invalid lock keys fail closed with MODEL_TIER_UNRESOLVED.",
  "  0. OVERWATCH_MODEL_CRON (explicit env override for the cron tier only; <instanceId>/<model>[#<option>])",
  "  1. <repo>/.agent-harness.local.json (gitignored per-repo tiers map, allowlist/denylist; optional projectId)",
  "  2. ~/.config/agent-overwatch/local.json (or $XDG_CONFIG_HOME / %APPDATA%; projects[projectId].tiers[tier] then tiers[tier])",
  "  3. ~/.t3/userdata/settings.json (projectSettingsOverrides[projectId] then top-level defaultModelSelection for orchestrator/verifier-high, fallbackModelSelection for bulk/cron/verifier-bulk; cron falls back to the bulk tier model when unset)",
  "",
  "Flags:",
  "  --repo <path>            Repository root (default: current directory)",
  "  --tier <tier>            orchestrator | bulk | cron | verifier-high | verifier-bulk",
  "  --all                    Report all five tiers with per-tier results",
  "  --verify                 Compare --actual against the resolved --tier model",
  "  --actual <spec>          Actual model spec <instanceId>/<model>[#<option>]",
  "  --project-id <id>        Project key for global projects[projectId] and T3 projectSettingsOverrides",
  "  --lock-tier <tier>       Lock every tier to <tier>; resolves it now and writes lockedTier + normalized providerOverride",
  "  --provider-override <spec>  Lock every tier to <instanceId>/<model>[#<option>] (alone, or with --lock-tier)",
  "  --unlock                 Remove only lockedTier and providerOverride from the repo-local config",
  "  --dry-run                Compute and print the lock/unlock result without writing the repo-local config",
  "  --local-config <path>    Explicit repo-local config path",
  "  --global-config <path>   Explicit machine-global local config path",
  "  --t3-settings <path>     Explicit T3 settings.json path",
  "  --redact                 Redact concrete model slugs/provider ids as <redacted-model> and local paths",
  "  --redact-paths           Redact local paths as <repo> / <home>",
  "  --json                   Emit machine-readable JSON",
  "",
  "Lock behavior:",
  "  - Lock/unlock flags are mutually exclusive with --tier, --all, and --verify; --unlock is exclusive with lock flags.",
  "  - The writer only edits the untracked, gitignored repo-local config, preserves every sibling key, writes pretty",
  "    JSON atomically (mode 0600), and never touches global config or T3 settings. Tracked local config fails closed",
  "    with LOCAL_CONFIG_TRACKED; unignored local config fails closed with LOCAL_CONFIG_UNIGNORED; symlink, non-regular,",
  "    or malformed local config fails closed without writing.",
  "  - MODEL_TIER_LOCKED / MODEL_TIER_UNLOCKED report dryRun, changed, lockedTier, modelSelection, source=repo-local-lock,",
  "    and localConfigPath; --redact / --redact-paths hide model selections and local paths.",
  "",
  "Exit codes:",
  "  0  MODEL_TIER_RESOLVED / MODEL_TIER_MATCH / MODEL_TIER_LOCKED / MODEL_TIER_UNLOCKED (or all tiers resolved with --all)",
  "  1  MODEL_TIER_UNRESOLVED, MODEL_TIER_BLOCKED, MODEL_TIER_MISMATCH, lock safety errors, or invalid arguments",
  "",
  "Examples:",
  "  node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json",
  "  node scripts/agent/overwatch.mjs models --repo . --all --redact --json",
  "  node scripts/agent/overwatch.mjs models --repo . --verify --tier bulk --actual <instanceId>/<model>#max --json",
  "  node scripts/agent/overwatch.mjs models --repo . --lock-tier bulk --json",
  "  node scripts/agent/overwatch.mjs models --repo . --unlock --dry-run --json",
].join("\n");

function formatModelSelectionText(selection) {
  if (!selection || typeof selection !== "object") return "<none>";
  const base = `${selection.instanceId || "<instanceId>"}/${selection.model || "<model>"}`;
  const options = selection.options && typeof selection.options === "object" ? Object.entries(selection.options) : [];
  if (options.length === 0) return base;
  return `${base}#${options.map(([key, value]) => `${key}=${value}`).join(",")}`;
}

function formatModelsResult(result) {
  if (!result || typeof result !== "object") return String(result);
  if (result.tiers && typeof result.tiers === "object") {
    const lines = ["Model tiers:"];
    for (const tier of VALID_MODEL_TIERS) {
      const row = result.tiers[tier];
      if (!row) continue;
      if (row.ok) {
        lines.push(`  ${tier}: ${row.code} selection=${formatModelSelectionText(row.modelSelection)} source=${row.source}`);
      } else {
        lines.push(`  ${tier}: ${row.code || MODEL_CODES.UNRESOLVED} ${row.error || ""}`.trimEnd());
      }
    }
    lines.push(`Overall: ${result.ok ? "OK" : "ATTENTION"}${Array.isArray(result.failed) && result.failed.length ? ` (${result.failed.join(", ")})` : ""}`);
    return lines.join("\n");
  }
  const lines = [];
  if (result.code === MODEL_CODES.LOCKED || result.code === MODEL_CODES.UNLOCKED) {
    lines.push(`Model lock: ${result.code}${result.dryRun ? " (dry-run)" : ""}`);
    lines.push(`Changed: ${result.changed ? "yes" : "no"}`);
    if (result.lockedTier) lines.push(`Locked tier: ${result.lockedTier}`);
    if (result.modelSelection) lines.push(`Selection: ${formatModelSelectionText(result.modelSelection)}`);
    if (result.source) lines.push(`Source: ${result.source}${result.sourcePath ? ` (${result.sourcePath})` : ""}`);
    if (result.localConfigPath) lines.push(`Local config: ${result.localConfigPath}`);
  } else if (Object.prototype.hasOwnProperty.call(result, "expected") || Object.prototype.hasOwnProperty.call(result, "actual")) {
    lines.push(`Model verify: tier=${result.tier || "?"}`);
    lines.push(`Code: ${result.code || "?"}`);
    lines.push(`Expected: ${formatModelSelectionText(result.expected)}`);
    lines.push(`Actual: ${formatModelSelectionText(result.actual)}`);
    if (result.source) lines.push(`Source: ${result.source}${result.sourcePath ? ` (${result.sourcePath})` : ""}`);
    if (Array.isArray(result.reasons) && result.reasons.length > 0) lines.push(`Reasons: ${result.reasons.join(", ")}`);
  } else if (result.tier) {
    lines.push(`Model tier: ${result.tier}`);
    lines.push(`Code: ${result.code || "?"}`);
    if (result.ok) {
      lines.push(`Selection: ${formatModelSelectionText(result.modelSelection)}`);
      if (result.source) lines.push(`Source: ${result.source}${result.sourcePath ? ` (${result.sourcePath})` : ""}`);
    }
  } else {
    lines.push(`Code: ${result.code || "?"}`);
    if (result.ok && result.modelSelection) {
      lines.push(`Selection: ${formatModelSelectionText(result.modelSelection)}`);
      if (result.source) lines.push(`Source: ${result.source}${result.sourcePath ? ` (${result.sourcePath})` : ""}`);
    }
  }
  if (!result.ok) {
    if (result.error || result.message) lines.push(`Error: ${result.error || result.message}`);
    if (result.remediation) lines.push(`Remediation: ${result.remediation}`);
  }
  return lines.join("\n");
}

export function runModelsCli(opts = {}, io = {}) {
  const out = io.out || console.log;
  const errOut = io.err || console.error;
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const homedir = typeof opts.homedir === "string" && opts.homedir ? opts.homedir : os.homedir();
  const resolverOpts = {
    repoRoot,
    projectId: opts.projectId ?? null,
    localConfigPath: opts.localConfigPath ?? null,
    globalConfigPath: opts.globalConfigPath ?? null,
    t3SettingsPath: opts.t3SettingsPath ?? null,
    env: opts.env && typeof opts.env === "object" ? opts.env : process.env,
    homedir,
  };
  const redact = (value) => redactModelResult(value, {
    redact: Boolean(opts.redact),
    redactPaths: Boolean(opts.redactPaths),
    repoRoot,
    homedir,
  });
  const emitInvalidArgs = (message) => {
    const payload = redact({
      status: "error",
      ok: false,
      code: "MODELS_INVALID_ARGS",
      error: message,
      message,
    });
    if (opts.json) errOut(JSON.stringify(payload, null, 2));
    else errOut(`Error: ${message}`);
    return 1;
  };
  const emit = (result) => {
    const visible = redact(result);
    if (opts.json) out(JSON.stringify(visible, null, 2));
    else out(formatModelsResult(visible));
    return visible.ok ? 0 : 1;
  };
  const lockTier = opts.lockTier === null || opts.lockTier === undefined ? null : String(opts.lockTier).trim();
  const providerOverride = opts.providerOverride === null || opts.providerOverride === undefined ? null : opts.providerOverride;
  const unlock = opts.unlock === true;
  const lockRequested = lockTier !== null || providerOverride !== null;
  if (unlock && (lockRequested || opts.tier || opts.verify || opts.all)) {
    return emitInvalidArgs("Cannot combine --unlock with --lock-tier, --provider-override, --tier, --verify, or --all.");
  }
  if (lockRequested && (opts.tier || opts.verify || opts.all)) {
    return emitInvalidArgs("Cannot combine --lock-tier/--provider-override with --tier, --verify, or --all.");
  }
  if (lockTier !== null && !VALID_MODEL_TIERS.includes(lockTier)) {
    return emitInvalidArgs(`Invalid --lock-tier "${lockTier}". Expected one of: ${VALID_MODEL_TIERS.join(", ")}.`);
  }
  if (unlock || lockRequested) {
    const locked = lockModelTier({
      ...resolverOpts,
      lockTier,
      providerOverride,
      unlock,
      dryRun: opts.dryRun === true,
    });
    return emit(locked);
  }
  if (opts.all && opts.verify) return emitInvalidArgs("Cannot combine --all and --verify.");
  if (opts.all && opts.tier) return emitInvalidArgs("Cannot combine --all and --tier.");
  if (opts.verify) {
    if (!opts.tier || !opts.actual) {
      return emitInvalidArgs("--verify requires --tier <tier> and --actual <instanceId>/<model>[#<option>].");
    }
    return emit(verifyModelDispatch({ ...resolverOpts, tier: opts.tier, actual: opts.actual }));
  }
  if (opts.all) {
    return emit(resolveAllModelTiers(resolverOpts));
  }
  if (!opts.tier) {
    return emitInvalidArgs("Provide --tier <orchestrator|bulk|cron|verifier-high|verifier-bulk> or --all.");
  }
  return emit(resolveModelTier({ ...resolverOpts, tier: opts.tier }));
}

function resolveRepoRelativeFile(repoRoot, relPath) {
  const root = path.resolve(repoRoot);
  const verdict = validateSafeRelativePath(relPath);
  if (!verdict.ok) return { ok: false, reason: "invalid-path" };
  const segments = verdict.value.split("/");
  let cur = root;
  for (const segment of segments) {
    cur = path.join(cur, segment);
    const rel = path.relative(root, cur);
    if (rel === "" || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      return { ok: false, reason: "escapes-repo" };
    }
  }
  return { ok: true, root, fullPath: cur, relPath: verdict.value };
}

function loadRuntimeProofFile(repoRoot, proofPath) {
  const resolved = resolveRepoRelativeFile(repoRoot, proofPath);
  if (!resolved.ok) {
    return {
      ok: false,
      code: "RUNTIME_PROOF_INVALID",
      message: `Runtime proof path "${proofPath}" is not a safe repo-relative path.`,
    };
  }
  const segments = resolved.relPath.split("/");
  let cur = resolved.root;
  for (let index = 0; index < segments.length; index += 1) {
    cur = path.join(cur, segments[index]);
    let st;
    try {
      st = fs.lstatSync(cur);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        return {
          ok: false,
          code: "RUNTIME_PROOF_MISSING",
          message: `Runtime proof file "${resolved.relPath}" is missing.`,
        };
      }
      return {
        ok: false,
        code: "RUNTIME_PROOF_INVALID",
        message: `Runtime proof file "${resolved.relPath}" could not be inspected.`,
      };
    }
    if (st.isSymbolicLink()) {
      return {
        ok: false,
        code: "RUNTIME_PROOF_INVALID",
        message: `Runtime proof path "${resolved.relPath}" must not contain symlinks.`,
      };
    }
    const last = index === segments.length - 1;
    if (last && !st.isFile()) {
      return {
        ok: false,
        code: "RUNTIME_PROOF_INVALID",
        message: `Runtime proof path "${resolved.relPath}" must be a regular file.`,
      };
    }
    if (!last && !st.isDirectory()) {
      return {
        ok: false,
        code: "RUNTIME_PROOF_INVALID",
        message: `Runtime proof path "${resolved.relPath}" has a non-directory ancestor.`,
      };
    }
  }
  let rootReal;
  let fullReal;
  try {
    rootReal = fs.realpathSync(resolved.root);
    fullReal = fs.realpathSync(resolved.fullPath);
  } catch {
    return {
      ok: false,
      code: "RUNTIME_PROOF_INVALID",
      message: `Runtime proof file "${resolved.relPath}" could not be resolved.`,
    };
  }
  const realRel = path.relative(rootReal, fullReal);
  const normRoot = process.platform === "win32" ? rootReal.toLowerCase() : rootReal;
  const normFull = process.platform === "win32" ? fullReal.toLowerCase() : fullReal;
  const normRel = path.relative(normRoot, normFull);
  if (!realRel || normRel === ".." || normRel.startsWith(`..${path.sep}`) || path.isAbsolute(normRel)) {
    return {
      ok: false,
      code: "RUNTIME_PROOF_INVALID",
      message: `Runtime proof file "${resolved.relPath}" escapes the repository root.`,
    };
  }
  let parsed;
  try {
    const raw = fs.readFileSync(resolved.fullPath, "utf8").replace(/^\uFEFF/, "");
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      code: "RUNTIME_PROOF_INVALID",
      message: `Runtime proof file "${resolved.relPath}" is malformed JSON.`,
    };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      code: "RUNTIME_PROOF_INVALID",
      message: `Runtime proof file "${resolved.relPath}" must contain a JSON object.`,
    };
  }
  if (parsed.schemaVersion !== 1) {
    return {
      ok: false,
      code: "RUNTIME_PROOF_INVALID",
      message: `Runtime proof file "${resolved.relPath}" must declare schemaVersion: 1.`,
    };
  }
  if (!parsed.hosts || typeof parsed.hosts !== "object" || Array.isArray(parsed.hosts)) {
    return {
      ok: false,
      code: "RUNTIME_PROOF_INVALID",
      message: `Runtime proof file "${resolved.relPath}" must declare a hosts object.`,
    };
  }
  return { ok: true, proof: parsed, relPath: resolved.relPath };
}

export function buildRuntimeProofReport(repoRoot, options = {}) {
  const defaults = DEFAULT_HARNESS_CONFIG.runtimeProof;
  const rawCfg = options && options.runtimeProof !== undefined
    ? options.runtimeProof
    : (options && options.cfg && options.cfg.runtimeProof !== undefined ? options.cfg.runtimeProof : defaults);
  const proofCfg = rawCfg && typeof rawCfg === "object" && !Array.isArray(rawCfg)
    ? { ...structuredClone(defaults), ...rawCfg }
    : structuredClone(defaults);
  const enabled = proofCfg.enabled === true;
  const declaredHosts = Array.isArray(proofCfg.hosts) ? proofCfg.hosts.filter((host) => typeof host === "string") : [];
  if (!enabled || declaredHosts.length === 0) {
    return {
      enabled,
      configured: false,
      declaredHosts,
      hosts: [],
      status: "not-configured",
      ok: true,
      warnings: [],
      checks: [],
    };
  }
  const nowMs = Number.isFinite(options && options.nowMs) ? options.nowMs : Date.now();
  const proofPath = typeof proofCfg.proofPath === "string" ? proofCfg.proofPath.replace(/\\/g, "/") : "";
  const base = {
    enabled: true,
    configured: true,
    declaredHosts,
    proofPath,
    hosts: declaredHosts.slice(),
  };
  const loaded = loadRuntimeProofFile(repoRoot, proofPath);
  if (!loaded.ok) {
    return {
      ...base,
      status: "fail",
      ok: false,
      checks: declaredHosts.map((host) => ({
        host,
        ok: false,
        problems: [{ code: loaded.code, message: loaded.message }],
      })),
      warnings: [loaded.code],
    };
  }
  const proof = loaded.proof;
  const requireAccelerator = proofCfg.requireAccelerator === true;
  const maxAgeHours = Number.isFinite(proofCfg.maxProofAgeHours) && proofCfg.maxProofAgeHours > 0
    ? proofCfg.maxProofAgeHours
    : defaults.maxProofAgeHours;
  const minUtilization = Number.isFinite(proofCfg.minGpuUtilizationPercent)
    ? proofCfg.minGpuUtilizationPercent
    : defaults.minGpuUtilizationPercent;
  const requiredRuntimes = Array.isArray(proofCfg.requiredRuntimes)
    ? proofCfg.requiredRuntimes.filter((name) => typeof name === "string" && name.trim().length > 0)
    : defaults.requiredRuntimes;
  const requiresAccelerator = requireAccelerator
    || requiredRuntimes.some((name) => name.toLowerCase() === "gpu");
  const maxAgeMs = maxAgeHours * MS_PER_HOUR;
  const warningSet = [];
  const addWarnings = (problems) => {
    for (const problem of problems) {
      if (!warningSet.includes(problem.code)) warningSet.push(problem.code);
    }
  };
  const checks = declaredHosts.map((host) => {
    const problems = [];
    if (!Object.prototype.hasOwnProperty.call(proof.hosts, host)) {
      problems.push({
        code: "RUNTIME_PROOF_MISSING_HOST",
        message: `Runtime proof is missing declared host "${host}" (never defaulting to the local host).`,
      });
    } else if (!proof.hosts[host] || typeof proof.hosts[host] !== "object" || Array.isArray(proof.hosts[host])) {
      problems.push({
        code: "RUNTIME_PROOF_INVALID",
        message: `Runtime proof entry for declared host "${host}" must be a JSON object.`,
      });
    } else {
      const entry = proof.hosts[host];
      const checkedAtRaw = entry.checkedAt;
      const checkedAtMs = typeof checkedAtRaw === "string" ? Date.parse(checkedAtRaw) : NaN;
      if (!Number.isFinite(checkedAtMs)) {
        problems.push({
          code: "RUNTIME_PROOF_STALE",
          message: `Runtime proof for host "${host}" has a missing or unparseable checkedAt timestamp.`,
        });
      } else {
        const ageMs = nowMs - checkedAtMs;
        if (ageMs > maxAgeMs) {
          problems.push({
            code: "RUNTIME_PROOF_STALE",
            message: `Runtime proof for host "${host}" is older than maxProofAgeHours=${maxAgeHours}.`,
          });
        } else if (ageMs < -RUNTIME_PROOF_FUTURE_TOLERANCE_MS) {
          problems.push({
            code: "RUNTIME_PROOF_STALE",
            message: `Runtime proof for host "${host}" has a checkedAt timestamp in the future.`,
          });
        }
      }
      const runtimes = entry.runtimes;
      for (const runtime of requiredRuntimes) {
        if (!runtimes || typeof runtimes !== "object" || Array.isArray(runtimes) || runtimes[runtime] !== true) {
          problems.push({
            code: "RUNTIME_ACCELERATOR_UNLINKED",
            message: `Runtime proof for host "${host}" does not confirm required runtime/capability "${runtime}" is true.`,
          });
        }
      }
      if (requiresAccelerator) {
        if (entry.cpuFallback === true) {
          problems.push({
            code: "RUNTIME_CPU_FALLBACK",
            message: `Runtime proof for host "${host}" reports cpuFallback=true; silent CPU or degraded fallback fails closed.`,
          });
        }
        if (typeof entry.device !== "string" || entry.device.trim().length === 0) {
          problems.push({
            code: "RUNTIME_CPU_FALLBACK",
            message: `Runtime proof for host "${host}" must declare a non-empty accelerator device name.`,
          });
        }
        const utilization = entry.gpuUtilizationPercent;
        if (
          typeof utilization !== "number"
          || !Number.isFinite(utilization)
          || utilization < minUtilization
          || utilization <= 0
        ) {
          problems.push({
            code: "RUNTIME_GPU_IDLE",
            message: `Runtime proof for host "${host}" has invalid or idle gpuUtilizationPercent (expected finite numeric >= max(minGpuUtilizationPercent=${minUtilization}, > 0)).`,
          });
        }
      }
    }
    addWarnings(problems);
    return { host, ok: problems.length === 0, problems };
  });
  const ok = checks.every((check) => check.ok);
  return {
    ...base,
    status: ok ? "pass" : "fail",
    ok,
    checks,
    warnings: warningSet,
  };
}

export async function collectWakeup(opts = {}, { nowMs = Date.now() } = {}) {
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const cfg = loadHarnessConfig(repoRoot);
  const cockpit = cfg.cockpit || "t3";
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const legacyProbesEnabled = opts.includeLegacy === true || cockpit !== "t3";
  const yellow = opts.yellow ?? cfg.tokenPressureYellow ?? DEFAULT_TOKEN_PRESSURE_YELLOW;
  const red = opts.red ?? cfg.tokenPressureRed ?? DEFAULT_TOKEN_PRESSURE_RED;
  const ageWarnMin = opts.ageWarnMin ?? cfg.agentAgeWarnMin ?? DEFAULT_AGENT_AGE_WARN_MIN;

  const [git, audit] = await Promise.all([
    gitReportAsync(repoRoot),
    auditDocsAsync(repoRoot, { cfg }),
  ]);
  const disk = diskReport([...resolveDiskTargets(repoRoot), os.tmpdir()], { minFreeGiB: opts.minSystemFreeGiB ?? cfg.minSystemFreeGiB ?? DEFAULT_MIN_SYSTEM_FREE_GIB });
  const worktrees = worktreeReport(repoRoot);
  const sessionState = readSessionStateFile(repoRoot);
  const sessionCfg = { ...cfg, agentAgeWarnMin: ageWarnMin };
  const sessionHealth = evaluateSessionHealth(sessionState.state, {
    cfg: sessionCfg,
    nowMs,
    parseError: sessionState.parseError,
    repoRoot,
    currentHeadSha: git.head,
  });
  const requirementBlockAudit = auditRequirementBlocks(repoRoot, { cfg, strict: Boolean(opts.strict) });
  const runtimeProof = buildRuntimeProofReport(repoRoot, { runtimeProof: cfg.runtimeProof, nowMs });
  const recordedModelTier = sessionState.state && typeof sessionState.state.modelTier === "string"
    ? sessionState.state.modelTier.trim()
    : null;
  const recordedActualModel = sessionState.state && typeof sessionState.state.actualModel === "string"
    ? sessionState.state.actualModel.trim()
    : null;
  let modelVerification = null;
  if (recordedModelTier && recordedActualModel) {
    try {
      modelVerification = verifyModelDispatch({
        repoRoot,
        tier: recordedModelTier,
        actual: recordedActualModel,
        projectId: opts.projectId ?? null,
        localConfigPath: opts.localConfigPath ?? null,
        globalConfigPath: opts.globalConfigPath ?? null,
        t3SettingsPath: opts.t3SettingsPath ?? null,
        env: opts.env,
        homedir: opts.homedir,
      });
    } catch (err) {
      modelVerification = {
        ok: false,
        code: MODEL_CODES.UNRESOLVED,
        tier: recordedModelTier,
        expected: null,
        actual: null,
        error: err && err.message ? err.message : String(err),
        remediation: "Check the recorded modelTier/actualModel in .cache/overwatch-session.json and the local model config paths.",
      };
    }
  }

  let inboxSummary = {
    skipped: true,
    reason: "disabled-in-t3-cockpit",
    ready: 0,
    settling: 0,
    staging: 0,
    staleReady: [],
    watcherAlive: false,
  };
  if (legacyProbesEnabled || opts.probeInbox === true) {
    const watchdogMod = await tryImportSibling("inbox-watchdog.mjs");
    if (watchdogMod) {
      const inbox = watchdogMod.scanInboxDetailed(repoRoot, { nowMs });
      const health = watchdogMod.collectHealth(repoRoot, { nowMs });
      const staleThresholdSec = Number.isFinite(Number(cfg.stalePacketWarnSec))
        ? Number(cfg.stalePacketWarnSec)
        : watchdogMod.DEFAULT_STALE_READY_SEC;
      const staleReady = inbox.ready.filter((packet) => packet.ageSec >= staleThresholdSec);
      inboxSummary = {
        skipped: false,
        ready: inbox.ready.length,
        settling: inbox.settling.length,
        staging: inbox.staged.length,
        staleReady: staleReady.map((p) => p.id),
        watcherAlive: Boolean(health.watcher && health.watcher.alive),
      };
    } else {
      inboxSummary = {
        skipped: true,
        reason: "inbox-watchdog-not-installed",
        ready: 0,
        settling: 0,
        staging: 0,
        staleReady: [],
        watcherAlive: false,
      };
    }
  }

  const receiptMaxAgeHours = opts.receiptMaxAgeHours
    ?? opts.staleHours
    ?? opts.indexMaxAgeHours
    ?? cfg.driveIndexMaxAgeHours
    ?? DEFAULT_DRIVE_INDEX_MAX_AGE_HOURS;
  const midwaveLagWarnHours = opts.midwaveLagWarnHours
    ?? cfg.drive?.midwaveLagWarnHours
    ?? DEFAULT_DRIVE_MIDWAVE_LAG_WARN_HOURS;
  const driveReceipt = buildDriveReceiptReport(repoRoot, {
    git,
    maxAgeHours: receiptMaxAgeHours,
    midwaveLagWarnHours,
    nowMs,
  });
  const redactPaths = Boolean(opts.redactPaths);
  const redactWorktreePath = (wtPath) => {
    if (!redactPaths || typeof wtPath !== "string" || !wtPath) return wtPath;
    const resolvedWt = path.resolve(wtPath);
    const eq = process.platform === "win32"
      ? resolvedWt.toLowerCase() === repoRoot.toLowerCase()
      : resolvedWt === repoRoot;
    return eq ? "<repo>" : "<worktree>";
  };
  const visibleWorktrees = {
    ...worktrees,
    worktrees: worktrees.worktrees.map((wt) => (redactPaths ? { ...wt, path: redactWorktreePath(wt.path) } : wt)),
  };
  const report = {
    generatedAt: new Date(nowMs).toISOString(),
    repo: repoRoot,
    cockpit,
    t3Mode,
    git,
    disk,
    audit: {
      docsCount: audit.docsCount,
      brokenLinks: audit.brokenLinks.length,
      leaks: audit.leaks.length,
      encodingIssues: audit.encodingIssues.length,
      forbiddenTerms: Array.isArray(audit.forbiddenTerms) ? audit.forbiddenTerms.length : 0,
      operatorWordsBytes: audit.owSize,
      underCap: audit.owUnder15KB,
      privacyFindings: audit.privacy ? audit.privacy.findings.length : 0,
      privacyAllowed: audit.privacy ? (audit.privacy.allowedCount || 0) : 0,
      privacyTruncated: Boolean(audit.privacy && audit.privacy.truncated),
      aiPackets: Array.isArray(audit.aiPackets) ? audit.aiPackets.length : 0,
    },
    worktrees: {
      baseBranch: worktrees.baseBranch,
      count: worktrees.worktrees.length,
      superseded: worktrees.worktrees.filter((wt) => wt.superseded).map((wt) => redactWorktreePath(wt.path)),
      dirty: worktrees.worktrees.filter((wt) => wt.dirtyTracked > 0 || wt.untracked > 0).map((wt) => redactWorktreePath(wt.path)),
      removable: worktrees.worktrees.filter((wt) => wt.removable).map((wt) => redactWorktreePath(wt.path)),
    },
    inbox: inboxSummary,
    sessionHealth,
    modelVerification,
    requirementBlockAudit,
    runtimeProof,
    opencode: { skipped: true, reachable: null, reason: "disabled-in-t3-cockpit" },
    antigravity: { status: "SKIPPED", skipped: true, reason: "disabled-in-t3-cockpit" },
    t3: null,
    warnings: [],
    drive: {
      lock: inspectSyncLock(),
      index: driveIndexReport({ indexPath: findDriveIndex(repoRoot, opts.index), maxAgeHours: opts.indexMaxAgeHours ?? cfg.driveIndexMaxAgeHours ?? DEFAULT_DRIVE_INDEX_MAX_AGE_HOURS, nowMs }),
      receipt: driveReceipt.report,
    },
  };

  if (legacyProbesEnabled || Boolean(opts.openCodeClient)) {
    const ocMod = await tryImportSibling("opencode-ctl.mjs");
    if (!ocMod && !opts.openCodeClient) {
      report.opencode = { skipped: true, reachable: null, reason: "opencode-ctl-not-installed" };
    } else {
      const openCodeTransport = cfg.openCodeTransport || "auto";
      try {
        const scope = ocMod ? ocMod.buildScope(repoRoot) : { dirs: [repoRoot] };
        const client = opts.openCodeClient || (openCodeTransport === "cli"
          ? new ocMod.CliOpenCodeClient({
              env: process.env,
              timeoutMs: cfg.openCodeCliTimeoutMs || DEFAULT_OPENCODE_CLI_TIMEOUT_MS,
              cwd: repoRoot,
            })
          : new ocMod.OpenCodeClient({
              baseUrl: (process.env.OPENCODE_SERVER_URL || ocMod.DEFAULT_BASE_URL).replace(/\/+$/, ""),
              password: process.env.OPENCODE_SERVER_PASSWORD || "",
              timeoutMs: opts.timeoutMs || cfg.openCodeProbeTimeoutMs || DEFAULT_OPENCODE_PROBE_TIMEOUT_MS,
            }));
        const sessions = await client.scopedActive(scope);
        const described = [];
        const dwellMs = ocMod ? ocMod.permissionDwellMs(cfg) : DEFAULT_PERMISSION_DWELL_MS;
        const dwellSeen = ocMod ? ocMod.readPermissionDwell(repoRoot) : {};
        const dwellState = {};
        let permissionBlocked = 0;
        for (const info of sessions) {
          let usage = null;
          try {
            usage = await client.request("GET", `/api/experimental/session/${encodeURIComponent(info.id)}/context/usage`);
          } catch {}
          if (ocMod) described.push(ocMod.describeSession(info, { yellow, red, usage, nowMs }));
          try {
            const res = await client.request("GET", `/api/session/${encodeURIComponent(info.id)}/permission`);
            const pending = res && Array.isArray(res.data) ? res.data : [];
            if (ocMod) {
              const dwell = ocMod.evaluatePermissionDwell(pending, dwellSeen[info.id], { nowMs, dwellMs });
              dwellState[info.id] = dwell.next;
              permissionBlocked += dwell.settled.length;
            }
          } catch {}
        }
        if (ocMod) ocMod.writePermissionDwell(repoRoot, dwellState);
        const dedupPlans = ocMod ? ocMod.chooseDedupKeepers(sessions) : [];
        report.opencode = {
          skipped: false,
          reachable: true,
          transport: client.transport || (openCodeTransport === "cli" ? "cli" : "http"),
          liveness: described.length === 0 ? "unknown" : "known",
          scope: scope.dirs,
          count: described.length,
          permissionBlocked,
          sessions: described.map((s) => ({
            ...s,
            ageWarning: Number.isFinite(s.ageMinutes) ? s.ageMinutes >= ageWarnMin : false,
          })),
          duplicateGroups: dedupPlans,
        };
      } catch (err) {
        report.opencode = { skipped: false, reachable: false, message: err && err.message ? err.message : String(err) };
      }
    }
  }

  if (legacyProbesEnabled || Boolean(opts.agHome)) {
    try {
      report.antigravity = await inspectAntigravity({
        agHome: opts.agHome,
        nowMs,
        activeWindowMin: opts.activeWindowMin || DEFAULT_ACTIVE_WINDOW_MIN,
        yellow,
        red,
        ageWarnMin,
      });
    } catch (err) {
      report.antigravity = { status: "UNKNOWN", reason: err && err.message ? err.message : String(err) };
    }
  }

  try {
    const t3TimeoutMs = cfg.t3CliTimeoutMs || DEFAULT_T3_CLI_TIMEOUT_MS;
    if (opts.t3Probe) {
      report.t3 = await opts.t3Probe({ repoRoot, cfg, timeoutMs: t3TimeoutMs, nowMs });
    } else if (t3Mode === "disabled") {
      report.t3 = {
        status: T3_STATUS.DISABLED,
        mode: "disabled",
        healthy: true,
        bin: null,
        version: null,
        reachable: false,
        projectId: null,
        threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
        worktrees: [],
        reason: "t3-disabled-by-config",
      };
    } else if (t3Mode === "mcp" && !opts.t3Bin && !opts.t3Runner) {
      report.t3 = buildMcpT3Report(visibleWorktrees, "mcp");
    } else {
      const probed = await probeT3({
        repoRoot,
        cfg,
        timeoutMs: t3TimeoutMs,
        runner: opts.t3Runner,
        git: opts.gitRunner,
        t3Bin: opts.t3Bin,
        nowMs,
      });
      if (
        t3Mode === "auto" &&
        !opts.t3Bin &&
        !cfg.t3Bin &&
        (probed.status === T3_STATUS.ABSENT || probed.status === T3_STATUS.UNSUPPORTED_SHIM)
      ) {
        report.t3 = buildMcpT3Report(visibleWorktrees, "auto");
      } else {
        const sanitizedWorktrees = redactPaths && Array.isArray(probed.worktrees)
          ? probed.worktrees.map((wt) => (wt && typeof wt === "object" ? { ...wt, path: redactWorktreePath(wt.path) } : wt))
          : probed.worktrees;
        report.t3 = { mode: t3Mode, ...probed, worktrees: sanitizedWorktrees };
      }
    }
  } catch (err) {
    report.t3 = {
      status: T3_STATUS.DEGRADED,
      mode: t3Mode,
      bin: null,
      version: null,
      reachable: false,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees: [],
      reason: err && err.message ? err.message : String(err),
    };
  }

  const t3Warnings = [];
  if (report.t3 && report.t3.status === T3_STATUS.OK) {
    if (report.t3.threads.needsInput > 0) t3Warnings.push("T3_THREAD_NEEDS_INPUT");
    if (report.t3.threads.stale > 0) t3Warnings.push("T3_THREAD_STALE");
    if (report.t3.threads.duplicateWriters.length > 0) t3Warnings.push("T3_DUPLICATE_WRITERS");
  }
  const t3CronHijack = Boolean(report.t3 && report.t3.cronHijackRisk === true);
  const warningSet = [...t3Warnings, ...(Array.isArray(sessionHealth.warnings) ? sessionHealth.warnings : [])];
  for (const warning of driveReceipt.warnings) {
    if (!warningSet.includes(warning)) warningSet.push(warning);
  }
  for (const warning of runtimeProof.warnings) {
    if (!warningSet.includes(warning)) warningSet.push(warning);
  }
  if (t3CronHijack && !warningSet.includes("CRON_HIJACK_RISK")) warningSet.push("CRON_HIJACK_RISK");
  const modelWarning = modelVerification && modelVerification.ok === false
    ? (modelVerification.code || MODEL_CODES.MISMATCH)
    : null;
  if (modelWarning && !warningSet.includes(modelWarning)) warningSet.push(modelWarning);
  let requirementWarning = null;
  if (requirementBlockAudit.enabled && requirementBlockAudit.findings.length > 0) {
    const samples = requirementBlockAudit.findings.slice(0, MAX_DOCTOR_SAMPLE_ERRORS).map((f) => `${f.file}:${f.line} [${f.marker}]`);
    const extra = requirementBlockAudit.findings.length - samples.length;
    requirementWarning = `REQUIREMENT_BLOCKS: ${requirementBlockAudit.findings.length} unacknowledged marker(s) (${samples.join(", ")}${extra > 0 ? `, +${extra} more` : ""})`;
    warningSet.push(requirementWarning);
  }
  report.warnings = warningSet;

  const critical = [];
  if (disk.rows.some((row) => row.low)) critical.push("DISK_LOW");
  if (report.audit.leaks > 0) critical.push("PRIVACY_LEAKS");
  if (report.audit.brokenLinks > 0) critical.push("BROKEN_LINKS");
  if (report.audit.encodingIssues > 0) critical.push("ENCODING_CORRUPTION");
  if (report.audit.forbiddenTerms > 0) critical.push("FORBIDDEN_HARNESS_TERMS");
  if (report.audit.aiPackets > 0) critical.push("AI_PACKET_POLLUTION");
  if (report.opencode && !report.opencode.skipped && report.opencode.reachable && report.opencode.duplicateGroups.length > 0) critical.push("DUPLICATE_WRITERS");
  if (report.opencode && !report.opencode.skipped && report.opencode.reachable && report.opencode.permissionBlocked > 0) critical.push("PERMISSION_BLOCKED");
  if (report.opencode && !report.opencode.skipped && report.opencode.reachable && report.opencode.sessions.some((s) => s.pressure === "RED")) critical.push("CONTEXT_RED");
  if (report.antigravity && !report.antigravity.skipped && report.antigravity.pressure === "RED") critical.push("ANTIGRAVITY_RED");
  if (report.inbox && !report.inbox.skipped && report.inbox.staleReady.length > 0 && !report.inbox.watcherAlive) critical.push("STALE_INBOX_NO_WATCHER");
  if ((sessionHealth.cronHijackRisk === true || t3CronHijack) && !critical.includes("CRON_HIJACK_RISK")) critical.push("CRON_HIJACK_RISK");
  if (sessionHealth.compacted === true && !critical.includes("SESSION_COMPACTED")) critical.push("SESSION_COMPACTED");
  if (runtimeProof.ok === false) {
    for (const warning of runtimeProof.warnings) {
      if (!critical.includes(warning)) critical.push(warning);
    }
  }
  if (requirementWarning && !requirementBlockAudit.ok && !critical.includes("REQUIREMENT_BLOCKS")) critical.push("REQUIREMENT_BLOCKS");
  if (cfg.t3WakeupCritical === true) {
    for (const warning of t3Warnings) {
      if (!critical.includes(warning)) critical.push(warning);
    }
  }
  if (modelWarning && opts.strict === true && !critical.includes(modelWarning)) critical.push(modelWarning);
  if (sessionHealth.cronRotationDue === true && opts.strict === true && !critical.includes("CRON_ROTATION_DUE")) critical.push("CRON_ROTATION_DUE");
  if (sessionHealth.successorGap === true && opts.strict === true && !critical.includes("SUCCESSOR_NOT_RUNNING")) critical.push("SUCCESSOR_NOT_RUNNING");
  if (sessionHealth.violationEscalationRequired === true && opts.strict === true && !critical.includes("VIOLATION_ESCALATION_REQUIRED")) critical.push("VIOLATION_ESCALATION_REQUIRED");
  report.critical = critical;
  report.ok = critical.length === 0;
  return report;
}

function formatSessionHealthLine(health) {
  if (!health || typeof health !== "object") return null;
  if (!health.present) {
    return health.parseError
      ? `Session: unreadable (${health.parseError})`
      : `Session: no state (${health.stateFile || SESSION_STATE_REL})`;
  }
  const bits = [
    `age=${health.ageMin === null ? "?" : `${health.ageMin}m`}`,
    `runs=${health.runCount}`,
    `items=${health.itemCount}`,
    `cronRuns=${health.cronRuns ?? 0}`,
    `cronItems=${health.cronItems ?? 0}`,
    `workers=${health.activeWorkers}`,
    `verifiers=${health.activeVerifiers}`,
    `backlog=${health.backlogOpen ? "open" : "clear"}`,
    `cron=${health.cronThreadRole || "unset"}`,
  ];
  if (health.rotationRequired) bits.push(`ROTATE(${health.rotationReasons.join(",")})`);
  if (health.compacted === true) {
    bits.push("compacted=true");
    bits.push("SESSION_COMPACTED");
  }
  if (health.queuedStaleCount > 0) {
    bits.push(`queuedStale=${health.queuedStaleCount}`);
    bits.push("STALE_QUEUE_CALLBACKS");
  }
  if (Array.isArray(health.stalledWorkers) && health.stalledWorkers.length > 0) {
    bits.push(`STALLED=${health.stalledWorkers.map((row) => `${row.name}:${row.idleMin}`).join(",")}`);
  }
  if (health.parallelismDeficit) bits.push("PARALLELISM_DEFICIT");
  if (health.researchStale) bits.push("RESEARCH_STALE");
  if (health.cronHijackRisk) bits.push("CRON_HIJACK_RISK");
  if (health.cronRotationDue) {
    const maxRuns = health.thresholds ? health.thresholds.maxCronRuns : DEFAULT_SESSION_THRESHOLDS.maxCronRuns;
    const maxItems = health.thresholds ? health.thresholds.maxCronItems : DEFAULT_SESSION_THRESHOLDS.maxCronItems;
    bits.push(`CRON_ROTATION_DUE(runs=${health.cronRuns}/${maxRuns},items=${health.cronItems}/${maxItems}; rotate the single T3-side supervisor thread and run read-only sweeps from repo root)`);
  }
  if (health.successorGap === true) {
    bits.push("SUCCESSOR_NOT_RUNNING(confirm successor thread status is running via t3_thread_list before settle)");
  }
  if (health.violationCode) {
    bits.push(`violation=${health.violationCode} violationStreak=${health.violationStreak ?? 0}`);
  }
  if (health.violationEscalationRequired === true) {
    const code = health.violationCode || "VIOLATION";
    bits.push(`VIOLATION_ESCALATION_REQUIRED(${code} streak=${health.violationStreak ?? 2}; dispatch a bounded cleanup worker)`);
  }
  if (Array.isArray(health.warnings)) {
    for (const code of ["THRASH_TWO_STRIKE", "CHECKPOINT_SHA_UNRESOLVED", "STATE_OSCILLATION_LOOP"]) {
      if (health.warnings.includes(code)) bits.push(code);
    }
  }
  return `Session: ${bits.join(" ")}`;
}

export function formatWakeup(report) {
  const lines = [];
  const g = report.git;
  lines.push(`Agent Overwatch wakeup - ${report.generatedAt}`);
  lines.push(`Repo: ${report.repo} (${g.branch || "detached"} @ ${g.head || "?"}; dirty ${g.dirtyTracked}) [cockpit=${report.cockpit || "t3"}, t3.mode=${report.t3Mode || "mcp"}]`);
  for (const row of report.disk.rows) {
    lines.push(`Disk: ${row.path} free=${row.freeGiB === null ? "?" : row.freeGiB} GiB${row.low ? " LOW" : ""}`);
  }
  const a = report.audit;
  lines.push(`Audit: docs=${a.docsCount} broken=${a.brokenLinks} leaks=${a.leaks} encoding=${a.encodingIssues} forbiddenTerms=${a.forbiddenTerms || 0} privacyFindings=${a.privacyFindings} aiPackets=${a.aiPackets} operator-words=${a.operatorWordsBytes}B${a.underCap ? "" : " OVER-CAP"}`);
  const w = report.worktrees;
  lines.push(`Worktrees: ${w.count}${w.superseded.length ? ` | superseded: ${w.superseded.join(", ")}` : ""}${w.dirty.length ? ` | dirty: ${w.dirty.join(", ")}` : ""}${w.removable.length ? ` | removable: ${w.removable.join(", ")}` : ""}`);
  const i = report.inbox;
  if (i && !i.skipped) {
    lines.push(`Inbox: ready=${i.ready} settling=${i.settling} staging=${i.staging} watcher=${i.watcherAlive ? "alive" : "down"}${i.staleReady.length ? ` STALE=${i.staleReady.join(",")}` : ""}`);
  }
  if (report.opencode && !report.opencode.skipped) {
    if (report.opencode.reachable) {
      const o = report.opencode;
      lines.push(`OpenCode: ${o.count} active${o.duplicateGroups.length ? ` | DUPLICATES: ${o.duplicateGroups.map((d) => d.directory).join(", ")}` : ""}${o.permissionBlocked > 0 ? ` | BLOCKED: ${o.permissionBlocked}` : ""}`);
      for (const s of o.sessions) {
        lines.push(`  ${s.id} | ${s.ageMinutes}m${s.ageWarning ? " AGE-WARN" : ""} | ${s.pressure} ${s.tokens === null ? "?" : s.tokens} | ${s.model} | ${s.directory}`);
      }
    } else {
      lines.push(`OpenCode: unreachable (${report.opencode.message})`);
    }
  }
  const ag = report.antigravity;
  if (ag && !ag.skipped) {
    if (ag.status === "UNKNOWN") lines.push(`Antigravity: UNKNOWN (${ag.reason})`);
    else lines.push(`Antigravity: ${ag.status} composite=${JSON.stringify(ag.composite)} tokens=${ag.tokens === null ? "?" : ag.tokens} ${ag.pressure} lastWrite=${ag.lastWriteMinutes}m`);
  }
  if (
    report.inbox && report.inbox.skipped &&
    report.opencode && report.opencode.skipped &&
    report.antigravity && report.antigravity.skipped
  ) {
    lines.push(`Legacy probes: disabled (cockpit=${report.cockpit || "t3"})`);
  }
  const t3 = report.t3;
  if (t3) {
    if (t3.status === T3_STATUS.MCP) {
      lines.push(`T3: MCP (healthy; orchestrated via T3 Code MCP, worktrees=${Array.isArray(t3.worktrees) ? t3.worktrees.length : 0})`);
    } else if (t3.status === T3_STATUS.OK) {
      const threads = t3.threads || { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] };
      lines.push(
        `T3: OK ${t3.version || "?"} running=${threads.running} needsInput=${threads.needsInput} stale=${threads.stale} ` +
          `worktrees=${Array.isArray(t3.worktrees) ? t3.worktrees.length : 0}`,
      );
    } else {
      lines.push(`T3: ${t3.status}${t3.reason ? ` (${t3.reason})` : ""}`);
    }
  }
  const sessionLine = formatSessionHealthLine(report.sessionHealth);
  if (sessionLine) lines.push(sessionLine);
  if (report.modelVerification && typeof report.modelVerification === "object") {
    const mv = report.modelVerification;
    const mvDetail = Array.isArray(mv.reasons) && mv.reasons.length > 0 ? ` [${mv.reasons.join(",")}]` : "";
    lines.push(`Model: tier=${mv.tier || "?"} ${mv.code || (mv.ok ? MODEL_CODES.MATCH : MODEL_CODES.MISMATCH)}${mv.ok ? ` source=${mv.source || "?"}` : mvDetail}`);
  }
  if (report.requirementBlockAudit && typeof report.requirementBlockAudit === "object") {
    const rb = report.requirementBlockAudit;
    const rbText = !rb.enabled
      ? "disabled"
      : (rb.findings.length === 0
        ? "clean (0 markers)"
        : `${rb.findings.length} unacknowledged marker(s)${rb.ok ? " (advisory)" : " FAIL"}`);
    lines.push(`Requirement Blocks: ${rbText}`);
  }
  if (report.runtimeProof && typeof report.runtimeProof === "object") {
    const rp = report.runtimeProof;
    const rpHosts = Array.isArray(rp.declaredHosts) ? rp.declaredHosts : [];
    const rpHostText = rpHosts.length === 0 ? "none" : rpHosts.join(",");
    const rpProof = typeof rp.proofPath === "string" && rp.proofPath ? ` proof=${rp.proofPath}` : "";
    const rpCodes = Array.isArray(rp.warnings) && rp.warnings.length > 0 ? ` codes=${rp.warnings.join(",")}` : "";
    lines.push(`Runtime Proof: ${rp.status} hosts=${rpHostText}${rpProof}${rpCodes}`);
  }
  if (Array.isArray(report.warnings) && report.warnings.length > 0) lines.push(`Warnings: ${report.warnings.join(", ")}`);
  const d = report.drive;
  const driveIndexTail = d.index.present
    ? ` | INDEX age=${d.index.ageHours}h${d.index.stale ? " STALE" : ""}`
    : (d.receipt && d.receipt.present
      ? ` | receipt=${d.receipt.head || "?"} (${d.receipt.stale ? "STALE" : "fresh"})`
      : " | INDEX not found");
  lines.push(`Drive: lock=${d.lock.present ? `${d.lock.alive ? "held" : "stale"} pid=${d.lock.pid}` : "free"}${driveIndexTail}`);
  if (d.receipt && d.receipt.present) {
    const r = d.receipt;
    lines.push(`Drive Receipt: head=${r.head || "?"} age=${r.ageHours === null ? "?" : `${r.ageHours}h`}${r.stale ? " STALE" : ""}${r.dirty ? " DIRTY" : ""} files=${r.files === null ? "?" : r.files} mode=${r.mode || "?"}`);
  }
  lines.push(report.ok ? "Status: OK" : `Status: ATTENTION (${report.critical.join(", ")})`);
  return lines.join("\n");
}

async function resolveDoctorToolFiles(cockpit = "t3") {
  return resolveToolFilesForCockpit(cockpit);
}

function isOverwatchPackageRepo(repoRoot) {
  try {
    const pkgPath = path.join(repoRoot, "package.json");
    if (!fs.existsSync(pkgPath)) return false;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8").replace(/^\uFEFF/, ""));
    return pkg && pkg.name === "agent-overwatch" && fs.existsSync(path.join(repoRoot, "harness", "tools", "overwatch.mjs"));
  } catch {
    return false;
  }
}

function isRegularRepoFile(repoRoot, fullPath) {
  try {
    const st = fs.lstatSync(fullPath);
    if (st.isSymbolicLink() || !st.isFile()) return false;
    const rootReal = fs.realpathSync(repoRoot);
    const fullReal = fs.realpathSync(fullPath);
    const normRoot = process.platform === "win32" ? rootReal.toLowerCase() : rootReal;
    const normFull = process.platform === "win32" ? fullReal.toLowerCase() : fullReal;
    const rel = path.relative(normRoot, normFull);
    return rel !== "" && !isRelativeEscape(rel);
  } catch {
    return false;
  }
}

function cronEveryMsLiteral(line) {
  const values = [];
  EVERY_MS_LITERAL_RE.lastIndex = 0;
  let match;
  while ((match = EVERY_MS_LITERAL_RE.exec(line)) !== null) {
    values.push(Number(match[1]));
  }
  return values;
}

function isCronStructuralBoundary(line) {
  const trimmed = String(line ?? "").trim();
  return trimmed === "" || /^\s*(?:\||#|(?:[-*+]|\d+\.)\s)/.test(line);
}

function isDedicatedCronLine(line) {
  return /\bdedicated\s+(?:t3\s+)?cron\b/i.test(line)
    || /\bcron-supervisor\b/i.test(line)
    || /\b(?:single|dedicated)\s+t3(?:-|\s+)side\s+(?:skeptical\s+)?supervisor\b/i.test(line)
    || /\bsupervisor\s+thread\s+only\b/i.test(line);
}

function hasNegativeCronFraming(lines, index) {
  const line = lines[index];
  if (CRON_NEGATIVE_FRAMING_RE.test(line)) return true;
  // Inherit negative framing across wrapped continuation lines in the same paragraph/bullet.
  if (isCronStructuralBoundary(line)) return false;
  const floor = Math.max(0, index - CRON_AUDIT_LINE_WINDOW);
  for (let j = index - 1; j >= floor; j--) {
    const prev = lines[j];
    const prevTrimmed = prev.trim();
    if (prevTrimmed === "" || /^\s*(?:\||#)/.test(prev) || /[.!?;:]$/.test(prevTrimmed)) break;
    if (CRON_NEGATIVE_FRAMING_RE.test(prev)) return true;
    if (isCronStructuralBoundary(prev)) break;
  }
  return false;
}

// Deterministic detector for contradictory or legacy T3 cron governance. It reads the
// canonical supervision surfaces plus the gitignored session record, and ignores every
// prohibition, historical migration, and Gemini Web floor sentence so a healthy repository
// (including agent-overwatch itself) reports zero findings.
export function auditCronGovernance(repoRoot = process.cwd()) {
  const root = path.resolve(repoRoot);
  const findings = [];
  for (const rel of CRON_AUDIT_FILES) {
    const fullPath = path.join(root, rel);
    if (!isRegularRepoFile(root, fullPath)) continue;
    let text;
    try {
      text = fs.readFileSync(fullPath, "utf8");
    } catch {
      continue;
    }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (hasNegativeCronFraming(lines, i)) continue;
      const hasFresh = FRESH_SESSION_TRUE_RE.test(line) || FRESH_SESSION_PAREN_TRUE_RE.test(line);
      if (hasFresh) {
        const dedicated = isDedicatedCronLine(line);
        const sameLine = BIND_CURRENT_TRUE_RE.test(line) || (!dedicated && MAIN_ORCHESTRATOR_RE.test(line));
        let counterpart = false;
        if (!sameLine) {
          const backFloor = Math.max(0, i - CRON_AUDIT_LINE_WINDOW);
          for (let j = i - 1; j >= backFloor; j--) {
            if (isCronStructuralBoundary(lines[j + 1])) break;
            if (lines[j].trim() === "" || /^\s*(?:\||#)/.test(lines[j])) break;
            if (hasNegativeCronFraming(lines, j)) continue;
            if (BIND_CURRENT_TRUE_RE.test(lines[j]) || (!dedicated && MAIN_ORCHESTRATOR_RE.test(lines[j]))) {
              counterpart = true;
              break;
            }
          }
          if (!counterpart && !/^\s*(?:\||#)/.test(line)) {
            const fwdCeil = Math.min(lines.length - 1, i + CRON_AUDIT_LINE_WINDOW);
            for (let j = i + 1; j <= fwdCeil; j++) {
              if (isCronStructuralBoundary(lines[j])) break;
              if (hasNegativeCronFraming(lines, j)) continue;
              if (BIND_CURRENT_TRUE_RE.test(lines[j]) || (!dedicated && MAIN_ORCHESTRATOR_RE.test(lines[j]))) {
                counterpart = true;
                break;
              }
            }
          }
        }
        if (sameLine || counterpart) {
          findings.push({
            code: "CRON_MAIN_FRESH_SESSION",
            file: rel,
            line: i + 1,
            message: "prescribes freshSession: true bound to the Main Orchestrator instead of the dedicated root-bound Single T3-Side Supervisor thread",
          });
        }
      }
      const intervalValues = cronEveryMsLiteral(line);
      if (intervalValues.length === 0) continue;
      const migrationMatch = /\bfrom\b[^.]*\bto\b([\s\S]*)$/i.exec(line);
      const migrationTargets = migrationMatch ? cronEveryMsLiteral(migrationMatch[1]) : [];
      const migration =
        Boolean(migrationMatch) &&
        ((migrationTargets.length > 0 && migrationTargets.every((value) => value <= DEFAULT_T3_CRON_INTERVAL_MS)) ||
          (migrationTargets.length === 0 && /\b(?:15\s*-?\s*min(?:ute)?s?|20\s*-?\s*min(?:ute)?s?|900000|1200000)\b/i.test(migrationMatch[1])));
      if (migration) continue;
      const valuesToReport = migrationMatch && migrationTargets.length > 0 ? migrationTargets : intervalValues;
      for (const value of valuesToReport) {
        if (value > DEFAULT_T3_CRON_INTERVAL_MS) {
          findings.push({
            code: "CRON_T3_INTERVAL_TOO_LONG",
            file: rel,
            line: i + 1,
            message: `everyMs ${value} exceeds the ${DEFAULT_T3_CRON_INTERVAL_MS} ms (${DEFAULT_T3_CRON_INTERVAL_MIN}-minute) Single T3-Side Supervisor default`,
          });
        }
      }
    }
  }

  const sessionRel = SESSION_STATE_REL;
  const sessionFull = path.join(root, sessionRel);
  if (isRegularRepoFile(root, sessionFull)) {
    try {
      const raw = fs.readFileSync(sessionFull, "utf8");
      const parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
      if (parsed && parsed.cronThreadRole === "main-orchestrator") {
        const lines = raw.split(/\r?\n/);
        const idx = lines.findIndex((line) => /"cronThreadRole"\s*:\s*"main-orchestrator"/.test(line));
        findings.push({
          code: "CRON_MAIN_FRESH_SESSION",
          file: sessionRel,
          line: idx >= 0 ? idx + 1 : 1,
          message: "session record binds the supervisor to the Main Orchestrator instead of the dedicated Single T3-Side Supervisor thread",
        });
      }
    } catch {
      // A malformed or unreadable session record is not a governance finding.
    }
  }

  return { status: findings.length === 0 ? "PASS" : "WARN", findings };
}

function stripOuterQuotes(value) {
  const text = String(value ?? "").trim();
  if (text.length >= 2 && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))) {
    return text.slice(1, -1).trim();
  }
  return text;
}

function isFullyQuoted(value) {
  const text = String(value ?? "").trim();
  if (text.length < 2) return false;
  const quote = text[0];
  if ((quote !== '"' && quote !== "'") || !text.endsWith(quote)) return false;
  return !text.slice(1, -1).includes(quote);
}

function isAbsoluteForPlatform(value, platform) {
  const text = String(value ?? "");
  return platform === "win32" ? path.win32.isAbsolute(text) : path.posix.isAbsolute(text);
}

function looksLikeExplicitPath(value, platform) {
  const text = String(value ?? "");
  if (platform === "win32") return /[\\/]/.test(text) || path.win32.isAbsolute(text);
  return text.includes("/") || path.posix.isAbsolute(text);
}

function osDriveForPath(value, platform, env) {
  if (platform !== "win32") return null;
  const text = String(value ?? "");
  if (!path.win32.isAbsolute(text)) return null;
  const root = path.win32.parse(text).root;
  if (!root) return null;
  const drive = root.replace(/[\\/]+$/, "").toUpperCase();
  const systemDrive = String(env.SystemDrive || "C:").replace(/[\\/]+$/, "").toUpperCase();
  return drive === systemDrive ? systemDrive : null;
}

function defaultResolveCommand(command, { platform = process.platform, env = process.env } = {}) {
  const cmd = String(command ?? "").trim();
  if (!cmd) return false;
  const probe = platform === "win32" ? "where" : "which";
  const res = spawnSync(probe, [cmd], {
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
    shell: false,
    timeout: CACHE_ENV_PROBE_TIMEOUT_MS,
    maxBuffer: PROCESS_PROBE_MAX_BUFFER,
  });
  return !res.error && res.status === 0 && String(res.stdout || "").trim().length > 0;
}

// Deterministic build-cache environment audit. Every OS touchpoint is injectable so unit and
// property tests never read the host PATH, filesystem, or platform.
export function auditBuildCacheEnv(env = process.env, options = {}) {
  const environment = env && typeof env === "object" ? env : {};
  const platform = options.platform || process.platform;
  const pathExists = typeof options.pathExists === "function" ? options.pathExists : (target) => fs.existsSync(target);
  const resolveCommand =
    typeof options.resolveCommand === "function"
      ? options.resolveCommand
      : (command) => defaultResolveCommand(command, { platform, env: environment });
  const redactPaths = Boolean(options.redactPaths);
  const dirVars = new Set(BUILD_CACHE_DIR_ENV_VARS);
  const launcherVars = new Set(BUILD_CACHE_LAUNCHER_ENV_VARS);
  for (const key of Object.keys(environment)) {
    if (CMAKE_LAUNCHER_ENV_RE.test(key)) launcherVars.add(key);
  }
  const candidates = [...new Set([...dirVars, ...launcherVars])].sort();
  const checkedVars = candidates.filter((key) => Object.prototype.hasOwnProperty.call(environment, key));
  const findings = [];

  for (const key of checkedVars) {
    const raw = environment[key];
    const value = String(raw ?? "");
    const trimmed = value.trim();
    const quoted = isFullyQuoted(trimmed);
    const unquoted = quoted ? stripOuterQuotes(trimmed) : trimmed;
    if (trimmed === "" || unquoted === "") {
      findings.push({
        code: "CACHE_ENV_EMPTY",
        envVar: key,
        message: `${key} is set but empty; unset it or point it at a stable cache directory.`,
      });
      continue;
    }
    if (dirVars.has(key)) {
      const osDrive = osDriveForPath(trimmed, platform, environment);
      if (osDrive) {
        findings.push({
          code: "CACHE_DIR_ON_OS_DRIVE",
          envVar: key,
          message: `${key} points at ${redactPaths ? "the OS drive" : `the ${osDrive} OS drive (${trimmed})`}; use an off-OS-drive cache directory.`,
        });
      }
      if (!isAbsoluteForPlatform(trimmed, platform)) {
        findings.push({
          code: "CACHE_DIR_RELATIVE",
          envVar: key,
          message: `${key} is a relative path${redactPaths ? "" : ` (${trimmed})`}; use an absolute cache directory.`,
        });
      } else if (!pathExists(trimmed)) {
        findings.push({
          code: "CACHE_DIR_MISSING",
          envVar: key,
          message: `${key} points at a missing directory${redactPaths ? "" : ` (${trimmed})`}; create it or fix the path.`,
        });
      }
      continue;
    }

    if (!quoted && /\s/.test(trimmed)) {
      findings.push({
        code: "LAUNCHER_UNQUOTED_SPACES",
        envVar: key,
        message: `${key} contains unquoted whitespace; quote the launcher path so command splitting works.`,
      });
    }
    const target = unquoted;
    // A bare command may legitimately carry arguments in unquoted form (for example
    // `ccache --foo`); resolve the first token. An explicit path is probed whole.
    const probe = quoted || looksLikeExplicitPath(target, platform) ? target : target.split(/\s+/)[0] || target;
    if (looksLikeExplicitPath(probe, platform)) {
      if (!pathExists(probe)) {
        findings.push({
          code: "LAUNCHER_BINARY_MISSING",
          envVar: key,
          message: `${key} points at a missing executable${redactPaths ? "" : ` (${probe})`}; install it or fix the launcher path.`,
        });
      }
    } else if (!resolveCommand(probe)) {
      findings.push({
        code: "LAUNCHER_BINARY_MISSING",
        envVar: key,
        message: `${key} names a command that cannot be resolved on PATH${redactPaths ? "" : ` (${probe})`}; install it or use an explicit path.`,
      });
    }

    const base = probe.replace(/\\/g, "/").split("/").filter(Boolean).pop() || "";
    if (/^sccache(?:\.exe)?$/i.test(base)) {
      const sccacheDir = environment.SCCACHE_DIR;
      const sccacheDirUnquoted = stripOuterQuotes(sccacheDir ?? "");
      if (!Object.prototype.hasOwnProperty.call(environment, "SCCACHE_DIR") || sccacheDirUnquoted === "") {
        findings.push({
          code: "SCCACHE_WRAPPER_MISSING_DIR",
          envVar: key,
          message: `${key} invokes sccache while SCCACHE_DIR is unset; sccache then defaults onto the OS drive.`,
        });
      }
    }
  }

  return {
    status: findings.length === 0 ? "PASS" : "WARN",
    checkedVars,
    findings,
  };
}

function resolveProtectedCronWorktreeRegexes(repoRoot, options = {}) {
  let patterns = options.protectedCronWorktreeBranches ?? options.protectedCronPatterns;
  if (!Array.isArray(patterns)) {
    const cfg = options.cfg;
    if (cfg && cfg.sessionHealth && Array.isArray(cfg.sessionHealth.protectedCronWorktreeBranches)) {
      patterns = cfg.sessionHealth.protectedCronWorktreeBranches;
    } else if (cfg && typeof cfg === "object" && Array.isArray(cfg.protectedCronWorktreeBranches)) {
      patterns = cfg.protectedCronWorktreeBranches;
    } else {
      try {
        const loaded = loadHarnessConfig(repoRoot);
        patterns = loaded.sessionHealth && Array.isArray(loaded.sessionHealth.protectedCronWorktreeBranches)
          ? loaded.sessionHealth.protectedCronWorktreeBranches
          : DEFAULT_HARNESS_CONFIG.sessionHealth.protectedCronWorktreeBranches;
      } catch {
        patterns = DEFAULT_HARNESS_CONFIG.sessionHealth.protectedCronWorktreeBranches;
      }
    }
  }
  const regexes = [];
  for (const pattern of Array.isArray(patterns) ? patterns : []) {
    if (typeof pattern !== "string" || !pattern.trim()) continue;
    try {
      regexes.push(new RegExp(pattern.trim(), "i"));
    } catch {}
  }
  return regexes;
}

function isProtectedCronWorktree(wt, regexes) {
  if (!wt || typeof wt.branch !== "string" || !wt.branch.trim()) return false;
  const branch = wt.branch.trim();
  return regexes.some((re) => re.test(branch));
}

// Pure classification used by both the doctor check and property tests. Every category is
// restricted to non-main worktrees, and no worktree can land in more than one category.
export function classifyStaleWorktrees(worktrees = []) {
  const list = Array.isArray(worktrees) ? worktrees.filter((wt) => wt && typeof wt === "object") : [];
  const isDirty = (wt) =>
    Number(wt.dirtyTracked || 0) > 0 ||
    Number(wt.untracked || 0) > 0 ||
    wt.clean === false ||
    wt.isDirty === true ||
    wt.safetyCategory === "dirty-worktree";
  const prunable = list.filter((wt) => !wt.main && !wt.bare && Boolean(wt.prunable || (!wt.locked && wt.missingPath)));
  const removable = list.filter(
    (wt) =>
      !wt.main &&
      !wt.bare &&
      !wt.locked &&
      !wt.prunable &&
      !wt.missingPath &&
      wt.removable !== false &&
      Boolean(wt.superseded) &&
      !isDirty(wt),
  );
  const dirtySuperseded = list.filter(
    (wt) => !wt.main && !wt.bare && !wt.prunable && !wt.missingPath && Boolean(wt.superseded) && isDirty(wt),
  );
  return { prunable, removable, dirtySuperseded };
}

export function auditStaleWorktrees(repoRoot = process.cwd(), options = {}) {
  const redactPaths = Boolean(options.redactPaths);
  const data = options.worktreeData || worktreeReport(repoRoot);
  const worktrees = Array.isArray(data) ? data : data && Array.isArray(data.worktrees) ? data.worktrees : [];
  const classified = classifyStaleWorktrees(worktrees);
  const protectedRegexes = resolveProtectedCronWorktreeRegexes(repoRoot, options);
  const protectedCron = classified.removable.filter((wt) => isProtectedCronWorktree(wt, protectedRegexes));
  const removable = classified.removable.filter((wt) => !isProtectedCronWorktree(wt, protectedRegexes));
  const cleanable = classified.prunable.length + removable.length;
  const total = cleanable + classified.dirtySuperseded.length;
  const actionHint = cleanable > 0
    ? " (run git worktree remove + git worktree prune)"
    : (classified.dirtySuperseded.length > 0 ? " (dirty-worktree: commit or stash before removal)" : "");
  const protectedSuffix = protectedCron.length > 0
    ? `; ${protectedCron.length} protected cron worktree${protectedCron.length === 1 ? "" : "s"} (recommend running read-only cron sweeps from repo root)`
    : "";
  const detail = `${removable.length} removable, ${classified.prunable.length} prunable, ${classified.dirtySuperseded.length} dirty-superseded${protectedSuffix}${actionHint}`;
  const sanitize = (wt) =>
    redactPaths ? { ...wt, path: "<path>", prunableReason: wt.prunableReason ? "<reason>" : null } : wt;
  return {
    status: total === 0 ? "PASS" : "WARN",
    worktreeCount: worktrees.length,
    removable: removable.map(sanitize),
    prunable: classified.prunable.map(sanitize),
    dirtySuperseded: classified.dirtySuperseded.map(sanitize),
    protectedCron: protectedCron.map(sanitize),
    detail,
  };
}

function summarizeFindingCodes(findings) {
  const counts = new Map();
  for (const finding of findings) {
    const label = finding.envVar ? `${finding.code}(${finding.envVar})` : finding.code;
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts.entries()].map(([label, count]) => `${label} x${count}`).join(", ");
}

export async function runDoctor(opts = {}) {
  const startedAll = Date.now();
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const repoStat = fs.statSync(repoRoot);
  if (!repoStat.isDirectory()) {
    const err = new Error(`Repository root is not a directory: ${repoRoot}`);
    err.code = "ENOTDIR";
    throw err;
  }
  const cfg = opts.cfg || loadHarnessConfig(repoRoot);
  const cockpit = cfg.cockpit || "t3";
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const legacyProbesEnabled = opts.includeLegacy === true || cockpit !== "t3";
  const checks = [];
  const add = (name, status, detail, durationMs = 0) => checks.push({ name, status, detail, durationMs });
  const strictHardening = Boolean(opts.strict);

  const nodeMajor = Number.parseInt(process.versions.node.split(".")[0], 10);
  add("node>=20", nodeMajor >= 20 ? "PASS" : "FAIL", process.versions.node, 0);

  // Launch independent external probes (git, rclone, optional T3) early so they overlap with local FS/audit work!
  const tProbes = Date.now();
  const needsT3Probe = !opts.t3 && !(t3Mode === "mcp" && !opts.t3Bin && !opts.t3Runner) && t3Mode !== "disabled";
  const probeChildren = opts.precomputedProbes ? null : new Set();
  const doctorProbeRunner = typeof opts.probeRunner === "function" ? opts.probeRunner : null;
  const probesPromise = opts.precomputedProbes
    ? Promise.resolve(opts.precomputedProbes.results)
    : Promise.all([
      probeGitVersion(repoRoot, probeChildren, doctorProbeRunner),
      gitReportAsync(repoRoot, probeChildren),
      probeRcloneVersion(repoRoot, probeChildren, doctorProbeRunner),
      needsT3Probe
        ? probeT3({
          repoRoot,
          cfg,
          timeoutMs: cfg.t3CliTimeoutMs || RCLONE_PROBE_TIMEOUT_MS,
          runner: opts.t3Runner,
          git: opts.gitRunner,
          t3Bin: opts.t3Bin,
          locate: opts.t3Locate,
        }).catch((err) => ({
          status: T3_STATUS.DEGRADED,
          bin: null,
          version: null,
          reachable: false,
          reason: err && err.message ? err.message : String(err),
        }))
        : Promise.resolve(null),
    ]);

  // Run local audit concurrently while external git/rclone subprocesses run in OS worker threads.
  let audit;
  let auditMs = 0;
  let probesSettled = false;
  try {
    const tAudit = Date.now();
    audit = opts.precomputedAudit || await auditDocsAsync(repoRoot, { cfg });
    auditMs = opts.precomputedAudit ? 0 : (Date.now() - tAudit);
  } finally {
    if (!audit) {
      await cleanupTrackedProbes(probeChildren, probesPromise);
      probesSettled = true;
    }
  }

  const [gitVer, gitInfo, rcloneRes, probedT3] = probesSettled ? [null, { isRepo: false }, null, null] : await probesPromise;
  const probeMs = opts.precomputedProbes ? opts.precomputedProbes.durationMs : (Date.now() - tProbes);

  add("git", gitVer ? "PASS" : "FAIL", gitVer || "missing", probeMs);
  add("git-repo", gitInfo.isRepo ? "PASS" : "FAIL", gitInfo.isRepo ? `${gitInfo.branch || "HEAD"} @ ${gitInfo.head || "(unborn)"}` : "not a git repository", probeMs);
  add("rclone", rcloneRes.ok && rcloneRes.status === 0 ? "PASS" : "WARN", rcloneRes.stdout ? rcloneRes.stdout.split(/\r?\n/)[0] : "not found", probeMs);
  const doctorRcloneConfig = resolveRcloneConfig({ repoRoot, env: opts.env, home: opts["home"], platform: opts.platform });
  add("rclone-config", doctorRcloneConfig ? "PASS" : "WARN", "resolved without reading credentials", 0);

  const tTools = Date.now();
  const scriptsAgentDir = path.join(repoRoot, "scripts", "agent");
  const pkgToolsDir = path.join(repoRoot, "harness", "tools");
  const scriptsAgentSafetyError = inspectScriptsAgentSafety(repoRoot);
  const toolDir = fs.existsSync(scriptsAgentDir)
    ? scriptsAgentDir
    : (isOverwatchPackageRepo(repoRoot) ? pkgToolsDir : scriptsAgentDir);
  const required = await resolveDoctorToolFiles(cockpit);
  if (scriptsAgentSafetyError) {
    add("scripts/agent", "FAIL", scriptsAgentSafetyError, Date.now() - tTools);
  } else {
    const missing = required.filter((name) => !isRegularRepoFile(repoRoot, path.join(toolDir, name)));
    add("scripts/agent", missing.length === 0 ? "PASS" : "FAIL", missing.length === 0 ? `${required.length} tools present (cockpit=${cockpit})` : `missing or invalid ${missing.join(", ")}`, Date.now() - tTools);
  }

  const tManifest = Date.now();
  const manifestState = readToolManifest(repoRoot);
  if (manifestState.present) {
    if (!manifestState.valid) {
      add("tool-manifest", "FAIL", manifestState.error || "invalid manifest", Date.now() - tManifest);
    } else {
      const mv = verifyManifestFiles(repoRoot, manifestState.manifest);
      const untrackedExpected = required
        .map((name) => `scripts/agent/${name}`)
        .filter((rel) => !Object.prototype.hasOwnProperty.call(manifestState.manifest.files, rel));
      if (mv.invalidFiles.length > 0) {
        add("tool-manifest", "FAIL", `invalid manifest entries: ${mv.invalidFiles.map((x) => `${x.rel} (${x.reason})`).join(", ")}`, Date.now() - tManifest);
      } else if (mv.checkedCount === 0) {
        add("tool-manifest", "FAIL", "manifest contains no verifiable files", Date.now() - tManifest);
      } else if (untrackedExpected.length > 0) {
        add("tool-manifest", "FAIL", `manifest missing expected core tools: ${untrackedExpected.join(", ")}`, Date.now() - tManifest);
      } else if (mv.missing.length > 0) {
        add("tool-manifest", "FAIL", `missing ${mv.missing.length}: ${mv.missing.join(", ")}`, Date.now() - tManifest);
      } else if (mv.modified.length > 0) {
        add("tool-manifest", "WARN", `${mv.modified.length} locally modified: ${mv.modified.join(", ")}`, Date.now() - tManifest);
      } else {
        add("tool-manifest", "PASS", `${mv.checkedCount} core tools verified`, Date.now() - tManifest);
      }
    }
  }

  const agentsPath = path.join(repoRoot, "AGENTS.md");
  try {
    const st = fs.lstatSync(agentsPath);
    if (st.isSymbolicLink() || !st.isFile() || !isRegularRepoFile(repoRoot, agentsPath)) {
      add("agents-md", "FAIL", "AGENTS.md must be a regular in-repo file (symlinks/directories refused)", 0);
    } else {
      const block = inspectManagedBlock(fs.readFileSync(agentsPath, "utf8"));
      if (block.malformed) {
        add("agents-md", "FAIL", block.reason || "malformed managed block", 0);
      } else if (block.hasStart && block.hasEnd) {
        add("agents-md", "PASS", `managed block v${block.version || "?"}`, 0);
      } else {
        add("agents-md", "PASS", "unmarked (project-owned)", 0);
      }
    }
  } catch (err) {
    if (!err || err.code !== "ENOENT") {
      add("agents-md", "FAIL", err && err.message ? err.message : "unable to inspect AGENTS.md", 0);
    }
  }

  const dupSkillStarted = Date.now();
  const dupSkillDirs = auditDuplicateSkillDirs(repoRoot, { strict: strictHardening });
  add(
    "duplicate-skill-dirs",
    dupSkillDirs.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    dupSkillDirs.findings.length === 0
      ? "0 legacy provider skill dirs"
      : `${dupSkillDirs.findings.length} legacy skill dir(s): ${dupSkillDirs.findings.map((f) => f.dir).join(", ")}`,
    Date.now() - dupSkillStarted,
  );

  const agentsHygieneStarted = Date.now();
  const agentsHygiene = auditAgentsMdHygiene(repoRoot, { cfg, strict: strictHardening });
  add(
    "agents-md-hygiene",
    agentsHygiene.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    agentsHygiene.findings.length === 0
      ? `${agentsHygiene.bytes}B (cap ${agentsHygiene.maxBytes === null ? "disabled" : `${agentsHygiene.maxBytes}B`})`
      : `${agentsHygiene.findings.length} finding(s): ${agentsHygiene.findings.map((f) => f.code).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`,
    Date.now() - agentsHygieneStarted,
  );

  const livingDocsStarted = Date.now();
  const livingDocs = auditLivingDocs(repoRoot, { cfg, strict: strictHardening });
  add(
    "living-doc-bloat",
    livingDocs.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    livingDocs.findings.length === 0
      ? `${livingDocs.filesScanned} file(s) scanned (cap ${livingDocs.maxBytes === null || livingDocs.maxBytes === undefined ? "disabled" : `${livingDocs.maxBytes}B`})`
      : `${livingDocs.findings.length} over cap: ${livingDocs.findings.map((f) => `${f.file} (${f.bytes}B > ${f.maxBytes}B)`).join(", ")}`,
    Date.now() - livingDocsStarted,
  );

  const skillSpecStarted = Date.now();
  const skillSpecs = auditSkillSpecs(repoRoot, { cfg, strict: strictHardening });
  add(
    "skill-spec-hygiene",
    skillSpecs.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    skillSpecs.findings.length === 0
      ? `${skillSpecs.skillsScanned} skill(s) valid`
      : `${skillSpecs.findings.length} finding(s): ${skillSpecs.findings.map((f) => f.rule || f.code).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`,
    Date.now() - skillSpecStarted,
  );

  const promptHygieneStarted = Date.now();
  const promptHygiene = auditPromptHygiene(repoRoot, { cfg, strict: strictHardening });
  add(
    "prompt-hygiene",
    promptHygiene.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    promptHygiene.findings.length === 0
      ? `${promptHygiene.filesScanned} prompt file(s), ${promptHygiene.cardsScanned} card(s) clean`
      : `${promptHygiene.findings.length} finding(s): ${promptHygiene.findings.map((f) => f.code).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`,
    Date.now() - promptHygieneStarted,
  );

  const defaultOnWiringStarted = Date.now();
  const defaultOnWiring = auditDefaultOnWiring(repoRoot, { cfg, strict: strictHardening });
  add(
    "default-on-wiring",
    defaultOnWiring.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    defaultOnWiring.findings.length === 0
      ? `${defaultOnWiring.filesScanned} governed file(s) clean`
      : `${defaultOnWiring.findings.length} finding(s): ${defaultOnWiring.findings.map((f) => f.code).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`,
    Date.now() - defaultOnWiringStarted,
  );

  const handoff = fs.existsSync(path.join(repoRoot, "_handoff", "inbox"));
  if (cockpit === "t3" && !handoff) {
    add("handoff-inbox", "PASS", "not required in t3 cockpit", 0);
  } else {
    add("handoff-inbox", handoff ? "PASS" : "WARN", handoff ? "_handoff/inbox present" : "run `agent-overwatch init`", 0);
  }

  const disk = diskReport(resolveDiskTargets(repoRoot), { minFreeGiB: opts.minSystemFreeGiB ?? cfg.minSystemFreeGiB ?? DEFAULT_MIN_SYSTEM_FREE_GIB });
  const low = disk.rows.some((row) => row.low);
  const diskDetail = `${disk.rows.map((row) => `${row.path} ${row.freeGiB === null ? "?" : row.freeGiB} GiB free`).join("; ")}${low ? " LOW" : ""}`;
  add("disk-headroom", low ? "FAIL" : "PASS", diskDetail, 0);

  const lock = inspectSyncLock();
  add("drive-lock", !lock.present ? "PASS" : "WARN", lock.present ? `${lock.alive ? "held" : "stale"} by pid ${lock.pid}` : "free", 0);

  if (legacyProbesEnabled || Boolean(opts.agHome)) {
    const agHome = resolveAntigravityHome({ agHome: opts.agHome });
    add("antigravity-data", agHome ? "PASS" : "WARN", agHome || "not found (pass --ag-home)", 0);
  } else {
    add("antigravity-data", "PASS", "disabled in t3 cockpit", 0);
  }

  if (opts.t3) {
    const t3 = opts.t3;
    const t3Usable = Boolean(t3.bin) && t3.status !== T3_STATUS.ABSENT && t3.status !== T3_STATUS.UNSUPPORTED_SHIM;
    add("t3-cli", t3Usable ? "PASS" : "WARN", t3.bin || t3.reason || "not found (optional)", 0);
    const t3VersionOk = Boolean(t3.version) && compareT3Versions(t3.version, cfg.t3MinVersion || "0.1.0") >= 0;
    add("t3-version", t3VersionOk ? "PASS" : "WARN", t3.version ? `${t3.version} (min ${cfg.t3MinVersion || "0.1.0"})` : "not available", 0);
    add("t3-auth", t3.reachable ? "PASS" : "WARN", t3.reachable ? "local CLI reachable" : t3.reason || "not reachable (optional)", 0);
  } else if (t3Mode === "mcp" && !opts.t3Bin && !opts.t3Runner) {
    add("t3-mode", "PASS", "mcp (orchestrated via T3 Code MCP; local CLI shim not required)", 0);
  } else if (t3Mode === "disabled") {
    add("t3-mode", "PASS", "disabled by configuration", 0);
  } else {
    const t3 = probedT3 || { status: T3_STATUS.ABSENT, bin: null, version: null, reachable: false, reason: "not found" };
    if (
      t3Mode === "auto" &&
      !opts.t3Bin &&
      !cfg.t3Bin &&
      !opts.t3Runner &&
      (t3.status === T3_STATUS.ABSENT || t3.status === T3_STATUS.UNSUPPORTED_SHIM)
    ) {
      add("t3-mode", "PASS", "auto -> mcp fallback (local CLI absent/shim; orchestrated via T3 Code MCP)", probeMs);
    } else {
      const t3Usable = Boolean(t3.bin) && t3.status !== T3_STATUS.ABSENT && t3.status !== T3_STATUS.UNSUPPORTED_SHIM;
      add("t3-cli", t3Usable ? "PASS" : "WARN", t3.bin || t3.reason || "not found (optional)", probeMs);
      const t3VersionOk = Boolean(t3.version) && compareT3Versions(t3.version, cfg.t3MinVersion || "0.1.0") >= 0;
      add("t3-version", t3VersionOk ? "PASS" : "WARN", t3.version ? `${t3.version} (min ${cfg.t3MinVersion || "0.1.0"})` : "not available", 0);
      add("t3-auth", t3.reachable ? "PASS" : "WARN", t3.reachable ? "local CLI reachable" : t3.reason || "not reachable (optional)", 0);
    }
  }

  add("privacy-audit", audit.leaks.length === 0 ? "PASS" : "FAIL", audit.leaks.length === 0 ? "0 leaks" : `${audit.leaks.length} leaks: ${audit.leaks.slice(0, MAX_DOCTOR_SAMPLE_ITEMS).join(" | ")}`, auditMs);
  add("doc-links", audit.brokenLinks.length === 0 ? "PASS" : "FAIL", `${audit.brokenLinks.length} broken`, 0);
  add("encoding", audit.encodingIssues.length === 0 ? "PASS" : "FAIL", `${audit.encodingIssues.length} encoding issue(s)`, 0);
  add("operator-words", audit.owUnder15KB ? "PASS" : "FAIL", audit.owExists ? `${audit.owSize} B (<cap=${audit.owUnder15KB})` : "not present", 0);
  add("ai-packets", !audit.aiPackets || audit.aiPackets.length === 0 ? "PASS" : "FAIL", `${audit.aiPackets ? audit.aiPackets.length : 0} polluted operator-words entries`, 0);
  if (audit.diataxis) {
    add(
      "diataxis-docs",
      audit.diataxis.ok ? "PASS" : "FAIL",
      audit.diataxis.ok
        ? `4 quadrants valid (${audit.diataxis.indexedCount} indexed links)`
        : `${audit.diataxis.errors.length} error(s): ${audit.diataxis.errors.slice(0, MAX_DOCTOR_SAMPLE_ERRORS).join(" | ")}`,
      audit.diataxis.durationMs || 0,
    );
  }
  const forbiddenHits = Array.isArray(audit.forbiddenTerms) ? audit.forbiddenTerms : [];
  add(
    "forbidden-harness-terms",
    forbiddenHits.length === 0 ? "PASS" : "FAIL",
    forbiddenHits.length === 0
      ? ((cfg.forbiddenHarnessTerms || []).length > 0 ? `0 hits (${cfg.forbiddenHarnessTerms.length} rule(s))` : "not configured")
      : `${forbiddenHits.length} violations: ${forbiddenHits.slice(0, MAX_DOCTOR_SAMPLE_ITEMS).join(" | ")}`,
    0,
  );

  const cronStarted = Date.now();
  const cronGovernance = auditCronGovernance(repoRoot);
  add(
    "cron-governance",
    cronGovernance.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    cronGovernance.findings.length === 0
      ? "0 findings"
      : `${cronGovernance.findings.length} finding(s): ${summarizeFindingCodes(cronGovernance.findings)}`,
    Date.now() - cronStarted,
  );

  const buildCacheStarted = Date.now();
  const buildCacheEnv = opts.buildCacheEnv && typeof opts.buildCacheEnv === "object" ? opts.buildCacheEnv : process.env;
  const buildCacheOptions = opts.buildCacheOptions && typeof opts.buildCacheOptions === "object" ? opts.buildCacheOptions : {};
  const buildCache = auditBuildCacheEnv(buildCacheEnv, { ...buildCacheOptions, redactPaths: Boolean(opts.redactPaths) });
  add(
    "build-cache-env",
    buildCache.findings.length === 0 ? "PASS" : strictHardening ? "FAIL" : "WARN",
    buildCache.findings.length === 0
      ? `${buildCache.checkedVars.length} cache env var(s) configured`
      : `${buildCache.findings.length} finding(s): ${summarizeFindingCodes(buildCache.findings)}`,
    Date.now() - buildCacheStarted,
  );

  const staleStarted = Date.now();
  const stale = auditStaleWorktrees(repoRoot, { worktreeData: opts.worktreeData, redactPaths: Boolean(opts.redactPaths), cfg });
  add(
    "stale-worktrees",
    stale.status === "PASS" ? "PASS" : strictHardening ? "FAIL" : "WARN",
    stale.detail,
    Date.now() - staleStarted,
  );

  const gitLocksStarted = Date.now();
  const gitLocks = detectGitLockFiles(repoRoot, {
    redactPaths: Boolean(opts.redactPaths),
    ...(opts.gitLockOptions && typeof opts.gitLockOptions === "object" ? opts.gitLockOptions : {}),
  });
  if (!gitLocks.ok) {
    add("git-locks", "PASS", "not a git repository", Date.now() - gitLocksStarted);
  } else if (gitLocks.staleCount > 0) {
    const sample = gitLocks.staleLocks.slice(0, MAX_DOCTOR_SAMPLE_ERRORS).map((entry) => entry.relativePath).join(", ");
    add(
      "git-locks",
      strictHardening ? "FAIL" : "WARN",
      `${gitLocks.staleCount} stale lock(s) (${sample}); verify no git process is running before removing`,
      Date.now() - gitLocksStarted,
    );
  } else if (gitLocks.activeCount > 0) {
    const sample = gitLocks.activeLocks.slice(0, MAX_DOCTOR_SAMPLE_ERRORS).map((entry) => entry.relativePath).join(", ");
    add(
      "git-locks",
      "WARN",
      `${gitLocks.activeCount} active git lock(s) (${sample})`,
      Date.now() - gitLocksStarted,
    );
  } else {
    add("git-locks", "PASS", "0 lock files", Date.now() - gitLocksStarted);
  }

  const coverageStarted = Date.now();
  const controlCoverage = buildControlCoverageSummary({
    repoRoot,
    cfg,
    redactPaths: Boolean(opts.redactPaths),
  });
  const coverageMs = Date.now() - coverageStarted;
  const unknownEntries = controlCoverage.unknownConfigKeys && Array.isArray(controlCoverage.unknownConfigKeys.unknownKeys)
    ? controlCoverage.unknownConfigKeys.unknownKeys
    : [];
  if (controlCoverage.configError) {
    add("config-keys", strictHardening ? "FAIL" : "WARN", `invalid config (${controlCoverage.configError})`, coverageMs);
  } else if (unknownEntries.length > 0) {
    const sample = unknownEntries
      .slice(0, MAX_DOCTOR_SAMPLE_ITEMS)
      .map((entry) => (entry.suggestion ? `${entry.path} (did you mean "${entry.suggestion}"?)` : entry.path))
      .join(", ");
    add(
      "config-keys",
      strictHardening ? "FAIL" : "WARN",
      `${unknownEntries.length} unknown key(s): ${sample}`,
      coverageMs,
    );
  } else {
    add("config-keys", "PASS", "0 unknown keys", coverageMs);
  }
  const hookStatus = controlCoverage.gitHooks && controlCoverage.gitHooks.status;
  if (hookStatus === "enforced") {
    add("git-hooks", "PASS", controlCoverage.gitHooks.detail, 0);
  } else if (hookStatus === "non-executable") {
    add("git-hooks", strictHardening ? "FAIL" : "WARN", controlCoverage.gitHooks.detail, 0);
  } else {
    add("git-hooks", "PASS", `advisory: ${controlCoverage.gitHooks ? controlCoverage.gitHooks.detail : "no git hooks configured"}`, 0);
  }
  const localConfigStarted = Date.now();
  const localConfigPrivacy = checkLocalConfigPrivacy({
    repoRoot,
    gitRunner: typeof opts.localConfigGitRunner === "function" ? opts.localConfigGitRunner : undefined,
  });
  const localConfigStatus = localConfigPrivacy.status === "fail"
    ? "FAIL"
    : (localConfigPrivacy.status === "warn"
      ? (strictHardening ? "FAIL" : "WARN")
      : "PASS");
  add("local-config-privacy", localConfigStatus, localConfigPrivacy.message || localConfigPrivacy.code, Date.now() - localConfigStarted);

  const failed = checks.filter((c) => c.status === "FAIL");
  return {
    status: failed.length === 0 ? "ok" : "failed",
    cockpit,
    t3Mode,
    repo: repoRoot,
    durationMs: Date.now() - startedAll,
    checks,
    warnings: checks.filter((c) => c.status === "WARN").map((c) => c.name),
    failed: failed.map((c) => c.name),
    controlCoverage,
  };
}

export function formatDoctor(result) {
  const lines = [`Agent Overwatch doctor - ${result.repo} [cockpit=${result.cockpit || "t3"}, t3.mode=${result.t3Mode || "mcp"}]`];
  for (const check of result.checks) lines.push(`  [${check.status}] ${check.name}: ${check.detail}`);
  if (result.controlCoverage && result.controlCoverage.counts) {
    const cc = result.controlCoverage;
    const ev = cc.evidenceGate
      ? (cc.evidenceGate.ok ? `evidence=${cc.evidenceGate.executableChecksRun}` : cc.evidenceGate.code)
      : "evidence=?";
    lines.push(`  Control Coverage: hardEnforced=${cc.counts.hardEnforced}, advisory=${cc.counts.advisory}, ${ev}`);
  }
  lines.push(result.status === "ok" ? "Doctor: OK" : `Doctor: FAILED (${result.failed.join(", ")})`);
  return lines.join("\n");
}

export function resolveHookInvocation(command, args = [], { env = process.env, platform = process.platform } = {}) {
  const cmd = String(command || "").trim();
  const rawArgs = Array.isArray(args) ? args : [];
  if (cmd === "node") {
    return { bin: process.execPath, argv: rawArgs };
  }
  if ((cmd === "npm" || cmd === "npx") && platform === "win32") {
    const targetCli = cmd === "npm" ? "npm-cli.js" : "npx-cli.js";
    const candidates = [];
    if (typeof env.npm_execpath === "string" && env.npm_execpath.trim()) {
      const execPath = env.npm_execpath.trim();
      const base = path.basename(execPath).toLowerCase();
      if (base === targetCli) {
        candidates.push(execPath);
      } else if (cmd === "npx" && base === "npm-cli.js") {
        candidates.push(path.join(path.dirname(execPath), "npx-cli.js"));
      } else if (cmd === "npm" && base === "npx-cli.js") {
        candidates.push(path.join(path.dirname(execPath), "npm-cli.js"));
      }
    }
    candidates.push(path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", targetCli));
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return { bin: process.execPath, argv: [candidate, ...rawArgs] };
      }
    }
  }
  return { bin: cmd, argv: rawArgs };
}

function formatSpawnFailure(res, timedOut) {
  if (timedOut) return "timeout";
  if (res.error && res.error.code === "ENOBUFS") return "ENOBUFS (output exceeded maxBuffer)";
  if (res.error) return res.error.code ? `${res.error.code}: ${res.error.message}` : res.error.message;
  if (res.signal) return `signal ${res.signal}`;
  return `exit ${res.status}`;
}

function isRealpathInsideOrEqual(parentReal, childReal) {
  const normParent = process.platform === "win32" ? parentReal.toLowerCase() : parentReal;
  const normChild = process.platform === "win32" ? childReal.toLowerCase() : childReal;
  const rel = path.relative(normParent, normChild);
  return rel === "" || !isRelativeEscape(rel);
}

export function trimSnippet(stdout, stderr, maxLines = 8) {
  const limit = Number.isFinite(maxLines) ? Math.max(1, Math.floor(maxLines)) : 8;
  const combined = [stdout, stderr].filter(Boolean).join("\n");
  if (!combined.trim()) return "";
  const rawLines = combined.split(/\r?\n/);
  let start = 0;
  let end = rawLines.length;
  while (start < end && !rawLines[start].trim()) start++;
  while (end > start && !rawLines[end - 1].trim()) end--;
  const lines = rawLines.slice(start, end);
  if (!lines.length) return "";
  if (lines.length <= limit) return lines.join("\n");
  const tailCount = Math.max(1, Math.floor(limit / 2));
  const tailStart = lines.length - tailCount;
  const headSlots = limit - tailCount;
  const signalPatterns = [
    /^(?:[A-Za-z_$][\w$]*)?Error(?:\s*\[[^\]]+\])?:/,
    /^(?:#|[\u2139])\s+fail\s+[1-9]\d*\b/,
    /^(?:not ok\s+\d+\b|[\u2716]\s+(?!failing tests:))/,
    /^(?:#|[\u2716])\s+failing tests:/,
    /^test at\s+\S+/,
  ];
  const summaryPattern = /^(?:#|[\u2139])\s+(?:tests|suites|pass|fail|cancelled|skipped|todo|duration_ms)\b/;
  const failPrefixPattern = /^(?:FAIL|ERROR)\b[:\s]/i;
  const rankLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return Infinity;
    for (let rank = 0; rank < signalPatterns.length; rank++) {
      if (signalPatterns[rank].test(trimmed)) return rank;
    }
    if (summaryPattern.test(trimmed) || failPrefixPattern.test(trimmed)) return 5;
    return Infinity;
  };
  const candidates = [];
  for (let i = 0; i < tailStart; i++) {
    const rank = rankLine(lines[i]);
    if (Number.isFinite(rank)) candidates.push({ rank, index: i });
  }
  candidates.sort((a, b) => (a.rank - b.rank) || (a.index - b.index));
  const chosen = new Set();
  for (const candidate of candidates) {
    if (chosen.size >= headSlots) break;
    chosen.add(candidate.index);
  }
  for (let i = tailStart - 1; i >= 0 && chosen.size < headSlots; i--) {
    if (!chosen.has(i)) chosen.add(i);
  }
  for (let i = tailStart; i < lines.length; i++) chosen.add(i);
  return [...chosen].sort((a, b) => a - b).map((i) => lines[i]).join("\n");
}

function inspectScriptsAgentSafety(repoRoot) {
  let rootReal;
  try {
    rootReal = fs.realpathSync(repoRoot);
  } catch (err) {
    return `failed to resolve repository root realpath: ${err && err.code ? err.code : String(err)}`;
  }
  const scriptsDir = path.join(repoRoot, "scripts");
  const scriptsAgentDir = path.join(scriptsDir, "agent");
  for (const [label, target] of [["scripts", scriptsDir], ["scripts/agent", scriptsAgentDir]]) {
    let st;
    try {
      st = fs.lstatSync(target);
    } catch (err) {
      if (err && err.code === "ENOENT") return null;
      return `unreadable ${label} directory: ${err && err.code ? err.code : String(err)}`;
    }
    if (st.isSymbolicLink()) {
      return `Refused symlink/junction at "${label}"`;
    }
    if (!st.isDirectory()) {
      return `Expected directory at "${label}"`;
    }
    let targetReal;
    try {
      targetReal = fs.realpathSync(target);
    } catch (err) {
      return `failed to resolve realpath for "${label}": ${err && err.code ? err.code : String(err)}`;
    }
    if (!isRealpathInsideOrEqual(rootReal, targetReal)) {
      return `Refused out-of-repo realpath escape at "${label}"`;
    }
  }
  let entries;
  try {
    entries = fs.readdirSync(scriptsAgentDir, { withFileTypes: true });
  } catch (err) {
    return `unreadable scripts/agent directory: ${err && err.code ? err.code : String(err)}`;
  }
  for (const entry of entries) {
    const full = path.join(scriptsAgentDir, entry.name);
    let st;
    try {
      st = fs.lstatSync(full);
    } catch (err) {
      return `unreadable scripts/agent/${entry.name}: ${err && err.code ? err.code : String(err)}`;
    }
    if (st.isSymbolicLink()) {
      return `Refused symlink/junction at "scripts/agent/${entry.name}"`;
    }
    if (st.isFile() || st.isDirectory()) {
      let fullReal;
      try {
        fullReal = fs.realpathSync(full);
      } catch (err) {
        return `failed to resolve realpath for "scripts/agent/${entry.name}": ${err && err.code ? err.code : String(err)}`;
      }
      if (!isRealpathInsideOrEqual(rootReal, fullReal)) {
        return `Refused out-of-repo realpath escape at "scripts/agent/${entry.name}"`;
      }
    }
  }
  return null;
}

function findAgentScriptsTest(repoRoot) {
  let rootReal;
  try {
    rootReal = fs.realpathSync(repoRoot);
  } catch {
    return null;
  }
  for (const rel of AGENT_SCRIPTS_TEST_CANDIDATES) {
    const parts = rel.split("/");
    let cur = repoRoot;
    let missing = false;
    for (let i = 0; i < parts.length; i++) {
      cur = path.join(cur, parts[i]);
      let st;
      try {
        st = fs.lstatSync(cur);
      } catch (err) {
        if (err && err.code === "ENOENT") {
          missing = true;
          break;
        }
        return { rel, full: cur, error: `Refused unreadable agentScripts.test.mjs path "${rel}": ${err && err.code ? err.code : String(err)}` };
      }
      if (st.isSymbolicLink()) {
        return { rel, full: cur, error: `Refused symlink/junction in agentScripts.test.mjs path "${rel}".` };
      }
      if (i < parts.length - 1 && !st.isDirectory()) {
        missing = true;
        break;
      }
      if (i === parts.length - 1 && !st.isFile()) {
        return { rel, full: cur, error: `Refused non-regular file at "${rel}".` };
      }
    }
    if (missing) continue;
    let fullReal;
    try {
      fullReal = fs.realpathSync(cur);
    } catch (err) {
      return { rel, full: cur, error: `Failed to resolve realpath for "${rel}": ${err && err.code ? err.code : String(err)}` };
    }
    if (!isRealpathInsideOrEqual(rootReal, fullReal)) {
      return { rel, full: cur, error: `Refused out-of-repo realpath escape at "${rel}".` };
    }
    return { rel, full: fullReal, error: null };
  }
  return null;
}

export async function runVerify(opts = {}) {
  const startedAll = Date.now();
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const repoStat = fs.statSync(repoRoot);
  if (!repoStat.isDirectory()) {
    const err = new Error(`Repository root is not a directory: ${repoRoot}`);
    err.code = "ENOTDIR";
    throw err;
  }
  const cfg = loadHarnessConfig(repoRoot);
  const cockpit = cfg.cockpit || "t3";
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const checks = [];

  // Launch doctor's external process probes (git, rclone, optional T3) in parallel with privacy-scan + audit-guard!
  const tProbes = Date.now();
  const needsT3Probe = !opts.t3 && !(t3Mode === "mcp" && !opts.t3Bin && !opts.t3Runner) && t3Mode !== "disabled";
  const verifyProbeChildren = new Set();
  const verifyProbeRunner = typeof opts.probeRunner === "function" ? opts.probeRunner : null;
  const doctorProbesPromise = Promise.all([
    probeGitVersion(repoRoot, verifyProbeChildren, verifyProbeRunner),
    gitReportAsync(repoRoot, verifyProbeChildren),
    probeRcloneVersion(repoRoot, verifyProbeChildren, verifyProbeRunner),
    needsT3Probe
      ? probeT3({
        repoRoot,
        cfg,
        timeoutMs: cfg.t3CliTimeoutMs || RCLONE_PROBE_TIMEOUT_MS,
        runner: opts.t3Runner,
        git: opts.gitRunner,
        t3Bin: opts.t3Bin,
        locate: opts.t3Locate,
      }).catch((err) => ({
        status: T3_STATUS.DEGRADED,
        bin: null,
        version: null,
        reachable: false,
        reason: err && err.message ? err.message : String(err),
      }))
      : Promise.resolve(null),
  ]);

  let precomputedProbes = null;
  let docRes;
  let diffRes;
  let privacy;
  let privacyDurationMs = 0;
  let auditDurationMs = 0;
  try {
    // Shared read-only repo inventory computed ONCE across privacy-scan, audit-guard, and doctor.
    const trackedFiles = listTrackedFiles(repoRoot) || walkRepoFiles(repoRoot);
    const identities = collectIdentityPatterns(repoRoot);

    // 1. privacy-scan (computed once, reused by audit-guard and doctor)
    const tPrivacy = Date.now();
    privacy = await scanTrackedFilesForPrivacyAsync(repoRoot, {
      trackedOnly: true,
      ...resolvePrivacyScanOptionsFromConfig(cfg),
      trackedFiles,
      identities,
    });
    privacyDurationMs = Date.now() - tPrivacy;

    // 2. audit-guard (docs + diff, reusing privacy + trackedFiles + identities)
    const tAudit = Date.now();
    const docFileCache = new Map();
    docRes = await auditDocsAsync(repoRoot, { cfg, trackedFiles, privacy, identities, docFileCache });
    diffRes = auditDiff({ repoRoot, staged: Boolean(opts.staged) });
    auditDurationMs = Date.now() - tAudit;
    precomputedProbes = await doctorProbesPromise;
  } finally {
    if (!precomputedProbes) {
      await cleanupTrackedProbes(verifyProbeChildren, doctorProbesPromise);
    }
  }
  {
    const reasons = [];
    if (!docRes.owUnder15KB) reasons.push(`operator-words.md over cap (${docRes.owSize}B)`);
    if (docRes.brokenLinks.length > 0) reasons.push(`${docRes.brokenLinks.length} broken link(s)`);
    if (docRes.leaks.length > 0) reasons.push(`${docRes.leaks.length} leak(s)`);
    if (docRes.encodingIssues.length > 0) reasons.push(`${docRes.encodingIssues.length} encoding issue(s)`);
    if ((docRes.forbiddenTerms || []).length > 0) reasons.push(`${docRes.forbiddenTerms.length} forbidden harness term(s)`);
    if ((docRes.aiPackets || []).length > 0) reasons.push(`${docRes.aiPackets.length} AI packet(s)`);
    if (docRes.diataxis && !docRes.diataxis.ok) reasons.push(`${docRes.diataxis.errors.length} Diataxis error(s)`);
    if (diffRes.error) reasons.push(`git diff failed: ${diffRes.error}`);
    if (diffRes.forbiddenArtifacts.length > 0) reasons.push(`${diffRes.forbiddenArtifacts.length} forbidden artifact(s)`);
    if (opts.strictDiff && diffRes.uiTokenViolations.length > 0) reasons.push(`${diffRes.uiTokenViolations.length} UI token violation(s)`);
    const ok = reasons.length === 0;
    checks.push({
      name: "audit-guard",
      kind: "builtin",
      status: ok ? "PASS" : "FAIL",
      durationMs: auditDurationMs,
      detail: ok
        ? `docs=${docRes.docsCount} broken=0 leaks=0 encoding=0 forbiddenTerms=0${docRes.diataxis ? " diataxis=ok" : ""}`
        : reasons.join("; "),
      metrics: {
        docsCount: docRes.docsCount,
        brokenLinks: docRes.brokenLinks.length,
        leaks: docRes.leaks.length,
        encodingIssues: docRes.encodingIssues.length,
        forbiddenTerms: (docRes.forbiddenTerms || []).length,
        aiPackets: (docRes.aiPackets || []).length,
        diataxisErrors: docRes.diataxis ? docRes.diataxis.errors.length : 0,
        forbiddenArtifacts: diffRes.forbiddenArtifacts.length,
      },
    });
  }

  {
    const ok = privacy.findings.length === 0 && !privacy.truncated;
    checks.push({
      name: "privacy-scan",
      kind: "builtin",
      status: ok ? "PASS" : "FAIL",
      durationMs: privacyDurationMs,
      detail: ok
        ? `files=${privacy.filesScanned} findings=0 allowed=${privacy.allowedCount || 0} ignored=${privacy.filesIgnored || 0}`
        : `${privacy.findings.length} finding(s): ${privacy.findings.slice(0, MAX_DOCTOR_SAMPLE_ERRORS).map((f) => `${f.kind}@${f.file}:${f.line}`).join(", ")}`,
      metrics: {
        filesScanned: privacy.filesScanned,
        filesSkipped: privacy.filesSkipped,
        filesIgnored: privacy.filesIgnored || 0,
        allowedCount: privacy.allowedCount || 0,
        findings: privacy.findings.length,
      },
    });
  }

  // 3. doctor (reusing precomputed audit + already-launched async external probes)
  let doctorResult = null;
  {
    const t0 = Date.now();
    doctorResult = await runDoctor({
      repo: repoRoot,
      cfg,
      precomputedAudit: docRes,
      precomputedProbes: { results: precomputedProbes, durationMs: Date.now() - tProbes },
      minSystemFreeGiB: opts.minSystemFreeGiB,
      includeLegacy: opts.includeLegacy,
      redactPaths: Boolean(opts.redactPaths),
      agHome: opts.agHome,
      t3: opts.t3,
      t3Bin: opts.t3Bin,
      t3Runner: opts.t3Runner,
      t3Locate: opts.t3Locate,
      gitRunner: opts.gitRunner,
    });
    const ok = doctorResult.status === "ok";
    checks.push({
      name: "doctor",
      kind: "builtin",
      status: ok ? "PASS" : "FAIL",
      durationMs: Date.now() - t0,
      detail: ok
        ? `${doctorResult.checks.length} checks ok`
        : `failed: ${doctorResult.failed.join(", ")}`,
      failedChecks: doctorResult.failed,
    });
  }

  // 4. agentScripts.test.mjs (if present; fails closed on symlink/junction escape even under --skip-hooks)
  {
    const t0 = Date.now();
    const found = findAgentScriptsTest(repoRoot);
    const scriptsSafetyError = inspectScriptsAgentSafety(repoRoot);
    const doctorScriptsFailed = Boolean(
      doctorResult && Array.isArray(doctorResult.failed) && doctorResult.failed.includes("scripts/agent"),
    );
    if (!found) {
      checks.push({
        name: "agentScripts.test.mjs",
        kind: "builtin",
        status: "SKIP",
        durationMs: Date.now() - t0,
        detail: "not present",
      });
    } else if (found.error) {
      checks.push({
        name: "agentScripts.test.mjs",
        kind: "builtin",
        status: "FAIL",
        durationMs: Date.now() - t0,
        detail: found.error,
      });
    } else if (scriptsSafetyError || doctorScriptsFailed) {
      checks.push({
        name: "agentScripts.test.mjs",
        kind: "builtin",
        status: "FAIL",
        durationMs: Date.now() - t0,
        detail: scriptsSafetyError
          ? `Refused to run ${found.rel}: ${scriptsSafetyError}`
          : `Refused to run ${found.rel}: doctor scripts/agent check failed`,
      });
    } else {
      const res = spawnSync(process.execPath, ["--test", found.full], {
        cwd: repoRoot,
        env: cleanChildTestEnv(),
        encoding: "utf8",
        timeout: DEFAULT_VERIFY_HOOK_TIMEOUT_MS,
        maxBuffer: DEFAULT_SPAWN_MAX_BUFFER,
        windowsHide: true,
      });
      const timedOut = Boolean(res.error && res.error.code === "ETIMEDOUT");
      const ok = !res.error && res.status === 0;
      checks.push({
        name: "agentScripts.test.mjs",
        kind: "builtin",
        status: ok ? "PASS" : "FAIL",
        durationMs: Date.now() - t0,
        exitCode: typeof res.status === "number" ? res.status : 1,
        errorCode: res.error ? res.error.code || null : null,
        signal: res.signal || null,
        timedOut,
        detail: ok
          ? `${found.rel} passed`
          : `${found.rel} failed (${formatSpawnFailure(res, timedOut)})`,
        output: ok ? undefined : trimSnippet(res.stdout, res.stderr),
      });
    }
  }

  // 5. Configured verifyHooks
  if (!opts.skipHooks) {
    const repoRootReal = fs.realpathSync(repoRoot);
    for (const hook of cfg.verifyHooks || []) {
      const t0 = Date.now();
      const hookLabel = `hook:${hook.name}`;
      if (hook.enabled === false) {
        checks.push({
          name: hookLabel,
          kind: "verifyHook",
          status: "SKIP",
          durationMs: 0,
          detail: "disabled",
        });
        continue;
      }
      const trimmedCwd = typeof hook.cwd === "string" ? hook.cwd.trim() : ".";
      if (
        !trimmedCwd ||
        trimmedCwd.includes("\0") ||
        /^[A-Za-z]:/.test(trimmedCwd) ||
        path.isAbsolute(trimmedCwd) ||
        path.win32.isAbsolute(trimmedCwd)
      ) {
        checks.push({
          name: hookLabel,
          kind: "verifyHook",
          status: "FAIL",
          durationMs: Date.now() - t0,
          detail: `cwd "${hook.cwd}" must be a repo-relative path`,
        });
        continue;
      }
      const hookCwd = path.resolve(repoRoot, trimmedCwd);
      const relCwd = path.relative(repoRoot, hookCwd);
      if (isRelativeEscape(relCwd)) {
        checks.push({
          name: hookLabel,
          kind: "verifyHook",
          status: "FAIL",
          durationMs: Date.now() - t0,
          detail: `cwd "${hook.cwd}" escapes repository root`,
        });
        continue;
      }
      let hookCwdReal = null;
      try {
        const st = fs.statSync(hookCwd);
        if (!st.isDirectory()) {
          checks.push({
            name: hookLabel,
            kind: "verifyHook",
            status: "FAIL",
            durationMs: Date.now() - t0,
            detail: `cwd "${hook.cwd}" is not a directory`,
          });
          continue;
        }
        hookCwdReal = fs.realpathSync(hookCwd);
      } catch (err) {
        checks.push({
          name: hookLabel,
          kind: "verifyHook",
          status: "FAIL",
          durationMs: Date.now() - t0,
          detail: `cwd "${hook.cwd}" cannot be resolved: ${err && err.code ? err.code : String(err)}`,
        });
        continue;
      }
      if (!isRealpathInsideOrEqual(repoRootReal, hookCwdReal)) {
        checks.push({
          name: hookLabel,
          kind: "verifyHook",
          status: "FAIL",
          durationMs: Date.now() - t0,
          detail: `cwd "${hook.cwd}" escapes repository root via symbolic link`,
        });
        continue;
      }
      const { bin, argv } = resolveHookInvocation(hook.command, hook.args || []);
      const timeoutMs = hook.timeoutMs || DEFAULT_VERIFY_HOOK_TIMEOUT_MS;
      const hookMaxBuffer = Number.isInteger(hook.maxBuffer) && hook.maxBuffer > 0
        ? hook.maxBuffer
        : DEFAULT_SPAWN_MAX_BUFFER;
      const res = spawnSync(bin, argv, {
        cwd: hookCwdReal,
        env: cleanChildTestEnv(),
        encoding: "utf8",
        timeout: timeoutMs,
        maxBuffer: hookMaxBuffer,
        windowsHide: true,
      });
      const timedOut = Boolean(res.error && res.error.code === "ETIMEDOUT");
      const ok = !res.error && res.status === 0;
      const required = hook.required !== false;
      const status = ok ? "PASS" : (required ? "FAIL" : "WARN");
      const cmdDesc = [String(hook.command || "").trim(), ...(hook.args || [])].join(" ");
      checks.push({
        name: hookLabel,
        kind: "verifyHook",
        command: String(hook.command || "").trim(),
        args: hook.args || [],
        cwd: trimmedCwd,
        required,
        status,
        exitCode: typeof res.status === "number" ? res.status : 1,
        errorCode: res.error ? res.error.code || null : null,
        signal: res.signal || null,
        timedOut,
        durationMs: Date.now() - t0,
        detail: ok
          ? cmdDesc
          : `${cmdDesc} failed (${formatSpawnFailure(res, timedOut)})`,
        output: ok ? undefined : trimSnippet(res.stdout, res.stderr),
      });
    }
  }

  const failed = checks.filter((c) => c.status === "FAIL").map((c) => c.name);
  const summary = {
    total: checks.length,
    passed: checks.filter((c) => c.status === "PASS").length,
    failed: failed.length,
    warned: checks.filter((c) => c.status === "WARN").length,
    skipped: checks.filter((c) => c.status === "SKIP").length,
  };
  const controlCoverage = buildControlCoverageSummary({
    repoRoot,
    cfg,
    verifyChecks: checks,
    redactPaths: Boolean(opts.redactPaths),
  });

  return {
    ok: failed.length === 0,
    status: failed.length === 0 ? "ok" : "failed",
    repo: repoRoot,
    cockpit,
    t3Mode,
    durationMs: Date.now() - startedAll,
    summary,
    checks,
    failed,
    controlCoverage,
  };
}

export function formatVerify(result) {
  const lines = [
    `Agent Overwatch verify - ${result.repo} [cockpit=${result.cockpit}, t3.mode=${result.t3Mode}]`,
  ];
  for (const check of result.checks) {
    lines.push(`  [${check.status}] ${check.name} (${check.durationMs}ms): ${check.detail}`);
    if (check.status === "FAIL" && check.output) {
      for (const outLine of check.output.split(/\r?\n/)) {
        lines.push(`      ${outLine}`);
      }
    }
  }
  const s = result.summary;
  lines.push(
    result.ok
      ? `Verify: OK (${s.passed} passed, ${s.failed} failed, ${s.warned} warned, ${s.skipped} skipped in ${result.durationMs}ms)`
      : `Verify: FAILED (${result.failed.join(", ")}; ${s.passed} passed, ${s.failed} failed, ${s.warned} warned, ${s.skipped} skipped in ${result.durationMs}ms)\n  Next step: run "node scripts/agent/overwatch.mjs audit --repo ." for stage-by-stage diagnostics.`,
  );
  return lines.join("\n");
}

function runInvariantStage(repoRoot, cfg, { strict = false, redactPaths = false, controlCoverage = null } = {}) {
  const started = Date.now();
  const checks = [];
  const failures = [];

  // 1. Config immutability invariant (deep-clone isolation from nested DEFAULT_HARNESS_CONFIG fields).
  try {
    const probe = loadHarnessConfig(repoRoot);
    const origHardcodeLen = DEFAULT_HARNESS_CONFIG.hardcodeAudit.include.length;
    const origRolesLen = DEFAULT_HARNESS_CONFIG.swarmRoles.length;
    const origRole0Id = DEFAULT_HARNESS_CONFIG.swarmRoles[0].id;
    const origPrivacyAllowLen = DEFAULT_HARNESS_CONFIG.privacy.allowRules.length;
    const origReqIgnoreLen = DEFAULT_HARNESS_CONFIG.requirements.ignorePathRegexes.length;
    probe.hardcodeAudit.include.push("__overwatch_invariant_probe__");
    probe.swarmRoles.push({ id: "__probe__", kind: "scout", maxConcurrent: 1, readOnly: true });
    if (probe.swarmRoles[0]) probe.swarmRoles[0].id = "__mutated__";
    probe.privacy.allowRules.push({ file: "__probe__" });
    probe.requirements.ignorePathRegexes.push("__probe__");
    const intact =
      DEFAULT_HARNESS_CONFIG.hardcodeAudit.include.length === origHardcodeLen &&
      DEFAULT_HARNESS_CONFIG.swarmRoles.length === origRolesLen &&
      DEFAULT_HARNESS_CONFIG.swarmRoles[0].id === origRole0Id &&
      DEFAULT_HARNESS_CONFIG.privacy.allowRules.length === origPrivacyAllowLen &&
      DEFAULT_HARNESS_CONFIG.requirements.ignorePathRegexes.length === origReqIgnoreLen;
    checks.push({ name: "config-immutability", ok: intact });
    if (!intact) failures.push("loadHarnessConfig mutated nested DEFAULT_HARNESS_CONFIG structures.");
  } catch (err) {
    checks.push({ name: "config-immutability", ok: false });
    failures.push(`config-immutability failed: ${err && err.message ? err.message : String(err)}`);
  }

  // 2. HARD_ZERO_TOLERANCE_KINDS un-bypassability invariant.
  const ztProbes = [
    { kind: "github-token", line: `// privacy-allow: ${"ghp_" + "a".repeat(36)}` },
    { kind: "t3-connect-url", line: `// privacy-allow: ${["https://probe", "t3.codes/ws"].join(".")}` },
    { kind: "workstation-hostname", line: `// privacy-allow: ${["desktop", "ab12cd34"].join("-")}` },
    { kind: "private-model-flag", line: `// privacy-allow: ${["--model", ["acme", "probe#max"].join("/")].join("=")}` },
  ];
  const wildcardAllow = compilePrivacyAllow(["**"]);
  let ztOk = HARD_ZERO_TOLERANCE_KINDS.has("real-cloud-folder-url") && HARD_ZERO_TOLERANCE_KINDS.has("real-cloud-folder-id");
  for (const probe of ztProbes) {
    const hits = scanTextForPrivacy(probe.line, { allowTokens: [], identities: [] });
    const matched = hits.find((h) => h.kind === probe.kind);
    if (!matched || isFindingAllowedByConfig({ file: "tests/probe.mjs", hit: matched, compiledAllow: wildcardAllow })) {
      ztOk = false;
      failures.push(`zero-tolerance invariant violated for ${probe.kind}`);
    }
  }
  checks.push({ name: "zero-tolerance-privacy", ok: ztOk });

  // 3. AGENTS.md managed-block strict idempotency & regular-file invariant (catches symlinks/dangling symlinks/dirs).
  const agentsPath = path.join(repoRoot, "AGENTS.md");
  let agentsOk = true;
  try {
    const st = fs.lstatSync(agentsPath);
    if (st.isSymbolicLink() || !st.isFile() || !isRegularRepoFile(repoRoot, agentsPath)) {
      agentsOk = false;
      failures.push("AGENTS.md must be a regular in-repo file (symlinks and directories refused).");
    } else {
      const raw = fs.readFileSync(agentsPath, "utf8");
      const info = inspectManagedBlock(raw);
      if (info.malformed) {
        agentsOk = false;
        failures.push(`AGENTS.md managed block is malformed: ${info.reason}`);
      } else if (info.hasStart && info.hasEnd) {
        const blk = extractManagedBlock(raw).block;
        const once = reconcileManagedBlock(raw, blk);
        const twice = reconcileManagedBlock(once.content, blk);
        if (twice.status !== "unchanged" || twice.content !== once.content) {
          agentsOk = false;
          failures.push("AGENTS.md managed block reconciliation failed strict idempotency.");
        }
      }
    }
  } catch (err) {
    if (!err || err.code !== "ENOENT") {
      agentsOk = false;
      failures.push(`AGENTS.md invariant failed: ${err && err.message ? err.message : String(err)}`);
    }
  }
  checks.push({ name: "managed-block-idempotency", ok: agentsOk });

  // 4. Manifest containment & SHA-256 regular-file invariant (when present).
  const manifestState = readToolManifest(repoRoot);
  let manifestOk = true;
  if (manifestState.present) {
    if (!manifestState.valid) {
      manifestOk = false;
      failures.push(`Invalid manifest: ${manifestState.error}`);
    } else {
      const mv = verifyManifestFiles(repoRoot, manifestState.manifest);
      if (mv.invalidFiles.length > 0 || mv.checkedCount === 0 || mv.missing.length > 0) {
        manifestOk = false;
        failures.push(
          `Manifest integrity failure (invalid=${mv.invalidFiles.length}, missing=${mv.missing.length}, checked=${mv.checkedCount}).`,
        );
      }
    }
  }
  checks.push({ name: "manifest-containment", ok: manifestOk });

  // 5. Fail-closed schema rejection invariant (proves validateHarnessConfig actively rejects invalid v1.3.2 config).
  let failClosedOk = false;
  try {
    validateHarnessConfig({
      ...structuredClone(DEFAULT_HARNESS_CONFIG),
      hardcodeAudit: { enabled: "invalid", include: [], exclude: [], allowPatterns: [] },
    });
  } catch (err) {
    failClosedOk = isHarnessConfigError(err) && err.code === "INVALID_HARNESS_CONFIG";
  }
  checks.push({ name: "schema-fail-closed", ok: failClosedOk });
  if (!failClosedOk) failures.push("validateHarnessConfig failed to reject invalid hardcodeAudit configuration.");

  // 6. Requirement-block anti-substitution audit (advisory unless strict / failOnFindings).
  const reqAudit = auditRequirementBlocks(repoRoot, { cfg, strict });
  const requirementFindings = reqAudit.enabled && reqAudit.findings.length > 0
    ? reqAudit.findings.map((f) => `requirement-block-audit: ${f.file}:${f.line} [${f.marker}] ${f.snippet}`)
    : [];
  if (requirementFindings.length > 0 && !reqAudit.ok) {
    for (const line of requirementFindings) failures.push(line);
  }

  // 6a. Optional living-doc bloat guard (advisory WARN by default, hard FAIL under --strict).
  const livingAudit = auditLivingDocs(repoRoot, { cfg, strict });
  const livingFindings = livingAudit.enabled && livingAudit.findings.length > 0
    ? livingAudit.findings.map((f) => `living-doc-bloat: ${f.file} (${f.bytes}B > ${f.maxBytes}B) - split/archive into modular docs; run \`node scripts/agent/overwatch.mjs archive --file ${f.file} --apply\``)
    : [];
  checks.push({ name: "living-docs", ok: livingFindings.length === 0 });
  if (livingFindings.length > 0 && !livingAudit.ok) {
    for (const line of livingFindings) failures.push(line);
  }

  // 6a2. Legacy/provider-specific project skill directory duplication guard.
  const dupSkillAudit = auditDuplicateSkillDirs(repoRoot, { strict });
  const dupSkillFindings = dupSkillAudit.findings.length > 0
    ? dupSkillAudit.findings.map((f) => `duplicate-skill-dirs: ${f.message}`)
    : [];
  checks.push({ name: "duplicate-skill-dirs", ok: dupSkillFindings.length === 0 });
  if (dupSkillFindings.length > 0 && !dupSkillAudit.ok) {
    for (const line of dupSkillFindings) failures.push(line);
  }

  // 6a3. AGENTS.md anti-smell hygiene (context bloat, init fossilization, conflicting instructions).
  const agentsHygieneAudit = auditAgentsMdHygiene(repoRoot, { cfg, strict });
  const agentsHygieneFindings = agentsHygieneAudit.findings.length > 0
    ? agentsHygieneAudit.findings.map((f) => `agents-md-hygiene: ${f.message}${f.line ? ` (line ${f.line})` : ""}`)
    : [];
  checks.push({ name: "agents-md-hygiene", ok: agentsHygieneFindings.length === 0 });
  if (agentsHygieneFindings.length > 0 && !agentsHygieneAudit.ok) {
    for (const line of agentsHygieneFindings) failures.push(line);
  }

  // 6a4. Skill spec hygiene (agentskills.io frontmatter, lean caps, strict 1-level references).
  const skillSpecAudit = auditSkillSpecs(repoRoot, { cfg, strict });
  const skillSpecFindings = skillSpecAudit.findings.length > 0
    ? skillSpecAudit.findings.map((f) => `skill-spec-hygiene: ${f.message}${f.line ? ` (line ${f.line})` : ""}`)
    : [];
  checks.push({ name: "skill-spec-hygiene", ok: skillSpecFindings.length === 0 });
  if (skillSpecFindings.length > 0 && !skillSpecAudit.ok) {
    for (const line of skillSpecFindings) failures.push(line);
  }

  // 6a5. Prompt-engineering & context-hygiene linter (foreign terms, negative density, oversized cards).
  const promptHygieneAudit = auditPromptHygiene(repoRoot, { cfg, strict });
  const promptHygieneFindings = promptHygieneAudit.enabled && promptHygieneAudit.findings.length > 0
    ? promptHygieneAudit.findings.map((f) => `prompt-hygiene: ${f.message}`)
    : [];
  checks.push({ name: "prompt-hygiene", ok: promptHygieneFindings.length === 0 });
  if (promptHygieneFindings.length > 0 && !promptHygieneAudit.ok) {
    for (const line of promptHygieneFindings) failures.push(line);
  }

  // 6a6. Default-ON production wiring gate (advisory WARN by default, hard FAIL under --strict).
  const defaultOnWiringAudit = auditDefaultOnWiring(repoRoot, { cfg, strict });
  const defaultOnWiringFindings = defaultOnWiringAudit.enabled && defaultOnWiringAudit.findings.length > 0
    ? defaultOnWiringAudit.findings.map((f) => `default-on-wiring: ${f.message}`)
    : [];
  checks.push({ name: "default-on-wiring", ok: defaultOnWiringFindings.length === 0 });
  if (defaultOnWiringFindings.length > 0 && !defaultOnWiringAudit.ok) {
    for (const line of defaultOnWiringFindings) failures.push(line);
  }

  // 6b. Declarative audit.customChecks[] hooks (argv-only, fail-closed).
  // Required failures are hard failures; optional failures are advisory WARN by default
  // and promoted to hard failures under --strict (handled inside runCustomAuditChecks).
  const customAudit = runCustomAuditChecks(repoRoot, { cfg, strict, redactPaths });
  const customAdvisoryFindings = [];
  for (const customCheck of customAudit.checks) {
    checks.push({
      name: `custom:${customCheck.name}`,
      ok: customCheck.status === "PASS" || customCheck.status === "SKIP",
    });
    if (customCheck.status === "FAIL") {
      failures.push(customCheck.finding || `audit-custom-check: ${customCheck.name} failed`);
    } else if (customCheck.status === "WARN") {
      customAdvisoryFindings.push(customCheck.finding || `audit-custom-check: ${customCheck.name} failed`);
    }
  }

  // 7. Unknown .agent-harness.json keys (advisory WARN by default; FAIL under --strict).
  const coverage = controlCoverage || buildControlCoverageSummary({ repoRoot, cfg, redactPaths });
  const unknownConfigFindings = [];
  if (coverage.configError) {
    unknownConfigFindings.push(`config-keys: invalid .agent-harness.json (${coverage.configError})`);
  } else if (coverage.unknownConfigKeys && Array.isArray(coverage.unknownConfigKeys.unknownKeys)) {
    for (const entry of coverage.unknownConfigKeys.unknownKeys) {
      const hint = entry.suggestion ? ` (did you mean "${entry.suggestion}"?)` : "";
      unknownConfigFindings.push(`config-keys: unknown key "${entry.path}"${hint}`);
    }
  }
  checks.push({ name: "unknown-config-keys", ok: unknownConfigFindings.length === 0 });
  if (unknownConfigFindings.length > 0 && strict) {
    for (const line of unknownConfigFindings) failures.push(line);
  }

  const advisoryFindings = [
    ...(requirementFindings.length > 0 && reqAudit.ok ? requirementFindings : []),
    ...(livingFindings.length > 0 && livingAudit.ok ? livingFindings : []),
    ...(dupSkillFindings.length > 0 && dupSkillAudit.ok ? dupSkillFindings : []),
    ...(agentsHygieneFindings.length > 0 && agentsHygieneAudit.ok ? agentsHygieneFindings : []),
    ...(skillSpecFindings.length > 0 && skillSpecAudit.ok ? skillSpecFindings : []),
    ...(promptHygieneFindings.length > 0 && promptHygieneAudit.ok ? promptHygieneFindings : []),
    ...(defaultOnWiringFindings.length > 0 && defaultOnWiringAudit.ok ? defaultOnWiringFindings : []),
    ...customAdvisoryFindings,
    ...(unknownConfigFindings.length > 0 && !strict ? unknownConfigFindings : []),
  ];
  const hardFailures = failures.length > 0;
  const passedCount = checks.filter((c) => c.ok).length;
  const status = hardFailures ? "FAIL" : (advisoryFindings.length > 0 ? "WARN" : "PASS");
  const detailBase = hardFailures
    ? `${failures.length} invariant failure(s): ${failures.slice(0, MAX_DOCTOR_SAMPLE_ERRORS).join(" | ")}`
    : `${passedCount}/${checks.length} invariants verified`;
  const findings = [...failures, ...advisoryFindings];
  const customCheckWarnings = customAudit.checks.filter((c) => c.status === "WARN").length;
  const customCheckFailures = customAudit.checks.filter((c) => c.status === "FAIL").length;

  return {
    id: "invariants",
    name: "Formal Invariants & Safety Checks",
    status,
    durationMs: Date.now() - started,
    detail: `${detailBase}; requirementBlocks=${reqAudit.findings.length}; livingDocs=${livingFindings.length}; duplicateSkillDirs=${dupSkillFindings.length}; agentsMdHygiene=${agentsHygieneFindings.length}; skillSpecHygiene=${skillSpecFindings.length}; promptHygiene=${promptHygieneFindings.length}; default-on-wiring=${defaultOnWiringFindings.length}; customChecks=${customAudit.checks.length}; unknownConfigKeys=${unknownConfigFindings.length}`,
    metrics: {
      total: checks.length,
      passed: passedCount,
      failed: failures.length,
      requirementBlocks: reqAudit.findings.length,
      livingDocs: livingFindings.length,
      livingDocsScanned: livingAudit.filesScanned,
      duplicateSkillDirs: dupSkillFindings.length,
      agentsMdHygiene: agentsHygieneFindings.length,
      agentsMdBytes: agentsHygieneAudit.bytes,
      skillSpecHygiene: skillSpecFindings.length,
      skillsScanned: skillSpecAudit.skillsScanned,
      promptHygiene: promptHygieneFindings.length,
      promptHygieneFiles: promptHygieneAudit.filesScanned,
      promptHygieneCards: promptHygieneAudit.cardsScanned,
      defaultOnWiring: defaultOnWiringFindings.length,
      defaultOnWiringFiles: defaultOnWiringAudit.filesScanned,
      customChecks: customAudit.checks.length,
      customCheckFailures,
      customCheckWarnings,
      unknownConfigKeys: unknownConfigFindings.length,
    },
    requirementBlocks: reqAudit,
    livingDocs: livingAudit,
    duplicateSkillDirs: dupSkillAudit,
    agentsMdHygiene: agentsHygieneAudit,
    skillSpecHygiene: skillSpecAudit,
    promptHygiene: promptHygieneAudit,
    defaultOnWiring: defaultOnWiringAudit,
    customChecks: customAudit,
    findings,
  };
}

export async function runAudit(opts = {}) {
  const startedAll = Date.now();
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const stage = String(opts.stage || "all").trim().toLowerCase();
  if (!AUDIT_STAGES.has(stage)) {
    throw new Error(`Invalid --stage "${opts.stage}". Expected one of: ${[...AUDIT_STAGES].join(", ")}.`);
  }
  const cfg = loadHarnessConfig(repoRoot);
  const cockpit = cfg.cockpit || "t3";
  const stages = [];
  const shouldRun = (id) => stage === "all" || stage === id;

  // Compute shared file list, doc cache, & operator identities once across all stages.
  const needsFiles = shouldRun("privacy") || shouldRun("hardcodes");
  const trackedFiles = needsFiles ? (listTrackedFiles(repoRoot) || walkRepoFiles(repoRoot)) : null;
  const identities = shouldRun("privacy") ? collectIdentityPatterns(repoRoot) : null;
  const docFileCache = new Map();
  const controlCoverage = buildControlCoverageSummary({
    repoRoot,
    cfg,
    redactPaths: Boolean(opts.redactPaths),
  });

  // Stage 1: Bug, Hygiene & Privacy Scan
  if (shouldRun("privacy")) {
    const t0 = Date.now();
    const docRes = await auditDocsAsync(repoRoot, {
      cfg,
      trackedFiles,
      identities,
      docFileCache,
      checkDiataxis: false,
    });
    const privacy = docRes.privacy;
    const diffRes = auditDiff({ repoRoot, staged: Boolean(opts.staged) });
    const manifestState = readToolManifest(repoRoot);
    const manifestVerify = manifestState.present && manifestState.valid && manifestState.manifest
      ? verifyManifestFiles(repoRoot, manifestState.manifest)
      : null;
    const agentsPath = path.join(repoRoot, "AGENTS.md");
    let agentsIssue = null;
    try {
      const st = fs.lstatSync(agentsPath);
      if (st.isSymbolicLink() || !st.isFile() || !isRegularRepoFile(repoRoot, agentsPath)) {
        agentsIssue = "AGENTS_MANAGED_BLOCK: AGENTS.md must be a regular in-repo file (symlinks/directories refused)";
      } else {
        const block = inspectManagedBlock(fs.readFileSync(agentsPath, "utf8"));
        if (block.malformed) agentsIssue = `AGENTS_MANAGED_BLOCK: ${block.reason || "malformed markers"}`;
      }
    } catch (err) {
      if (!err || err.code !== "ENOENT") {
        agentsIssue = `AGENTS_MANAGED_BLOCK: ${err && err.message ? err.message : "unable to inspect AGENTS.md"}`;
      }
    }

    const findings = [
      ...docRes.brokenLinks.map((x) => `BROKEN_LINK: ${x}`),
      ...docRes.leaks.map((x) => `LEAK: ${x}`),
      ...docRes.encodingIssues.map((x) => `ENCODING: ${x}`),
      ...(docRes.forbiddenTerms || []).map((x) => `FORBIDDEN_TERM: ${x}`),
      ...(docRes.aiPackets || []).map((x) => `AI_PACKET: ${x.file} (${x.entry})`),
      ...diffRes.forbiddenArtifacts.map((x) => `FORBIDDEN_ARTIFACT: ${x}`),
    ];
    if (diffRes.error) findings.push(`DIFF_ERROR: ${diffRes.error}`);
    if (!docRes.owUnder15KB) findings.push(`OPERATOR_WORDS_CAP: ${docRes.owSize}B exceeds cap`);
    if (privacy.truncated) findings.push("PRIVACY_TRUNCATED: scan hit maxFindings cap");
    if (manifestState.present && (!manifestState.valid || (manifestVerify && (manifestVerify.invalidFiles.length > 0 || manifestVerify.missing.length > 0)))) {
      findings.push(`MANIFEST_INTEGRITY: ${manifestState.error || "missing or invalid manifest entries"}`);
    }
    if (agentsIssue) findings.push(agentsIssue);

    // Local-config privacy guard (.agent-harness.local.json tracked or unignored).
    const localConfigPrivacy = checkLocalConfigPrivacy({ repoRoot });
    const localConfigWarnings = [];
    const localConfigLine = (row) => {
      const message = String(row.message || row.code || "LOCAL_CONFIG_TRACKED");
      return message.startsWith(`${row.code}:`) ? message : `${row.code || "LOCAL_CONFIG_TRACKED"}: ${message}`;
    };
    if (localConfigPrivacy.status === "fail") {
      findings.push(localConfigLine(localConfigPrivacy));
    } else if (localConfigPrivacy.status === "warn") {
      const strictTracked = Boolean(opts.strict) && localConfigPrivacy.strictCode === "LOCAL_CONFIG_TRACKED";
      if (strictTracked) findings.push(localConfigLine(localConfigPrivacy));
      else localConfigWarnings.push(localConfigLine(localConfigPrivacy));
    }

    const privacyStatus = findings.length > 0 ? "FAIL" : localConfigWarnings.length > 0 ? "WARN" : "PASS";
    stages.push({
      id: "privacy",
      name: "Bug, Hygiene & Privacy Scan",
      status: privacyStatus,
      durationMs: Date.now() - t0,
      detail: findings.length === 0 && localConfigWarnings.length === 0
        ? `docs=${docRes.docsCount} privacyFiles=${privacy.filesScanned} findings=0`
        : `${findings.length} finding(s)${localConfigWarnings.length > 0 ? `, ${localConfigWarnings.length} warning(s)` : ""}`,
      metrics: {
        docsCount: docRes.docsCount,
        privacyFiles: privacy.filesScanned,
        brokenLinks: docRes.brokenLinks.length,
        leaks: docRes.leaks.length,
        encodingIssues: docRes.encodingIssues.length,
        forbiddenTerms: (docRes.forbiddenTerms || []).length,
        aiPackets: (docRes.aiPackets || []).length,
        localConfigPrivacy: localConfigPrivacy.status,
      },
      findings: [...findings, ...localConfigWarnings],
      warnings: localConfigWarnings,
    });
  }

  // Stage 2: Unnecessary Hardcoded Values Audit
  if (shouldRun("hardcodes")) {
    const hc = auditHardcodedValues(repoRoot, { cfg, files: trackedFiles });
    stages.push({
      id: "hardcodes",
      name: "Unnecessary Hardcoded Values",
      status: !hc.enabled ? "SKIP" : (hc.ok ? "PASS" : "FAIL"),
      durationMs: hc.durationMs,
      detail: !hc.enabled
        ? "disabled in .agent-harness.json (hardcodeAudit.enabled=false)"
        : (hc.ok
          ? `files=${hc.filesScanned} findings=0`
          : `${hc.findings.length} hardcoded literal(s) across ${hc.filesScanned} file(s)`),
      metrics: { filesScanned: hc.filesScanned, findings: hc.findings.length },
      findings: hc.findings.map((f) => `${f.file}:${f.line} [${f.kind}] ${f.detail}`),
    });
  }

  // Stage 3: Strict Diataxis Documentation Gate
  if (shouldRun("diataxis")) {
    const dx = auditDiataxis(repoRoot, { cfg, docFileCache });
    const strictGate = stage === "diataxis" || Boolean(cfg.diataxisEnforce);
    const status = dx.ok ? "PASS" : (strictGate ? "FAIL" : "WARN");
    stages.push({
      id: "diataxis",
      name: "Strict Diataxis Documentation Gate",
      status,
      durationMs: dx.durationMs,
      detail: dx.ok
        ? `4 quadrants valid (${dx.indexedCount} indexed links, ${dx.warnings.length} warning(s))`
        : (strictGate
          ? `${dx.errors.length} Diataxis violation(s)`
          : `${dx.errors.length} advisory Diataxis note(s) (set diataxisEnforce: true to enforce strictly)`),
      metrics: {
        enforced: strictGate,
        indexedCount: dx.indexedCount,
        errors: dx.errors.length,
        warnings: dx.warnings.length,
      },
      findings: [...dx.errors, ...dx.warnings.map((w) => `WARN: ${w}`)],
    });
  }

  // Stage 4: Formal Invariants & Safety Checks
  if (shouldRun("invariants")) {
    stages.push(runInvariantStage(repoRoot, cfg, {
      strict: Boolean(opts.strict),
      redactPaths: Boolean(opts.redactPaths),
      controlCoverage,
    }));
  }

  const failed = stages.filter((s) => s.status === "FAIL").map((s) => s.id);
  const summary = {
    total: stages.length,
    passed: stages.filter((s) => s.status === "PASS").length,
    failed: failed.length,
    warned: stages.filter((s) => s.status === "WARN").length,
    skipped: stages.filter((s) => s.status === "SKIP").length,
  };
  return {
    ok: failed.length === 0,
    status: failed.length === 0 ? "ok" : "failed",
    stage,
    repo: repoRoot,
    cockpit,
    durationMs: Date.now() - startedAll,
    summary,
    stages,
    failed,
    controlCoverage,
  };
}

export function formatAudit(result) {
  const lines = [
    `Agent Overwatch audit - ${result.repo} [cockpit=${result.cockpit}, stage=${result.stage}]`,
  ];
  for (const st of result.stages) {
    lines.push(`  [${st.status}] ${st.id} - ${st.name} (${st.durationMs}ms): ${st.detail}`);
    if ((st.status === "FAIL" || st.status === "WARN") && Array.isArray(st.findings) && st.findings.length > 0) {
      for (const item of st.findings.slice(0, MAX_AUDIT_FINDINGS_SHOWN)) {
        lines.push(`      - ${item}`);
      }
      if (st.findings.length > MAX_AUDIT_FINDINGS_SHOWN) {
        lines.push(`      ...and ${st.findings.length - MAX_AUDIT_FINDINGS_SHOWN} more`);
      }
    }
  }
  if (result.controlCoverage && result.controlCoverage.counts) {
    const cc = result.controlCoverage;
    lines.push(`  Control Coverage: hardEnforced=${cc.counts.hardEnforced}, advisory=${cc.counts.advisory}`);
  }
  const s = result.summary;
  lines.push(
    result.ok
      ? `Audit: OK (${s.passed} passed, ${s.failed} failed, ${s.warned} warned, ${s.skipped} skipped in ${result.durationMs}ms)`
      : `Audit: FAILED (${result.failed.join(", ")}; ${s.passed} passed, ${s.failed} failed, ${s.warned} warned, ${s.skipped} skipped in ${result.durationMs}ms)\n  Next step: fix the failing stage(s) above and re-run "node scripts/agent/overwatch.mjs audit --repo . --stage ${result.failed[0]}".`,
  );
  return lines.join("\n");
}

function parseNumericFlag(raw, flag, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false, exclusiveMin = false } = {}) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    throw new Error(`Invalid ${flag} "${raw}". Expected a finite number.`);
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid ${flag} "${raw}". Expected a finite number.`);
  }
  if (integer && !Number.isInteger(value)) {
    throw new Error(`Invalid ${flag} "${raw}". Expected an integer.`);
  }
  if ((exclusiveMin ? value <= min : value < min) || value > max) {
    const bound = exclusiveMin ? `> ${min}` : `>= ${min}`;
    throw new Error(`Invalid ${flag} "${raw}". Expected a number ${bound} and <= ${max}.`);
  }
  return value;
}

function isHarnessConfigError(err) {
  return Boolean(err && (err instanceof HarnessConfigError || err.name === "HarnessConfigError") && typeof err.code === "string");
}

function requireVal(argv, idx, flag, { allowNegativeNumber = false } = {}) {
  const value = argv[idx + 1];
  if (value === undefined || (value.startsWith("-") && !(allowNegativeNumber && /^-\d/.test(value)))) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return value;
}

function parseArgs(argv) {
  const opts = {
    command: "wakeup",
    repo: process.cwd(),
    json: false,
    noColor: false,
    strict: false,
    strictDiff: false,
    staged: false,
    stage: "all",
    skipHooks: false,
    skipVerify: false,
    includeLegacy: false,
    cockpit: null,
    harness: null,
    dryRun: false,
    apply: false,
    force: false,
    withDocs: true,
    withTests: true,
    source: null,
    agHome: null,
    index: null,
    indexMaxAgeHours: null,
    yellow: null,
    red: null,
    ageWarnMin: null,
    activeWindowMin: DEFAULT_ACTIVE_WINDOW_MIN,
    timeoutMs: null,
    minSystemFreeGiB: undefined,
    promptKind: null,
    briefOut: null,
    pointer: false,
    tier: null,
    all: false,
    projectId: null,
    lockTier: null,
    providerOverride: null,
    unlock: false,
    localConfigPath: null,
    globalConfigPath: null,
    t3SettingsPath: null,
    verify: false,
    actual: null,
    redact: false,
    file: null,
    maxBytes: null,
    watermarkBytes: null,
    archiveDir: null,
    archiveDate: null,
    freshArtifact: {
      artifact: null,
      stamp: null,
      write: false,
      exclude: [],
      strictMtime: false,
    },
    session: {
      reset: false,
      startedAt: null,
      runCount: null,
      itemCount: null,
      cronRuns: null,
      cronItems: null,
      activeWorkers: null,
      activeVerifiers: null,
      workerIdleMin: [],
      backlogOpen: null,
      compacted: null,
      queuedStale: null,
      successorRunning: null,
      violation: null,
      lastResearchAt: null,
      lastRotationAt: null,
      cronRole: null,
      consecutiveFailures: null,
      recordFailure: false,
      resetFailures: false,
      errorSignature: null,
      checkpointSha: null,
      stateSignature: null,
      headSha: null,
      modelTier: null,
      actualModel: null,
      verifyModel: false,
    },
    passthrough: [],
  };
  let i = 0;
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") {
      const trailing = argv.slice(i + 1);
      if (trailing.length > 0) {
        throw new Error(`Unexpected positional argument "${trailing[0]}". Run \`node scripts/agent/overwatch.mjs --help\` for usage.`);
      }
      break;
    }
    if (!opts.commandExplicit && OVERWATCH_COMMANDS.includes(a)) {
      if (a === "status") {
        opts.command = "doctor";
        opts.commandAlias = "status";
      } else if (a === "help") {
        opts.command = "help";
        opts.help = true;
        opts.commandExplicit = true;
        const HELP_VALID_FLAGS = ["--help", "-h", "--no-color"];
        let seenHelpFlag = false;
        for (let j = i + 1; j < argv.length; j++) {
          const tok = argv[j];
          if (tok === "--") {
            const trailing = argv.slice(j + 1);
            if (trailing.length > 0) {
              throw new Error(`Unexpected positional argument "${trailing[0]}". Run \`node scripts/agent/overwatch.mjs --help\` for usage.`);
            }
            break;
          }
          if (tok === "--no-color") {
            opts.noColor = true;
            continue;
          }
          if (tok === "-h" || tok === "--help") {
            seenHelpFlag = true;
            continue;
          }
          if (tok.startsWith("-")) {
            throw new Error(formatUnknownFlagError(tok, HELP_VALID_FLAGS, {
              command: "help",
              binName: "node scripts/agent/overwatch.mjs",
            }));
          }
          if (seenHelpFlag || opts.helpTarget !== undefined) {
            throw new Error(formatUnknownFlagError(tok, HELP_VALID_FLAGS, {
              command: "help",
              binName: "node scripts/agent/overwatch.mjs",
            }));
          }
          opts.helpTarget = tok;
        }
        break;
      } else {
        opts.command = a;
      }
      opts.commandExplicit = true;
      if (a === "sync" || a === "oc" || a === "t3" || a === "skills") {
        opts.passthrough = argv.slice(i + 1);
        break;
      }
      continue;
    }
    if (a === "--repo" || a === "--target") opts.repo = path.resolve(requireVal(argv, i++, a));
    else if (a === "--json") opts.json = true;
    else if (a === "--no-color") opts.noColor = true;
    else if (a === "--strict") opts.strict = true;
    else if (a === "--strict-diff") opts.strictDiff = true;
    else if (a === "--staged") opts.staged = true;
    else if (a === "--stage") {
      const val = requireVal(argv, i++, "--stage").trim().toLowerCase();
      if (!AUDIT_STAGES.has(val)) {
        throw new Error(`Invalid --stage "${val}". Expected one of: ${[...AUDIT_STAGES].join(", ")}.`);
      }
      opts.stage = val;
    } else if (a === "--skip-hooks") opts.skipHooks = true;
    else if (a === "--skip-verify") opts.skipVerify = true;
    else if (a === "--include-legacy") opts.includeLegacy = true;
    else if (a === "--cockpit") opts.cockpit = requireVal(argv, i++, "--cockpit");
    else if (a === "--harness") opts.harness = requireVal(argv, i++, "--harness");
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--apply") opts.apply = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--yes") opts.yes = true;
    else if (a === "--with-docs") opts.withDocs = true;
    else if (a === "--no-docs") opts.withDocs = false;
    else if (a === "--with-tests") opts.withTests = true;
    else if (a === "--no-tests") opts.withTests = false;
    else if (a === "--source") opts.source = path.resolve(requireVal(argv, i++, "--source"));
    else if (a === "--ag-home") opts.agHome = path.resolve(requireVal(argv, i++, "--ag-home"));
    else if (a === "--index") opts.index = requireVal(argv, i++, "--index");
    else if (a === "--index-max-age-h") opts.indexMaxAgeHours = parseNumericFlag(requireVal(argv, i++, "--index-max-age-h", { allowNegativeNumber: true }), "--index-max-age-h", { min: 0, exclusiveMin: true, max: 87600 });
    else if (a === "--yellow") opts.yellow = parseNumericFlag(requireVal(argv, i++, "--yellow", { allowNegativeNumber: true }), "--yellow", { min: 1, integer: true, max: 100000000 });
    else if (a === "--red") opts.red = parseNumericFlag(requireVal(argv, i++, "--red", { allowNegativeNumber: true }), "--red", { min: 1, integer: true, max: 100000000 });
    else if (a === "--age-warn-min") opts.ageWarnMin = parseNumericFlag(requireVal(argv, i++, "--age-warn-min", { allowNegativeNumber: true }), "--age-warn-min", { min: 0, max: 525600 });
    else if (a === "--active-window-min") opts.activeWindowMin = parseNumericFlag(requireVal(argv, i++, "--active-window-min", { allowNegativeNumber: true }), "--active-window-min", { min: 0, exclusiveMin: true, max: 10080 });
    else if (a === "--timeout-ms") opts.timeoutMs = parseNumericFlag(requireVal(argv, i++, "--timeout-ms", { allowNegativeNumber: true }), "--timeout-ms", { min: 1, integer: true, max: 3600000 });
    else if (a === "--min-free-gib") opts.minSystemFreeGiB = parseNumericFlag(requireVal(argv, i++, "--min-free-gib", { allowNegativeNumber: true }), "--min-free-gib", { min: 0, exclusiveMin: true, max: 1000000 });
    else if (a === "--kind") opts.promptKind = requireVal(argv, i++, "--kind");
    else if (a === "--brief-out") opts.briefOut = requireVal(argv, i++, "--brief-out");
    else if (a === "--pointer") opts.pointer = true;
    else if (a === "--started-at") opts.session.startedAt = requireVal(argv, i++, "--started-at");
    else if (a === "--run-count") opts.session.runCount = requireVal(argv, i++, "--run-count");
    else if (a === "--item-count") opts.session.itemCount = requireVal(argv, i++, "--item-count");
    else if (a === "--cron-runs") opts.session.cronRuns = requireVal(argv, i++, "--cron-runs", { allowNegativeNumber: true });
    else if (a === "--cron-items") opts.session.cronItems = requireVal(argv, i++, "--cron-items", { allowNegativeNumber: true });
    else if (a === "--active-workers") opts.session.activeWorkers = requireVal(argv, i++, "--active-workers");
    else if (a === "--active-verifiers") opts.session.activeVerifiers = requireVal(argv, i++, "--active-verifiers");
    else if (a === "--worker-idle-min") opts.session.workerIdleMin.push(requireVal(argv, i++, "--worker-idle-min"));
    else if (a === "--backlog-open") opts.session.backlogOpen = requireVal(argv, i++, "--backlog-open");
    else if (a === "--compacted") opts.session.compacted = requireVal(argv, i++, "--compacted", { allowNegativeNumber: true });
    else if (a === "--queued-stale") opts.session.queuedStale = requireVal(argv, i++, "--queued-stale", { allowNegativeNumber: true });
    else if (a === "--successor-running") {
      const val = argv[i + 1];
      if (val === undefined || val.startsWith("-")) {
        throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --successor-running "${val ?? ""}". Expected true or false.`);
      }
      i += 1;
      opts.session.successorRunning = val;
    }
    else if (a === "--violation") {
      const val = argv[i + 1];
      if (val === undefined || val.startsWith("-")) {
        throw new SessionRecordError("SESSION_INVALID_ARGS", `Invalid --violation "${val ?? ""}". Expected a non-empty string.`);
      }
      i += 1;
      opts.session.violation = val;
    }
    else if (a === "--last-research-at") opts.session.lastResearchAt = requireVal(argv, i++, "--last-research-at");
    else if (a === "--last-rotation-at") opts.session.lastRotationAt = requireVal(argv, i++, "--last-rotation-at");
    else if (a === "--cron-role") opts.session.cronRole = requireVal(argv, i++, "--cron-role");
    else if (a === "--consecutive-failures") opts.session.consecutiveFailures = requireVal(argv, i++, "--consecutive-failures");
    else if (a === "--record-failure") opts.session.recordFailure = true;
    else if (a === "--reset-failures") opts.session.resetFailures = true;
    else if (a === "--error-signature") opts.session.errorSignature = requireVal(argv, i++, "--error-signature");
    else if (a === "--checkpoint-sha") opts.session.checkpointSha = requireVal(argv, i++, "--checkpoint-sha");
    else if (a === "--state-signature") opts.session.stateSignature = requireVal(argv, i++, "--state-signature");
    else if (a === "--head-sha") opts.session.headSha = requireVal(argv, i++, "--head-sha");
    else if (a === "--tier") {
      const val = requireVal(argv, i++, "--tier").trim();
      opts.tier = val;
      opts.session.modelTier = val;
    } else if (a === "--all") opts.all = true;
    else if (a === "--project-id") opts.projectId = requireVal(argv, i++, "--project-id").trim();
    else if (a === "--lock-tier") {
      const val = requireVal(argv, i++, "--lock-tier").trim();
      if (!VALID_MODEL_TIERS.includes(val)) {
        const err = new Error(`Invalid --lock-tier "${val}". Expected one of: ${VALID_MODEL_TIERS.join(", ")}.`);
        err.code = "MODELS_INVALID_ARGS";
        throw err;
      }
      opts.lockTier = val;
    } else if (a === "--provider-override") opts.providerOverride = requireVal(argv, i++, "--provider-override");
    else if (a === "--unlock") opts.unlock = true;
    else if (a === "--local-config") opts.localConfigPath = path.resolve(requireVal(argv, i++, "--local-config"));
    else if (a === "--global-config") opts.globalConfigPath = path.resolve(requireVal(argv, i++, "--global-config"));
    else if (a === "--t3-settings") opts.t3SettingsPath = path.resolve(requireVal(argv, i++, "--t3-settings"));
    else if (a === "--verify") opts.verify = true;
    else if (a === "--actual") opts.actual = requireVal(argv, i++, "--actual");
    else if (a === "--actual-model") opts.session.actualModel = requireVal(argv, i++, "--actual-model");
    else if (a === "--verify-model") opts.session.verifyModel = true;
    else if (a === "--reset") opts.session.reset = true;
    else if (a === "--redact-paths") opts.redactPaths = true;
    else if (a === "--redact") opts.redact = true;
    else if (a === "--file") opts.file = requireVal(argv, i++, "--file");
    else if (a === "--max-bytes") opts.maxBytes = parseNumericFlag(requireVal(argv, i++, "--max-bytes"), "--max-bytes", { min: 1, integer: true, max: 100000000 });
    else if (a === "--watermark-bytes") opts.watermarkBytes = parseNumericFlag(requireVal(argv, i++, "--watermark-bytes"), "--watermark-bytes", { min: 1, integer: true, max: 100000000 });
    else if (a === "--archive-dir") opts.archiveDir = requireVal(argv, i++, "--archive-dir");
    else if (a === "--date") opts.archiveDate = requireVal(argv, i++, "--date");
    else if (a === "--artifact") opts.freshArtifact.artifact = requireVal(argv, i++, "--artifact");
    else if (a === "--stamp") opts.freshArtifact.stamp = requireVal(argv, i++, "--stamp");
    else if (a === "--write") opts.freshArtifact.write = true;
    else if (a === "--exclude") opts.freshArtifact.exclude.push(requireVal(argv, i++, "--exclude"));
    else if (a === "--strict-mtime") opts.freshArtifact.strictMtime = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else if (!a.startsWith("-") && !opts.commandExplicit) {
      throw new Error(formatUnknownCommandError(a, OVERWATCH_COMMANDS, { binName: "node scripts/agent/overwatch.mjs" }));
    } else {
      throw new Error(formatUnknownFlagError(a, OVERWATCH_KNOWN_FLAGS, {
        command: opts.commandExplicit ? opts.command : null,
        binName: "node scripts/agent/overwatch.mjs",
      }));
    }
  }
  if (opts.yellow !== null && opts.red !== null && opts.yellow > opts.red) {
    throw new Error(`Invalid thresholds: --yellow (${opts.yellow}) must be <= --red (${opts.red}).`);
  }
  return opts;
}

export const HELP = [
  "Agent Overwatch CLI - verify, audit, adopt, and supervise coding harnesses safely",
  "",
  "Usage: node scripts/agent/overwatch.mjs <command> [flags]",
  "",
  "What do you want to do?",
  formatReverseIndex(OVERWATCH_REVERSE_INDEX),
  "",
  "Everyday Commands:",
  "  init     Greenfield scaffold (T3 core tools, managed AGENTS.md, manifest, docs, tests)",
  "           Example: node scripts/agent/overwatch.mjs init --repo . --dry-run",
  "  adopt    Non-destructive brownfield adoption (dry-run by default; pass --apply to write)",
  "           Example: node scripts/agent/overwatch.mjs adopt --repo . --apply",
  "  upgrade  SHA-256 manifest-checked core tool & managed AGENTS.md upgrade (runs verify on --apply)",
  "           Example: node scripts/agent/overwatch.mjs upgrade --repo . --apply",
  "  verify   Composite verification (audit-guard, privacy-scan, doctor, agentScripts.test.mjs, verifyHooks)",
  "           Example: node scripts/agent/overwatch.mjs verify --repo .",
  "  audit    Multi-stage adversarial audit (privacy, hardcodes, diataxis, invariants)",
  "           Example: node scripts/agent/overwatch.mjs audit --repo . --stage all",
  "",
  "Diagnostics & Orchestration:",
  "  doctor   Environment, manifest, managed-block, Diataxis, and governance checks",
  "           Hardening detectors: cron-governance, build-cache-env, stale-worktrees, git-locks, config-keys, git-hooks",
  "           --strict promotes hardening WARN findings to FAIL (exit 1)",
  "           Example: node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict",
  "  status   Alias for doctor (same checks and flags; prints status help on --help)",
  "  help [cmd]  Print global help or focused help for a command (example: help doctor)",
  "  wakeup   Full status sweep (T3 MCP-first, disk, git, worktrees, audit, Drive; legacy probes opt-in)",
  "  session-record  Merge session health into .cache/overwatch-session.json (rotation & MAST thrash gates)",
  "  prompt   Print a privacy-clean supervision prompt (--kind web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier; --brief-out <path> for pointer mode)",
  "  models   Deterministic local model-tier resolver, quota lock, and dispatch drift guard (fail-closed; --tier, --all, --verify --actual, --lock-tier/--provider-override/--unlock/--dry-run; --redact/--redact-paths)",
  "           Example: node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json",
  "           Lock:    node scripts/agent/overwatch.mjs models --repo . --lock-tier bulk --json (clear with --unlock)",
  "           Verify:  node scripts/agent/overwatch.mjs models --repo . --verify --tier <tier> --actual <instanceId>/<model>[#<option>] --json",
  "  skills   Opt-in sync/list for the five canonical global overwatch-* T3 role skills (dry-run default; --apply, --dir, --force, --redact-paths)",
  "           Example: node scripts/agent/overwatch.mjs skills sync --dir <path> --json",
  "           List:    node scripts/agent/overwatch.mjs skills list --json",
  "  archive  Living-doc auto-archiver for TODO.md/GOAL.md (dry-run default; --file, --apply, --max-bytes, --watermark-bytes, --json)",
  "           Example: node scripts/agent/overwatch.mjs archive --repo . --file TODO.md --apply",
  "  fresh-artifact  Content-anchored build freshness check (.cache/build-stamp.json; no gitignored walk)",
  "           Flags: --repo <dir> --artifact <path> [--stamp <path>] [--write] [--exclude <glob>]... [--strict-mtime] [--json] [--redact-paths]",
  "           Example: node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --write --json",
  "           Verify:  node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --json",
  "  t3       Delegate to t3-ctl.mjs (pass flags after `t3`)",
  "  sync     Delegate to drive-code-sync.mjs (pass flags after `sync`; includes read-only --audit-workspace)",
  "  oc       Delegate to opencode-ctl.mjs when installed (pass flags after `oc`)",
  "  ag       Antigravity composite liveness only",
  "",
  "Common Flags:",
  "  --repo | --target <path> --cockpit | --harness <t3|opencode|antigravity|claude-code|kilo|codex|generic|all>",
  "  --dry-run --apply --force --yes --json --no-color --stage <all|privacy|invariants|hardcodes|diataxis>",
  "  --lock-tier <tier> --provider-override <spec> --unlock   Manage the repo-local quota lock (models command)",
  "  --strict --staged --strict-diff --skip-hooks --skip-verify --include-legacy",
  "  --with-docs --no-docs --with-tests --no-tests --source <dir> --redact-paths --help",
  "  --ag-home <dir> --index <file> --index-max-age-h <n> --yellow <n> --red <n>",
  "  --age-warn-min <n> --active-window-min <n> --timeout-ms <n> --min-free-gib <n> --file <path> --max-bytes <n> --watermark-bytes <n>",
  "  --artifact <path> --stamp <path> --write --exclude <glob> --strict-mtime   Content-anchored fresh-artifact controls",
].join("\n");

export const FRESH_ARTIFACT_HELP = getSubcommandHelp("fresh-artifact", {
  binName: "node scripts/agent/overwatch.mjs",
}) || "";

export async function runCli(argv = process.argv.slice(2), io = {}) {
  const out = io.out || console.log;
  const errOut = io.err || console.error;
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (nextErr) {
    const dashIdx = argv.indexOf("--");
    const beforeDash = dashIdx === -1 ? argv : argv.slice(0, dashIdx);
    const wantsJson = beforeDash.includes("--json");
    const explicitNewCommand = beforeDash.includes("session-record") || beforeDash.includes("prompt") || beforeDash.includes("models") || beforeDash.includes("archive") || beforeDash.includes("fresh-artifact");
    if (explicitNewCommand) {
      const failure = nextErr instanceof SessionRecordError
        ? nextErr
        : { code: nextErr && nextErr.code ? nextErr.code : "OVERWATCH_INVALID_ARGS", message: nextErr && nextErr.message ? nextErr.message : String(nextErr) };
      if (wantsJson) errOut(JSON.stringify({ status: "error", ok: false, code: failure.code, message: failure.message }, null, 2));
      else errOut(`Error: ${failure.message}`);
      return 1;
    }
    throw nextErr;
  }
  if (opts.help) {
    const emitHelpFor = (cmd, alias = null) => {
      if (cmd === "prompt") { out(PROMPT_HELP); return true; }
      if (cmd === "session-record") { out(SESSION_RECORD_HELP); return true; }
      if (cmd === "models") { out(MODELS_HELP); return true; }
      if (cmd === "skills") { out(SKILLS_HELP); return true; }
      if (cmd === "archive") { out(ARCHIVE_HELP); return true; }
      if (cmd === "fresh-artifact") { out(FRESH_ARTIFACT_HELP); return true; }
      if (cmd === "status" || alias === "status") {
        const docHelp = getSubcommandHelp("doctor", { binName: "node scripts/agent/overwatch.mjs" });
        if (docHelp) {
          out(
            docHelp
              .replace(/^Agent Overwatch doctor/, "Agent Overwatch status (alias for doctor)")
              .replace("Usage: node scripts/agent/overwatch.mjs doctor", "Usage: node scripts/agent/overwatch.mjs status"),
          );
          return true;
        }
      }
      const focused = getSubcommandHelp(cmd, { binName: "node scripts/agent/overwatch.mjs" });
      if (focused) { out(focused); return true; }
      return false;
    };
    if (opts.command === "help") {
      if (opts.helpTarget === undefined || opts.helpTarget === "help") { out(HELP); return 0; }
      if (!emitHelpFor(opts.helpTarget)) {
        throw new Error(formatUnknownCommandError(opts.helpTarget, OVERWATCH_COMMANDS, { binName: "node scripts/agent/overwatch.mjs" }));
      }
      return 0;
    }
    if (opts.commandExplicit && emitHelpFor(opts.command, opts.commandAlias)) return 0;
    out(HELP);
    return 0;
  }
  if (opts.command === "session-record") {
    try {
      const sessionRepoRoot = path.resolve(opts.repo || process.cwd());
      let modelVerification = null;
      if (opts.session.verifyModel) {
        if (!opts.session.modelTier || !opts.session.actualModel) {
          throw new SessionRecordError("SESSION_INVALID_ARGS", "--verify-model requires --tier <tier> and --actual-model <instanceId>/<model>[#<option>].");
        }
        modelVerification = verifyModelDispatch({
          repoRoot: sessionRepoRoot,
          tier: opts.session.modelTier,
          actual: opts.session.actualModel,
          projectId: opts.projectId ?? null,
          localConfigPath: opts.localConfigPath ?? null,
          globalConfigPath: opts.globalConfigPath ?? null,
          t3SettingsPath: opts.t3SettingsPath ?? null,
        });
        if (!modelVerification.ok) {
          const payload = {
            status: "error",
            ok: false,
            code: modelVerification.code || MODEL_CODES.MISMATCH,
            message: modelVerification.error || `Model dispatch verification failed for tier "${opts.session.modelTier}".`,
            tier: modelVerification.tier,
            expected: modelVerification.expected,
            actual: modelVerification.actual,
            reasons: modelVerification.reasons,
            remediation: modelVerification.remediation,
          };
          const visible = redactModelResult(payload, {
            redact: Boolean(opts.redact),
            redactPaths: Boolean(opts.redactPaths),
            repoRoot: sessionRepoRoot,
            homedir: os.homedir(),
          });
          if (opts.json) errOut(JSON.stringify(visible, null, 2));
          else errOut(`Error [${visible.code}]: ${visible.message}${visible.remediation ? `\n${visible.remediation}` : ""}`);
          return 1;
        }
      }
      const result = recordSessionState({ repo: opts.repo, reset: opts.session.reset, session: opts.session });
      if (modelVerification) result.modelVerification = modelVerification;
      const visible = (opts.redact || opts.redactPaths)
        ? redactModelResult(result, {
          redact: Boolean(opts.redact),
          redactPaths: Boolean(opts.redactPaths),
          repoRoot: sessionRepoRoot,
          homedir: os.homedir(),
        })
        : result;
      if (opts.json) {
        out(JSON.stringify(visible, null, 2));
      } else {
        const state = visible.state;
        const successorText = typeof state.successorRunning === "boolean" ? ` successorRunning=${state.successorRunning}` : "";
        const violationText = state.violationCode ? ` violation=${state.violationCode} violationStreak=${state.violationStreak}` : "";
  out(`Session record: ${visible.stateFile} updatedAt=${state.updatedAt} runs=${state.runCount} items=${state.itemCount} cronRuns=${state.cronRuns} cronItems=${state.cronItems} workers=${state.activeWorkers} verifiers=${state.activeVerifiers} compacted=${state.compacted} queuedStale=${state.queuedStaleCount}${successorText}${violationText}`);
      }
      return 0;
    } catch (nextErr) {
      const code = nextErr && nextErr.code ? nextErr.code : "SESSION_STATE_ERROR";
      const message = nextErr && nextErr.message ? nextErr.message : String(nextErr);
      if (opts.json) errOut(JSON.stringify({ status: "error", ok: false, code, message }, null, 2));
      else errOut(`Error: ${message}`);
      return 1;
    }
  }
  if (opts.command === "prompt") {
    try {
      if (opts.pointer && opts.briefOut === null) {
        throw promptError("PROMPT_INVALID_ARGS", "--pointer requires --brief-out <path>.");
      }
      if (opts.briefOut !== null && opts.briefOut !== undefined) {
        const brief = writePromptBrief({ kind: opts.promptKind, repo: opts.repo, briefOut: opts.briefOut });
        const pointer = buildPromptPointer(opts.promptKind, brief.briefRef);
        if (opts.json) {
          out(JSON.stringify({
            kind: opts.promptKind,
            version: PROMPT_VERSION,
            privacyClean: true,
            briefPath: brief.briefPath,
            pointerChars: pointer.length,
            prompt: pointer,
            fullPromptChars: brief.fullPromptChars,
          }, null, 2));
        } else {
          out(pointer);
        }
        return 0;
      }
      const prompt = generatePrompt(opts.promptKind);
      if (opts.json) {
        out(JSON.stringify({ kind: opts.promptKind, version: PROMPT_VERSION, privacyClean: true, prompt }, null, 2));
      } else {
        out(prompt);
      }
      return 0;
    } catch (nextErr) {
      const code = nextErr && nextErr.code ? nextErr.code : "PROMPT_ERROR";
      const message = nextErr && nextErr.message ? nextErr.message : String(nextErr);
      if (opts.json) errOut(JSON.stringify({ status: "error", ok: false, code, message }, null, 2));
      else errOut(`Error: ${message}`);
      return 1;
    }
  }
  if (opts.command === "models") {
    return runModelsCli(opts, { out, err: errOut });
  }
  if (opts.command === "skills") {
    const mod = await import("./skills-sync.mjs");
    const forwarded = opts.json && !opts.passthrough.includes("--json") ? [...opts.passthrough, "--json"] : opts.passthrough;
    return mod.runSkillsCli(forwarded, { out, err: errOut });
  }
  if (opts.command === "archive") {
    const redactor = buildRedactor(opts.repo || process.cwd());
    try {
      if (!opts.file) {
        const err = new Error("Missing required --file <path>.");
        err.code = "ARCHIVE_INVALID_ARGS";
        throw err;
      }
      if (opts.apply && opts.dryRun) {
        const err = new Error("Cannot combine --apply and --dry-run.");
        err.code = "ARCHIVE_INVALID_ARGS";
        throw err;
      }
      const result = archiveLivingDoc({
        repoRoot: opts.repo || process.cwd(),
        filePath: opts.file,
        maxBytes: opts.maxBytes ?? undefined,
        watermarkBytes: opts.watermarkBytes ?? undefined,
        archiveDir: opts.archiveDir ?? undefined,
        date: opts.archiveDate ?? undefined,
        apply: Boolean(opts.apply),
      });
      const visible = opts.redactPaths ? redactValue(result, redactor) : result;
      if (opts.json) {
        out(JSON.stringify(visible, null, 2));
      } else {
        const mode = visible.dryRun ? "plan (dry-run; pass --apply to write)" : (visible.applied ? "applied" : "noop");
        out(`Living-doc archive ${mode} for ${visible.file}: ${visible.beforeBytes}B -> ${visible.afterBytes}B`);
        out(`  action=${visible.action} archived=${visible.archivedItems} openRemaining=${visible.remainingOpenItems} withinCap=${visible.withinCap}`);
        if (visible.archivePath) out(`  archive=${visible.archivePath}`);
        if (visible.warning) out(`  warning=${visible.warning}`);
      }
      return 0;
    } catch (nextErr) {
      const code = nextErr && nextErr.code ? nextErr.code : "ARCHIVE_ERROR";
      const rawMessage = nextErr && nextErr.message ? nextErr.message : String(nextErr);
      const message = opts.redactPaths ? redactValue(rawMessage, redactor) : rawMessage;
      if (opts.json) {
        const payload = { status: "error", ok: false, code, message };
        const visible = opts.redactPaths ? redactValue(payload, redactor) : payload;
        errOut(JSON.stringify(visible, null, 2));
      } else {
        const text = `Error [${code}]: ${message}`;
        errOut(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      return 1;
    }
  }
  if (opts.command === "fresh-artifact") {
    const redactor = buildRedactor(opts.repo || process.cwd());
    try {
      const fa = opts.freshArtifact || {};
      if (!fa.artifact || !String(fa.artifact).trim()) {
        const err = new Error("Missing required --artifact <path>.");
        err.code = "FRESH_ARTIFACT_INVALID_ARGS";
        throw err;
      }
      const baseOpts = {
        repoRoot: opts.repo || process.cwd(),
        artifactPath: fa.artifact,
        stampPath: fa.stamp || BUILD_STAMP_REL,
        excludePatterns: Array.isArray(fa.exclude) && fa.exclude.length > 0 ? fa.exclude : undefined,
        strictMtime: fa.strictMtime === true,
      };
      if (fa.write) {
        const wrote = writeBuildStamp(baseOpts);
        const visible = opts.redactPaths ? redactValue(wrote, redactor) : wrote;
        if (opts.json) {
          out(JSON.stringify(visible, null, 2));
        } else {
          out(`Fresh artifact stamp written: artifact=${visible.artifactPath} sha256=${String(visible.artifactSha256).slice(0, 12)} inputTree=${String(visible.inputTreeHash).slice(0, 12)} dirty=${visible.dirty} stamp=${visible.stampPath}`);
        }
        return 0;
      }
      const checked = checkFreshArtifact(baseOpts);
      const visible = opts.redactPaths ? redactValue(checked, redactor) : checked;
      if (opts.json) {
        out(JSON.stringify(visible, null, 2));
      } else {
        out(`${visible.ok ? "FRESH" : "STALE"} ${visible.codes.join(",")} artifact=${visible.artifactPath} - ${visible.message}`);
      }
      return visible.ok ? 0 : 1;
    } catch (nextErr) {
      const code = nextErr && nextErr.code ? nextErr.code : "FRESH_ARTIFACT_ERROR";
      const rawMessage = nextErr && nextErr.message ? nextErr.message : String(nextErr);
      const message = opts.redactPaths ? redactValue(rawMessage, redactor) : rawMessage;
      if (opts.json) {
        const payload = { status: "error", ok: false, code, message };
        const visible = opts.redactPaths ? redactValue(payload, redactor) : payload;
        errOut(JSON.stringify(visible, null, 2));
      } else {
        const text = `Error [${code}]: ${message}`;
        errOut(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      return 1;
    }
  }
  if (opts.command === "sync") {
    const mod = await import("./drive-code-sync.mjs");
    const syncOpts = mod.parseSyncArgs(opts.passthrough);
    if (syncOpts.help) { out(mod.SYNC_HELP); return 0; }
    return mod.runSync(syncOpts);
  }
  if (opts.command === "oc") {
    const mod = await tryImportSibling("opencode-ctl.mjs");
    if (!mod) {
      errOut("Error: opencode-ctl.mjs is not installed in this repository (omitted by default in cockpit=t3; opt in via --include-legacy or --cockpit opencode).");
      return 1;
    }
    return mod.runCli(opts.passthrough);
  }
  if (opts.command === "t3") {
    const mod = await import("./t3-ctl.mjs");
    return mod.runT3Cli(opts.passthrough);
  }
  if (opts.command === "ag") {
    const cfg = loadHarnessConfig(opts.repo);
    const ag = await inspectAntigravity({
      agHome: opts.agHome,
      activeWindowMin: opts.activeWindowMin,
      yellow: opts.yellow ?? cfg.tokenPressureYellow,
      red: opts.red ?? cfg.tokenPressureRed,
      ageWarnMin: opts.ageWarnMin ?? cfg.agentAgeWarnMin,
    });
    const redactor = buildRedactor(opts.repo);
    const visible = opts.redactPaths ? redactValue(ag, redactor) : ag;
    if (opts.json) {
      out(JSON.stringify(visible, null, 2));
    } else {
      const text = visible.status === "UNKNOWN"
        ? `Antigravity: UNKNOWN (${visible.reason})`
        : `Antigravity: ${visible.status} composite=${JSON.stringify(visible.composite)} tokens=${visible.tokens === null ? "?" : visible.tokens} ${visible.pressure} lastWrite=${visible.lastWriteMinutes}m`;
      out(opts.redactPaths ? redactValue(text, redactor) : text);
    }
    return 0;
  }
  if (opts.command === "init" || opts.command === "adopt" || opts.command === "upgrade") {
    if (opts.apply && opts.dryRun) {
      throw new Error("Cannot combine --apply and --dry-run.");
    }
    const installer = await loadInstallerModule(opts.source);
    const redactor = buildRedactor(opts.repo);
    try {
      let result;
      if (opts.command === "init") {
        result = installer.initRepo({
          targetDir: opts.repo,
          cockpit: opts.cockpit,
          harness: opts.harness,
          withDocs: opts.withDocs,
          withTests: opts.withTests,
          includeLegacy: opts.includeLegacy,
          dryRun: Boolean(opts.dryRun),
          force: opts.force,
          sourceDir: opts.source,
        });
      } else if (opts.command === "adopt") {
        result = installer.adoptRepo({
          targetDir: opts.repo,
          cockpit: opts.cockpit,
          harness: opts.harness,
          withDocs: opts.withDocs,
          withTests: opts.withTests,
          includeLegacy: opts.includeLegacy,
          apply: opts.apply,
          dryRun: opts.dryRun === true ? true : undefined,
          force: opts.force,
          sourceDir: opts.source,
        });
      } else {
        result = installer.upgradeRepo({
          targetDir: opts.repo,
          cockpit: opts.cockpit,
          harness: opts.harness,
          includeLegacy: opts.includeLegacy,
          apply: opts.apply,
          dryRun: opts.dryRun === true ? true : undefined,
          force: opts.force,
          sourceDir: opts.source,
        });
        const manifestClean = Boolean(
          Array.isArray(result.conflicts) &&
          result.conflicts.length === 0 &&
          result.upstreamShaParity &&
          result.upstreamShaParity.exact === true,
        );
        result.verifyTier = manifestClean ? "manifest-clean" : "standard";
        if (!result.dryRun && !opts.skipVerify) {
          result.verify = await runVerify({
            repo: opts.repo,
            minSystemFreeGiB: opts.minSystemFreeGiB,
            skipHooks: opts.skipHooks,
            redactPaths: Boolean(opts.redactPaths),
          });
          if (manifestClean) {
            result.verify.tier = "manifest-clean";
            result.verify.verifyTier = "manifest-clean";
            result.verify.manifestClean = true;
            result.verify.checks.push({
              name: "manifest-clean",
              kind: "upgrade",
              status: "PASS",
              durationMs: 0,
              detail: "0 conflicts + 100% upstream SHA parity",
            });
            result.verify.summary.total += 1;
            result.verify.summary.passed += 1;
          } else {
            result.verify.manifestClean = false;
            result.verify.tier = "standard";
            result.verify.verifyTier = "standard";
          }
        }
      }
      const visible = opts.redactPaths ? redactValue(result, redactor) : result;
      if (opts.json) {
        out(JSON.stringify(visible, null, 2));
      } else {
        const text = installer.formatLifecycleResult(visible) + (visible.verify ? `\n\n${formatVerify(visible.verify)}` : "");
        out(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      if (!result.dryRun && result.conflicts.length > 0) return 2;
      if (result.verify && !result.verify.ok) return 1;
      return 0;
    } catch (e) {
      if (e && e.name === "GitSafetyError") {
        const payload = opts.redactPaths
          ? redactValue({ status: "refused", code: e.code, message: e.message, gitSafety: e.safety }, redactor)
          : { status: "refused", code: e.code, message: e.message, gitSafety: e.safety };
        if (opts.json) {
          out(JSON.stringify(payload, null, 2));
        } else {
          const msg = `Error [${payload.code}]: ${payload.message}`;
          errOut(opts.redactPaths ? redactValue(msg, redactor) : msg);
        }
        return e.exitCode || 2;
      }
      if (isHarnessConfigError(e)) {
        const payload = opts.redactPaths
          ? redactValue({ status: "refused", code: e.code, message: e.message }, redactor)
          : { status: "refused", code: e.code, message: e.message };
        if (opts.json) {
          out(JSON.stringify(payload, null, 2));
        } else {
          const msg = `Error [${payload.code}]: ${payload.message}`;
          errOut(opts.redactPaths ? redactValue(msg, redactor) : msg);
        }
        return 2;
      }
      throw e;
    }
  }
  const emitCliError = (e) => {
    const redactor = buildRedactor(opts.repo || process.cwd());
    const code = (e && typeof e.code === "string" && e.code) || "ERROR";
    const message = e && e.message ? e.message : String(e);
    const isCfgErr = isHarnessConfigError(e);
    if (opts.json) {
      const payload = { status: isCfgErr ? "refused" : "error", ok: false, code, message };
      out(JSON.stringify(opts.redactPaths ? redactValue(payload, redactor) : payload, null, 2));
    } else {
      const text = isCfgErr ? `Error [${code}]: ${message}` : `Error: ${message}`;
      errOut(opts.redactPaths ? redactValue(text, redactor) : text);
    }
    return isCfgErr ? 2 : 1;
  };
  if (opts.command === "audit") {
    const redactor = buildRedactor(opts.repo);
    try {
      const result = await runAudit(opts);
      const visible = opts.redactPaths ? redactValue(result, redactor) : result;
      if (opts.json) out(JSON.stringify(visible, null, 2));
      else {
        const text = formatAudit(visible);
        out(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      return result.ok ? 0 : 1;
    } catch (e) {
      if (opts.json || isHarnessConfigError(e)) return emitCliError(e);
      if (opts.redactPaths && e && e.message) e.message = redactValue(e.message, redactor);
      throw e;
    }
  }
  if (opts.command === "verify") {
    const redactor = buildRedactor(opts.repo);
    try {
      const result = await runVerify(opts);
      const visible = opts.redactPaths ? redactValue(result, redactor) : result;
      if (opts.json) out(JSON.stringify(visible, null, 2));
      else {
        const text = formatVerify(visible);
        out(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      return result.ok ? 0 : 1;
    } catch (e) {
      if (opts.json || isHarnessConfigError(e)) return emitCliError(e);
      if (opts.redactPaths && e && e.message) e.message = redactValue(e.message, redactor);
      throw e;
    }
  }
  if (opts.command === "doctor") {
    const redactor = buildRedactor(opts.repo);
    try {
      const result = await runDoctor(opts);
      const visible = opts.redactPaths ? redactValue(result, redactor) : result;
      if (opts.json) out(JSON.stringify(visible, null, 2));
      else {
        const text = formatDoctor(visible);
        out(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      return result.status === "ok" ? 0 : 1;
    } catch (e) {
      if (opts.json || isHarnessConfigError(e)) return emitCliError(e);
      if (opts.redactPaths && e && e.message) e.message = redactValue(e.message, redactor);
      throw e;
    }
  }
  const redactor = buildRedactor(opts.repo || process.cwd());
  try {
    const report = await collectWakeup(opts);
    let visible = opts.redactPaths ? redactValue(report, redactor) : report;
    if (opts.redact) {
      visible = redactModelResult(visible, {
        redact: true,
        redactPaths: Boolean(opts.redactPaths),
        repoRoot: opts.repo || process.cwd(),
        homedir: os.homedir(),
      });
    }
    if (opts.json) out(JSON.stringify(visible, null, 2));
    else {
      const text = formatWakeup(visible);
      out(opts.redactPaths ? redactValue(text, redactor) : text);
    }
    return opts.strict && !report.ok ? 1 : 0;
  } catch (e) {
    if (opts.json || isHarnessConfigError(e)) return emitCliError(e);
    if (opts.redactPaths && e && e.message) e.message = redactValue(e.message, redactor);
    throw e;
  }
}

if (isMainModule(import.meta.url)) {
  installEpipeHandler();
  runCli()
    .then((code) => { if (typeof code === "number") process.exitCode = code; })
    .catch((err) => {
      console.error(`Error: ${err && err.message ? err.message : String(err)}`);
      process.exitCode = 1;
    });
}
