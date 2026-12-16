#!/usr/bin/env node
// Host-local T3 Code CLI control and telemetry wrapper (zero dependencies).
//
// Every subprocess call uses execFile with an argv array. No command is ever assembled
// through a shell, and launch is guarded by project, worktree cleanliness, model pinning,
// single-writer serialization, and bounded timeouts. A missing T3 binary is reported as
// ABSENT telemetry instead of crashing read-only wakeup sweeps.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { isMainModule, launchLease, loadHarnessConfig, cleanGitEnv as harnessCleanGitEnv } from "./harness-config.mjs";
import { acquireSyncLock, releaseSyncLock } from "./drive-code-sync.mjs";

// Prefer the shared fs/git safety module; fall back gracefully when an older installed
// scripts/agent copy does not yet ship it alongside this tool.
let fsSafety = null;
try {
  fsSafety = await import("./fs-git-safety.mjs");
} catch {
  fsSafety = null;
}

export const DEFAULT_T3_TIMEOUT_MS = 5000;
export const DEFAULT_T3_WAIT_MS = 60000;
export const T3_WAIT_POLL_MS = 1000;
export const T3_BIN_ENV = "AGENT_OVERWATCH_T3_BIN";

const T3_MAX_BUFFER = 8 * 1024 * 1024;
const T3_GIT_MAX_BUFFER = 16 * 1024 * 1024;
const T3_KILL_GRACE_MS = 200;
const TASKKILL_TIMEOUT_MS = 5000;
const MAX_VALID_PID = 0x7fffffff;
const GIT_GLOBAL_VALUE_FLAGS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env"]);

const safetyCleanGitEnv = typeof fsSafety?.cleanGitEnv === "function" ? fsSafety.cleanGitEnv : harnessCleanGitEnv;

function hasQuotepathArg(args) {
  for (let index = 0; index < args.length; index++) {
    const arg = String(args[index]);
    if (arg === "--" || !arg.startsWith("-")) break;
    if (/^-ccore\.quotepath=/i.test(arg)) return true;
    if (arg === "-c" && index + 1 < args.length) {
      if (/^core\.quotepath=/i.test(String(args[index + 1]))) return true;
      index += 1;
      continue;
    }
    if (GIT_GLOBAL_VALUE_FLAGS.has(arg)) index += 1;
  }
  return false;
}

function fallbackRunGitSync(args, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const rawArgs = Array.isArray(args) ? args.map(String) : [];
  const finalArgs = hasQuotepathArg(rawArgs) || options.quotePath === true
    ? rawArgs
    : ["-c", "core.quotepath=false", ...rawArgs];
  const baseEnv = options.env && typeof options.env === "object" ? { ...process.env, ...options.env } : process.env;
  try {
    return spawnSync("git", finalArgs, {
      cwd: options.cwd || process.cwd(),
      env: safetyCleanGitEnv(baseEnv),
      encoding: options.encoding || "utf8",
      timeout: options.timeout,
      maxBuffer: T3_GIT_MAX_BUFFER,
      windowsHide: true,
      shell: false,
    });
  } catch (error) {
    return { status: null, signal: null, stdout: "", stderr: "", error };
  }
}

const safetyRunGitSync = typeof fsSafety?.runGitSync === "function" ? fsSafety.runGitSync : fallbackRunGitSync;

function fallbackKillProcessTree(pid, opts = {}) {
  if (!Number.isInteger(pid) || pid <= 0 || pid > MAX_VALID_PID) return { ok: false, reason: "INVALID_PID" };
  const options = opts && typeof opts === "object" ? opts : {};
  const platform = options._platform || process.platform;
  const signal = typeof options.signal === "string" && options.signal ? options.signal : "SIGTERM";
  const spawnFn = typeof options._spawnSync === "function" ? options._spawnSync : spawnSync;
  const killFn = typeof options._kill === "function" ? options._kill : (target, sig) => process.kill(target, sig);
  if (platform === "win32") {
    let res = null;
    try {
      res = spawnFn("taskkill", ["/T", "/F", "/PID", String(pid)], {
        shell: false,
        windowsHide: true,
        timeout: TASKKILL_TIMEOUT_MS,
        stdio: "ignore",
      });
    } catch (error) {
      res = { error };
    }
    if (res && !res.error && (res.status === 0 || res.status === undefined)) return { ok: true, pid, method: "taskkill" };
    try {
      killFn(pid, signal);
      return { ok: true, pid, method: "kill", signal };
    } catch (error) {
      return { ok: false, pid, reason: error && error.code ? String(error.code) : "KILL_FAILED" };
    }
  }
  try {
    killFn(-pid, signal);
    return { ok: true, pid, method: "process-group", signal };
  } catch (error) {
    if (!error || error.code !== "ESRCH") {
      return { ok: false, pid, reason: error && error.code ? String(error.code) : "KILL_FAILED" };
    }
  }
  try {
    killFn(pid, signal);
    return { ok: true, pid, method: "pid", signal };
  } catch (error) {
    return { ok: false, pid, reason: error && error.code ? String(error.code) : "KILL_FAILED" };
  }
}

const safetyKillProcessTree = typeof fsSafety?.killProcessTree === "function"
  ? fsSafety.killProcessTree
  : fallbackKillProcessTree;

export const T3_STATUS = {
  OK: "OK",
  MCP: "MCP",
  ABSENT: "ABSENT",
  DEGRADED: "DEGRADED",
  DISABLED: "DISABLED",
  UNSUPPORTED_SHIM: "UNSUPPORTED_SHIM",
};

export const T3_EXIT = {
  OK: 0,
  ARGS: 1,
  GUARD: 2,
  DRIFT: 3,
  UNAVAILABLE: 4,
};

const RUNNING_STATES = new Set(["preparing", "queued", "starting", "running"]);
const TERMINAL_STATES = new Set(["completed", "failed", "cancelled", "interrupted", "rolled_back", "idle"]);

export class T3Error extends Error {
  constructor(code, message, { exitCode = T3_EXIT.ARGS } = {}) {
    super(message);
    this.name = "T3Error";
    this.code = code;
    this.exitCode = exitCode;
  }
}

function t3Error(code, message, exitCode) {
  throw new T3Error(code, message, { exitCode });
}

export function normalizePath(input) {
  let resolved = path.resolve(String(input || "."));
  try {
    resolved = fs.realpathSync.native(resolved);
  } catch {}
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function isWithinPath(child, parent) {
  const rel = path.relative(parent, child);
  if (!rel) return true;
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !rel.startsWith("../") && !path.isAbsolute(rel);
}

export function isWindowsShim(bin, platform = process.platform) {
  return platform === "win32" && typeof bin === "string" && /\.(?:cmd|bat)$/i.test(bin.trim());
}

function looksLikePath(value) {
  return typeof value === "string" && (value.includes("/") || value.includes("\\") || /^[A-Za-z]:/.test(value));
}

export function defaultT3Locate(name = "t3", platform = process.platform) {
  try {
    const command = platform === "win32" ? "where" : "which";
    const out = execFileSync(command, [name], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: DEFAULT_T3_TIMEOUT_MS,
      windowsHide: true,
    }).trim();
    const first = out.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)[0];
    return first || null;
  } catch {
    return null;
  }
}

export function resolveT3Bin({
  explicit = null,
  env = process.env,
  platform = process.platform,
  cfg = {},
  locate = defaultT3Locate,
} = {}) {
  let value = null;
  let source = null;
  if (typeof explicit === "string" && explicit.trim()) {
    value = explicit.trim();
    source = "flag";
  } else if (typeof env[T3_BIN_ENV] === "string" && env[T3_BIN_ENV].trim()) {
    value = env[T3_BIN_ENV].trim();
    source = "env";
  } else if (typeof cfg.t3Bin === "string" && cfg.t3Bin.trim()) {
    value = cfg.t3Bin.trim();
    source = "config";
  } else if (cfg.t3AutoDetect !== false) {
    value = locate("t3", platform);
    source = value ? "path" : null;
  }
  if (!value) return { bin: null, source: null, present: false, shim: false };
  const bin = looksLikePath(value) ? path.resolve(value) : value;
  return {
    bin,
    source,
    present: looksLikePath(bin) ? fs.existsSync(bin) : true,
    shim: isWindowsShim(bin, platform),
  };
}

export function defaultT3Runner({ bin, argv, timeoutMs = DEFAULT_T3_TIMEOUT_MS, cwd = process.cwd(), env = process.env } = {}) {
  const bounded = Number.isInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_T3_TIMEOUT_MS;
  return new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let overflowed = false;
    let child = null;
    let timer = null;
    let killTimer = null;
    const outChunks = [];
    const errChunks = [];
    let totalBytes = 0;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      resolve(result);
    };
    const buildResult = ({ status = 1, error = null }) => ({
      stdout: Buffer.concat(outChunks).toString("utf8"),
      stderr: Buffer.concat(errChunks).toString("utf8"),
      status,
      timedOut,
      error,
    });
    const killTree = (signal = "SIGTERM") => {
      if (child && Number.isInteger(child.pid) && child.pid > 0) {
        try {
          safetyKillProcessTree(child.pid, { signal });
        } catch {}
      }
    };
    try {
      child = spawn(bin, Array.isArray(argv) ? argv.map(String) : [], {
        cwd,
        env,
        windowsHide: true,
        shell: false,
        detached: process.platform !== "win32",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      finish(buildResult({
        status: 1,
        error: { code: error && error.code !== undefined ? error.code : null, message: error && error.message ? error.message : String(error) },
      }));
      return;
    }
    const collect = (chunk, chunks) => {
      if (overflowed) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8");
      if (totalBytes + buffer.length > T3_MAX_BUFFER) {
        overflowed = true;
        killTree("SIGKILL");
        return;
      }
      chunks.push(buffer);
      totalBytes += buffer.length;
    };
    child.stdout.on("data", (chunk) => collect(chunk, outChunks));
    child.stderr.on("data", (chunk) => collect(chunk, errChunks));
    child.on("error", (error) => {
      finish(buildResult({
        status: typeof error.code === "number" ? error.code : 1,
        error: { code: error.code === undefined ? null : error.code, message: error.message },
      }));
    });
    child.on("close", (code, signal) => {
      let error = null;
      if (timedOut) {
        error = { code: "ETIMEDOUT", killed: true, signal: "SIGTERM", message: `t3 command timed out after ${bounded}ms` };
      } else if (overflowed) {
        error = { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER", message: `t3 stdout/stderr exceeded ${T3_MAX_BUFFER} bytes` };
      } else if (signal) {
        error = { code: signal, killed: true, signal, message: `t3 command terminated by signal ${signal}` };
      }
      const status = timedOut || overflowed ? 1 : (typeof code === "number" ? code : 1);
      finish(buildResult({ status, error }));
    });
    timer = setTimeout(() => {
      timedOut = true;
      killTree("SIGTERM");
      killTimer = setTimeout(() => {
        killTree("SIGKILL");
        finish(buildResult({
          status: 1,
          error: { code: "ETIMEDOUT", killed: true, signal: "SIGTERM", message: `t3 command timed out after ${bounded}ms` },
        }));
      }, T3_KILL_GRACE_MS);
      if (typeof killTimer.unref === "function") killTimer.unref();
    }, bounded);
  });
}

export function gitResultFromSpawn(res) {
  const result = res && typeof res === "object" ? res : {};
  const signal = result.signal || null;
  let status;
  if (signal) status = 128;
  else if (typeof result.status === "number") status = result.status;
  else status = 1;
  return {
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    status,
    signal,
    timedOut: Boolean(result.error && result.error.code === "ETIMEDOUT") || Boolean(result.timedOut),
  };
}

export function defaultGitRunner({ args, cwd = process.cwd(), timeoutMs = DEFAULT_T3_TIMEOUT_MS } = {}) {
  const bounded = Number.isInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_T3_TIMEOUT_MS;
  const res = safetyRunGitSync(args, {
    cwd,
    env: safetyCleanGitEnv(),
    encoding: "utf8",
    timeout: bounded,
    maxBuffer: T3_GIT_MAX_BUFFER,
  });
  return gitResultFromSpawn(res);
}

export function callTimedOut(result) {
  if (!result) return true;
  if (result.timedOut === true) return true;
  const error = result.error && typeof result.error === "object" ? result.error : null;
  if (!error) return false;
  if (error.code === "ETIMEDOUT") return true;
  return error.killed === true && (error.signal === "SIGTERM" || error.signal === "SIGKILL");
}

async function invoke(runner, { bin, argv, timeoutMs, cwd }) {
  const result = await runner({ bin, argv, timeoutMs, cwd });
  if (callTimedOut(result)) {
    t3Error("T3_TIMEOUT", `t3 ${argv.join(" ")} exceeded ${timeoutMs}ms.`, T3_EXIT.UNAVAILABLE);
  }
  return result;
}

export function parseT3Version(text) {
  const match = String(text || "").match(/\bv?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)/);
  return match ? match[1] : null;
}

function numericParts(version) {
  return String(version).split("+")[0].split("-")[0].split(".").map((part) => Number.parseInt(part, 10) || 0);
}

export function compareT3Versions(left, right) {
  const a = numericParts(left);
  const b = numericParts(right);
  for (let i = 0; i < Math.max(a.length, b.length, 3); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  const aPre = String(left).split("+")[0].includes("-");
  const bPre = String(right).split("+")[0].includes("-");
  if (aPre === bPre) return 0;
  return aPre ? -1 : 1;
}

function parseJson(value, code, message) {
  try {
    return JSON.parse(String(value || ""));
  } catch {
    t3Error(code, message, T3_EXIT.UNAVAILABLE);
  }
}

export function readThreadList(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.threads)) return payload.threads;
  return null;
}

export function countThreads(threads, { nowMs = Date.now(), staleMin = 180 } = {}) {
  const rows = Array.isArray(threads) ? threads : [];
  const staleMs = Math.max(0, Number(staleMin) || 0) * 60000;
  const active = [];
  let running = 0;
  let needsInput = 0;
  let stale = 0;
  for (const thread of rows) {
    const status = String((thread && thread.status) || "").toLowerCase();
    if (!RUNNING_STATES.has(status)) continue;
    running++;
    active.push(thread);
    const pending = Number(thread.pendingRequestCount || 0) + Number(thread.pendingQuestionRequestCount || 0);
    if (thread.waitingForInput === true || pending > 0) needsInput++;
    const updatedAt = Date.parse(String(thread.updatedAt || ""));
    if (Number.isFinite(updatedAt) && staleMs > 0 && nowMs - updatedAt >= staleMs) stale++;
  }
  const groups = new Map();
  for (const thread of active) {
    if (thread.readOnly === true) continue;
    const key = thread.worktreePath
      ? normalizePath(thread.worktreePath)
      : thread.branch
        ? `branch:${thread.branch}`
        : `project:${thread.projectId || "unknown"}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(String(thread.threadId || thread.id || ""));
  }
  const duplicateWriters = [];
  for (const [key, threadIds] of groups.entries()) {
    if (threadIds.length > 1) duplicateWriters.push({ key, threadIds });
  }
  return { running, needsInput, stale, duplicateWriters };
}

export const THREAD_STALL_WARN_MIN = 25;

export function evaluateThreadHealth(threads, {
  nowMs = Date.now(),
  stallMin = THREAD_STALL_WARN_MIN,
  cronThreadId = null,
  mainOrchestratorThreadId = null,
} = {}) {
  const rows = Array.isArray(threads) ? threads : [];
  const rawStallMin = stallMin === undefined || stallMin === null || stallMin === "" ? THREAD_STALL_WARN_MIN : Number(stallMin);
  const boundedStallMin = Number.isFinite(rawStallMin) && rawStallMin >= 0 ? rawStallMin : THREAD_STALL_WARN_MIN;
  const stalled = [];
  let maxIdleMin = 0;
  let cronThreadRole = null;
  let cronHijackRisk = false;
  for (const thread of rows) {
    if (!thread || typeof thread !== "object") continue;
    const status = String(thread.status || "").toLowerCase();
    if (!RUNNING_STATES.has(status)) continue;
    const threadId = String(thread.threadId || thread.id || "");
    const role = String(thread.cronRole || thread.cronThreadRole || thread.role || "").toLowerCase();
    const title = String(thread.title || thread.name || "").toLowerCase();
    const isCronSupervisor = thread.cronSupervisor === true
      || role === "dedicated-supervisor"
      || role === "cron-supervisor"
      || title.includes("cron supervisor")
      || title.includes("cron-supervisor");
    const isMainOrchestrator = thread.mainOrchestrator === true
      || role === "main-orchestrator"
      || title.includes("main orchestrator")
      || title.includes("main-orchestrator");
    if (isCronSupervisor) cronThreadRole = "dedicated-supervisor";
    if (isCronSupervisor && isMainOrchestrator) cronHijackRisk = true;
    const heartbeat = Date.parse(String(thread.lastActivityAt || thread.updatedAt || thread.startedAt || ""));
    if (!Number.isFinite(heartbeat)) continue;
    const idleMin = Math.max(0, Math.floor((nowMs - heartbeat) / 60000));
    if (idleMin > maxIdleMin) maxIdleMin = idleMin;
    if (idleMin >= boundedStallMin) stalled.push({ threadId: threadId || null, idleMin, status, role: role || null });
  }
  if (cronThreadId && mainOrchestratorThreadId && String(cronThreadId) === String(mainOrchestratorThreadId)) {
    cronHijackRisk = true;
    cronThreadRole = "main-orchestrator";
  }
  if (cronHijackRisk) cronThreadRole = "main-orchestrator";
  return { stallMin: boundedStallMin, stalled, maxIdleMin, cronThreadRole, cronHijackRisk };
}

export function listGitWorktrees(repoRoot, { git = defaultGitRunner } = {}) {
  const res = git({ args: ["worktree", "list", "--porcelain"], cwd: repoRoot });
  if (!res || res.status !== 0) return [];
  const worktrees = [];
  let current = null;
  for (const line of String(res.stdout || "").split(/\r?\n/)) {
    if (line.startsWith("worktree ")) {
      current = { path: line.slice("worktree ".length).trim(), head: null, branch: null, detached: false, main: worktrees.length === 0 };
      worktrees.push(current);
    } else if (current && line.startsWith("HEAD ")) current.head = line.slice(5).trim();
    else if (current && line.startsWith("branch ")) current.branch = line.slice(7).trim().replace(/^refs\/heads\//, "");
    else if (current && line === "detached") current.detached = true;
  }
  return worktrees;
}

function attachThreadsToWorktrees(worktrees, threads) {
  const rows = Array.isArray(threads) ? threads : [];
  return (Array.isArray(worktrees) ? worktrees : []).map((worktree) => ({
    ...worktree,
    threadIds: rows
      .filter((thread) => thread.worktreePath && normalizePath(thread.worktreePath) === normalizePath(worktree.path))
      .map((thread) => String(thread.threadId || thread.id || "")),
  }));
}

function emptyProbe(status, bin, reason) {
  return {
    status,
    bin,
    version: null,
    reachable: false,
    projectId: null,
    threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
    threadHealth: null,
    cronHijackRisk: false,
    worktrees: [],
    reason,
  };
}

export async function probeT3({
  repoRoot = process.cwd(),
  timeoutMs = DEFAULT_T3_TIMEOUT_MS,
  cfg = {},
  runner = defaultT3Runner,
  git = defaultGitRunner,
  platform = process.platform,
  env = process.env,
  t3Bin = null,
  locate = defaultT3Locate,
  nowMs = Date.now(),
  resolved = null,
} = {}) {
  const binding = resolved || resolveT3Bin({ explicit: t3Bin, env, platform, cfg, locate });
  if (!binding.bin || !binding.present) return emptyProbe(T3_STATUS.ABSENT, binding.bin, "t3-not-found");
  if (binding.shim) {
    return emptyProbe(
      T3_STATUS.UNSUPPORTED_SHIM,
      binding.bin,
      "Windows .cmd/.bat shims cannot be executed without a shell; set AGENT_OVERWATCH_T3_BIN to a real executable.",
    );
  }

  const bounded = Number.isInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_T3_TIMEOUT_MS;
  const report = emptyProbe(T3_STATUS.DEGRADED, binding.bin, null);
  // Probe the project at the git top-level, not a nested subdirectory the caller passed.
  // If it is not a git checkout, keep the given path so the failure reason stays accurate.
  const top = gitTopLevel(repoRoot, { git }) || repoRoot;
  try {
    const versionResult = await runner({ bin: binding.bin, argv: ["--version"], timeoutMs: bounded, cwd: top });
    if (callTimedOut(versionResult)) return { ...report, reason: "T3_TIMEOUT: t3 --version" };
    if (!versionResult || versionResult.status !== 0) {
      return { ...report, reason: `t3 --version failed (exit ${versionResult ? versionResult.status : "unknown"})` };
    }
    const version = parseT3Version(`${versionResult.stdout || ""}\n${versionResult.stderr || ""}`);
    if (!version) return { ...report, reason: "t3 --version returned malformed output" };
    report.version = version;
    report.reachable = true;
    const minimum = typeof cfg.t3MinVersion === "string" ? cfg.t3MinVersion : "0.1.0";
    if (compareT3Versions(version, minimum) < 0) {
      return { ...report, reason: `T3_VERSION_TOO_OLD: ${version} < ${minimum}` };
    }

    const listResult = await runner({
      bin: binding.bin,
      argv: ["thread", "list", "--json", "--project", top],
      timeoutMs: bounded,
      cwd: top,
    });
    if (callTimedOut(listResult)) return { ...report, reason: "T3_TIMEOUT: thread list" };
    if (!listResult || listResult.status !== 0) {
      const detail = String((listResult && listResult.stderr) || "");
      const reason = /No T3 Code project matches/i.test(detail)
        ? "T3_PROJECT_NOT_FOUND"
        : `t3 thread list failed (exit ${listResult ? listResult.status : "unknown"})`;
      return { ...report, reason };
    }
    const payload = (() => {
      try {
        return JSON.parse(String(listResult.stdout || ""));
      } catch {
        return null;
      }
    })();
    const threads = readThreadList(payload);
    if (!threads) return { ...report, reason: "t3 thread list returned malformed JSON" };

    const counts = countThreads(threads, { nowMs, staleMin: cfg.t3StaleThreadMin });
    const stallRaw = cfg.workerStallWarnMin;
    const stallMin = stallRaw === undefined || stallRaw === null || stallRaw === "" ? THREAD_STALL_WARN_MIN : Number(stallRaw);
    const threadHealth = evaluateThreadHealth(threads, {
      nowMs,
      stallMin: Number.isFinite(stallMin) ? stallMin : THREAD_STALL_WARN_MIN,
    });
    const worktrees = attachThreadsToWorktrees(listGitWorktrees(top, { git }), threads);
    const first = threads[0] || null;
    return {
      status: T3_STATUS.OK,
      bin: binding.bin,
      version,
      reachable: true,
      projectId: first && first.projectId ? String(first.projectId) : null,
      threads: counts,
      threadHealth,
      cronHijackRisk: threadHealth.cronHijackRisk,
      worktrees,
      reason: null,
    };
  } catch (err) {
    return { ...report, reason: err && err.message ? err.message : String(err) };
  }
}

export function gitTopLevel(repoRoot, { git = defaultGitRunner } = {}) {
  const res = git({ args: ["rev-parse", "--show-toplevel"], cwd: repoRoot });
  if (!res || res.status !== 0) return null;
  const value = String(res.stdout || "").trim();
  return value || null;
}

export function gitStatusLines(repoRoot, { git = defaultGitRunner } = {}) {
  const res = git({ args: ["status", "--porcelain", "--untracked-files=all"], cwd: repoRoot });
  if (!res || res.status !== 0) return null;
  return String(res.stdout || "").split(/\r?\n/).filter(Boolean);
}

export function assertCleanWorktree({ repoRoot, allowDirty = false, git = defaultGitRunner } = {}) {
  if (allowDirty) return { clean: null, skipped: "allow-dirty" };
  const lines = gitStatusLines(repoRoot, { git });
  if (lines === null) {
    t3Error("T3_GIT_UNAVAILABLE", `Could not inspect git status at ${repoRoot}.`, T3_EXIT.GUARD);
  }
  if (lines.length > 0) {
    t3Error(
      "UNCLEAN_WORKTREE",
      `Refusing --worktree launch: ${lines.length} uncommitted path(s). Commit, stash, or pass --allow-dirty explicitly.`,
      T3_EXIT.GUARD,
    );
  }
  return { clean: true };
}

export function inspectWorktree({ repoRoot, git = defaultGitRunner } = {}) {
  const lines = gitStatusLines(repoRoot, { git });
  if (lines === null) {
    t3Error("T3_GIT_UNAVAILABLE", `Could not inspect git status at ${repoRoot}.`, T3_EXIT.GUARD);
  }
  return { clean: lines.length === 0, changed: lines.length };
}

export async function assertT3Project({ repoRoot, bin, timeoutMs = DEFAULT_T3_TIMEOUT_MS, runner = defaultT3Runner, git = defaultGitRunner } = {}) {
  const top = gitTopLevel(repoRoot, { git });
  if (!top) {
    t3Error("T3_PROJECT_NOT_FOUND", `--repo is not inside a git repository: ${repoRoot}`, T3_EXIT.GUARD);
  }
  const result = await invoke(runner, {
    bin,
    argv: ["thread", "list", "--json", "--project", top],
    timeoutMs,
    cwd: top,
  });
  if (!result || result.status !== 0) {
    const detail = String((result && result.stderr) || "").trim();
    if (/No T3 Code project matches/i.test(detail)) {
      t3Error(
        "T3_PROJECT_NOT_FOUND",
        `T3 Code has no registered project matching the git top-level ${top}.`,
        T3_EXIT.GUARD,
      );
    }
    t3Error("T3_DEGRADED", `t3 thread list failed: ${detail || `exit ${result ? result.status : "unknown"}`}`, T3_EXIT.UNAVAILABLE);
  }
  const payload = parseJson(result.stdout, "T3_DEGRADED", "t3 thread list returned malformed JSON");
  const threads = readThreadList(payload);
  if (!threads) t3Error("T3_DEGRADED", "t3 thread list did not return a thread array.", T3_EXIT.UNAVAILABLE);
  return { top, threads };
}

const MODEL_OPTION_ALIAS_KEYS = new Set(["variant", "thought_level", "option"]);

function normalizeModelOptionKey(key) {
  return String(key ?? "").trim().replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/-/g, "_");
}

function normalizeModelOptionValue(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  return undefined;
}

function normalizeModelOptions(raw) {
  const out = {};
  if (!raw) return out;
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== "object") continue;
      const key = entry.id ?? entry.key ?? entry.name;
      const value = normalizeModelOptionValue(entry.value ?? entry.val);
      if (typeof key !== "string") continue;
      const trimmedKey = key.trim();
      if (!trimmedKey || value === undefined) continue;
      out[trimmedKey] = value;
    }
    return out;
  }
  if (typeof raw === "object") {
    for (const [key, rawValue] of Object.entries(raw)) {
      const trimmedKey = String(key).trim();
      const value = normalizeModelOptionValue(rawValue);
      if (!trimmedKey || value === undefined) continue;
      out[trimmedKey] = value;
    }
  }
  return out;
}

function parseModelOptionSuffix(suffix) {
  const options = {};
  const text = String(suffix ?? "").trim();
  if (!text) return options;
  for (const part of text.split(",")) {
    const token = part.trim();
    if (!token) continue;
    const eq = token.indexOf("=");
    if (eq === -1) {
      const value = normalizeModelOptionValue(token);
      if (value !== undefined) options.variant = value;
      continue;
    }
    const key = token.slice(0, eq).trim();
    const value = normalizeModelOptionValue(token.slice(eq + 1));
    if (key && value !== undefined) options[key] = value;
  }
  return options;
}

function stripModelOptionSuffix(rawModel) {
  let text = rawModel.trim();
  let suffixOptions = {};
  const hash = text.lastIndexOf("#");
  if (hash !== -1) {
    suffixOptions = parseModelOptionSuffix(text.slice(hash + 1));
    text = text.slice(0, hash).trim();
  }
  return { model: text || null, suffixOptions };
}

export function readModelSelection(selection) {
  if (typeof selection === "string") {
    const text = selection.trim();
    if (!text) return { provider: null, model: null, options: {} };
    let base = text;
    let suffixOptions = {};
    const hash = base.lastIndexOf("#");
    if (hash !== -1) {
      suffixOptions = parseModelOptionSuffix(base.slice(hash + 1));
      base = base.slice(0, hash);
    }
    const slash = base.indexOf("/");
    if (slash <= 0 || slash === base.length - 1) {
      return { provider: null, model: base.trim() || null, options: suffixOptions };
    }
    return {
      provider: base.slice(0, slash).trim() || null,
      model: base.slice(slash + 1).trim() || null,
      options: suffixOptions,
    };
  }
  if (!selection || typeof selection !== "object") return { provider: null, model: null, options: {} };
  const rawModel = selection.model ?? selection.modelID ?? selection.slug;
  let model = null;
  let suffixOptions = {};
  if (typeof rawModel === "string") {
    const stripped = stripModelOptionSuffix(rawModel);
    model = stripped.model;
    suffixOptions = stripped.suffixOptions;
  } else if (rawModel && typeof rawModel === "object") {
    const nested = rawModel.id || rawModel.model || null;
    if (typeof nested === "string") {
      const stripped = stripModelOptionSuffix(nested);
      model = stripped.model;
      suffixOptions = stripped.suffixOptions;
    }
  }
  let provider = selection.instanceId ?? selection.providerInstanceId ?? selection.provider ?? selection.providerID ?? null;
  if (provider && typeof provider === "object") provider = provider.id || provider.providerID || null;
  const options = {};
  if (rawModel && typeof rawModel === "object" && rawModel.options) {
    Object.assign(options, normalizeModelOptions(rawModel.options));
  }
  for (const key of ["variant", "thought_level", "thoughtLevel"]) {
    if (Object.prototype.hasOwnProperty.call(selection, key)) {
      const value = normalizeModelOptionValue(selection[key]);
      if (value !== undefined) options[key === "thoughtLevel" ? "thought_level" : key] = value;
    }
  }
  Object.assign(options, normalizeModelOptions(selection.options), suffixOptions);
  return {
    provider: provider ? String(provider) : null,
    model: model ? String(model) : null,
    options,
  };
}

function modelOptionValueMatches(left, right) {
  const a = (typeof left === "boolean" ? String(left) : String(left ?? "").trim()).toLowerCase();
  const b = (typeof right === "boolean" ? String(right) : String(right ?? "").trim()).toLowerCase();
  return a === b;
}

function requestedModelOptionMatches(actualOptions, key, value) {
  const canonical = normalizeModelOptionKey(key);
  const entries = Object.entries(actualOptions || {});
  for (const [actualKey, actualValue] of entries) {
    if (normalizeModelOptionKey(actualKey) === canonical) {
      return modelOptionValueMatches(actualValue, value);
    }
  }
  if (MODEL_OPTION_ALIAS_KEYS.has(canonical)) {
    for (const [actualKey, actualValue] of entries) {
      if (MODEL_OPTION_ALIAS_KEYS.has(normalizeModelOptionKey(actualKey)) && modelOptionValueMatches(actualValue, value)) {
        return true;
      }
    }
  }
  return false;
}

export function modelsMatch(requested, selection) {
  const want = readModelSelection(requested);
  const actual = readModelSelection(selection);
  if (!want.model || !actual.model) return false;
  const modelOk = actual.model === want.model || actual.model.endsWith(`/${want.model}`);
  if (!modelOk) return false;
  if (actual.provider && want.provider && actual.provider !== want.provider) return false;
  const requestedOptions = Object.entries(want.options || {});
  if (requestedOptions.length > 0) {
    for (const [key, value] of requestedOptions) {
      if (!requestedModelOptionMatches(actual.options, key, value)) return false;
    }
  }
  return true;
}

function selectionFromFlat(entry) {
  if (!entry || typeof entry !== "object") return null;
  if (!("model" in entry) && !("modelID" in entry) && !("slug" in entry)) return null;
  return {
    providerInstanceId: entry.providerInstanceId ?? entry.instanceId ?? entry.provider ?? entry.providerID ?? null,
    model: entry.model ?? entry.modelID ?? entry.slug ?? null,
  };
}

function extractStarted(payload) {
  if (payload && payload.thread && typeof payload.thread === "object") {
    const nested = payload.thread.modelSelection || payload.modelSelection || null;
    const flat = selectionFromFlat(payload.thread) || selectionFromFlat(payload);
    return {
      thread: payload.thread,
      modelSelection: nested && readModelSelection(nested).model ? nested : flat || nested || null,
      threadId: payload.thread.threadId || payload.thread.id || null,
      projectId: payload.thread.projectId || payload.projectId || null,
      worktreePath: payload.thread.worktreePath || null,
    };
  }
  return {
    thread: payload,
    modelSelection: (payload && payload.modelSelection) || selectionFromFlat(payload) || null,
    threadId: payload && (payload.threadId || payload.id) ? payload.threadId || payload.id : null,
    projectId: payload && payload.projectId ? payload.projectId : null,
    worktreePath: payload && payload.worktreePath ? payload.worktreePath : null,
  };
}

function readMessage(opts) {
  if (typeof opts.message === "string" && opts.message.length > 0) {
    if (opts.message !== "-") return opts.message;
    return fs.readFileSync(0, "utf8");
  }
  return "";
}

function requireRepoFlag(opts) {
  if (!opts.repo) {
    t3Error("T3_REPO_REQUIRED", "launch requires an explicit --repo <path> so project and worktree guards can run.", T3_EXIT.GUARD);
  }
  return path.resolve(opts.repo);
}

async function requireUsableBin(resolved) {
  if (!resolved.bin || !resolved.present) {
    t3Error("T3_ABSENT", "T3 Code CLI was not found. Set --t3-bin or AGENT_OVERWATCH_T3_BIN.", T3_EXIT.UNAVAILABLE);
  }
  if (resolved.shim) {
    t3Error(
      "UNSUPPORTED_SHIM",
      "Windows .cmd/.bat shims cannot be executed argv-only. Point AGENT_OVERWATCH_T3_BIN at a real executable.",
      T3_EXIT.UNAVAILABLE,
    );
  }
  return resolved.bin;
}

async function readVersion({ bin, runner, timeoutMs, cwd }) {
  const result = await invoke(runner, { bin, argv: ["--version"], timeoutMs, cwd });
  if (!result || result.status !== 0) {
    t3Error("T3_DEGRADED", "t3 --version failed.", T3_EXIT.UNAVAILABLE);
  }
  const version = parseT3Version(`${result.stdout || ""}\n${result.stderr || ""}`);
  if (!version) t3Error("T3_DEGRADED", "t3 --version returned malformed output.", T3_EXIT.UNAVAILABLE);
  return version;
}

async function loadThreadInScope({ threadId, repoRoot, bin, runner, git, timeoutMs }) {
  if (!threadId) t3Error("T3_INVALID_ARGS", "A thread id is required.", T3_EXIT.ARGS);
  const showResult = await invoke(runner, {
    bin,
    argv: ["thread", "show", "--json", threadId],
    timeoutMs,
    cwd: repoRoot,
  });
  if (!showResult || showResult.status !== 0) {
    t3Error("T3_DEGRADED", `t3 thread show ${threadId} failed.`, T3_EXIT.UNAVAILABLE);
  }
  const payload = parseJson(showResult.stdout, "T3_DEGRADED", "t3 thread show returned malformed JSON");
  const thread = payload && payload.thread ? payload.thread : payload;
  if (!thread || (!thread.threadId && !thread.id)) t3Error("T3_DEGRADED", "t3 thread show did not return a thread.", T3_EXIT.UNAVAILABLE);
  const top = gitTopLevel(repoRoot, { git });
  if (!top) t3Error("T3_PROJECT_NOT_FOUND", `--repo is not inside a git repository: ${repoRoot}`, T3_EXIT.GUARD);
  const listResult = await invoke(runner, {
    bin,
    argv: ["thread", "list", "--json", "--project", top],
    timeoutMs,
    cwd: top,
  });
  if (!listResult || listResult.status !== 0) {
    const detail = String((listResult && listResult.stderr) || "");
    if (/No T3 Code project matches/i.test(detail)) {
      t3Error("T3_PROJECT_NOT_FOUND", `T3 Code has no registered project matching ${top}.`, T3_EXIT.GUARD);
    }
    t3Error("T3_DEGRADED", "Could not verify the thread's project scope.", T3_EXIT.UNAVAILABLE);
  }
  const listPayload = parseJson(listResult.stdout, "T3_DEGRADED", "t3 thread list returned malformed JSON");
  const threads = readThreadList(listPayload) || [];
  // Project membership is the primary authorization check. An empty list, a missing
  // projectId, or a thread that only exists elsewhere must fail closed: the thread id
  // alone is never proof that this --repo owns it.
  const wanted = String(threadId);
  const member = threads.some((entry) => entry && String(entry.threadId || entry.id || "") === wanted);
  if (!member) {
    t3Error(
      "CROSS_REPO_REFUSED",
      `Thread ${threadId} is not in the T3 thread list for the --repo project (${top}).`,
      T3_EXIT.GUARD,
    );
  }
  if (thread.worktreePath) {
    // T3 assigns worktree paths server-side and may place them outside the checkout. Accept
    // the thread only when its path is the project root or a git worktree registered to it.
    const allowedRoots = [normalizePath(top), ...listGitWorktrees(top, { git }).map((worktree) => normalizePath(worktree.path))];
    const worktreePath = normalizePath(thread.worktreePath);
    if (!allowedRoots.some((root) => isWithinPath(worktreePath, root))) {
      t3Error("CROSS_REPO_REFUSED", `Thread ${threadId} runs outside the --repo worktree scope.`, T3_EXIT.GUARD);
    }
  }
  return { thread, payload, top };
}

export async function cmdLaunch(opts, deps = {}) {
  const repoRoot = requireRepoFlag(opts);
  const cfg = deps.cfg || loadHarnessConfig(repoRoot);
  const runner = deps.runner || defaultT3Runner;
  const git = deps.git || defaultGitRunner;
  const timeoutMs = opts.timeoutMs || cfg.t3CliTimeoutMs || DEFAULT_T3_TIMEOUT_MS;
  const provider = opts.provider;
  const model = opts.model;
  if (!provider || !model) {
    t3Error("T3_INVALID_ARGS", "launch requires --provider <id> and --model <slug> to pin the worker model.", T3_EXIT.ARGS);
  }
  const message = readMessage(opts);
  if (!message.trim()) t3Error("T3_INVALID_ARGS", "launch requires a non-empty --message (or --message - for stdin).", T3_EXIT.ARGS);

  const resolved = resolveT3Bin({ explicit: opts.t3Bin, env: deps.env || process.env, platform: deps.platform || process.platform, cfg, locate: deps.locate || defaultT3Locate });
  const bin = await requireUsableBin(resolved);
  const { top, threads } = await assertT3Project({ repoRoot, bin, timeoutMs, runner, git });
  const version = await readVersion({ bin, runner, timeoutMs, cwd: top });

  const strategy = opts.workspace || cfg.t3DefaultWorkspaceStrategy || "worktree";
  if (!["worktree", "root", "existing_worktree"].includes(strategy)) {
    t3Error("T3_INVALID_ARGS", `Unknown workspace strategy "${strategy}".`, T3_EXIT.ARGS);
  }
  if (strategy === "existing_worktree") {
    t3Error(
      "T3_UNSUPPORTED_STRATEGY",
      "existing_worktree cannot be bound through the T3 CLI; launch a new --worktree or use root.",
      T3_EXIT.GUARD,
    );
  }
  const baseRef = opts.baseRef || opts.worktree || "HEAD";
  const wantsPlan = opts.plan === true;
  let worktree = { clean: null, changed: 0, skipped: strategy === "worktree" ? null : "not-applicable" };
  if (strategy === "worktree") {
    const targetWorktree = top;
    if (wantsPlan) {
      // A plan reports the dirty-tree verdict instead of mutating or launching; it still
      // fails the same UNCLEAN_WORKTREE guard so it never predicts a launch that would be
      // rejected.
      worktree = { ...inspectWorktree({ repoRoot: targetWorktree, git }), skipped: opts.allowDirty ? "allow-dirty" : null };
      if (!worktree.clean && !opts.allowDirty) {
        t3Error(
          "UNCLEAN_WORKTREE",
          `Refusing --worktree launch: ${worktree.changed} uncommitted path(s). Commit, stash, or pass --allow-dirty explicitly.`,
          T3_EXIT.GUARD,
        );
      }
    } else {
      worktree = { ...assertCleanWorktree({ repoRoot: targetWorktree, allowDirty: opts.allowDirty, git }), changed: 0 };
    }
  }

  const lease = launchLease(top);
  if (wantsPlan) {
    return {
      status: "planned",
      bin,
      repo: top,
      version,
      requested: { provider, model },
      workspace: { strategy, baseRef: strategy === "worktree" ? baseRef : null },
      leaseKey: lease.key,
      leasePath: lease.lockPath,
      worktree,
      threadCount: threads.length,
    };
  }
  const lock = acquireSyncLock({
    lockPath: lease.lockPath,
    waitSec: Number.isFinite(opts.waitSec) ? opts.waitSec : 0,
    repoRoot: top,
  });
  if (!lock.acquired) {
    t3Error("T3_LAUNCH_BUSY", `Another cockpit launch is in flight for ${top} (pid ${lock.existingPid}).`, T3_EXIT.GUARD);
  }

  let report;
  try {
    const argv = ["thread", "start", "--json", "--provider", provider, "--model", model];
    if (opts.title) argv.push("--title", opts.title);
    if (strategy === "worktree") argv.push("--worktree", baseRef);
    // Never forward --wait: the shared lease must be released as soon as the thread exists.
    // Completion waiting happens below through cmdWait with its own --wait-ms budget.
    argv.push("--", top, message);
    const result = await invoke(runner, { bin, argv, timeoutMs, cwd: top });
    if (!result || result.status !== 0) {
      t3Error("T3_DEGRADED", `t3 thread start failed: ${String((result && result.stderr) || "").trim() || `exit ${result ? result.status : "unknown"}`}`, T3_EXIT.UNAVAILABLE);
    }
    const payload = parseJson(result.stdout, "T3_DEGRADED", "t3 thread start returned malformed JSON");
    const started = extractStarted(payload);
    if (!started.threadId) t3Error("T3_DEGRADED", "t3 thread start did not return a thread id.", T3_EXIT.UNAVAILABLE);
    if (!started.modelSelection) {
      // t3 v0.1.16 returns only { threadId, projectId, runId } from `thread start --json`.
      // Read the started thread once to recover the flat providerInstanceId/model pair before
      // deciding model drift; a missing or failed read stays fail-closed below.
      let showResult = null;
      try {
        showResult = await invoke(runner, {
          bin,
          argv: ["thread", "show", "--json", started.threadId],
          timeoutMs,
          cwd: top,
        });
      } catch {
        showResult = null;
      }
      if (showResult && showResult.status === 0) {
        try {
          const showPayload = parseJson(showResult.stdout, "T3_DEGRADED", "t3 thread show returned malformed JSON");
          const shown = showPayload && showPayload.thread ? showPayload.thread : showPayload;
          const selection = (shown && shown.modelSelection) || selectionFromFlat(shown) || null;
          if (selection && readModelSelection(selection).model) started.modelSelection = selection;
          if (shown && shown.worktreePath) started.worktreePath = shown.worktreePath;
        } catch {
          // Leave the selection unset so modelsMatch fails closed with T3_MODEL_DRIFT.
        }
      }
    }
    const requested = { provider, model };
    if (!modelsMatch(requested, started.modelSelection)) {
      t3Error(
        "T3_MODEL_DRIFT",
        `Started thread ${started.threadId} did not retain ${provider}/${model} (selection: ${JSON.stringify(started.modelSelection)}).`,
        T3_EXIT.DRIFT,
      );
    }
    report = {
      status: "launched",
      bin,
      threadId: started.threadId,
      projectId: started.projectId,
      modelSelection: started.modelSelection,
      worktreePath: started.worktreePath || null,
      requested,
      workspace: { strategy, baseRef: strategy === "worktree" ? baseRef : null },
      version,
      leaseKey: lease.key,
      threadCountBeforeLaunch: threads.length,
    };
  } finally {
    releaseSyncLock(lock.lockPath);
  }

  if (opts.wait) {
    const waited = await cmdWait({ ...opts, threadId: report.threadId }, deps);
    report = {
      ...report,
      wait: {
        status: waited.status,
        state: waited.state,
        timedOut: Boolean(waited.timedOut),
        waitedMs: Number.isInteger(opts.waitMs) && opts.waitMs > 0 ? opts.waitMs : DEFAULT_T3_WAIT_MS,
      },
    };
  }
  return report;
}

async function runThreadCommand(opts, deps, { argv, label }) {
  const repoRoot = path.resolve(opts.repo || deps.cwd || process.cwd());
  const cfg = deps.cfg || loadHarnessConfig(repoRoot);
  const runner = deps.runner || defaultT3Runner;
  const git = deps.git || defaultGitRunner;
  const timeoutMs = opts.timeoutMs || cfg.t3CliTimeoutMs || DEFAULT_T3_TIMEOUT_MS;
  const resolved = resolveT3Bin({ explicit: opts.t3Bin, env: deps.env || process.env, platform: deps.platform || process.platform, cfg, locate: deps.locate || defaultT3Locate });
  const bin = await requireUsableBin(resolved);
  if (!opts.threadId) t3Error("T3_INVALID_ARGS", `${opts.command} requires a thread id.`, T3_EXIT.ARGS);
  await loadThreadInScope({ threadId: opts.threadId, repoRoot, bin, runner, git, timeoutMs });
  const result = await invoke(runner, { bin, argv: argv(bin), timeoutMs, cwd: repoRoot });
  return { result, bin, repoRoot, timeoutMs };
}

export async function cmdSend(opts, deps = {}) {
  const message = readMessage(opts);
  if (!message.trim()) t3Error("T3_INVALID_ARGS", "send requires a non-empty --message (or --message - for stdin).", T3_EXIT.ARGS);
  const { result, bin, repoRoot, timeoutMs } = await runThreadCommand(opts, deps, {
    label: "send",
    argv: () => {
      // --wait is intentionally not forwarded: the send CLI returns as soon as the turn is
      // queued/started, and completion waiting uses the bounded cmdWait path below.
      const args = ["thread", "send", "--json", "--"];
      args.push(opts.threadId, message);
      return args;
    },
  });
  if (!result || result.status !== 0) {
    t3Error("T3_DEGRADED", `t3 thread send failed: ${String((result && result.stderr) || "").trim()}`, T3_EXIT.UNAVAILABLE);
  }
  const payload = parseJson(result.stdout, "T3_DEGRADED", "t3 thread send returned malformed JSON");
  const report = { status: "sent", bin, threadId: opts.threadId, delivery: payload && payload.delivery ? payload.delivery : null, payload };
  if (opts.wait) {
    const waited = await cmdWait({ ...opts, threadId: opts.threadId }, deps);
    report.wait = {
      status: waited.status,
      state: waited.state,
      timedOut: Boolean(waited.timedOut),
      waitedMs: Number.isInteger(opts.waitMs) && opts.waitMs > 0 ? opts.waitMs : DEFAULT_T3_WAIT_MS,
    };
  }
  return report;
}

export async function cmdRead(opts, deps = {}) {
  const messages = Number.isInteger(opts.messages) && opts.messages > 0 ? opts.messages : 20;
  const { result, bin } = await runThreadCommand(opts, deps, {
    label: "read",
    argv: () => ["thread", "show", "--json", "--messages", String(messages), opts.threadId],
  });
  if (!result || result.status !== 0) {
    t3Error("T3_DEGRADED", `t3 thread show failed: ${String((result && result.stderr) || "").trim()}`, T3_EXIT.UNAVAILABLE);
  }
  const payload = parseJson(result.stdout, "T3_DEGRADED", "t3 thread show returned malformed JSON");
  const thread = payload && payload.thread ? payload.thread : payload;
  return { status: "read", bin, threadId: opts.threadId, thread, payload };
}

export async function cmdWait(opts, deps = {}) {
  const totalMs = Number.isInteger(opts.waitMs) && opts.waitMs > 0 ? opts.waitMs : DEFAULT_T3_WAIT_MS;
  const pollMs = Number.isInteger(opts.pollMs) && opts.pollMs > 0 ? opts.pollMs : T3_WAIT_POLL_MS;
  const deadline = Date.now() + totalMs;
  let last = null;
  for (;;) {
    const snapshot = await cmdRead(opts, deps);
    last = snapshot;
    const status = String((snapshot.thread && snapshot.thread.status) || "").toLowerCase();
    if (TERMINAL_STATES.has(status) && !(snapshot.thread && snapshot.thread.activeRunId)) {
      return { ...snapshot, status: "settled", state: status };
    }
    if (Date.now() >= deadline) {
      return { ...snapshot, status: "timeout", state: status, timedOut: true };
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(pollMs, Math.max(1, deadline - Date.now()))));
  }
}

export async function cmdInterrupt(opts, deps = {}) {
  const { result, bin } = await runThreadCommand(opts, deps, {
    label: "interrupt",
    argv: () => ["thread", "interrupt", "--json", opts.threadId],
  });
  const detail = String((result && result.stderr) || "").trim();
  if (result && result.status !== 0 && /unknown subcommand/i.test(detail)) {
    t3Error(
      "T3_UNSUPPORTED",
      "This T3 CLI build exposes no thread interrupt subcommand; interrupt from the T3 app or upgrade the CLI.",
      T3_EXIT.UNAVAILABLE,
    );
  }
  if (!result || result.status !== 0) {
    t3Error("T3_DEGRADED", `t3 thread interrupt failed: ${detail}`, T3_EXIT.UNAVAILABLE);
  }
  const payload = parseJson(result.stdout, "T3_DEGRADED", "t3 thread interrupt returned malformed JSON");
  return { status: "interrupted", bin, threadId: opts.threadId, payload };
}

export async function cmdStatus(opts, deps = {}) {
  const repoRoot = path.resolve(opts.repo || deps.cwd || process.cwd());
  const cfg = deps.cfg || loadHarnessConfig(repoRoot);
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const git = deps.git || defaultGitRunner;
  if (t3Mode === "disabled" && !opts.t3Bin && !deps.runner && !deps.resolved) {
    return {
      status: T3_STATUS.DISABLED,
      mode: "disabled",
      healthy: true,
      bin: null,
      version: null,
      reachable: false,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees: [],
      reason: "T3 disabled by configuration (t3.mode=disabled).",
      source: "config",
      repo: repoRoot,
    };
  }
  if (t3Mode === "mcp" && !opts.t3Bin && !deps.runner && !deps.resolved) {
    const worktrees = listGitWorktrees(repoRoot, { git }).map((wt) => ({ ...wt, threadIds: [] }));
    return {
      status: T3_STATUS.MCP,
      mode: "mcp",
      healthy: true,
      orchestratedBy: "mcp",
      bin: null,
      version: null,
      reachable: true,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees,
      reason: null,
      source: "mcp",
      repo: repoRoot,
    };
  }
  const timeoutMs = opts.timeoutMs || cfg.t3CliTimeoutMs || DEFAULT_T3_TIMEOUT_MS;
  const resolved = deps.resolved || resolveT3Bin({ explicit: opts.t3Bin, env: deps.env || process.env, platform: deps.platform || process.platform, cfg, locate: deps.locate || defaultT3Locate });
  const report = await probeT3({
    repoRoot,
    timeoutMs,
    cfg,
    runner: deps.runner || defaultT3Runner,
    git,
    platform: deps.platform || process.platform,
    env: deps.env || process.env,
    t3Bin: opts.t3Bin,
    locate: deps.locate || defaultT3Locate,
    nowMs: deps.nowMs,
    resolved,
  });
  if (
    t3Mode === "auto" &&
    !opts.t3Bin &&
    !cfg.t3Bin &&
    !deps.runner &&
    !deps.resolved &&
    (report.status === T3_STATUS.ABSENT || report.status === T3_STATUS.UNSUPPORTED_SHIM)
  ) {
    const worktrees = listGitWorktrees(repoRoot, { git }).map((wt) => ({ ...wt, threadIds: [] }));
    return {
      status: T3_STATUS.MCP,
      mode: "auto",
      healthy: true,
      orchestratedBy: "mcp",
      bin: null,
      version: null,
      reachable: true,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees,
      reason: "Local CLI absent/shim; orchestrated via T3 Code MCP.",
      source: "mcp-fallback",
      repo: repoRoot,
    };
  }
  return { ...report, mode: t3Mode, source: resolved.source, repo: repoRoot };
}

export async function cmdThreads(opts, deps = {}) {
  const repoRoot = path.resolve(opts.repo || deps.cwd || process.cwd());
  const cfg = deps.cfg || loadHarnessConfig(repoRoot);
  const runner = deps.runner || defaultT3Runner;
  const git = deps.git || defaultGitRunner;
  const timeoutMs = opts.timeoutMs || cfg.t3CliTimeoutMs || DEFAULT_T3_TIMEOUT_MS;
  const resolved = resolveT3Bin({ explicit: opts.t3Bin, env: deps.env || process.env, platform: deps.platform || process.platform, cfg, locate: deps.locate || defaultT3Locate });
  const bin = await requireUsableBin(resolved);
  const { threads } = await assertT3Project({ repoRoot, bin, timeoutMs, runner, git });
  return {
    status: T3_STATUS.OK,
    bin,
    repo: repoRoot,
    count: threads.length,
    threads,
  };
}

export async function cmdWorktrees(opts, deps = {}) {
  const repoRoot = path.resolve(opts.repo || deps.cwd || process.cwd());
  const cfg = deps.cfg || loadHarnessConfig(repoRoot);
  const git = deps.git || defaultGitRunner;
  const timeoutMs = opts.timeoutMs || cfg.t3CliTimeoutMs || DEFAULT_T3_TIMEOUT_MS;
  const probe = await probeT3({
    repoRoot,
    timeoutMs,
    cfg,
    runner: deps.runner || defaultT3Runner,
    git,
    platform: deps.platform || process.platform,
    env: deps.env || process.env,
    t3Bin: opts.t3Bin,
    locate: deps.locate || defaultT3Locate,
    nowMs: deps.nowMs,
  });
  const worktrees = probe.status === T3_STATUS.OK && probe.worktrees.length > 0
    ? probe.worktrees
    : listGitWorktrees(repoRoot, { git }).map((worktree) => ({ ...worktree, threadIds: [] }));
  return {
    status: probe.status,
    bin: probe.bin,
    repo: repoRoot,
    count: worktrees.length,
    worktrees,
    t3: probe,
  };
}

export async function cmdEnv(opts, deps = {}) {
  const repoRoot = path.resolve(opts.repo || deps.cwd || process.cwd());
  const cfg = deps.cfg || loadHarnessConfig(repoRoot);
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const env = deps.env || process.env;
  const platform = deps.platform || process.platform;
  const resolved = (t3Mode === "mcp" || t3Mode === "disabled") && !opts.t3Bin && !deps.runner && !deps.resolved
    ? { bin: null, source: t3Mode === "mcp" ? "mcp" : "config", present: false, shim: false }
    : (deps.resolved || resolveT3Bin({ explicit: opts.t3Bin, env, platform, cfg, locate: deps.locate || defaultT3Locate }));
  const report = await cmdStatus(opts, { ...deps, cfg, ...(deps.resolved ? { resolved } : {}) });
  return {
    status: report.status,
    mode: report.mode || t3Mode,
    repo: repoRoot,
    platform,
    env: {
      [T3_BIN_ENV]: Boolean(env[T3_BIN_ENV]),
      T3CODE_HOME: Boolean(env.T3CODE_HOME),
      t3Mode,
      t3AutoDetect: cfg.t3AutoDetect,
      t3DefaultWorkspaceStrategy: cfg.t3DefaultWorkspaceStrategy,
      openCodeTransport: cfg.openCodeTransport,
    },
    bin: report.bin ?? resolved.bin,
    source: report.source || resolved.source,
    present: resolved.present,
    shim: resolved.shim,
    version: report.version,
    reachable: report.reachable,
    projectId: report.projectId,
    reason: report.reason,
  };
}

export function parseT3Args(argv = []) {
  const opts = {
    command: null,
    repo: null,
    json: false,
    t3Bin: null,
    timeoutMs: null,
    waitMs: null,
    pollMs: null,
    provider: null,
    model: null,
    message: null,
    title: null,
    worktree: null,
    workspace: null,
    baseRef: null,
    allowDirty: false,
    plan: false,
    wait: false,
    messages: 20,
    waitSec: 0,
    threadId: null,
    help: false,
  };
  if (argv.length === 0) {
    opts.help = true;
    return opts;
  }
  let index = 0;
  const requireValue = (flag) => {
    const value = argv[index + 1];
    if (value === undefined || (value.startsWith("-") && value !== "-")) {
      t3Error("T3_INVALID_ARGS", `Missing value for ${flag}.`, T3_EXIT.ARGS);
    }
    index++;
    return value;
  };
  const requireInteger = (flag, { min = 1 } = {}) => {
    const value = requireValue(flag);
    if (!/^\d+$/.test(value)) t3Error("T3_INVALID_ARGS", `${flag} must be a positive integer.`, T3_EXIT.ARGS);
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed) || parsed < min) {
      t3Error("T3_INVALID_ARGS", `${flag} must be a positive integer.`, T3_EXIT.ARGS);
    }
    return parsed;
  };
  const requireSeconds = (flag) => {
    const value = requireValue(flag);
    // Decimals are allowed (for example 0.5s), but NaN/Infinity/negative values are not.
    if (value.trim() === "" || !Number.isFinite(Number(value)) || Number(value) < 0) {
      t3Error("T3_INVALID_ARGS", `${flag} must be a non-negative number of seconds.`, T3_EXIT.ARGS);
    }
    return Number(value);
  };
  for (; index < argv.length; index++) {
    const token = argv[index];
    if (token === "--repo") opts.repo = path.resolve(requireValue("--repo"));
    else if (token === "--json") opts.json = true;
    else if (token === "--t3-bin") opts.t3Bin = requireValue("--t3-bin");
    else if (token === "--timeout-ms") opts.timeoutMs = requireInteger("--timeout-ms");
    else if (token === "--wait-ms") opts.waitMs = requireInteger("--wait-ms");
    else if (token === "--poll-ms") opts.pollMs = requireInteger("--poll-ms");
    else if (token === "--provider") opts.provider = requireValue("--provider");
    else if (token === "--model") opts.model = requireValue("--model");
    else if (token === "--message") opts.message = requireValue("--message");
    else if (token === "--title") opts.title = requireValue("--title");
    else if (token === "--worktree") opts.worktree = requireValue("--worktree");
    else if (token === "--workspace") opts.workspace = requireValue("--workspace");
    else if (token === "--base-ref") opts.baseRef = requireValue("--base-ref");
    else if (token === "--allow-dirty") opts.allowDirty = true;
    else if (token === "--plan") opts.plan = true;
    else if (token === "--wait") opts.wait = true;
    else if (token === "--messages") opts.messages = requireInteger("--messages");
    else if (token === "--wait-sec") opts.waitSec = requireSeconds("--wait-sec");
    else if (token === "-h" || token === "--help") opts.help = true;
    else if (!token.startsWith("-") && !opts.command) opts.command = token;
    else if (!token.startsWith("-") && !opts.threadId) opts.threadId = token;
    else t3Error("T3_INVALID_ARGS", `Unknown argument "${token}". Run with --help for usage.`, T3_EXIT.ARGS);
  }
  if (!opts.command && !opts.help) t3Error("T3_INVALID_ARGS", "Missing command. Expected status, threads, launch, send, wait, read, interrupt, worktrees, or env.", T3_EXIT.ARGS);
  if (opts.plan && opts.command !== "launch") {
    t3Error("T3_INVALID_ARGS", "--plan is only valid with launch.", T3_EXIT.ARGS);
  }
  return opts;
}

export const T3_HELP = [
  "Usage: node scripts/agent/t3-ctl.mjs <command> [flags]",
  "",
  "Commands:",
  "  status                      Read-only T3 probe: version, reachability, thread counts",
  "  threads                     List T3 threads for the --repo project as JSON",
  "  launch --repo <path> --provider <id> --model <slug> --message <text>",
  "                              Start a thread with project/clean-tree/model guards",
  "  send <threadID> --message <text> [--wait [--wait-ms <n>]]",
  "  wait <threadID> [--wait-ms <n>] [--poll-ms <n>]",
  "  read <threadID> [--messages <n>]",
  "  interrupt <threadID>        Forward-compatible; older CLIs report T3_UNSUPPORTED",
  "  worktrees                   Git worktrees annotated with T3 thread ids",
  "  env                         Resolved binary, source, config, and probe status",
  "",
  "Global flags: --repo <path> --t3-bin <path> --timeout-ms <n> --json",
  "Launch flags: --workspace worktree|root --base-ref <ref> --title <t> --allow-dirty",
  "Launch lock: --wait-sec <n> is only the shared-lease queue timeout (default 0 = fail fast).",
  "Completion: launch/send --wait polls after the lease/turn starts; --wait-ms <n> bounds it",
  "            (default 60000). --poll-ms <n> controls the wait poll interval.",
  "Dry run: --plan validates project, model, lease, and clean-tree guards, then prints the",
  "         resolved launch plan without starting a thread.",
].join("\n");

function printStatus(report, { json, out }) {
  if (json) {
    out(JSON.stringify(report, null, 2));
    return;
  }
  if (report.status === T3_STATUS.OK) {
    out(
      `T3: OK ${report.version} running=${report.threads.running} needsInput=${report.threads.needsInput} ` +
        `stale=${report.threads.stale} worktrees=${report.worktrees.length}`,
    );
  } else {
    out(`T3: ${report.status}${report.reason ? ` (${report.reason})` : ""}`);
  }
}

export function formatT3Plan(plan) {
  const tree = plan.worktree;
  const verdict = tree.clean === null
    ? tree.skipped || "not-applicable"
    : tree.clean
      ? "clean"
      : `dirty (${tree.changed} changed, allowed by --allow-dirty)`;
  return [
    `Launch plan: ${plan.status} (repo=${plan.repo})`,
    `  model: ${plan.requested.provider}/${plan.requested.model}`,
    `  workspace: ${plan.workspace.strategy}${plan.workspace.baseRef ? ` @ ${plan.workspace.baseRef}` : ""}`,
    `  lease: ${plan.leaseKey}`,
    `  worktree: ${verdict}`,
    "  no thread started",
  ].join("\n");
}

export async function runT3Cli(argv = [], deps = {}) {
  const out = deps.out || ((line) => console.log(line));
  const err = deps.err || ((line) => console.error(line));
  const wantsJson = argv.includes("--json");
  try {
    const opts = parseT3Args(argv);
    if (opts.help) {
      out(T3_HELP);
      return T3_EXIT.OK;
    }
    switch (opts.command) {
      case "status": {
        const report = await cmdStatus(opts, deps);
        printStatus(report, { json: opts.json, out });
        return report.status === T3_STATUS.UNSUPPORTED_SHIM ? T3_EXIT.UNAVAILABLE : T3_EXIT.OK;
      }
      case "threads": {
        const report = await cmdThreads(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else out(`T3 threads: ${report.count} (repo=${report.repo})`);
        return T3_EXIT.OK;
      }
      case "launch": {
        const report = await cmdLaunch(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else if (report.status === "planned") out(formatT3Plan(report));
        else out(`Launched ${report.threadId} in ${report.workspace.strategy} mode (${report.requested.provider}/${report.requested.model})`);
        return T3_EXIT.OK;
      }
      case "send": {
        const report = await cmdSend(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else out(`Sent to ${report.threadId}${report.delivery ? ` (${report.delivery})` : ""}`);
        return T3_EXIT.OK;
      }
      case "read": {
        const report = await cmdRead(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else out(`Thread ${report.threadId}: ${report.thread && report.thread.status ? report.thread.status : "unknown"}`);
        return T3_EXIT.OK;
      }
      case "wait": {
        const report = await cmdWait(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else out(`Thread ${report.threadId}: ${report.state || "unknown"}${report.timedOut ? " (timeout)" : ""}`);
        return report.timedOut ? T3_EXIT.UNAVAILABLE : T3_EXIT.OK;
      }
      case "interrupt": {
        const report = await cmdInterrupt(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else out(`Interrupt requested for ${report.threadId}`);
        return T3_EXIT.OK;
      }
      case "worktrees": {
        const report = await cmdWorktrees(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else out(`Git worktrees: ${report.count}`);
        return T3_EXIT.OK;
      }
      case "env": {
        const report = await cmdEnv(opts, deps);
        if (opts.json) out(JSON.stringify(report, null, 2));
        else out(`T3 bin: ${report.bin || "absent"} (source=${report.source || "none"}, shim=${report.shim}, status=${report.status})`);
        return report.status === T3_STATUS.UNSUPPORTED_SHIM ? T3_EXIT.UNAVAILABLE : T3_EXIT.OK;
      }
      default:
        t3Error("T3_INVALID_ARGS", `Unknown command "${opts.command}".`, T3_EXIT.ARGS);
    }
  } catch (nextErr) {
    const failure = nextErr instanceof T3Error
      ? nextErr
      : new T3Error("T3_ERROR", nextErr && nextErr.message ? nextErr.message : String(nextErr), { exitCode: T3_EXIT.ARGS });
    if (wantsJson) {
      err(JSON.stringify({ status: "error", ok: false, code: failure.code, message: failure.message }, null, 2));
    } else {
      err(`ERROR ${failure.code}: ${failure.message}`);
    }
    return failure.exitCode;
  }
}

if (isMainModule(import.meta.url)) {
  runT3Cli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      console.error(`Error: ${err && err.message ? err.message : String(err)}`);
      process.exitCode = T3_EXIT.ARGS;
    });
}
