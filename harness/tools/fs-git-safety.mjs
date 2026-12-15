#!/usr/bin/env node
// Shared filesystem, git process, lock-file, and path-containment safety helpers.
// Uses Node.js built-ins only and deliberately avoids importing harness-config.mjs
// so tools can adopt it without creating circular module dependencies.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";

export const DEFAULT_GIT_MAX_BUFFER = 16 * 1024 * 1024;
export const DEFAULT_GIT_LOCK_RETRIES = 4;
export const DEFAULT_GIT_LOCK_BASE_DELAY_MS = 60;
export const DEFAULT_ATOMIC_WRITE_RETRIES = 5;
export const DEFAULT_ATOMIC_WRITE_BASE_DELAY_MS = 50;
export const DEFAULT_STALE_LOCK_AGE_MS = 60_000;

export const GIT_INHERITED_ENV_KEYS = new Set([
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_NAMESPACE",
  "GIT_SUPER_PREFIX",
  "GIT_CONFIG_PARAMETERS",
  "GIT_CONFIG_COUNT",
]);

export const WINDOWS_RESERVED_DEVICE_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  ...Array.from({ length: 9 }, (_, index) => `COM${index + 1}`),
  ...Array.from({ length: 9 }, (_, index) => `LPT${index + 1}`),
]);

const PROCESS_PROBE_MAX_BUFFER = 1024 * 1024;
const TASKKILL_TIMEOUT_MS = 5000;
const MAX_VALID_PID = 0x7fffffff;
const REPO_ROOT_PLACEHOLDER = "<repo>";
const GIT_DIR_PLACEHOLDER = "<git>";
const PATH_PLACEHOLDER = "<path>";
const WORKTREE_PLACEHOLDER = "<worktree>";
const GIT_GLOBAL_VALUE_FLAGS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
]);

let atomicTempCounter = 0;

function defaultSleepSync(ms) {
  const waitMs = Math.max(1, Math.round(Number(ms) || 0));
  const sab = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(sab), 0, 0, waitMs);
}

export function cleanGitEnv(baseEnv = process.env) {
  const env = {};
  for (const [key, value] of Object.entries(baseEnv || {})) {
    const upper = key.toUpperCase();
    if (GIT_INHERITED_ENV_KEYS.has(upper) || upper === "GIT_OPTIONAL_LOCKS") continue;
    if (/^GIT_CONFIG_(?:KEY|VALUE)_\d+$/.test(upper)) continue;
    env[key] = value;
  }
  env.GIT_OPTIONAL_LOCKS = "0";
  return env;
}

function collectErrorText(input, depth = 0) {
  if (!input || depth > 3) return "";
  if (typeof input === "string") return input;
  if (Buffer.isBuffer(input)) return input.toString("utf8");
  if (typeof input === "object") {
    const parts = [];
    for (const key of ["code", "message", "stderr"]) {
      const value = input[key];
      if (typeof value === "string") parts.push(value);
      else if (Buffer.isBuffer(value)) parts.push(value.toString("utf8"));
    }
    if (input.error && input.error !== input) parts.push(collectErrorText(input.error, depth + 1));
    if (input.cause && input.cause !== input) parts.push(collectErrorText(input.cause, depth + 1));
    return parts.join("\n");
  }
  return String(input);
}

export function isTransientGitError(resultOrError) {
  const text = collectErrorText(resultOrError);
  if (!text) return false;
  if (/\b(?:ENOBUFS|EAGAIN)\b/.test(text)) return true;
  if (/Another git process seems to be running/i.test(text)) return true;
  if (/(?:index|config|HEAD|shallow|packed-refs)\.lock\b/i.test(text)) return true;
  if (/Unable to create ['"`][^'"`\r\n]*\.lock['"`]/i.test(text)) return true;
  if (/\.lock['"]?:\s*File exists/i.test(text)) return true;
  return false;
}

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
    if (GIT_GLOBAL_VALUE_FLAGS.has(arg)) {
      index += 1;
    }
  }
  return false;
}

export function runGitSync(args, opts = {}) {
  if (!Array.isArray(args)) throw new TypeError("runGitSync args must be an array of strings.");
  const options = opts && typeof opts === "object" ? opts : {};
  const rawArgs = args.map((item) => String(item));
  const includeQuotepath = options.quotePath !== true && !hasQuotepathArg(rawArgs);
  const gitArgs = includeQuotepath ? ["-c", "core.quotepath=false", ...rawArgs] : rawArgs;
  const spawnFn = typeof options._spawnSync === "function" ? options._spawnSync : spawnSync;
  const sleepFn = typeof options._sleepSync === "function" ? options._sleepSync : defaultSleepSync;
  const randomFn = typeof options._random === "function" ? options._random : Math.random;
  const retriesRaw = options.maxRetries ?? options.retries;
  const maxRetries = Number.isInteger(retriesRaw) && retriesRaw >= 0 ? retriesRaw : DEFAULT_GIT_LOCK_RETRIES;
  const baseDelayRaw = options.baseDelayMs;
  const baseDelayMs = Number.isFinite(baseDelayRaw) && baseDelayRaw >= 0 ? baseDelayRaw : DEFAULT_GIT_LOCK_BASE_DELAY_MS;
  const maxDelayRaw = options.maxDelayMs;
  const maxDelayMs = Number.isFinite(maxDelayRaw) && maxDelayRaw >= 0 ? maxDelayRaw : Math.max(baseDelayMs * 8, baseDelayMs);
  const maxBufferRaw = options.maxBuffer;
  const maxBuffer = Number.isFinite(maxBufferRaw) && maxBufferRaw > 0 ? maxBufferRaw : DEFAULT_GIT_MAX_BUFFER;
  const cwd = options.cwd || process.cwd();
  const baseEnv = options.env && typeof options.env === "object" ? { ...process.env, ...options.env } : process.env;
  const spawnOpts = {
    cwd,
    env: cleanGitEnv(baseEnv),
    encoding: options.encoding || "utf8",
    maxBuffer,
    windowsHide: true,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
  };
  if (Number.isFinite(options.timeout) && options.timeout > 0) spawnOpts.timeout = options.timeout;

  let lastResult = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let result;
    try {
      result = spawnFn("git", gitArgs, spawnOpts);
    } catch (error) {
      result = { status: null, signal: null, stdout: "", stderr: "", error };
    }
    if (!result || typeof result !== "object") {
      result = { status: null, signal: null, stdout: result == null ? "" : String(result), stderr: "", error: null };
    }
    lastResult = result;
    const failed = Boolean(result.error) || result.status !== 0;
    if (!failed) return result;
    if (attempt >= maxRetries || !isTransientGitError(result)) return result;
    const exponential = Math.min(maxDelayMs, baseDelayMs * (2 ** attempt));
    const randomValue = Number(randomFn());
    const boundedRandom = Number.isFinite(randomValue) ? Math.min(1, Math.max(0, randomValue)) : 0;
    const jitterFactor = options.jitter === false ? 1 : 0.5 + 0.5 * boundedRandom;
    const delay = Math.max(0, Math.round(exponential * jitterFactor));
    if (delay > 0) sleepFn(delay);
  }
  return lastResult;
}

export function killProcessTree(pid, opts = {}) {
  if (!Number.isInteger(pid) || pid <= 0 || pid > MAX_VALID_PID) {
    return { ok: false, reason: "INVALID_PID" };
  }
  const options = opts && typeof opts === "object" ? opts : {};
  const platform = options._platform || process.platform;
  const signal = typeof options.signal === "string" && options.signal ? options.signal : "SIGTERM";
  const spawnFn = typeof options._spawnSync === "function" ? options._spawnSync : spawnSync;
  const killFn = typeof options._kill === "function" ? options._kill : (target, sig) => process.kill(target, sig);

  if (platform === "win32") {
    let taskkillResult = null;
    try {
      taskkillResult = spawnFn("taskkill", ["/T", "/F", "/PID", String(pid)], {
        shell: false,
        windowsHide: true,
        timeout: TASKKILL_TIMEOUT_MS,
        stdio: "ignore",
      });
    } catch (error) {
      taskkillResult = { error };
    }
    const taskkillOk = Boolean(taskkillResult)
      && !taskkillResult.error
      && (taskkillResult.status === 0 || taskkillResult.status === undefined);
    if (taskkillOk) return { ok: true, pid, method: "taskkill" };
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

function createTempSiblingPath(targetPath, dir) {
  atomicTempCounter = (atomicTempCounter + 1) % 1000000;
  let suffix;
  try {
    suffix = randomBytes(6).toString("hex");
  } catch {
    suffix = `${Date.now().toString(16)}${atomicTempCounter.toString(16)}`;
  }
  return path.join(dir, `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.${atomicTempCounter}.${suffix}.tmp`);
}

export function writeFileAtomicSync(targetPath, content, opts = {}) {
  if (typeof targetPath !== "string" || !targetPath.trim()) {
    throw new TypeError("writeFileAtomicSync targetPath must be a non-empty string.");
  }
  const options = typeof opts === "string"
    ? { encoding: opts }
    : (opts && typeof opts === "object" ? opts : {});
  const target = path.resolve(targetPath);
  const dir = path.dirname(target);
  const encoding = options.encoding === undefined ? "utf8" : options.encoding;
  const platform = options._platform || process.platform;
  const writeFn = typeof options._writeFileSync === "function" ? options._writeFileSync : fs.writeFileSync;
  const renameFn = typeof options._renameSync === "function" ? options._renameSync : fs.renameSync;
  const unlinkFn = typeof options._unlinkSync === "function" ? options._unlinkSync : fs.unlinkSync;
  const sleepFn = typeof options._sleepSync === "function" ? options._sleepSync : defaultSleepSync;
  const attemptsRaw = options.retries ?? options.maxAttempts;
  const maxAttempts = Number.isInteger(attemptsRaw) && attemptsRaw >= 0
    ? (attemptsRaw === 0 ? 1 : attemptsRaw)
    : DEFAULT_ATOMIC_WRITE_RETRIES;
  const baseDelayRaw = options.baseDelayMs;
  const baseDelayMs = Number.isFinite(baseDelayRaw) && baseDelayRaw >= 0 ? baseDelayRaw : DEFAULT_ATOMIC_WRITE_BASE_DELAY_MS;
  const maxDelayRaw = options.maxDelayMs;
  const maxDelayMs = Number.isFinite(maxDelayRaw) && maxDelayRaw >= 0 ? maxDelayRaw : Math.max(baseDelayMs * 8, baseDelayMs);

  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = createTempSiblingPath(target, dir);
  const writeOpts = { encoding };
  if (options.mode !== undefined) writeOpts.mode = options.mode;

  let renamed = false;
  try {
    writeFn(tmpPath, content, writeOpts);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        renameFn(tmpPath, target);
        renamed = true;
        return target;
      } catch (error) {
        const retryable = platform === "win32"
          && error
          && (error.code === "EPERM" || error.code === "EBUSY" || error.code === "EACCES");
        if (!retryable || attempt >= maxAttempts) throw error;
        const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** (attempt - 1)));
        if (delay > 0) sleepFn(delay);
      }
    }
  } finally {
    if (!renamed) {
      try {
        unlinkFn(tmpPath);
      } catch {}
    }
  }
  return target;
}

function isWindowsReservedDeviceName(segment) {
  const dotIndex = segment.indexOf(".");
  const base = (dotIndex === -1 ? segment : segment.slice(0, dotIndex)).trimEnd().toUpperCase();
  return WINDOWS_RESERVED_DEVICE_NAMES.has(base);
}

export function validateSafePathSegment(segment) {
  if (typeof segment !== "string" || segment.length === 0) {
    return { ok: false, reason: "INVALID_SEGMENT", value: null };
  }
  if (segment.includes("\0")) return { ok: false, reason: "NUL_BYTE", value: null };
  if (/[\x00-\x1f\x7f]/.test(segment)) return { ok: false, reason: "CONTROL_CHAR", value: null };
  if (segment.includes(":")) return { ok: false, reason: "COLON_ADS", value: null };
  if (segment.includes("/") || segment.includes("\\")) return { ok: false, reason: "PATH_SEPARATOR", value: null };
  if (segment === "." || segment === "..") return { ok: false, reason: "PATH_TRAVERSAL", value: null };
  if (/[. ]$/.test(segment)) return { ok: false, reason: "TRAILING_DOT_OR_SPACE", value: null };
  if (isWindowsReservedDeviceName(segment)) return { ok: false, reason: "RESERVED_DEVICE_NAME", value: null };
  return { ok: true, reason: null, value: segment };
}

export function validateSafeRelativePath(relPath) {
  if (typeof relPath !== "string" || relPath.length === 0) {
    return { ok: false, reason: "INVALID_PATH", value: null };
  }
  if (relPath.includes("\0")) return { ok: false, reason: "NUL_BYTE", value: null };
  if (/[\x00-\x1f\x7f]/.test(relPath)) return { ok: false, reason: "CONTROL_CHAR", value: null };
  if (
    path.posix.isAbsolute(relPath)
    || path.win32.isAbsolute(relPath)
    || relPath.startsWith("/")
    || relPath.startsWith("\\")
    || /^[A-Za-z]:/.test(relPath)
    || /^[\\/]{2}/.test(relPath)
  ) {
    return { ok: false, reason: "ABSOLUTE_PATH", value: null };
  }
  if (relPath.includes(":")) return { ok: false, reason: "COLON_ADS", value: null };
  const normalized = relPath.replace(/\\/g, "/");
  for (const segment of normalized.split("/")) {
    if (segment === "") return { ok: false, reason: "EMPTY_SEGMENT", value: null };
    const verdict = validateSafePathSegment(segment);
    if (!verdict.ok) return { ok: false, reason: verdict.reason, value: null };
  }
  return { ok: true, reason: null, value: normalized };
}

export function validateSafeSlug(slug) {
  if (typeof slug !== "string" || slug.length === 0) {
    return { ok: false, reason: "INVALID_SLUG", value: null };
  }
  if (slug.includes("\0")) return { ok: false, reason: "NUL_BYTE", value: null };
  if (/[\x00-\x1f\x7f]/.test(slug)) return { ok: false, reason: "CONTROL_CHAR", value: null };
  if (slug === "." || slug === ".." || slug.includes("..")) return { ok: false, reason: "PATH_TRAVERSAL", value: null };
  if (slug.includes("/") || slug.includes("\\")) return { ok: false, reason: "PATH_SEPARATOR", value: null };
  if (slug.includes(":")) return { ok: false, reason: "COLON_ADS", value: null };
  if (/[. ]$/.test(slug)) return { ok: false, reason: "TRAILING_DOT_OR_SPACE", value: null };
  const segmentVerdict = validateSafePathSegment(slug);
  if (!segmentVerdict.ok) return segmentVerdict;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(slug)) {
    return { ok: false, reason: "INVALID_SLUG", value: null };
  }
  return { ok: true, reason: null, value: slug };
}

function samePath(left, right) {
  const a = path.resolve(left);
  const b = path.resolve(right);
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function resolveGitMetadata(repoRoot) {
  const startRoot = path.resolve(repoRoot);
  let current = startRoot;
  let dotGit = null;
  let stat = null;
  let gitRoot = null;
  while (true) {
    const candidate = path.join(current, ".git");
    try {
      const candidateStat = fs.lstatSync(candidate);
      dotGit = candidate;
      stat = candidateStat;
      gitRoot = current;
      break;
    } catch {}
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  if (!stat || !dotGit || !gitRoot) {
    return { ok: false, reason: "NOT_A_GIT_REPOSITORY", root: startRoot, gitDir: null, commonDir: null, worktreeGitDirs: [] };
  }
  if (stat.isSymbolicLink()) return { ok: false, reason: "INVALID_GIT_ENTRY", root: startRoot, gitDir: null, commonDir: null, worktreeGitDirs: [] };

  let gitDir = null;
  let commonDir = null;
  if (stat.isDirectory()) {
    gitDir = dotGit;
    commonDir = dotGit;
  } else if (stat.isFile()) {
    let content = "";
    try {
      content = fs.readFileSync(dotGit, "utf8");
    } catch {
      content = "";
    }
    const match = /^gitdir:\s*(.+?)\s*$/mi.exec(content);
    if (!match) return { ok: false, reason: "INVALID_GITDIR_FILE", root: startRoot, gitDir: null, commonDir: null, worktreeGitDirs: [] };
    let target = match[1].trim();
    if ((target.startsWith("\"") && target.endsWith("\"")) || (target.startsWith("'") && target.endsWith("'"))) {
      target = target.slice(1, -1);
    }
    gitDir = path.resolve(gitRoot, target);
    let commonContent = "";
    try {
      commonContent = fs.readFileSync(path.join(gitDir, "commondir"), "utf8");
    } catch {
      commonContent = "";
    }
    commonDir = commonContent.trim() ? path.resolve(gitDir, commonContent.trim()) : gitDir;
  } else {
    return { ok: false, reason: "INVALID_GIT_ENTRY", root: startRoot, gitDir: null, commonDir: null, worktreeGitDirs: [] };
  }

  const resolvedGitDir = path.resolve(gitDir);
  const resolvedCommonDir = path.resolve(commonDir);
  const worktreeGitDirs = [];
  const worktreesDir = path.join(resolvedCommonDir, "worktrees");
  try {
    for (const entry of fs.readdirSync(worktreesDir, { withFileTypes: true })) {
      if (entry.isDirectory()) worktreeGitDirs.push(path.resolve(worktreesDir, entry.name));
    }
  } catch {}
  if (!samePath(resolvedGitDir, resolvedCommonDir) && !worktreeGitDirs.some((entry) => samePath(entry, resolvedGitDir))) {
    worktreeGitDirs.push(resolvedGitDir);
  }
  worktreeGitDirs.sort();
  return {
    ok: true,
    reason: null,
    root: gitRoot,
    gitDir: resolvedGitDir,
    commonDir: resolvedCommonDir,
    worktreeGitDirs,
  };
}

function defaultIsGitProcessRunning(platform = process.platform) {
  try {
    if (platform === "win32") {
      const res = spawnSync("tasklist", ["/FI", "IMAGENAME eq git.exe", "/FO", "CSV", "/NH"], {
        encoding: "utf8",
        timeout: 4000,
        shell: false,
        windowsHide: true,
        maxBuffer: PROCESS_PROBE_MAX_BUFFER,
      });
      if (!res || res.error || res.status !== 0) return false;
      return /"git\.exe"/i.test(String(res.stdout || ""));
    }
    const res = spawnSync("pgrep", ["-x", "git"], {
      encoding: "utf8",
      timeout: 4000,
      shell: false,
      windowsHide: true,
      maxBuffer: PROCESS_PROBE_MAX_BUFFER,
    });
    if (!res || res.error) return false;
    return res.status === 0 && String(res.stdout || "").trim().length > 0;
  } catch {
    return false;
  }
}

function isInsideRoot(target, root) {
  const rel = path.relative(root, target);
  if (!rel) return true;
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !rel.startsWith("../") && !path.isAbsolute(rel);
}

function redactLockPath(target, repoRoot, commonDir, { isDir = false } = {}) {
  const abs = path.resolve(target);
  if (samePath(abs, repoRoot)) return REPO_ROOT_PLACEHOLDER;
  if (samePath(abs, commonDir)) return GIT_DIR_PLACEHOLDER;
  if (isInsideRoot(abs, repoRoot)) {
    return `${REPO_ROOT_PLACEHOLDER}/${path.relative(repoRoot, abs).split(path.sep).join("/")}`;
  }
  if (isInsideRoot(abs, commonDir)) {
    return `${GIT_DIR_PLACEHOLDER}/${path.relative(commonDir, abs).split(path.sep).join("/")}`;
  }
  return isDir ? PATH_PLACEHOLDER : `${PATH_PLACEHOLDER}/${path.basename(abs)}`;
}

const COMMON_LOCK_FILES = ["index.lock", "config.lock", "HEAD.lock", "shallow.lock", "packed-refs.lock"];
const WORKTREE_LOCK_FILES = ["index.lock", "HEAD.lock"];

export function detectGitLockFiles(repoRoot, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const redactPaths = options.redactPaths === true;
  const nowRaw = options._nowMs ?? options.nowMs;
  const nowMs = Number.isFinite(nowRaw) ? Number(nowRaw) : Date.now();
  const staleAgeRaw = options.staleAgeMs ?? options.maxStaleMs;
  const staleAgeMs = Number.isFinite(staleAgeRaw) && Number(staleAgeRaw) >= 0 ? Number(staleAgeRaw) : DEFAULT_STALE_LOCK_AGE_MS;
  const processCheck = typeof options._isGitProcessRunning === "function"
    ? options._isGitProcessRunning
    : typeof options.isGitProcessRunning === "function"
      ? options.isGitProcessRunning
      : () => defaultIsGitProcessRunning(process.platform);

  const meta = resolveGitMetadata(repoRoot);
  if (!meta.ok) {
    return {
      ok: false,
      reason: meta.reason,
      repoRoot: redactPaths ? REPO_ROOT_PLACEHOLDER : meta.root,
      gitDir: null,
      commonDir: null,
      worktreeGitDirs: [],
      locks: [],
      activeLocks: [],
      staleLocks: [],
      hasLocks: false,
      hasActiveLocks: false,
      hasStaleLocks: false,
      activeCount: 0,
      staleCount: 0,
      gitProcessRunning: false,
      staleAgeMs,
      nowMs,
    };
  }

  const candidates = [];
  for (const file of COMMON_LOCK_FILES) {
    candidates.push({
      absPath: path.join(meta.commonDir, file),
      kind: file,
      scope: "common",
      worktree: null,
    });
  }
  for (const wtDir of meta.worktreeGitDirs) {
    const worktreeName = path.basename(wtDir);
    for (const file of WORKTREE_LOCK_FILES) {
      candidates.push({
        absPath: path.join(wtDir, file),
        kind: file,
        scope: "worktree",
        worktree: worktreeName,
      });
    }
  }
  const seen = new Set();
  const uniqueCandidates = [];
  for (const candidate of candidates) {
    const key = process.platform === "win32" ? path.resolve(candidate.absPath).toLowerCase() : path.resolve(candidate.absPath);
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueCandidates.push(candidate);
  }
  uniqueCandidates.sort((a, b) => (a.absPath < b.absPath ? -1 : a.absPath > b.absPath ? 1 : 0));

  const existingCandidates = [];
  for (const candidate of uniqueCandidates) {
    let stat = null;
    try {
      stat = fs.lstatSync(candidate.absPath);
    } catch {
      stat = null;
    }
    if (!stat || !stat.isFile() || stat.isSymbolicLink()) continue;
    existingCandidates.push({ candidate, stat });
  }

  let gitProcessRunning = false;
  if (existingCandidates.length > 0) {
    try {
      gitProcessRunning = Boolean(processCheck());
    } catch {
      gitProcessRunning = false;
    }
  }

  const locks = [];
  for (const { candidate, stat } of existingCandidates) {
    const ageMs = Math.max(0, Math.round(nowMs - stat.mtimeMs));
    const stale = !gitProcessRunning && ageMs >= staleAgeMs;
    const displayPath = redactPaths ? redactLockPath(candidate.absPath, meta.root, meta.commonDir) : candidate.absPath;
    const insideCommon = isInsideRoot(candidate.absPath, meta.commonDir);
    const relativePath = redactPaths && !insideCommon
      ? `${PATH_PLACEHOLDER}/${candidate.kind}`
      : path.relative(meta.commonDir, candidate.absPath).split(path.sep).join("/");
    const worktree = redactPaths && candidate.scope === "worktree" && !insideCommon
      ? WORKTREE_PLACEHOLDER
      : candidate.worktree;
    const entry = {
      path: displayPath,
      lockPath: displayPath,
      relativePath,
      kind: candidate.kind,
      file: candidate.kind,
      scope: candidate.scope,
      worktree,
      mtimeMs: stat.mtimeMs,
      ageMs,
      liveGitProcess: gitProcessRunning,
      active: !stale,
      stale,
      classification: stale ? "stale" : "active",
      status: stale ? "stale" : "active",
      reason: stale ? "stale-lock" : gitProcessRunning ? "live-git-process" : "recent-lock",
    };
    locks.push(entry);
  }
  locks.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const staleLocks = locks.filter((entry) => entry.stale);
  const activeLocks = locks.filter((entry) => !entry.stale);
  const displayDir = (target) => (redactPaths ? redactLockPath(target, meta.root, meta.commonDir, { isDir: true }) : target);
  return {
    ok: true,
    reason: null,
    repoRoot: redactPaths ? REPO_ROOT_PLACEHOLDER : meta.root,
    gitDir: displayDir(meta.gitDir),
    commonDir: displayDir(meta.commonDir),
    worktreeGitDirs: meta.worktreeGitDirs.map(displayDir),
    locks,
    activeLocks,
    staleLocks,
    hasLocks: locks.length > 0,
    hasActiveLocks: activeLocks.length > 0,
    hasStaleLocks: staleLocks.length > 0,
    activeCount: activeLocks.length,
    staleCount: staleLocks.length,
    gitProcessRunning,
    staleAgeMs,
    nowMs,
  };
}

function positiveNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function countMetric(value) {
  if (Array.isArray(value)) return value.length;
  return positiveNumber(value);
}

function collectDirtyReasons(wt) {
  const reasons = [];
  if (
    countMetric(wt.dirtyTracked) > 0
    || countMetric(wt.modified) > 0
    || countMetric(wt.staged) > 0
    || countMetric(wt.dirty) > 0
  ) {
    reasons.push("dirty-tracked");
  }
  if (countMetric(wt.untracked) > 0 || countMetric(wt.untrackedFiles) > 0) reasons.push("untracked-files");
  if (Array.isArray(wt.dirtyFiles) && wt.dirtyFiles.length > 0) reasons.push("dirty-files");
  if (Array.isArray(wt.statusLines) && wt.statusLines.length > 0) reasons.push("status-changes");
  if (countMetric(wt.changed) > 0) reasons.push("changed-files");
  if (wt.isDirty === true || wt.clean === false) reasons.push("uncommitted-changes");
  return reasons;
}

function collectAheadReasons(wt) {
  const reasons = [];
  const keys = [
    "ahead",
    "aheadCount",
    "aheadOfUpstream",
    "aheadOfBase",
    "unpushed",
    "unpushedCommits",
    "uniqueCommits",
    "commitsAhead",
    "baseAhead",
    "upstreamAhead",
  ];
  for (const key of keys) {
    const value = wt[key];
    if (typeof value === "boolean") {
      if (value) reasons.push("unpushed-commits");
    } else if (countMetric(value) > 0) {
      reasons.push("unpushed-commits");
    }
  }
  if (wt.hasUnpushedCommits === true || wt.hasUnpushed === true) reasons.push("unpushed-commits");
  return reasons;
}

export function classifyWorktreeSafety(wt) {
  if (!wt || typeof wt !== "object") {
    return {
      category: "active-worktree",
      removable: false,
      prunable: false,
      safeToRemove: false,
      dirty: false,
      ahead: false,
      reasons: ["invalid-worktree"],
      action: "keep",
      preserve: true,
    };
  }
  const dirtyReasons = collectDirtyReasons(wt);
  const aheadReasons = collectAheadReasons(wt);
  const dirty = dirtyReasons.length > 0;
  const ahead = aheadReasons.length > 0;
  if (dirty || ahead) {
    const reasons = [...new Set([...dirtyReasons, ...aheadReasons])];
    return {
      ...wt,
      category: "dirty-worktree",
      removable: false,
      prunable: false,
      safeToRemove: false,
      dirty,
      ahead,
      reasons,
      action: "keep",
      preserve: true,
    };
  }
  const isMain = wt.main === true;
  const isBare = wt.bare === true;
  const locked = wt.locked === true || (typeof wt.locked === "string" && wt.locked.trim().length > 0);
  const missing = wt.missingPath === true || wt.missing === true;
  const prunable = wt.prunable === true || (missing && !locked && !isMain && !isBare);
  if (locked || isMain || isBare) {
    return {
      ...wt,
      category: "active-worktree",
      removable: false,
      prunable: false,
      safeToRemove: false,
      dirty: false,
      ahead: false,
      reasons: [locked ? "locked-worktree" : isBare ? "bare-worktree" : "main-worktree"],
      action: "keep",
      preserve: true,
    };
  }
  const merged = wt.merged === true
    || wt.superseded === true
    || (wt.uniqueCommits === 0 && wt.merged !== false && wt.superseded !== false);
  if (prunable || merged) {
    return {
      ...wt,
      category: "stale-worktree",
      removable: true,
      prunable: Boolean(prunable),
      safeToRemove: true,
      dirty: false,
      ahead: false,
      reasons: [],
      action: "prune-candidate",
      preserve: false,
    };
  }
  return {
    ...wt,
    category: "active-worktree",
    removable: false,
    prunable: false,
    safeToRemove: false,
    dirty: false,
    ahead: false,
    reasons: ["not-merged"],
    action: "keep",
    preserve: true,
  };
}
