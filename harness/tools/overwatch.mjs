#!/usr/bin/env node
// Unified, versioned wakeup / doctor / verify / adoption CLI for Agent Overwatch (zero dependencies).
//
// One deterministic command replaces fragile inline shell one-liners across Windows,
// macOS, and Linux: T3 MCP-first status, disk headroom, git + worktree state, audit-guard,
// privacy-scan, manifest/managed-block verification, declarative verifyHooks, optional
// legacy probes, rclone lock state, Drive INDEX freshness, and safe init/adopt/upgrade flows.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  isMainModule,
  loadHarnessConfig,
  cleanGitEnv,
  TOOL_FILES,
  resolveToolFilesForCockpit,
  readToolManifest,
  verifyManifestFiles,
  inspectManagedBlock,
  tokenPressure,
  HarnessConfigError,
} from "./harness-config.mjs";
import { auditDocs, auditDiff } from "./audit-guard.mjs";
import { scanTrackedFilesForPrivacy } from "./privacy-scan.mjs";
import { inspectSyncLock, resolveRcloneConfig } from "./drive-code-sync.mjs";
import { probeT3, compareT3Versions, T3_STATUS } from "./t3-ctl.mjs";

const DEFAULT_ACTIVE_WINDOW_MIN = 5;
const DEFAULT_VERIFY_HOOK_TIMEOUT_MS = 120000;
const DEFAULT_SPAWN_MAX_BUFFER = 16 * 1024 * 1024;
const AGENT_SCRIPTS_TEST_CANDIDATES = [
  "tests/agentScripts.test.mjs",
  "scripts/agent/agentScripts.test.mjs",
  "test/agentScripts.test.mjs",
  "agentScripts.test.mjs",
];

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

function runGit(args, cwd) {
  try {
    return execFileSync("git", args, {
      cwd,
      env: cleanGitEnv(),
      encoding: "utf8",
      maxBuffer: DEFAULT_SPAWN_MAX_BUFFER,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
  } catch {
    return null;
  }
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

export function diskReport(targets, { minFreeGiB = 25 } = {}) {
  const seen = new Set();
  const rows = [];
  for (const target of targets) {
    if (!target) continue;
    const key = path.resolve(target);
    if (seen.has(key)) continue;
    seen.add(key);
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
      const name = line.replace(/^\*?\s*/, "").trim();
      if (name) mergedBranches.add(name);
    }
  }
  const worktrees = [];
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("worktree ")) {
      current = { path: line.slice(9).trim(), head: null, branch: null, detached: false, bare: false, locked: false, main: worktrees.length === 0 };
      worktrees.push(current);
    } else if (!current) {
      continue;
    } else if (line.startsWith("HEAD ")) current.head = line.slice(5).trim();
    else if (line.startsWith("branch ")) current.branch = line.slice(7).trim().replace(/^refs\/heads\//, "");
    else if (line === "detached") current.detached = true;
    else if (line === "bare") current.bare = true;
    else if (line.startsWith("locked")) current.locked = true;
  }
  for (const wt of worktrees) {
    const status = runGit(["-C", wt.path, "--no-optional-locks", "status", "--porcelain", "--untracked-files=all"]);
    const lines = status ? status.split(/\r?\n/).filter(Boolean) : [];
    wt.dirtyTracked = lines.filter((line) => !line.startsWith("??")).length;
    wt.untracked = lines.filter((line) => line.startsWith("??")).length;
    wt.merged = Boolean(wt.branch && mergedBranches.has(wt.branch));
    wt.superseded = false;
    if (baseBranch && wt.branch && wt.branch !== baseBranch) {
      const cherry = runGit(["cherry", baseBranch, wt.branch], wt.path);
      if (cherry !== null) {
        const unique = cherry.split(/\r?\n/).filter((line) => line.startsWith("+")).length;
        wt.uniqueCommits = unique;
        wt.superseded = unique === 0;
        wt.evidence = wt.merged ? "ancestor" : unique === 0 ? "patch-id-equivalent" : "active";
      }
    }
    wt.removable = !wt.main && !wt.locked && wt.dirtyTracked === 0 && wt.untracked === 0 && wt.superseded;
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
        const ms = parsed < 1e12 ? parsed * 1000 : parsed;
        if (ms > lastEventMs) lastEventMs = ms;
      }
    }
  }
  return { records: lines.length, childActive, notFullyIdle, tokens, lastEventMs: lastEventMs || null };
}

export async function readNotFullyIdleFromDb(dbPath, { timeoutMs = 4000 } = {}) {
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
          windowsHide: true,
        });
        if (info.status !== 0 || !info.stdout) continue;
        const columns = JSON.parse(info.stdout);
        const has = columns.some((column) => String((column && column.name) || "").toLowerCase() === "not_fully_idle");
        if (!has) continue;
        const last = spawnSync("sqlite3", ["-readonly", "-json", dbPath, `SELECT not_fully_idle AS v FROM "${name}" ORDER BY rowid DESC LIMIT 1`], {
          encoding: "utf8",
          timeout: timeoutMs,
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
      const res = spawnSync("tasklist", ["/FI", "IMAGENAME eq Antigravity.exe", "/NH"], { encoding: "utf8", timeout: 4000, windowsHide: true });
      if (res.error || res.status !== 0) return null;
      return /Antigravity\.exe/i.test(res.stdout || "");
    }
    const res = spawnSync("pgrep", ["-fl", "Antigravity"], { encoding: "utf8", timeout: 4000, windowsHide: true });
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
  yellow = 180000,
  red = 220000,
  ageWarnMin = 150,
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
  const quietMinutes = Math.max(30, Number(activeWindowMin) || DEFAULT_ACTIVE_WINDOW_MIN);
  const windowMs = quietMinutes * 60000;
  const mtimes = [];
  for (const candidate of [dbPath, transcriptPath]) {
    if (!candidate) continue;
    try {
      mtimes.push(fs.statSync(candidate).mtimeMs);
    } catch {}
  }
  const recentWrite = mtimes.some((ms) => nowMs - ms <= windowMs);
  const transcript = parseTranscriptTail(transcriptPath);
  const dbIdle = await readNotFullyIdleFromDb(dbPath, { timeoutMs: 4000 });
  const notFullyIdle = transcript.notFullyIdle === true || dbIdle.value === true;
  const childActive = transcript.childActive;
  const parentActive = recentWrite;
  const active = Boolean(parentActive || notFullyIdle || childActive || recentWrite);
  const unknown = transcript.records === 0 && dbIdle.value === null && transcript.notFullyIdle === null && !recentWrite;
  const processRunning = isAntigravityRunning();
  const status = unknown ? "UNKNOWN" : active ? "ACTIVE" : (processRunning === false ? "STOPPED" : "IDLE");
  const tokens = Number.isFinite(transcript.tokens) ? transcript.tokens : null;
  const lastWriteMs = mtimes.length > 0 ? Math.max(...mtimes) : null;
  const lastWriteMinutes = lastWriteMs === null ? null : Math.round((nowMs - lastWriteMs) / 60000);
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

export function driveIndexReport({ indexPath = null, maxAgeHours = 24, nowMs = Date.now() } = {}) {
  if (!indexPath) return { present: false, stale: null, path: null };
  try {
    const stat = fs.statSync(indexPath);
    const mtimeAgeHours = Number(((nowMs - stat.mtimeMs) / 3600000).toFixed(2));
    let declared = null;
    let declaredAgeHours = null;
    try {
      const text = fs.readFileSync(indexPath, "utf8");
      const match = text.match(/last\s+updated[^\n]*?(\d{4}-\d{2}-\d{2}[T ][0-9:.]+Z?)/i);
      if (match) {
        declared = match[1];
        const parsed = Date.parse(match[1]);
        if (Number.isFinite(parsed)) declaredAgeHours = Number(((nowMs - parsed) / 3600000).toFixed(2));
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

export async function collectWakeup(opts = {}, { nowMs = Date.now() } = {}) {
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const cfg = loadHarnessConfig(repoRoot);
  const cockpit = cfg.cockpit || "t3";
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const legacyProbesEnabled = opts.includeLegacy === true || cockpit !== "t3";
  const yellow = opts.yellow ?? cfg.tokenPressureYellow ?? 180000;
  const red = opts.red ?? cfg.tokenPressureRed ?? 220000;
  const ageWarnMin = opts.ageWarnMin ?? cfg.agentAgeWarnMin ?? 150;

  const git = gitReport(repoRoot);
  const systemRoot = process.platform === "win32" ? `${process.env.SystemDrive || path.parse(repoRoot).root.replace(/\\$/, "")}\\` : "/";
  const disk = diskReport([systemRoot, repoRoot, os.tmpdir()], { minFreeGiB: opts.minSystemFreeGiB ?? cfg.minSystemFreeGiB ?? 25 });
  const worktrees = worktreeReport(repoRoot);
  const audit = auditDocs(repoRoot);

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
      superseded: worktrees.worktrees.filter((wt) => wt.superseded).map((wt) => wt.path),
      dirty: worktrees.worktrees.filter((wt) => wt.dirtyTracked > 0 || wt.untracked > 0).map((wt) => wt.path),
      removable: worktrees.worktrees.filter((wt) => wt.removable).map((wt) => wt.path),
    },
    inbox: inboxSummary,
    opencode: { skipped: true, reachable: null, reason: "disabled-in-t3-cockpit" },
    antigravity: { status: "SKIPPED", skipped: true, reason: "disabled-in-t3-cockpit" },
    t3: null,
    warnings: [],
    drive: {
      lock: inspectSyncLock(),
      index: driveIndexReport({ indexPath: findDriveIndex(repoRoot, opts.index), maxAgeHours: opts.indexMaxAgeHours ?? cfg.driveIndexMaxAgeHours ?? 24, nowMs }),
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
              timeoutMs: cfg.openCodeCliTimeoutMs || 60000,
              cwd: repoRoot,
            })
          : new ocMod.OpenCodeClient({
              baseUrl: (process.env.OPENCODE_SERVER_URL || ocMod.DEFAULT_BASE_URL).replace(/\/+$/, ""),
              password: process.env.OPENCODE_SERVER_PASSWORD || "",
              timeoutMs: opts.timeoutMs || cfg.openCodeProbeTimeoutMs || 4000,
            }));
        const sessions = await client.scopedActive(scope);
        const described = [];
        const dwellMs = ocMod ? ocMod.permissionDwellMs(cfg) : 20000;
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
    const t3TimeoutMs = cfg.t3CliTimeoutMs || 5000;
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
      report.t3 = buildMcpT3Report(worktrees, "mcp");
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
        report.t3 = buildMcpT3Report(worktrees, "auto");
      } else {
        report.t3 = { mode: t3Mode, ...probed };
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
  report.warnings = t3Warnings;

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
  if (cfg.t3WakeupCritical === true) {
    for (const warning of report.warnings) {
      if (!critical.includes(warning)) critical.push(warning);
    }
  }
  report.critical = critical;
  report.ok = critical.length === 0;
  return report;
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
  if (Array.isArray(report.warnings) && report.warnings.length > 0) lines.push(`Warnings: ${report.warnings.join(", ")}`);
  const d = report.drive;
  lines.push(`Drive: lock=${d.lock.present ? `${d.lock.alive ? "held" : "stale"} pid=${d.lock.pid}` : "free"}${d.index.present ? ` | INDEX age=${d.index.ageHours}h${d.index.stale ? " STALE" : ""}` : " | INDEX not found"}`);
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

export async function runDoctor(opts = {}) {
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const cfg = loadHarnessConfig(repoRoot);
  const cockpit = cfg.cockpit || "t3";
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const legacyProbesEnabled = opts.includeLegacy === true || cockpit !== "t3";
  const checks = [];
  const add = (name, status, detail) => checks.push({ name, status, detail });

  const nodeMajor = Number.parseInt(process.versions.node.split(".")[0], 10);
  add("node>=20", nodeMajor >= 20 ? "PASS" : "FAIL", process.versions.node);
  const gitVer = runGit(["--version"], repoRoot);
  add("git", gitVer ? "PASS" : "FAIL", gitVer || "missing");

  const gitInfo = gitReport(repoRoot);
  add("git-repo", gitInfo.isRepo ? "PASS" : "FAIL", gitInfo.isRepo ? `${gitInfo.branch || "HEAD"} @ ${gitInfo.head || "(unborn)"}` : "not a git repository");

  const rcloneVersion = spawnSync("rclone", ["version"], { encoding: "utf8", timeout: 5000, windowsHide: true });
  add("rclone", !rcloneVersion.error && rcloneVersion.status === 0 ? "PASS" : "WARN", rcloneVersion.stdout ? rcloneVersion.stdout.split(/\r?\n/)[0] : "not found");
  add("rclone-config", resolveRcloneConfig() ? "PASS" : "WARN", "resolved without reading credentials");

  const scriptsAgentDir = path.join(repoRoot, "scripts", "agent");
  const pkgToolsDir = path.join(repoRoot, "harness", "tools");
  const scriptsAgentSafetyError = inspectScriptsAgentSafety(repoRoot);
  const toolDir = fs.existsSync(scriptsAgentDir)
    ? scriptsAgentDir
    : (isOverwatchPackageRepo(repoRoot) ? pkgToolsDir : scriptsAgentDir);
  const required = await resolveDoctorToolFiles(cockpit);
  if (scriptsAgentSafetyError) {
    add("scripts/agent", "FAIL", scriptsAgentSafetyError);
  } else {
    const missing = required.filter((name) => !isRegularRepoFile(repoRoot, path.join(toolDir, name)));
    add("scripts/agent", missing.length === 0 ? "PASS" : "FAIL", missing.length === 0 ? `${required.length} tools present (cockpit=${cockpit})` : `missing or invalid ${missing.join(", ")}`);
  }

  const manifestState = readToolManifest(repoRoot);
  if (manifestState.present) {
    if (!manifestState.valid) {
      add("tool-manifest", "FAIL", manifestState.error || "invalid manifest");
    } else {
      const mv = verifyManifestFiles(repoRoot, manifestState.manifest);
      const untrackedExpected = required
        .map((name) => `scripts/agent/${name}`)
        .filter((rel) => !Object.prototype.hasOwnProperty.call(manifestState.manifest.files, rel));
      if (mv.invalidFiles.length > 0) {
        add("tool-manifest", "FAIL", `invalid manifest entries: ${mv.invalidFiles.map((x) => `${x.rel} (${x.reason})`).join(", ")}`);
      } else if (mv.checkedCount === 0) {
        add("tool-manifest", "FAIL", "manifest contains no verifiable files");
      } else if (untrackedExpected.length > 0) {
        add("tool-manifest", "FAIL", `manifest missing expected core tools: ${untrackedExpected.join(", ")}`);
      } else if (mv.missing.length > 0) {
        add("tool-manifest", "FAIL", `missing ${mv.missing.length}: ${mv.missing.join(", ")}`);
      } else if (mv.modified.length > 0) {
        add("tool-manifest", "WARN", `${mv.modified.length} locally modified: ${mv.modified.join(", ")}`);
      } else {
        add("tool-manifest", "PASS", `${mv.checkedCount} core tools verified`);
      }
    }
  }

  const agentsPath = path.join(repoRoot, "AGENTS.md");
  try {
    const st = fs.lstatSync(agentsPath);
    if (st.isSymbolicLink() || !st.isFile() || !isRegularRepoFile(repoRoot, agentsPath)) {
      add("agents-md", "FAIL", "AGENTS.md must be a regular in-repo file (symlinks/directories refused)");
    } else {
      const block = inspectManagedBlock(fs.readFileSync(agentsPath, "utf8"));
      if (block.malformed) {
        add("agents-md", "FAIL", block.reason || "malformed managed block");
      } else if (block.hasStart && block.hasEnd) {
        add("agents-md", "PASS", `managed block v${block.version || "?"}`);
      } else {
        add("agents-md", "PASS", "unmarked (project-owned)");
      }
    }
  } catch (err) {
    if (!err || err.code !== "ENOENT") {
      add("agents-md", "FAIL", err && err.message ? err.message : "unable to inspect AGENTS.md");
    }
  }

  const handoff = fs.existsSync(path.join(repoRoot, "_handoff", "inbox"));
  if (cockpit === "t3" && !handoff) {
    add("handoff-inbox", "PASS", "not required in t3 cockpit");
  } else {
    add("handoff-inbox", handoff ? "PASS" : "WARN", handoff ? "_handoff/inbox present" : "run `agent-overwatch init`");
  }

  const disk = diskReport([repoRoot], { minFreeGiB: opts.minSystemFreeGiB ?? cfg.minSystemFreeGiB ?? 25 });
  const low = disk.rows.some((row) => row.low);
  add("disk-headroom", low ? "FAIL" : "PASS", `${disk.rows[0] ? disk.rows[0].freeGiB : "?"} GiB free`);

  const lock = inspectSyncLock();
  add("drive-lock", !lock.present ? "PASS" : "WARN", lock.present ? `${lock.alive ? "held" : "stale"} by pid ${lock.pid}` : "free");

  if (legacyProbesEnabled || Boolean(opts.agHome)) {
    const agHome = resolveAntigravityHome({ agHome: opts.agHome });
    add("antigravity-data", agHome ? "PASS" : "WARN", agHome || "not found (pass --ag-home)");
  } else {
    add("antigravity-data", "PASS", "disabled in t3 cockpit");
  }

  if (opts.t3) {
    const t3 = opts.t3;
    const t3Usable = Boolean(t3.bin) && t3.status !== T3_STATUS.ABSENT && t3.status !== T3_STATUS.UNSUPPORTED_SHIM;
    add("t3-cli", t3Usable ? "PASS" : "WARN", t3.bin || t3.reason || "not found (optional)");
    const t3VersionOk = Boolean(t3.version) && compareT3Versions(t3.version, cfg.t3MinVersion || "0.1.0") >= 0;
    add("t3-version", t3VersionOk ? "PASS" : "WARN", t3.version ? `${t3.version} (min ${cfg.t3MinVersion || "0.1.0"})` : "not available");
    add("t3-auth", t3.reachable ? "PASS" : "WARN", t3.reachable ? "local CLI reachable" : t3.reason || "not reachable (optional)");
  } else if (t3Mode === "mcp" && !opts.t3Bin && !opts.t3Runner) {
    add("t3-mode", "PASS", "mcp (orchestrated via T3 Code MCP; local CLI shim not required)");
  } else if (t3Mode === "disabled") {
    add("t3-mode", "PASS", "disabled by configuration");
  } else {
    let t3;
    try {
      t3 = await probeT3({
        repoRoot,
        cfg,
        timeoutMs: cfg.t3CliTimeoutMs || 5000,
        runner: opts.t3Runner,
        git: opts.gitRunner,
        t3Bin: opts.t3Bin,
        locate: opts.t3Locate,
      });
    } catch (err) {
      t3 = { status: T3_STATUS.DEGRADED, bin: null, version: null, reachable: false, reason: err && err.message ? err.message : String(err) };
    }
    if (
      t3Mode === "auto" &&
      !opts.t3Bin &&
      !cfg.t3Bin &&
      !opts.t3Runner &&
      (t3.status === T3_STATUS.ABSENT || t3.status === T3_STATUS.UNSUPPORTED_SHIM)
    ) {
      add("t3-mode", "PASS", "auto -> mcp fallback (local CLI absent/shim; orchestrated via T3 Code MCP)");
    } else {
      const t3Usable = Boolean(t3.bin) && t3.status !== T3_STATUS.ABSENT && t3.status !== T3_STATUS.UNSUPPORTED_SHIM;
      add("t3-cli", t3Usable ? "PASS" : "WARN", t3.bin || t3.reason || "not found (optional)");
      const t3VersionOk = Boolean(t3.version) && compareT3Versions(t3.version, cfg.t3MinVersion || "0.1.0") >= 0;
      add("t3-version", t3VersionOk ? "PASS" : "WARN", t3.version ? `${t3.version} (min ${cfg.t3MinVersion || "0.1.0"})` : "not available");
      add("t3-auth", t3.reachable ? "PASS" : "WARN", t3.reachable ? "local CLI reachable" : t3.reason || "not reachable (optional)");
    }
  }

  const audit = auditDocs(repoRoot);
  add("privacy-audit", audit.leaks.length === 0 ? "PASS" : "FAIL", audit.leaks.length === 0 ? "0 leaks" : `${audit.leaks.length} leaks: ${audit.leaks.slice(0, 5).join(" | ")}`);
  add("doc-links", audit.brokenLinks.length === 0 ? "PASS" : "FAIL", `${audit.brokenLinks.length} broken`);
  add("encoding", audit.encodingIssues.length === 0 ? "PASS" : "FAIL", `${audit.encodingIssues.length} encoding issue(s)`);
  add("operator-words", audit.owUnder15KB ? "PASS" : "FAIL", audit.owExists ? `${audit.owSize} B (<cap=${audit.owUnder15KB})` : "not present");
  add("ai-packets", !audit.aiPackets || audit.aiPackets.length === 0 ? "PASS" : "FAIL", `${audit.aiPackets ? audit.aiPackets.length : 0} polluted operator-words entries`);
  const forbiddenHits = Array.isArray(audit.forbiddenTerms) ? audit.forbiddenTerms : [];
  add(
    "forbidden-harness-terms",
    forbiddenHits.length === 0 ? "PASS" : "FAIL",
    forbiddenHits.length === 0
      ? ((cfg.forbiddenHarnessTerms || []).length > 0 ? `0 hits (${cfg.forbiddenHarnessTerms.length} rule(s))` : "not configured")
      : `${forbiddenHits.length} violations: ${forbiddenHits.slice(0, 5).join(" | ")}`,
  );

  const failed = checks.filter((c) => c.status === "FAIL");
  return { status: failed.length === 0 ? "ok" : "failed", cockpit, t3Mode, repo: repoRoot, checks, failed: failed.map((c) => c.name) };
}

export function formatDoctor(result) {
  const lines = [`Agent Overwatch doctor - ${result.repo} [cockpit=${result.cockpit || "t3"}, t3.mode=${result.t3Mode || "mcp"}]`];
  for (const check of result.checks) lines.push(`  [${check.status}] ${check.name}: ${check.detail}`);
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

function trimSnippet(stdout, stderr, maxLines = 8) {
  const combined = [stdout, stderr].filter(Boolean).join("\n").trim();
  if (!combined) return "";
  const lines = combined.split(/\r?\n/);
  return lines.slice(-maxLines).join("\n");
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
  const cfg = loadHarnessConfig(repoRoot);
  const cockpit = cfg.cockpit || "t3";
  const t3Mode = (cfg.t3 && cfg.t3.mode) || "mcp";
  const checks = [];

  // 1. audit-guard (docs + diff)
  {
    const t0 = Date.now();
    const docRes = auditDocs(repoRoot);
    const diffRes = auditDiff({ repoRoot, staged: Boolean(opts.staged) });
    const reasons = [];
    if (!docRes.owUnder15KB) reasons.push(`operator-words.md over cap (${docRes.owSize}B)`);
    if (docRes.brokenLinks.length > 0) reasons.push(`${docRes.brokenLinks.length} broken link(s)`);
    if (docRes.leaks.length > 0) reasons.push(`${docRes.leaks.length} leak(s)`);
    if (docRes.encodingIssues.length > 0) reasons.push(`${docRes.encodingIssues.length} encoding issue(s)`);
    if ((docRes.forbiddenTerms || []).length > 0) reasons.push(`${docRes.forbiddenTerms.length} forbidden harness term(s)`);
    if ((docRes.aiPackets || []).length > 0) reasons.push(`${docRes.aiPackets.length} AI packet(s)`);
    if (diffRes.forbiddenArtifacts.length > 0) reasons.push(`${diffRes.forbiddenArtifacts.length} forbidden artifact(s)`);
    if (opts.strictDiff && diffRes.uiTokenViolations.length > 0) reasons.push(`${diffRes.uiTokenViolations.length} UI token violation(s)`);
    const ok = reasons.length === 0;
    checks.push({
      name: "audit-guard",
      kind: "builtin",
      status: ok ? "PASS" : "FAIL",
      durationMs: Date.now() - t0,
      detail: ok
        ? `docs=${docRes.docsCount} broken=0 leaks=0 encoding=0 forbiddenTerms=0`
        : reasons.join("; "),
      metrics: {
        docsCount: docRes.docsCount,
        brokenLinks: docRes.brokenLinks.length,
        leaks: docRes.leaks.length,
        encodingIssues: docRes.encodingIssues.length,
        forbiddenTerms: (docRes.forbiddenTerms || []).length,
        aiPackets: (docRes.aiPackets || []).length,
        forbiddenArtifacts: diffRes.forbiddenArtifacts.length,
      },
    });
  }

  // 2. privacy-scan
  {
    const t0 = Date.now();
    const privacy = scanTrackedFilesForPrivacy(repoRoot, { trackedOnly: true });
    const ok = privacy.findings.length === 0 && !privacy.truncated;
    checks.push({
      name: "privacy-scan",
      kind: "builtin",
      status: ok ? "PASS" : "FAIL",
      durationMs: Date.now() - t0,
      detail: ok
        ? `files=${privacy.filesScanned} findings=0 allowed=${privacy.allowedCount || 0}`
        : `${privacy.findings.length} finding(s): ${privacy.findings.slice(0, 3).map((f) => `${f.kind}@${f.file}:${f.line}`).join(", ")}`,
      metrics: {
        filesScanned: privacy.filesScanned,
        filesSkipped: privacy.filesSkipped,
        allowedCount: privacy.allowedCount || 0,
        findings: privacy.findings.length,
      },
    });
  }

  // 3. doctor
  let doctorResult = null;
  {
    const t0 = Date.now();
    doctorResult = await runDoctor({
      repo: repoRoot,
      minSystemFreeGiB: opts.minSystemFreeGiB,
      includeLegacy: opts.includeLegacy,
      agHome: opts.agHome,
      t3: opts.t3,
      t3Bin: opts.t3Bin,
      t3Runner: opts.t3Runner,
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
      : `Verify: FAILED (${result.failed.join(", ")}; ${s.passed} passed, ${s.failed} failed, ${s.warned} warned, ${s.skipped} skipped in ${result.durationMs}ms)`,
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
    strict: false,
    strictDiff: false,
    staged: false,
    skipHooks: false,
    skipVerify: false,
    includeLegacy: false,
    cockpit: null,
    harness: null,
    dryRun: undefined,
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
    passthrough: [],
  };
  let i = 0;
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (!opts.commandExplicit && ["wakeup", "doctor", "verify", "init", "adopt", "upgrade", "sync", "oc", "t3", "ag"].includes(a)) {
      opts.command = a;
      opts.commandExplicit = true;
      if (a === "sync" || a === "oc" || a === "t3") {
        opts.passthrough = argv.slice(i + 1);
        break;
      }
      continue;
    }
    if (a === "--repo" || a === "--target") opts.repo = path.resolve(requireVal(argv, i++, a));
    else if (a === "--json") opts.json = true;
    else if (a === "--strict") opts.strict = true;
    else if (a === "--strict-diff") opts.strictDiff = true;
    else if (a === "--staged") opts.staged = true;
    else if (a === "--skip-hooks") opts.skipHooks = true;
    else if (a === "--skip-verify") opts.skipVerify = true;
    else if (a === "--include-legacy") opts.includeLegacy = true;
    else if (a === "--cockpit") opts.cockpit = requireVal(argv, i++, "--cockpit");
    else if (a === "--harness") opts.harness = requireVal(argv, i++, "--harness");
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--apply") opts.apply = true;
    else if (a === "--force") opts.force = true;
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
    else if (a === "--redact-paths") opts.redactPaths = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else throw new Error(`Unknown option "${a}". Run with --help for usage.`);
  }
  if (opts.yellow !== null && opts.red !== null && opts.yellow > opts.red) {
    throw new Error(`Invalid thresholds: --yellow (${opts.yellow}) must be <= --red (${opts.red}).`);
  }
  return opts;
}

export const HELP = [
  "Usage: node scripts/agent/overwatch.mjs <verify|wakeup|doctor|init|adopt|upgrade|t3|sync|oc|ag> [flags]",
  "",
  "  verify   Composite verification (audit-guard, privacy-scan, doctor, agentScripts.test.mjs, verifyHooks)",
  "  wakeup   Full status sweep (T3 MCP-first, disk, git, worktrees, audit, Drive; legacy probes opt-in)",
  "  doctor   Environment, manifest, managed-block, and governance checks",
  "  init     Greenfield scaffold (.agent-harness.json, managed AGENTS.md, docs, T3 core tools, manifest, test)",
  "  adopt    Non-destructive brownfield adoption (defaults to --dry-run; pass --apply to write)",
  "  upgrade  SHA-256 manifest-checked core tool & managed AGENTS.md upgrade (defaults to --dry-run; runs verify on --apply)",
  "  t3       Delegate to t3-ctl.mjs (pass flags after `t3`)",
  "  sync     Delegate to drive-code-sync.mjs (pass flags after `sync`)",
  "  oc       Delegate to opencode-ctl.mjs when installed (pass flags after `oc`)",
  "  ag       Antigravity composite liveness only",
  "",
  "Flags: --repo <path> --cockpit <t3|opencode|antigravity|claude-code|kilo|codex|generic|all>",
  "       --dry-run --apply --force --json --strict --staged --strict-diff --skip-hooks --skip-verify",
  "       --include-legacy --with-docs --no-docs --with-tests --no-tests --source <dir>",
  "       --ag-home <dir> --index <file> --index-max-age-h <n> --yellow <n> --red <n>",
  "       --age-warn-min <n> --active-window-min <n> --timeout-ms <n> --min-free-gib <n> --redact-paths",
].join("\n");

export async function runCli(argv = process.argv.slice(2), io = {}) {
  const out = io.out || console.log;
  const errOut = io.err || console.error;
  const opts = parseArgs(argv);
  if (opts.help) {
    out(HELP);
    return 0;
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
          dryRun: opts.dryRun,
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
          dryRun: opts.dryRun,
          force: opts.force,
          sourceDir: opts.source,
        });
        if (!result.dryRun && !opts.skipVerify) {
          result.verify = await runVerify({
            repo: opts.repo,
            minSystemFreeGiB: opts.minSystemFreeGiB,
            skipHooks: opts.skipHooks,
          });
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
  if (opts.command === "verify") {
    try {
      const result = await runVerify(opts);
      const redactor = buildRedactor(result.repo);
      const visible = opts.redactPaths ? redactValue(result, redactor) : result;
      if (opts.json) out(JSON.stringify(visible, null, 2));
      else {
        const text = formatVerify(visible);
        out(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      return result.ok ? 0 : 1;
    } catch (e) {
      if (opts.json || isHarnessConfigError(e)) return emitCliError(e);
      throw e;
    }
  }
  if (opts.command === "doctor") {
    try {
      const result = await runDoctor(opts);
      const redactor = buildRedactor(result.repo);
      const visible = opts.redactPaths ? redactValue(result, redactor) : result;
      if (opts.json) out(JSON.stringify(visible, null, 2));
      else {
        const text = formatDoctor(visible);
        out(opts.redactPaths ? redactValue(text, redactor) : text);
      }
      return result.status === "ok" ? 0 : 1;
    } catch (e) {
      if (opts.json || isHarnessConfigError(e)) return emitCliError(e);
      throw e;
    }
  }
  try {
    const report = await collectWakeup(opts);
    const redactor = buildRedactor(opts.repo || process.cwd());
    const visible = opts.redactPaths ? redactValue(report, redactor) : report;
    if (opts.json) out(JSON.stringify(visible, null, 2));
    else {
      const text = formatWakeup(visible);
      out(opts.redactPaths ? redactValue(text, redactor) : text);
    }
    return opts.strict && !report.ok ? 1 : 0;
  } catch (e) {
    if (opts.json || isHarnessConfigError(e)) return emitCliError(e);
    throw e;
  }
}

if (isMainModule(import.meta.url)) {
  runCli()
    .then((code) => { if (typeof code === "number") process.exitCode = code; })
    .catch((err) => {
      console.error(`Error: ${err && err.message ? err.message : String(err)}`);
      process.exitCode = 1;
    });
}
