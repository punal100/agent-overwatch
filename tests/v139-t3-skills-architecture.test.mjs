// v1.3.9 Slice 5: comprehensive unit, regression, and seeded property tests for the
// unified T3 MCP/skills architecture, deterministic model-tier resolver, anti-smell
// guardrails, living-doc auto-archiver, slim templates/prompts, and release metadata.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  VALID_MODEL_TIERS,
  LOCAL_CONFIG_FILENAME,
  MODEL_CODES,
  parseModelSpec,
  resolveModelTier,
  resolveAllModelTiers,
  verifyModelDispatch,
  redactModelResult,
  checkLocalConfigPrivacy,
} from "../harness/tools/model-resolver.mjs";
import {
  GLOBAL_SKILL_NAMES,
  SKILL_SYNC_MANIFEST,
  planSkillsSync,
  syncGlobalSkills,
  listBundledSkills,
} from "../harness/tools/skills-sync.mjs";
import { initRepo, adoptRepo, upgradeRepo } from "../installer/install.mjs";
import {
  auditAgentsMdHygiene,
  auditDuplicateSkillDirs,
  auditLivingDocs,
  auditSkillSpecs,
} from "../harness/tools/audit-guard.mjs";
import {
  archiveLivingDoc,
  planLivingDocArchive,
  DEFAULT_LIVING_DOC_MAX_BYTES,
  DEFAULT_LIVING_DOC_WATERMARK_BYTES,
} from "../harness/tools/living-doc-archive.mjs";
import {
  generatePrompt,
  VALID_PROMPT_KINDS,
  buildPromptPointer,
  collectWakeup,
  recordSessionState,
} from "../harness/tools/overwatch.mjs";
import { collectWhitelist, buildRcloneArgs } from "../harness/tools/drive-code-sync.mjs";
import { cleanGitEnv } from "../harness/tools/harness-config.mjs";
import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const AGENT_OVERWATCH_BIN = path.join(REPO_ROOT, "bin", "agent-overwatch.mjs");
const VERIFY_RELEASE_BIN = path.join(REPO_ROOT, "scripts", "verify-release.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(root, rel, content) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
  return full;
}

function readRepoFile(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
}

function writeJson(root, rel, value) {
  return writeFile(root, rel, `${JSON.stringify(value, null, 2)}\n`);
}

function runNode(args, { cwd = REPO_ROOT, env } = {}) {
  return spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    timeout: 180000,
    windowsHide: true,
    env: env || process.env,
  });
}

function runGit(cwd, args) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
    env: cleanGitEnv(),
  });
}

function lcg(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function assertAsciiLfText(label, text) {
  assert.equal(/^[\x00-\x7F]*$/.test(text), true, `${label} must be pure 7-bit ASCII`);
  assert.equal(text.includes("\r"), false, `${label} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${label} must not contain trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${label} must end with a newline`);
}

function walkFiles(rootDir, { extensions = null } = {}) {
  const out = [];
  if (!fs.existsSync(rootDir)) return out;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        if (!extensions || extensions.some((ext) => entry.name.toLowerCase().endsWith(ext))) out.push(full);
      }
    }
  };
  walk(rootDir);
  return out;
}

// ---------------------------------------------------------------------------
// 1. Model-tier resolver (P22)
// ---------------------------------------------------------------------------

test("v1.3.9 architecture: model-tier resolver enforces local -> global -> T3 precedence, options, policies, and fail-closed errors", () => {
  const root = tempDir("v139-models-precedence-");
  try {
    const repo = path.join(root, "repo");
    const home = path.join(root, "home");
    const localPath = path.join(repo, LOCAL_CONFIG_FILENAME);
    const globalPath = path.join(home, ".config", "agent-overwatch", "local.json");
    const t3Path = path.join(home, ".t3", "userdata", "settings.json");
    fs.mkdirSync(repo, { recursive: true });
    fs.mkdirSync(path.dirname(globalPath), { recursive: true });
    fs.mkdirSync(path.dirname(t3Path), { recursive: true });

    const localConfig = {
      tiers: {
        orchestrator: "provider-a/model-orchestrator#variant=high",
        bulk: {
          modelSelection: {
            instanceId: "provider-b",
            model: "model-bulk",
            options: [{ id: "variant", value: "low" }],
          },
        },
        "verifier-high": {
          instanceId: "provider-c",
          model: "model-verifier-high",
          options: { thought_level: "max" },
        },
        "verifier-bulk": "provider-a/model-verifier-bulk#variant=medium",
      },
    };
    const globalConfig = {
      tiers: {
        orchestrator: "global-provider/global-orchestrator#variant=low",
        bulk: "global-provider/global-bulk",
        "verifier-high": "global-provider/global-verifier-high#variant=high",
        "verifier-bulk": "global-provider/global-verifier-bulk",
      },
      projects: {
        "project-a": {
          tiers: {
            orchestrator: "project-provider/project-orchestrator#variant=max",
          },
        },
      },
    };
    const t3Settings = {
      defaultModelSelection: {
        instanceId: "t3-provider",
        model: "t3-default",
        options: { variant: "high" },
      },
      fallbackModelSelection: {
        instanceId: "t3-provider",
        model: "t3-fallback",
        options: [{ id: "variant", value: "low" }],
      },
      projectSettingsOverrides: {
        "project-a": {
          defaultModelSelection: {
            instanceId: "t3-project-provider",
            model: "t3-project-default",
            options: [{ id: "thought_level", value: "high" }],
          },
          fallbackModelSelection: {
            instanceId: "t3-project-provider",
            model: "t3-project-fallback",
            options: { variant: "medium" },
          },
        },
      },
    };
    writeJson(repo, LOCAL_CONFIG_FILENAME, localConfig);
    writeJson(home, ".config/agent-overwatch/local.json", globalConfig);
    writeJson(home, ".t3/userdata/settings.json", t3Settings);

    const resolveOpts = { repoRoot: repo, projectId: "project-a", localConfigPath: localPath, globalConfigPath: globalPath, t3SettingsPath: t3Path, env: {}, homedir: home };

    // Layer 1: repo-local overrides both global and T3 settings for all four tiers.
    for (const tier of VALID_MODEL_TIERS) {
      const result = resolveModelTier({ ...resolveOpts, tier });
      assert.equal(result.ok, true, `${tier}: ${result.error}`);
      assert.equal(result.code, "MODEL_TIER_RESOLVED");
      assert.equal(result.source, "repo-local");
      assert.equal(result.sourcePath, localPath);
      const expected = parseModelSpec(localConfig.tiers[tier]);
      assert.deepEqual(result.modelSelection, expected, `${tier} must resolve local override exactly`);
    }

    // Layer 2: repo-local absent -> global-local (project tier + top-level fallback).
    fs.rmSync(localPath);
    const globalOrchestrator = resolveModelTier({ ...resolveOpts, tier: "orchestrator" });
    assert.equal(globalOrchestrator.ok, true, globalOrchestrator.error);
    assert.equal(globalOrchestrator.source, "global-local");
    assert.deepEqual(globalOrchestrator.modelSelection, { instanceId: "project-provider", model: "project-orchestrator", options: { variant: "max" } });
    for (const tier of ["bulk", "verifier-high", "verifier-bulk"]) {
      const result = resolveModelTier({ ...resolveOpts, tier });
      assert.equal(result.ok, true, result.error);
      assert.equal(result.source, "global-local");
      assert.deepEqual(result.modelSelection, parseModelSpec(globalConfig.tiers[tier]));
    }
    const globalTopLevel = resolveModelTier({ ...resolveOpts, projectId: "project-other", tier: "orchestrator" });
    assert.equal(globalTopLevel.source, "global-local");
    assert.deepEqual(globalTopLevel.modelSelection, { instanceId: "global-provider", model: "global-orchestrator", options: { variant: "low" } });

    // Harness-only allowlist/denylist blocks disallowed slugs without disabling providers.
    writeJson(home, ".config/agent-overwatch/local.json", {
      allowlist: ["global-provider/*", "project-provider/*"],
      denylist: ["global-provider/global-verifier-bulk"],
      tiers: globalConfig.tiers,
      projects: globalConfig.projects,
    });
    assert.equal(resolveModelTier({ ...resolveOpts, tier: "bulk" }).ok, true);
    const denied = resolveModelTier({ ...resolveOpts, tier: "verifier-bulk" });
    assert.equal(denied.ok, false);
    assert.equal(denied.code, MODEL_CODES.BLOCKED);
    assert.equal(denied.blockedBy, "denylist");
    assert.match(denied.remediation, /allowlist|denylist/i);
    assert.match(denied.remediation, /never commit model slugs|untracked/i);

    writeJson(home, ".config/agent-overwatch/local.json", {
      allowlist: ["global-provider/*"],
      tiers: globalConfig.tiers,
      projects: globalConfig.projects,
    });
    const notAllowed = resolveModelTier({ ...resolveOpts, tier: "orchestrator" });
    assert.equal(notAllowed.ok, false);
    assert.equal(notAllowed.code, MODEL_CODES.BLOCKED);
    assert.equal(notAllowed.blockedBy, "allowlist");

    // Multi-provider coexistence: multiple providers in the allowlist resolve side by side.
    writeJson(repo, LOCAL_CONFIG_FILENAME, localConfig);
    writeJson(home, ".config/agent-overwatch/local.json", {
      allowlist: ["provider-a/*", "provider-b/*", "provider-c/*"],
      tiers: globalConfig.tiers,
    });
    const multi = resolveAllModelTiers({ ...resolveOpts, localConfigPath: localPath });
    assert.equal(multi.ok, true);
    assert.equal(multi.code, "MODEL_TIER_RESOLVED");
    const resolvedProviders = new Set(VALID_MODEL_TIERS.map((tier) => multi.tiers[tier].modelSelection.instanceId));
    assert.equal(resolvedProviders.size >= 2, true, "multiple providers must coexist without disabling providers");

    // Layer 3: explicit T3 settings zero-config defaults, object and array options, project override.
    fs.rmSync(localPath);
    fs.rmSync(globalPath);
    const t3Opts = { repoRoot: repo, localConfigPath: path.join(root, "missing-local.json"), globalConfigPath: path.join(root, "missing-global.json"), t3SettingsPath: t3Path, env: {}, homedir: home };
    const t3Orchestrator = resolveModelTier({ ...t3Opts, tier: "orchestrator" });
    assert.equal(t3Orchestrator.ok, true, t3Orchestrator.error);
    assert.equal(t3Orchestrator.source, "t3-settings");
    assert.deepEqual(t3Orchestrator.modelSelection, { instanceId: "t3-provider", model: "t3-default", options: { variant: "high" } });
    const t3VerifierHigh = resolveModelTier({ ...t3Opts, tier: "verifier-high" });
    assert.deepEqual(t3VerifierHigh.modelSelection, t3Orchestrator.modelSelection);
    for (const tier of ["bulk", "verifier-bulk"]) {
      const result = resolveModelTier({ ...t3Opts, tier });
      assert.equal(result.ok, true, result.error);
      assert.equal(result.source, "t3-settings");
      assert.deepEqual(result.modelSelection, { instanceId: "t3-provider", model: "t3-fallback", options: { variant: "low" } });
    }
    for (const tier of ["orchestrator", "verifier-high"]) {
      const result = resolveModelTier({ ...t3Opts, projectId: "project-a", tier });
      assert.equal(result.source, "t3-settings");
      assert.deepEqual(result.modelSelection, { instanceId: "t3-project-provider", model: "t3-project-default", options: { thought_level: "high" } });
    }
    for (const tier of ["bulk", "verifier-bulk"]) {
      const result = resolveModelTier({ ...t3Opts, projectId: "project-a", tier });
      assert.deepEqual(result.modelSelection, { instanceId: "t3-project-provider", model: "t3-project-fallback", options: { variant: "medium" } });
    }

    // Fail closed: no config, invalid tier, malformed config, invalid spec.
    const missingOpts = { repoRoot: repo, localConfigPath: path.join(root, "missing-local.json"), globalConfigPath: path.join(root, "missing-global.json"), t3SettingsPath: path.join(root, "missing-t3.json"), env: {}, homedir: home };
    const unresolved = resolveModelTier({ ...missingOpts, tier: "bulk" });
    assert.equal(unresolved.ok, false);
    assert.equal(unresolved.code, MODEL_CODES.UNRESOLVED);
    assert.match(unresolved.error, /No local model mapping found for tier "bulk"/);
    assert.match(unresolved.remediation, /\.agent-harness\.local\.json/);
    assert.match(unresolved.remediation, /\.t3\/userdata\/settings\.json/);
    assert.equal(/disabl\w*\s+(?:opencode\s+)?providers?/i.test(unresolved.remediation), false, "remediation must never suggest disabling providers");

    const allMissing = resolveAllModelTiers(missingOpts);
    assert.equal(allMissing.ok, false);
    assert.equal(allMissing.code, MODEL_CODES.UNRESOLVED);
    assert.deepEqual(allMissing.failed, [...VALID_MODEL_TIERS]);

    const invalidTier = resolveModelTier({ ...missingOpts, tier: "bogus-tier" });
    assert.equal(invalidTier.ok, false);
    assert.equal(invalidTier.code, MODEL_CODES.UNRESOLVED);
    assert.match(invalidTier.error, /Invalid model tier "bogus-tier"/);

    const poisonedLocal = path.join(repo, LOCAL_CONFIG_FILENAME);
    writeFile(repo, LOCAL_CONFIG_FILENAME, "{not-json");
    const malformed = resolveModelTier({ ...missingOpts, localConfigPath: poisonedLocal, tier: "orchestrator" });
    assert.equal(malformed.ok, false);
    assert.equal(malformed.code, MODEL_CODES.UNRESOLVED);
    assert.match(malformed.error, /malformed JSON/);

    writeJson(repo, LOCAL_CONFIG_FILENAME, { tiers: { orchestrator: "missing-slash" } });
    const badSpec = resolveModelTier({ ...missingOpts, localConfigPath: poisonedLocal, tier: "orchestrator" });
    assert.equal(badSpec.ok, false);
    assert.equal(badSpec.code, MODEL_CODES.UNRESOLVED);
    assert.match(badSpec.error, /not a valid model spec/);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 architecture: overwatch.mjs models CLI flags, redaction, verify drift codes, and session-record/wakeup integration", async () => {
  const root = tempDir("v139-models-cli-");
  try {
    const repo = path.join(root, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const localPath = writeJson(repo, LOCAL_CONFIG_FILENAME, {
      tiers: {
        orchestrator: "provider-a/model-a#variant=high",
        bulk: "provider-b/model-b#variant=low",
        "verifier-high": "provider-a/model-vh#variant=high",
        "verifier-bulk": "provider-b/model-vb#variant=low",
      },
    });
    const missingGlobal = path.join(root, "missing-global.json");
    const missingT3 = path.join(root, "missing-t3.json");
    const baseArgs = ["--repo", repo, "--local-config", localPath, "--global-config", missingGlobal, "--t3-settings", missingT3, "--json"];

    // Single tier resolve + fail-closed unresolved exit codes.
    const single = runNode([OVERWATCH_BIN, "models", "--tier", "orchestrator", ...baseArgs]);
    assert.equal(single.status, 0, single.stderr || single.stdout);
    const singleJson = JSON.parse(single.stdout);
    assert.equal(singleJson.ok, true);
    assert.equal(singleJson.code, "MODEL_TIER_RESOLVED");
    assert.equal(singleJson.source, "repo-local");
    assert.deepEqual(singleJson.modelSelection, { instanceId: "provider-a", model: "model-a", options: { variant: "high" } });

    const unresolvedCli = runNode([OVERWATCH_BIN, "models", "--tier", "bulk", "--repo", repo, "--local-config", path.join(root, "none.json"), "--global-config", missingGlobal, "--t3-settings", missingT3, "--json"]);
    assert.equal(unresolvedCli.status, 1, "unresolved tier must exit non-zero");
    const unresolvedPayload = JSON.parse(unresolvedCli.stdout);
    assert.equal(unresolvedPayload.ok, false);
    assert.equal(unresolvedPayload.code, "MODEL_TIER_UNRESOLVED");
    assert.equal(/disabl\w*\s+(?:opencode\s+)?providers?/i.test(unresolvedPayload.remediation), false);

    // --all inspects all four tiers; --redact strips paths and provider/model slugs while preserving codes.
    const allCli = runNode([OVERWATCH_BIN, "models", "--all", "--redact", "--redact-paths", ...baseArgs]);
    assert.equal(allCli.status, 0, allCli.stderr || allCli.stdout);
    assert.equal(allCli.stdout.includes("provider-a"), false, "--redact must not leak provider slug");
    assert.equal(allCli.stdout.includes("model-a"), false, "--redact must not leak model slug");
    assert.equal(allCli.stdout.includes("provider-b"), false, "--redact must not leak provider slug");
    assert.equal(allCli.stdout.includes("model-b"), false, "--redact must not leak model slug");
    assert.equal(allCli.stdout.includes(repo), false, "--redact must not leak repo path");
    const allJson = JSON.parse(allCli.stdout);
    assert.equal(allJson.ok, true);
    for (const tier of VALID_MODEL_TIERS) {
      assert.equal(allJson.tiers[tier].ok, true, `${tier} must resolve in --all`);
      assert.equal(allJson.tiers[tier].code, "MODEL_TIER_RESOLVED");
      assert.equal(allJson.tiers[tier].tier, tier);
      assert.equal(allJson.tiers[tier].source, "repo-local");
      assert.equal(allJson.tiers[tier].modelSelection.instanceId, "<redacted-model>");
      assert.equal(allJson.tiers[tier].modelSelection.model, "<redacted-model>");
    }

    // Direct verifyModelDispatch matching and mismatch reasons (provider, model, option/variant).
    const verifyArgs = (actual) => [OVERWATCH_BIN, "models", "--verify", "--tier", "orchestrator", "--actual", actual, ...baseArgs];
    const matchCli = runNode(verifyArgs("provider-a/model-a#variant=high"));
    assert.equal(matchCli.status, 0, matchCli.stderr || matchCli.stdout);
    assert.equal(JSON.parse(matchCli.stdout).code, "MODEL_TIER_MATCH");
    assert.equal(JSON.parse(matchCli.stdout).ok, true);

    const providerMismatch = runNode(verifyArgs("provider-x/model-a#variant=high"));
    assert.equal(providerMismatch.status, 1);
    const providerPayload = JSON.parse(providerMismatch.stdout);
    assert.equal(providerPayload.ok, false);
    assert.equal(providerPayload.code, "MODEL_TIER_MISMATCH");
    assert.equal(providerPayload.reasons.includes("provider-mismatch"), true);

    const modelMismatch = runNode(verifyArgs("provider-a/model-other#variant=high"));
    assert.equal(modelMismatch.status, 1);
    const modelPayload = JSON.parse(modelMismatch.stdout);
    assert.equal(modelPayload.code, "MODEL_TIER_MISMATCH");
    assert.equal(modelPayload.reasons.includes("model-mismatch"), true);

    const optionMismatch = runNode(verifyArgs("provider-a/model-a#variant=low"));
    assert.equal(optionMismatch.status, 1);
    const optionPayload = JSON.parse(optionMismatch.stdout);
    assert.equal(optionPayload.code, "MODEL_TIER_MISMATCH");
    assert.equal(optionPayload.reasons.some((reason) => reason.startsWith("option-mismatch:")), true);

    // session-record --verify-model fails fast on a wrong-provider dispatch.
    const verifyRecordFail = runNode([
      OVERWATCH_BIN, "session-record", "--repo", repo,
      "--tier", "orchestrator", "--actual-model", "provider-x/model-a#variant=high", "--verify-model",
      "--local-config", localPath, "--global-config", missingGlobal, "--t3-settings", missingT3, "--json",
    ]);
    assert.equal(verifyRecordFail.status, 1, "wrong-provider session-record must fail closed");
    assert.match(`${verifyRecordFail.stdout}\n${verifyRecordFail.stderr}`, /MODEL_TIER_MISMATCH/);

    // Recorded drift is caught automatically by wakeup --strict.
    recordSessionState({
      repo,
      reset: true,
      session: { modelTier: "orchestrator", actualModel: "provider-b/model-b#variant=low" },
    });
    const driftWakeup = await collectWakeup({
      repo,
      strict: true,
      minSystemFreeGiB: 0.0001,
      localConfigPath: localPath,
      globalConfigPath: missingGlobal,
      t3SettingsPath: missingT3,
    });
    assert.equal(driftWakeup.ok, false, "wakeup --strict must fail on recorded model drift");
    assert.equal(driftWakeup.modelVerification.ok, false);
    assert.equal(driftWakeup.modelVerification.code, "MODEL_TIER_MISMATCH");
    assert.equal(driftWakeup.modelVerification.reasons.includes("provider-mismatch"), true);
    assert.equal(driftWakeup.warnings.includes("MODEL_TIER_MISMATCH"), true);
    assert.equal(driftWakeup.critical.includes("MODEL_TIER_MISMATCH"), true);

    recordSessionState({
      repo,
      reset: true,
      session: { modelTier: "orchestrator", actualModel: "provider-a/model-a#variant=high" },
    });
    const healthyWakeup = await collectWakeup({
      repo,
      strict: true,
      minSystemFreeGiB: 0.0001,
      localConfigPath: localPath,
      globalConfigPath: missingGlobal,
      t3SettingsPath: missingT3,
    });
    assert.equal(healthyWakeup.modelVerification.ok, true);
    assert.equal(healthyWakeup.modelVerification.code, "MODEL_TIER_MATCH");
    assert.equal(healthyWakeup.warnings.includes("MODEL_TIER_MISMATCH"), false);
    assert.equal(healthyWakeup.critical.includes("MODEL_TIER_MISMATCH"), false);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 architecture: local-config privacy guard fails tracked/unignored config and Drive sync excludes it everywhere", () => {
  const root = tempDir("v139-local-config-guards-");
  try {
    const dotGitignore = readRepoFile(".gitignore");
    assert.match(dotGitignore, /^\.agent-harness\.local\.json$/m, "repo .gitignore must list .agent-harness.local.json");
    const cleanSelf = checkLocalConfigPrivacy({ repoRoot: REPO_ROOT });
    assert.equal(cleanSelf.status, "pass");
    assert.equal(cleanSelf.code, "LOCAL_CONFIG_PRIVATE");
    assert.equal(cleanSelf.tracked, false);
    assert.equal(cleanSelf.gitignoreHasEntry, true);

    // Tracked .agent-harness.local.json fails doctor --strict and audit --stage privacy --strict.
    const trackedRepo = path.join(root, "tracked");
    fs.mkdirSync(trackedRepo, { recursive: true });
    writeFile(trackedRepo, ".gitignore", ".agent-harness.local.json\n");
    writeFile(trackedRepo, "README.md", "# tracked fixture\n");
    writeJson(trackedRepo, LOCAL_CONFIG_FILENAME, { tiers: {} });
    const gitTrackedInit = runGit(trackedRepo, ["init", "-q"]);
    assert.equal(gitTrackedInit.status, 0, gitTrackedInit.stderr);
    assert.equal(runGit(trackedRepo, ["add", "README.md", ".gitignore"]).status, 0);
    assert.equal(runGit(trackedRepo, ["add", "-f", LOCAL_CONFIG_FILENAME]).status, 0);
    const checkTracked = checkLocalConfigPrivacy({ repoRoot: trackedRepo });
    assert.equal(checkTracked.status, "fail");
    assert.equal(checkTracked.code, "LOCAL_CONFIG_TRACKED");
    assert.equal(checkTracked.tracked, true);

    const auditTracked = runNode([OVERWATCH_BIN, "audit", "--repo", trackedRepo, "--stage", "privacy", "--strict", "--json"]);
    assert.equal(auditTracked.status, 1, "audit privacy --strict must fail when local config is tracked");
    assert.match(auditTracked.stdout, /LOCAL_CONFIG_TRACKED/);
    const doctorTracked = runNode([OVERWATCH_BIN, "doctor", "--repo", trackedRepo, "--redact-paths", "--strict", "--json"]);
    assert.equal(doctorTracked.status, 1, "doctor --strict must fail when local config is tracked");
    assert.match(doctorTracked.stdout, /LOCAL_CONFIG_TRACKED/);
    assert.equal(doctorTracked.stdout.includes(trackedRepo), false, "redacted doctor output must not leak repo path");

    // Unignored config on disk warns by default and fails under --strict.
    const unignoredRepo = path.join(root, "unignored");
    fs.mkdirSync(unignoredRepo, { recursive: true });
    writeFile(unignoredRepo, ".gitignore", "node_modules/\n");
    writeFile(unignoredRepo, "README.md", "# unignored fixture\n");
    writeJson(unignoredRepo, LOCAL_CONFIG_FILENAME, { tiers: {} });
    assert.equal(runGit(unignoredRepo, ["init", "-q"]).status, 0);
    assert.equal(runGit(unignoredRepo, ["add", "README.md", ".gitignore"]).status, 0);
    const checkUnignored = checkLocalConfigPrivacy({ repoRoot: unignoredRepo });
    assert.equal(checkUnignored.status, "warn");
    assert.equal(checkUnignored.ignored, false);
    assert.equal(checkUnignored.strictCode, "LOCAL_CONFIG_TRACKED");
    assert.match(checkUnignored.message, /LOCAL_CONFIG_TRACKED/);

    const auditUnignored = runNode([OVERWATCH_BIN, "audit", "--repo", unignoredRepo, "--stage", "privacy", "--strict", "--json"]);
    assert.equal(auditUnignored.status, 1, "audit privacy --strict must fail for unignored local config");
    assert.match(auditUnignored.stdout, /LOCAL_CONFIG_TRACKED/);
    const doctorUnignored = runNode([OVERWATCH_BIN, "doctor", "--repo", unignoredRepo, "--redact-paths", "--strict", "--json"]);
    assert.equal(doctorUnignored.status, 1, "doctor --strict must fail for unignored local config");
    assert.match(doctorUnignored.stdout, /LOCAL_CONFIG_TRACKED/);

    // Drive sync: whitelist excludes .agent-harness.local.json at any depth even when forced, and rclone args carry excludes.
    const driveArgs = buildRcloneArgs({ source: "/tmp/source", remote: "gdrive:project/code", listPath: "/tmp/files.txt" });
    for (let i = 0; i < driveArgs.length - 1; i++) {
      if (driveArgs[i] !== "--exclude") continue;
      assert.equal(["/.agent-harness.local.json", "**/.agent-harness.local.json"].includes(driveArgs[i + 1]), true, `unexpected exclude ${driveArgs[i + 1]}`);
    }
    assert.equal(driveArgs.includes("/.agent-harness.local.json"), true);
    assert.equal(driveArgs.includes("**/.agent-harness.local.json"), true);

    const driveRepo = path.join(root, "drive");
    fs.mkdirSync(driveRepo, { recursive: true });
    writeFile(driveRepo, "README.md", "# drive fixture\n");
    writeJson(driveRepo, LOCAL_CONFIG_FILENAME, { tiers: {} });
    writeJson(driveRepo, "sub/.agent-harness.local.json", { tiers: {} });
    const gitDriveInit = runGit(driveRepo, ["init", "-q"]);
    assert.equal(gitDriveInit.status, 0, gitDriveInit.stderr);
    assert.equal(runGit(driveRepo, ["add", "README.md"]).status, 0);
    assert.equal(runGit(driveRepo, ["add", "-f", LOCAL_CONFIG_FILENAME, "sub/.agent-harness.local.json"]).status, 0);
    const whitelist = collectWhitelist(driveRepo, { forceInclude: [LOCAL_CONFIG_FILENAME, `sub/${LOCAL_CONFIG_FILENAME}`] });
    assert.equal(whitelist.files.some((file) => file.path.toLowerCase().endsWith(LOCAL_CONFIG_FILENAME)), false, "local config must never enter Drive whitelist");
    assert.equal(whitelist.files.some((file) => file.path === "README.md"), true);
    const skippedLocal = whitelist.skipped.filter((entry) => entry.reason === "local-config-override").map((entry) => entry.path).sort();
    assert.deepEqual(skippedLocal, [LOCAL_CONFIG_FILENAME, `sub/${LOCAL_CONFIG_FILENAME}`]);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 architecture seeded property: randomized multi-provider tier configs, precedence monotonicity, redaction, and dispatch verification (50 iterations)", () => {
  const root = tempDir("v139-models-property-");
  try {
    const repo = path.join(root, "repo");
    const home = path.join(root, "home");
    fs.mkdirSync(repo, { recursive: true });
    fs.mkdirSync(home, { recursive: true });
    const localPath = path.join(repo, LOCAL_CONFIG_FILENAME);
    const globalPath = path.join(home, ".config", "agent-overwatch", "local.json");
    const t3Path = path.join(home, ".t3", "userdata", "settings.json");
    const rnd = lcg(0x1392026);

    for (let trial = 0; trial < 50; trial++) {
      const providers = [`provA${trial}`, `provB${trial}`, `provC${trial}`];
      const models = [`mdlA${trial}`, `mdlB${trial}`, `mdlC${trial}`, `mdlD${trial}`];
      const optionKeys = ["variant", "thought_level"];
      const optionValues = [`valA${trial}`, `valB${trial}`, `valC${trial}`, `valD${trial}`];
      const shuffle = (arr) => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };
      const shuffledProviders = shuffle(providers);
      const shuffledModels = shuffle(models);
      const shuffledValues = shuffle(optionValues);
      const shuffledTiers = shuffle([...VALID_MODEL_TIERS]);
      const layerByTier = {};
      layerByTier[shuffledTiers[0]] = "local";
      layerByTier[shuffledTiers[1]] = "global";
      layerByTier[shuffledTiers[2]] = "t3";
      layerByTier[shuffledTiers[3]] = ["local", "global", "t3"][Math.floor(rnd() * 3)];

      const makeSpec = (provider, model, key, value, asArray) => ({
        instanceId: provider,
        model,
        options: asArray ? [{ id: key, value }] : { [key]: value },
      });
      const rawDefault = makeSpec(
        `t3provDefault${trial}`,
        `t3mdlDefault${trial}`,
        optionKeys[Math.floor(rnd() * optionKeys.length)],
        `t3valDefault${trial}`,
        trial % 2 === 0,
      );
      const rawFallback = makeSpec(
        `t3provFallback${trial}`,
        `t3mdlFallback${trial}`,
        optionKeys[Math.floor(rnd() * optionKeys.length)],
        `t3valFallback${trial}`,
        trial % 2 === 1,
      );
      const expectedSpecs = {};
      const specMeta = {};
      for (let tierIndex = 0; tierIndex < VALID_MODEL_TIERS.length; tierIndex++) {
        const tier = VALID_MODEL_TIERS[tierIndex];
        let rawSpec;
        if (layerByTier[tier] === "t3") {
          rawSpec = tier === "orchestrator" || tier === "verifier-high" ? rawDefault : rawFallback;
        } else {
          rawSpec = makeSpec(
            shuffledProviders[tierIndex % shuffledProviders.length],
            shuffledModels[tierIndex % shuffledModels.length],
            optionKeys[Math.floor(rnd() * optionKeys.length)],
            shuffledValues[tierIndex % shuffledValues.length],
            rnd() < 0.5,
          );
        }
        expectedSpecs[tier] = parseModelSpec(rawSpec);
        const entry = Object.entries(expectedSpecs[tier].options)[0];
        specMeta[tier] = { key: entry[0], value: entry[1] };
      }

      const localTiers = {};
      const globalTiers = {};
      const secretTokens = new Set();
      for (const tier of VALID_MODEL_TIERS) {
        const spec = expectedSpecs[tier];
        secretTokens.add(spec.instanceId);
        secretTokens.add(spec.model);
        for (const [, value] of Object.entries(spec.options)) {
          if (typeof value === "string") secretTokens.add(value);
        }
        const configValue = (entrySpec) => {
          const entry = Object.entries(entrySpec.options)[0];
          if (rnd() < 0.5) return `${entrySpec.instanceId}/${entrySpec.model}#${entry[0]}=${entry[1]}`;
          return {
            modelSelection: {
              instanceId: entrySpec.instanceId,
              model: entrySpec.model,
              options: rnd() < 0.5 ? [{ id: entry[0], value: entry[1] }] : { [entry[0]]: entry[1] },
            },
          };
        };
        if (layerByTier[tier] === "local") {
          localTiers[tier] = configValue(spec);
          const conflict = { instanceId: `conflictProv${trial}`, model: `conflictMdl${trial}`, options: { variant: `conflictVal${trial}` } };
          globalTiers[tier] = configValue(conflict);
          secretTokens.add(conflict.instanceId);
          secretTokens.add(conflict.model);
          secretTokens.add(conflict.options.variant);
        } else if (layerByTier[tier] === "global") {
          globalTiers[tier] = configValue(spec);
        }
      }
      writeJson(repo, LOCAL_CONFIG_FILENAME, { tiers: localTiers });
      const projectId = `proj-${trial}`;
      const globalConfig = trial % 2 === 0
        ? { projects: { [projectId]: { tiers: globalTiers } } }
        : { tiers: globalTiers };
      writeJson(home, ".config/agent-overwatch/local.json", globalConfig);
      const t3Settings = {
        defaultModelSelection: rawDefault,
        fallbackModelSelection: rawFallback,
      };
      writeJson(home, ".t3/userdata/settings.json", t3Settings);

      const opts = { repoRoot: repo, projectId, localConfigPath: localPath, globalConfigPath: globalPath, t3SettingsPath: t3Path, env: {}, homedir: home };
      const allResult = resolveAllModelTiers(opts);
      assert.equal(allResult.ok, true, `trial ${trial}: ${JSON.stringify(allResult.errors)}`);
      assert.equal(allResult.code, "MODEL_TIER_RESOLVED");
      for (const tier of VALID_MODEL_TIERS) {
        const expectedSource = layerByTier[tier] === "local" ? "repo-local" : layerByTier[tier] === "global" ? "global-local" : "t3-settings";
        const result = allResult.tiers[tier];
        assert.equal(result.ok, true, `trial ${trial} ${tier}: ${result.error}`);
        assert.equal(result.source, expectedSource, `trial ${trial} ${tier}: precedence source mismatch`);
        assert.deepEqual(result.modelSelection, expectedSpecs[tier], `trial ${trial} ${tier}: exact model selection mismatch`);
        const again = resolveModelTier({ ...opts, tier });
        assert.deepEqual(again, result, `trial ${trial} ${tier}: resolution must be deterministic`);
      }

      const visible = redactModelResult(allResult, { redact: true, redactPaths: true, repoRoot: repo, homedir: home });
      const serialized = JSON.stringify(visible);
      for (const secret of secretTokens) {
        assert.equal(serialized.includes(secret), false, `trial ${trial}: redacted output leaked "${secret}"`);
      }
      assert.equal(visible.ok, allResult.ok);
      assert.equal(visible.code, allResult.code);
      for (const tier of VALID_MODEL_TIERS) {
        assert.equal(visible.tiers[tier].ok, true);
        assert.equal(visible.tiers[tier].source, allResult.tiers[tier].source);
        assert.equal(visible.tiers[tier].tier, tier);
        assert.equal(visible.tiers[tier].code, allResult.tiers[tier].code);
        assert.equal(visible.tiers[tier].modelSelection.instanceId, "<redacted-model>");
        assert.equal(visible.tiers[tier].modelSelection.model, "<redacted-model>");
      }
      assert.equal(serialized.includes(repo), false, `trial ${trial}: redacted output leaked repo path`);

      for (const tier of VALID_MODEL_TIERS) {
        const expected = expectedSpecs[tier];
        const { key, value } = specMeta[tier];
        const matchSpec = `${expected.instanceId}/${expected.model}#${key}=${value}`;
        const match = verifyModelDispatch({ ...opts, tier, actual: matchSpec });
        assert.equal(match.ok, true, `trial ${trial} ${tier}: expected match for ${matchSpec}: ${JSON.stringify(match.reasons)}`);
        assert.equal(match.code, MODEL_CODES.MATCH);

        const providerMismatch = verifyModelDispatch({ ...opts, tier, actual: `other${expected.instanceId}/${expected.model}#${key}=${value}` });
        assert.equal(providerMismatch.ok, false, `trial ${trial} ${tier}: provider mismatch must not match`);
        assert.equal(providerMismatch.code, MODEL_CODES.MISMATCH);
        assert.equal(providerMismatch.reasons.includes("provider-mismatch"), true);

        const modelMismatch = verifyModelDispatch({ ...opts, tier, actual: `${expected.instanceId}/other-${expected.model}#${key}=${value}` });
        assert.equal(modelMismatch.ok, false, `trial ${trial} ${tier}: model mismatch must not match`);
        assert.equal(modelMismatch.code, MODEL_CODES.MISMATCH);
        assert.equal(modelMismatch.reasons.includes("model-mismatch"), true);

        const optionMismatch = verifyModelDispatch({ ...opts, tier, actual: `${expected.instanceId}/${expected.model}#${key}=${value}-wrong` });
        assert.equal(optionMismatch.ok, false, `trial ${trial} ${tier}: option mismatch must not match`);
        assert.equal(optionMismatch.code, MODEL_CODES.MISMATCH);
        assert.equal(optionMismatch.reasons.some((reason) => reason.startsWith("option-mismatch:")), true);
      }
    }
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

// ---------------------------------------------------------------------------
// 2. Global T3 role skills and skills sync (P18 + P19)
// ---------------------------------------------------------------------------

function hasReferenceAnnotation(line) {
  const withoutLinks = String(line).replace(/\[[^\]]*\]\([^)]*\)/g, " ");
  const cleaned = withoutLinks.replace(/[`*_~>[\]()|:;,.!?\-]+/g, " ").replace(/\s+/g, " ").trim();
  return (cleaned.match(/[A-Za-z0-9]/g) || []).length >= 3;
}

test("v1.3.9 architecture: all five global T3 role skills satisfy lean agentskills.io hygiene and annotated 1-level references", () => {
  assert.deepEqual([...GLOBAL_SKILL_NAMES], [
    "overwatch-orchestrator",
    "overwatch-worker",
    "overwatch-verifier",
    "overwatch-cron-sweep",
    "overwatch-drive-ship",
  ]);
  const sourceDir = path.join(REPO_ROOT, "harness", "skills");
  const listed = listBundledSkills({ sourceDir });
  assert.equal(listed.length, 5);
  for (const skill of listed) {
    assert.equal(skill.name.startsWith("overwatch-"), true);
    assert.equal(skill.description && skill.description.length < 260, true, `${skill.name} description must be < 260 chars`);
    assert.equal(skill.description.split(/\.\s+/).length, 1, `${skill.name} description must be a single trigger sentence`);
    assert.equal(skill.lines <= 150, true, `${skill.name} must be <= 150 lines (got ${skill.lines})`);
    assert.equal(skill.bytes <= 6144, true, `${skill.name} must be <= 6144 bytes (got ${skill.bytes})`);
  }
  for (const skillName of GLOBAL_SKILL_NAMES) {
    const skillDir = path.join(sourceDir, skillName);
    const skillPath = path.join(skillDir, "SKILL.md");
    assert.equal(fs.existsSync(skillPath), true, `${skillName}/SKILL.md must exist`);
    const skillText = fs.readFileSync(skillPath, "utf8");
    assertAsciiLfText(`${skillName}/SKILL.md`, skillText);
    const fmMatch = skillText.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fmMatch, `${skillName}/SKILL.md must open with YAML frontmatter`);
    const nameLine = fmMatch[1].match(/^name:\s*(.+)$/m);
    const descLine = fmMatch[1].match(/^description:\s*(.+)$/m);
    assert.equal(nameLine && nameLine[1].trim(), skillName);
    assert.ok(descLine, `${skillName} description line is required`);
    const description = descLine[1].trim();
    assert.equal(description.length < 260, true);
    assert.match(description, /^Use\b/, `${skillName} description must be trigger-only third-person guidance`);
    assert.equal(/\b(?:you|your|we|our|i|my|me)\b/i.test(description), false, `${skillName} description must stay third-person`);
    assert.equal(/v1\.\d+\.\d+/.test(skillText), false, `${skillName} must use version-neutral gates`);
    assert.equal(/Web\s+Skills?/i.test(skillText), false, `${skillName} must not use removed Web Skills phrasing`);
    assert.equal(/\b(?:run|step|phase|workflow)s?\s+\d+(?:\s*(?:,|and|&|\/)\s*\d+)+/i.test(skillText), false, `${skillName} must not use positional workflow magic numbers`);

    const refsDir = path.join(skillDir, "references");
    const refFiles = fs.existsSync(refsDir) ? fs.readdirSync(refsDir).filter((name) => name.endsWith(".md")).sort() : [];
    assert.equal(refFiles.length >= 1, true, `${skillName} must ship at least one owned reference`);
    for (const refFile of refFiles) {
      assert.equal(skillText.includes(`references/${refFile}`), true, `${skillName} must link references/${refFile}`);
      const linkLines = skillText.split("\n").filter((line) => line.includes(`references/${refFile}`));
      assert.equal(linkLines.some((line) => line.includes("](") && line.includes("load when") && hasReferenceAnnotation(line)), true, `${skillName} must annotate references/${refFile} with what and when to load it`);
      assert.equal(skillText.includes(`references/nested/${refFile}`), false, `${skillName} must keep references 1-level deep`);
    }
    const allText = [skillText];
    for (const refFile of refFiles) {
      const refPath = path.join(refsDir, refFile);
      const refText = fs.readFileSync(refPath, "utf8");
      assertAsciiLfText(`${skillName}/references/${refFile}`, refText);
      assert.equal(/\]\([^)]*\.md\)/.test(refText), false, `${skillName}/references/${refFile} must not link another Markdown hop`);
      assert.equal(/Web\s+Skills?/i.test(refText), false, `${skillName}/references/${refFile} must not use Web Skills phrasing`);
      assert.equal(/v1\.\d+\.\d+/.test(refText), false, `${skillName}/references/${refFile} must not hardcode version gates`);
      assert.equal(/\b(?:run|step|phase|workflow)s?\s+\d+(?:\s*(?:,|and|&|\/)\s*\d+)+/i.test(refText), false, `${skillName}/references/${refFile} must not use positional magic numbers`);
      allText.push(refText);
    }
    for (const text of allText) {
      for (const line of text.split("\n")) {
        if (!/\b(?:disable|disabling|turn off)\b[^.]*\bproviders?\b/i.test(line)) continue;
        assert.match(line, /\b(?:never|not|no|without|avoid|instead|bad one)\b/i, `${skillName} must never advise disabling providers: ${line}`);
      }
    }
    // Every reference file must be reachable from SKILL.md and no orphan .md files may exist.
    const actualRefs = walkFiles(refsDir, { extensions: [".md"] }).map((full) => path.basename(full)).sort();
    assert.deepEqual(actualRefs, refFiles);
  }
});

test("v1.3.9 architecture: skills sync is dry-run by default, writes real files idempotently, preserves edits/unrelated skills, and refuses traversal/symlinks", () => {
  const root = tempDir("v139-skills-sync-");
  try {
    const sourceDir = path.join(REPO_ROOT, "harness", "skills");
    const targetDir = path.join(root, "skills");
    const dry = syncGlobalSkills({ sourceDir, targetDir });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.applied, false);
    assert.equal(fs.existsSync(targetDir), false, "dry-run must not create the target directory");
    assert.deepEqual(fs.readdirSync(root), [], "dry-run must write zero files");

    // CLI dry-run default writes 0 files; --apply writes real files.
    const cliTarget = path.join(root, "cli-skills");
    const cliDry = runNode([AGENT_OVERWATCH_BIN, "skills", "sync", "--dir", cliTarget, "--json"]);
    assert.equal(cliDry.status, 0, cliDry.stderr || cliDry.stdout);
    assert.equal(JSON.parse(cliDry.stdout).dryRun, true);
    assert.equal(fs.existsSync(cliTarget), false);

    const unrelatedDir = path.join(targetDir, "user-owned-skill");
    fs.mkdirSync(unrelatedDir, { recursive: true });
    fs.writeFileSync(path.join(unrelatedDir, "SKILL.md"), "user-owned content\n", "utf8");

    const first = syncGlobalSkills({ sourceDir, targetDir, apply: true });
    assert.equal(first.counts.create, 10);
    assert.equal(first.counts.unchanged, 0);
    assert.equal(first.manifest.action, "create");
    assert.equal(fs.existsSync(path.join(targetDir, SKILL_SYNC_MANIFEST)), true);
    for (const op of first.operations) {
      const synced = path.join(targetDir, ...op.rel.split("/"));
      const stat = fs.lstatSync(synced);
      assert.equal(stat.isFile(), true, `${op.rel} must be a real file`);
      assert.equal(stat.isSymbolicLink(), false, `${op.rel} must not be a symlink`);
    }
    for (const skillName of GLOBAL_SKILL_NAMES) {
      const skillFile = path.join(targetDir, skillName, "SKILL.md");
      assert.equal(fs.existsSync(skillFile), true, `${skillName}/SKILL.md must exist after apply`);
      const stat = fs.lstatSync(skillFile);
      assert.equal(stat.isFile(), true, `${skillName}/SKILL.md must be a real file`);
      assert.equal(stat.isSymbolicLink(), false, `${skillName}/SKILL.md must not be a symlink`);
      assert.equal(fs.readFileSync(skillFile, "utf8"), fs.readFileSync(path.join(sourceDir, skillName, "SKILL.md"), "utf8"));
    }
    assert.equal(fs.readFileSync(path.join(unrelatedDir, "SKILL.md"), "utf8"), "user-owned content\n");

    const second = syncGlobalSkills({ sourceDir, targetDir, apply: true });
    assert.equal(second.counts.unchanged, 10);
    assert.equal(second.counts.create, 0);
    assert.equal(second.counts.update, 0);
    assert.equal(second.manifest.action, "unchanged");

    const modifiedFile = path.join(targetDir, "overwatch-worker", "SKILL.md");
    fs.appendFileSync(modifiedFile, "local edit\n", "utf8");
    const preservePlan = syncGlobalSkills({ sourceDir, targetDir });
    assert.equal(preservePlan.counts.preserve, 1);
    assert.deepEqual(preservePlan.conflicts, ["overwatch-worker/SKILL.md"]);
    syncGlobalSkills({ sourceDir, targetDir, apply: true });
    assert.match(fs.readFileSync(modifiedFile, "utf8"), /local edit/);
    const forced = syncGlobalSkills({ sourceDir, targetDir, apply: true, force: true });
    assert.equal(forced.counts.overwrite, 1);
    assert.equal(fs.readFileSync(modifiedFile, "utf8"), fs.readFileSync(path.join(sourceDir, "overwatch-worker", "SKILL.md"), "utf8"));
    assert.equal(fs.readFileSync(path.join(unrelatedDir, "SKILL.md"), "utf8"), "user-owned content\n");

    // Path traversal and symlink escapes fail closed.
    const traversalTarget = path.join(root, "traversal");
    fs.mkdirSync(traversalTarget, { recursive: true });
    fs.writeFileSync(
      path.join(traversalTarget, SKILL_SYNC_MANIFEST),
      `${JSON.stringify({ files: { "../escape.md": "a".repeat(64) } })}\n`,
      "utf8",
    );
    assert.throws(
      () => planSkillsSync({ sourceDir, targetDir: traversalTarget }),
      (err) => err && err.code === "SKILLS_PATH_TRAVERSAL",
    );

    const symlinkTarget = path.join(root, "symlink-target");
    fs.mkdirSync(path.join(symlinkTarget, "overwatch-worker"), { recursive: true });
    const outsideFile = path.join(root, "outside.md");
    fs.writeFileSync(outsideFile, "outside\n", "utf8");
    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsideFile, path.join(symlinkTarget, "overwatch-worker", "SKILL.md"), "file");
      symlinkCreated = true;
    } catch {
      symlinkCreated = false;
    }
    if (symlinkCreated) {
      assert.throws(
        () => planSkillsSync({ sourceDir, targetDir: symlinkTarget }),
        (err) => err && err.code === "SKILLS_SYMLINK_REFUSED",
      );
    }
    const rootLink = path.join(root, "skills-link");
    let rootLinkCreated = false;
    try {
      fs.symlinkSync(targetDir, rootLink, "junction");
      rootLinkCreated = true;
    } catch {
      rootLinkCreated = false;
    }
    if (rootLinkCreated) {
      assert.throws(
        () => planSkillsSync({ sourceDir, targetDir: rootLink }),
        (err) => err && err.code === "SKILLS_SYMLINK_REFUSED",
      );
    }
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 architecture: init/adopt scaffold per-project skills as real files and upgrade preserves user customizations", () => {
  const root = tempDir("v139-project-skills-");
  try {
    const checkSkillFiles = (targetDir, label) => {
      for (const skill of ["repo-guardrails", "repo-ui-audit"]) {
        const file = path.join(targetDir, ".agents", "skills", skill, "SKILL.md");
        assert.equal(fs.existsSync(file), true, `${label}: ${skill}/SKILL.md must exist`);
        const stat = fs.lstatSync(file);
        assert.equal(stat.isSymbolicLink(), false, `${label}: ${skill}/SKILL.md must not be a symlink`);
        assert.equal(stat.isFile(), true, `${label}: ${skill}/SKILL.md must be a real file`);
        const text = fs.readFileSync(file, "utf8");
        assertAsciiLfText(`${label}: ${skill}`, text);
        assert.match(text, new RegExp(`^---\\nname: ${skill}\\ndescription: `));
      }
    };

    const initDir = path.join(root, "init-repo");
    fs.mkdirSync(initDir, { recursive: true });
    initRepo({ targetDir: initDir, cockpit: "t3", withDocs: false, withTests: false });
    checkSkillFiles(initDir, "init");

    const adoptDir = path.join(root, "adopt-repo");
    fs.mkdirSync(adoptDir, { recursive: true });
    adoptRepo({ targetDir: adoptDir, cockpit: "t3", apply: true, withDocs: false, withTests: false });
    checkSkillFiles(adoptDir, "adopt");

    const guardrailsPath = path.join(initDir, ".agents", "skills", "repo-guardrails", "SKILL.md");
    const customContent = "# Custom guardrails\n\n- Frozen file: docs/spec.md\n";
    fs.writeFileSync(guardrailsPath, customContent, "utf8");
    const uiPath = path.join(initDir, ".agents", "skills", "repo-ui-audit", "SKILL.md");
    const customUi = "# Custom UI audit\n";
    fs.writeFileSync(uiPath, customUi, "utf8");

    const dryUpgrade = upgradeRepo({ targetDir: initDir, cockpit: "t3" });
    assert.equal(dryUpgrade.preserved.includes(".agents/skills/repo-guardrails/SKILL.md"), true);
    assert.equal(fs.readFileSync(guardrailsPath, "utf8"), customContent);

    const appliedUpgrade = upgradeRepo({ targetDir: initDir, cockpit: "t3", apply: true });
    assert.equal(appliedUpgrade.preserved.includes(".agents/skills/repo-guardrails/SKILL.md"), true);
    assert.equal(appliedUpgrade.preserved.includes(".agents/skills/repo-ui-audit/SKILL.md"), true);
    assert.equal(fs.readFileSync(guardrailsPath, "utf8"), customContent, "upgrade must preserve customized repo-guardrails");
    assert.equal(fs.readFileSync(uiPath, "utf8"), customUi, "upgrade must preserve customized repo-ui-audit");
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

// ---------------------------------------------------------------------------
// 3. Slim templates, contradiction sweep, prompts, docs split (P18 + P19 + P21)
// ---------------------------------------------------------------------------

test("v1.3.9 architecture: templates are <=100 lines and <=4608 bytes with precedence, models command, and annotated 1-hop skill pointers", () => {
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"]) {
    const text = readRepoFile(rel);
    const lines = text.split("\n").length - 1;
    const bytes = Buffer.byteLength(text, "utf8");
    assert.equal(lines <= 100, true, `${rel} must be <= 100 lines (got ${lines})`);
    assert.equal(bytes <= 4608, true, `${rel} must be <= 4608 bytes (got ${bytes})`);
    const precedenceLine = text.split("\n").find((line) => line.includes("Precedence:"));
    assert.ok(precedenceLine, `${rel} must state explicit instruction precedence`);
    let lastIndex = -1;
    for (const token of ["operator-words.md", "AGENTS.md", "<repo>/.agents/skills/", "~/.agents/skills/", "generic defaults"]) {
      const index = precedenceLine.indexOf(token);
      assert.equal(index > lastIndex, true, `${rel} precedence must place ${token} in order`);
      lastIndex = index;
    }
    assert.equal(text.includes("models --repo"), true, `${rel} must document models --repo`);
    assert.equal(text.includes("MODEL_TIER_UNRESOLVED"), true, `${rel} must name MODEL_TIER_UNRESOLVED`);
    assert.equal(text.includes("MODEL_TIER_MISMATCH"), true, `${rel} must name MODEL_TIER_MISMATCH`);
    assert.match(text, /Never disable (?:OpenCode )?(?:model )?providers/i, `${rel} must forbid disabling providers`);
    for (const skill of [...GLOBAL_SKILL_NAMES, "repo-guardrails"]) {
      assert.equal(text.includes(`\`${skill}\``), true, `${rel} must point to ${skill}`);
    }
    assert.match(text, /\|\s*Contains\s*\|\s*Load when\s*\|/, `${rel} must carry an annotated pointer table`);
    assert.equal(text.includes("repo-ui-audit"), true, `${rel} must mention optional repo-ui-audit`);
    assertAsciiLfText(rel, text);
  }
});

test("v1.3.9 architecture: active operational docs have zero stale contradictions and never advise disabling providers", () => {
  const files = new Set();
  for (const rel of ["README.md", "AGENTS.md"]) files.add(path.join(REPO_ROOT, rel));
  const addMarkdownUnder = (relDir, { exclude = [] } = {}) => {
    for (const full of walkFiles(path.join(REPO_ROOT, ...relDir.split("/")), { extensions: [".md"] })) {
      const rel = path.relative(REPO_ROOT, full).replace(/\\/g, "/");
      if (exclude.some((prefix) => rel === prefix || rel.startsWith(`${prefix}/`))) continue;
      files.add(full);
    }
  };
  addMarkdownUnder("docs", { exclude: ["docs/releases", "docs/reference/requirements"] });
  addMarkdownUnder("harness/templates");
  addMarkdownUnder("harness/skills");
  addMarkdownUnder("harness/adapters");
  addMarkdownUnder("orchestrator");
  addMarkdownUnder("examples");
  assert.equal(files.size > 40, true, "contradiction sweep must cover active operational docs");

  const stalePatterns = [
    { label: "stale 1.5-3h rotation cutoff", re: /1\.5\s*[-\u2013\u2014]\s*3\s*h(?:ours?)?\b/i },
    { label: "stale 90-180 minute rotation cutoff", re: /\b90\s*[-\u2013\u2014]\s*180\b/i },
    { label: "stale 7-scenario matrix", re: /\b(?:7|seven)\s*[-\s]?\s*scenarios?\b/i },
    { label: "stale six lean prompts", re: /\b(?:six|6)\s+lean\b/i },
  ];
  const providerDisableRe = /\b(?:disable|disabling|turn\s+off|turning\s+off)\b[^\n.]{0,80}\bproviders?\b/i;
  const negationRe = /\b(?:never|not|no|without|avoid|don't|do\s+not|cannot|can't|instead|banned|bad\s+one)\b/i;
  const findings = [];
  for (const full of files) {
    const rel = path.relative(REPO_ROOT, full).replace(/\\/g, "/");
    const text = fs.readFileSync(full, "utf8");
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      for (const stale of stalePatterns) {
        if (stale.re.test(line)) findings.push(`${rel}:${index + 1}: ${stale.label}: ${line.trim().slice(0, 120)}`);
      }
      if (providerDisableRe.test(line) && !negationRe.test(line)) {
        findings.push(`${rel}:${index + 1}: provider-disabling advice: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(findings, [], `active operational docs contain stale contradictions:\n${findings.join("\n")}`);
});

test("v1.3.9 architecture: slim prompts invoke semantic skills, keep workflow parity, and docs are split and research-cited", () => {
  assert.deepEqual([...VALID_PROMPT_KINDS], [
    "web-schedule",
    "web-instructions",
    "web-handoff",
    "cron-supervisor",
    "orchestrator-goal",
    "worker-slice",
    "adversarial-verifier",
  ]);
  const generated = {};
  let totalBytes = 0;
  for (const kind of VALID_PROMPT_KINDS) {
    const prompt = generatePrompt(kind);
    generated[kind] = prompt;
    totalBytes += Buffer.byteLength(prompt, "utf8");
    assert.equal(Buffer.byteLength(prompt, "utf8") < 3000, true, `${kind} prompt must stay slim (< 3000 bytes)`);
    assertAsciiLfText(`${kind} prompt`, prompt);
    const pointer = buildPromptPointer(kind, `.cache/briefs/${kind}.md`);
    const pointerLimit = ["web-schedule", "cron-supervisor"].includes(kind) ? 1500 : 500;
    assert.equal(pointer.length < pointerLimit, true, `${kind} pointer must stay under ${pointerLimit} chars`);
  }
  assert.equal(totalBytes < 12000, true, `generated prompt pack must stay slim (got ${totalBytes} bytes)`);

  assert.equal(generated["web-schedule"].includes("supervisor-workflows"), true);
  for (const skill of ["pc-dev-workspace", "t3-code-agent", "project-drive-sync"]) {
    assert.equal(generated["web-schedule"].includes(skill), true, `web-schedule must invoke ${skill}`);
  }
  assert.equal(generated["cron-supervisor"].includes("overwatch-cron-sweep"), true);
  assert.equal(generated["orchestrator-goal"].includes("overwatch-orchestrator"), true);
  assert.equal(generated["worker-slice"].includes("overwatch-worker"), true);
  assert.equal(generated["adversarial-verifier"].includes("overwatch-verifier"), true);
  assert.equal(generated["web-schedule"].includes("models --repo"), false);
  assert.equal(generated["cron-supervisor"].includes("models --verify"), true);

  const extractFence = (rel) => {
    const text = readRepoFile(rel);
    const blocks = [...text.matchAll(/```text\n([\s\S]*?)```/g)];
    assert.equal(blocks.length, 1, `${rel} must contain exactly one fenced text block`);
    return blocks[0][1];
  };
  assert.equal(generated["web-instructions"], extractFence("orchestrator/workflows/web-custom-instructions.md"));
  assert.equal(generated["web-handoff"], extractFence("orchestrator/workflows/web-session-handoff.md"));

  // Monolith doc split: slim annotated index linking all five focused references; README bounded.
  const cliIndex = readRepoFile("docs/reference/cli-tools.md");
  assert.equal(Buffer.byteLength(cliIndex, "utf8") <= 6000, true, "cli-tools.md must stay a slim annotated index");
  assert.equal(cliIndex.split("\n").length - 1 <= 60, true, "cli-tools.md must stay compact");
  const cliRefDir = path.join(REPO_ROOT, "docs", "reference", "cli");
  const cliRefFiles = fs.readdirSync(cliRefDir).filter((name) => name.endsWith(".md")).sort();
  assert.equal(cliRefFiles.length, 5);
  for (const name of cliRefFiles) {
    assert.equal(cliIndex.includes(`cli/${name}`), true, `cli-tools.md must link cli/${name}`);
    assert.equal(fs.statSync(path.join(cliRefDir, name)).size > 1000, true, `cli/${name} must contain real domain reference content`);
  }
  const readme = readRepoFile("README.md");
  assert.equal(Buffer.byteLength(readme, "utf8") <= 15360, true, `README.md must stay <= 15360 bytes (got ${Buffer.byteLength(readme, "utf8")})`);

  // Unified T3 MCP & skill-root guide covers all six P18 requirements.
  const unified = readRepoFile("docs/how-to/unified-t3-mcp-and-skills.md");
  for (const token of [
    "mcpGatewayEnabled: true",
    "~/.config/opencode/opencode.json",
    "~/.gemini/config/config.json",
    "~/.gemini/config/mcp_config.json",
    "t3_mcp_servers_read",
    "<repo>/.agents/skills/",
    ".opencode/skills/",
    ".claude/skills/",
    ".gemini/skills/",
    ".codex/skills/",
    "no symlinks",
    "~/.agents/skills/",
    "~/.gemini/config/skills.json",
    "permission.skill",
    "permission.read",
    "permission.external_directory",
    "~/.t3/caches/opencode.json",
    "~/.t3/caches/antigravity.json",
    "Skill-to-MCP parity",
    "t3_thread_list(includeSubagents=true)",
    "overwatch.mjs models",
    "Never disable OpenCode model providers",
  ]) {
    assert.equal(unified.includes(token), true, `unified T3 MCP/skills guide missing token "${token}"`);
  }

  const architecture = readRepoFile("docs/explanation/context-architecture-and-skills.md");
  for (const token of [
    "arXiv:2606.15828",
    "arXiv:2602.11988",
    "arXiv:2606.29718",
    "arXiv:2607.17598",
    "agentskills.io",
    "t3code#26653",
  ]) {
    assert.equal(architecture.includes(token), true, `context architecture explanation must cite ${token}`);
  }
});

// ---------------------------------------------------------------------------
// 4. Anti-smell guardrails and living-doc archiving (P19 + P21)
// ---------------------------------------------------------------------------

test("v1.3.9 architecture: anti-smell guardrails catch duplicate skill dirs, AGENTS.md smells, and skill-spec hygiene violations", () => {
  const root = tempDir("v139-anti-smell-");
  try {
    // duplicate-skill-dirs detects all four legacy provider directories.
    const dupRepo = path.join(root, "dups");
    writeFile(dupRepo, ".agents/skills/canonical/SKILL.md", "---\nname: canonical\ndescription: Use when validating canonical skills.\n---\n# Canonical\n");
    for (const legacy of [".opencode/skills", ".gemini/skills", ".claude/skills", ".codex/skills"]) {
      writeFile(dupRepo, `${legacy}/legacy/SKILL.md`, "---\nname: legacy\ndescription: Use when validating legacy skills.\n---\n# Legacy\n");
    }
    const advisories = auditDuplicateSkillDirs(dupRepo);
    assert.equal(advisories.ok, true);
    assert.equal(advisories.findings.length, 4);
    assert.deepEqual(advisories.findings.map((finding) => finding.dir).sort(), [".claude/skills", ".codex/skills", ".gemini/skills", ".opencode/skills"]);
    assert.equal(advisories.findings.every((finding) => finding.code === "DUPLICATE_SKILL_DIRS"), true);
    const strictDups = auditDuplicateSkillDirs(dupRepo, { strict: true });
    assert.equal(strictDups.ok, false);

    // agents-md-hygiene: bloat, fossilization, and conflicts with negation-safe watchdog detection.
    const hygieneRepo = path.join(root, "hygiene");
    writeFile(hygieneRepo, "AGENTS.md", "# Rules\n\nTiny project-owned rules.\n<!-- overwatch:managed:end -->\n## Project-Specific Rules\n- Keep it short.\n");
    assert.equal(auditAgentsMdHygiene(hygieneRepo, { audit: { maxAgentsMdBytes: 5120 }, strict: true }).ok, true);

    writeFile(hygieneRepo, "AGENTS.md", `${"a".repeat(6200)}\n`);
    const bloated = auditAgentsMdHygiene(hygieneRepo, { audit: { maxAgentsMdBytes: 6144 }, strict: true });
    assert.equal(bloated.ok, false);
    assert.equal(bloated.findings.some((finding) => finding.code === "AGENTS_MD_BLOAT"), true);

    const conflictDoc = [
      "# Repo Rules",
      "",
      "- Rotate at 1.5-3h or 90-180 min; canonical is 150 min (2.5h).",
      "- Use the 7-scenario matrix next to the 11-scenario matrix.",
      "- Run inbox-watchdog.mjs --wait in the background.",
      "- Legacy inbox-watchdog --wait is banned inside T3; never run it.",
      "<!-- overwatch:managed:end -->",
      "## Thin-Coordinator",
      "Stale duplicate governance below the managed block.",
      "",
    ].join("\n");
    writeFile(hygieneRepo, "AGENTS.md", conflictDoc);
    const advisoryHygiene = auditAgentsMdHygiene(hygieneRepo, { cockpit: "t3", audit: { maxAgentsMdBytes: 6144 }, strict: false });
    assert.equal(advisoryHygiene.ok, true);
    assert.equal(auditAgentsMdHygiene(hygieneRepo, { cockpit: "t3", audit: { maxAgentsMdBytes: 6144 }, strict: true }).ok, false);
    const findings = advisoryHygiene.findings;
    assert.equal(findings.some((finding) => finding.code === "AGENTS_MD_FOSSILIZED" && finding.heading === "Thin-Coordinator"), true);
    assert.equal(findings.filter((finding) => finding.kind === "rotation-cutoff").length, 2);
    assert.equal(findings.some((finding) => finding.kind === "recovery-matrix"), true);
    const watchdogFindings = findings.filter((finding) => finding.kind === "watchdog-wait");
    assert.equal(watchdogFindings.length, 1, "negated watchdog ban must not false-positive");
    assert.equal(watchdogFindings[0].line, 5);
    const opencodeHygiene = auditAgentsMdHygiene(hygieneRepo, { cockpit: "opencode", audit: { maxAgentsMdBytes: 6144 }, strict: true });
    assert.equal(opencodeHygiene.findings.some((finding) => finding.kind === "watchdog-wait"), false);

    writeFile(
      hygieneRepo,
      "AGENTS.md",
      "# Rules\n\nThe legacy inbox-watchdog --wait directive is banned in T3; do not run it.\n<!-- overwatch:managed:end -->\n## Project-Specific Rules\n- Keep notes short.\n",
    );
    assert.equal(auditAgentsMdHygiene(hygieneRepo, { cockpit: "t3", strict: true }).ok, true);

    // skill-spec-hygiene: caps, frontmatter, references (orphan/broken/multi-hop/blind), wording, gates, magic numbers.
    const specRepo = path.join(root, "skill-specs");
    writeFile(
      specRepo,
      ".agents/skills/big/SKILL.md",
      "---\nname: big\ndescription: Use when validating oversized skill files.\n---\n# Big\n" + `${"line-".repeat(20)}\n`.repeat(160),
    );
    writeFile(specRepo, "harness/skills/no-frontmatter/SKILL.md", "# Missing Frontmatter\n");
    writeFile(
      specRepo,
      "harness/skills/bad-name/SKILL.md",
      "---\nname: wrong-name\ndescription: You can use this skill. It has two sentences and is far too long " + "x".repeat(240) + "\n---\n# Bad\n",
    );
    writeFile(
      specRepo,
      "harness/skills/bad-refs/SKILL.md",
      [
        "---",
        "name: bad-refs",
        "description: Use when validating bad reference hygiene.",
        "---",
        "# Bad Refs",
        "- [references/bare.md](references/bare.md)",
        "- [missing](references/missing.md)",
        "- [deep](references/nested/deep.md) - annotated deep link",
        "- [other](references/other.md) - annotated link",
        "Run steps 2, 3, 5 with Web Skills and v1.3.9 gates.",
        "",
      ].join("\n"),
    );
    writeFile(specRepo, "harness/skills/bad-refs/references/bare.md", "# Bare\n\nSee [sibling](references/other.md).\n");
    writeFile(specRepo, "harness/skills/bad-refs/references/other.md", "# Other\n");
    writeFile(specRepo, "harness/skills/bad-refs/references/orphan.md", "# Orphan\n");
    const specs = auditSkillSpecs(specRepo, { strict: true });
    assert.equal(specs.ok, false);
    const rules = new Set(specs.findings.map((finding) => finding.rule));
    for (const expected of [
      "size-lines",
      "size-bytes",
      "frontmatter",
      "frontmatter-name",
      "frontmatter-description",
      "orphan-reference",
      "broken-link",
      "multi-hop",
      "blind-reference",
      "forbidden-term",
      "version-gate",
      "positional-magic",
    ]) {
      assert.equal(rules.has(expected), true, `expected skill-spec rule ${expected}; got ${[...rules].join(",")}`);
    }
    assert.equal(specs.findings.every((finding) => finding.code === "SKILL_SPEC_HYGIENE"), true);

    // Real repository skills satisfy strict hygiene.
    const realSpecs = auditSkillSpecs(REPO_ROOT, { strict: true });
    assert.equal(realSpecs.findings.length, 0, `real repository skills must pass strict hygiene: ${JSON.stringify(realSpecs.findings.slice(0, 5))}`);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 architecture: living-doc audit, doctor/audit flags, dry-run safety, watermark drain, archive conservation, and open-item preservation", () => {
  const root = tempDir("v139-living-archive-");
  try {
    assert.equal(DEFAULT_LIVING_DOC_MAX_BYTES, 15360);
    assert.equal(DEFAULT_LIVING_DOC_WATERMARK_BYTES, 10752);
    const repo = path.join(root, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const openItems = Array.from({ length: 20 }, (_, index) => `- [ ] Open task ${index}: remain active until operator verification`);
    const header = `# TODO\n\n## Active\n\n${openItems.join("\n")}\n\n## Done\n\n`;
    const filler = `- [x] Completed task historical archive note ${"q".repeat(60)}\n`;
    const count = Math.ceil((80 * 1024 - Buffer.byteLength(header, "utf8")) / Buffer.byteLength(filler, "utf8"));
    const original = `${header}${filler.repeat(count)}`;
    writeFile(repo, "TODO.md", original);
    assert.equal(Buffer.byteLength(original, "utf8") >= 80 * 1024, true, "synthetic TODO must be >= 80 KB");

    const advisory = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 15360, livingDocs: ["TODO.md"] } }, strict: false });
    assert.equal(advisory.ok, true);
    assert.equal(advisory.findings.length, 1);
    assert.equal(advisory.findings[0].code, "LIVING_DOC_BLOAT");
    assert.equal(advisory.findings[0].file, "TODO.md");
    const strict = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 15360, livingDocs: ["TODO.md"] } }, strict: true });
    assert.equal(strict.ok, false);

    // Doctor and audit strict gates surface the bloat finding before archiving.
    const auditFlagged = runNode([OVERWATCH_BIN, "audit", "--repo", repo, "--stage", "invariants", "--strict", "--json"]);
    assert.equal(auditFlagged.status, 1, "audit invariants --strict must flag oversized living doc");
    const auditPayload = JSON.parse(auditFlagged.stdout);
    const invariantsStage = auditPayload.stages.find((stage) => stage.id === "invariants");
    assert.ok(invariantsStage);
    assert.equal(invariantsStage.livingDocs.findings.some((finding) => finding.file === "TODO.md" && finding.code === "LIVING_DOC_BLOAT"), true);

    const doctorFlagged = runNode([OVERWATCH_BIN, "doctor", "--repo", repo, "--redact-paths", "--strict", "--json"]);
    assert.equal(doctorFlagged.status, 1, "doctor --strict must flag oversized living doc");
    const doctorPayload = JSON.parse(doctorFlagged.stdout);
    const livingCheck = doctorPayload.checks.find((check) => check.name === "living-doc-bloat");
    assert.ok(livingCheck, "doctor must include living-doc-bloat check");
    assert.equal(livingCheck.status, "FAIL");
    assert.match(livingCheck.detail, /TODO\.md/);

    // Dry-run makes zero edits; --apply drains to the watermark and preserves open items.
    const dryCli = runNode([OVERWATCH_BIN, "archive", "--repo", repo, "--file", "TODO.md", "--dry-run", "--json"]);
    assert.equal(dryCli.status, 0, dryCli.stderr || dryCli.stdout);
    const dryPayload = JSON.parse(dryCli.stdout);
    assert.equal(dryPayload.dryRun, true);
    assert.equal(dryPayload.applied, false);
    assert.equal(dryPayload.action, "archive");
    assert.equal(fs.readFileSync(path.join(repo, "TODO.md"), "utf8"), original, "dry-run must not modify active TODO.md");
    assert.equal(fs.existsSync(path.join(repo, "docs", "progress", "archive")), false, "dry-run must not create archive directories");

    const applyCli = runNode([OVERWATCH_BIN, "archive", "--repo", repo, "--file", "TODO.md", "--date", "2026-12-16", "--apply", "--json"]);
    assert.equal(applyCli.status, 0, applyCli.stderr || applyCli.stdout);
    const applied = JSON.parse(applyCli.stdout);
    assert.equal(applied.action, "archive");
    assert.equal(applied.applied, true);
    assert.equal(applied.dryRun, false);
    assert.equal(applied.withinCap, true);
    assert.equal(applied.afterBytes <= DEFAULT_LIVING_DOC_WATERMARK_BYTES, true, `active TODO must drain to <= watermark (got ${applied.afterBytes})`);
    assert.equal(applied.archivePath, "docs/progress/archive/TODO-2026-12.md");
    const activeText = fs.readFileSync(path.join(repo, "TODO.md"), "utf8");
    const shardText = fs.readFileSync(path.join(repo, applied.archivePath), "utf8");
    assert.equal(Buffer.byteLength(activeText, "utf8") <= DEFAULT_LIVING_DOC_WATERMARK_BYTES, true);
    assert.equal(activeText.includes("## Archive"), true);
    assert.equal(activeText.includes("docs/progress/archive/TODO-2026-12.md"), true);
    for (const item of openItems) {
      assert.equal(activeText.includes(item), true, `open item must remain intact: ${item}`);
      assert.equal(shardText.includes(item), false, `open item must never enter the archive: ${item}`);
    }
    assert.equal(activeText.match(/^- \[ \]/gm).length, openItems.length);
    assert.equal(shardText.includes("Completed task historical archive note"), true);
    assert.equal(activeText.includes("- [ ]"), true);

    const repeatCli = runNode([OVERWATCH_BIN, "archive", "--repo", repo, "--file", "TODO.md", "--date", "2026-12-16", "--apply", "--json"]);
    assert.equal(repeatCli.status, 0, repeatCli.stderr || repeatCli.stdout);
    const repeated = JSON.parse(repeatCli.stdout);
    assert.equal(repeated.action, "noop");
    assert.equal(fs.readFileSync(path.join(repo, "TODO.md"), "utf8"), activeText);

    // Direct API parity: planning never writes and an already-compact doc is a noop.
    const smallRepo = path.join(root, "small");
    writeFile(smallRepo, "TODO.md", "# TODO\n\n- [ ] small active item\n");
    const smallPlan = planLivingDocArchive({ repoRoot: smallRepo, filePath: "TODO.md" });
    assert.equal(smallPlan.action, "noop");
    assert.equal(smallPlan.withinCap, true);
    assert.equal(fs.existsSync(path.join(smallRepo, "docs")), false);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 architecture seeded property: randomized living-doc archives preserve every open item and conserve completed history exactly (60 iterations)", () => {
  const root = tempDir("v139-archive-property-");
  try {
    const rnd = lcg(0x51392026);
    for (let trial = 0; trial < 60; trial++) {
      const caseDir = path.join(root, `case-${trial}`);
      fs.mkdirSync(caseDir, { recursive: true });
      const openCount = 1 + Math.floor(rnd() * 3);
      const sectionCount = 2 + Math.floor(rnd() * 4);
      const looseCount = 12 + Math.floor(rnd() * 13);
      const openMarkers = [];
      const completedMarkers = [];
      const lines = ["# TODO", "", "## Active", ""];
      for (let i = 0; i < openCount; i++) {
        const marker = `OPEN-${trial}-${i}-END`;
        openMarkers.push(marker);
        lines.push(`- [ ] ${marker} keep`);
      }
      lines.push("", `## Completed Batch ${trial}`, "");
      for (let i = 0; i < sectionCount; i++) {
        const marker = `DONE-${trial}-${i}-END`;
        completedMarkers.push(marker);
        lines.push(`- [x] ${marker} ${"p".repeat(10 + Math.floor(rnd() * 25))}`);
      }
      lines.push("", "## Backlog", "");
      for (let i = 0; i < looseCount; i++) {
        const marker = `LOOSE-${trial}-${i}-END`;
        completedMarkers.push(marker);
        lines.push(`- [x] ${marker} ${"q".repeat(10 + Math.floor(rnd() * 25))}`);
      }
      const content = `${lines.join("\n")}\n`;
      assert.equal(Buffer.byteLength(content, "utf8") > 500, true, `trial ${trial}: generated doc must exceed maxBytes`);
      fs.writeFileSync(path.join(caseDir, "TODO.md"), content, "utf8");

      const result = archiveLivingDoc({
        repoRoot: caseDir,
        filePath: "TODO.md",
        maxBytes: 500,
        watermarkBytes: 360,
        date: "2026-12-16",
        apply: true,
      });
      assert.equal(result.action, "archive", `trial ${trial}: expected archive action`);
      assert.equal(result.applied, true);
      assert.equal(result.withinCap, true);
      assert.equal(result.afterBytes <= 360, true, `trial ${trial}: afterBytes=${result.afterBytes} must drain to watermark`);
      const active = fs.readFileSync(path.join(caseDir, "TODO.md"), "utf8");
      const shard = fs.readFileSync(path.join(caseDir, result.archivePath), "utf8");
      assert.equal(active.match(/^- \[ \]/gm).length, openCount, `trial ${trial}: open item count must be preserved`);
      const countOccurrences = (text, marker) => {
        const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return (text.match(new RegExp(escaped, "g")) || []).length;
      };
      for (const marker of openMarkers) {
        assert.equal(countOccurrences(active, marker), 1, `trial ${trial}: open marker ${marker} must remain active once`);
        assert.equal(countOccurrences(shard, marker), 0, `trial ${trial}: open marker ${marker} must never be archived`);
      }
      let archivedCompleted = 0;
      for (const marker of completedMarkers) {
        const activeCount = countOccurrences(active, marker);
        const shardCount = countOccurrences(shard, marker);
        assert.equal(activeCount + shardCount, 1, `trial ${trial}: completed marker ${marker} must be conserved exactly once`);
        if (shardCount === 1) archivedCompleted += 1;
      }
      assert.equal(archivedCompleted > 0, true, `trial ${trial}: at least one completed marker must be archived`);
      assert.equal(result.archivedItems > 0, true);

      const repeat = archiveLivingDoc({
        repoRoot: caseDir,
        filePath: "TODO.md",
        maxBytes: 500,
        watermarkBytes: 360,
        date: "2026-12-16",
        apply: true,
      });
      assert.equal(repeat.action, "noop", `trial ${trial}: repeat archive must be a noop`);
      assert.equal(fs.readFileSync(path.join(caseDir, "TODO.md"), "utf8"), active, `trial ${trial}: repeat archive must not rewrite active file`);
    }
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

// ---------------------------------------------------------------------------
// 5. Release metadata and full parity (v1.3.9)
// ---------------------------------------------------------------------------

test("v1.3.9 architecture: release metadata, docs, changelog, operator words, templates, and verify-release stay in parity", () => {
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.3.9");
  assert.equal(PACKAGE_VERSION, "1.3.9");
  for (const rel of [
    "tests/v139-skills-sync.test.mjs",
    "tests/v139-audit-archiver.test.mjs",
    "tests/v139-t3-skills-architecture.test.mjs",
  ]) {
    assert.equal(pkg.scripts.test.includes(rel), true, `npm test must include ${rel}`);
  }

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.3.9" -->', `${rel} must carry the v1.3.9 managed marker`);
  }

  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  const v139Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.9.md");
  const v138Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.8.md");
  assert.equal(v139Index >= 0, true, "standingPureDocs must include v1.3.9 release notes");
  assert.equal(v138Index === v139Index + 1, true, "v1.3.9 release notes must sit directly above v1.3.8");

  const docsIndex = readRepoFile("docs/README.md");
  assert.equal(docsIndex.includes("- [Agent Overwatch v1.3.9 Release Notes](releases/v1.3.9.md)"), true);
  assert.equal(docsIndex.indexOf("releases/v1.3.9.md") < docsIndex.indexOf("releases/v1.3.8.md"), true);

  const changelog = readRepoFile("CHANGELOG.md");
  assert.equal(changelog.includes("## [1.3.9] - 2026-12-15"), true);
  assert.equal(changelog.includes("docs/releases/v1.3.9.md"), true);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.3.9...HEAD"), true);
  assert.equal(changelog.includes("[1.3.9]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.9"), true);
  assert.equal(changelog.indexOf("## [1.3.9] - 2026-12-15") < changelog.indexOf("## [1.3.8] - 2026-12-15"), true);

  const readme = readRepoFile("README.md");
  assert.equal(Buffer.byteLength(readme, "utf8") <= 15360, true);
  for (const token of [
    "releases/tag/v1.3.9",
    "Release v1.3.9",
    "git clone --branch v1.3.9 ",
    "verify-release.mjs --tag v1.3.9",
    "docs/releases/v1.3.9.md",
    "docs/releases/v1.3.8.md",
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.3.9 token "${token}"`);
  }

  const release = readRepoFile("docs/releases/v1.3.9.md");
  assert.equal(release.startsWith("# Agent Overwatch v1.3.9 Release Notes\n"), true);
  assert.equal(release.includes("- **Release Date:** 2026-12-15"), true);
  assert.equal(release.includes("- **Tag:** `v1.3.9`"), true);
  const releaseLines = release.split("\n");
  for (const heading of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(releaseLines.includes(heading), true, `docs/releases/v1.3.9.md missing heading ${heading}`);
  }
  for (const token of [
    "P18",
    "P19",
    "P21",
    "P22",
    "arXiv:2606.15828v5",
    "arXiv:2602.11988",
    "arXiv:2606.29718",
    "arXiv:2607.17598",
    "agentskills.io",
    "t3code#26653",
    "overwatch.mjs models",
    "MODEL_TIER_UNRESOLVED",
    "MODEL_TIER_MISMATCH",
    "agent-overwatch skills sync",
    "overwatch-cron-sweep",
    "overwatch-orchestrator",
    "overwatch-worker",
    "overwatch-verifier",
    "overwatch-drive-ship",
    "repo-guardrails",
    "repo-ui-audit",
    "archive",
    "duplicate-skill-dirs",
    "agents-md-hygiene",
    "living-doc-bloat",
    "skill-spec-hygiene",
    "LOCAL_CONFIG_TRACKED",
    ".agent-harness.local.json",
    "11-scenario",
    "150 min (2.5h)",
    "docs/progress/archive/",
    "tests/v139-t3-skills-architecture.test.mjs",
  ]) {
    assert.equal(release.includes(token), true, `docs/releases/v1.3.9.md missing token "${token}"`);
  }
  assertAsciiLfText("docs/releases/v1.3.9.md", release);

  const operatorWords = readRepoFile("docs/reference/requirements/operator-words.md");
  for (const id of ["P18", "P19", "P21", "P22"]) {
    const matches = [...operatorWords.matchAll(new RegExp(`^### ${id} \\(`, "gm"))];
    assert.equal(matches.length, 1, `${id} heading must appear exactly once in operator-words.md`);
  }
  for (const phrase of [
    "You do this right now(so much conflicting skills, redundant skills and mcps)",
    "Unified multi-provider workflow under T3 Code",
    "One single per-project skill location",
    "One single global skill location",
    "Full control to remove or hide unwanted OpenCode skills",
    "Configure MCPs and skill settings once in T3 Code",
    "Reliable MCP and skill inheritance in T3-spawned subagents",
    "we can fix both projects hardware and vision once we ship the v1.3.9",
    "now check for more token heavy redudant contradicting boilerplates",
    "Root cause: Because personal model slugs are kept out of tracked git files (HANDOFF.md/AGENTS.md) for privacy",
    "disabling provides is not the solution, our agent-harness has to be robust enough with tools and stuff or something",
    "SKILLs and MCP are different, those are recommendations that we applied, even disabling providers is a recommendations, but a bad one",
  ]) {
    assert.equal(operatorWords.includes(phrase), true, `operator-words.md must preserve verbatim phrase: ${phrase}`);
    assert.equal(operatorWords.split(phrase).length - 1, 1, `operator-words.md must not duplicate phrase: ${phrase}`);
  }

  const verifySource = readRepoFile("scripts/verify-release.mjs");
  for (const token of [
    "harness",
    "MAX_GLOBAL_SKILL_LINES = 150",
    "MAX_GLOBAL_SKILL_BYTES = 6144",
    "collectGlobalSkillBundleErrors",
    ".agent-harness.local.json",
    "MODEL_TIER_UNRESOLVED",
    "MODEL_TIER_MISMATCH",
    "--verify",
  ]) {
    assert.equal(verifySource.includes(token), true, `verify-release.mjs missing expected validation token "${token}"`);
  }

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verify-release failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.3.9");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.3.9.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);

  const verifyCli = runNode([VERIFY_RELEASE_BIN, "--allow-untagged"]);
  assert.equal(verifyCli.status, 0, verifyCli.stderr || verifyCli.stdout);
  assert.match(verifyCli.stdout, /v1\.3\.9/);
  assert.match(verifyCli.stdout, /coverage=100%/);
  assert.match(verifyCli.stdout, /deps=0/);
  assert.match(verifyCli.stdout, /ascii-mjs=true/);
  assert.match(verifyCli.stdout, /diataxis=strict-ok/);

  // Negative check: verify-release rejects malformed harness/skills/ bundles (oversized, blind/orphan/nested refs, Web Skills, v1.x gates).
  const badReleaseDir = tempDir("v139-verify-release-bad-skill-");
  try {
    writeJson(badReleaseDir, "package.json", {
      name: "bad-skills-probe",
      version: "1.3.9",
      engines: { node: ">=20.0.0" },
      files: ["harness/"],
    });
    writeFile(
      badReleaseDir,
      "harness/skills/broken-skill/SKILL.md",
      [
        "---",
        "name: wrong-name",
        "description: Sentence one. Sentence two.",
        "---",
        "# Broken",
        "- [references/bare.md](references/bare.md)",
        "Uses Web Skills and v1.3.9 gates.",
        ...Array.from({ length: 155 }, (_, index) => `- filler line ${index}`),
        "",
      ].join("\n"),
    );
    writeFile(badReleaseDir, "harness/skills/broken-skill/references/bare.md", "# Bare\n");
    writeFile(badReleaseDir, "harness/skills/broken-skill/references/orphan.md", "# Orphan\n");
    writeFile(badReleaseDir, "harness/skills/broken-skill/references/nested/deep.md", "# Deep\n");
    const badRes = verifyReleaseIntegrity({ repoRoot: badReleaseDir, allowUntagged: true });
    assert.equal(badRes.ok, false);
    const joined = badRes.errors.join("\n");
    assert.match(joined, /at or under 150 lines/);
    assert.match(joined, /frontmatter name must match directory/);
    assert.match(joined, /1-sentence description under 260 chars/);
    assert.match(joined, /must be annotated/);
    assert.match(joined, /orphan reference/);
    assert.match(joined, /nested reference directory forbidden/);
    assert.match(joined, /removed Web Skills phrasing/);
    assert.match(joined, /found v1\.x tag/);
  } finally {
    fs.rmSync(badReleaseDir, RM_OPTS);
  }
});
