#!/usr/bin/env node
// Control-plane enforcement helpers for Agent Overwatch (zero dependencies).
// Provides unknown config-key detection, git hook enforcement inspection, a
// deterministic hard-vs-advisory Control Coverage Summary with an evidence gate,
// verified checkpoint SHAs, and deterministic MAST thrash/oscillation gating.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DEFAULT_HARNESS_CONFIG, cleanGitEnv, loadHarnessConfig } from "./harness-config.mjs";

// MAST thrash/oscillation thresholds: two consecutive failures or repeated error/state
// signatures trip a bounded abstention/escalation warning instead of blind retries.
export const THRASH_STRIKE_LIMIT = 2;
export const STATE_OSCILLATION_LIMIT = 2;

// Git checkpoint SHAs must be 7-40 hexadecimal characters (abbreviated or full).
export const CHECKPOINT_SHA_RE = /^[0-9a-f]{7,40}$/i;

// Bounded git probes prevent hangs and unbounded memory on corrupt or huge repositories.
export const GIT_PROBE_TIMEOUT_MS = 4000;
export const GIT_PROBE_MAX_BUFFER = 4 * 1024 * 1024;

// Standard git hooks that enforce local gates before commit, message, or push.
export const STANDARD_GIT_HOOKS = Object.freeze(["pre-commit", "pre-push", "commit-msg"]);

// Canonical githooks(5) names so README.md, dotfiles, or helper scripts in a
// hooks directory never register as active or non-executable git hooks.
const KNOWN_GIT_HOOKS = new Set([
  "applypatch-msg",
  "pre-applypatch",
  "post-applypatch",
  "pre-commit",
  "pre-merge-commit",
  "prepare-commit-msg",
  "commit-msg",
  "post-commit",
  "pre-rebase",
  "post-checkout",
  "post-merge",
  "pre-push",
  "pre-receive",
  "update",
  "proc-receive",
  "post-receive",
  "post-update",
  "reference-transaction",
  "push-to-checkout",
  "pre-auto-gc",
  "post-rewrite",
  "sendemail-validate",
  "fsmonitor-watchman",
  "p4-changelist",
  "p4-prepare-changelist",
  "p4-post-changelist",
  "p4-pre-submit",
  "post-index-change",
]);

const MAX_SUGGESTION_DISTANCE = 3;
const GIT_HOOKS_SAMPLE_SUFFIX = ".sample";
const POSIX_EXEC_BITS = 0o111;
const CHECKPOINT_COMMIT_RE = /^[0-9a-f]{40}$/i;
const SIGNATURE_DISPLAY_MAX_CHARS = 80;
const MAX_FORMATTED_UNKNOWN_KEYS = 10;

const AGENT_SCRIPTS_TEST_CANDIDATES = Object.freeze([
  "tests/agentScripts.test.mjs",
  "scripts/agent/agentScripts.test.mjs",
  "test/agentScripts.test.mjs",
  "agentScripts.test.mjs",
]);

// Canonical nested schema catalogs. Keys shown in DEFAULT_HARNESS_CONFIG are also
// unioned in so new default keys never register as false positives.
const NESTED_OBJECT_KEYS = Object.freeze({
  t3: Object.freeze(["mode"]),
  hardcodeAudit: Object.freeze(["enabled", "include", "exclude", "allowPatterns"]),
  requirementBlockAudit: Object.freeze(["enabled", "failOnFindings", "scanPaths", "markers"]),
  privacy: Object.freeze(["allowRules", "ignorePathRegexes"]),
  audit: Object.freeze(["customChecks", "maxLivingDocBytes", "livingDocs", "maxAgentsMdBytes", "maxSkillLines", "maxSkillBytes", "promptHygiene", "defaultOnWiring"]),
  requirements: Object.freeze(["operatorWordsPath", "archiveDir", "requirementDir", "goalPromptsPath", "ignorePathRegexes"]),
  drive: Object.freeze(["midwaveLagWarnHours"]),
  sessionHealth: Object.freeze(["maxCronRuns", "maxCronItems", "protectedCronWorktreeBranches"]),
  runtimeProof: Object.freeze(["enabled", "hosts", "requireAccelerator", "requiredRuntimes", "minGpuUtilizationPercent", "proofPath", "maxProofAgeHours"]),
});
const PROMPT_HYGIENE_OBJECT_KEYS = Object.freeze(["enabled", "foreignProjectTerms", "maxNegativeConstraintRatio", "maxNegativeLines", "maxInlinePromptChars"]);
const DEFAULT_ON_WIRING_OBJECT_KEYS = Object.freeze(["enabled", "include", "exclude", "allowPatterns"]);
const AUDIT_NESTED_OBJECT_KEYS = Object.freeze({
  promptHygiene: PROMPT_HYGIENE_OBJECT_KEYS,
  defaultOnWiring: DEFAULT_ON_WIRING_OBJECT_KEYS,
});
const VERIFY_HOOK_KEYS = Object.freeze([
  "name",
  "command",
  "args",
  "cwd",
  "timeoutMs",
  "maxBuffer",
  "required",
  "enabled",
]);
const SWARM_ROLE_KEYS = Object.freeze([
  "id",
  "kind",
  "maxConcurrent",
  "readOnly",
  "provider",
  "providerID",
  "providerInstance",
  "providerInstanceId",
]);
const BUILD_GATE_KEYS = Object.freeze(["script", "command", "args", "withSourceDir"]);
const PRIVACY_ALLOW_ITEM_KEYS = Object.freeze(["file", "pattern", "kinds", "reason"]);
const ARRAY_ITEM_KEYS = Object.freeze({
  verifyHooks: VERIFY_HOOK_KEYS,
  swarmRoles: SWARM_ROLE_KEYS,
  buildGateScripts: BUILD_GATE_KEYS,
  cmakeGateScripts: BUILD_GATE_KEYS,
  privacyAllow: PRIVACY_ALLOW_ITEM_KEYS,
  allowRules: PRIVACY_ALLOW_ITEM_KEYS,
  customChecks: VERIFY_HOOK_KEYS,
});
// Deprecated top-level alias keys accepted for backward compatibility even if absent from a custom defaults object.
const ALIAS_TOP_LEVEL_KEYS = Object.freeze(["cmakeGateScripts"]);

const EXECUTED_CHECK_STATUSES = new Set(["PASS", "FAIL", "WARN"]);
const SKIPPED_CHECK_STATUSES = new Set(["SKIP", "SKIPPED"]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function nonNegativeInt(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function sameHeadSha(left, right) {
  if (left === right) return true;
  if (typeof left !== "string" || typeof right !== "string") return false;
  if (CHECKPOINT_SHA_RE.test(left) && CHECKPOINT_SHA_RE.test(right)) {
    const a = left.toLowerCase();
    const b = right.toLowerCase();
    return a.startsWith(b) || b.startsWith(a);
  }
  return false;
}

function truncateText(text, maxChars = SIGNATURE_DISPLAY_MAX_CHARS) {
  const value = String(text ?? "");
  if (value.length <= maxChars) return value;
  return `${value.slice(0, Math.max(0, maxChars - 3))}...`;
}

function boundedLevenshtein(leftInput, rightInput, maxDistance = MAX_SUGGESTION_DISTANCE) {
  const left = String(leftInput);
  const right = String(rightInput);
  if (left === right) return 0;
  if (Math.abs(left.length - right.length) > maxDistance) return Infinity;
  let previous = new Array(right.length + 1);
  for (let j = 0; j <= right.length; j++) previous[j] = j;
  for (let i = 1; i <= left.length; i++) {
    const current = new Array(right.length + 1);
    current[0] = i;
    let rowMin = current[0];
    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (current[j] < rowMin) rowMin = current[j];
    }
    if (rowMin > maxDistance) return Infinity;
    previous = current;
  }
  return previous[right.length] <= maxDistance ? previous[right.length] : Infinity;
}

function findClosestKey(key, candidates) {
  let bestKey = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = boundedLevenshtein(key, candidate);
    if (distance < bestDistance || (distance === bestDistance && bestKey !== null && candidate < bestKey)) {
      bestKey = candidate;
      bestDistance = distance;
    }
  }
  return Number.isFinite(bestDistance) ? bestKey : null;
}

function suggestSiblingKey(key, allowedKeys) {
  const prefix = key.slice(0, Math.min(2, key.length)).toLowerCase();
  const list = [...allowedKeys];
  const samePrefix = list.filter((candidate) => candidate.slice(0, prefix.length).toLowerCase() === prefix);
  const preferred = findClosestKey(key, samePrefix);
  if (preferred !== null) return preferred;
  return findClosestKey(key, list);
}

function collectUnknownKeys(objectValue, allowedKeys, prefix, findings) {
  for (const key of Object.keys(objectValue)) {
    if (allowedKeys.has(key)) continue;
    findings.push({
      path: prefix ? `${prefix}.${key}` : key,
      key,
      suggestion: suggestSiblingKey(key, allowedKeys),
    });
  }
}

// Inspects top-level .agent-harness.json keys and known nested object/array-item
// schemas. Unknown keys would otherwise be silently ignored by shallow merges.
export function detectUnknownConfigKeys(rawConfig, defaultConfig = DEFAULT_HARNESS_CONFIG) {
  if (rawConfig === null || rawConfig === undefined) {
    return { ok: true, unknownKeys: [] };
  }
  if (!isPlainObject(rawConfig)) {
    return { ok: false, unknownKeys: [] };
  }
  const baseConfig = isPlainObject(defaultConfig) ? defaultConfig : DEFAULT_HARNESS_CONFIG;
  const allowedTopLevel = new Set([...Object.keys(baseConfig), ...ALIAS_TOP_LEVEL_KEYS]);
  const findings = [];

  collectUnknownKeys(rawConfig, allowedTopLevel, "", findings);

  for (const [nestedKey] of Object.entries(NESTED_OBJECT_KEYS)) {
    const nestedValue = rawConfig[nestedKey];
    if (!allowedTopLevel.has(nestedKey) || !isPlainObject(nestedValue)) continue;
    const defaultNested = isPlainObject(baseConfig[nestedKey]) ? Object.keys(baseConfig[nestedKey]) : [];
    const allowedNested = new Set([...defaultNested, ...NESTED_OBJECT_KEYS[nestedKey]]);
    collectUnknownKeys(nestedValue, allowedNested, nestedKey, findings);
    if (nestedKey === "audit") {
      for (const [subKey, subKeys] of Object.entries(AUDIT_NESTED_OBJECT_KEYS)) {
        if (!isPlainObject(nestedValue[subKey]) || !allowedNested.has(subKey)) continue;
        const defaultSubKeys = isPlainObject(baseConfig.audit) && isPlainObject(baseConfig.audit[subKey])
          ? Object.keys(baseConfig.audit[subKey])
          : [];
        collectUnknownKeys(
          nestedValue[subKey],
          new Set([...defaultSubKeys, ...subKeys]),
          `audit.${subKey}`,
          findings,
        );
      }
    }
    for (const [arrayKey, itemKeys] of Object.entries(ARRAY_ITEM_KEYS)) {
      if (!allowedNested.has(arrayKey) || !Array.isArray(nestedValue[arrayKey])) continue;
      const allowedItemKeys = new Set(itemKeys);
      for (let index = 0; index < nestedValue[arrayKey].length; index++) {
        const item = nestedValue[arrayKey][index];
        if (!isPlainObject(item)) continue;
        collectUnknownKeys(item, allowedItemKeys, `${nestedKey}.${arrayKey}[${index}]`, findings);
      }
    }
  }

  for (const [arrayKey, itemKeys] of Object.entries(ARRAY_ITEM_KEYS)) {
    const arrayValue = rawConfig[arrayKey];
    if (!allowedTopLevel.has(arrayKey) || !Array.isArray(arrayValue)) continue;
    const allowedItemKeys = new Set(itemKeys);
    for (let index = 0; index < arrayValue.length; index++) {
      const item = arrayValue[index];
      if (!isPlainObject(item)) continue;
      collectUnknownKeys(item, allowedItemKeys, `${arrayKey}[${index}]`, findings);
    }
  }

  findings.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return { ok: findings.length === 0, unknownKeys: findings };
}

function runGitProbe(repoRoot, args) {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      env: cleanGitEnv(),
      encoding: "utf8",
      maxBuffer: GIT_PROBE_MAX_BUFFER,
      timeout: GIT_PROBE_TIMEOUT_MS,
      shell: false,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
  } catch {
    return null;
  }
}

function resolveGitCommonDir(repoRoot) {
  const dotGitPath = path.join(repoRoot, ".git");
  try {
    const stat = fs.statSync(dotGitPath);
    if (stat.isDirectory()) return dotGitPath;
    if (stat.isFile()) {
      const raw = fs.readFileSync(dotGitPath, "utf8");
      const match = raw.match(/^gitdir:\s*(.+)$/m);
      if (match) {
        const rawGitDir = match[1].trim();
        const gitDir = path.isAbsolute(rawGitDir) ? path.normalize(rawGitDir) : path.resolve(repoRoot, rawGitDir);
        const commonDirFile = path.join(gitDir, "commondir");
        try {
          if (fs.statSync(commonDirFile).isFile()) {
            const rawCommon = fs.readFileSync(commonDirFile, "utf8").trim();
            if (rawCommon) {
              const resolvedCommon = path.isAbsolute(rawCommon) ? path.normalize(rawCommon) : path.resolve(gitDir, rawCommon);
              if (fs.statSync(resolvedCommon).isDirectory()) return resolvedCommon;
            }
          }
        } catch {}
        try {
          if (fs.statSync(gitDir).isDirectory()) return gitDir;
        } catch {}
      }
    }
  } catch {}
  const gitCommonDir = runGitProbe(repoRoot, ["rev-parse", "--git-common-dir"]);
  if (gitCommonDir) {
    return path.isAbsolute(gitCommonDir) ? path.normalize(gitCommonDir) : path.resolve(repoRoot, gitCommonDir);
  }
  return null;
}

function resolveHooksDirectory(repoRoot) {
  const resolvedRoot = path.resolve(repoRoot);
  const commonDir = resolveGitCommonDir(resolvedRoot);
  if (!commonDir) return null;
  const configuredRaw = runGitProbe(resolvedRoot, ["config", "--get", "core.hooksPath"]);
  const configured = configuredRaw ? configuredRaw.split(/\r?\n/)[0].trim() : "";
  if (configured) {
    let candidate = configured;
    if (candidate === "~" || candidate.startsWith("~/") || candidate.startsWith("~\\")) {
      const rest = candidate.slice(1).replace(/^[\\/]+/, "");
      candidate = rest ? path.join(os.homedir(), rest) : os.homedir();
    }
    return path.isAbsolute(candidate) ? path.resolve(candidate) : path.resolve(resolvedRoot, candidate);
  }
  return path.join(commonDir, "hooks");
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function redactLocalPaths(text, entriesInput = {}) {
  if (typeof text !== "string" || text.length === 0) return text;
  const entries = [];
  const addEntry = (value, replacement) => {
    if (typeof value !== "string" || value.length === 0) return;
    const normalized = path.normalize(value);
    const resolved = path.resolve(value);
    const variants = new Set();
    for (const base of [resolved, normalized]) {
      if (!base || base === path.parse(base).root || base === "/" || base === "\\") continue;
      variants.add(base);
      if (process.platform === "win32") {
        variants.add(base.replace(/\\/g, "/"));
        variants.add(base.replace(/\//g, "\\"));
      }
    }
    for (const variant of variants) {
      if (variant) entries.push({ pattern: variant, replacement });
    }
  };
  addEntry(entriesInput.repoRoot, "<repo>");
  addEntry(entriesInput.hooksDir, "<hooks>");
  addEntry(entriesInput.homeDir, "<home>");
  addEntry(entriesInput.tmpDir, "<tmp>");
  entries.sort((left, right) => right.pattern.length - left.pattern.length);
  let output = text;
  for (const entry of entries) {
    if (process.platform === "win32") {
      output = output.replace(new RegExp(escapeRegex(entry.pattern), "gi"), entry.replacement);
    } else {
      output = output.split(entry.pattern).join(entry.replacement);
    }
  }
  return output;
}

function hookSortOrder(left, right) {
  const leftIndex = STANDARD_GIT_HOOKS.indexOf(left);
  const rightIndex = STANDARD_GIT_HOOKS.indexOf(right);
  if (leftIndex !== -1 || rightIndex !== -1) {
    if (leftIndex === -1) return 1;
    if (rightIndex === -1) return -1;
    return leftIndex - rightIndex;
  }
  return left < right ? -1 : left > right ? 1 : 0;
}

function finalizeHookReport({ status, hooksDir, activeHooks, nonExecutableHooks, detail, redactPaths, repoRoot }) {
  if (redactPaths) {
    const redactionEntries = {
      repoRoot,
      hooksDir,
      homeDir: os.homedir(),
      tmpDir: os.tmpdir(),
    };
    return {
      ok: status === "enforced",
      status,
      hooksDir: hooksDir ? redactLocalPaths(hooksDir, redactionEntries) : null,
      activeHooks,
      nonExecutableHooks,
      detail: redactLocalPaths(detail, redactionEntries),
    };
  }
  return {
    ok: status === "enforced",
    status,
    hooksDir,
    activeHooks,
    nonExecutableHooks,
    detail,
  };
}

// Inspects the effective git hooks directory (respecting core.hooksPath and linked
// worktree .git indirection). POSIX checks the executable bit; Windows checks a
// non-empty hook file.
export function inspectGitHooksEnforcement(repoRoot, opts = {}) {
  const options = isPlainObject(opts) ? opts : {};
  const resolvedRoot = path.resolve(repoRoot || process.cwd());
  const hooksDir = resolveHooksDirectory(resolvedRoot);
  const redactPaths = options.redactPaths === true;
  if (!hooksDir) {
    return finalizeHookReport({
      status: "none",
      hooksDir: null,
      activeHooks: [],
      nonExecutableHooks: [],
      detail: "Not a git repository or git hooks directory could not be resolved",
      redactPaths,
      repoRoot: resolvedRoot,
    });
  }

  const activeHooks = [];
  const nonExecutableHooks = [];
  const isWindows = process.platform === "win32";
  let entries = [];
  try {
    entries = fs.readdirSync(hooksDir, { withFileTypes: true });
  } catch {
    entries = [];
  }
  for (const entry of entries) {
    if (!entry || !entry.name || entry.name.endsWith(GIT_HOOKS_SAMPLE_SUFFIX)) continue;
    if (!KNOWN_GIT_HOOKS.has(entry.name)) continue;
    const fullPath = path.join(hooksDir, entry.name);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    const active = isWindows ? stat.size > 0 : (stat.mode & POSIX_EXEC_BITS) !== 0;
    if (active) activeHooks.push(entry.name);
    else nonExecutableHooks.push(entry.name);
  }
  activeHooks.sort(hookSortOrder);
  nonExecutableHooks.sort(hookSortOrder);

  let status = "none";
  if (activeHooks.length > 0) status = "enforced";
  else if (nonExecutableHooks.length > 0) status = "non-executable";

  let detail;
  if (status === "enforced") {
    detail = `Executable git hooks active: ${activeHooks.join(", ")}`;
    if (nonExecutableHooks.length > 0) detail += `; non-executable: ${nonExecutableHooks.join(", ")}`;
  } else if (status === "non-executable") {
    detail = `Git hooks present but not executable: ${nonExecutableHooks.join(", ")}`;
  } else {
    detail = `No active git hooks found in ${hooksDir}`;
  }
  return finalizeHookReport({
    status,
    hooksDir,
    activeHooks,
    nonExecutableHooks,
    detail,
    redactPaths,
    repoRoot: resolvedRoot,
  });
}

function isPathInsideRoot(candidatePath, rootPath) {
  const rel = path.relative(rootPath, candidatePath);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function readRawConfigForRepo(repoRoot, opts) {
  if (Object.prototype.hasOwnProperty.call(opts, "rawConfig")) {
    if (opts.rawConfig !== null && opts.rawConfig !== undefined && !isPlainObject(opts.rawConfig)) {
      return { rawConfig: opts.rawConfig, configError: "rawConfig must be a plain object" };
    }
    return { rawConfig: opts.rawConfig, configError: null };
  }
  const configPath = path.join(repoRoot, ".agent-harness.json");
  let lstat;
  try {
    lstat = fs.lstatSync(configPath);
  } catch (err) {
    if (err && err.code === "ENOENT") return { rawConfig: {}, configError: null };
    return { rawConfig: null, configError: err && err.message ? err.message : String(err) };
  }
  if (lstat.isSymbolicLink() || !lstat.isFile()) {
    return {
      rawConfig: null,
      configError: "Config .agent-harness.json must be a regular file (symlinks are not allowed)",
    };
  }
  try {
    const realRoot = fs.realpathSync(repoRoot);
    const realConfig = fs.realpathSync(configPath);
    if (!isPathInsideRoot(realConfig, realRoot)) {
      return {
        rawConfig: null,
        configError: "Config .agent-harness.json must resolve inside the repository root",
      };
    }
  } catch (err) {
    return { rawConfig: null, configError: err && err.message ? err.message : String(err) };
  }
  let rawText;
  try {
    rawText = fs.readFileSync(configPath, "utf8").replace(/^\uFEFF/, "");
  } catch (err) {
    return { rawConfig: null, configError: err && err.message ? err.message : String(err) };
  }
  try {
    const parsed = JSON.parse(rawText);
    if (!isPlainObject(parsed)) {
      return { rawConfig: null, configError: "root JSON value must be an object" };
    }
    return { rawConfig: parsed, configError: null };
  } catch (err) {
    return { rawConfig: null, configError: err && err.message ? err.message : String(err) };
  }
}

function countEnabledVerifyHooks(list) {
  if (!Array.isArray(list)) return 0;
  return list.filter((hook) => isPlainObject(hook) && hook.enabled !== false).length;
}

function resolveVerifyHookInput(opts, cfg) {
  const raw = opts.verifyHooks;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { enabled: Math.max(0, Math.floor(raw)), runResults: null };
  }
  if (Array.isArray(raw)) {
    const looksLikeRunResults = raw.length > 0 && raw.every((item) => isPlainObject(item) && typeof item.status === "string");
    if (looksLikeRunResults) {
      const executed = raw.filter((item) => EXECUTED_CHECK_STATUSES.has(normalizeCheckStatus(item.status))).length;
      return { enabled: executed, runResults: raw };
    }
    return { enabled: countEnabledVerifyHooks(raw), runResults: null };
  }
  return { enabled: countEnabledVerifyHooks(cfg && cfg.verifyHooks), runResults: null };
}

function normalizeCheckStatus(status) {
  return String(status ?? "").trim().toUpperCase();
}

function detectAgentScriptsTest(repoRoot, opts) {
  if (typeof opts.agentScriptsTestPresent === "boolean") return opts.agentScriptsTestPresent;
  for (const rel of AGENT_SCRIPTS_TEST_CANDIDATES) {
    try {
      if (fs.statSync(path.join(repoRoot, rel)).isFile()) return true;
    } catch {}
  }
  return false;
}

// Deterministic Control Coverage Summary separating exit-code-enforced gates from
// advisory Markdown prose, plus an evidence gate that flags missing verification
// evidence instead of silently claiming a verified pass.
export function buildControlCoverageSummary(opts = {}) {
  const options = isPlainObject(opts) ? opts : {};
  const repoRoot = path.resolve(options.repoRoot || options.repo || process.cwd());
  const redactPaths = options.redactPaths === true;
  const { rawConfig, configError } = readRawConfigForRepo(repoRoot, options);
  let cfg = options.cfg;
  let configLoadError = configError;
  if (!isPlainObject(cfg)) {
    try {
      cfg = loadHarnessConfig(repoRoot);
    } catch (err) {
      cfg = DEFAULT_HARNESS_CONFIG;
      if (!configLoadError) configLoadError = err && err.message ? err.message : String(err);
    }
  }
  if (redactPaths && configLoadError) {
    configLoadError = redactLocalPaths(configLoadError, {
      repoRoot,
      homeDir: os.homedir(),
      tmpDir: os.tmpdir(),
    });
  }

  const unknownConfigKeys = configError
    ? { ok: false, unknownKeys: [] }
    : detectUnknownConfigKeys(rawConfig, DEFAULT_HARNESS_CONFIG);
  const hookInput = resolveVerifyHookInput(options, cfg);
  const gitHooks = inspectGitHooksEnforcement(repoRoot, { redactPaths });
  const agentScriptsTestPresent = detectAgentScriptsTest(repoRoot, options);

  let runResults = null;
  if (Array.isArray(options.verifyChecks)) runResults = options.verifyChecks;
  else if (Array.isArray(options.verifySteps)) runResults = options.verifySteps;
  else if (Array.isArray(hookInput.runResults)) runResults = hookInput.runResults;

  let executableChecksRun = 0;
  let skippedChecks = 0;
  if (runResults !== null) {
    for (const item of runResults) {
      const status = normalizeCheckStatus(item && item.status);
      if (EXECUTED_CHECK_STATUSES.has(status)) executableChecksRun++;
      else if (SKIPPED_CHECK_STATUSES.has(status)) skippedChecks++;
    }
  } else {
    executableChecksRun = hookInput.enabled + (agentScriptsTestPresent ? 1 : 0);
  }

  const evidenceOk = executableChecksRun > 0;
  const evidenceGate = {
    ok: evidenceOk,
    executableChecksRun,
    skippedChecks,
    verifyHooksEnabled: hookInput.enabled,
    agentScriptsTestPresent,
    code: evidenceOk ? null : "MISSING_VERIFICATION_EVIDENCE",
    message: evidenceOk
      ? `At least ${executableChecksRun} executable verification check(s) ran or are configured.`
      : "MISSING_VERIFICATION_EVIDENCE: zero executable checks ran (all SKIP, empty verifyHooks, and no agentScripts.test.mjs).",
  };

  const hardEnforcedGates = [
    {
      id: "audit-guard",
      status: "ENFORCED",
      detail: "CLI exit-code gate for docs, links, privacy, encoding, and hardcoded values",
    },
    {
      id: "privacy-scan",
      status: "ENFORCED",
      detail: "CLI exit-code gate for tracked-file secret, identity, and path leaks",
    },
  ];
  const advisoryMarkdownRules = [
    {
      id: "agents-md-prose",
      status: "ADVISORY",
      detail: "AGENTS.md prose rules are advisory; enforce them with CLI gates or verifyHooks",
    },
    {
      id: "skill-md-prose",
      status: "ADVISORY",
      detail: "SKILL.md prose rules are advisory; enforce them with CLI gates or verifyHooks",
    },
    {
      id: "handoff-md-prose",
      status: "ADVISORY",
      detail: "HANDOFF.md prose rules are advisory; enforce them with CLI gates or verifyHooks",
    },
  ];

  if (hookInput.enabled > 0) {
    hardEnforcedGates.push({
      id: "verify-hooks",
      status: "ENFORCED",
      detail: `${hookInput.enabled} enabled verifyHooks command(s)`,
    });
  } else {
    advisoryMarkdownRules.push({
      id: "verify-hooks-unconfigured",
      status: "ADVISORY",
      detail: "verifyHooks is empty or disabled; no declarative hook commands are configured",
    });
  }

  if (gitHooks.status === "enforced") {
    hardEnforcedGates.push({
      id: "git-hooks",
      status: "ENFORCED",
      detail: `Active executable git hooks: ${gitHooks.activeHooks.join(", ")}`,
    });
  } else if (gitHooks.status === "non-executable") {
    advisoryMarkdownRules.push({
      id: "git-hooks-non-executable",
      status: "ADVISORY",
      detail: gitHooks.detail,
    });
  } else {
    advisoryMarkdownRules.push({
      id: "git-hooks-missing",
      status: "ADVISORY",
      detail: gitHooks.detail,
    });
  }

  const configKeyDetail = unknownConfigKeys.ok
    ? "0 unknown .agent-harness.json keys"
    : unknownConfigKeys.unknownKeys.length > 0
      ? `${unknownConfigKeys.unknownKeys.length} unknown .agent-harness.json key(s) detected`
      : `invalid .agent-harness.json configuration${configLoadError ? ` (${configLoadError})` : ""}`;

  hardEnforcedGates.push(
    {
      id: "unknown-config-key-validator",
      status: unknownConfigKeys.ok ? "ENFORCED" : "FAIL",
      detail: configKeyDetail,
    },
    {
      id: "atomic-locks",
      status: "ENFORCED",
      detail: "Exclusive launch and sync lock files prevent concurrent writers",
    },
    {
      id: "mast-thrash-oscillation",
      status: "ENFORCED",
      detail: `Bounded retries at THRASH_STRIKE_LIMIT=${THRASH_STRIKE_LIMIT} and STATE_OSCILLATION_LIMIT=${STATE_OSCILLATION_LIMIT}`,
    },
  );

  const warnings = [];
  if (configLoadError || (!unknownConfigKeys.ok && unknownConfigKeys.unknownKeys.length === 0)) {
    warnings.push("INVALID_HARNESS_CONFIG");
  }
  if (!unknownConfigKeys.ok && unknownConfigKeys.unknownKeys.length > 0) warnings.push("UNKNOWN_CONFIG_KEYS");
  if (!evidenceGate.ok) warnings.push("MISSING_VERIFICATION_EVIDENCE");

  return {
    ok: warnings.length === 0,
    hardEnforcedGates,
    advisoryMarkdownRules,
    counts: {
      hardEnforced: hardEnforcedGates.length,
      advisory: advisoryMarkdownRules.length,
    },
    unknownConfigKeys,
    gitHooks,
    evidenceGate,
    unverifiedClaims: evidenceGate.ok ? [] : ["MISSING_VERIFICATION_EVIDENCE"],
    warnings,
    configError: configLoadError || null,
  };
}

// Formats a Control Coverage Summary as concise ASCII lines for doctor/audit output.
export function formatControlCoverageSummary(summary) {
  const data = isPlainObject(summary) ? summary : {};
  const hardGates = Array.isArray(data.hardEnforcedGates) ? data.hardEnforcedGates : [];
  const advisoryRules = Array.isArray(data.advisoryMarkdownRules) ? data.advisoryMarkdownRules : [];
  const lines = [
    `Control Coverage Summary: ${data.ok === false ? "GAPS" : "OK"} (hardEnforced=${hardGates.length}, advisory=${advisoryRules.length})`,
    `  Hard-Enforced Gates (${hardGates.length}):`,
  ];
  for (const gate of hardGates) {
    lines.push(`    [${gate.status || "ENFORCED"}] ${gate.id}: ${gate.detail}`);
  }
  lines.push(`  Advisory Markdown Rules (${advisoryRules.length}):`);
  for (const rule of advisoryRules) {
    lines.push(`    [${rule.status || "ADVISORY"}] ${rule.id}: ${rule.detail}`);
  }
  const evidence = isPlainObject(data.evidenceGate) ? data.evidenceGate : { ok: true, executableChecksRun: 0, skippedChecks: 0 };
  if (evidence.ok) {
    lines.push(`  Evidence Gate: OK (executableChecksRun=${evidence.executableChecksRun ?? 0}, skipped=${evidence.skippedChecks ?? 0})`);
  } else {
    const code = evidence.code || "MISSING_VERIFICATION_EVIDENCE";
    const msg = evidence.message || "zero executable verification checks ran";
    const detail = msg.startsWith(`${code}:`) ? msg : `${code}: ${msg}`;
    lines.push(`  Evidence Gate: FAIL (${detail})`);
  }
  const unknown = isPlainObject(data.unknownConfigKeys) ? data.unknownConfigKeys : { ok: true, unknownKeys: [] };
  if (unknown.ok && !data.configError) {
    lines.push("  Unknown Config Keys: OK (0)");
  } else {
    const unknowns = Array.isArray(unknown.unknownKeys) ? unknown.unknownKeys : [];
    if (unknowns.length === 0) {
      const reason = typeof data.configError === "string" && data.configError ? `: ${data.configError}` : "";
      lines.push(`  Unknown Config Keys: FAIL (invalid configuration${reason})`);
    } else {
      lines.push(`  Unknown Config Keys: FAIL (${unknowns.length})`);
      for (const entry of unknowns.slice(0, MAX_FORMATTED_UNKNOWN_KEYS)) {
        lines.push(`    - ${entry.path}${entry.suggestion ? ` (did you mean "${entry.suggestion}"?)` : ""}`);
      }
      if (unknowns.length > MAX_FORMATTED_UNKNOWN_KEYS) {
        lines.push(`    ...and ${unknowns.length - MAX_FORMATTED_UNKNOWN_KEYS} more`);
      }
    }
  }
  return lines.join("\n");
}

function resolveCheckpointCommitFromGit(repoRoot, sha) {
  try {
    const output = execFileSync("git", ["rev-parse", "--verify", `${sha}^{commit}`], {
      cwd: repoRoot,
      env: cleanGitEnv(),
      encoding: "utf8",
      maxBuffer: GIT_PROBE_MAX_BUFFER,
      timeout: GIT_PROBE_TIMEOUT_MS,
      shell: false,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
    const firstLine = output.split(/\r?\n/)[0].trim();
    return CHECKPOINT_COMMIT_RE.test(firstLine) ? firstLine.toLowerCase() : null;
  } catch {
    return null;
  }
}

// Validates a checkpoint SHA format and resolves it to a real commit in repoRoot.
export function verifyCheckpointSha(repoRoot, sha, opts = {}) {
  const options = isPlainObject(opts) ? opts : {};
  const normalizedSha = typeof sha === "string" ? sha.trim() : "";
  if (!CHECKPOINT_SHA_RE.test(normalizedSha)) {
    return {
      ok: false,
      sha: normalizedSha,
      resolvedSha: null,
      reason: "invalid-sha-format: expected 7-40 hex characters",
    };
  }
  const resolvedRoot = path.resolve(repoRoot || process.cwd());
  let resolved = null;
  try {
    if (typeof options._resolveSha === "function") {
      const hookResult = options._resolveSha(resolvedRoot, normalizedSha);
      resolved = typeof hookResult === "string" ? hookResult.trim() : null;
    } else {
      resolved = resolveCheckpointCommitFromGit(resolvedRoot, normalizedSha);
    }
  } catch {
    resolved = null;
  }
  if (!resolved || !CHECKPOINT_COMMIT_RE.test(resolved)) {
    return {
      ok: false,
      sha: normalizedSha,
      resolvedSha: null,
      reason: "unresolved-commit: git could not resolve checkpoint SHA to a commit",
    };
  }
  return {
    ok: true,
    sha: normalizedSha,
    resolvedSha: resolved.toLowerCase(),
    reason: null,
  };
}

// Evaluates MAST thrash/oscillation containment on session state. Legacy states
// without any new fields emit zero warnings (fully backward compatible).
export function evaluateThrashAndOscillation(state, opts = {}) {
  if (!isPlainObject(state)) {
    return { ok: true, warnings: [], warningCodes: [] };
  }
  const options = isPlainObject(opts) ? opts : {};
  const warnings = [];
  const consecutiveFailures = nonNegativeInt(state.consecutiveFailures);
  const repeatErrorSignature = nonEmptyString(state.repeatErrorSignature);
  const repeatErrorCount = nonNegativeInt(state.repeatErrorCount);

  if (
    consecutiveFailures >= THRASH_STRIKE_LIMIT
    || (repeatErrorSignature !== null && repeatErrorCount >= THRASH_STRIKE_LIMIT)
  ) {
    const signaturePart = repeatErrorSignature !== null
      ? `, repeatErrorSignature=${truncateText(repeatErrorSignature)}`
      : "";
    warnings.push({
      code: "THRASH_TWO_STRIKE",
      severity: "WARN",
      message: `Repeated failures reached thrash threshold (consecutiveFailures=${consecutiveFailures}, repeatErrorCount=${repeatErrorCount}${signaturePart}). Stop blind retries; escalate or rollback to verified checkpoint.`,
      guidance: "Stop blind retries; escalate or rollback to verified checkpoint.",
      details: {
        consecutiveFailures,
        repeatErrorSignature,
        repeatErrorCount,
        threshold: THRASH_STRIKE_LIMIT,
      },
    });
  }

  const lastCheckpointSha = nonEmptyString(state.lastCheckpointSha);
  if (lastCheckpointSha !== null) {
    const repoRoot = options.repoRoot || options.repo || process.cwd();
    const verification = verifyCheckpointSha(repoRoot, lastCheckpointSha, options);
    if (!verification.ok) {
      warnings.push({
        code: "CHECKPOINT_SHA_UNRESOLVED",
        severity: "WARN",
        message: `Checkpoint SHA "${truncateText(lastCheckpointSha)}" could not be verified: ${verification.reason}.`,
        guidance: "Record a verified commit SHA (7-40 hex characters) before resuming.",
        details: {
          lastCheckpointSha,
          resolvedSha: verification.resolvedSha,
          reason: verification.reason,
        },
      });
    }
  }

  const lastStateSignature = nonEmptyString(state.lastStateSignature);
  const repeatStateCount = nonNegativeInt(state.repeatStateCount);
  const lastStateHeadSha = nonEmptyString(state.lastStateHeadSha);
  const currentHeadSha = nonEmptyString(options.currentHeadSha);
  const headUnchangedOrUnknown = !currentHeadSha || !lastStateHeadSha || sameHeadSha(currentHeadSha, lastStateHeadSha);
  if (lastStateSignature !== null && repeatStateCount >= STATE_OSCILLATION_LIMIT && headUnchangedOrUnknown) {
    warnings.push({
      code: "STATE_OSCILLATION_LOOP",
      severity: "WARN",
      message: `State signature "${truncateText(lastStateSignature)}" repeated ${repeatStateCount} times without HEAD progress (lastStateHeadSha=${lastStateHeadSha || "none"}, currentHeadSha=${currentHeadSha || "none"}).`,
      guidance: "Stop repeating identical exit-0 transitions; advance HEAD, change strategy, or escalate.",
      details: {
        lastStateSignature,
        repeatStateCount,
        lastStateHeadSha,
        currentHeadSha,
        threshold: STATE_OSCILLATION_LIMIT,
      },
    });
  }

  return {
    ok: warnings.length === 0,
    warnings,
    warningCodes: warnings.map((warning) => warning.code),
  };
}

// Pure deterministic state-transition helper for session-record integration.
// Preserves all existing state fields and normalizes thrash/oscillation fields.
export function computeNextThrashState(prevState = {}, update = {}) {
  const prev = isPlainObject(prevState) ? prevState : {};
  const next = isPlainObject(update) ? update : {};
  const hasDefinedOwn = (objectValue, key) =>
    Object.prototype.hasOwnProperty.call(objectValue, key) && objectValue[key] !== undefined;

  let consecutiveFailures = nonNegativeInt(prev.consecutiveFailures);
  const previousErrorSignature = nonEmptyString(prev.repeatErrorSignature);
  let repeatErrorSignature = previousErrorSignature;
  let repeatErrorCount = nonNegativeInt(prev.repeatErrorCount);

  const explicitFailures = hasDefinedOwn(next, "consecutiveFailures")
    && Number.isInteger(next.consecutiveFailures)
    && next.consecutiveFailures >= 0
    ? next.consecutiveFailures
    : null;
  const resetFailures = next.resetFailures === true;
  const recordFailure = next.recordFailure === true;

  if (resetFailures) consecutiveFailures = 0;
  else if (explicitFailures !== null) consecutiveFailures = explicitFailures;
  else if (recordFailure) consecutiveFailures = consecutiveFailures + 1;

  const cleared = resetFailures || explicitFailures === 0;
  let hasIncomingErrorSignature = false;
  let incomingErrorSignature = null;
  for (const key of ["errorSignature", "repeatErrorSignature", "failureSignature"]) {
    if (!hasDefinedOwn(next, key)) continue;
    hasIncomingErrorSignature = true;
    incomingErrorSignature = nonEmptyString(next[key]);
    break;
  }

  if (cleared) {
    repeatErrorSignature = null;
    repeatErrorCount = 0;
  } else if (hasIncomingErrorSignature) {
    if (incomingErrorSignature === null) {
      repeatErrorSignature = null;
      repeatErrorCount = 0;
    } else if (previousErrorSignature !== null && incomingErrorSignature === previousErrorSignature) {
      repeatErrorSignature = incomingErrorSignature;
      repeatErrorCount = repeatErrorCount + 1;
    } else {
      repeatErrorSignature = incomingErrorSignature;
      repeatErrorCount = 1;
    }
  }

  let lastCheckpointSha = nonEmptyString(prev.lastCheckpointSha);
  if (hasDefinedOwn(next, "lastCheckpointSha")) {
    lastCheckpointSha = nonEmptyString(next.lastCheckpointSha);
  }

  const previousStateSignature = nonEmptyString(prev.lastStateSignature);
  const previousStateCount = nonNegativeInt(prev.repeatStateCount);
  const previousHeadSha = nonEmptyString(prev.lastStateHeadSha);
  let lastStateSignature = previousStateSignature;
  let repeatStateCount = previousStateCount;
  let lastStateHeadSha = previousHeadSha;

  const hasIncomingStateSignature = hasDefinedOwn(next, "stateSignature") || hasDefinedOwn(next, "lastStateSignature");
  const rawIncomingStateSignature = hasDefinedOwn(next, "stateSignature") ? next.stateSignature : next.lastStateSignature;
  const hasIncomingHeadSha = hasDefinedOwn(next, "currentHeadSha") || hasDefinedOwn(next, "headSha");
  const rawIncomingHeadSha = hasDefinedOwn(next, "currentHeadSha") ? next.currentHeadSha : next.headSha;
  const incomingHeadSha = hasIncomingHeadSha ? nonEmptyString(rawIncomingHeadSha) : previousHeadSha;

  if (hasIncomingStateSignature) {
    const incomingStateSignature = nonEmptyString(rawIncomingStateSignature);
    if (incomingStateSignature === null) {
      lastStateSignature = null;
      repeatStateCount = 0;
      lastStateHeadSha = incomingHeadSha;
    } else {
      const sameSignature = previousStateSignature !== null && incomingStateSignature === previousStateSignature;
      const sameHead = sameHeadSha(previousHeadSha, incomingHeadSha);
      lastStateSignature = incomingStateSignature;
      lastStateHeadSha = incomingHeadSha;
      repeatStateCount = sameSignature && sameHead ? previousStateCount + 1 : 1;
    }
  } else if (hasIncomingHeadSha) {
    lastStateHeadSha = incomingHeadSha;
    if (previousStateSignature !== null) {
      repeatStateCount = sameHeadSha(previousHeadSha, incomingHeadSha) ? previousStateCount : 1;
    } else {
      repeatStateCount = 0;
    }
  }

  return {
    ...prev,
    consecutiveFailures,
    repeatErrorSignature,
    repeatErrorCount,
    lastCheckpointSha,
    lastStateSignature,
    repeatStateCount,
    lastStateHeadSha,
  };
}
