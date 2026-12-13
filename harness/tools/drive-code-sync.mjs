#!/usr/bin/env node
// Git-whitelist Google Drive code sync (zero dependencies, cross-platform).
//
// The remote is a strict mirror of `git ls-files`: the tracked file list is filtered in
// JavaScript (secrets, binaries, heavy artifacts) before it is written to a UTF-8 no-BOM
// forward-slash list and handed to `rclone sync --files-from-raw --delete-excluded`.
// Empty lists and oversized payloads abort before rclone starts (anti-wipe), a machine-wide
// lock prevents cross-repo contention, and credentials are never read or printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { isMainModule, loadHarnessConfig, cleanGitEnv } from "./harness-config.mjs";

export const LOCK_FILE_NAME = "agent-overwatch-drive-sync.lock";
export const DEFAULT_MAX_MIB = 250;
export const DEFAULT_TRANSFERS = 3;
export const DEFAULT_CHECKERS = 6;
export const DEFAULT_PACER_MIN_SLEEP = "100ms";
const LOCK_POLL_INTERVAL_MS = 1000;

const SECRET_PATTERNS = [
  { reason: "env-file", re: /(^|\/)\.env(?:$|\.[^/]*$)/i },
  { reason: "credential-file", re: /(^|\/)(?:\.npmrc|\.netrc|\.git-credentials|\.pgpass|credentials\.json|secrets?\.(?:json|ya?ml|toml))$/i },
  { reason: "private-key", re: /\.(?:pem|key|p12|pfx|jks|keystore|ppk)$/i },
  { reason: "ssh-key", re: /(^|\/)(?:id_rsa|id_ed25519|id_ecdsa)(?:\.pub)?$/i },
  { reason: "cloud-config", re: /(^|\/)rclone\.conf$/i },
];

const BINARY_PATTERNS = [
  { reason: "archive", re: /\.(?:zip|7z|rar|tar|gz|tgz|bz2|xz|iso|dmg|msi)$/i },
  { reason: "executable", re: /\.(?:exe|dll|so|dylib|bin|dat|class|o|a|lib)$/i },
  { reason: "database", re: /\.(?:db|sqlite|sqlite3|mdb)$/i },
  { reason: "model-weight", re: /\.(?:onnx|pt|pth|safetensors|ckpt|gguf)$/i },
  { reason: "media", re: /\.(?:mp4|mov|mkv|avi|webm|wav|flac|mp3|psd|ai|blend|fbx|glb|gltf)$/i },
  { reason: "font-or-image", re: /\.(?:png|jpe?g|gif|webp|ico|bmp|tiff?|pdf|woff2?|ttf|otf)$/i },
];

const HEAVY_DIR_PATTERNS = [
  { reason: "vcs-or-vendor", re: /(^|\/)(?:\.git|node_modules|bower_components|\.venv|venv|__pycache__|\.pytest_cache)(\/|$)/ },
  { reason: "build-output", re: /(^|\/)(?:target|dist|build|coverage|out|\.cache|\.temp|\.next|\.nuxt|\.turbo)(\/|$)/i },
];

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === "EPERM");
  }
}

function sleepSync(ms) {
  const sab = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(sab), 0, 0, Math.max(1, ms));
}

export function classifyTrackedFile(relPath) {
  const rel = String(relPath || "").replace(/\\/g, "/");
  for (const group of [SECRET_PATTERNS, BINARY_PATTERNS, HEAVY_DIR_PATTERNS]) {
    for (const rule of group) {
      if (rule.re.test(rel)) return { excluded: true, reason: rule.reason };
    }
  }
  return { excluded: false, reason: null };
}

export function collectWhitelist(repoRoot, { excludeRegexes = [], forceInclude = [], maxFileSize = 25 * 1024 * 1024 } = {}) {
  const root = path.resolve(repoRoot);
  let raw;
  try {
    raw = execFileSync("git", ["ls-files", "-z"], {
      cwd: root,
      env: cleanGitEnv(),
      encoding: "buffer",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
  } catch (err) {
    throw new Error(`git ls-files failed in "${root}": ${err && err.message ? err.message : String(err)}`);
  }
  const entries = raw.toString("utf8").split("\u0000").filter(Boolean);
  const allow = new Set(forceInclude.map((p) => String(p).replace(/\\/g, "/")));
  const files = [];
  const skipped = [];
  let totalBytes = 0;

  for (const entry of entries) {
    const rel = entry.replace(/\\/g, "/");
    if (!rel || rel.includes("\n") || rel.includes("\r") || rel.includes("\u0000")) {
      skipped.push({ path: rel, reason: "unsafe-filename" });
      continue;
    }
    const verdict = classifyTrackedFile(rel);
    const forced = allow.has(rel);
    if (verdict.excluded && !forced) {
      skipped.push({ path: rel, reason: verdict.reason });
      continue;
    }
    if (verdict.excluded && forced && SECRET_PATTERNS.some((rule) => rule.re.test(rel))) {
      skipped.push({ path: rel, reason: "secret-never-overridable" });
      continue;
    }
    if (!forced) {
      let userExcluded = null;
      for (const re of excludeRegexes) {
        if (re.test(rel)) {
          userExcluded = "user-exclude";
          break;
        }
      }
      if (userExcluded) {
        skipped.push({ path: rel, reason: userExcluded });
        continue;
      }
    }
    if (path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) {
      skipped.push({ path: rel, reason: "absolute-path" });
      continue;
    }
    const relative = path.relative(root, path.resolve(root, rel));
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || relative.startsWith("../") || path.isAbsolute(relative)) {
      skipped.push({ path: rel, reason: "escapes-repo" });
      continue;
    }
    const full = path.join(root, rel);
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch {
      skipped.push({ path: rel, reason: "missing" });
      continue;
    }
    if (stat.isSymbolicLink()) {
      skipped.push({ path: rel, reason: "symlink" });
      continue;
    }
    if (!stat.isFile()) {
      skipped.push({ path: rel, reason: "not-a-file" });
      continue;
    }
    if (stat.size > maxFileSize) {
      skipped.push({ path: rel, reason: "too-large" });
      continue;
    }
    files.push({ path: rel, bytes: stat.size });
    totalBytes += stat.size;
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, skipped, totalBytes };
}

export function writeFileList(files, { dir = os.tmpdir(), name } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const fileName = name || `agent-overwatch-files-${process.pid}-${Date.now()}.txt`;
  const target = path.join(dir, fileName);
  const content = `${files.map((f) => f.path).join("\n")}\n`;
  fs.writeFileSync(target, content, { encoding: "utf8", mode: 0o600 });
  const buffer = fs.readFileSync(target);
  if (buffer.length === 0) throw new Error("Refusing to use an empty --files-from-raw list.");
  if (buffer[0] === 0xef) throw new Error("File list starts with a UTF-8 BOM; rclone would silently skip the first path.");
  if (buffer.includes(0x0d)) throw new Error("File list contains CR; --files-from-raw preserves it as part of the filename.");
  if (buffer.includes(0x00)) throw new Error("File list contains NUL; use --files-from0 if NUL names are required.");
  if (buffer[buffer.length - 1] !== 0x0a) throw new Error("File list must end with a newline.");
  return target;
}

const EMPTY_LOCK_GRACE_MS = 5000;
const MAX_LOCK_RECLAIM_ATTEMPTS = 8;

function createLockFileAtomically(target, jsonPayload) {
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${target}.init.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`;
  fs.writeFileSync(tmp, jsonPayload, { encoding: "utf8", mode: 0o600 });
  try {
    fs.linkSync(tmp, target);
    return true;
  } catch (err) {
    if (err && err.code === "EEXIST") return false;
    if (err && (err.code === "EXDEV" || err.code === "EPERM" || err.code === "ENOTSUP" || err.code === "ENOSYS")) {
      try {
        fs.writeFileSync(target, jsonPayload, { encoding: "utf8", flag: "wx", mode: 0o600 });
        return true;
      } catch (wxErr) {
        if (wxErr && wxErr.code === "EEXIST") return false;
        throw wxErr;
      }
    }
    throw err;
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {}
  }
}

export function acquireSyncLock({ lockPath, waitSec = 0, repoRoot = process.cwd(), nowMs = Date.now(), emptyGraceMs = EMPTY_LOCK_GRACE_MS } = {}) {
  const target = lockPath || path.join(os.tmpdir(), LOCK_FILE_NAME);
  const payload = {
    pid: process.pid,
    host: os.hostname(),
    repo: path.resolve(repoRoot),
    startedAt: new Date(nowMs).toISOString(),
    tool: "drive-code-sync",
  };
  const jsonPayload = JSON.stringify(payload);
  const deadline = Date.now() + Math.max(0, waitSec) * 1000;
  let reclaimAttempts = 0;
  for (;;) {
    if (createLockFileAtomically(target, jsonPayload)) {
      return { acquired: true, lockPath: target, pid: process.pid };
    }
    let existing = null;
    let stat = null;
    try {
      stat = fs.lstatSync(target);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        continue;
      }
    }
    if (stat && stat.isFile() && !stat.isSymbolicLink() && stat.size > 0) {
      try {
        existing = JSON.parse(fs.readFileSync(target, "utf8"));
      } catch {}
    }
    const existingPid = existing && Number.isInteger(existing.pid) ? existing.pid : null;
    let alive = existingPid ? isPidAlive(existingPid) : false;
    if (!existing && stat && stat.isFile() && !stat.isSymbolicLink()) {
      const ageMs = Date.now() - stat.mtimeMs;
      if (emptyGraceMs > 0 && ageMs < emptyGraceMs) {
        alive = true;
      }
    }
    if (!alive) {
      reclaimAttempts++;
      const tombstone = `${target}.stale.${process.pid}.${Date.now()}`;
      try {
        fs.renameSync(target, tombstone);
      } catch {}
      try {
        fs.unlinkSync(tombstone);
      } catch {}
      if (reclaimAttempts < MAX_LOCK_RECLAIM_ATTEMPTS && Date.now() < deadline) {
        continue;
      }
      if (createLockFileAtomically(target, jsonPayload)) {
        return { acquired: true, lockPath: target, pid: process.pid };
      }
      if (Date.now() >= deadline || reclaimAttempts >= MAX_LOCK_RECLAIM_ATTEMPTS) {
        return { acquired: false, lockPath: target, existingPid, existingRepo: existing && existing.repo };
      }
      continue;
    }
    if (Date.now() >= deadline) {
      return { acquired: false, lockPath: target, existingPid, existingRepo: existing && existing.repo };
    }
    sleepSync(Math.min(LOCK_POLL_INTERVAL_MS, Math.max(10, deadline - Date.now())));
  }
}

export function releaseSyncLock(lockPath) {
  if (!lockPath || !fs.existsSync(lockPath)) return;
  try {
    const existing = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (existing.pid === process.pid) fs.unlinkSync(lockPath);
  } catch {}
}

export function inspectSyncLock({ lockPath, nowMs = Date.now() } = {}) {
  const target = lockPath || path.join(os.tmpdir(), LOCK_FILE_NAME);
  try {
    const stat = fs.lstatSync(target);
    if (!stat.isFile() || stat.isSymbolicLink()) return { present: false };
  } catch {
    return { present: false };
  }
  try {
    const existing = JSON.parse(fs.readFileSync(target, "utf8"));
    const pid = Number.isInteger(existing.pid) ? existing.pid : null;
    return {
      present: true,
      alive: Boolean(pid && isPidAlive(pid)),
      pid,
      repo: typeof existing.repo === "string" ? existing.repo : null,
      startedAt: typeof existing.startedAt === "string" ? existing.startedAt : null,
      ageSec: typeof existing.startedAt === "string"
        ? Math.max(0, Math.round((nowMs - Date.parse(existing.startedAt)) / 1000))
        : null,
    };
  } catch {
    return { present: true, alive: false, pid: null, repo: null, startedAt: null, ageSec: null };
  }
}

export function listRcloneConfigs({ env = process.env, home = os.homedir(), platform = process.platform } = {}) {
  const candidates = [];
  if (env.RCLONE_CONFIG) candidates.push(env.RCLONE_CONFIG);
  if (platform === "win32" && env.APPDATA) candidates.push(path.join(env.APPDATA, "rclone", "rclone.conf"));
  if (env.XDG_CONFIG_HOME) candidates.push(path.join(env.XDG_CONFIG_HOME, "rclone", "rclone.conf"));
  candidates.push(path.join(home, ".config", "rclone", "rclone.conf"));
  if (platform === "win32" && env.LOCALAPPDATA) candidates.push(path.join(env.LOCALAPPDATA, "rclone", "rclone.conf"));
  candidates.push(path.join(home, ".rclone.conf"));
  const found = [];
  const seen = new Set();
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) found.push(candidate);
    } catch {}
  }
  return found;
}

export function rcloneConfigCandidates({ env = process.env, home = os.homedir(), platform = process.platform } = {}) {
  return [
    "--config <path>",
    env.RCLONE_CONFIG ? "RCLONE_CONFIG" : null,
    platform === "win32" && env.APPDATA ? path.join(env.APPDATA, "rclone", "rclone.conf") : null,
    env.XDG_CONFIG_HOME ? path.join(env.XDG_CONFIG_HOME, "rclone", "rclone.conf") : null,
    path.join(home, ".config", "rclone", "rclone.conf"),
    path.join(home, ".rclone.conf"),
  ].filter(Boolean);
}

export function resolveRcloneConfig(opts = {}) {
  const found = listRcloneConfigs(opts);
  return found.length > 0 ? found[0] : null;
}

export function buildChildEnv(env = process.env, platform = process.platform, home = os.homedir()) {
  const out = { ...env };
  // Target-platform separators, never the host's: a simulated win32 environment built on
  // Linux or macOS must still produce backslashes, and a posix environment keeps forward slashes.
  const joinPath = platform === "win32" ? path.win32.join : path.posix.join;
  if (platform === "win32") {
    if (!out.USERPROFILE) out.USERPROFILE = out.HOME || home;
    if (!out.HOME) out.HOME = out.USERPROFILE;
    if (!out.APPDATA && out.USERPROFILE) out.APPDATA = joinPath(out.USERPROFILE, "AppData", "Roaming");
    if (!out.LOCALAPPDATA && out.USERPROFILE) out.LOCALAPPDATA = joinPath(out.USERPROFILE, "AppData", "Local");
    if (!out.TEMP) out.TEMP = os.tmpdir();
    if (!out.TMP) out.TMP = out.TEMP;
  } else {
    if (!out.HOME) out.HOME = home;
    if (!out.XDG_CONFIG_HOME && out.HOME) out.XDG_CONFIG_HOME = joinPath(out.HOME, ".config");
  }
  return out;
}

export function buildRcloneArgs({
  mode = "copy",
  source,
  remote,
  listPath,
  configPath = null,
  transfers = DEFAULT_TRANSFERS,
  checkers = DEFAULT_CHECKERS,
  pacerMinSleep = DEFAULT_PACER_MIN_SLEEP,
  dryRun = false,
} = {}) {
  const verb = mode === "sync" ? "sync" : "copy";
  const args = [verb, source, remote, "--files-from-raw", listPath];
  if (verb === "sync") args.push("--delete-excluded");
  args.push(`--transfers=${transfers}`, `--checkers=${checkers}`, "--fast-list");
  args.push(`--drive-pacer-min-sleep=${pacerMinSleep}`, "--tpslimit=8");
  args.push("--stats=30s", "--stats-one-line");
  if (dryRun) args.push("--dry-run", "-v");
  if (configPath) args.push("--config", configPath);
  return args;
}

export function validateRemote(remote) {
  const value = String(remote || "").trim();
  const match = /^([^:\s]+):(.*)$/.exec(value);
  if (!match) throw new Error('--remote must look like "<remote>:<subdir>" (for example "gdrive:Projects/<Project>/code").');
  const subdir = match[2].replace(/^\/+|\/+$/g, "");
  if (!subdir || subdir === ".") {
    throw new Error("Refusing a remote-root destination; --remote needs a non-empty subdirectory.");
  }
  const segments = subdir.split("/");
  if (segments.some((segment) => segment === "..")) throw new Error("Refusing a --remote subdirectory containing '..'.");
  if (/[<>]/.test(value)) throw new Error("Replace <placeholder> segments in --remote with your real remote path.");
  return `${match[1]}:${subdir}`;
}

export function evaluateGuards({
  fileCount,
  totalBytes,
  maxMiB,
  force = false,
  maxFiles = 50000,
  minFiles = 10,
  lastCount = null,
  minRatio = 0.5,
}) {
  if (fileCount === 0) {
    return { ok: false, code: "EMPTY_LIST_ABORT", message: "Refusing to sync an empty file list (this would delete or skip the whole remote copy)." };
  }
  if (fileCount < minFiles && !force) {
    return { ok: false, code: "MIN_FILES_ABORT", message: `Refusing to sync only ${fileCount} files (< --min-files ${minFiles}); pass --force to override.` };
  }
  if (fileCount > maxFiles && !force) {
    return { ok: false, code: "FILE_COUNT_ABORT", message: `Refusing to sync ${fileCount} files (> ${maxFiles}); pass --force to override.` };
  }
  if (Number.isFinite(lastCount) && lastCount > 0 && fileCount < lastCount * minRatio && !force) {
    return {
      ok: false,
      code: "SHRINK_ABORT",
      message: `Refusing to sync ${fileCount} files after a previous ${lastCount} (>50% shrink); pass --force to override.`,
    };
  }
  const maxBytes = maxMiB * 1024 * 1024;
  if (totalBytes > maxBytes && !force) {
    return {
      ok: false,
      code: "PAYLOAD_CAP_ABORT",
      message: `Refusing to sync ${(totalBytes / 1024 ** 2).toFixed(1)} MiB (> ${maxMiB} MiB); pass --force to override.`,
    };
  }
  return { ok: true };
}

export function parseSyncArgs(argv) {
  const opts = {
    repo: process.cwd(),
    remote: null,
    maxMiB: null,
    force: false,
    waitSec: null,
    apply: false,
    json: false,
    keepList: false,
    rclone: "rclone",
    config: null,
    transfers: DEFAULT_TRANSFERS,
    checkers: DEFAULT_CHECKERS,
    pacerMinSleep: DEFAULT_PACER_MIN_SLEEP,
    exclude: [],
    include: [],
    pruneRemote: false,
    minFiles: 10,
    maxFileSizeMiB: 25,
    maxDeletePct: 5,
    allowMassDelete: false,
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("-")) throw new Error(`Missing value for ${a}.`);
      i++;
      return value;
    };
    if (a === "--repo") opts.repo = path.resolve(val());
    else if (a === "--remote") opts.remote = val();
    else if (a === "--max-mib") opts.maxMiB = Number(val());
    else if (a === "--wait-sec") opts.waitSec = Number(val());
    else if (a === "--force") opts.force = true;
    else if (a === "--apply") opts.apply = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--keep-list") opts.keepList = true;
    else if (a === "--rclone") opts.rclone = val();
    else if (a === "--config") opts.config = val();
    else if (a === "--transfers") opts.transfers = Number(val());
    else if (a === "--checkers") opts.checkers = Number(val());
    else if (a === "--pacer-min-sleep") opts.pacerMinSleep = val();
    else if (a === "--exclude") opts.exclude.push(new RegExp(val(), "i"));
    else if (a === "--include") opts.include.push(val());
    else if (a === "--prune-remote" || a === "--mirror") opts.pruneRemote = true;
    else if (a === "--min-files") opts.minFiles = Number(val());
    else if (a === "--max-file-size-mib") opts.maxFileSizeMiB = Number(val());
    else if (a === "--max-delete-pct") opts.maxDeletePct = Number(val());
    else if (a === "--allow-mass-delete") opts.allowMassDelete = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else throw new Error(`Unknown option "${a}". Run with --help for usage.`);
  }
  return opts;
}

export const SYNC_HELP = [
  "Usage: node scripts/agent/drive-code-sync.mjs --repo <path> --remote <name:subdir> [flags]",
  "",
  "  --apply                 Actually run rclone (default: print the plan only)",
  "  --prune-remote          Mirror deletes with `sync --delete-excluded` (default: `copy`, no deletes)",
  "  --max-mib <N>           Payload cap in MiB (default 250, see .agent-harness.json)",
  "  --min-files <N>         Abort below N files (default 10)",
  "  --force                 Override the min-files / payload / count cap (never the empty-list guard)",
  "  --wait-sec <N>          Queue behind the machine-wide lock for up to N seconds",
  "  --config <path>         Explicit rclone.conf path (never read or printed)",
  "  --transfers <N>         rclone transfers (default 3)",
  "  --checkers <N>          rclone checkers (default 6)",
  "  --pacer-min-sleep <dur> Google Drive pacer (default 100ms)",
  "  --max-delete-pct <N>    Prune preflight delete ratio (default 5%)",
  "  --allow-mass-delete     Allow a prune above --max-delete-pct after a manual dry run",
  "  --dry-run               Run rclone with --dry-run",
  "  --exclude <regex>       Additional tracked-file exclusion (repeatable)",
  "  --include <path>        Force-include one tracked path (secrets are never overridable)",
  "  --json                  Machine-readable summary",
].join("\n");

function syncStatePath(root, remote) {
  const digest = createHash("sha256").update(`${path.resolve(root)}|${remote}`).digest("hex").slice(0, 16);
  return path.join(os.tmpdir(), `agent-overwatch-sync-${digest}.json`);
}

function readSyncState(statePath) {
  try {
    return JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return null;
  }
}

function writeSyncState(statePath, payload) {
  try {
    fs.writeFileSync(statePath, JSON.stringify(payload), "utf8");
  } catch {}
}

function parseDeletedCount(output) {
  const match = /Deleted:\s*(\d+)/i.exec(String(output || ""));
  return match ? Number(match[1]) : null;
}

export function runSync(opts) {
  const cfg = loadHarnessConfig(opts.repo);
  const maxMiB = Number.isFinite(opts.maxMiB) && opts.maxMiB > 0
    ? opts.maxMiB
    : (Number.isFinite(Number(cfg.driveSyncMaxMiB)) ? Number(cfg.driveSyncMaxMiB) : DEFAULT_MAX_MIB);
  const waitSec = Number.isFinite(opts.waitSec) && opts.waitSec >= 0
    ? opts.waitSec
    : (Number.isFinite(Number(cfg.driveSyncWaitSec)) ? Number(cfg.driveSyncWaitSec) : 0);
  const remote = validateRemote(opts.remote);

  const root = path.resolve(opts.repo);
  const whitelist = collectWhitelist(root, {
    excludeRegexes: opts.exclude,
    forceInclude: opts.include,
    maxFileSize: (Number.isFinite(opts.maxFileSizeMiB) ? opts.maxFileSizeMiB : 25) * 1024 * 1024,
  });
  const statePath = syncStatePath(root, remote);
  const previous = readSyncState(statePath);
  const guard = evaluateGuards({
    fileCount: whitelist.files.length,
    totalBytes: whitelist.totalBytes,
    maxMiB,
    force: opts.force,
    minFiles: Number.isFinite(opts.minFiles) ? opts.minFiles : 10,
    lastCount: previous && Number.isFinite(previous.files) ? previous.files : null,
  });
  const mode = opts.pruneRemote ? "sync" : "copy";
  const base = {
    repo: root,
    remote,
    mode,
    files: whitelist.files.length,
    skipped: whitelist.skipped.length,
    bytes: whitelist.totalBytes,
    mib: Number((whitelist.totalBytes / 1024 ** 2).toFixed(2)),
    maxMiB,
    skippedByReason: whitelist.skipped.reduce((acc, item) => {
      acc[item.reason] = (acc[item.reason] || 0) + 1;
      return acc;
    }, {}),
  };
  if (!guard.ok) {
    const failure = { status: "aborted", code: guard.code, message: guard.message, ...base };
    if (opts.json) console.log(JSON.stringify(failure, null, 2));
    else console.error(`ABORT (${guard.code}): ${guard.message}`);
    return 2;
  }
  if (!opts.apply) {
    const plan = {
      status: "plan",
      ...base,
      transfers: opts.transfers,
      checkers: opts.checkers,
      pacerMinSleep: opts.pacerMinSleep,
      previousFiles: previous && Number.isFinite(previous.files) ? previous.files : null,
      command: ["rclone", ...buildRcloneArgs({ mode, source: root, remote, listPath: "<list>", configPath: opts.config, transfers: opts.transfers, checkers: opts.checkers, pacerMinSleep: opts.pacerMinSleep })],
    };
    if (opts.json) console.log(JSON.stringify(plan, null, 2));
    else {
      console.log(`Drive sync plan (${mode}): ${base.files} tracked files, ${base.mib} MiB (cap ${maxMiB} MiB), ${base.skipped} filtered out`);
      console.log(`  ${plan.command.join(" ")}`);
      console.log("Plan only. Re-run with --apply to execute rclone.");
    }
    return 0;
  }

  const version = spawnSync(opts.rclone, ["version"], { encoding: "utf8", env: buildChildEnv() });
  if (version.error || version.status !== 0) {
    const message = `rclone is not runnable ("${opts.rclone}"). Install rclone or pass --rclone <path>.`;
    if (opts.json) console.log(JSON.stringify({ status: "error", message, ...base }, null, 2));
    else console.error(`Error: ${message}`);
    return 4;
  }

  const configs = listRcloneConfigs();
  let configPath = opts.config;
  if (configPath) {
    if (!fs.existsSync(configPath) || !fs.statSync(configPath).isFile()) {
      const message = `--config does not exist: ${configPath}`;
      if (opts.json) console.log(JSON.stringify({ status: "error", message, ...base }, null, 2));
      else console.error(`Error: ${message}`);
      return 4;
    }
  } else if (configs.length === 0) {
    const message = `No rclone.conf found. Candidates: ${rcloneConfigCandidates().join(" | ")}. Pass --config <path>.`;
    if (opts.json) console.log(JSON.stringify({ status: "error", message, ...base }, null, 2));
    else console.error(`Error: ${message}`);
    return 4;
  } else if (configs.length > 1) {
    const message = `Multiple rclone configs found (${configs.join(" | ")}); pass --config <path> to choose deliberately.`;
    if (opts.json) console.log(JSON.stringify({ status: "error", message, ...base }, null, 2));
    else console.error(`Error: ${message}`);
    return 4;
  } else {
    configPath = configs[0];
  }

  const lock = acquireSyncLock({ lockPath: path.join(os.tmpdir(), LOCK_FILE_NAME), waitSec, repoRoot: root });
  if (!lock.acquired) {
    const message = `Another drive sync is running (pid ${lock.existingPid}, repo ${lock.existingRepo || "unknown"}). Re-run with --wait-sec <n> to queue.`;
    if (opts.json) console.log(JSON.stringify({ status: "locked", message, ...base }, null, 2));
    else console.error(`Error: ${message}`);
    return 3;
  }

  const listPath = writeFileList(whitelist.files);
  try {
    const childEnv = buildChildEnv();
    if (mode === "sync") {
      const preflightArgs = buildRcloneArgs({
        mode, source: root, remote, listPath, configPath,
        transfers: opts.transfers, checkers: opts.checkers, pacerMinSleep: opts.pacerMinSleep, dryRun: true,
      });
      const preflight = spawnSync(opts.rclone, preflightArgs, { encoding: "utf8", env: childEnv });
      const deleted = parseDeletedCount(`${preflight.stdout || ""}\n${preflight.stderr || ""}`);
      const limit = Math.max(1, Math.ceil(whitelist.files.length * (Number.isFinite(opts.maxDeletePct) ? opts.maxDeletePct : 5) / 100));
      if (preflight.status !== 0) {
        const message = `Prune preflight failed (rclone exit ${preflight.status}); refusing to delete.`;
        if (opts.json) console.log(JSON.stringify({ status: "aborted", code: "PRUNE_PREFLIGHT_FAILED", message, ...base }, null, 2));
        else console.error(`ABORT: ${message}`);
        return 2;
      }
      if (deleted === null) {
        const message = "Could not read a Deleted: count from the prune preflight; refusing to delete. Pass --force only after a manual dry run.";
        if (!opts.force) {
          if (opts.json) console.log(JSON.stringify({ status: "aborted", code: "DELETE_UNVERIFIED", message, ...base }, null, 2));
          else console.error(`ABORT: ${message}`);
          return 2;
        }
      } else if (deleted > limit) {
        const message = `Prune preflight would delete ${deleted} remote files (> ${limit}, ${opts.maxDeletePct}% of ${whitelist.files}). Use --allow-mass-delete if intended.`;
        if (!opts.allowMassDelete) {
          if (opts.json) console.log(JSON.stringify({ status: "aborted", code: "DELETE_RATIO_ABORT", message, deleted, ...base }, null, 2));
          else console.error(`ABORT: ${message}`);
          return 2;
        }
      }
    }

    const args = buildRcloneArgs({
      mode,
      source: root,
      remote,
      listPath,
      configPath,
      transfers: opts.transfers,
      checkers: opts.checkers,
      pacerMinSleep: opts.pacerMinSleep,
      dryRun: Boolean(opts.dryRun),
    });
    const result = spawnSync(opts.rclone, args, { stdio: "inherit", env: childEnv });
    const ok = result.status === 0;
    if (ok && !opts.dryRun) {
      writeSyncState(statePath, { repo: root, remote, files: whitelist.files.length, bytes: whitelist.totalBytes, at: new Date().toISOString() });
    }
    const payload = {
      status: ok ? (opts.dryRun ? "dry-run" : "synced") : "failed",
      exitCode: result.status,
      configResolved: Boolean(configPath),
      ...base,
    };
    if (opts.json) console.log(JSON.stringify(payload, null, 2));
    else console.log(`Drive sync ${payload.status}: ${base.files} files, ${base.mib} MiB (${mode}, rclone exit ${payload.exitCode})`);
    return ok ? 0 : 4;
  } finally {
    if (!opts.keepList) {
      try { fs.unlinkSync(listPath); } catch {}
    }
    releaseSyncLock(lock.lockPath);
  }
}

if (isMainModule(import.meta.url)) {
  try {
    const opts = parseSyncArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(SYNC_HELP);
      process.exit(0);
    }
    process.exit(runSync(opts));
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
