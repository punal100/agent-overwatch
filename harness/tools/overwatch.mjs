#!/usr/bin/env node
// Unified, versioned wakeup / doctor CLI for Agent Overwatch (zero dependencies).
//
// One deterministic command replaces fragile inline shell one-liners across Windows,
// macOS, and Linux: disk headroom, git + worktree state, audit-guard, inbox watchdog,
// repo-scoped OpenCode telemetry, Antigravity composite liveness, rclone lock state, and
// Drive INDEX freshness. Every probe degrades gracefully and never touches another repo.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainModule, loadHarnessConfig } from "./harness-config.mjs";
import { auditDocs } from "./audit-guard.mjs";
import { collectHealth, scanInboxDetailed, DEFAULT_STALE_READY_SEC } from "./inbox-watchdog.mjs";
import {
  OpenCodeClient,
  CliOpenCodeClient,
  buildScope,
  describeSession,
  chooseDedupKeepers,
  tokenPressure,
  readTokenCount,
  sessionAgeMinutes,
  DEFAULT_BASE_URL,
  evaluatePermissionDwell,
  permissionDwellMs,
  readPermissionDwell,
  writePermissionDwell,
} from "./opencode-ctl.mjs";
import { inspectSyncLock, resolveRcloneConfig } from "./drive-code-sync.mjs";
import { probeT3, compareT3Versions, T3_STATUS } from "./t3-ctl.mjs";

const DEFAULT_ACTIVE_WINDOW_MIN = 5;

function runGit(args, cwd) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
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
  const branch = runGit(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot);
  const head = runGit(["rev-parse", "--short", "HEAD"], repoRoot);
  const status = runGit(["status", "--porcelain", "--untracked-files=all"], repoRoot);
  const lines = status ? status.split(/\r?\n/).filter(Boolean) : [];
  return {
    isRepo: Boolean(branch),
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
    const status = runGit(["-C", wt.path, "status", "--porcelain", "--untracked-files=all"]);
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
    });
    if (listTables.status === 0 && listTables.stdout) {
      const tables = JSON.parse(listTables.stdout);
      for (const row of tables) {
        const name = String((row && row.name) || "");
        if (!/^[A-Za-z0-9_]+$/.test(name)) continue;
        const info = spawnSync("sqlite3", ["-readonly", "-json", dbPath, `PRAGMA table_info("${name}")`], {
          encoding: "utf8",
          timeout: timeoutMs,
        });
        if (info.status !== 0 || !info.stdout) continue;
        const columns = JSON.parse(info.stdout);
        const has = columns.some((column) => String((column && column.name) || "").toLowerCase() === "not_fully_idle");
        if (!has) continue;
        const last = spawnSync("sqlite3", ["-readonly", "-json", dbPath, `SELECT not_fully_idle AS v FROM "${name}" ORDER BY rowid DESC LIMIT 1`], {
          encoding: "utf8",
          timeout: timeoutMs,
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
      const res = spawnSync("tasklist", ["/FI", "IMAGENAME eq Antigravity.exe", "/NH"], { encoding: "utf8", timeout: 4000 });
      if (res.error || res.status !== 0) return null;
      return /Antigravity\.exe/i.test(res.stdout || "");
    }
    const res = spawnSync("pgrep", ["-fl", "Antigravity"], { encoding: "utf8", timeout: 4000 });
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

export function redactValue(value, { repoRoot = null, home = os.homedir(), username = null, tmpDir = os.tmpdir() } = {}) {
  const opts = { repoRoot, home, username, tmpDir };
  if (typeof value === "string") {
    let text = value;
    if (repoRoot) text = text.split(repoRoot).join("<repo>");
    if (home) text = text.split(home).join("<home>");
    if (tmpDir) text = text.split(tmpDir).join("<tmp>");
    if (username && username.length >= 3) text = text.split(username).join("<user>");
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

export async function collectWakeup(opts = {}, { nowMs = Date.now() } = {}) {
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const cfg = loadHarnessConfig(repoRoot);
  const yellow = opts.yellow ?? cfg.tokenPressureYellow ?? 180000;
  const red = opts.red ?? cfg.tokenPressureRed ?? 220000;
  const ageWarnMin = opts.ageWarnMin ?? cfg.agentAgeWarnMin ?? 150;

  const git = gitReport(repoRoot);
  const systemRoot = process.platform === "win32" ? `${process.env.SystemDrive || path.parse(repoRoot).root.replace(/\\$/, "")}\\` : "/";
  const disk = diskReport([systemRoot, repoRoot, os.tmpdir()], { minFreeGiB: cfg.minSystemFreeGiB ?? 25 });
  const worktrees = worktreeReport(repoRoot);
  const audit = auditDocs(repoRoot);
  const inbox = scanInboxDetailed(repoRoot, { nowMs });
  const health = collectHealth(repoRoot, { nowMs });
  const staleThresholdSec = Number.isFinite(Number(cfg.stalePacketWarnSec)) ? Number(cfg.stalePacketWarnSec) : DEFAULT_STALE_READY_SEC;
  const staleReady = inbox.ready.filter((packet) => packet.ageSec >= staleThresholdSec);

  const report = {
    generatedAt: new Date(nowMs).toISOString(),
    repo: repoRoot,
    git,
    disk,
    audit: {
      docsCount: audit.docsCount,
      brokenLinks: audit.brokenLinks.length,
      leaks: audit.leaks.length,
      encodingIssues: audit.encodingIssues.length,
      operatorWordsBytes: audit.owSize,
      underCap: audit.owUnder15KB,
      privacyFindings: audit.privacy ? audit.privacy.findings.length : 0,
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
    inbox: {
      ready: inbox.ready.length,
      settling: inbox.settling.length,
      staging: inbox.staged.length,
      staleReady: staleReady.map((p) => p.id),
      watcherAlive: Boolean(health.watcher && health.watcher.alive),
    },
    opencode: null,
    antigravity: null,
    t3: null,
    warnings: [],
    drive: {
      lock: inspectSyncLock(),
      index: driveIndexReport({ indexPath: findDriveIndex(repoRoot, opts.index), maxAgeHours: opts.indexMaxAgeHours ?? cfg.driveIndexMaxAgeHours ?? 24, nowMs }),
    },
  };

  const openCodeTransport = cfg.openCodeTransport || "auto";
  try {
    const scope = buildScope(repoRoot);
    // Read-only wakeup is HTTP-only in auto mode: it must never spawn a stopped OpenCode
    // daemon. CLI transport runs only when the operator explicitly selects it.
    const client = opts.openCodeClient || (openCodeTransport === "cli"
      ? new CliOpenCodeClient({
          env: process.env,
          timeoutMs: cfg.openCodeCliTimeoutMs || 60000,
          cwd: repoRoot,
        })
      : new OpenCodeClient({
          baseUrl: (process.env.OPENCODE_SERVER_URL || DEFAULT_BASE_URL).replace(/\/+$/, ""),
          password: process.env.OPENCODE_SERVER_PASSWORD || "",
          timeoutMs: opts.timeoutMs || cfg.openCodeProbeTimeoutMs || 4000,
        }));
    const sessions = await client.scopedActive(scope);
    const described = [];
    const dwellMs = permissionDwellMs(cfg);
    const dwellSeen = readPermissionDwell(repoRoot);
    const dwellState = {};
    let permissionBlocked = 0;
    for (const info of sessions) {
      let usage = null;
      try {
        usage = await client.request("GET", `/api/experimental/session/${encodeURIComponent(info.id)}/context/usage`);
      } catch {}
      described.push(describeSession(info, { yellow, red, usage, nowMs }));
      // Dwell-gated: a request seen for the first time is transient, so one instantaneous
      // poll can never raise PERMISSION_BLOCKED. Failures here never mask liveness.
      try {
        const res = await client.request("GET", `/api/session/${encodeURIComponent(info.id)}/permission`);
        const pending = res && Array.isArray(res.data) ? res.data : [];
        const dwell = evaluatePermissionDwell(pending, dwellSeen[info.id], { nowMs, dwellMs });
        dwellState[info.id] = dwell.next;
        permissionBlocked += dwell.settled.length;
      } catch {}
    }
    writePermissionDwell(repoRoot, dwellState);
    const dedupPlans = chooseDedupKeepers(sessions);
    report.opencode = {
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
    report.opencode = { reachable: false, message: err && err.message ? err.message : String(err) };
  }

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

  try {
    const t3TimeoutMs = cfg.t3CliTimeoutMs || 5000;
    report.t3 = opts.t3Probe
      ? await opts.t3Probe({ repoRoot, cfg, timeoutMs: t3TimeoutMs, nowMs })
      : await probeT3({
          repoRoot,
          cfg,
          timeoutMs: t3TimeoutMs,
          runner: opts.t3Runner,
          git: opts.gitRunner,
          t3Bin: opts.t3Bin,
          nowMs,
        });
  } catch (err) {
    report.t3 = {
      status: T3_STATUS.DEGRADED,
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
  if (report.audit.aiPackets > 0) critical.push("AI_PACKET_POLLUTION");
  if (report.opencode && report.opencode.reachable && report.opencode.duplicateGroups.length > 0) critical.push("DUPLICATE_WRITERS");
  if (report.opencode && report.opencode.reachable && report.opencode.permissionBlocked > 0) critical.push("PERMISSION_BLOCKED");
  if (report.opencode && report.opencode.reachable && report.opencode.sessions.some((s) => s.pressure === "RED")) critical.push("CONTEXT_RED");
  if (report.antigravity && report.antigravity.pressure === "RED") critical.push("ANTIGRAVITY_RED");
  if (report.inbox.staleReady.length > 0 && !report.inbox.watcherAlive) critical.push("STALE_INBOX_NO_WATCHER");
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
  lines.push(`Repo: ${report.repo} (${g.branch || "detached"} @ ${g.head || "?"}; dirty ${g.dirtyTracked})`);
  for (const row of report.disk.rows) {
    lines.push(`Disk: ${row.path} free=${row.freeGiB === null ? "?" : row.freeGiB} GiB${row.low ? " LOW" : ""}`);
  }
  const a = report.audit;
  lines.push(`Audit: docs=${a.docsCount} broken=${a.brokenLinks} leaks=${a.leaks} encoding=${a.encodingIssues} privacyFindings=${a.privacyFindings} aiPackets=${a.aiPackets} operator-words=${a.operatorWordsBytes}B${a.underCap ? "" : " OVER-CAP"}`);
  const w = report.worktrees;
  lines.push(`Worktrees: ${w.count}${w.superseded.length ? ` | superseded: ${w.superseded.join(", ")}` : ""}${w.dirty.length ? ` | dirty: ${w.dirty.join(", ")}` : ""}${w.removable.length ? ` | removable: ${w.removable.join(", ")}` : ""}`);
  const i = report.inbox;
  lines.push(`Inbox: ready=${i.ready} settling=${i.settling} staging=${i.staging} watcher=${i.watcherAlive ? "alive" : "down"}${i.staleReady.length ? ` STALE=${i.staleReady.join(",")}` : ""}`);
  if (report.opencode && report.opencode.reachable) {
    const o = report.opencode;
    lines.push(`OpenCode: ${o.count} active${o.duplicateGroups.length ? ` | DUPLICATES: ${o.duplicateGroups.map((d) => d.directory).join(", ")}` : ""}${o.permissionBlocked > 0 ? ` | BLOCKED: ${o.permissionBlocked}` : ""}`);
    for (const s of o.sessions) {
      lines.push(`  ${s.id} | ${s.ageMinutes}m${s.ageWarning ? " AGE-WARN" : ""} | ${s.pressure} ${s.tokens === null ? "?" : s.tokens} | ${s.model} | ${s.directory}`);
    }
  } else if (report.opencode) {
    lines.push(`OpenCode: unreachable (${report.opencode.message})`);
  }
  const ag = report.antigravity;
  if (ag) {
    if (ag.status === "UNKNOWN") lines.push(`Antigravity: UNKNOWN (${ag.reason})`);
    else lines.push(`Antigravity: ${ag.status} composite=${JSON.stringify(ag.composite)} tokens=${ag.tokens === null ? "?" : ag.tokens} ${ag.pressure} lastWrite=${ag.lastWriteMinutes}m`);
  }
  const t3 = report.t3;
  if (t3) {
    if (t3.status === T3_STATUS.OK) {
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

async function resolveDoctorToolFiles(toolDir) {
  // Source checkouts share TOOL_FILES with the installer so the required-tool list can
  // never diverge. Installed projects copy only scripts/agent/*, so fall back to the
  // installed .mjs set rather than a hardcoded second list.
  try {
    const installerUrl = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "installer", "install.mjs")).href;
    const installer = await import(installerUrl);
    if (Array.isArray(installer.TOOL_FILES) && installer.TOOL_FILES.length > 0) return installer.TOOL_FILES;
  } catch {}
  try {
    return fs.readdirSync(toolDir).filter((name) => name.endsWith(".mjs")).sort();
  } catch {
    return [];
  }
}

export async function runDoctor(opts = {}) {
  const repoRoot = path.resolve(opts.repo || process.cwd());
  const cfg = loadHarnessConfig(repoRoot);
  const checks = [];
  const add = (name, status, detail) => checks.push({ name, status, detail });

  const nodeMajor = Number.parseInt(process.versions.node.split(".")[0], 10);
  add("node>=20", nodeMajor >= 20 ? "PASS" : "FAIL", process.versions.node);
  add("git", runGit(["--version"], repoRoot) ? "PASS" : "FAIL", runGit(["--version"], repoRoot) || "missing");

  const gitInfo = gitReport(repoRoot);
  add("git-repo", gitInfo.isRepo ? "PASS" : "FAIL", gitInfo.isRepo ? `${gitInfo.branch} @ ${gitInfo.head}` : "not a git repository");

  const rcloneVersion = spawnSync("rclone", ["version"], { encoding: "utf8" });
  add("rclone", !rcloneVersion.error && rcloneVersion.status === 0 ? "PASS" : "WARN", rcloneVersion.stdout ? rcloneVersion.stdout.split(/\r?\n/)[0] : "not found");
  add("rclone-config", resolveRcloneConfig() ? "PASS" : "WARN", "resolved without reading credentials");

  const toolDir = fs.existsSync(path.join(repoRoot, "scripts", "agent"))
    ? path.join(repoRoot, "scripts", "agent")
    : path.dirname(fileURLToPath(import.meta.url));
  const required = await resolveDoctorToolFiles(toolDir);
  const missing = required.filter((name) => !fs.existsSync(path.join(toolDir, name)));
  add("scripts/agent", missing.length === 0 ? "PASS" : "FAIL", missing.length === 0 ? `${required.length} tools present` : `missing ${missing.join(", ")}`);

  const handoff = fs.existsSync(path.join(repoRoot, "_handoff", "inbox"));
  add("handoff-inbox", handoff ? "PASS" : "WARN", handoff ? "_handoff/inbox present" : "run `agent-overwatch init`");

  const disk = diskReport([repoRoot], { minFreeGiB: cfg.minSystemFreeGiB ?? 25 });
  const low = disk.rows.some((row) => row.low);
  add("disk-headroom", low ? "FAIL" : "PASS", `${disk.rows[0] ? disk.rows[0].freeGiB : "?"} GiB free`);

  const lock = inspectSyncLock();
  add("drive-lock", !lock.present ? "PASS" : "WARN", lock.present ? `${lock.alive ? "held" : "stale"} by pid ${lock.pid}` : "free");

  const agHome = resolveAntigravityHome({ agHome: opts.agHome });
  add("antigravity-data", agHome ? "PASS" : "WARN", agHome || "not found (pass --ag-home)");

  let t3 = opts.t3 || null;
  if (!t3) {
    try {
      t3 = await probeT3({
        repoRoot,
        cfg,
        timeoutMs: cfg.t3CliTimeoutMs || 5000,
        runner: opts.t3Runner,
        git: opts.gitRunner,
        t3Bin: opts.t3Bin,
      });
    } catch (err) {
      t3 = { status: T3_STATUS.DEGRADED, bin: null, version: null, reachable: false, reason: err && err.message ? err.message : String(err) };
    }
  }
  const t3Usable = t3.status !== T3_STATUS.ABSENT && t3.status !== T3_STATUS.UNSUPPORTED_SHIM;
  add("t3-cli", t3Usable ? "PASS" : "WARN", t3.bin || t3.reason || "not found (optional)");
  const t3VersionOk = Boolean(t3.version) && compareT3Versions(t3.version, cfg.t3MinVersion || "0.1.0") >= 0;
  add("t3-version", t3VersionOk ? "PASS" : "WARN", t3.version ? `${t3.version} (min ${cfg.t3MinVersion || "0.1.0"})` : "not available");
  add("t3-auth", t3.reachable ? "PASS" : "WARN", t3.reachable ? "local CLI reachable" : t3.reason || "not reachable (optional)");

  const audit = auditDocs(repoRoot);
  add("privacy-audit", audit.leaks.length === 0 ? "PASS" : "FAIL", audit.leaks.length === 0 ? "0 leaks" : `${audit.leaks.length} leaks: ${audit.leaks.slice(0, 5).join(" | ")}`);
  add("doc-links", audit.brokenLinks.length === 0 ? "PASS" : "FAIL", `${audit.brokenLinks.length} broken`);
  add("ai-packets", !audit.aiPackets || audit.aiPackets.length === 0 ? "PASS" : "FAIL", `${audit.aiPackets ? audit.aiPackets.length : 0} polluted operator-words entries`);

  const failed = checks.filter((c) => c.status === "FAIL");
  return { status: failed.length === 0 ? "ok" : "failed", repo: repoRoot, checks, failed: failed.map((c) => c.name) };
}

export function formatDoctor(result) {
  const lines = [`Agent Overwatch doctor - ${result.repo}`];
  for (const check of result.checks) lines.push(`  [${check.status}] ${check.name}: ${check.detail}`);
  lines.push(result.status === "ok" ? "Doctor: OK" : `Doctor: FAILED (${result.failed.join(", ")})`);
  return lines.join("\n");
}

function requireVal(argv, idx, flag) {
  const value = argv[idx + 1];
  if (value === undefined || value.startsWith("-")) throw new Error(`Missing value for ${flag}.`);
  return value;
}

function parseArgs(argv) {
  const opts = {
    command: "wakeup",
    repo: process.cwd(),
    json: false,
    strict: false,
    agHome: null,
    index: null,
    indexMaxAgeHours: null,
    yellow: null,
    red: null,
    ageWarnMin: null,
    activeWindowMin: DEFAULT_ACTIVE_WINDOW_MIN,
    timeoutMs: 4000,
    passthrough: [],
  };
  let i = 0;
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (!opts.commandExplicit && ["wakeup", "doctor", "sync", "oc", "t3", "ag"].includes(a)) {
      opts.command = a;
      opts.commandExplicit = true;
      if (a === "sync" || a === "oc" || a === "t3") {
        opts.passthrough = argv.slice(i + 1);
        break;
      }
      continue;
    }
    if (a === "--repo") opts.repo = path.resolve(requireVal(argv, i++, "--repo"));
    else if (a === "--json") opts.json = true;
    else if (a === "--strict") opts.strict = true;
    else if (a === "--ag-home") opts.agHome = path.resolve(requireVal(argv, i++, "--ag-home"));
    else if (a === "--index") opts.index = requireVal(argv, i++, "--index");
    else if (a === "--index-max-age-h") opts.indexMaxAgeHours = Number(requireVal(argv, i++, "--index-max-age-h"));
    else if (a === "--yellow") opts.yellow = Number(requireVal(argv, i++, "--yellow"));
    else if (a === "--red") opts.red = Number(requireVal(argv, i++, "--red"));
    else if (a === "--age-warn-min") opts.ageWarnMin = Number(requireVal(argv, i++, "--age-warn-min"));
    else if (a === "--active-window-min") opts.activeWindowMin = Number(requireVal(argv, i++, "--active-window-min"));
    else if (a === "--timeout-ms") opts.timeoutMs = Number(requireVal(argv, i++, "--timeout-ms"));
    else if (a === "--redact-paths") opts.redactPaths = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else throw new Error(`Unknown option "${a}". Run with --help for usage.`);
  }
  return opts;
}

export const HELP = [
  "Usage: node scripts/agent/overwatch.mjs <wakeup|doctor|sync|oc|t3|ag> [flags]",
  "",
  "  wakeup   Full status sweep (disk, git, worktrees, audit, inbox, OpenCode, Antigravity, T3, Drive)",
  "  doctor   Environment and installation checks",
  "  sync     Delegate to drive-code-sync.mjs (pass flags after `sync`)",
  "  oc       Delegate to opencode-ctl.mjs (pass flags after `oc`)",
  "  t3       Delegate to t3-ctl.mjs (pass flags after `t3`)",
  "  ag       Antigravity composite liveness only",
  "",
  "Flags: --repo <path> --json --strict --ag-home <dir> --index <file>",
  "       --index-max-age-h <n> --yellow <n> --red <n> --age-warn-min <n>",
  "       --active-window-min <n> --timeout-ms <n> --redact-paths",
].join("\n");

export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  if (opts.help) {
    console.log(HELP);
    return 0;
  }
  if (opts.command === "sync") {
    const mod = await import("./drive-code-sync.mjs");
    const syncOpts = mod.parseSyncArgs(opts.passthrough);
    if (syncOpts.help) { console.log(mod.SYNC_HELP); return 0; }
    return mod.runSync(syncOpts);
  }
  if (opts.command === "oc") {
    const mod = await import("./opencode-ctl.mjs");
    return mod.runCli(opts.passthrough);
  }
  if (opts.command === "t3") {
    const mod = await import("./t3-ctl.mjs");
    return mod.runT3Cli(opts.passthrough);
  }
  if (opts.command === "ag") {
    const ag = await inspectAntigravity({ agHome: opts.agHome, activeWindowMin: opts.activeWindowMin });
    if (opts.json) console.log(JSON.stringify(ag, null, 2));
    else if (ag.status === "UNKNOWN") console.log(`Antigravity: UNKNOWN (${ag.reason})`);
    else console.log(`Antigravity: ${ag.status} composite=${JSON.stringify(ag.composite)} tokens=${ag.tokens === null ? "?" : ag.tokens} ${ag.pressure} lastWrite=${ag.lastWriteMinutes}m`);
    return 0;
  }
  if (opts.command === "doctor") {
    const result = await runDoctor(opts);
    const visible = opts.redactPaths ? redactValue(result, { repoRoot: result.repo, home: os.homedir() }) : result;
    if (opts.json) console.log(JSON.stringify(visible, null, 2));
    else console.log(formatDoctor(visible));
    return result.status === "ok" ? 0 : 1;
  }
  const report = await collectWakeup(opts);
  const redactor = {
    repoRoot: path.resolve(opts.repo || process.cwd()),
    home: os.homedir(),
    username: (() => { try { return os.userInfo().username; } catch { return null; } })(),
  };
  const visible = opts.redactPaths ? redactValue(report, redactor) : report;
  if (opts.json) console.log(JSON.stringify(visible, null, 2));
  else {
    const text = formatWakeup(visible);
    console.log(opts.redactPaths ? redactValue(text, redactor) : text);
  }
  return opts.strict && !report.ok ? 1 : 0;
}

if (isMainModule(import.meta.url)) {
  runCli()
    .then((code) => { if (typeof code === "number") process.exitCode = code; })
    .catch((err) => {
      console.error(`Error: ${err && err.message ? err.message : String(err)}`);
      process.exitCode = 1;
    });
}
