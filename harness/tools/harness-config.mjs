#!/usr/bin/env node
// Shared harness-agnostic configuration & runtime identity helpers (zero dependencies).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const GENERIC_NAMES = new Set(["user", "admin", "administrator", "root", "runner", "ubuntu", "git", "dev", "test"]);

// Canonical installed helper list. It lives here because harness-config.mjs is itself always
// copied into <repo>/scripts/agent/, so installed projects can detect every missing helper
// without importing package-only installer code.
export const TOOL_FILES = [
  "harness-config.mjs",
  "privacy-scan.mjs",
  "inbox-watchdog.mjs",
  "query-reqs.mjs",
  "code-outline.mjs",
  "record-prompt.mjs",
  "audit-guard.mjs",
  "opencode-ctl.mjs",
  "t3-ctl.mjs",
  "swarm-plan.mjs",
  "drive-code-sync.mjs",
  "overwatch.mjs",
];

// Canonical, cross-platform lease identity for a workspace directory. Both the T3 cockpit
// and the OpenCode spawn path hash this exact normalized value, so their OS-temp lock files
// collide by design and two cockpits can never become two writers on one tree.
export function normalizeLeaseDir(input) {
  let resolved = path.resolve(String(input || "."));
  try {
    resolved = fs.realpathSync.native(resolved);
  } catch {}
  resolved = resolved.replace(/[\\/]+$/, "") || resolved;
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function launchLease(dir) {
  const canonical = normalizeLeaseDir(dir);
  const key = createHash("sha256").update(canonical).digest("hex");
  return {
    canonical,
    key,
    lockPath: path.join(os.tmpdir(), `agent-overwatch-launch-${key}.lock`),
  };
}

export function isMainModule(importMetaUrl) {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(path.resolve(process.argv[1]));
    const b = fs.realpathSync(path.resolve(fileURLToPath(importMetaUrl)));
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    const a = path.resolve(process.argv[1]);
    const b = path.resolve(fileURLToPath(importMetaUrl));
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
}

export const DEFAULT_HARNESS_CONFIG = {
  maxOperatorWordsBytes: 15360,
  archiveHysteresisBytes: 15360,
  archiveWatermarkBytes: 10752,
  minSystemFreeGiB: 25.0,
  minPacketAgeSec: 30,
  stalePacketWarnSec: 300,
  stagingDraftWarnSec: 900,
  inboxUnreadWarnSec: 300,
  permissionDwellSec: 20,
  tokenPressureYellow: 180000,
  tokenPressureRed: 220000,
  agentAgeWarnMin: 150,
  driveSyncMaxMiB: 250,
  driveSyncWaitSec: 0,
  driveIndexMaxAgeHours: 24,
  docScanDirs: ["docs"],
  extraSpecDocs: [],
  standingPureDocs: [
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
    "docs/reference/requirements/operator-words.md",
    "docs/reference/requirements/README.md",
  ],
  autoIncludeRequirementDocsAsStanding: true,
  forbiddenArtifactExts: [".onnx", ".pt", ".safetensors", ".db", ".sqlite", ".log", ".mp4", ".mkv", ".avi"],
  forbiddenPathRegexes: [],
  allowedArtifactExceptions: [],
  uiTokensFile: null,
  uiScanDirs: [],
  uiCssDiffRegex: null,
  minUiFontPx: 12,
  cmakeGateScripts: [],
  extraLeakRegexes: [],
  t3AutoDetect: true,
  t3Bin: null,
  t3CliTimeoutMs: 5000,
  t3StaleThreadMin: 180,
  t3MinVersion: "0.1.0",
  t3WakeupCritical: false,
  t3DefaultWorkspaceStrategy: "worktree",
  openCodeTransport: "auto",
  openCodeProbeTimeoutMs: 1500,
  openCodeCliTimeoutMs: 60000,
  swarmEnabled: false,
  swarmConcurrencyMode: "demand",
  swarmMinConcurrentSessions: null,
  swarmMaxConcurrentSessions: null,
  swarmRoles: [
    { id: "coordinator", kind: "coordinator", maxConcurrent: 1, readOnly: false },
    { id: "implementer", kind: "implementer", maxConcurrent: null, readOnly: false },
    { id: "scout", kind: "scout", maxConcurrent: null, readOnly: true },
    { id: "verifier", kind: "verifier", maxConcurrent: null, readOnly: true },
  ],
  swarmInteractiveOnlyProviders: ["antigravity"],
  swarmRequireVerifier: true,
};

export const OPENCODE_TRANSPORTS = new Set(["auto", "http", "cli"]);
export const T3_WORKSPACE_STRATEGIES = new Set(["worktree", "root", "existing_worktree"]);
export const SWARM_ROLE_KINDS = new Set(["coordinator", "implementer", "scout", "verifier"]);
export const SWARM_CONCURRENCY_MODES = new Set(["demand", "bounded"]);
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export class HarnessConfigError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "HarnessConfigError";
    this.code = code;
  }
}

function configError(code, message) {
  throw new HarnessConfigError(code, message);
}

function requireBoolean(cfg, key) {
  if (typeof cfg[key] !== "boolean") configError("INVALID_HARNESS_CONFIG", `${key} must be a boolean.`);
}

function requireNumber(cfg, key, { integer = false, min = null } = {}) {
  const value = cfg[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be a finite number.`);
  }
  if (integer && !Number.isInteger(value)) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be an integer.`);
  }
  if (min !== null && value < min) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be >= ${min}.`);
  }
}

function requireString(cfg, key, { nullable = false } = {}) {
  const value = cfg[key];
  if (nullable && value === null) return;
  if (typeof value !== "string" || value.trim().length === 0) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be a non-empty string${nullable ? " or null" : ""}.`);
  }
}

function requireNullableInteger(cfg, key, min) {
  const value = cfg[key];
  if (value === null) return;
  if (!Number.isInteger(value) || value < min) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be null or an integer >= ${min}.`);
  }
}

function requireEnum(cfg, key, allowed) {
  if (!allowed.has(cfg[key])) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be one of: ${[...allowed].join(", ")}.`);
  }
}

function roleProvider(role) {
  for (const key of ["provider", "providerID", "providerInstance", "providerInstanceId"]) {
    if (typeof role[key] === "string" && role[key].trim()) return role[key].trim();
  }
  return null;
}

export function validateHarnessConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    configError("INVALID_HARNESS_CONFIG", "Harness configuration must be a JSON object.");
  }
  const cfg = config;

  requireBoolean(cfg, "t3AutoDetect");
  requireString(cfg, "t3Bin", { nullable: true });
  requireNumber(cfg, "t3CliTimeoutMs", { integer: true, min: 1 });
  requireNumber(cfg, "t3StaleThreadMin", { min: 0 });
  if (typeof cfg.t3MinVersion !== "string" || !SEMVER_RE.test(cfg.t3MinVersion)) {
    configError("INVALID_HARNESS_CONFIG", "t3MinVersion must be a Semantic Versioning string.");
  }
  requireBoolean(cfg, "t3WakeupCritical");
  requireEnum(cfg, "t3DefaultWorkspaceStrategy", T3_WORKSPACE_STRATEGIES);

  requireEnum(cfg, "openCodeTransport", OPENCODE_TRANSPORTS);
  requireNumber(cfg, "openCodeProbeTimeoutMs", { integer: true, min: 1 });
  requireNumber(cfg, "openCodeCliTimeoutMs", { integer: true, min: 1 });

  requireBoolean(cfg, "swarmEnabled");
  requireEnum(cfg, "swarmConcurrencyMode", SWARM_CONCURRENCY_MODES);
  requireNullableInteger(cfg, "swarmMinConcurrentSessions", 1);
  requireNullableInteger(cfg, "swarmMaxConcurrentSessions", 1);
  const hasMin = typeof cfg.swarmMinConcurrentSessions === "number";
  const hasMax = typeof cfg.swarmMaxConcurrentSessions === "number";
  if (hasMin && hasMax && cfg.swarmMinConcurrentSessions > cfg.swarmMaxConcurrentSessions) {
    configError(
      "SWARM_BOUNDS",
      `swarmMinConcurrentSessions (${cfg.swarmMinConcurrentSessions}) must be <= swarmMaxConcurrentSessions (${cfg.swarmMaxConcurrentSessions}).`,
    );
  }
  if (cfg.swarmConcurrencyMode === "bounded" && !hasMin && !hasMax) {
    configError(
      "SWARM_BOUNDS",
      "swarmConcurrencyMode \"bounded\" requires swarmMinConcurrentSessions and/or swarmMaxConcurrentSessions.",
    );
  }

  if (!Array.isArray(cfg.swarmRoles) || cfg.swarmRoles.length === 0) {
    configError("INVALID_HARNESS_CONFIG", "swarmRoles must be a non-empty array.");
  }
  const roleIds = new Set();
  for (const [index, role] of cfg.swarmRoles.entries()) {
    if (!role || typeof role !== "object" || Array.isArray(role)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}] must be an object.`);
    }
    if (typeof role.id !== "string" || role.id.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].id must be a non-empty string.`);
    }
    if (roleIds.has(role.id)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles contains duplicate id "${role.id}".`);
    }
    roleIds.add(role.id);
    if (!SWARM_ROLE_KINDS.has(role.kind)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].kind must be one of: ${[...SWARM_ROLE_KINDS].join(", ")}.`);
    }
    if (role.maxConcurrent !== null && (!Number.isInteger(role.maxConcurrent) || role.maxConcurrent < 1)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].maxConcurrent must be null or a positive integer.`);
    }
    if (typeof role.readOnly !== "boolean") {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].readOnly must be a boolean.`);
    }
    const provider = roleProvider(role);
    if (provider !== null && (typeof provider !== "string" || provider.length === 0)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}] provider must be a non-empty string when present.`);
    }
  }

  if (!Array.isArray(cfg.swarmInteractiveOnlyProviders)) {
    configError("INVALID_HARNESS_CONFIG", "swarmInteractiveOnlyProviders must be an array of provider names.");
  }
  const interactiveOnly = new Set();
  for (const [index, provider] of cfg.swarmInteractiveOnlyProviders.entries()) {
    if (typeof provider !== "string" || provider.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `swarmInteractiveOnlyProviders[${index}] must be a non-empty string.`);
    }
    interactiveOnly.add(provider.trim().toLowerCase());
  }
  requireBoolean(cfg, "swarmRequireVerifier");

  // Terms-of-service invariant: an interactive-only provider (for example an IDE
  // subscription) may drive at most one human-paced session. It must never be assigned
  // to an automated implementer/scout/verifier lane or to any lane that fans out in parallel.
  for (const role of cfg.swarmRoles) {
    const provider = roleProvider(role);
    if (!provider || !interactiveOnly.has(provider.toLowerCase())) continue;
    const automated = role.kind === "implementer" || role.kind === "scout" || role.kind === "verifier";
    if (automated || role.maxConcurrent !== 1) {
      configError(
        "SWARM_TOS_VIOLATION",
        `Swarm role "${role.id}" assigns interactive-only provider "${provider}" to an automated or parallel lane.`,
      );
    }
  }

  return cfg;
}

export function loadHarnessConfig(repoRoot) {
  const cfgPath = path.join(repoRoot, ".agent-harness.json");
  let userCfg = {};
  if (fs.existsSync(cfgPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8").replace(/^\uFEFF/, ""));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Root JSON value must be an object.");
      }
      userCfg = parsed;
    } catch (err) {
      throw new Error(`Invalid JSON in ${cfgPath}: ${err && err.message ? err.message : String(err)}`);
    }
  }
  const merged = { ...DEFAULT_HARNESS_CONFIG, ...userCfg };
  if (merged.autoIncludeRequirementDocsAsStanding) {
    const set = new Set(merged.standingPureDocs);
    for (const sub of ["docs/reference/requirements", "docs/reference/requirements/operator-words-archive"]) {
      const d = path.join(repoRoot, sub);
      if (fs.existsSync(d)) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          if (e.isFile() && e.name.endsWith(".md")) set.add(`${sub}/${e.name}`);
        }
      }
    }
    merged.standingPureDocs = [...set];
  }
  return validateHarnessConfig(merged);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function detectOperatorIdentities(repoRoot) {
  const candidates = new Set();
  try {
    const u = os.userInfo().username;
    if (u) candidates.add(u.trim());
  } catch {}
  for (const envKey of ["USERNAME", "USER"]) {
    if (process.env[envKey]) candidates.add(process.env[envKey].trim());
  }
  try {
    const gitName = execFileSync("git", ["config", "user.name"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (gitName) candidates.add(gitName);
  } catch {}

  const regexes = [];
  for (const name of candidates) {
    if (!name || name.length < 4 || GENERIC_NAMES.has(name.toLowerCase())) continue;
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      regexes.push(new RegExp(parts.map(escapeRegex).join("\\s*"), "gi"));
    } else if (name.length >= 5) {
      regexes.push(new RegExp(`\\b${escapeRegex(name)}\\b`, "gi"));
    }
  }
  return regexes;
}
