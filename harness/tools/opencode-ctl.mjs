#!/usr/bin/env node
// Schema-aware OpenCode control client with strict repository isolation.
//
// Every command is scoped to one repository and its git worktrees. Session creation
// requires an explicit absolute --dir, refuses the user home / filesystem root, takes a
// single-writer lease, and verifies the returned directory and model/variant (drift alarm).
// Permission unblocking is deny-by-default: only a narrow read/test/git allowlist is
// auto-approved, and every destructive or credential-touching command is rejected.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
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

const FALLBACK_GIT_MAX_BUFFER = 16 * 1024 * 1024;
const TASKKILL_TIMEOUT_MS = 5000;
const MAX_VALID_PID = 0x7fffffff;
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
      timeout: options.timeout,
      maxBuffer: Number.isFinite(options.maxBuffer) && options.maxBuffer > 0 ? options.maxBuffer : FALLBACK_GIT_MAX_BUFFER,
      windowsHide: true,
      shell: false,
    });
  } catch (error) {
    return { status: null, signal: null, stdout: "", stderr: "", error };
  }
}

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
    fs.renameSync(tmp, target);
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

const DEFAULT_GIT_MAX_BUFFER = typeof fsSafety?.DEFAULT_GIT_MAX_BUFFER === "number"
  ? fsSafety.DEFAULT_GIT_MAX_BUFFER
  : FALLBACK_GIT_MAX_BUFFER;
const cleanGitEnv = typeof fsSafety?.cleanGitEnv === "function" ? fsSafety.cleanGitEnv : harnessCleanGitEnv;
const killProcessTree = typeof fsSafety?.killProcessTree === "function" ? fsSafety.killProcessTree : fallbackKillProcessTree;
const runGitSync = typeof fsSafety?.runGitSync === "function" ? fsSafety.runGitSync : fallbackRunGitSync;
const writeFileAtomicSync = typeof fsSafety?.writeFileAtomicSync === "function"
  ? fsSafety.writeFileAtomicSync
  : fallbackWriteFileAtomicSync;

export const DEFAULT_BASE_URL = "http://127.0.0.1:4096";
export const SCHEMA_ROUTE = "/openapi.json";

// Documented defaults for token pressure, HTTP/CLI timeouts, pagination, and dwell windows.
export const DEFAULT_TOKEN_PRESSURE_YELLOW = 180000;
export const DEFAULT_TOKEN_PRESSURE_RED = 220000;
export const DEFAULT_TOKEN_PRESSURE_WARN_PCT = 0.8;
export const DEFAULT_TOKEN_PRESSURE_RED_PCT = 0.9;
export const DEFAULT_OPENCODE_HTTP_TIMEOUT_MS = 15000;
export const DEFAULT_OPENCODE_PROBE_TIMEOUT_MS = 1500;
export const DEFAULT_OPENCODE_CLI_TIMEOUT_MS = 60000;
export const DEFAULT_OPENCODE_CLI_MAX_BUFFER = 16 * 1024 * 1024;
export const DEFAULT_SESSION_LIST_LIMIT = 200;
export const DEFAULT_PERMISSION_DWELL_MS = 20000;
export const DEFAULT_AGENT_AGE_WARN_MIN = 150;
const OPENCODE_KILL_GRACE_MS = 200;

const REPLY_VALUES = ["once", "always", "reject"];

export function normalizeDir(input) {
  let resolved = path.resolve(String(input || "."));
  try {
    resolved = fs.realpathSync.native(resolved);
  } catch {}
  const parsedRoot = path.parse(resolved).root;
  if (resolved === parsedRoot) return process.platform === "win32" ? parsedRoot.toLowerCase() : parsedRoot;
  resolved = resolved.replace(/[\\/]+$/, "");
  if (!resolved) resolved = parsedRoot;
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function isWithin(child, parent) {
  const rel = path.relative(parent, child);
  if (!rel) return true;
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !rel.startsWith("../") && !path.isAbsolute(rel);
}

export function buildScope(repoPath) {
  const requested = path.resolve(repoPath);
  let root;
  try {
    const top = runGitSync(["rev-parse", "--show-toplevel"], {
      cwd: requested,
      env: cleanGitEnv(),
      encoding: "utf8",
      maxBuffer: DEFAULT_GIT_MAX_BUFFER,
    });
    if (!top || top.error || top.status !== 0) throw new Error("git rev-parse failed");
    root = String(top.stdout || "").trim();
  } catch (err) {
    throw new Error(`--repo "${repoPath}" is not inside a git repository.`);
  }
  if (!root) throw new Error(`Could not resolve the git top-level for "${repoPath}".`);
  const dirs = new Set([normalizeDir(root)]);
  try {
    const out = runGitSync(["worktree", "list", "--porcelain"], {
      cwd: root,
      env: cleanGitEnv(),
      encoding: "utf8",
      maxBuffer: DEFAULT_GIT_MAX_BUFFER,
    });
    if (out && !out.error && out.status === 0) {
      for (const line of String(out.stdout || "").split(/\r?\n/)) {
        if (!line.startsWith("worktree ")) continue;
        const wt = line.slice("worktree ".length).trim();
        if (wt) dirs.add(normalizeDir(wt));
      }
    }
  } catch {}
  return { root: normalizeDir(root), dirs: [...dirs] };
}

export function isScopedDir(dir, scope) {
  const target = normalizeDir(dir);
  return scope.dirs.some((base) => isWithin(target, base));
}

export function assertSpawnDir(dir, scope, { allowHome = false } = {}) {
  if (!dir) throw new Error("spawn requires an explicit absolute --dir <path>.");
  if (!path.isAbsolute(dir)) throw new Error(`--dir must be an absolute path, received "${dir}".`);
  let stat;
  try {
    stat = fs.statSync(dir);
  } catch {
    throw new Error(`--dir does not exist: ${dir}`);
  }
  if (!stat.isDirectory()) throw new Error(`--dir is not a directory: ${dir}`);
  const real = normalizeDir(dir);
  const home = normalizeDir(os.homedir());
  const root = process.platform === "win32"
    ? normalizeDir(path.parse(path.resolve(dir)).root)
    : normalizeDir("/");
  if (real === root) throw new Error(`Refusing to spawn a session at the filesystem root: ${dir}`);
  if (!allowHome) {
    if (real === home) throw new Error(`Refusing to spawn a session in the user home directory: ${dir}`);
    if (isWithin(home, real)) throw new Error(`Refusing to spawn a session in a parent of the user home directory: ${dir}`);
  }
  if (!isScopedDir(real, scope)) {
    throw new Error(`--dir "${dir}" is outside --repo scope (${scope.dirs.join(", ")}). Refusing cross-repo workspace.`);
  }
  return real;
}

export function parseModelRef(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  if ((value.match(/#/g) || []).length > 1) {
    throw new Error(`Invalid --model "${raw}". Expected "providerID/modelID" with at most one "#variant".`);
  }
  const [modelPart, variantPart] = value.split("#");
  const slash = modelPart.indexOf("/");
  if (slash <= 0 || slash === modelPart.length - 1) {
    throw new Error(`Invalid --model "${raw}". Expected "providerID/modelID" with an optional "#variant".`);
  }
  const providerID = modelPart.slice(0, slash);
  const id = modelPart.slice(slash + 1);
  const model = { id, providerID };
  if (variantPart) model.variant = variantPart;
  return model;
}

export function modelsEqual(requested, actual) {
  if (!requested) return true;
  if (!actual) return false;
  if (requested.id !== actual.id) return false;
  if (requested.providerID !== actual.providerID) return false;
  if (requested.variant !== undefined && requested.variant !== actual.variant) return false;
  return true;
}

export function tokenPressure(input, {
  yellow = DEFAULT_TOKEN_PRESSURE_YELLOW,
  red = DEFAULT_TOKEN_PRESSURE_RED,
  warnPct = DEFAULT_TOKEN_PRESSURE_WARN_PCT,
  redPct = DEFAULT_TOKEN_PRESSURE_RED_PCT,
} = {}) {
  if (input && typeof input === "object") {
    const percent = Number(input.percent);
    if (Number.isFinite(percent)) {
      const fraction = percent > 1 ? percent / 100 : percent;
      if (fraction >= redPct) return "RED";
      if (fraction >= warnPct) return "YELLOW";
      return "OK";
    }
    if (Number.isFinite(Number(input.tokens))) return tokenPressure(Number(input.tokens), { yellow, red, warnPct, redPct });
    return "UNKNOWN";
  }
  const tokens = Number(input);
  if (!Number.isFinite(tokens)) return "UNKNOWN";
  if (tokens >= red) return "RED";
  if (tokens >= yellow) return "YELLOW";
  return "OK";
}

export function readContextUsage(usage) {
  const data = usage && usage.data ? usage.data : usage;
  if (!data || typeof data !== "object") return null;
  const tokens = Number(data.tokens ?? data.contextTokens ?? (data.prompt && data.prompt.tokens));
  const window = Number(data.window ?? data.contextWindow ?? (data.prompt && data.prompt.window));
  let percent = Number(data.percent ?? data.ratio);
  if (!Number.isFinite(percent) && Number.isFinite(tokens) && Number.isFinite(window) && window > 0) {
    percent = tokens / window;
  }
  if (!Number.isFinite(percent) && !Number.isFinite(tokens)) return null;
  return {
    tokens: Number.isFinite(tokens) ? tokens : null,
    window: Number.isFinite(window) ? window : null,
    percent: Number.isFinite(percent) ? percent : null,
  };
}

export function readTokenCount(info) {
  const usage = info && info.tokens;
  if (!usage || typeof usage !== "object") return null;
  let sum = 0;
  for (const key of ["input", "output", "reasoning"]) {
    const n = Number(usage[key]);
    if (Number.isFinite(n) && n > 0) sum += n;
  }
  const cache = usage.cache;
  if (cache && typeof cache === "object") {
    for (const key of ["read", "write"]) {
      const n = Number(cache[key]);
      if (Number.isFinite(n) && n > 0) sum += n;
    }
  }
  for (const key of ["total", "totalTokens"]) {
    const n = Number(usage[key]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return sum > 0 ? sum : null;
}

export function sessionAgeMinutes(info, nowMs = Date.now()) {
  const created = Number(info && info.time && info.time.created);
  if (!Number.isFinite(created) || created <= 0) return null;
  return Math.round((nowMs - created) / 60000);
}

export function choosePermissionReplyKey(schema) {
  const op = findOperation(schema, "session.permission.reply");
  const body = op && op.requestBody && op.requestBody.content && op.requestBody.content["application/json"];
  const spec = body && body.schema;
  const props = (spec && spec.properties) || null;
  if (!props) return "decision";
  const resolve = (def) => {
    if (def && def.$ref) {
      const name = String(def.$ref).split("/").pop();
      return (schema.components && schema.components.schemas && schema.components.schemas[name]) || def;
    }
    return def || {};
  };
  const matches = (def) => {
    const enums = resolve(def).enum;
    return Array.isArray(enums) && REPLY_VALUES.every((v) => enums.includes(v));
  };
  if (matches(props.decision)) return "decision";
  if (matches(props.reply)) return "reply";
  for (const name of (spec.required || [])) {
    if (matches(props[name])) return name;
  }
  return "decision";
}

export function findOperation(schema, operationId) {
  if (!schema || !schema.paths) return null;
  for (const item of Object.values(schema.paths)) {
    for (const op of Object.values(item || {})) {
      if (op && op.operationId === operationId) return op;
    }
  }
  return null;
}

const SAFE_COMMAND_PATTERNS = [
  /^git\s+(?:status|diff|log|show|rev-parse|branch|worktree\s+list|ls-files|cherry|remote\s+-v|describe|merge-base|blame|config\s+--get)\b[^\n;&|`$]*$/i,
  /^(?:npm|pnpm|yarn)\s+(?:test|run\s+(?:test|tests|lint|typecheck|build|audit:docs|release:check|pack:check))\b[^\n;&|`$]*$/i,
  /^node\s+--test\b[^\n;&|`$]*$/i,
  /^node\s+(?:(?:scripts[\\/])?agent[\\/]|harness[\\/]tools[\\/])?(?:audit-guard|query-reqs|code-outline|record-prompt|inbox-watchdog|privacy-scan|overwatch|opencode-ctl|drive-code-sync)\.mjs\b[^\n;&|`$]*$/i,
  /^node\s+scripts[\\/]verify-release\.mjs\b[^\n;&|`$]*$/i,
  /^(?:cargo\s+(?:test|check|clippy|build)|go\s+(?:test|build|vet)|dotnet\s+(?:test|build)|pytest|python3?\s+-m\s+pytest|mvn\s+(?:test|verify)|gradle\s+(?:test|build)|cmake\s+--build|ctest|ninja)\b[^\n;&|`$]*$/i,
  /^(?:node|npm|npx)\s+(?:--version|-v|--help)\b[^\n;&|`$]*$/i,
  /^(?:ls|dir|pwd|cat|head|tail|wc|grep|stat|file|which|where)\b[^\n;&|`$]*$/i,
  /^(?:Get-ChildItem|Get-Content|Get-Location|Test-Path|Select-String|Measure-Object|Resolve-Path|Get-Item)\b[^\n;&|`$]*$/i,
  /^(?:eslint|prettier|tsc)\b[^\n;&|`$]*$/i,
];

const DENY_RULES = [
  // Shell expansion runs after classification, so a glob can widen a benign argv into a
  // credential read (`.e*`, `*.env`). Deny expansion metacharacters instead of guessing.
  { reason: "shell-expansion", re: /[*?]/ },
  { reason: "shell-chaining", re: /(?:&&|\|\||[;&|<>`]|\$\(|^\s*!)/ },
  { reason: "destructive-delete", re: /\b(?:rm|rmdir|del|erase|rd)\b[^\n]*?(?:-[a-zA-Z]*[rf]|--recursive|\/s\b|\/q\b)/i },
  { reason: "destructive-delete", re: /\bRemove-Item\b[^\n]*(?:-Recurse|-Force)/i },
  { reason: "destructive-disk", re: /\b(?:format|mkfs(?:\.\w+)?|diskpart|dd\s+if=|shred|wipefs|takeown|icacls)\b/i },
  { reason: "power-state", re: /\b(?:shutdown|reboot|halt|poweroff)\b/i },
  { reason: "destructive-git", re: /\bgit\s+(?:clean\s+-[a-zA-Z]*[xdf]|reset\s+--hard|checkout\s+--\s+\.|branch\s+-D)/i },
  { reason: "deny-flag", re: /(?:^|\s)(?:-delete\b|-exec\b|-execdir\b|--pre(?:=|\s)|--pre-glob\b|--output(?:=|\s)|--no-verify\b)/i },
  { reason: "credential-read", re: /(?:\.ssh[\\/]|id_rsa|id_ed25519|\.aws[\\/]credentials|\.npmrc|\.netrc|\.git-credentials|rclone\.conf|\.pem\b|\.p12\b|\.pfx\b|\.jks\b|\.keystore\b|\.kdbx\b|keychain|secrets?[\\/]|(?:^|[\s"'=:([\\/])\.env(?:rc)?(?:\b|[.\/])|auth\.json|\.docker[\\/]config\.json|Login Data|Cookies|\.config[\\/](?:opencode|gh)\b)/i },
  { reason: "credential-read", re: /(?:\.kube[\\/]+config|\.pgpass|\.htpasswd|\.vault-token|terraform\.tfstate)/i },
  { reason: "force-push", re: /\bgit\s+push\b[^\n]*(?:--force(?:-with-lease)?|-f\b|--delete\b|\+[A-Za-z0-9])/i },
  { reason: "privilege-escalation", re: /\b(?:sudo|doas|runas)\b|\bStart-Process\b[^\n]*-Verb\s+RunAs/i },
  { reason: "network-write", re: /\b(?:curl|wget)\b[^\n]*(?:\s-O\b|\s-o\s|--output|\s-T\s|\s--upload-file\b)/i },
  { reason: "network-write", re: /\bInvoke-WebRequest\b[^\n]*-OutFile|\biwr\b[^\n]*\|\s*iex/i },
  { reason: "path-traversal", re: /(?:^|[^\w])\.\.[\\/]/ },
  { reason: "path-traversal", re: /(?:^|\s)\.\.(?:$|\s)/ },
  { reason: "home-escape", re: /(?:^|\s)(?:~\/|~\\|%USERPROFILE%|\$HOME|\$\{HOME\})/ },
];

const WRITE_VERB_RE = /(?:>>?|tee\b|Out-File|Set-Content|Add-Content|New-Item|Copy-Item|Move-Item|Remove-Item|\bcp\b|\bmv\b|\bcopy\b|\bmove\b|--output|-o\b)/i;
const ABSOLUTE_PATH_RE = /(?:[A-Za-z]:[\\/][^\s"'`<>|,;]+|\/(?:home|Users|etc|var|opt|usr|mnt|srv|root)\/[^\s"'`<>|,;]+|\/[A-Za-z]\/[^\s"'`<>|,;]+|\\\\[^\s"'`<>|,;]+)/g;

export function commandCandidates(request) {
  const values = [];
  if (request && Array.isArray(request.resources)) {
    for (const resource of request.resources) if (typeof resource === "string" && resource.trim()) values.push(resource);
  } else if (request && typeof request.resources === "string" && request.resources.trim()) {
    values.push(request.resources);
  }
  if (request && request.metadata && typeof request.metadata.command === "string" && request.metadata.command.trim()) {
    values.push(request.metadata.command);
  }
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const normalized = value.replace(/(?:2>&1|2>\s*NUL|>\s*\/dev\/null|>\s*NUL)(?=$|[\s;&|)])/gi, " ").trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

const APP_DATA_CREDENTIAL_RE = /AppData[\\/](?:Roaming|Local)[\\/]/gi;

// Git Bash / MSYS spell an absolute Windows path as `/d/Projects/...`; normalize it so an
// in-repo path still passes while any other drive path is denied as out of scope.
function toHostPath(value) {
  return process.platform === "win32" && /^\/[A-Za-z]\//.test(value)
    ? `${value[1].toUpperCase()}:${value.slice(2).replace(/\//g, "\\")}`
    : value;
}

function trimPathToken(value) {
  return value.replace(/^["'`]+/, "").replace(/["'`.,;:]+$/, "");
}

// Resolve one absolute-path match, extending it across whitespace and quote boundaries so a
// workspace path that contains spaces (or is wrapped in quotes) still resolves in scope.
function probeAbsolutePath(command, match, scope) {
  const start = match.index;
  const baseEnd = start + match[0].length;
  let candidate = trimPathToken(match[0]);
  if (isScopedDir(toHostPath(candidate), scope)) return { start, end: baseEnd, inScope: true };
  if (!/\s/.test(command.slice(baseEnd))) return { start, end: baseEnd, inScope: false };
  // An out-of-scope path followed by an unrelated in-repo path still fails the prefix
  // check, so extending the candidate cannot widen an allow decision.
  const rest = command.slice(baseEnd);
  const wordRe = /\S+/g;
  let word;
  while ((word = wordRe.exec(rest)) !== null) {
    candidate = `${candidate} ${trimPathToken(word[0])}`;
    if (isScopedDir(toHostPath(candidate), scope)) {
      return { start, end: baseEnd + word.index + word[0].length, inScope: true };
    }
  }
  return { start, end: baseEnd, inScope: false };
}

function classifyCommand(command, { scope } = {}) {
  if (!command) return { decision: "review", reason: "no-command-text" };
  for (const rule of DENY_RULES) {
    if (rule.re.test(command)) return { decision: "deny", reason: rule.reason };
  }
  if (!scope) {
    // Without a resolved scope there is no way to prove an AppData path is in-repo.
    APP_DATA_CREDENTIAL_RE.lastIndex = 0;
    if (APP_DATA_CREDENTIAL_RE.test(command)) return { decision: "deny", reason: "credential-read" };
  } else {
    const writeish = WRITE_VERB_RE.test(command);
    ABSOLUTE_PATH_RE.lastIndex = 0;
    const spans = [];
    let m;
    while ((m = ABSOLUTE_PATH_RE.exec(command)) !== null) {
      const span = probeAbsolutePath(command, m, scope);
      spans.push(span);
      if (!span.inScope) {
        if (writeish) return { decision: "deny", reason: "out-of-repo-write" };
        // Default-deny: anything path-shaped that resolves outside the scope is refused,
        // rather than allowlisting only a handful of well-known prefixes.
        return { decision: "deny", reason: "out-of-repo-read" };
      }
      // Skip the part of the spaced path already consumed by the span; otherwise a later
      // `/a/file.js` segment can look like a fresh MSYS drive path and falsely deny.
      ABSOLUTE_PATH_RE.lastIndex = Math.max(ABSOLUTE_PATH_RE.lastIndex, span.end);
    }
    // A bare AppData match is a credential-store read unless that exact path is inside the
    // repo scope (a legitimate Windows workspace or T3 worktree can live under AppData).
    // Check EVERY occurrence: one in-scope path must not launder a second relative one.
    APP_DATA_CREDENTIAL_RE.lastIndex = 0;
    let appData;
    while ((appData = APP_DATA_CREDENTIAL_RE.exec(command)) !== null) {
      if (!spans.some((span) => appData.index >= span.start && appData.index < span.end)) {
        return { decision: "deny", reason: "credential-read" };
      }
    }
  }
  for (const pattern of SAFE_COMMAND_PATTERNS) {
    if (pattern.test(command)) return { decision: "allow", reason: "safe-allowlist" };
  }
  return { decision: "review", reason: "needs-human" };
}

export function classifyPermission(request, { scope } = {}) {
  const action = String((request && request.action) || "");
  const candidates = commandCandidates(request);
  if (candidates.length === 0) return { decision: "review", reason: "no-command-text", action, command: "" };
  let verdict = { decision: "allow", reason: "safe-allowlist" };
  for (const command of candidates) {
    const next = classifyCommand(command, { scope });
    if (next.decision === "deny") return { ...next, action, command };
    if (next.decision === "review") verdict = { ...next, action, command };
  }
  return { ...verdict, action, command: candidates.join(" | ") };
}

export function chooseDedupKeepers(sessions, { keepId } = {}) {
  const groups = new Map();
  for (const info of sessions) {
    const dir = normalizeDir(info && info.location && info.location.directory);
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(info);
  }
  const plans = [];
  for (const [dir, list] of groups.entries()) {
    if (list.length <= 1) continue;
    let keeper;
    if (keepId) keeper = list.find((s) => s.id === keepId);
    if (!keeper) {
      keeper = [...list].sort((a, b) => {
        const ta = Number(a.time && a.time.created) || 0;
        const tb = Number(b.time && b.time.created) || 0;
        return ta - tb || String(a.id).localeCompare(String(b.id));
      })[0];
    }
    plans.push({ directory: dir, keeper: keeper.id, duplicates: list.filter((s) => s.id !== keeper.id).map((s) => s.id) });
  }
  return plans;
}

export class ApiError extends Error {
  constructor(message, { status = null, body = null, code = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.code = code;
  }
}

export class OpenCodeClient {
  constructor({ baseUrl = DEFAULT_BASE_URL, timeoutMs = DEFAULT_OPENCODE_HTTP_TIMEOUT_MS, username = "opencode", password = "" } = {}) {
    this.baseUrl = String(baseUrl).replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
    this.schema = null;
    this.transport = "http";
    this.auth = password ? `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}` : null;
  }

  async request(method, route, body) {
    const headers = { accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (this.auth) headers.authorization = this.auth;
    let response;
    try {
      response = await fetch(`${this.baseUrl}${route}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const cause = err && err.cause && err.cause.code ? err.cause.code : err && err.code ? err.code : null;
      const code = cause || (err && (err.name === "TimeoutError" || err.name === "AbortError") ? "ETIMEDOUT" : null);
      throw new ApiError(
        `Cannot reach OpenCode at ${this.baseUrl}: ${err && err.message ? err.message : String(err)}`,
        { code },
      );
    }
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!response.ok) {
      const detail = typeof data === "string" ? data.slice(0, 300) : JSON.stringify(data || {}).slice(0, 300);
      throw new ApiError(`${method} ${route} -> HTTP ${response.status}: ${detail}`, { status: response.status, body: data, code: `HTTP_${response.status}` });
    }
    return data;
  }

  async loadSchema({ required = false } = {}) {
    if (this.schema) return this.schema;
    try {
      this.schema = await this.request("GET", SCHEMA_ROUTE);
      return this.schema;
    } catch (err) {
      if (required) throw new Error(`Could not read ${SCHEMA_ROUTE}: ${err.message}`);
      process.stderr.write(`WARN: ${SCHEMA_ROUTE} unavailable; falling back to verified defaults.\n`);
      this.schema = {};
      return this.schema;
    }
  }

  async sessionInfo(id) {
    const res = await this.request("GET", `/api/session/${encodeURIComponent(id)}`);
    return res && res.data ? res.data : res;
  }

  async listSessions({ limit = DEFAULT_SESSION_LIST_LIMIT } = {}) {
    const res = await this.request("GET", `/api/session?limit=${encodeURIComponent(String(limit))}&order=desc`);
    return (res && Array.isArray(res.data)) ? res.data : [];
  }

  async listSessionsInDirs(scope, { limit = DEFAULT_SESSION_LIST_LIMIT } = {}) {
    const out = [];
    const seen = new Set();
    let ok = 0;
    for (const dir of scope.dirs) {
      try {
        const res = await this.request("GET", `/api/session?directory=${encodeURIComponent(dir)}&limit=${encodeURIComponent(String(limit))}&order=desc`);
        ok++;
        for (const info of (res && Array.isArray(res.data) ? res.data : [])) {
          if (!info || seen.has(info.id)) continue;
          seen.add(info.id);
          out.push(info);
        }
      } catch {}
    }
    if (ok === 0) return null;
    return out;
  }

  async activeMap() {
    const res = await this.request("GET", "/api/session/active");
    const data = res && res.data ? res.data : {};
    return Object.keys(data || {});
  }

  async scopedActive(scope) {
    const ids = await this.activeMap();
    if (ids.length === 0) return [];
    const known = new Map(((await this.listSessionsInDirs(scope)) || []).map((info) => [info.id, info]));
    const out = [];
    for (const id of ids) {
      const info = known.get(id);
      // Unknown id is either another repo or another daemon: skip instead of reading it.
      if (info && info.location && info.location.directory && isScopedDir(info.location.directory, scope)) out.push(info);
    }
    return out;
  }
}

export function describeSession(info, { yellow, red, usage = null, nowMs = Date.now() } = {}) {
  const dir = info && info.location && info.location.directory ? info.location.directory : "(unknown)";
  const model = info && info.model ? `${info.model.providerID}/${info.model.id}${info.model.variant ? `#${info.model.variant}` : ""}` : "(default)";
  const context = readContextUsage(usage);
  const tokens = context && context.tokens !== null ? context.tokens : null;
  const pressure = context ? tokenPressure(context, { yellow, red }) : "UNKNOWN";
  const age = sessionAgeMinutes(info, nowMs);
  return {
    id: info.id,
    title: info.title || "",
    directory: dir,
    model,
    tokens,
    window: context && context.window !== null ? context.window : null,
    percent: context && context.percent !== null ? context.percent : null,
    pressure,
    ageMinutes: age,
    status: "running",
  };
}

async function fetchUsage(client, id) {
  try {
    return await client.request("GET", `/api/experimental/session/${encodeURIComponent(id)}/context/usage`);
  } catch {
    return null;
  }
}

function resolveBaseUrl(opts, env = process.env) {
  const fromFlag = opts.url;
  const fromEnv = env.OPENCODE_SERVER_URL;
  const base = fromFlag || fromEnv || DEFAULT_BASE_URL;
  if (!/^https?:\/\//i.test(base)) throw new Error(`Invalid OpenCode URL "${base}". Expected http(s)://host:port.`);
  return base.replace(/\/+$/, "");
}

export function openCodeCliBin({ bin = null, env = process.env } = {}) {
  if (typeof bin === "string" && bin.trim()) return bin.trim();
  if (typeof env.OPENCODE_BIN === "string" && env.OPENCODE_BIN.trim()) return env.OPENCODE_BIN.trim();
  return "opencode";
}

export function isOpenCodeWindowsShim(bin, platform = process.platform) {
  return platform === "win32" && typeof bin === "string" && /\.(?:cmd|bat)$/i.test(bin.trim());
}

export function openCodeCliEnv(env = process.env) {
  const next = { ...env };
  // Credentials are never forwarded to a child process. `opencode api` discovers the
  // auth-gated desktop port through its own local control plane.
  delete next.OPENCODE_SERVER_PASSWORD;
  delete next.OPENCODE_SERVER_USERNAME;
  return next;
}

export function defaultOpenCodeCliRunner({
  bin,
  argv,
  timeoutMs = DEFAULT_OPENCODE_CLI_TIMEOUT_MS,
  env = process.env,
  cwd = process.cwd(),
} = {}) {
  const bounded = Number.isInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_OPENCODE_CLI_TIMEOUT_MS;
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
          killProcessTree(child.pid, { signal });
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
      if (totalBytes + buffer.length > DEFAULT_OPENCODE_CLI_MAX_BUFFER) {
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
        error = { code: "ETIMEDOUT", killed: true, signal: "SIGTERM", message: `opencode command timed out after ${bounded}ms` };
      } else if (overflowed) {
        error = { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER", message: `opencode output exceeded ${DEFAULT_OPENCODE_CLI_MAX_BUFFER} bytes` };
      } else if (signal) {
        error = { code: signal, killed: true, signal, message: `opencode command terminated by signal ${signal}` };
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
          error: { code: "ETIMEDOUT", killed: true, signal: "SIGTERM", message: `opencode command timed out after ${bounded}ms` },
        }));
      }, OPENCODE_KILL_GRACE_MS);
      if (typeof killTimer.unref === "function") killTimer.unref();
    }, bounded);
  });
}

export class CliOpenCodeClient extends OpenCodeClient {
  constructor({ bin = null, env = process.env, timeoutMs = DEFAULT_OPENCODE_CLI_TIMEOUT_MS, serverUrl = null, runner = defaultOpenCodeCliRunner, cwd = process.cwd(), platform = process.platform } = {}) {
    super({ timeoutMs });
    this.transport = "cli";
    this.bin = openCodeCliBin({ bin, env });
    this.env = openCodeCliEnv(env);
    this.serverUrl = serverUrl ? String(serverUrl).replace(/\/+$/, "") : null;
    this.runner = runner;
    this.cwd = cwd;
    this.platform = platform;
  }

  async request(method, route, body) {
    const verb = String(method || "GET").toUpperCase();
    const pathName = String(route || "/");
    if (isOpenCodeWindowsShim(this.bin, this.platform)) {
      throw new ApiError(
        `OpenCode CLI "${this.bin}" is a Windows .cmd/.bat shim, which execFile cannot run without a shell. Set OPENCODE_BIN or --bin to a native opencode executable.`,
        { code: "UNSUPPORTED_SHIM" },
      );
    }
    const argv = ["api", verb, pathName];
    if (body !== undefined) argv.push("--data", JSON.stringify(body));
    if (this.serverUrl) argv.push("--server", this.serverUrl);
    let result;
    try {
      result = await this.runner({ bin: this.bin, argv, timeoutMs: this.timeoutMs, env: this.env, cwd: this.cwd });
    } catch (err) {
      throw new ApiError(`opencode api ${verb} ${pathName} failed: ${err && err.message ? err.message : String(err)}`, {
        code: err && err.code ? err.code : null,
      });
    }
    if (result && result.timedOut) {
      throw new ApiError(`opencode api ${verb} ${pathName} exceeded ${this.timeoutMs}ms.`, { code: "ETIMEDOUT" });
    }
    if (result && result.error && result.error.code === "ENOENT") {
      throw new ApiError(`OpenCode CLI "${this.bin}" was not found. Set OPENCODE_BIN or --bin.`, { code: "ENOENT" });
    }
    if (!result || result.status !== 0) {
      const detail = String((result && result.stderr) || "").trim().slice(0, 400);
      throw new ApiError(`opencode api ${verb} ${pathName} exited ${result ? result.status : "unknown"}${detail ? `: ${detail}` : ""}`, {
        code: result && result.error && result.error.code ? result.error.code : null,
      });
    }
    const text = String(result.stdout || "").trim();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      throw new ApiError(`opencode api ${verb} ${pathName} returned non-JSON output.`, { code: "CLI_BAD_JSON" });
    }
  }
}

export function isTransportFallbackEligible(err) {
  if (!err) return false;
  if (err.status === 401) return true;
  const code = String(err.code || "");
  if (["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "ETIMEDOUT", "ENOTFOUND"].includes(code)) return true;
  return err.name === "TimeoutError" || err.name === "AbortError";
}

export async function createClient(opts = {}, cfg = {}, deps = {}) {
  const env = deps.env || process.env;
  const transport = opts.transport || cfg.openCodeTransport || "auto";
  if (!["auto", "http", "cli"].includes(transport)) {
    throw new Error(`Invalid OpenCode transport "${transport}". Expected auto, http, or cli.`);
  }
  const explicitUrl = Boolean(opts.url || env.OPENCODE_SERVER_URL);
  const requestTimeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : DEFAULT_OPENCODE_HTTP_TIMEOUT_MS;
  const probeTimeoutMs = Number.isFinite(cfg.openCodeProbeTimeoutMs) && cfg.openCodeProbeTimeoutMs > 0 ? cfg.openCodeProbeTimeoutMs : DEFAULT_OPENCODE_PROBE_TIMEOUT_MS;
  const cliTimeoutMs = transport === "cli" && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
    ? opts.timeoutMs
    : Number.isFinite(cfg.openCodeCliTimeoutMs) && cfg.openCodeCliTimeoutMs > 0 ? cfg.openCodeCliTimeoutMs : DEFAULT_OPENCODE_CLI_TIMEOUT_MS;
  const password = env.OPENCODE_SERVER_PASSWORD || "";
  const username = env.OPENCODE_SERVER_USERNAME || "opencode";

  const makeHttp = (timeoutMs) => deps.httpClient || new OpenCodeClient({
    baseUrl: resolveBaseUrl(opts, env),
    timeoutMs,
    username,
    password,
  });
  const makeCli = () => deps.cliClient || new CliOpenCodeClient({
    bin: opts.bin || env.OPENCODE_BIN || "opencode",
    env,
    timeoutMs: cliTimeoutMs,
    serverUrl: explicitUrl ? resolveBaseUrl(opts, env) : null,
    runner: deps.cliRunner,
    cwd: opts.cwd || process.cwd(),
  });

  if (transport === "http") return makeHttp(requestTimeoutMs);
  if (transport === "cli") return makeCli();
  // An explicit URL always means HTTP. Auto fallback must never silently switch daemons.
  if (explicitUrl) return makeHttp(requestTimeoutMs);

  const candidate = makeHttp(probeTimeoutMs);
  try {
    await candidate.request("GET", "/api/session/active");
    candidate.timeoutMs = requestTimeoutMs;
    return candidate;
  } catch (err) {
    if (!isTransportFallbackEligible(err)) throw err;
    const reason = err.status ? `HTTP ${err.status}` : err.code || err.message;
    (deps.stderr || process.stderr).write(`WARN: transport=cli (http probe failed: ${reason})\n`);
    return makeCli();
  }
}

function requireRepo(opts) {
  if (!opts.repo) throw new Error("--repo <path> is required for every command (workspace isolation).");
  const resolved = path.resolve(opts.repo);
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new Error(`--repo does not exist: ${resolved}`);
  }
  if (!stat.isDirectory()) throw new Error(`--repo is not a directory: ${resolved}`);
  const real = normalizeDir(resolved);
  const home = normalizeDir(os.homedir());
  const root = process.platform === "win32" ? normalizeDir(path.parse(resolved).root) : normalizeDir("/");
  if (real === home) throw new Error("Refusing to operate with --repo set to the user home directory.");
  if (real === root) throw new Error("Refusing to operate with --repo set to a filesystem root.");
  return resolved;
}

function printJson(value) {
  console.log(JSON.stringify(value, null, 2));
}

function readTextOption(opts) {
  if (opts.text) return opts.text;
  if (opts.file) return fs.readFileSync(path.resolve(opts.file), "utf8");
  if (!process.stdin.isTTY) return fs.readFileSync(0, "utf8");
  return "";
}

export async function cmdActive(opts) {
  const scope = buildScope(requireRepo(opts));
  const cfg = loadHarnessConfig(scope.root);
  const client = await createClient(opts, cfg);
  const sessions = await client.scopedActive(scope);
  const described = [];
  for (const info of sessions) {
    described.push(describeSession(info, {
      yellow: cfg.tokenPressureYellow,
      red: cfg.tokenPressureRed,
      usage: await fetchUsage(client, info.id),
    }));
  }
  if (opts.json) {
    printJson({
      status: "ok",
      transport: client.transport,
      repo: scope.root,
      count: described.length,
      liveness: described.length === 0 ? "unknown" : "known",
      sessions: described,
    });
    return 0;
  }
  console.log(`Scoped active sessions: ${described.length} (repo=${scope.root}, transport=${client.transport})${described.length === 0 ? " [liveness=unknown: /api/session/active is daemon-scoped]" : ""}`);
  for (const s of described) {
    const pct = s.percent === null ? "?" : `${Math.round(s.percent * 100)}%`;
    console.log(`  ${s.id} | ${s.ageMinutes}m | ${s.pressure} ${s.tokens === null ? "?" : s.tokens} (${pct}) | ${s.model} | ${s.directory} | ${s.title}`);
  }
  return 0;
}

export async function cmdSpawn(opts, deps = {}) {
  const scope = buildScope(requireRepo(opts));
  const dir = assertSpawnDir(opts.dir, scope, { allowHome: opts.allowHome });
  const model = parseModelRef(opts.model);
  const cfg = loadHarnessConfig(scope.root);
  const client = deps.client || await createClient(opts, cfg, deps);

  const lease = launchLease(dir);
  const lock = acquireSyncLock({
    lockPath: lease.lockPath,
    waitSec: Number.isFinite(opts.waitSec) ? opts.waitSec : 0,
    repoRoot: dir,
  });
  if (!lock.acquired) {
    throw new Error(
      `SINGLE_WRITER_LEASE: another spawn is in flight for ${dir} (pid ${lock.existingPid}). ` +
      "Wait for it, pass --wait-sec <n>, or run dedup after it finishes.",
    );
  }

  try {
    const active = await client.scopedActive(scope);
    const sameDir = active.filter((info) => info.location && normalizeDir(info.location.directory) === dir);
    if (sameDir.length > 0 && !opts.allowShared) {
      throw new Error(
        `SINGLE_WRITER_LEASE: ${sameDir.length} active session(s) already own ${dir} (${sameDir.map((s) => s.id).join(", ")}). ` +
        "Run dedup first or pass --allow-shared for a read-only companion lane.",
      );
    }

    const schema = await client.loadSchema();
    if (schema && Object.keys(schema).length > 0 && !findOperation(schema, "session.create")) {
      throw new Error("The live /openapi.json has no session.create operation; refusing to invent a creation route.");
    }

    const body = { location: { directory: dir } };
    if (opts.title) body.title = opts.title;
    if (opts.agent) body.agent = opts.agent;
    if (model) body.model = model;
    if (!model) process.stderr.write("WARN: MODEL_UNPINNED - no --model supplied; OpenCode may resolve a catalog default and store it silently.\n");

    if (opts.dryRun) {
      printJson({
        status: "dry-run",
        transport: client.transport,
        leaseKey: lease.key,
        leasePath: lease.lockPath,
        request: body,
        scope: scope.dirs,
        modelPinned: Boolean(model),
      });
      return 0;
    }

    const res = await client.request("POST", "/api/session", body);
    const info = res && res.data ? res.data : res;
    const createdDir = info && info.location && info.location.directory ? normalizeDir(info.location.directory) : null;
    const dirDrift = createdDir !== dir;
    const modelDrift = model ? !modelsEqual(model, info.model) : false;
    if (dirDrift || modelDrift) {
      printJson({
        status: "DRIFT",
        transport: client.transport,
        sessionID: info.id,
        requestedDirectory: dir,
        createdDirectory: info.location && info.location.directory,
        requestedModel: model,
        createdModel: info.model || null,
        flags: { DIR_DRIFT: dirDrift, MODEL_DRIFT: modelDrift },
      });
      process.stderr.write(`ALERT: ${dirDrift ? "DIR_DRIFT " : ""}${modelDrift ? "MODEL_DRIFT " : ""}- session ${info.id} does not match the requested workspace/model.\n`);
      return 3;
    }

    let promptResult = null;
    if (opts.prompt) {
      promptResult = await client.request("POST", `/api/session/${encodeURIComponent(info.id)}/prompt`, {
        text: opts.prompt,
        delivery: opts.delivery || "steer",
      });
    }

    const payload = {
      status: "spawned",
      transport: client.transport,
      leaseKey: lease.key,
      sessionID: info.id,
      directory: info.location && info.location.directory,
      model: info.model || null,
      modelPinned: Boolean(model),
      agent: info.agent || null,
      prompted: Boolean(opts.prompt),
      prompt: promptResult && promptResult.data ? promptResult.data.id : null,
      schemaVerified: Boolean(schema && Object.keys(schema).length > 0),
    };
    if (opts.json) printJson(payload);
    else console.log(`Spawned ${info.id} at ${payload.directory} (${payload.model ? `${payload.model.providerID}/${payload.model.id}` : "default model"})`);
    return 0;
  } finally {
    releaseSyncLock(lock.lockPath);
  }
}

export async function cmdSteer(opts) {
  const scope = buildScope(requireRepo(opts));
  const cfg = loadHarnessConfig(scope.root);
  const client = await createClient(opts, cfg);
  if (!opts.id) throw new Error("steer requires a session id.");
  const info = await client.sessionInfo(opts.id);
  if (!info.location || !isScopedDir(info.location.directory, scope)) {
    throw new Error(`CROSS_REPO_REFUSED: session ${opts.id} belongs to ${info.location ? info.location.directory : "an unknown directory"}, outside --repo scope.`);
  }
  const text = readTextOption(opts);
  if (!text || !text.trim()) throw new Error("steer requires --text, --file, or stdin.");
  const schema = await client.loadSchema();
  if (schema && Object.keys(schema).length > 0 && !findOperation(schema, "session.prompt")) {
    throw new Error("The live /openapi.json has no session.prompt operation.");
  }
  await client.request("POST", `/api/session/${encodeURIComponent(opts.id)}/prompt`, {
    text,
    delivery: opts.delivery || "steer",
  });
  const payload = { status: "steered", transport: client.transport, sessionID: opts.id, delivery: opts.delivery || "steer", bytes: Buffer.byteLength(text, "utf8") };
  if (opts.json) printJson(payload);
  else console.log(`Steered ${opts.id} (${payload.delivery}, ${payload.bytes} bytes)`);
  return 0;
}

export async function cmdInterrupt(opts) {
  const scope = buildScope(requireRepo(opts));
  const cfg = loadHarnessConfig(scope.root);
  const client = await createClient(opts, cfg);
  if (!opts.id) throw new Error("interrupt requires a session id.");
  const info = await client.sessionInfo(opts.id);
  if (!info.location || !isScopedDir(info.location.directory, scope)) {
    throw new Error(`CROSS_REPO_REFUSED: session ${opts.id} belongs to ${info.location ? info.location.directory : "an unknown directory"}, outside --repo scope.`);
  }
  if (opts.dryRun) {
    printJson({ status: "dry-run", transport: client.transport, action: "interrupt", sessionID: opts.id, directory: info.location.directory });
    return 0;
  }
  const res = await client.request("POST", `/api/session/${encodeURIComponent(opts.id)}/interrupt${opts.resume ? "?resume=true" : ""}`);
  const interrupted = Boolean(res && res.interrupted);
  const payload = {
    status: interrupted ? "interrupted" : "unknown",
    transport: client.transport,
    sessionID: opts.id,
    interrupted,
    note: interrupted ? "This OpenCode process stopped an active execution." : "Nothing was running in THIS daemon; the session may still be active elsewhere.",
  };
  if (opts.json) printJson(payload);
  else console.log(`Interrupt ${opts.id}: interrupted=${payload.interrupted} (${payload.note})`);
  return 0;
}

async function replyPermission(client, sessionID, requestID, key, decision, message) {
  const route = `/api/session/${encodeURIComponent(sessionID)}/permission/${encodeURIComponent(requestID)}/reply`;
  const body = { [key]: decision };
  if (message) body.message = message;
  try {
    await client.request("POST", route, body);
    return { key, retried: false };
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      const alternate = key === "decision" ? "reply" : "decision";
      const retryBody = { [alternate]: decision };
      if (message) retryBody.message = message;
      await client.request("POST", route, retryBody);
      return { key: alternate, retried: true };
    }
    throw err;
  }
}

export const DEFAULT_PERMISSION_DWELL_SEC = 20;

// A pending permission request is only a durable BLOCKED verdict once it has survived at
// least `dwellMs`. First-sighting timestamps persist in `.cache/permission-dwell.json` because
// approve-safe and wakeup are separate processes that run minutes-to-hours apart: a single
// instantaneous poll can never settle, while a request still pending across invocations does.
export function evaluatePermissionDwell(pending, seen, { nowMs = Date.now(), dwellMs = DEFAULT_PERMISSION_DWELL_MS } = {}) {
  const next = {};
  const transient = [];
  const settled = [];
  for (const request of Array.isArray(pending) ? pending : []) {
    const id = request && request.id ? String(request.id) : "";
    if (!id) continue;
    const prev = seen && typeof seen === "object" && seen[id] && typeof seen[id] === "object" ? seen[id] : null;
    const firstSeenMs = prev && Number.isFinite(prev.firstSeenMs) ? prev.firstSeenMs : nowMs;
    const aliveMs = Math.max(0, nowMs - firstSeenMs);
    next[id] = { firstSeenMs };
    const row = { id, aliveMs, dwellMs };
    if (aliveMs >= dwellMs) settled.push(row);
    else transient.push(row);
  }
  return { next, transient, settled };
}

export function permissionDwellMs(cfg) {
  const sec = Number(cfg && cfg.permissionDwellSec);
  return (Number.isFinite(sec) && sec >= 0 ? sec : DEFAULT_PERMISSION_DWELL_SEC) * 1000;
}

export function permissionDwellPath(repoRoot) {
  return path.join(repoRoot, ".cache", "permission-dwell.json");
}

export function readPermissionDwell(repoRoot) {
  try {
    const parsed = JSON.parse(fs.readFileSync(permissionDwellPath(repoRoot), "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function writePermissionDwell(repoRoot, state) {
  try {
    const file = permissionDwellPath(repoRoot);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomicSync(file, `${JSON.stringify(state || {})}\n`, { encoding: "utf8" });
  } catch {}
}

function appendApprovalAudit(repoRoot, entry) {
  try {
    const dir = path.join(repoRoot, ".cache");
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, "approve-safe.log"), `${JSON.stringify(entry)}\n`, "utf8");
  } catch {}
}

export async function cmdApproveSafe(opts) {
  const scope = buildScope(requireRepo(opts));
  const cfg = loadHarnessConfig(scope.root);
  const client = await createClient(opts, cfg);
  if (opts.decision && opts.decision !== "once") {
    throw new Error('approve-safe only ever replies "once"; blanket "always" approvals are refused because save[] can widen the rule.');
  }
  const schema = await client.loadSchema();
  const replyKey = choosePermissionReplyKey(schema);
  const active = await client.scopedActive(scope);
  const results = [];
  const audit = [];
  const dwellMs = permissionDwellMs(cfg);
  const dwellSeen = readPermissionDwell(scope.root);
  const dwellState = {};

  for (const info of active) {
    let pending = [];
    try {
      const res = await client.request("GET", `/api/session/${encodeURIComponent(info.id)}/permission`);
      pending = res && Array.isArray(res.data) ? res.data : [];
    } catch (err) {
      results.push({ sessionID: info.id, status: "error", message: err.message });
      continue;
    }
    const dwell = evaluatePermissionDwell(pending, dwellSeen[info.id], { nowMs: Date.now(), dwellMs });
    dwellState[info.id] = dwell.next;
    const settledIds = new Set(dwell.settled.map((row) => row.id));
    for (const request of pending) {
      const verdict = classifyPermission(request, { scope });
      const saveWide = Array.isArray(request.save) ? request.save : [];
      const entry = {
        sessionID: info.id,
        requestID: request.id,
        action: verdict.action || request.action,
        reason: saveWide.length > 0 ? `${verdict.reason}+save-pattern` : verdict.reason,
        decision: verdict.decision,
        command: verdict.command ? verdict.command.slice(0, 240) : "",
        save: saveWide.slice(0, 10),
        // Transient permissions are annotated, never downgraded: a deny stays a deny and is
        // still rejected under --apply. Only BLOCKED reporting waits for the dwell window.
        dwell: verdict.decision === "allow" || settledIds.has(request.id) ? "settled" : "transient",
        applied: false,
      };
      if (opts.apply && verdict.decision !== "review") {
        const decision = verdict.decision === "allow" ? "once" : "reject";
        try {
          const replied = await replyPermission(
            client,
            info.id,
            request.id,
            replyKey,
            decision,
            decision === "reject" ? (opts.message || "Blocked by agent-overwatch approve-safe policy.") : opts.message,
          );
          entry.applied = true;
          entry.replyKey = replied.key;
          entry.replyRetried = replied.retried;
        } catch (err) {
          entry.error = err && err.message ? err.message : String(err);
        }
        audit.push({
          ts: new Date().toISOString(),
          sessionID: info.id,
          requestID: request.id,
          action: entry.action,
          decision,
          reason: entry.reason,
          command: entry.command,
          save: entry.save,
          error: entry.error || null,
        });
      }
      results.push(entry);
    }
  }

  if (opts.apply && audit.length > 0) appendApprovalAudit(scope.root, { ts: new Date().toISOString(), batch: audit.length, entries: audit });
  writePermissionDwell(scope.root, dwellState);
  const summary = {
    status: opts.apply ? "applied" : "dry-run",
    transport: client.transport,
    repo: scope.root,
    sessions: active.length,
    allowed: results.filter((r) => r.decision === "allow").length,
    denied: results.filter((r) => r.decision === "deny").length,
    review: results.filter((r) => r.decision === "review").length,
    // `blocked` is dwell-gated so one instantaneous poll can never inflate it.
    blocked: results.filter((r) => r.decision !== "allow" && r.dwell === "settled").length,
    transient: results.filter((r) => r.decision !== "allow" && r.dwell === "transient").length,
    errors: results.filter((r) => r.status === "error" || Boolean(r.error)).length,
    replyKey,
    schemaVerified: Boolean(schema && Object.keys(schema).length > 0),
    yellow: cfg.tokenPressureYellow,
    red: cfg.tokenPressureRed,
    results,
  };
  if (opts.json) printJson(summary);
  else {
    console.log(`approve-safe (${summary.status}): SUMMARY n=${results.length} sessions=${summary.sessions} allow=${summary.allowed} deny=${summary.denied} review=${summary.review} blocked=${summary.blocked} transient=${summary.transient} errors=${summary.errors} reply_field=${replyKey}`);
    for (const r of results) {
      if (!r.requestID) console.log(`  ${r.sessionID} ERROR ${r.message}`);
      else console.log(`  ${r.decision.toUpperCase()} ${r.sessionID}/${r.requestID} [${r.reason}] ${r.command}${r.save && r.save.length ? ` save=[${r.save.join(",")}]` : ""}${r.error ? ` ERROR=${r.error}` : ""}`);
    }
    console.log("Note: approve-safe is deadlock relief for repositories you own, not a security sandbox.");
    if (!opts.apply) console.log("Dry run only. Re-run with --apply to reply to pending requests (always \"once\").");
  }
  return 0;
}

export async function cmdDedup(opts) {
  const scope = buildScope(requireRepo(opts));
  const cfg = loadHarnessConfig(scope.root);
  const client = await createClient(opts, cfg);
  const active = await client.scopedActive(scope);
  const plans = chooseDedupKeepers(active, { keepId: opts.keep });
  const acted = [];
  for (const plan of plans) {
    for (const dup of plan.duplicates) {
      let interrupted = false;
      if (opts.apply) {
        const res = await client.request("POST", `/api/session/${encodeURIComponent(dup)}/interrupt`);
        interrupted = Boolean(res && res.interrupted);
      }
      acted.push({ directory: plan.directory, keeper: plan.keeper, duplicate: dup, interrupted });
    }
  }
  const summary = { status: opts.apply ? "applied" : "dry-run", transport: client.transport, repo: scope.root, groups: plans.length, actions: acted };
  if (opts.json) printJson(summary);
  else {
    console.log(`dedup (${summary.status}): duplicate groups=${plans.length}`);
    for (const plan of plans) console.log(`  ${plan.directory}: keep ${plan.keeper}, drop ${plan.duplicates.join(", ")}`);
    for (const a of acted) console.log(`  interrupted ${a.duplicate}: ${a.interrupted}`);
    if (!opts.apply && plans.length > 0) console.log("Dry run only. Re-run with --apply to interrupt duplicates.");
  }
  return 0;
}

export async function cmdContext(opts) {
  const scope = buildScope(requireRepo(opts));
  const cfg = loadHarnessConfig(scope.root);
  const client = await createClient(opts, cfg);
  if (!opts.id) throw new Error("context requires a session id.");
  const info = await client.sessionInfo(opts.id);
  if (!info.location || !isScopedDir(info.location.directory, scope)) {
    throw new Error(`CROSS_REPO_REFUSED: session ${opts.id} is outside --repo scope.`);
  }
  let usage = null;
  try {
    usage = readContextUsage(await client.request("GET", `/api/experimental/session/${encodeURIComponent(opts.id)}/context/usage`));
  } catch {
    usage = null;
  }
  const tokens = usage && usage.tokens !== null ? usage.tokens : null;
  const pressure = usage ? tokenPressure(usage, { yellow: cfg.tokenPressureYellow, red: cfg.tokenPressureRed }) : "UNKNOWN";
  const age = sessionAgeMinutes(info);
  const payload = {
    sessionID: opts.id,
    transport: client.transport,
    directory: info.location.directory,
    model: info.model || null,
    tokens,
    window: usage && usage.window !== null ? usage.window : null,
    percent: usage && usage.percent !== null ? usage.percent : null,
    pressure,
    contextUsage: usage ? "ok" : "unavailable",
    ageMinutes: age,
    ageWarning: Number.isFinite(age) ? age >= (cfg.agentAgeWarnMin || DEFAULT_AGENT_AGE_WARN_MIN) : false,
  };
  if (opts.json) printJson(payload);
  else console.log(`Context ${opts.id}: ${payload.pressure} ${tokens === null ? "(context usage unavailable)" : `tokens=${tokens} (${Math.round((usage.percent || 0) * 100)}% of ${usage.window})`} age=${age}m${payload.ageWarning ? " (rotate: age >= threshold)" : ""}`);
  return pressure === "RED" ? 2 : 0;
}

function requireVal(argv, idx, flag) {
  const value = argv[idx + 1];
  if (value === undefined || (value.startsWith("-") && !/^-\d/.test(value))) throw new Error(`Missing value for ${flag}.`);
  return value;
}

function parseArgs(argv) {
  const opts = { command: null, repo: null, json: false, dryRun: false, apply: false, timeoutMs: DEFAULT_OPENCODE_HTTP_TIMEOUT_MS, delivery: "steer", transport: null, bin: null, help: false };
  let i = 0;
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") {
    opts.help = true;
    return opts;
  }
  opts.command = argv[i++];
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--repo") opts.repo = path.resolve(requireVal(argv, i++, "--repo"));
    else if (a === "--url") opts.url = requireVal(argv, i++, "--url");
    else if (a === "--transport") opts.transport = requireVal(argv, i++, "--transport");
    else if (a === "--bin") opts.bin = requireVal(argv, i++, "--bin");
    else if (a === "--json") opts.json = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--apply") opts.apply = true;
    else if (a === "--dir") opts.dir = requireVal(argv, i++, "--dir");
    else if (a === "--model") opts.model = requireVal(argv, i++, "--model");
    else if (a === "--title") opts.title = requireVal(argv, i++, "--title");
    else if (a === "--agent") opts.agent = requireVal(argv, i++, "--agent");
    else if (a === "--prompt") opts.prompt = requireVal(argv, i++, "--prompt");
    else if (a === "--text") opts.text = requireVal(argv, i++, "--text");
    else if (a === "--file") opts.file = requireVal(argv, i++, "--file");
    else if (a === "--delivery") opts.delivery = requireVal(argv, i++, "--delivery");
    else if (a === "--decision") opts.decision = requireVal(argv, i++, "--decision");
    else if (a === "--message") opts.message = requireVal(argv, i++, "--message");
    else if (a === "--keep") opts.keep = requireVal(argv, i++, "--keep");
    else if (a === "--allow-shared") opts.allowShared = true;
    else if (a === "--allow-home") opts.allowHome = true;
    else if (a === "--resume") opts.resume = true;
    else if (a === "--wait-sec") {
      const raw = requireVal(argv, i++, "--wait-sec");
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) throw new Error(`Invalid --wait-sec "${raw}". Expected a non-negative finite number.`);
      opts.waitSec = n;
    } else if (a === "--timeout-ms") {
      const raw = requireVal(argv, i++, "--timeout-ms");
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid --timeout-ms "${raw}". Expected a positive integer.`);
      opts.timeoutMs = n;
    } else if (a === "-h" || a === "--help") opts.help = true;
    else if (!a.startsWith("-") && !opts.id) opts.id = a;
    else throw new Error(`Unknown option "${a}". Run with --help for usage.`);
  }
  if (opts.transport && !["auto", "http", "cli"].includes(opts.transport)) {
    throw new Error(`Invalid --transport "${opts.transport}". Expected auto, http, or cli.`);
  }
  if (opts.delivery && !["steer", "queue"].includes(opts.delivery)) {
    throw new Error(`Invalid --delivery "${opts.delivery}". Expected steer or queue.`);
  }
  if (opts.decision !== undefined && opts.decision !== "once") {
    throw new Error(`Invalid --decision "${opts.decision}". approve-safe only allows "once" (blanket "always" approvals are refused).`);
  }
  return opts;
}

export const HELP = [
  "Usage: node harness/tools/opencode-ctl.mjs <command> --repo <path> [flags]",
  "       (installed projects: node scripts/agent/opencode-ctl.mjs <command> --repo <path>)",
  "",
  "Commands:",
  "  active                     List active sessions inside --repo and its worktrees",
  "  spawn --dir <abs> [--model provider/model[#variant]] [--title <t>] [--agent <a>] [--prompt <text>]",
  "  steer <sessionID> (--text <t> | --file <f> | stdin) [--delivery steer|queue]",
  "  interrupt <sessionID> [--resume]",
  "  approve-safe [--apply] [--decision once] [--message <m>]",
  "  dedup [--apply] [--keep <sessionID>]",
  "  context <sessionID>",
  "",
  "Global flags: --repo <path> (required), --url <http://host:port>, --json, --dry-run,",
  "              --transport <auto|http|cli>, --bin <opencode>, --timeout-ms <n>.",
  "              Cross-repo sessions are always refused.",
].join("\n");

export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  if (opts.help) {
    console.log(HELP);
    return 0;
  }
  switch (opts.command) {
    case "active": return cmdActive(opts);
    case "spawn": return cmdSpawn(opts);
    case "steer": return cmdSteer(opts);
    case "interrupt": return cmdInterrupt(opts);
    case "approve-safe": return cmdApproveSafe(opts);
    case "dedup": return cmdDedup(opts);
    case "context": return cmdContext(opts);
    default: throw new Error(`Unknown command "${opts.command}". Expected active, spawn, steer, interrupt, approve-safe, dedup, or context.`);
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
