#!/usr/bin/env node
// Deterministic local model-tier resolver, dispatch verification, and privacy guards (zero dependencies).
//
// Personal model slugs stay out of tracked files. Tiers resolve strictly from untracked local sources
// in precedence order: repo-local override, machine-global local config, then T3 settings.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { modelsMatch } from "./t3-ctl.mjs";
import { cleanGitEnv } from "./fs-git-safety.mjs";

export const VALID_MODEL_TIERS = Object.freeze(["orchestrator", "bulk", "verifier-high", "verifier-bulk", "cron"]);
export const LOCAL_CONFIG_FILENAME = ".agent-harness.local.json";
export const MODEL_CODES = Object.freeze({
  MATCH: "MODEL_TIER_MATCH",
  MISMATCH: "MODEL_TIER_MISMATCH",
  UNRESOLVED: "MODEL_TIER_UNRESOLVED",
  BLOCKED: "MODEL_TIER_BLOCKED",
  LOCAL_CONFIG_TRACKED: "LOCAL_CONFIG_TRACKED",
});

const RESOLVED_CODE = "MODEL_TIER_RESOLVED";
const GITIGNORE_MISSING_CODE = "LOCAL_CONFIG_GITIGNORE_MISSING";
const PRIVATE_CODE = "LOCAL_CONFIG_PRIVATE";
const UNIGNORED_CODE = "LOCAL_CONFIG_UNIGNORED";
const OPTION_ALIAS_KEYS = new Set(["variant", "thought_level", "option"]);
const GIT_MAX_BUFFER = 4 * 1024 * 1024;

function normalizeOptionKey(key) {
  return String(key ?? "").trim().replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/-/g, "_");
}

function normalizeOptionValue(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  return undefined;
}

function normalizeOptions(raw) {
  const out = {};
  if (!raw) return out;
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== "object") continue;
      const key = entry.id ?? entry.key ?? entry.name;
      const value = normalizeOptionValue(entry.value ?? entry.val);
      if (typeof key !== "string") continue;
      const trimmedKey = key.trim();
      if (!trimmedKey || value === undefined) continue;
      out[trimmedKey] = value;
    }
    return out;
  }
  if (typeof raw === "object") {
    for (const [key, rawValue] of Object.entries(raw)) {
      const trimmedKey = String(key).trim();
      const value = normalizeOptionValue(rawValue);
      if (!trimmedKey || value === undefined) continue;
      out[trimmedKey] = value;
    }
  }
  return out;
}

function parseOptionSuffix(suffix) {
  const options = {};
  const text = String(suffix ?? "").trim();
  if (!text) return options;
  for (const part of text.split(",")) {
    const token = part.trim();
    if (!token) continue;
    const eq = token.indexOf("=");
    if (eq === -1) {
      const value = normalizeOptionValue(token);
      if (value !== undefined) options.variant = value;
      continue;
    }
    const key = token.slice(0, eq).trim();
    const value = normalizeOptionValue(token.slice(eq + 1));
    if (key && value !== undefined) options[key] = value;
  }
  return options;
}

export function parseModelSpec(input) {
  if (input === null || input === undefined) return null;
  if (typeof input === "string") {
    let text = input.trim();
    if (!text) return null;
    let options = {};
    const hash = text.lastIndexOf("#");
    if (hash !== -1) {
      options = parseOptionSuffix(text.slice(hash + 1));
      text = text.slice(0, hash);
    }
    const slash = text.indexOf("/");
    if (slash <= 0 || slash === text.length - 1) return null;
    const instanceId = text.slice(0, slash).trim();
    const model = text.slice(slash + 1).trim();
    if (!instanceId || !model) return null;
    return { instanceId, model, options };
  }
  if (typeof input === "object" && !Array.isArray(input)) {
    const source = input.modelSelection && typeof input.modelSelection === "object" && !Array.isArray(input.modelSelection)
      && input.model === undefined && input.modelID === undefined && input.slug === undefined
      ? input.modelSelection
      : input;
    let rawInstance = source.instanceId ?? source.providerInstanceId ?? source.provider ?? source.providerID ?? source.providerId;
    if (rawInstance && typeof rawInstance === "object") {
      rawInstance = rawInstance.id ?? rawInstance.providerID ?? rawInstance.providerInstanceId ?? null;
    }
    let rawModel = source.model ?? source.modelID ?? source.slug ?? null;
    let embeddedOptions = {};
    if (rawModel && typeof rawModel === "object") {
      embeddedOptions = normalizeOptions(rawModel.options);
      rawModel = rawModel.id ?? rawModel.model ?? rawModel.slug ?? null;
    }
    if (typeof rawModel === "string") {
      const hash = rawModel.lastIndexOf("#");
      if (hash !== -1) {
        embeddedOptions = { ...parseOptionSuffix(rawModel.slice(hash + 1)), ...embeddedOptions };
        rawModel = rawModel.slice(0, hash);
      }
    }
    const model = typeof rawModel === "string" ? rawModel.trim() : "";
    const instanceId = typeof rawInstance === "string" ? rawInstance.trim() : "";
    if (!instanceId || !model) return null;
    const topLevelOptions = {};
    for (const key of ["variant", "thought_level", "thoughtLevel"]) {
      if (Object.prototype.hasOwnProperty.call(source, key)) {
        const normalized = normalizeOptionValue(source[key]);
        if (normalized !== undefined) topLevelOptions[key === "thoughtLevel" ? "thought_level" : key] = normalized;
      }
    }
    const options = {
      ...topLevelOptions,
      ...embeddedOptions,
      ...normalizeOptions(source.options),
    };
    return { instanceId, model, options };
  }
  return null;
}

export function defaultGlobalConfigPaths(env = process.env, homedir = os.homedir()) {
  const envObj = env && typeof env === "object" ? env : {};
  const home = typeof homedir === "string" && homedir ? homedir : os.homedir();
  const paths = [];
  const pushUnique = (candidate) => {
    if (typeof candidate !== "string" || !candidate.trim()) return;
    const resolved = path.resolve(candidate.trim());
    const duplicate = paths.some((existing) => (
      process.platform === "win32" ? existing.toLowerCase() === resolved.toLowerCase() : existing === resolved
    ));
    if (!duplicate) paths.push(resolved);
  };
  pushUnique(envObj.OVERWATCH_LOCAL_CONFIG);
  if (home) pushUnique(path.join(home, ".config", "agent-overwatch", "local.json"));
  pushUnique(envObj.XDG_CONFIG_HOME ? path.join(envObj.XDG_CONFIG_HOME, "agent-overwatch", "local.json") : null);
  if (process.platform === "win32") {
    pushUnique(envObj.APPDATA ? path.join(envObj.APPDATA, "agent-overwatch", "local.json") : null);
  }
  return paths;
}

export function defaultT3SettingsPath(env = process.env, homedir = os.homedir()) {
  const envObj = env && typeof env === "object" ? env : {};
  if (typeof envObj.T3_SETTINGS_PATH === "string" && envObj.T3_SETTINGS_PATH.trim()) {
    return path.resolve(envObj.T3_SETTINGS_PATH.trim());
  }
  const home = typeof homedir === "string" && homedir ? homedir : os.homedir();
  return path.join(home, ".t3", "userdata", "settings.json");
}

function readJsonConfig(filePath, label) {
  if (!filePath) return { present: false, data: null, error: null };
  let raw;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      return { present: true, data: null, error: `${label} must be a regular file: ${filePath}` };
    }
    raw = fs.readFileSync(filePath, "utf8");
  } catch (err) {
    if (err && err.code === "ENOENT") return { present: false, data: null, error: null };
    return {
      present: true,
      data: null,
      error: `${label} could not be read (${filePath}): ${err && err.message ? err.message : String(err)}`,
    };
  }
  try {
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { present: true, data: null, error: `${label} root JSON value must be an object: ${filePath}` };
    }
    return { present: true, data: parsed, error: null };
  } catch (err) {
    return {
      present: true,
      data: null,
      error: `${label} is malformed JSON (${filePath}): ${err && err.message ? err.message : String(err)}`,
    };
  }
}

function readTierEntry(container, tier) {
  if (!container || typeof container !== "object" || Array.isArray(container)) {
    return { present: false, spec: null };
  }
  const tiers = container.tiers;
  if (!tiers || typeof tiers !== "object" || Array.isArray(tiers)) {
    return { present: false, spec: null };
  }
  if (!Object.prototype.hasOwnProperty.call(tiers, tier)) {
    return { present: false, spec: null };
  }
  const raw = tiers[tier];
  const unwrapped = raw && typeof raw === "object" && !Array.isArray(raw) && raw.modelSelection
    ? raw.modelSelection
    : raw;
  return { present: true, spec: parseModelSpec(unwrapped) };
}

function addPatterns(target, raw) {
  if (!Array.isArray(raw)) return;
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (trimmed) target.push(trimmed);
  }
}

function collectPatterns(config, projectId) {
  const allow = [];
  const deny = [];
  if (!config || typeof config !== "object" || Array.isArray(config)) return { allow, deny };
  addPatterns(allow, config.allowlist);
  addPatterns(deny, config.denylist);
  if (projectId && config.projects && typeof config.projects === "object" && !Array.isArray(config.projects)) {
    const project = config.projects[projectId];
    if (project && typeof project === "object" && !Array.isArray(project)) {
      addPatterns(allow, project.allowlist);
      addPatterns(deny, project.denylist);
    }
  }
  return { allow, deny };
}

function globToRegExp(pattern) {
  const escaped = String(pattern)
    .trim()
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`, "i");
}

function patternMatches(pattern, selection) {
  const text = String(pattern ?? "").trim();
  if (!text) return false;
  const full = `${selection.instanceId}/${selection.model}`;
  const candidates = [selection.model, full];
  const re = globToRegExp(text);
  return candidates.some((candidate) => re.test(candidate));
}

function evaluatePolicy(selection, allow, deny) {
  for (const pattern of deny) {
    if (patternMatches(pattern, selection)) return { blocked: true, blockedBy: "denylist" };
  }
  if (allow.length > 0 && !allow.some((pattern) => patternMatches(pattern, selection))) {
    return { blocked: true, blockedBy: "allowlist" };
  }
  return { blocked: false, blockedBy: null };
}

function unresolvedResult(tier, error, remediation) {
  return { ok: false, code: MODEL_CODES.UNRESOLVED, tier, error, remediation };
}

function blockedResult(tier, blockedBy, error, remediation, source, sourcePath) {
  return {
    ok: false,
    code: MODEL_CODES.BLOCKED,
    tier,
    error,
    remediation,
    blockedBy,
    source,
    sourcePath,
  };
}

function buildRemediation({ repoRoot, tier, localPath, homedir }) {
  const home = typeof homedir === "string" && homedir ? homedir : os.homedir();
  const globalHint = path.join(home, ".config", "agent-overwatch", "local.json");
  const t3Hint = path.join(home, ".t3", "userdata", "settings.json");
  const parts = [
    `Add {"tiers":{"${tier}":"<instanceId>/<model>[#variant=<value>]"}} to ${localPath} (.agent-harness.local.json; untracked and gitignored; never commit model slugs),`,
    `or map it under ~/.config/agent-overwatch/local.json (${globalHint}) with {"projects":{"<projectId>":{"tiers":{...}}}},`,
    `or set defaultModelSelection / fallbackModelSelection in ~/.t3/userdata/settings.json (${t3Hint}).`,
  ];
  if (tier === "cron") {
    parts.push("Or set OVERWATCH_MODEL_CRON=<instanceId>/<model>[#variant=<value>] as an untracked environment override; cron falls back to the bulk tier model when unset.");
  }
  return parts.join(" ");
}

function resolveTierFromLocalConfigs({ tier, localConfig, localPath, globalConfig, globalPathUsed, projectId }) {
  const localEntry = readTierEntry(localConfig, tier);
  if (localEntry.present) {
    if (!localEntry.spec) {
      return {
        error: `Tier "${tier}" in ${localPath} is not a valid model spec. Expected <instanceId>/<model>[#<option>] or an object with instanceId and model.`,
        remediationPath: localPath,
      };
    }
    return { resolved: { spec: localEntry.spec, source: "repo-local", sourcePath: localPath } };
  }
  if (globalConfig) {
    let entry = { present: false, spec: null };
    if (projectId && globalConfig.projects && typeof globalConfig.projects === "object" && !Array.isArray(globalConfig.projects)) {
      const project = globalConfig.projects[projectId];
      if (project && typeof project === "object" && !Array.isArray(project)) entry = readTierEntry(project, tier);
    }
    if (!entry.present) entry = readTierEntry(globalConfig, tier);
    if (entry.present) {
      if (!entry.spec) {
        return {
          error: `Tier "${tier}" in ${globalPathUsed} is not a valid model spec. Expected <instanceId>/<model>[#<option>] or an object with instanceId and model.`,
          remediationPath: globalPathUsed,
        };
      }
      return { resolved: { spec: entry.spec, source: "global-local", sourcePath: globalPathUsed } };
    }
  }
  return { resolved: null };
}

export function resolveModelTier(options = {}) {
  const opts = options && typeof options === "object" ? options : {};
  const repoRoot = path.resolve(opts.repoRoot || process.cwd());
  const tier = String(opts.tier ?? "").trim();
  const env = opts.env && typeof opts.env === "object" ? opts.env : process.env;
  const homedir = typeof opts.homedir === "string" && opts.homedir ? opts.homedir : os.homedir();
  if (!VALID_MODEL_TIERS.includes(tier)) {
    return unresolvedResult(
      tier,
      `Invalid model tier "${tier}". Expected one of: ${VALID_MODEL_TIERS.join(", ")}.`,
      `Pass one of: ${VALID_MODEL_TIERS.join(", ")}.`,
    );
  }
  const localPath = opts.localConfigPath
    ? path.resolve(String(opts.localConfigPath))
    : path.join(repoRoot, LOCAL_CONFIG_FILENAME);
  const remediationCtx = { repoRoot, tier, localPath, homedir };
  const localRead = readJsonConfig(localPath, "repo-local model config");
  if (localRead.error) {
    return unresolvedResult(tier, localRead.error, `Fix or remove malformed ${localPath}, then re-run. ${buildRemediation(remediationCtx)}`);
  }
  const localConfig = localRead.data;
  let projectId = typeof opts.projectId === "string" && opts.projectId.trim() ? opts.projectId.trim() : null;
  if (!projectId && localConfig && typeof localConfig.projectId === "string" && localConfig.projectId.trim()) {
    projectId = localConfig.projectId.trim();
  }

  const globalPaths = opts.globalConfigPath
    ? [path.resolve(String(opts.globalConfigPath))]
    : defaultGlobalConfigPaths(env, homedir);
  let globalConfig = null;
  let globalPathUsed = null;
  for (const candidate of globalPaths) {
    const read = readJsonConfig(candidate, "global model config");
    if (read.error) {
      return unresolvedResult(tier, read.error, `Fix or remove malformed ${candidate}, then re-run.`);
    }
    if (read.present) {
      globalConfig = read.data;
      globalPathUsed = candidate;
      break;
    }
  }

  const localPatterns = collectPatterns(localConfig, projectId);
  const globalPatterns = collectPatterns(globalConfig, projectId);
  const allow = [...localPatterns.allow, ...globalPatterns.allow];
  const deny = [...localPatterns.deny, ...globalPatterns.deny];

  let resolved = null;
  const envCronOverride = tier === "cron" && typeof env.OVERWATCH_MODEL_CRON === "string"
    ? env.OVERWATCH_MODEL_CRON.trim()
    : "";
  if (envCronOverride) {
    const spec = parseModelSpec(envCronOverride);
    if (!spec) {
      return unresolvedResult(
        tier,
        "OVERWATCH_MODEL_CRON is not a valid model spec. Expected <instanceId>/<model>[#<option>] or an object with instanceId and model.",
        buildRemediation(remediationCtx),
      );
    }
    resolved = { spec, source: "env", sourcePath: null };
  }

  if (!resolved) {
    const lookup = resolveTierFromLocalConfigs({ tier, localConfig, localPath, globalConfig, globalPathUsed, projectId });
    if (lookup.error) {
      return unresolvedResult(tier, lookup.error, buildRemediation({ ...remediationCtx, localPath: lookup.remediationPath }));
    }
    resolved = lookup.resolved;
  }

  if (!resolved && tier === "cron") {
    // Mechanical wakeup sweeps default to the bulk-tier model (fast/medium effort) rather than
    // upgrading to an xhigh orchestrator default; explicit tiers.cron/env overrides always win.
    const fallback = resolveTierFromLocalConfigs({ tier: "bulk", localConfig, localPath, globalConfig, globalPathUsed, projectId });
    if (fallback.error) {
      return unresolvedResult(tier, fallback.error, buildRemediation({ ...remediationCtx, localPath: fallback.remediationPath }));
    }
    if (fallback.resolved) resolved = fallback.resolved;
  }

  if (!resolved) {
    const t3Path = opts.t3SettingsPath
      ? path.resolve(String(opts.t3SettingsPath))
      : defaultT3SettingsPath(env, homedir);
    const t3Read = readJsonConfig(t3Path, "T3 settings");
    if (t3Read.error) {
      return unresolvedResult(tier, t3Read.error, `Fix or remove malformed T3 settings at ${t3Path}, then re-run.`);
    }
    if (t3Read.present) {
      const settings = t3Read.data;
      const useDefault = tier === "orchestrator" || tier === "verifier-high";
      const key = useDefault ? "defaultModelSelection" : "fallbackModelSelection";
      let rawSelection = null;
      if (
        projectId
        && settings.projectSettingsOverrides
        && typeof settings.projectSettingsOverrides === "object"
        && !Array.isArray(settings.projectSettingsOverrides)
      ) {
        const override = settings.projectSettingsOverrides[projectId];
        if (override && typeof override === "object" && !Array.isArray(override)) {
          if (override[key] !== undefined && override[key] !== null) rawSelection = override[key];
        }
      }
      if (rawSelection === null && settings[key] !== undefined && settings[key] !== null) {
        rawSelection = settings[key];
      }
      if (rawSelection !== null) {
        const spec = parseModelSpec(rawSelection);
        if (!spec) {
          return unresolvedResult(
            tier,
            `T3 settings ${key} for tier "${tier}" is not a valid model selection.`,
            buildRemediation(remediationCtx),
          );
        }
        resolved = { spec, source: "t3-settings", sourcePath: t3Path };
      }
    }
  }

  if (!resolved) {
    return unresolvedResult(
      tier,
      `No local model mapping found for tier "${tier}"${projectId ? ` (project ${projectId})` : ""}.`,
      buildRemediation(remediationCtx),
    );
  }

  const policy = evaluatePolicy(resolved.spec, allow, deny);
  if (policy.blocked) {
    return blockedResult(
      tier,
      policy.blockedBy,
      `Model tier "${tier}" resolved from ${resolved.source} is blocked by the local ${policy.blockedBy} policy.`,
      `Update allowlist/denylist in ${LOCAL_CONFIG_FILENAME} or the global local config so tier "${tier}" resolves to an allowed model; keep tier maps untracked.`,
      resolved.source,
      resolved.sourcePath,
    );
  }

  return {
    ok: true,
    code: RESOLVED_CODE,
    tier,
    modelSelection: {
      instanceId: resolved.spec.instanceId,
      model: resolved.spec.model,
      options: { ...resolved.spec.options },
    },
    source: resolved.source,
    sourcePath: resolved.sourcePath,
  };
}

export function resolveAllModelTiers(options = {}) {
  const opts = options && typeof options === "object" ? options : {};
  const tiers = {};
  const errors = [];
  for (const tier of VALID_MODEL_TIERS) {
    const result = resolveModelTier({ ...opts, tier });
    tiers[tier] = result;
    if (!result.ok) {
      errors.push({
        tier,
        code: result.code,
        error: result.error,
        remediation: result.remediation,
      });
    }
  }
  const ok = errors.length === 0;
  let code = RESOLVED_CODE;
  if (!ok) {
    code = errors.every((entry) => entry.code === MODEL_CODES.BLOCKED)
      ? MODEL_CODES.BLOCKED
      : MODEL_CODES.UNRESOLVED;
  }
  return {
    ok,
    code,
    tiers,
    errors,
    failed: errors.map((entry) => entry.tier),
  };
}

function optionValueText(value) {
  if (typeof value === "boolean") return String(value);
  return String(value ?? "").trim();
}

function optionMapsMatch(expectedOptions, actualOptions) {
  const expected = normalizeOptions(expectedOptions);
  const actual = normalizeOptions(actualOptions);
  const actualEntries = Object.entries(actual).map(([key, value]) => [normalizeOptionKey(key), optionValueText(value).toLowerCase()]);
  for (const [rawKey, rawValue] of Object.entries(expected)) {
    const key = normalizeOptionKey(rawKey);
    const value = optionValueText(rawValue).toLowerCase();
    const direct = actualEntries.some(([actualKey, actualValue]) => actualKey === key && actualValue === value);
    if (direct) continue;
    if (OPTION_ALIAS_KEYS.has(key)) {
      const alias = actualEntries.some(([actualKey, actualValue]) => OPTION_ALIAS_KEYS.has(actualKey) && actualValue === value);
      if (alias) continue;
    }
    return false;
  }
  return true;
}

function describeOptionMismatches(expectedOptions, actualOptions) {
  const expected = normalizeOptions(expectedOptions);
  const actual = normalizeOptions(actualOptions);
  const actualEntries = Object.entries(actual).map(([key, value]) => [normalizeOptionKey(key), optionValueText(value).toLowerCase()]);
  const reasons = [];
  for (const [rawKey, rawValue] of Object.entries(expected)) {
    const key = normalizeOptionKey(rawKey);
    const value = optionValueText(rawValue).toLowerCase();
    const direct = actualEntries.some(([actualKey, actualValue]) => actualKey === key && actualValue === value);
    if (direct) continue;
    if (OPTION_ALIAS_KEYS.has(key)) {
      const alias = actualEntries.some(([actualKey, actualValue]) => OPTION_ALIAS_KEYS.has(actualKey) && actualValue === value);
      if (alias) continue;
    }
    reasons.push(`option-mismatch:${key}`);
  }
  return reasons;
}

export function verifyModelDispatch(options = {}) {
  const opts = options && typeof options === "object" ? options : {};
  const tier = String(opts.tier ?? "").trim();
  const resolved = resolveModelTier(opts);
  if (!resolved.ok) {
    return { ...resolved, tier };
  }
  const expected = resolved.modelSelection;
  const actual = parseModelSpec(opts.actual);
  const base = {
    tier,
    expected,
    source: resolved.source,
    sourcePath: resolved.sourcePath,
  };
  if (!actual) {
    return {
      ok: false,
      code: MODEL_CODES.MISMATCH,
      ...base,
      actual: null,
      reasons: ["actual-unparseable"],
    };
  }
  const reasons = [];
  const modelOk = actual.model === expected.model || actual.model.endsWith(`/${expected.model}`);
  if (!modelOk) reasons.push("model-mismatch");
  if (actual.instanceId && expected.instanceId && actual.instanceId !== expected.instanceId) {
    reasons.push("provider-mismatch");
  }
  const optionsMatch = optionMapsMatch(expected.options, actual.options);
  if (!optionsMatch) reasons.push(...describeOptionMismatches(expected.options, actual.options));
  const matched = modelsMatch(expected, actual) && optionsMatch;
  if (!matched) {
    if (reasons.length === 0) reasons.push("option-mismatch");
    return {
      ok: false,
      code: MODEL_CODES.MISMATCH,
      ...base,
      actual,
      reasons,
    };
  }
  return {
    ok: true,
    code: MODEL_CODES.MATCH,
    ...base,
    actual,
  };
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replacePathVariants(text, root, replacement) {
  if (typeof text !== "string" || !root) return text;
  const variants = new Set([root, root.replace(/\\/g, "/"), root.replace(/\//g, "\\")]);
  let out = text;
  for (const variant of variants) {
    if (!variant) continue;
    const flags = process.platform === "win32" ? "gi" : "g";
    out = out.replace(new RegExp(escapeRegExp(variant), flags), replacement);
  }
  return out;
}

function isModelSpecObject(value) {
  return Boolean(
    value
    && typeof value === "object"
    && !Array.isArray(value)
    && typeof value.model === "string"
    && (typeof value.instanceId === "string" || typeof value.provider === "string" || typeof value.providerInstanceId === "string"),
  );
}

export function redactModelResult(result, options = {}) {
  const opts = options && typeof options === "object" ? options : {};
  const redactModels = opts.redact === true;
  const redactPaths = opts.redactPaths === true || redactModels;
  if (!redactModels && !redactPaths) return result;
  const repoRoot = opts.repoRoot ? path.resolve(String(opts.repoRoot)) : null;
  const homedir = typeof opts.homedir === "string" && opts.homedir ? opts.homedir : os.homedir();
  const redactedModel = "<redacted-model>";
  const walk = (value) => {
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") {
      const spec = isModelSpecObject(value);
      const out = {};
      for (const [key, raw] of Object.entries(value)) {
        if (redactModels && key === "actualModel" && typeof raw === "string") {
          out[key] = redactedModel;
          continue;
        }
        if (redactModels && spec && ["instanceId", "provider", "providerInstanceId"].includes(key) && typeof raw === "string") {
          out[key] = redactedModel;
          continue;
        }
        if (redactModels && spec && key === "model" && typeof raw === "string") {
          out[key] = redactedModel;
          continue;
        }
        if (redactModels && spec && key === "options" && raw && typeof raw === "object") {
          if (Array.isArray(raw)) {
            out[key] = raw.map((entry) => {
              if (!entry || typeof entry !== "object") return walk(entry);
              const nextEntry = { ...entry };
              if (typeof nextEntry.value === "string") nextEntry.value = redactedModel;
              return walk(nextEntry);
            });
          } else {
            const nextOptions = {};
            for (const [optionKey, optionValue] of Object.entries(raw)) {
              nextOptions[optionKey] = typeof optionValue === "string" ? redactedModel : optionValue;
            }
            out[key] = nextOptions;
          }
          continue;
        }
        out[key] = walk(raw);
      }
      return out;
    }
    if (typeof value === "string") {
      let next = value;
      if (redactPaths) {
        if (repoRoot) next = replacePathVariants(next, repoRoot, "<repo>");
        if (homedir) next = replacePathVariants(next, homedir, "<home>");
      }
      return next;
    }
    return value;
  };
  return walk(result);
}

function defaultGitRunner(args, cwd) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: GIT_MAX_BUFFER,
    windowsHide: true,
    env: cleanGitEnv(),
  });
}

function normalizeGitResult(result) {
  if (typeof result === "string") return { status: 0, stdout: result, stderr: "" };
  if (result && typeof result === "object") {
    let status = null;
    if (typeof result.status === "number") status = result.status;
    else if (typeof result.code === "number") status = result.code;
    else if (result.ok === true) status = 0;
    const stdout = typeof result.stdout === "string"
      ? result.stdout
      : (Buffer.isBuffer(result.stdout) ? result.stdout.toString("utf8") : "");
    const stderr = typeof result.stderr === "string"
      ? result.stderr
      : (Buffer.isBuffer(result.stderr) ? result.stderr.toString("utf8") : "");
    return { status, stdout, stderr };
  }
  return { status: null, stdout: "", stderr: "" };
}

function invokeGit(gitRunner, args, cwd) {
  const runner = typeof gitRunner === "function" ? gitRunner : defaultGitRunner;
  try {
    let result = runner(args, cwd);
    if (result === undefined || result === null) result = runner({ args, cwd });
    return normalizeGitResult(result);
  } catch (err) {
    return { status: null, stdout: "", stderr: err && err.message ? err.message : String(err) };
  }
}

function gitignoreHasLocalConfig(text) {
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    const normalized = line.replace(/^\/+/, "").replace(/^\*\*\//, "").replace(/\/+$/, "");
    if (normalized === LOCAL_CONFIG_FILENAME) return true;
  }
  return false;
}

export function checkLocalConfigPrivacy({ repoRoot = process.cwd(), gitRunner } = {}) {
  const root = path.resolve(repoRoot || process.cwd());
  const localPath = path.join(root, LOCAL_CONFIG_FILENAME);
  let exists = false;
  try {
    exists = fs.existsSync(localPath);
  } catch {
    exists = false;
  }
  const trackedRes = invokeGit(gitRunner, ["ls-files", "--error-unmatch", LOCAL_CONFIG_FILENAME], root);
  const tracked = trackedRes.status === 0;
  const ignoreRes = tracked
    ? { status: 1 }
    : invokeGit(gitRunner, ["check-ignore", "-q", LOCAL_CONFIG_FILENAME], root);
  const ignored = ignoreRes.status === 0;
  let gitignorePresent = false;
  let gitignoreHasEntry = false;
  try {
    const gitignorePath = path.join(root, ".gitignore");
    if (fs.existsSync(gitignorePath)) {
      gitignorePresent = true;
      gitignoreHasEntry = gitignoreHasLocalConfig(fs.readFileSync(gitignorePath, "utf8"));
    }
  } catch {
    gitignorePresent = false;
    gitignoreHasEntry = false;
  }

  const base = {
    path: LOCAL_CONFIG_FILENAME,
    tracked,
    exists,
    ignored,
    gitignorePresent,
    gitignoreHasEntry,
  };

  if (tracked) {
    return {
      status: "fail",
      code: MODEL_CODES.LOCAL_CONFIG_TRACKED,
      ...base,
      message: `${MODEL_CODES.LOCAL_CONFIG_TRACKED}: ${LOCAL_CONFIG_FILENAME} is tracked by git; remove it from the index and keep tier mappings untracked.`,
    };
  }
  if (exists && !ignored) {
    return {
      status: "warn",
      strictCode: MODEL_CODES.LOCAL_CONFIG_TRACKED,
      code: UNIGNORED_CODE,
      ...base,
      message: `${MODEL_CODES.LOCAL_CONFIG_TRACKED}: ${LOCAL_CONFIG_FILENAME} exists on disk but is not ignored by git; add it to .gitignore.`,
    };
  }
  if (!ignored && gitignorePresent && !gitignoreHasEntry) {
    return {
      status: "warn",
      code: GITIGNORE_MISSING_CODE,
      ...base,
      message: `${GITIGNORE_MISSING_CODE}: .gitignore does not list ${LOCAL_CONFIG_FILENAME}; add it so local tier mappings are never committed.`,
    };
  }
  return {
    status: "pass",
    code: PRIVATE_CODE,
    ...base,
    message: `${PRIVATE_CODE}: ${LOCAL_CONFIG_FILENAME} is not tracked and is covered by .gitignore.`,
  };
}
