#!/usr/bin/env node
// Shared filesystem, git process, lock-file, and path-containment safety helpers.
// Uses Node.js built-ins only and deliberately avoids importing harness-config.mjs
// so tools can adopt it without creating circular module dependencies.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";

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

export const BUILD_STAMP_REL = ".cache/build-stamp.json";
export const BUILD_STAMP_SCHEMA_VERSION = 1;
export const BUILD_HASH_STREAM_THRESHOLD_BYTES = 4 * 1024 * 1024;
export const BUILD_HASH_STREAM_CHUNK_BYTES = 1024 * 1024;
export const DEFAULT_BUILD_EXCLUDE_PATTERNS = Object.freeze([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "Cargo.lock",
  "composer.lock",
  "poetry.lock",
  "Gemfile.lock",
  "go.sum",
  "*.tsbuildinfo",
  "dist/**",
  "build/**",
  "out/**",
  "target/**",
  ".cache/**",
  "node_modules/**",
  "coverage/**",
  "generated/**",
]);
export const BUILD_STAMP_EXCLUDE_PATTERNS = DEFAULT_BUILD_EXCLUDE_PATTERNS;

function buildStampError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function normalizeGitText(value) {
  if (typeof value === "string") return value;
  if (Buffer.isBuffer(value)) return value.toString("utf8");
  return value === undefined || value === null ? "" : String(value);
}

function runStampGit(args, cwd, options = {}) {
  const runOpts = {
    cwd,
    env: cleanGitEnv(),
    maxBuffer: options.maxBuffer ?? DEFAULT_GIT_MAX_BUFFER,
    encoding: options.encoding || "utf8",
  };
  if (typeof options.gitRunner === "function") {
    let result;
    try {
      result = options.gitRunner(args, runOpts);
    } catch (error) {
      return { status: null, stdout: "", stderr: "", error };
    }
    if (result && typeof result === "object") {
      return {
        status: result.status,
        stdout: result.stdout,
        stderr: result.stderr,
        error: result.error || null,
      };
    }
    if (typeof result === "string") return { status: 0, stdout: result, stderr: "", error: null };
    if (Buffer.isBuffer(result)) return { status: 0, stdout: result.toString("utf8"), stderr: "", error: null };
    return { status: 1, stdout: "", stderr: "", error: new Error("gitRunner returned no result") };
  }
  return runGitSync(args, runOpts);
}

function globSegmentToRegExp(segment) {
  let out = "^";
  for (const ch of segment) {
    if (ch === "*") out += ".*";
    else if (ch === "?") out += ".";
    else out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  out += "$";
  return new RegExp(out);
}

function matchGlobParts(patternParts, pathParts, pi = 0, si = 0) {
  if (pi === patternParts.length) return si === pathParts.length;
  const part = patternParts[pi];
  if (part === "**") {
    for (let next = si; next <= pathParts.length; next++) {
      if (matchGlobParts(patternParts, pathParts, pi + 1, next)) return true;
    }
    return false;
  }
  if (si >= pathParts.length) return false;
  if (!globSegmentToRegExp(part).test(pathParts[si])) return false;
  return matchGlobParts(patternParts, pathParts, pi + 1, si + 1);
}

function normalizeExcludePattern(pattern) {
  return String(pattern || "").trim().replace(/\\/g, "/").replace(/^\.\//, "");
}

function matchesBuildExcludePattern(relPath, rawPattern) {
  const pattern = normalizeExcludePattern(rawPattern);
  if (!pattern) return false;
  const normalizedRel = relPath.replace(/\\/g, "/");
  if (!pattern.includes("/")) {
    const segments = normalizedRel.split("/");
    const base = segments[segments.length - 1];
    return globSegmentToRegExp(pattern).test(base);
  }
  if (matchGlobParts(pattern.split("/"), normalizedRel.split("/"))) return true;
  if (matchGlobParts(`**/${pattern}`.split("/"), normalizedRel.split("/"))) return true;
  return false;
}

function resolveStampExcludePatterns(excludePatterns) {
  const extra = Array.isArray(excludePatterns)
    ? excludePatterns
    : (typeof excludePatterns === "string" ? [excludePatterns] : []);
  const merged = [];
  const seen = new Set();
  for (const raw of [...DEFAULT_BUILD_EXCLUDE_PATTERNS, ...extra]) {
    const pattern = normalizeExcludePattern(raw);
    if (!pattern || seen.has(pattern)) continue;
    seen.add(pattern);
    merged.push(pattern);
  }
  return merged;
}

export function listTrackedInputFiles(repoRoot, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const root = path.resolve(repoRoot || process.cwd());
  const result = runStampGit(
    ["-c", "core.quotepath=false", "ls-files", "-z"],
    root,
    options,
  );
  if (!result || result.error || result.status !== 0) {
    const detail = result && result.error && result.error.message
      ? result.error.message
      : `git ls-files exited with status ${result && result.status}`;
    throw buildStampError("GIT_LS_FILES_FAILED", `Unable to list tracked files: ${detail}`);
  }
  const raw = normalizeGitText(result.stdout);
  const patterns = resolveStampExcludePatterns(options.excludePatterns);
  const files = [];
  const seen = new Set();
  for (const entry of raw.split("\0")) {
    if (!entry) continue;
    const verdict = validateSafeRelativePath(entry);
    if (!verdict.ok) {
      throw buildStampError(
        "UNSAFE_TRACKED_PATH",
        `Refused unsafe tracked path (${verdict.reason}): ${JSON.stringify(entry.slice(0, 120))}`,
      );
    }
    const rel = verdict.value;
    if (rel === BUILD_STAMP_REL) continue;
    if (patterns.some((pattern) => matchesBuildExcludePattern(rel, pattern))) continue;
    if (seen.has(rel)) continue;
    seen.add(rel);
    files.push(rel);
  }
  files.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  return files;
}

function listTrackedGitlinkOids(repoRoot, options = {}) {
  const result = runStampGit(
    ["-c", "core.quotepath=false", "ls-files", "--stage", "-z"],
    repoRoot,
    options,
  );
  if (!result || result.error || result.status !== 0) {
    const detail = result && result.error && result.error.message
      ? result.error.message
      : `git ls-files --stage exited with status ${result && result.status}`;
    throw buildStampError("GIT_LS_FILES_FAILED", `Unable to list tracked gitlinks: ${detail}`);
  }
  const gitlinks = new Map();
  for (const entry of normalizeGitText(result.stdout).split("\0")) {
    if (!entry) continue;
    const tabIndex = entry.indexOf("\t");
    if (tabIndex === -1) continue;
    const meta = entry.slice(0, tabIndex).trim().split(/\s+/);
    if (meta.length < 2 || meta[0] !== "160000") continue;
    const verdict = validateSafeRelativePath(entry.slice(tabIndex + 1));
    if (!verdict.ok) continue;
    gitlinks.set(verdict.value, meta[1]);
  }
  return gitlinks;
}

function hashFileContentInto(hasher, absPath, chunkBytes = BUILD_HASH_STREAM_CHUNK_BYTES) {
  const fd = fs.openSync(absPath, "r");
  try {
    const chunkSize = Number.isFinite(chunkBytes) && chunkBytes > 0 ? Math.floor(chunkBytes) : BUILD_HASH_STREAM_CHUNK_BYTES;
    const buffer = Buffer.allocUnsafe(chunkSize);
    let totalBytes = 0;
    while (true) {
      const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (bytesRead <= 0) break;
      hasher.update(buffer.subarray(0, bytesRead));
      totalBytes += bytesRead;
    }
    return totalBytes;
  } finally {
    fs.closeSync(fd);
  }
}

export function computeInputTreeHash(repoRoot, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const root = path.resolve(repoRoot || process.cwd());
  const files = listTrackedInputFiles(root, options);
  const gitlinkOids = listTrackedGitlinkOids(root, options);
  const hash = createHash("sha256");
  for (const rel of files) {
    const fullPath = path.join(root, ...rel.split("/"));
    const gitlinkOid = gitlinkOids.get(rel);
    if (gitlinkOid) {
      const oidContent = Buffer.from(gitlinkOid, "utf8");
      hash.update(Buffer.from(`ENTRY\0${rel}\0gitlink\0${oidContent.length}\0`, "utf8"));
      hash.update(oidContent);
      hash.update(Buffer.from([0]));
      continue;
    }
    let kind = "missing";
    let content = Buffer.alloc(0);
    let streamHash = false;
    let contentLength = 0;
    try {
      const stat = fs.lstatSync(fullPath);
      if (stat.isSymbolicLink()) {
        kind = "symlink";
        content = Buffer.from(fs.readlinkSync(fullPath), "utf8");
        contentLength = content.length;
      } else if (stat.isFile()) {
        kind = "file";
        contentLength = stat.size;
        if (stat.size > BUILD_HASH_STREAM_THRESHOLD_BYTES) {
          streamHash = true;
        } else {
          content = fs.readFileSync(fullPath);
          contentLength = content.length;
        }
      } else if (stat.isDirectory()) {
        kind = "directory";
      }
    } catch (error) {
      if (error && error.code === "ENOENT") {
        kind = "missing";
      } else {
        throw buildStampError(
          "INPUT_READ_FAILED",
          `Unable to read tracked input "${rel}": ${error && error.code ? error.code : String(error)}`,
        );
      }
    }
    hash.update(Buffer.from(`ENTRY\0${rel}\0${kind}\0${contentLength}\0`, "utf8"));
    if (streamHash) {
      try {
        let bytesRead = 0;
        const fd = fs.openSync(fullPath, "r");
        try {
          const buffer = Buffer.allocUnsafe(BUILD_HASH_STREAM_CHUNK_BYTES);
          while (true) {
            const count = fs.readSync(fd, buffer, 0, buffer.length, null);
            if (count <= 0) break;
            hash.update(buffer.subarray(0, count));
            bytesRead += count;
          }
        } finally {
          fs.closeSync(fd);
        }
        if (bytesRead > 0) hash.update(Buffer.from([0]));
      } catch (error) {
        throw buildStampError(
          "INPUT_READ_FAILED",
          `Unable to read tracked input "${rel}": ${error && error.code ? error.code : String(error)}`,
        );
      }
    } else if (content.length > 0) {
      hash.update(content);
      hash.update(Buffer.from([0]));
    }
  }
  const statusResult = runStampGit(
    ["-c", "core.quotepath=false", "status", "--porcelain", "--untracked-files=no"],
    root,
    options,
  );
  if (!statusResult || statusResult.error || statusResult.status !== 0) {
    const detail = statusResult && statusResult.error && statusResult.error.message
      ? statusResult.error.message
      : `git status exited with status ${statusResult && statusResult.status}`;
    throw buildStampError("GIT_STATUS_FAILED", `Unable to read tracked working-tree status: ${detail}`);
  }
  const dirty = normalizeGitText(statusResult.stdout).trim().length > 0;
  return {
    inputTreeHash: hash.digest("hex"),
    dirty,
    fileCount: files.length,
    files,
  };
}

function resolveContainedFileTarget(repoRoot, targetPath, { label = "path", requireExisting = false } = {}) {
  const fail = (code, message, extra = {}) => ({ ok: false, code, message, abs: null, rel: null, ...extra });
  if (typeof targetPath !== "string" || !targetPath.trim()) {
    return fail("INVALID_PATH", `${label} must be a non-empty path.`);
  }
  if (targetPath.includes("\0") || /[\x00-\x1f\x7f]/.test(targetPath)) {
    return fail("INVALID_PATH", `${label} contains invalid control characters.`);
  }
  const root = path.resolve(repoRoot || process.cwd());
  let rootReal;
  try {
    rootReal = fs.realpathSync(root);
  } catch {
    return fail("INVALID_REPO_ROOT", `Unable to resolve repository root for ${label}.`);
  }
  const abs = path.isAbsolute(targetPath) ? path.resolve(targetPath) : path.resolve(root, targetPath);
  if (!isInsideRoot(abs, root)) {
    return fail("OUTSIDE_REPO", `${label} must stay inside the repository.`, { abs });
  }
  if (abs === root) {
    return fail("NOT_REGULAR_FILE", `${label} must point to a regular file inside the repository.`, { abs });
  }
  const relRaw = path.relative(root, abs);
  const rel = relRaw.split(path.sep).join("/");
  const segments = relRaw.split(path.sep).filter(Boolean);
  let cursor = root;
  let lastExistingDir = root;
  let exists = false;
  for (let index = 0; index < segments.length; index++) {
    cursor = path.join(cursor, segments[index]);
    let stat;
    try {
      stat = fs.lstatSync(cursor);
    } catch (error) {
      if (error && error.code === "ENOENT") {
        if (requireExisting) {
          return fail("NOT_FOUND", `${label} does not exist.`, { abs, rel });
        }
        break;
      }
      return fail(
        "INSPECT_FAILED",
        `${label} could not be inspected (${error && error.code ? error.code : "error"}).`,
        { abs, rel },
      );
    }
    if (stat.isSymbolicLink()) {
      return fail("SYMLINK_REFUSED", `${label} refuses symbolic links.`, { abs, rel });
    }
    const isLast = index === segments.length - 1;
    if (isLast) {
      if (!stat.isFile()) {
        return fail("NOT_REGULAR_FILE", `${label} must be a regular file.`, { abs, rel });
      }
      exists = true;
    } else {
      if (!stat.isDirectory()) {
        return fail("NOT_DIRECTORY", `${label} has a non-directory ancestor.`, { abs, rel });
      }
      lastExistingDir = cursor;
    }
  }
  if (requireExisting && !exists) {
    return fail("NOT_FOUND", `${label} does not exist.`, { abs, rel });
  }
  try {
    const ancestorReal = fs.realpathSync(lastExistingDir);
    if (!isInsideRoot(ancestorReal, rootReal)) {
      return fail("REALPATH_ESCAPE", `${label} escapes the repository root.`, { abs, rel });
    }
  } catch {
    return fail("INSPECT_FAILED", `${label} ancestor could not be resolved.`, { abs, rel });
  }
  if (exists) {
    try {
      const real = fs.realpathSync(abs);
      if (!isInsideRoot(real, rootReal)) {
        return fail("REALPATH_ESCAPE", `${label} escapes the repository root.`, { abs, rel });
      }
    } catch {
      return fail("INSPECT_FAILED", `${label} could not be resolved.`, { abs, rel });
    }
  }
  return { ok: true, code: null, message: null, abs, rel, root, rootReal, exists };
}

function fileSha256(absPath) {
  const stat = fs.lstatSync(absPath);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw buildStampError("NOT_REGULAR_FILE", "Expected a regular file.");
  }
  const hasher = createHash("sha256");
  if (stat.size > BUILD_HASH_STREAM_THRESHOLD_BYTES) {
    hashFileContentInto(hasher, absPath);
  } else {
    hasher.update(fs.readFileSync(absPath));
  }
  return {
    sha256: hasher.digest("hex"),
    size: stat.size,
    mtimeMs: stat.mtimeMs,
  };
}

export function writeBuildStamp({
  repoRoot,
  artifactPath,
  stampPath = BUILD_STAMP_REL,
  excludePatterns,
} = {}) {
  const root = path.resolve(repoRoot || process.cwd());
  const artifact = resolveContainedFileTarget(root, artifactPath, { label: "artifact", requireExisting: true });
  if (!artifact.ok) {
    throw buildStampError(
      artifact.code === "NOT_FOUND" ? "ARTIFACT_MISSING" : `ARTIFACT_${artifact.code || "INVALID"}`,
      `Refused build stamp artifact: ${artifact.message}`,
    );
  }
  const stamp = resolveContainedFileTarget(root, stampPath, { label: "stamp", requireExisting: false });
  if (!stamp.ok) {
    throw buildStampError(`STAMP_${stamp.code || "INVALID"}`, `Refused build stamp path: ${stamp.message}`);
  }
  if (samePath(artifact.abs, stamp.abs)) {
    throw buildStampError("STAMP_CONFLICT", "Build stamp path must differ from the artifact path.");
  }
  const tree = computeInputTreeHash(root, { excludePatterns });
  let info;
  try {
    info = fileSha256(artifact.abs);
  } catch (error) {
    throw buildStampError(
      error && error.code ? error.code : "ARTIFACT_INVALID",
      `Unable to hash artifact "${artifact.rel}": ${error && error.message ? error.message : String(error)}`,
    );
  }
  const artifacts = {};
  if (stamp.exists) {
    try {
      const existing = JSON.parse(fs.readFileSync(stamp.abs, "utf8").replace(/^\uFEFF/, ""));
      if (
        existing
        && typeof existing === "object"
        && !Array.isArray(existing)
        && existing.schemaVersion === BUILD_STAMP_SCHEMA_VERSION
        && existing.artifacts
        && typeof existing.artifacts === "object"
        && !Array.isArray(existing.artifacts)
      ) {
        for (const [key, value] of Object.entries(existing.artifacts)) {
          if (typeof key === "string" && key && value && typeof value === "object" && !Array.isArray(value)) {
            artifacts[key] = value;
          }
        }
      }
    } catch {}
  }
  const updatedAt = new Date().toISOString();
  artifacts[artifact.rel] = {
    path: artifact.rel,
    sha256: info.sha256,
    size: info.size,
    mtimeMs: info.mtimeMs,
  };
  const stampObject = {
    schemaVersion: BUILD_STAMP_SCHEMA_VERSION,
    inputTreeHash: tree.inputTreeHash,
    dirty: tree.dirty,
    updatedAt,
    artifacts,
  };
  writeFileAtomicSync(stamp.abs, `${JSON.stringify(stampObject, null, 2)}\n`, { encoding: "utf8" });
  return {
    ok: true,
    status: "written",
    artifactPath: artifact.rel,
    stampPath: stamp.rel,
    artifactSha256: info.sha256,
    sha256: info.sha256,
    inputTreeHash: tree.inputTreeHash,
    dirty: tree.dirty,
    size: info.size,
    mtimeMs: info.mtimeMs,
    updatedAt,
    stamp: stampObject,
  };
}

function validateBuildStampObject(parsed, artifactRel) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "stamp root must be a JSON object" };
  }
  if (parsed.schemaVersion !== BUILD_STAMP_SCHEMA_VERSION) {
    return { ok: false, reason: `unsupported schemaVersion ${JSON.stringify(parsed.schemaVersion)} (expected ${BUILD_STAMP_SCHEMA_VERSION})` };
  }
  if (typeof parsed.inputTreeHash !== "string" || !/^[0-9a-f]{64}$/.test(parsed.inputTreeHash)) {
    return { ok: false, reason: "stamp inputTreeHash must be a 64-character lowercase SHA-256 hex digest" };
  }
  if (typeof parsed.dirty !== "boolean") {
    return { ok: false, reason: "stamp dirty must be a boolean" };
  }
  if (typeof parsed.updatedAt !== "string" || !parsed.updatedAt.trim() || !Number.isFinite(Date.parse(parsed.updatedAt))) {
    return { ok: false, reason: "stamp updatedAt must be an ISO timestamp" };
  }
  if (!parsed.artifacts || typeof parsed.artifacts !== "object" || Array.isArray(parsed.artifacts)) {
    return { ok: false, reason: "stamp artifacts must be an object map" };
  }
  const entry = parsed.artifacts[artifactRel];
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return { ok: false, reason: `stamp has no artifact entry for ${artifactRel}` };
  }
  if (typeof entry.path !== "string" || entry.path !== artifactRel) {
    return { ok: false, reason: `stamp artifact path mismatch for ${artifactRel}` };
  }
  if (typeof entry.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
    return { ok: false, reason: "stamp artifact sha256 must be a 64-character lowercase SHA-256 hex digest" };
  }
  if (!Number.isFinite(entry.size) || entry.size < 0) {
    return { ok: false, reason: "stamp artifact size must be a non-negative number" };
  }
  if (!Number.isFinite(entry.mtimeMs) || entry.mtimeMs < 0) {
    return { ok: false, reason: "stamp artifact mtimeMs must be a non-negative number" };
  }
  return { ok: true, reason: null, entry };
}

export function checkFreshArtifact({
  repoRoot,
  artifactPath,
  stampPath = BUILD_STAMP_REL,
  excludePatterns,
  toleranceMs = 0,
  strictMtime = false,
} = {}) {
  const root = path.resolve(repoRoot || process.cwd());
  const tolerance = Number.isFinite(Number(toleranceMs)) && Number(toleranceMs) >= 0 ? Number(toleranceMs) : 0;
  const enforceStrictMtime = strictMtime === true;
  const codes = [];
  const rawArtifactLabel = typeof artifactPath === "string" ? artifactPath : "";
  const result = {
    ok: false,
    fresh: false,
    status: "stale",
    codes,
    artifactPath: rawArtifactLabel,
    inputTreeHash: undefined,
    recordedInputTreeHash: undefined,
    artifactSha256: undefined,
    recordedArtifactSha256: undefined,
    newestSourceMtimeMs: null,
    newestSourcePath: null,
    artifactMtimeMs: null,
    dirty: undefined,
    mtimeDriftOnly: false,
    strictMtime: enforceStrictMtime,
    advisory: null,
    message: "",
  };

  const artifact = resolveContainedFileTarget(root, artifactPath, { label: "artifact", requireExisting: true });
  if (artifact.ok && artifact.rel) result.artifactPath = artifact.rel;
  let artifactInfo = null;
  let artifactDetail = "";
  if (!artifact.ok) {
    codes.push("ARTIFACT_MISSING");
    artifactDetail = artifact.message;
  } else if (!artifact.exists) {
    codes.push("ARTIFACT_MISSING");
    artifactDetail = "artifact does not exist";
  } else {
    try {
      artifactInfo = fileSha256(artifact.abs);
      result.artifactSha256 = artifactInfo.sha256;
      result.artifactMtimeMs = artifactInfo.mtimeMs;
    } catch (error) {
      codes.push("ARTIFACT_MISSING");
      artifactDetail = error && error.message ? error.message : "artifact is unreadable";
    }
  }

  const stampResolved = resolveContainedFileTarget(root, stampPath, { label: "stamp", requireExisting: false });
  let stamp = null;
  let stampDetail = "";
  if (!stampResolved.ok) {
    codes.push("BUILD_STAMP_INVALID");
    stampDetail = stampResolved.message;
  } else if (!stampResolved.exists) {
    codes.push("BUILD_STAMP_MISSING");
    stampDetail = "build stamp does not exist";
  } else {
    try {
      const parsed = JSON.parse(fs.readFileSync(stampResolved.abs, "utf8").replace(/^\uFEFF/, ""));
      const validation = validateBuildStampObject(parsed, result.artifactPath);
      if (!validation.ok) {
        codes.push("BUILD_STAMP_INVALID");
        stampDetail = validation.reason;
      } else {
        stamp = parsed;
        result.recordedInputTreeHash = parsed.inputTreeHash;
        result.recordedArtifactSha256 = validation.entry.sha256;
      }
    } catch (error) {
      codes.push("BUILD_STAMP_INVALID");
      stampDetail = error && error.message ? `malformed JSON: ${error.message}` : "malformed JSON";
    }
  }

  let tree = null;
  try {
    tree = computeInputTreeHash(root, { excludePatterns });
    result.inputTreeHash = tree.inputTreeHash;
    result.dirty = tree.dirty;
    let newestMtime = null;
    let newestPath = null;
    for (const rel of tree.files || []) {
      try {
        const stat = fs.lstatSync(path.join(root, ...rel.split("/")));
        if (newestMtime === null || stat.mtimeMs > newestMtime) {
          newestMtime = stat.mtimeMs;
          newestPath = rel;
        }
      } catch {}
    }
    result.newestSourceMtimeMs = newestMtime;
    result.newestSourcePath = newestPath;
  } catch (error) {
    if (artifactInfo && stamp) {
      codes.push("INPUT_TREE_CHANGED");
      result.message = `Unable to compute input tree hash: ${error && error.message ? error.message : String(error)}`;
    }
  }

  let mtimeDriftOnly = false;
  if (stamp && artifactInfo) {
    const artifactShaMatch = result.recordedArtifactSha256 === artifactInfo.sha256;
    const inputTreeMatch = Boolean(tree) && stamp.inputTreeHash === tree.inputTreeHash;
    if (!artifactShaMatch) codes.push("ARTIFACT_SHA_MISMATCH");
    if (tree && stamp.inputTreeHash !== tree.inputTreeHash) codes.push("INPUT_TREE_CHANGED");
    const sourceNewer = result.newestSourceMtimeMs !== null
      && result.newestSourceMtimeMs > artifactInfo.mtimeMs + tolerance;
    if (sourceNewer) {
      if (artifactShaMatch && inputTreeMatch && !enforceStrictMtime) {
        mtimeDriftOnly = true;
      } else {
        codes.push("SOURCE_NEWER_THAN_ARTIFACT");
      }
    }
  }
  result.mtimeDriftOnly = mtimeDriftOnly;
  if (mtimeDriftOnly) {
    result.advisory = "MTIME_DRIFT_ONLY: tracked source mtime is newer than the artifact, but inputTreeHash and artifact SHA-256 match exactly; treating as fresh (pass strictMtime: true / --strict-mtime to fail closed).";
  }

  const ok = codes.length === 0;
  if (ok) codes.push("FRESH_ARTIFACT_OK");
  result.ok = ok;
  result.fresh = ok;
  if (ok) {
    result.status = "fresh";
    result.message = mtimeDriftOnly
      ? `FRESH_ARTIFACT_OK: ${result.artifactPath} matches the recorded inputTreeHash and artifact SHA-256 exactly; mtime-only drift advisory (checkout/rebase mtime reset): newest tracked source ${result.newestSourcePath || "(unknown)"} is newer than the artifact mtime.`
      : `FRESH_ARTIFACT_OK: ${result.artifactPath} matches the recorded content hash and no tracked source is newer.`;
  } else {
    if (codes.includes("ARTIFACT_MISSING")) result.status = "missing-artifact";
    else if (codes.includes("BUILD_STAMP_MISSING")) result.status = "missing-stamp";
    else if (codes.includes("BUILD_STAMP_INVALID")) result.status = "invalid-stamp";
    else result.status = "stale";
    const details = [];
    if (artifactDetail) details.push(artifactDetail);
    if (stampDetail) details.push(stampDetail);
    if (codes.includes("SOURCE_NEWER_THAN_ARTIFACT") && result.newestSourcePath) {
      details.push(`newest tracked source ${result.newestSourcePath} is newer than the artifact`);
    }
    result.message = `Fresh-artifact verification failed (${codes.join(", ")})${details.length ? `: ${details.join("; ")}` : ""}.`;
  }
  return result;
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
