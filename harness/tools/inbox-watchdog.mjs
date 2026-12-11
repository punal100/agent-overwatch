#!/usr/bin/env node
// Harness-agnostic, single-instance PID+heartbeat-locked reactive _handoff/inbox/ & health watchdog.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig } from "./harness-config.mjs";

const DEFAULT_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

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

function writeJsonAtomically(targetPath, obj) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  assertNotSymlink(targetPath);
  const tmpPath = path.join(path.dirname(targetPath), `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(obj), "utf8");
  fs.renameSync(tmpPath, targetPath);
}

export function scanInbox(repoRoot = DEFAULT_REPO_ROOT) {
  const inboxDir = path.join(repoRoot, "_handoff", "inbox");
  if (!fs.existsSync(inboxDir)) return [];
  const packets = [];
  for (const entry of fs.readdirSync(inboxDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const dir = path.join(inboxDir, entry.name);
    const promptPath = path.join(dir, "PROMPT.md");
    if (!fs.existsSync(promptPath)) continue;
    try {
      const st = fs.lstatSync(promptPath);
      if (!st.isFile() || st.isSymbolicLink() || st.size === 0) continue;
      packets.push({
        id: entry.name,
        promptPath: path.relative(repoRoot, promptPath).replace(/\\/g, "/"),
        bytes: st.size,
        mtimeMs: Math.round(st.mtimeMs),
      });
    } catch {}
  }
  packets.sort((a, b) => a.id.localeCompare(b.id));
  return packets;
}

function driveFreeGiB(targetPath) {
  try {
    const st = fs.statfsSync(targetPath);
    return Number(((Number(st.bavail) * Number(st.bsize)) / 1024 ** 3).toFixed(2));
  } catch {
    return null;
  }
}

export function collectHealth(repoRoot = DEFAULT_REPO_ROOT, { minSystemFreeGiB } = {}) {
  const cfg = loadHarnessConfig(repoRoot);
  const floorGiB = minSystemFreeGiB ?? cfg.minSystemFreeGiB ?? 25.0;
  const sysRoot = process.platform === "win32" ? `${process.env.SystemDrive || "C:"}\\` : "/";
  const systemFreeGiB = driveFreeGiB(sysRoot);
  const repoFreeGiB = driveFreeGiB(repoRoot);
  let headSha = null;
  let trackedDirty = 0;
  try {
    headSha = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const statusOut = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    trackedDirty = statusOut.split(/\r?\n/).filter(Boolean).length;
  } catch {}
  const handoffExists = fs.existsSync(path.join(repoRoot, "_handoff", "HANDOFF.md"));
  const diskLow = systemFreeGiB !== null && systemFreeGiB < floorGiB;
  return { systemFreeGiB, repoFreeGiB, diskLow, headSha, trackedDirty, handoffExists };
}

function atomicWriteMarkdown(targetPath, content) {
  const parentDir = path.dirname(targetPath);
  assertNotSymlink(parentDir);
  fs.mkdirSync(parentDir, { recursive: true });
  assertNotSymlink(targetPath);
  const tmpPath = path.join(parentDir, `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.tmp`);
  const normalized = content.replace(/\r\n/g, "\n");
  fs.writeFileSync(tmpPath, normalized.endsWith("\n") ? normalized : `${normalized}\n`, "utf8");
  fs.renameSync(tmpPath, targetPath);
}

export function stagePacketAtomically({ repoRoot = DEFAULT_REPO_ROOT, slug, content }) {
  if (!slug || typeof slug !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(slug) || slug.includes("..")) {
    throw new Error(`Invalid packet slug "${slug}". Slug must start with an alphanumeric character and stay inside _handoff/inbox/.`);
  }
  if (!content || !content.trim()) throw new Error("Packet content cannot be empty.");
  const inboxRoot = path.resolve(repoRoot, "_handoff", "inbox");
  const packetDir = path.resolve(inboxRoot, slug);
  const relToInbox = path.relative(inboxRoot, packetDir);
  if (!relToInbox || relToInbox.startsWith("..") || path.isAbsolute(relToInbox)) {
    throw new Error(`Packet slug "${slug}" resolves outside _handoff/inbox/.`);
  }
  const finalPath = path.join(packetDir, "PROMPT.md");
  atomicWriteMarkdown(finalPath, content);
  return {
    id: slug,
    promptPath: path.relative(repoRoot, finalPath).replace(/\\/g, "/"),
    bytes: fs.statSync(finalPath).size,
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
  timeoutSec = 1800,
  pollMs = 2500,
  minSystemFreeGiB,
  replace = false,
  maxStaleMs,
  signal,
} = {}) {
  const inboxDir = path.join(repoRoot, "_handoff", "inbox");
  fs.mkdirSync(inboxDir, { recursive: true });

  const effectiveStaleMs = maxStaleMs ?? Math.max(15000, pollMs * 8);
  const lock = acquireWatchLock(repoRoot, { replace, maxStaleMs: effectiveStaleMs });
  if (!lock.acquired) return { status: "already_running", existingPid: lock.existingPid };

  const onExitCleanup = () => releaseWatchLock(lock.lockPath);
  process.once("exit", onExitCleanup);

  const buildResult = (reason, packets, health) => ({
    status: reason === "aborted" ? "aborted" : "wakeup",
    reason,
    timestamp: new Date().toISOString(),
    packets,
    health,
    rotationReminder:
      "Rotate session cleanly via _handoff/HANDOFF.md when focused goal finishes, age >= 1.5-3h, or context >= 200K tokens.",
  });

  try {
    const initialPackets = scanInbox(repoRoot);
    const initialHealth = collectHealth(repoRoot, { minSystemFreeGiB });
    if (initialPackets.length > 0) return buildResult("inbox_ready", initialPackets, initialHealth);
    if (initialHealth.diskLow) return buildResult("disk_low", initialPackets, initialHealth);
    if (signal?.aborted) return buildResult("aborted", initialPackets, initialHealth);

    return await new Promise((resolve) => {
      let settled = false;
      let watcher = null;
      let pollTimer = null;
      let timeoutTimer = null;

      const finish = (res) => {
        if (settled) return;
        settled = true;
        if (watcher) { try { watcher.close(); } catch {} }
        if (pollTimer) clearInterval(pollTimer);
        if (timeoutTimer) clearTimeout(timeoutTimer);
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve(res);
      };

      const onAbort = () => finish(buildResult("aborted", scanInbox(repoRoot), collectHealth(repoRoot, { minSystemFreeGiB })));
      if (signal) signal.addEventListener("abort", onAbort, { once: true });

      const checkNow = () => {
        touchWatchLock(lock.lockPath);
        const packets = scanInbox(repoRoot);
        const health = collectHealth(repoRoot, { minSystemFreeGiB });
        if (packets.length > 0) finish(buildResult("inbox_ready", packets, health));
        else if (health.diskLow) finish(buildResult("disk_low", packets, health));
      };

      try {
        watcher = fs.watch(inboxDir, { persistent: true }, () => checkNow());
        watcher.on("error", () => {});
      } catch {}

      pollTimer = setInterval(checkNow, Math.max(40, pollMs));
      timeoutTimer = setTimeout(() => {
        const packets = scanInbox(repoRoot);
        const health = collectHealth(repoRoot, { minSystemFreeGiB });
        finish(buildResult(packets.length > 0 ? "inbox_ready" : "heartbeat", packets, health));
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

function requireVal(argv, idx, flag) {
  const v = argv[idx + 1];
  if (v === undefined || v.startsWith("-")) throw new Error(`Missing value for ${flag}.`);
  return v;
}

function requirePositiveNum(argv, idx, flag) {
  const raw = requireVal(argv, idx, flag);
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`Invalid ${flag} "${raw}". Expected a positive number.`);
  return n;
}

export function parseWatchdogArgs(argv) {
  const opts = { mode: "wait", timeoutSec: 1800, pollMs: 2500, replace: false, maxLines: 60 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--check") opts.mode = "check";
    else if (a === "--wait") opts.mode = "wait";
    else if (a === "--replace") opts.replace = true;
    else if (a === "--stage") { opts.mode = "stage"; opts.slug = requireVal(argv, i++, "--stage"); }
    else if (a === "--write-handoff") opts.mode = "handoff";
    else if (a === "--max-lines") opts.maxLines = Math.round(requirePositiveNum(argv, i++, "--max-lines"));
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
      console.log("Usage: node scripts/agent/inbox-watchdog.mjs (--check | --wait [--timeout-sec N] [--poll-ms N] [--replace] | --stage <slug> [--text <str> | --from <file>] | --write-handoff [--max-lines N]) [--repo <dir>] [--min-free-gib <N>]");
      process.exit(0);
    }
    const repoRoot = opts.repoRoot || DEFAULT_REPO_ROOT;
    if (opts.mode === "stage") {
      const staged = stagePacketAtomically({ repoRoot, slug: opts.slug, content: readInputContent(opts) });
      console.log(JSON.stringify({ status: "staged", ...staged }));
    } else if (opts.mode === "handoff") {
      const res = writeHandoffAtomically({ repoRoot, content: readInputContent(opts), maxLines: opts.maxLines });
      console.log(JSON.stringify({ status: "handoff_written", ...res }));
    } else if (opts.mode === "check") {
      const packets = scanInbox(repoRoot);
      const health = collectHealth(repoRoot, { minSystemFreeGiB: opts.minSystemFreeGiB });
      const reason = packets.length > 0 ? "inbox_ready" : health.diskLow ? "disk_low" : "idle";
      console.log(JSON.stringify({ status: "ok", reason, packets, health }));
    } else {
      const ac = new AbortController();
      const abortCleanly = () => ac.abort();
      process.once("SIGINT", abortCleanly);
      process.once("SIGTERM", abortCleanly);
      const res = await waitForInboxOrHealth({
        repoRoot,
        timeoutSec: opts.timeoutSec,
        pollMs: opts.pollMs,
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
