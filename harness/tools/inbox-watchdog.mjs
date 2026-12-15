#!/usr/bin/env node
// Harness-agnostic, single-instance PID+heartbeat-locked reactive _handoff/inbox/ & health watchdog.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig, cleanGitEnv as harnessCleanGitEnv } from "./harness-config.mjs";
import { spawnSync } from "node:child_process";

// Prefer the shared fs/git safety module; fall back gracefully when an older installed
// scripts/agent copy does not yet ship it alongside this tool.
let fsSafety = null;
try {
  fsSafety = await import("./fs-git-safety.mjs");
} catch {
  fsSafety = null;
}

const GIT_GLOBAL_VALUE_FLAGS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env"]);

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
      env: harnessCleanGitEnv(baseEnv),
      encoding: options.encoding || "utf8",
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
      shell: false,
    });
  } catch (error) {
    return { status: null, signal: null, stdout: "", stderr: "", error };
  }
}

function fallbackValidateSafeSlug(slug) {
  if (typeof slug !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(slug) || slug.includes("..")) {
    return { ok: false, reason: "INVALID_SLUG", value: null };
  }
  if (slug.includes("\0") || /[\x00-\x1f\x7f]/.test(slug) || slug.includes(":") || /[. ]$/.test(slug)) {
    return { ok: false, reason: "INVALID_SLUG", value: null };
  }
  const base = slug.split(".")[0].toUpperCase();
  if (["CON", "PRN", "AUX", "NUL"].includes(base) || /^(?:COM|LPT)[1-9]$/.test(base)) {
    return { ok: false, reason: "RESERVED_DEVICE_NAME", value: null };
  }
  return { ok: true, reason: null, value: slug };
}

function fallbackWriteFileAtomicSync(targetPath, content, opts = {}) {
  const options = typeof opts === "string"
    ? { encoding: opts }
    : (opts && typeof opts === "object" ? opts : {});
  const target = path.resolve(targetPath);
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(target)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`);
  const writeOpts = { encoding: options.encoding === undefined ? "utf8" : options.encoding };
  if (options.mode !== undefined) writeOpts.mode = options.mode;
  let renamed = false;
  try {
    fs.writeFileSync(tmp, content, writeOpts);
    renameSyncWithRetry(tmp, target);
    renamed = true;
    return target;
  } finally {
    if (!renamed) {
      try {
        fs.unlinkSync(tmp);
      } catch {}
    }
  }
}

const runGitSync = typeof fsSafety?.runGitSync === "function" ? fsSafety.runGitSync : fallbackRunGitSync;
const validateSafeSlug = typeof fsSafety?.validateSafeSlug === "function" ? fsSafety.validateSafeSlug : fallbackValidateSafeSlug;
const writeFileAtomicSync = typeof fsSafety?.writeFileAtomicSync === "function"
  ? fsSafety.writeFileAtomicSync
  : fallbackWriteFileAtomicSync;

const DEFAULT_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const STAGING_DIR_NAME = "_staging";
export const DEFAULT_MIN_PACKET_AGE_SEC = 30;
export const DEFAULT_STALE_READY_SEC = 300;
export const DEFAULT_TIMEOUT_SEC = 3600;
export const DEFAULT_STAGING_DRAFT_WARN_SEC = 900;
export const DEFAULT_INBOX_UNREAD_WARN_SEC = 300;
const TEMP_FILE_PATTERNS = [/\.tmp$/i, /\.part$/i, /\.swp$/i, /^~/, /^\.writing$/i];

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === "EPERM");
  }
}

function assertNotSymlink(p) {
  try {
    if (fs.lstatSync(p).isSymbolicLink()) {
      throw new Error(`Refusing to write through symbolic link: ${p}`);
    }
  } catch (err) {
    if (!err || err.code !== "ENOENT") throw err;
  }
}

function sleepSync(ms) {
  const sab = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(sab), 0, 0, Math.max(1, ms));
}

function renameSyncWithRetry(src, dest, retries = 5) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      const retryable = err && (err.code === "EPERM" || err.code === "EBUSY" || err.code === "EACCES");
      if (!retryable || attempt === retries) throw err;
      sleepSync(attempt * 80);
    }
  }
}

function writeJsonAtomically(targetPath, obj) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  assertNotSymlink(targetPath);
  writeFileAtomicSync(targetPath, JSON.stringify(obj), { encoding: "utf8" });
}

function validateSlug(slug, baseDir, label) {
  const verdict = validateSafeSlug(slug);
  if (!verdict.ok) {
    throw new Error(`Invalid packet slug "${slug}". Slug must start with an alphanumeric character and stay inside ${label}.`);
  }
  const resolvedBase = path.resolve(baseDir);
  const packetDir = path.resolve(resolvedBase, slug);
  const rel = path.relative(resolvedBase, packetDir);
  if (!rel || rel === ".." || rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || path.isAbsolute(rel)) {
    throw new Error(`Packet slug "${slug}" resolves outside ${label}.`);
  }
  return packetDir;
}

function resolveMinAgeSec(repoRoot, overrideMinAgeSec) {
  if (overrideMinAgeSec !== undefined && overrideMinAgeSec !== null) {
    const n = Number(overrideMinAgeSec);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`Invalid minAgeSec "${overrideMinAgeSec}". Expected a non-negative number.`);
    }
    return n;
  }
  const cfg = loadHarnessConfig(repoRoot);
  const cfgVal = Number(cfg.minPacketAgeSec);
  return Number.isFinite(cfgVal) && cfgVal >= 0 ? cfgVal : DEFAULT_MIN_PACKET_AGE_SEC;
}

function inspectPacketDir(packetDir) {
  let fileCount = 0;
  let totalBytes = 0;
  let latestMtimeMs = 0;
  let latestBirthtimeMs = 0;
  let promptBytes = 0;
  let hasTempFiles = false;
  let hasSymlink = false;
  let dirBirthtimeMs = 0;

  try {
    const rootStat = fs.lstatSync(packetDir);
    if (rootStat.isSymbolicLink()) {
      return {
        fileCount: 0,
        totalBytes: 0,
        latestMtimeMs: 0,
        latestActivityMs: 0,
        promptBytes: 0,
        hasTempFiles: false,
        hasSymlink: true,
      };
    }
    if (Number.isFinite(rootStat.birthtimeMs) && rootStat.birthtimeMs > 0) {
      dirBirthtimeMs = rootStat.birthtimeMs;
    }
  } catch {
    return {
      fileCount: 0,
      totalBytes: 0,
      latestMtimeMs: 0,
      latestActivityMs: 0,
      promptBytes: 0,
      hasTempFiles: false,
      hasSymlink: false,
    };
  }

  function walk(current) {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      let st;
      try {
        st = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) {
        hasSymlink = true;
        continue;
      }
      if (TEMP_FILE_PATTERNS.some((rx) => rx.test(entry.name))) {
        hasTempFiles = true;
        continue;
      }
      if (st.isDirectory()) {
        if (Number.isFinite(st.birthtimeMs) && st.birthtimeMs > latestBirthtimeMs) {
          latestBirthtimeMs = st.birthtimeMs;
        }
        walk(full);
      } else if (st.isFile()) {
        if (current === packetDir && entry.name === ".ready.json") continue;
        fileCount++;
        totalBytes += st.size;
        if (st.mtimeMs > latestMtimeMs) latestMtimeMs = st.mtimeMs;
        if (Number.isFinite(st.birthtimeMs) && st.birthtimeMs > latestBirthtimeMs) {
          latestBirthtimeMs = st.birthtimeMs;
        }
        if (current === packetDir && entry.name === "PROMPT.md") {
          promptBytes = st.size;
        }
      }
    }
  }

  walk(packetDir);
  const latestActivityMs = Math.round(Math.max(latestMtimeMs, latestBirthtimeMs, dirBirthtimeMs));
  return {
    fileCount,
    totalBytes,
    latestMtimeMs: Math.round(latestMtimeMs),
    latestActivityMs,
    promptBytes,
    hasTempFiles,
    hasSymlink,
  };
}

function readReadyManifest(packetDir) {
  const manifestPath = path.join(packetDir, ".ready.json");
  try {
    const st = fs.lstatSync(manifestPath);
    if (!st.isFile() || st.isSymbolicLink()) return null;
    const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function scanStaging(repoRoot = DEFAULT_REPO_ROOT) {
  const stagingDir = path.join(repoRoot, "_handoff", "inbox", STAGING_DIR_NAME);
  if (!fs.existsSync(stagingDir)) return [];
  const drafts = [];
  for (const entry of fs.readdirSync(stagingDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    const dir = path.join(stagingDir, entry.name);
    const stats = inspectPacketDir(dir);
    if (stats.hasSymlink) continue;
    drafts.push({
      id: entry.name,
      stagingDir: path.relative(repoRoot, dir).replace(/\\/g, "/"),
      hasPrompt: stats.promptBytes > 0,
      bytes: stats.promptBytes,
      totalBytes: stats.totalBytes,
      fileCount: stats.fileCount,
      hasTempFiles: stats.hasTempFiles,
      mtimeMs: stats.latestMtimeMs,
    });
  }
  drafts.sort((a, b) => a.id.localeCompare(b.id));
  return drafts;
}

export function scanInboxDetailed(repoRoot = DEFAULT_REPO_ROOT, { minAgeSec, nowMs } = {}) {
  const effectiveMinAgeSec = resolveMinAgeSec(repoRoot, minAgeSec);
  const inboxDir = path.join(repoRoot, "_handoff", "inbox");
  const staged = scanStaging(repoRoot);
  if (!fs.existsSync(inboxDir)) {
    return { ready: [], settling: [], staged, minAgeSec: effectiveMinAgeSec };
  }

  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const ready = [];
  const settling = [];

  for (const entry of fs.readdirSync(inboxDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    const dir = path.join(inboxDir, entry.name);
    const stats = inspectPacketDir(dir);
    if (stats.hasSymlink || stats.promptBytes === 0) continue;

    const manifest = readReadyManifest(dir);
    const hasExplicitMinAge = manifest && Number.isFinite(Number(manifest.minAgeSec)) && Number(manifest.minAgeSec) >= 0;
    const requiredAgeSec = manifest && manifest.immediate
      ? 0
      : (minAgeSec !== undefined && minAgeSec !== null
        ? effectiveMinAgeSec
        : (hasExplicitMinAge ? Number(manifest.minAgeSec) : effectiveMinAgeSec));
    const requiredAgeMs = Math.max(0, Math.round(requiredAgeSec * 1000));
    const manifestSentAtMs = manifest && Number.isFinite(Number(manifest.sentAtMs)) ? Number(manifest.sentAtMs) : 0;
    const referenceMs = Math.max(stats.latestActivityMs, manifestSentAtMs);
    const ageMs = Math.max(0, now - referenceMs);
    const promptPath = path.join(dir, "PROMPT.md");

    const record = {
      id: entry.name,
      promptPath: path.relative(repoRoot, promptPath).replace(/\\/g, "/"),
      bytes: stats.promptBytes,
      totalBytes: stats.totalBytes,
      fileCount: stats.fileCount,
      mtimeMs: referenceMs,
      ageSec: Number((ageMs / 1000).toFixed(2)),
      source: manifest ? (manifest.source || "cli") : "manual",
    };

    if (stats.hasTempFiles || ageMs < requiredAgeMs) {
      const remainingMs = stats.hasTempFiles ? requiredAgeMs : Math.max(0, requiredAgeMs - ageMs);
      settling.push({
        ...record,
        reason: stats.hasTempFiles ? "temp_files_present" : "settling",
        readyInSec: Math.ceil(remainingMs / 1000),
        readyInMs: remainingMs,
      });
    } else {
      ready.push(record);
    }
  }

  ready.sort((a, b) => a.id.localeCompare(b.id));
  settling.sort((a, b) => a.id.localeCompare(b.id));
  return { ready, settling, staged, minAgeSec: effectiveMinAgeSec };
}

export function scanInbox(repoRoot = DEFAULT_REPO_ROOT, opts = {}) {
  return scanInboxDetailed(repoRoot, opts).ready;
}

function driveFreeGiB(targetPath) {
  try {
    const st = fs.statfsSync(targetPath);
    return Number(((Number(st.bavail) * Number(st.bsize)) / 1024 ** 3).toFixed(2));
  } catch {
    return null;
  }
}

export function inspectWatchLock(repoRoot = DEFAULT_REPO_ROOT, { maxStaleMs = 120000, nowMs } = {}) {
  const lockPath = path.join(repoRoot, ".cache", "inbox-watchdog.lock");
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  try {
    const st = fs.lstatSync(lockPath);
    if (!st.isFile() || st.isSymbolicLink()) {
      return { lockPresent: false, alive: false, pid: null, lockAgeSec: null, heartbeatFresh: false, startedAt: null };
    }
  } catch {
    return { lockPresent: false, alive: false, pid: null, lockAgeSec: null, heartbeatFresh: false, startedAt: null };
  }
  try {
    const existing = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    const pid = Number.isInteger(existing.pid) ? existing.pid : null;
    const beatMs = Number(existing.heartbeatMs) || Date.parse(existing.startedAt || "") || 0;
    const ageMs = beatMs > 0 ? Math.max(0, now - beatMs) : null;
    const heartbeatFresh = maxStaleMs <= 0 || (ageMs !== null && ageMs <= maxStaleMs);
    const alive = Boolean(pid && heartbeatFresh && isPidAlive(pid));
    return {
      lockPresent: true,
      alive,
      pid,
      lockAgeSec: ageMs !== null ? Number((ageMs / 1000).toFixed(2)) : null,
      heartbeatFresh,
      startedAt: typeof existing.startedAt === "string" ? existing.startedAt : null,
    };
  } catch {
    return { lockPresent: true, alive: false, pid: null, lockAgeSec: null, heartbeatFresh: false, startedAt: null };
  }
}

export function collectHealth(repoRoot = DEFAULT_REPO_ROOT, { minSystemFreeGiB, nowMs, freeSpace = driveFreeGiB } = {}) {
  const cfg = loadHarnessConfig(repoRoot);
  const floorGiB = minSystemFreeGiB ?? cfg.minSystemFreeGiB ?? 25.0;
  const sysRoot = process.platform === "win32" ? `${process.env.SystemDrive || "C:"}\\` : "/";
  const systemFreeGiB = freeSpace(sysRoot);
  const repoFreeGiB = freeSpace(repoRoot);
  let headSha = null;
  let trackedDirty = 0;
  try {
    const headResult = runGitSync(["rev-parse", "--short", "HEAD"], { cwd: repoRoot, encoding: "utf8" });
    if (!headResult.error && headResult.status === 0) {
      headSha = String(headResult.stdout || "").trim() || null;
    }
    const statusResult = runGitSync(["status", "--porcelain", "--untracked-files=no"], { cwd: repoRoot, encoding: "utf8" });
    if (!statusResult.error && statusResult.status === 0) {
      trackedDirty = String(statusResult.stdout || "").split(/\r?\n/).filter(Boolean).length;
    }
  } catch {}
  const handoffExists = fs.existsSync(path.join(repoRoot, "_handoff", "HANDOFF.md"));
  const diskLow = (systemFreeGiB !== null && systemFreeGiB < floorGiB)
    || (repoFreeGiB !== null && repoFreeGiB < floorGiB);
  const watcher = inspectWatchLock(repoRoot, { nowMs });
  return { systemFreeGiB, repoFreeGiB, diskLow, headSha, trackedDirty, handoffExists, watcher };
}

function atomicWriteMarkdown(targetPath, content) {
  const parentDir = path.dirname(targetPath);
  assertNotSymlink(parentDir);
  fs.mkdirSync(parentDir, { recursive: true });
  assertNotSymlink(targetPath);
  const normalized = content.replace(/\r\n/g, "\n");
  writeFileAtomicSync(targetPath, normalized.endsWith("\n") ? normalized : `${normalized}\n`, { encoding: "utf8" });
}

export function draftPacketAtomically({ repoRoot = DEFAULT_REPO_ROOT, slug, content }) {
  if (!content || !content.trim()) throw new Error("Packet content cannot be empty.");
  const inboxRoot = path.resolve(repoRoot, "_handoff", "inbox");
  const stagingRoot = path.resolve(inboxRoot, STAGING_DIR_NAME);
  assertNotSymlink(inboxRoot);
  assertNotSymlink(stagingRoot);
  fs.mkdirSync(stagingRoot, { recursive: true });
  const packetDir = validateSlug(slug, stagingRoot, "_handoff/inbox/_staging/");
  const finalPath = path.join(packetDir, "PROMPT.md");
  atomicWriteMarkdown(finalPath, content);
  return {
    id: slug,
    stagingDir: path.relative(repoRoot, packetDir).replace(/\\/g, "/"),
    promptPath: path.relative(repoRoot, finalPath).replace(/\\/g, "/"),
    bytes: fs.statSync(finalPath).size,
  };
}

export function sendStagedPacket({ repoRoot = DEFAULT_REPO_ROOT, slug, immediate = false, minAgeSec } = {}) {
  const effectiveMinAgeSec = immediate ? 0 : resolveMinAgeSec(repoRoot, minAgeSec);
  const inboxRoot = path.resolve(repoRoot, "_handoff", "inbox");
  const stagingRoot = path.resolve(inboxRoot, STAGING_DIR_NAME);
  assertNotSymlink(inboxRoot);
  assertNotSymlink(stagingRoot);
  const srcDir = validateSlug(slug, stagingRoot, "_handoff/inbox/_staging/");
  const destDir = validateSlug(slug, inboxRoot, "_handoff/inbox/");

  if (!fs.existsSync(srcDir)) throw new Error(`Staged packet not found: _handoff/inbox/_staging/${slug}`);
  if (fs.existsSync(destDir)) throw new Error(`Destination packet already exists in inbox: _handoff/inbox/${slug}`);
  assertNotSymlink(srcDir);

  const stats = inspectPacketDir(srcDir);
  if (stats.hasSymlink) throw new Error(`Refusing to send "${slug}": symbolic links found inside staged packet.`);
  if (stats.hasTempFiles) throw new Error(`Refusing to send "${slug}": temporary files still present in staging.`);
  if (stats.promptBytes === 0) throw new Error(`Refusing to send "${slug}": PROMPT.md is missing or empty.`);

  const sentAtMs = Date.now();
  const manifest = {
    id: slug,
    sentAt: new Date(sentAtMs).toISOString(),
    sentAtMs,
    fileCount: stats.fileCount,
    totalBytes: stats.totalBytes,
    minAgeSec: effectiveMinAgeSec,
    immediate: Boolean(immediate),
    source: "inbox-watchdog",
  };
  writeJsonAtomically(path.join(srcDir, ".ready.json"), manifest);
  renameSyncWithRetry(srcDir, destDir);

  return {
    id: slug,
    inboxDir: path.relative(repoRoot, destDir).replace(/\\/g, "/"),
    promptPath: path.relative(repoRoot, path.join(destDir, "PROMPT.md")).replace(/\\/g, "/"),
    immediate: Boolean(immediate),
    minAgeSec: effectiveMinAgeSec,
    eligibleAt: new Date(sentAtMs + effectiveMinAgeSec * 1000).toISOString(),
  };
}

export function recallQueuedPacket({ repoRoot = DEFAULT_REPO_ROOT, slug } = {}) {
  const inboxRoot = path.resolve(repoRoot, "_handoff", "inbox");
  const stagingRoot = path.resolve(inboxRoot, STAGING_DIR_NAME);
  assertNotSymlink(inboxRoot);
  assertNotSymlink(stagingRoot);
  fs.mkdirSync(stagingRoot, { recursive: true });
  const srcDir = validateSlug(slug, inboxRoot, "_handoff/inbox/");
  const destDir = validateSlug(slug, stagingRoot, "_handoff/inbox/_staging/");

  if (!fs.existsSync(srcDir)) throw new Error(`Queued packet not found: _handoff/inbox/${slug}`);
  if (fs.existsSync(destDir)) throw new Error(`Staging folder already exists: _handoff/inbox/_staging/${slug}`);
  assertNotSymlink(srcDir);

  const manifestPath = path.join(srcDir, ".ready.json");
  if (fs.existsSync(manifestPath)) {
    assertNotSymlink(manifestPath);
    fs.unlinkSync(manifestPath);
  }
  renameSyncWithRetry(srcDir, destDir);

  return {
    id: slug,
    stagingDir: path.relative(repoRoot, destDir).replace(/\\/g, "/"),
  };
}

export function stagePacketAtomically({ repoRoot = DEFAULT_REPO_ROOT, slug, content, immediate = false, minAgeSec } = {}) {
  if (!content || !content.trim()) throw new Error("Packet content cannot be empty.");
  const inboxRoot = path.resolve(repoRoot, "_handoff", "inbox");
  assertNotSymlink(inboxRoot);
  const packetDir = validateSlug(slug, inboxRoot, "_handoff/inbox/");
  const finalPath = path.join(packetDir, "PROMPT.md");
  atomicWriteMarkdown(finalPath, content);

  const effectiveMinAgeSec = immediate ? 0 : resolveMinAgeSec(repoRoot, minAgeSec);
  const sentAtMs = Date.now();
  const stats = inspectPacketDir(packetDir);
  writeJsonAtomically(path.join(packetDir, ".ready.json"), {
    id: slug,
    sentAt: new Date(sentAtMs).toISOString(),
    sentAtMs,
    fileCount: stats.fileCount,
    totalBytes: stats.totalBytes,
    minAgeSec: effectiveMinAgeSec,
    immediate: Boolean(immediate),
    source: "inbox-watchdog",
  });

  return {
    id: slug,
    promptPath: path.relative(repoRoot, finalPath).replace(/\\/g, "/"),
    bytes: fs.statSync(finalPath).size,
    immediate: Boolean(immediate),
    minAgeSec: effectiveMinAgeSec,
    eligibleAt: new Date(sentAtMs + effectiveMinAgeSec * 1000).toISOString(),
  };
}

export function writeHandoffAtomically({ repoRoot = DEFAULT_REPO_ROOT, content, maxLines = 60 }) {
  if (!content || !content.trim()) throw new Error("HANDOFF content cannot be empty.");
  if (!Number.isInteger(maxLines) || maxLines <= 0) throw new Error(`Invalid maxLines "${maxLines}".`);
  const lines = content.replace(/\r\n/g, "\n").trim().split("\n");
  if (lines.length > maxLines) {
    throw new Error(`HANDOFF.md too long (${lines.length} lines > ${maxLines}); keep handoffs compact and factual.`);
  }
  const finalPath = path.join(repoRoot, "_handoff", "HANDOFF.md");
  atomicWriteMarkdown(finalPath, content);
  return { handoffPath: "_handoff/HANDOFF.md", lines: lines.length, bytes: fs.statSync(finalPath).size };
}

export function acquireWatchLock(repoRoot = DEFAULT_REPO_ROOT, { replace = false, maxStaleMs = 120000 } = {}) {
  const cacheDir = path.join(repoRoot, ".cache");
  fs.mkdirSync(cacheDir, { recursive: true });
  const lockPath = path.join(cacheDir, "inbox-watchdog.lock");
  assertNotSymlink(lockPath);
  const now = Date.now();
  const payload = { pid: process.pid, startedAt: new Date(now).toISOString(), heartbeatMs: now };

  try {
    fs.writeFileSync(lockPath, JSON.stringify(payload), { encoding: "utf8", flag: "wx" });
    return { acquired: true, pid: process.pid, lockPath };
  } catch (err) {
    if (!err || err.code !== "EEXIST") throw err;
  }

  try {
    const existing = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    const beatMs = existing.heartbeatMs || Date.parse(existing.startedAt || "") || 0;
    const fresh = maxStaleMs <= 0 || (beatMs > 0 && now - beatMs <= maxStaleMs);
    if (existing.pid && existing.pid !== process.pid && fresh && isPidAlive(existing.pid)) {
      if (!replace) return { acquired: false, existingPid: existing.pid, lockPath };
      try { process.kill(existing.pid, "SIGTERM"); } catch {}
    }
  } catch {}

  writeJsonAtomically(lockPath, payload);
  return { acquired: true, pid: process.pid, lockPath };
}

export function touchWatchLock(lockPath) {
  if (!lockPath || !fs.existsSync(lockPath)) return;
  try {
    const existing = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (existing.pid === process.pid) {
      existing.heartbeatMs = Date.now();
      writeJsonAtomically(lockPath, existing);
    }
  } catch {}
}

export function releaseWatchLock(lockPath) {
  if (!lockPath || !fs.existsSync(lockPath)) return;
  try {
    const existing = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (existing.pid === process.pid) fs.unlinkSync(lockPath);
  } catch {}
}

export async function waitForInboxOrHealth({
  repoRoot = DEFAULT_REPO_ROOT,
  timeoutSec = DEFAULT_TIMEOUT_SEC,
  pollMs = 2500,
  minAgeSec,
  minSystemFreeGiB,
  replace = false,
  maxStaleMs,
  signal,
} = {}) {
  const inboxDir = path.join(repoRoot, "_handoff", "inbox");
  fs.mkdirSync(inboxDir, { recursive: true });
  const effectiveMinAgeSec = resolveMinAgeSec(repoRoot, minAgeSec);

  const effectiveStaleMs = maxStaleMs ?? Math.max(15000, pollMs * 8);
  const lock = acquireWatchLock(repoRoot, { replace, maxStaleMs: effectiveStaleMs });
  if (!lock.acquired) return { status: "already_running", existingPid: lock.existingPid };

  const onExitCleanup = () => releaseWatchLock(lock.lockPath);
  process.once("exit", onExitCleanup);

  const buildResult = (reason, scan, health, extra = {}) => ({
    status: reason === "aborted" ? "aborted" : (reason === "heartbeat" ? "clean_expiry" : "wakeup"),
    reason,
    cleanExpiry: reason === "heartbeat",
    timestamp: new Date().toISOString(),
    minAgeSec: scan.minAgeSec,
    packets: scan.ready,
    settling: scan.settling,
    staged: scan.staged,
    health,
    ...extra,
    rotationReminder:
      "Rotate session cleanly via _handoff/HANDOFF.md when focused goal finishes, age >= 150 min (2.5h), or context >= 200K tokens.",
  });

  try {
    const initialScan = scanInboxDetailed(repoRoot, { minAgeSec: effectiveMinAgeSec });
    const initialHealth = collectHealth(repoRoot, { minSystemFreeGiB });
    if (initialScan.ready.length > 0) return buildResult("inbox_ready", initialScan, initialHealth);
    if (initialHealth.diskLow) return buildResult("disk_low", initialScan, initialHealth);
    if (signal?.aborted) return buildResult("aborted", initialScan, initialHealth);

    return await new Promise((resolve) => {
      let settled = false;
      let watcher = null;
      let pollTimer = null;
      let settleTimer = null;
      let timeoutTimer = null;

      const finish = (res) => {
        if (settled) return;
        settled = true;
        if (watcher) { try { watcher.close(); } catch {} }
        if (pollTimer) clearInterval(pollTimer);
        if (settleTimer) clearTimeout(settleTimer);
        if (timeoutTimer) clearTimeout(timeoutTimer);
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve(res);
      };

      const onAbort = () => finish(buildResult(
        "aborted",
        scanInboxDetailed(repoRoot, { minAgeSec: effectiveMinAgeSec }),
        collectHealth(repoRoot, { minSystemFreeGiB }),
      ));
      if (signal) signal.addEventListener("abort", onAbort, { once: true });

      const scheduleNextSettleCheck = (settlingPackets) => {
        if (settleTimer) {
          clearTimeout(settleTimer);
          settleTimer = null;
        }
        if (!settlingPackets || settlingPackets.length === 0) return;
        const nextDelayMs = Math.min(...settlingPackets.map((p) => Math.max(40, Number(p.readyInMs) || 40)));
        if (Number.isFinite(nextDelayMs)) {
          settleTimer = setTimeout(checkNow, Math.min(nextDelayMs + 25, Math.max(40, pollMs)));
        }
      };

      const checkNow = () => {
        touchWatchLock(lock.lockPath);
        const scan = scanInboxDetailed(repoRoot, { minAgeSec: effectiveMinAgeSec });
        const health = collectHealth(repoRoot, { minSystemFreeGiB });
        if (scan.ready.length > 0) finish(buildResult("inbox_ready", scan, health));
        else if (health.diskLow) finish(buildResult("disk_low", scan, health));
        else scheduleNextSettleCheck(scan.settling);
      };

      try {
        watcher = fs.watch(inboxDir, { persistent: true }, () => checkNow());
        watcher.on("error", () => {});
      } catch {}

      scheduleNextSettleCheck(initialScan.settling);
      pollTimer = setInterval(checkNow, Math.max(40, pollMs));
      timeoutTimer = setTimeout(() => {
        const scan = scanInboxDetailed(repoRoot, { minAgeSec: effectiveMinAgeSec });
        const health = collectHealth(repoRoot, { minSystemFreeGiB });
        finish(buildResult(scan.ready.length > 0 ? "inbox_ready" : "heartbeat", scan, health));
      }, Math.max(50, Math.round(timeoutSec * 1000)));
    });
  } finally {
    process.removeListener("exit", onExitCleanup);
    releaseWatchLock(lock.lockPath);
  }
}

function readInputContent(opts) {
  if (opts.text) return opts.text;
  if (opts.from) return fs.readFileSync(path.resolve(opts.from), "utf8");
  if (!process.stdin.isTTY) return fs.readFileSync(0, "utf8");
  return "";
}

function requireVal(argv, idx, flag, { allowNegativeNumber = false } = {}) {
  const v = argv[idx + 1];
  const isNegNum = allowNegativeNumber && typeof v === "string" && /^-(?:\d|\.\d)/.test(v);
  if (v === undefined || (v.startsWith("-") && !isNegNum)) throw new Error(`Missing value for ${flag}.`);
  return v;
}

function requirePositiveNum(argv, idx, flag) {
  const raw = requireVal(argv, idx, flag, { allowNegativeNumber: true });
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`Invalid ${flag} "${raw}". Expected a positive number.`);
  return n;
}

function requireNonNegativeNum(argv, idx, flag) {
  const raw = requireVal(argv, idx, flag, { allowNegativeNumber: true });
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Invalid ${flag} "${raw}". Expected a non-negative number.`);
  return n;
}

export function parseWatchdogArgs(argv) {
  const opts = { mode: "wait", timeoutSec: DEFAULT_TIMEOUT_SEC, pollMs: 2500, replace: false, immediate: false, maxLines: 60 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--check") opts.mode = "check";
    else if (a === "--wait") opts.mode = "wait";
    else if (a === "--replace") opts.replace = true;
    else if (a === "--immediate") opts.immediate = true;
    else if (a === "--draft") { opts.mode = "draft"; opts.slug = requireVal(argv, i++, "--draft"); }
    else if (a === "--send" || a === "--promote") { opts.mode = "send"; opts.slug = requireVal(argv, i++, a); }
    else if (a === "--recall") { opts.mode = "recall"; opts.slug = requireVal(argv, i++, "--recall"); }
    else if (a === "--stage") { opts.mode = "stage"; opts.slug = requireVal(argv, i++, "--stage"); }
    else if (a === "--write-handoff") opts.mode = "handoff";
    else if (a === "--max-lines") opts.maxLines = Math.round(requirePositiveNum(argv, i++, "--max-lines"));
    else if (a === "--min-age-sec") opts.minAgeSec = requireNonNegativeNum(argv, i++, "--min-age-sec");
    else if (a === "--text") opts.text = requireVal(argv, i++, "--text");
    else if (a === "--from") opts.from = requireVal(argv, i++, "--from");
    else if (a === "--repo") opts.repoRoot = path.resolve(requireVal(argv, i++, "--repo"));
    else if (a === "--timeout-sec") opts.timeoutSec = requirePositiveNum(argv, i++, "--timeout-sec");
    else if (a === "--poll-ms") opts.pollMs = requirePositiveNum(argv, i++, "--poll-ms");
    else if (a === "--min-free-gib") opts.minSystemFreeGiB = requirePositiveNum(argv, i++, "--min-free-gib");
    else if (a === "-h" || a === "--help") {
      opts.help = true;
    } else {
      throw new Error(`Unknown option "${a}". Run with --help for usage.`);
    }
  }
  return opts;
}

if (isMainModule(import.meta.url)) {
  try {
    const opts = parseWatchdogArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(
        "Usage: node scripts/agent/inbox-watchdog.mjs " +
        "(--check | --wait [--timeout-sec N] [--poll-ms N] [--replace] | " +
        "--draft <slug> [--text <str> | --from <file>] | " +
        "--send <slug> [--immediate] | --recall <slug> | " +
        "--stage <slug> [--text <str> | --from <file>] [--immediate] | " +
        "--write-handoff [--max-lines N]) [--min-age-sec N] [--repo <dir>] [--min-free-gib <N>]",
      );
      process.exit(0);
    }
    const repoRoot = opts.repoRoot || DEFAULT_REPO_ROOT;
    if (opts.mode === "draft") {
      const drafted = draftPacketAtomically({ repoRoot, slug: opts.slug, content: readInputContent(opts) });
      console.log(JSON.stringify({ status: "drafted", ...drafted }));
    } else if (opts.mode === "send") {
      const sent = sendStagedPacket({
        repoRoot,
        slug: opts.slug,
        immediate: opts.immediate,
        minAgeSec: opts.minAgeSec,
      });
      console.log(JSON.stringify({ status: "queued", ...sent }));
    } else if (opts.mode === "recall") {
      const recalled = recallQueuedPacket({ repoRoot, slug: opts.slug });
      console.log(JSON.stringify({ status: "recalled", ...recalled }));
    } else if (opts.mode === "stage") {
      const staged = stagePacketAtomically({
        repoRoot,
        slug: opts.slug,
        content: readInputContent(opts),
        immediate: opts.immediate,
        minAgeSec: opts.minAgeSec,
      });
      console.log(JSON.stringify({ status: "staged", ...staged }));
    } else if (opts.mode === "handoff") {
      const res = writeHandoffAtomically({ repoRoot, content: readInputContent(opts), maxLines: opts.maxLines });
      console.log(JSON.stringify({ status: "handoff_written", ...res }));
    } else if (opts.mode === "check") {
      const cfg = loadHarnessConfig(repoRoot);
      const staleThresholdSec = typeof cfg.stalePacketWarnSec === "number" &&
        Number.isFinite(cfg.stalePacketWarnSec) &&
        cfg.stalePacketWarnSec >= 0
        ? cfg.stalePacketWarnSec
        : DEFAULT_STALE_READY_SEC;
      const scan = scanInboxDetailed(repoRoot, { minAgeSec: opts.minAgeSec });
      const health = collectHealth(repoRoot, { minSystemFreeGiB: opts.minSystemFreeGiB });
      const stalePackets = scan.ready.filter((p) => p.ageSec >= staleThresholdSec);
      const maxReadyAgeSec = scan.ready.length > 0 ? Math.max(...scan.ready.map((p) => p.ageSec)) : 0;
      const staleReady = {
        thresholdSec: staleThresholdSec,
        count: stalePackets.length,
        maxAgeSec: maxReadyAgeSec,
        packetIds: stalePackets.map((p) => p.id),
        watcherMissing: stalePackets.length > 0 && !health.watcher.alive,
      };
      const stagingWarnSec = typeof cfg.stagingDraftWarnSec === "number" &&
        Number.isFinite(cfg.stagingDraftWarnSec) &&
        cfg.stagingDraftWarnSec >= 0
        ? cfg.stagingDraftWarnSec
        : DEFAULT_STAGING_DRAFT_WARN_SEC;
      const unreadWarnSec = typeof cfg.inboxUnreadWarnSec === "number" &&
        Number.isFinite(cfg.inboxUnreadWarnSec) &&
        cfg.inboxUnreadWarnSec >= 0
        ? cfg.inboxUnreadWarnSec
        : DEFAULT_INBOX_UNREAD_WARN_SEC;
      const nowMs = Date.now();
      const staleDrafts = scan.staged.filter((p) => (nowMs - p.mtimeMs) / 1000 >= stagingWarnSec);
      const unreadPackets = scan.ready.filter((p) => p.ageSec >= unreadWarnSec);
      const warnings = [];
      if (staleDrafts.length > 0) {
        warnings.push({
          code: "STAGING_DRAFT_STALE",
          message: `${staleDrafts.length} _staging/ draft(s) older than ${stagingWarnSec}s are still unsent`,
          ids: staleDrafts.map((p) => p.id),
        });
      }
      if (unreadPackets.length > 0) {
        warnings.push({
          code: "INBOX_UNREAD_STALE",
          message: `${unreadPackets.length} ready packet(s) unread for >= ${unreadWarnSec}s`,
          ids: unreadPackets.map((p) => p.id),
        });
      }
      if (!health.watcher.alive && scan.ready.length > 0) {
        warnings.push({ code: "WATCHER_MISSING", message: "No live inbox watcher while ready packets are queued", ids: [] });
      }
      const reason = scan.ready.length > 0
        ? "inbox_ready"
        : health.diskLow
          ? "disk_low"
          : scan.settling.length > 0
            ? "settling"
            : "idle";
      console.log(JSON.stringify({
        status: "ok",
        reason,
        minAgeSec: scan.minAgeSec,
        packets: scan.ready,
        settling: scan.settling,
        staged: scan.staged,
        staleDrafts: staleDrafts.map((p) => p.id),
        warnings,
        watcher: health.watcher,
        staleReady,
        health,
      }));
    } else {
      const ac = new AbortController();
      const abortCleanly = () => ac.abort();
      process.once("SIGINT", abortCleanly);
      process.once("SIGTERM", abortCleanly);
      const res = await waitForInboxOrHealth({
        repoRoot,
        timeoutSec: opts.timeoutSec,
        pollMs: opts.pollMs,
        minAgeSec: opts.minAgeSec,
        minSystemFreeGiB: opts.minSystemFreeGiB,
        replace: opts.replace,
        signal: ac.signal,
      });
      console.log(JSON.stringify(res));
    }
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
