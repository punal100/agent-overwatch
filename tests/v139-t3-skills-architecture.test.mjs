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
import {
  collectWhitelist,
  writeFileList,
  buildRcloneArgs,
  auditDriveWorkspace,
  buildAuditWorkspaceRcloneArgs,
  parseSyncArgs,
  DEFAULT_AUDIT_MAX_DOC_BYTES,
  DEFAULT_AUDIT_MAX_DIR_FILES,
  DRIVE_WORKSPACE_FINDING_CODES,
} from "../harness/tools/drive-code-sync.mjs";
import { cleanGitEnv } from "../harness/tools/harness-config.mjs";
import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const DRIVE_SYNC_BIN = path.join(REPO_ROOT, "harness", "tools", "drive-code-sync.mjs");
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
        cron: "provider-c/model-cron#variant=low",
      },
    };
    const globalConfig = {
      tiers: {
        orchestrator: "global-provider/global-orchestrator#variant=low",
        bulk: "global-provider/global-bulk",
        cron: "global-provider/global-cron#variant=low",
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

    // Layer 1: repo-local overrides both global and T3 settings for all five tiers.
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
    for (const tier of ["bulk", "cron", "verifier-high", "verifier-bulk"]) {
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
    for (const tier of ["bulk", "cron", "verifier-bulk"]) {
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
    for (const tier of ["bulk", "cron", "verifier-bulk"]) {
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
        cron: "provider-c/model-cron#variant=low",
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

    // --all inspects all five tiers; --redact strips paths and provider/model slugs while preserving codes.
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

    // Drive sync: whitelist excludes .agent-harness.local.json at any depth even when forced, and rclone args keep --files-from-raw filter-free.
    const driveArgs = buildRcloneArgs({ source: "/tmp/source", remote: "gdrive:project/code", listPath: "/tmp/files.txt" });
    assert.equal(driveArgs.includes("--files-from-raw"), true);
    assert.equal(driveArgs.includes("--exclude"), false, "buildRcloneArgs must never mix --files-from-raw with --exclude");
    assert.equal(driveArgs.includes("--filter"), false, "buildRcloneArgs must never mix --files-from-raw with --filter");
    assert.equal(driveArgs.includes("/.agent-harness.local.json"), false);
    assert.equal(driveArgs.includes("**/.agent-harness.local.json"), false);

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
      const layerOrder = ["local", "global", "t3"];
      for (let tierIndex = 0; tierIndex < shuffledTiers.length; tierIndex++) {
        const tier = shuffledTiers[tierIndex];
        layerByTier[tier] = tierIndex < layerOrder.length
          ? layerOrder[tierIndex]
          : layerOrder[Math.floor(rnd() * layerOrder.length)];
      }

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
      if (layerByTier.cron === "t3" && layerByTier.bulk !== "t3") {
        expectedSpecs.cron = expectedSpecs.bulk;
        const entry = Object.entries(expectedSpecs.cron.options)[0];
        specMeta.cron = { key: entry[0], value: entry[1] };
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
        const effectiveLayer = tier === "cron" && layerByTier.cron === "t3" && layerByTier.bulk !== "t3"
          ? layerByTier.bulk
          : layerByTier[tier];
        const expectedSource = effectiveLayer === "local" ? "repo-local" : effectiveLayer === "global" ? "global-local" : "t3-settings";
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
    assert.equal(lines <= 80, true, `${rel} must be <= 80 lines (got ${lines})`);
    assert.equal(bytes <= 4096, true, `${rel} must be <= 4096 bytes (got ${bytes})`);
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
  addMarkdownUnder("docs", { exclude: ["docs/releases", "docs/reference/requirements", "docs/research"] });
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
  assert.equal(totalBytes < 16000, true, `generated prompt pack must stay slim (got ${totalBytes} bytes)`);

  assert.equal(generated["web-schedule"].includes("supervisor-workflows"), true);
  for (const skill of ["pc-dev-workspace", "t3-code-agent", "project-drive-sync"]) {
    assert.equal(generated["web-schedule"].includes(skill), true, `web-schedule must invoke ${skill}`);
  }
  assert.equal(generated["cron-supervisor"].includes("Always-ON Single T3-Side Skeptical Supervisor"), true);
  assert.equal(generated["orchestrator-goal"].includes("overwatch-orchestrator"), true);
  assert.equal(generated["worker-slice"].includes("overwatch-worker"), true);
  assert.equal(generated["adversarial-verifier"].includes("overwatch-verifier"), true);
  assert.equal(generated["web-schedule"].includes("models --repo"), false);
  assert.equal(generated["cron-supervisor"].includes("overwatch.mjs"), true);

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
  assert.equal(pkg.version, "1.5.2");
  assert.equal(PACKAGE_VERSION, "1.5.2");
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
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.5.2" -->', `${rel} must carry the v1.5.2 managed marker`);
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
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.5.2...HEAD"), true);
  assert.equal(changelog.includes("[1.3.9]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.9"), true);
  assert.equal(changelog.indexOf("## [1.3.9] - 2026-12-15") < changelog.indexOf("## [1.3.8] - 2026-12-15"), true);

  const readme = readRepoFile("README.md");
  assert.equal(Buffer.byteLength(readme, "utf8") <= 15360, true);
  for (const token of [
    "releases/tag/v1.5.2",
    "Release v1.5.2",
    "git clone --branch v1.5.2 ",
    "verify-release.mjs --tag v1.5.2",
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
    "we can fix both managed projects once we ship the v1.3.9",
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
  assert.equal(integrity.version, "1.5.2");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.5.2.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);

  const verifyCli = runNode([VERIFY_RELEASE_BIN, "--allow-untagged"]);
  assert.equal(verifyCli.status, 0, verifyCli.stderr || verifyCli.stdout);
  assert.match(verifyCli.stdout, /v1\.5\.2/);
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

// ---------------------------------------------------------------------------
// P23: Strict 7-part raw .md Google Drive standard & read-only workspace audit.
// ---------------------------------------------------------------------------

function p23CleanSnapshot() {
  return [
    { Path: "INDEX.md", Size: 512, IsDir: false },
    { Path: "docs", Size: -1, IsDir: true },
    { Path: "docs/releases/2026-12-15-v1.md", Size: 1024, IsDir: false },
    { Path: "docs/decisions/adr-001-drive-layout.md", Size: 900, IsDir: false },
    { Path: "research", Size: -1, IsDir: true },
    { Path: "research/topic-a", Size: -1, IsDir: true },
    { Path: "research/topic-a/brief.md", Size: 2048, IsDir: false },
    { Path: "research/topic-b/brief.md", Size: 2048, IsDir: false },
    { Path: "results/2026-12-15-release", Size: -1, IsDir: true },
    { Path: "results/2026-12-15-release/summary.md", Size: 1500, IsDir: false },
    { Path: "results/2026-12-15-release/_COMPLETE.json", Size: 300, IsDir: false },
    { Path: "results/archive/2025-01-01-old", Size: -1, IsDir: true },
    { Path: "results/archive/2025-01-01-old/summary.md", Size: 100, IsDir: false },
    { Path: "snapshots/2026-12-15-milestone", Size: -1, IsDir: true },
    { Path: "snapshots/2026-12-15-milestone/README.md", Size: 100, IsDir: false },
    { Path: "snapshots/2026-12-15-milestone/_COMPLETE.json", Size: 100, IsDir: false },
    { Path: "code/src/app.js", Size: 1000, IsDir: false },
    { Path: "data/dataset.bin", Size: 1048576, IsDir: false },
  ];
}

function p23DirtySnapshot() {
  const entries = [
    { Path: "INDEX", Size: -1, MimeType: "application/vnd.google-apps.document", IsDir: false },
    { Path: "research", Size: -1, IsDir: true },
    { Path: "research/catchall", Size: -1, IsDir: true },
    { Path: "PLAN.md", Size: 10, IsDir: false },
    { Path: "archive/PLAN.docx", Size: 10, IsDir: false },
    { Path: "results/2026-12-16-run/summary.docx", Size: 10, IsDir: false },
    { Path: "results/2026-12-16-run/huge.md", Size: 60000, IsDir: false },
  ];
  for (let i = 0; i < 26; i++) {
    entries.push({ Path: `research/catchall/f${String(i).padStart(2, "0")}.md`, Size: 10, IsDir: false });
  }
  return entries;
}

function p23ReadBundle(relSkillDir) {
  const parts = [readRepoFile(`${relSkillDir}/SKILL.md`)];
  const refsDir = path.join(REPO_ROOT, ...relSkillDir.split("/"), "references");
  for (const full of walkFiles(refsDir, { extensions: [".md"] })) parts.push(fs.readFileSync(full, "utf8"));
  return parts.join("\n");
}

test("v1.3.9 P23: auditDriveWorkspace passes a clean 7-part raw .md snapshot and detects all six finding codes", () => {
  assert.deepEqual([...DRIVE_WORKSPACE_FINDING_CODES], [
    "DRIVE_MISSING_INDEX_MD",
    "DRIVE_MISSING_DOCS_FOLDER",
    "DRIVE_NON_MARKDOWN_DOC",
    "DRIVE_DUPLICATE_STEM_FORMATS",
    "DRIVE_DOC_MONOLITH_OR_CATCHALL",
    "DRIVE_MISSING_COMPLETE_MARKER",
  ]);
  assert.equal(DEFAULT_AUDIT_MAX_DOC_BYTES, 51200);
  assert.equal(DEFAULT_AUDIT_MAX_DIR_FILES, 25);

  const clean = auditDriveWorkspace(p23CleanSnapshot());
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.findings, []);
  assert.equal(clean.maxDocBytes, 51200);
  assert.equal(clean.maxDirFiles, 25);
  assert.equal(clean.ignoredUnsafeEntries, 0);
  assert.equal(clean.findings.length, 0);
  for (const code of DRIVE_WORKSPACE_FINDING_CODES) assert.equal(clean.counts[code], 0, `clean snapshot must have zero ${code}`);

  // 1. DRIVE_MISSING_INDEX_MD - plain missing, native Google Doc, and .docx INDEX variants.
  const missingIndex = auditDriveWorkspace(p23CleanSnapshot().filter((entry) => entry.Path !== "INDEX.md"));
  const missingIndexFinding = missingIndex.findings.find((finding) => finding.code === "DRIVE_MISSING_INDEX_MD");
  assert.equal(Boolean(missingIndexFinding), true);
  assert.equal(missingIndexFinding.path, "INDEX.md");
  assert.match(missingIndexFinding.detail, /Root INDEX\.md is missing/);
  assert.equal(missingIndex.counts.DRIVE_MISSING_INDEX_MD, 1);

  const googleIndex = p23CleanSnapshot().filter((entry) => entry.Path !== "INDEX.md");
  googleIndex.push({ Path: "INDEX", Size: -1, MimeType: "application/vnd.google-apps.document", IsDir: false });
  const googleIndexResult = auditDriveWorkspace(googleIndex);
  const googleIndexFinding = googleIndexResult.findings.find((finding) => finding.code === "DRIVE_MISSING_INDEX_MD");
  assert.equal(googleIndexFinding.found, "INDEX");
  assert.equal(googleIndexFinding.foundFormat, "google-doc");
  assert.match(googleIndexFinding.detail, /native Google Doc/);
  assert.equal(googleIndexResult.counts.DRIVE_NON_MARKDOWN_DOC, 1, "native Google Doc INDEX is also a non-markdown doc");

  const docxIndex = p23CleanSnapshot().filter((entry) => entry.Path !== "INDEX.md");
  docxIndex.push({ Path: "INDEX.docx", Size: 1234, IsDir: false });
  const docxIndexResult = auditDriveWorkspace(docxIndex);
  const docxIndexFinding = docxIndexResult.findings.find((finding) => finding.code === "DRIVE_MISSING_INDEX_MD");
  assert.equal(docxIndexFinding.found, "INDEX.docx");
  assert.equal(docxIndexFinding.foundFormat, "doc");
  assert.match(docxIndexFinding.detail, /\.doc\/\.docx/);

  // 2. DRIVE_MISSING_DOCS_FOLDER - missing directory/files vs present directory shell.
  const missingDocs = auditDriveWorkspace(p23CleanSnapshot().filter((entry) => !entry.Path.toLowerCase().startsWith("docs")));
  assert.equal(missingDocs.findings.filter((finding) => finding.code === "DRIVE_MISSING_DOCS_FOLDER").length, 1);
  assert.equal(missingDocs.findings.find((finding) => finding.code === "DRIVE_MISSING_DOCS_FOLDER").path, "docs/");
  const emptyDocsShell = auditDriveWorkspace([
    { Path: "INDEX.md", Size: 20, IsDir: false },
    { Path: "docs", Size: -1, IsDir: true },
  ]);
  const emptyDocsFinding = emptyDocsShell.findings.find((finding) => finding.code === "DRIVE_MISSING_DOCS_FOLDER");
  assert.equal(emptyDocsFinding.path, "docs/");
  assert.equal(emptyDocsFinding.empty, true);
  assert.match(emptyDocsFinding.detail, /empty shell/);
  const impliedDocs = auditDriveWorkspace([
    { Path: "INDEX.md", Size: 20, IsDir: false },
    { Path: "docs/releases/v1.md", Size: 20, IsDir: false },
  ]);
  assert.equal(impliedDocs.ok, true, "files under docs/ imply the dedicated folder exists");

  // 3. DRIVE_NON_MARKDOWN_DOC - native docx and .doc/.docx in root, docs/, research/, results/ only.
  const nonMarkdown = p23CleanSnapshot();
  nonMarkdown.push(
    { Path: "ROOT-NOTE.docx", Size: 12, IsDir: false },
    { Path: "docs/releases/old.docx", Size: 12, IsDir: false },
    { Path: "research/topic-a/legacy.doc", Size: 12, IsDir: false },
    { Path: "research/topic-a/native", Size: -1, IsDir: false },
    { Path: "results/2026-12-15-release/export.docx", Size: 12, IsDir: false },
    { Path: "code/ignored.docx", Size: 12, IsDir: false },
    { Path: "data/ignored.doc", Size: 12, IsDir: false },
    { Path: "snapshots/2026-12-15-milestone/ignored.docx", Size: 12, IsDir: false },
  );
  const nonMarkdownResult = auditDriveWorkspace(nonMarkdown);
  const nonMarkdownPaths = nonMarkdownResult.findings.filter((finding) => finding.code === "DRIVE_NON_MARKDOWN_DOC").map((finding) => finding.path).sort();
  assert.deepEqual(nonMarkdownPaths, [
    "ROOT-NOTE.docx",
    "docs/releases/old.docx",
    "research/topic-a/legacy.doc",
    "research/topic-a/native",
    "results/2026-12-15-release/export.docx",
  ]);
  assert.equal(nonMarkdownResult.findings.find((finding) => finding.path === "research/topic-a/native").foundFormat, "google-doc");

  // 4. DRIVE_DUPLICATE_STEM_FORMATS - same folder, .md.docx virtual stems, and root/archive splits.
  const duplicates = p23CleanSnapshot();
  duplicates.push(
    { Path: "docs/report.md", Size: 10, IsDir: false },
    { Path: "docs/report.docx", Size: 10, IsDir: false },
    { Path: "research/topic-c/notes.md", Size: 10, IsDir: false },
    { Path: "research/topic-c/notes", Size: -1, MimeType: "application/vnd.google-apps.document", IsDir: false },
    { Path: "docs/plan.md", Size: 10, IsDir: false },
    { Path: "docs/plan.md.docx", Size: -1, MimeType: "application/vnd.google-apps.document", IsDir: false },
    { Path: "PLAN-ROOT.md", Size: 10, IsDir: false },
    { Path: "archive/PLAN-ROOT", Size: -1, MimeType: "application/vnd.google-apps.document", IsDir: false },
    { Path: "OLD-ROOT.docx", Size: 10, IsDir: false },
    { Path: "archive/OLD-ROOT.md", Size: 10, IsDir: false },
    { Path: "docs/two-a.md", Size: 10, IsDir: false },
    { Path: "docs/two-b.md", Size: 10, IsDir: false },
  );
  const duplicateResult = auditDriveWorkspace(duplicates);
  const duplicateFindings = duplicateResult.findings.filter((finding) => finding.code === "DRIVE_DUPLICATE_STEM_FORMATS");
  const duplicatePairs = duplicateFindings.map((finding) => [...finding.paths].sort().join(" | ")).sort();
  assert.deepEqual(duplicatePairs, [
    "OLD-ROOT.docx | archive/OLD-ROOT.md",
    "PLAN-ROOT.md | archive/PLAN-ROOT",
    "docs/plan.md | docs/plan.md.docx",
    "docs/report.docx | docs/report.md",
    "research/topic-c/notes | research/topic-c/notes.md",
  ].sort());
  assert.equal(duplicateFindings.some((finding) => finding.paths.includes("docs/two-a.md") || finding.paths.includes("docs/two-b.md")), false, "distinct .md stems must not be flagged as duplicates");
  assert.equal(duplicateResult.counts.DRIVE_DUPLICATE_STEM_FORMATS, 5);

  // 5. DRIVE_DOC_MONOLITH_OR_CATCHALL - exact thresholds, custom thresholds, and non-md exclusions.
  const monolith = p23CleanSnapshot();
  monolith.push(
    { Path: "docs/exact.md", Size: 51200, IsDir: false },
    { Path: "docs/over.md", Size: 51201, IsDir: false },
    { Path: "data/big.txt", Size: 90000, IsDir: false },
  );
  const monolithResult = auditDriveWorkspace(monolith);
  const monolithFindings = monolithResult.findings.filter((finding) => finding.code === "DRIVE_DOC_MONOLITH_OR_CATCHALL");
  assert.equal(monolithFindings.length, 1);
  assert.equal(monolithFindings[0].kind, "monolith");
  assert.equal(monolithFindings[0].path, "docs/over.md");
  assert.equal(monolithFindings[0].bytes, 51201);
  assert.equal(monolithFindings[0].maxDocBytes, 51200);
  const customDocResult = auditDriveWorkspace([
    { Path: "INDEX.md", Size: 10, IsDir: false },
    { Path: "docs", Size: -1, IsDir: true },
    { Path: "docs/exact.md", Size: 100, IsDir: false },
    { Path: "docs/over.md", Size: 101, IsDir: false },
  ], { maxDocBytes: 100 });
  assert.deepEqual(customDocResult.findings.filter((finding) => finding.code === "DRIVE_DOC_MONOLITH_OR_CATCHALL").map((finding) => finding.path), ["docs/over.md"]);
  assert.equal(customDocResult.maxDocBytes, 100);

  const catchall = p23CleanSnapshot();
  for (let i = 0; i < 24; i++) {
    catchall.push({ Path: `research/topic-a/extra-${String(i).padStart(2, "0")}.md`, Size: 10, IsDir: false });
  }
  const exactCatchall = auditDriveWorkspace(catchall);
  assert.equal(exactCatchall.findings.some((finding) => finding.code === "DRIVE_DOC_MONOLITH_OR_CATCHALL"), false, "25 files in a research/ directory is the exact allowed boundary");
  catchall.push({ Path: "research/topic-a/extra-over.md", Size: 10, IsDir: false });
  const overCatchall = auditDriveWorkspace(catchall);
  const catchallFinding = overCatchall.findings.find((finding) => finding.code === "DRIVE_DOC_MONOLITH_OR_CATCHALL");
  assert.equal(catchallFinding.kind, "catchall");
  assert.equal(catchallFinding.path, "research/topic-a");
  assert.equal(catchallFinding.fileCount, 26);
  assert.equal(catchallFinding.maxDirFiles, 25);
  const flatResearch = [
    { Path: "INDEX.md", Size: 10, IsDir: false },
    { Path: "docs", Size: -1, IsDir: true },
  ];
  for (let i = 0; i < 3; i++) flatResearch.push({ Path: `research/flat-${i}.md`, Size: 10, IsDir: false });
  const flatResult = auditDriveWorkspace(flatResearch, { maxDirFiles: 2 });
  const flatFinding = flatResult.findings.find((finding) => finding.code === "DRIVE_DOC_MONOLITH_OR_CATCHALL");
  assert.equal(flatFinding.kind, "catchall");
  assert.equal(flatFinding.path, "research");
  assert.equal(flatFinding.fileCount, 3);
  assert.equal(flatFinding.maxDirFiles, 2);

  // 6. DRIVE_MISSING_COMPLETE_MARKER - results/snapshots bundles, archive exemptions, and nested markers.
  const missingMarkers = p23CleanSnapshot();
  missingMarkers.push(
    { Path: "results/2026-12-16-run/summary.md", Size: 10, IsDir: false },
    { Path: "results/2026-12-16-nested/summary.md", Size: 10, IsDir: false },
    { Path: "results/2026-12-16-nested/sub/_COMPLETE.json", Size: 10, IsDir: false },
    { Path: "snapshots/2026-12-16-milestone/README.md", Size: 10, IsDir: false },
    { Path: "results/ARCHIVED-2025-01-01-old/summary.md", Size: 10, IsDir: false },
    { Path: "snapshots/_archive/2025-01-01-old/README.md", Size: 10, IsDir: false },
    { Path: "results/2026-12-16-complete/summary.md", Size: 10, IsDir: false },
    { Path: "results/2026-12-16-complete/_COMPLETE.json", Size: 10, IsDir: false },
  );
  const missingMarkersResult = auditDriveWorkspace(missingMarkers);
  const markerFindings = missingMarkersResult.findings.filter((finding) => finding.code === "DRIVE_MISSING_COMPLETE_MARKER");
  assert.deepEqual(markerFindings.map((finding) => finding.path).sort(), [
    "results/2026-12-16-nested",
    "results/2026-12-16-run",
    "snapshots/2026-12-16-milestone",
  ]);
  for (const finding of markerFindings) {
    assert.equal(finding.marker, "_COMPLETE.json");
    assert.match(finding.detail, /missing _COMPLETE\.json/);
  }
});

test("v1.3.9 P23: auditDriveWorkspace handles edge cases, unsafe paths, alternate shapes, and deterministic ordering", () => {
  const empty = auditDriveWorkspace(null);
  assert.equal(empty.ok, false);
  assert.deepEqual(empty.findings.map((finding) => finding.code), ["DRIVE_MISSING_INDEX_MD", "DRIVE_MISSING_DOCS_FOLDER"]);
  const emptyObject = auditDriveWorkspace({ entries: [] });
  assert.deepEqual(emptyObject.findings.map((finding) => finding.code), ["DRIVE_MISSING_INDEX_MD", "DRIVE_MISSING_DOCS_FOLDER"]);

  const driveLetter = String.fromCharCode(67);
  const unsafe = [
    { Path: "../escape.md", Size: 10, IsDir: false },
    { Path: "/absolute.md", Size: 10, IsDir: false },
    { Path: `${driveLetter}:/abs/evil.md`, Size: 10, IsDir: false },
    { Path: `${driveLetter}:\\abs\\evil2.md`, Size: 10, IsDir: false },
    { Path: "docs/../escape.md", Size: 10, IsDir: false },
    { Path: "docs//double.md", Size: 10, IsDir: false },
    { Path: "bad\u0000name.md", Size: 10, IsDir: false },
    { Path: "./", Size: 10, IsDir: false },
    null,
    { Path: 42, Size: 10, IsDir: false },
  ];
  const safeEntries = [
    { Path: "Index.MD", Name: "Index.MD", Size: 20, IsDir: false },
    { Path: "docs\\releases\\ok.md", Size: 20, IsDir: false },
    { Path: "docs/", Size: -1, IsDir: true },
    { Path: "UPPER.MD", Size: 20, IsDir: false },
  ];
  const normalized = auditDriveWorkspace([...unsafe, ...safeEntries, ...safeEntries]);
  assert.equal(normalized.ignoredUnsafeEntries, unsafe.length, "null/malformed/unsafe paths must be ignored and counted");
  assert.equal(normalized.entries, safeEntries.length, "duplicate snapshot entries must collapse deterministically");
  assert.equal(normalized.ok, true, "case/backslash-normalized safe entries satisfy the clean standard");

  const objectShape = auditDriveWorkspace({
    entries: [
      { Path: "INDEX.md", Size: 10, IsDir: false },
      { Path: "docs", Size: -1, IsDir: true },
      { Path: "docs/releases/a.md", Size: 10, IsDir: false },
    ],
  });
  assert.equal(objectShape.ok, true, "{ entries: [...] } snapshot wrapper is accepted");
  const filesShape = auditDriveWorkspace({
    files: [
      { Path: "INDEX.md", Size: 10, IsDir: false },
      { Path: "docs/releases/a.md", Size: 10, IsDir: false },
    ],
  });
  assert.equal(filesShape.ok, true, "{ files: [...] } snapshot wrapper is accepted");

  const directorySizeMinusOne = auditDriveWorkspace([
    { Path: "INDEX.md", Size: 10, IsDir: false },
    { Path: "docs", Size: -1, IsDir: true },
    { Path: "docs/releases/a.md", Size: 10, IsDir: false },
    { Path: "results/2026-12-15-run", Size: -1, IsDir: true },
    { Path: "results/2026-12-15-run/summary.md", Size: 10, IsDir: false },
    { Path: "results/2026-12-15-run/_COMPLETE.json", Size: 10, IsDir: false },
  ]);
  assert.equal(directorySizeMinusOne.ok, true, "directory Size -1 must not be mistaken for a native Google Doc");
  const nativeNoMime = auditDriveWorkspace([
    { Path: "INDEX.md", Size: 10, IsDir: false },
    { Path: "docs", Size: -1, IsDir: true },
    { Path: "docs/releases/a.md", Size: 10, IsDir: false },
    { Path: "docs/legacy.docx", Size: -1, IsDir: false },
  ]);
  assert.equal(nativeNoMime.findings.find((finding) => finding.code === "DRIVE_NON_MARKDOWN_DOC").foundFormat, "google-doc");
  const badOpts = auditDriveWorkspace(p23CleanSnapshot(), { maxDocBytes: 0, maxDirFiles: -5 });
  assert.equal(badOpts.maxDocBytes, 51200);
  assert.equal(badOpts.maxDirFiles, 25);

  const orderingSnapshot = p23DirtySnapshot();
  const first = auditDriveWorkspace(orderingSnapshot);
  const reversed = auditDriveWorkspace([...orderingSnapshot].reverse());
  assert.deepEqual(first.findings, reversed.findings, "findings order must be deterministic regardless of snapshot order");
  assert.deepEqual(first.counts, reversed.counts);
  assert.equal(new Set(first.findings.map((finding) => finding.code)).size, 6, "dirty snapshot must exercise all six finding codes");
  for (const code of DRIVE_WORKSPACE_FINDING_CODES) assert.ok(first.counts[code] > 0, `dirty snapshot must emit ${code}`);
});

test("v1.3.9 P23: --audit-workspace CLI fixture/advisory/strict modes, custom thresholds, and overwatch sync delegation work offline", () => {
  const parsed = parseSyncArgs([
    "--audit-workspace",
    "--remote", "gdrive:Projects/ExampleProject",
    "--max-doc-bytes", "1234",
    "--max-dir-files", "7",
    "--strict",
    "--json",
    "--fixture", "snapshot.json",
  ]);
  assert.equal(parsed.auditWorkspace, true);
  assert.equal(parsed.remote, "gdrive:Projects/ExampleProject");
  assert.equal(parsed.maxDocBytes, 1234);
  assert.equal(parsed.maxDirFiles, 7);
  assert.equal(parsed.strict, true);
  assert.equal(parsed.json, true);
  assert.equal(parsed.fixture, path.resolve("snapshot.json"));
  assert.throws(() => parseSyncArgs(["--max-doc-bytes", "0"]), /positive integer/);
  assert.throws(() => parseSyncArgs(["--max-dir-files", "abc"]), /positive integer/);

  const rcloneArgs = buildAuditWorkspaceRcloneArgs({ remote: "gdrive:Projects/ExampleProject", configPath: "/tmp/rclone.conf" });
  assert.deepEqual(rcloneArgs, ["lsjson", "--recursive", "gdrive:Projects/ExampleProject", "--config", "/tmp/rclone.conf"]);
  for (const forbidden of ["sync", "copy", "copyto", "move", "delete", "purge", "dedupe", "--apply", "--prune-remote", "--dry-run"]) {
    assert.equal(rcloneArgs.includes(forbidden), false, `read-only audit args must never contain ${forbidden}`);
  }
  assert.throws(() => buildAuditWorkspaceRcloneArgs({ remote: "gdrive:" }), /non-empty subdirectory|must look like/i);

  const helpRes = runNode([DRIVE_SYNC_BIN, "--help"]);
  assert.equal(helpRes.status, 0, helpRes.stderr);
  for (const token of ["--audit-workspace", "--max-doc-bytes", "--max-dir-files", "--strict", "--fixture", "rclone lsjson"]) {
    assert.equal(helpRes.stdout.includes(token), true, `drive-code-sync --help must document ${token}`);
  }
  const overwatchHelp = runNode([OVERWATCH_BIN, "sync", "--help"]);
  assert.equal(overwatchHelp.status, 0, overwatchHelp.stderr);
  assert.equal(overwatchHelp.stdout.includes("--audit-workspace"), true, "overwatch.mjs sync --help must expose --audit-workspace");

  const dir = tempDir("v139-drive-audit-");
  try {
    const cleanPath = writeJson(dir, "clean.json", p23CleanSnapshot());
    const dirtyPath = writeJson(dir, "dirty.json", p23DirtySnapshot());
    const thresholdPath = writeJson(dir, "thresholds.json", [
      { Path: "INDEX.md", Size: 10, IsDir: false },
      { Path: "docs", Size: -1, IsDir: true },
      { Path: "docs/big.md", Size: 50, IsDir: false },
      { Path: "research/topic", Size: -1, IsDir: true },
      { Path: "research/topic/a.md", Size: 10, IsDir: false },
      { Path: "research/topic/b.md", Size: 10, IsDir: false },
    ]);
    const filesBefore = fs.readdirSync(dir).sort();

    const cleanCli = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", cleanPath, "--json", "--rclone", path.join(dir, "missing-rclone.exe")]);
    assert.equal(cleanCli.status, 0, cleanCli.stderr || cleanCli.stdout);
    const cleanPayload = JSON.parse(cleanCli.stdout);
    assert.equal(cleanPayload.status, "clean");
    assert.equal(cleanPayload.ok, true);
    assert.equal(cleanPayload.readOnly, true);
    assert.equal(cleanPayload.source, "fixture");
    assert.equal(cleanPayload.strict, false);
    assert.equal(cleanPayload.exitCode, 0);
    assert.equal(cleanPayload.maxDocBytes, 51200);
    assert.equal(cleanPayload.maxDirFiles, 25);
    assert.deepEqual(cleanPayload.findings, []);
    for (const code of DRIVE_WORKSPACE_FINDING_CODES) assert.equal(cleanPayload.counts[code], 0);

    const cleanOverwatch = runNode([OVERWATCH_BIN, "sync", "--audit-workspace", "--fixture", cleanPath, "--json"]);
    assert.equal(cleanOverwatch.status, 0, cleanOverwatch.stderr || cleanOverwatch.stdout);
    assert.equal(JSON.parse(cleanOverwatch.stdout).status, "clean");

    const dirtyAdvisory = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", dirtyPath, "--json"]);
    assert.equal(dirtyAdvisory.status, 0, "advisory mode must exit 0 even with findings");
    const dirtyPayload = JSON.parse(dirtyAdvisory.stdout);
    assert.equal(dirtyPayload.status, "findings");
    assert.equal(dirtyPayload.ok, false);
    assert.equal(dirtyPayload.readOnly, true);
    assert.equal(dirtyPayload.exitCode, 0);
    assert.equal(dirtyPayload.strict, false);
    assert.deepEqual([...new Set(dirtyPayload.findings.map((finding) => finding.code))].sort(), [...DRIVE_WORKSPACE_FINDING_CODES].sort());

    const dirtyStrict = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", dirtyPath, "--strict", "--json"]);
    assert.equal(dirtyStrict.status, 2, "strict mode must exit 2 on findings");
    const dirtyStrictPayload = JSON.parse(dirtyStrict.stdout);
    assert.equal(dirtyStrictPayload.exitCode, 2);
    assert.equal(dirtyStrictPayload.strict, true);
    assert.equal(dirtyStrictPayload.readOnly, true);
    assert.equal(dirtyStrictPayload.findings.length, dirtyPayload.findings.length);

    const dirtyOverwatchStrict = runNode([OVERWATCH_BIN, "sync", "--audit-workspace", "--fixture", dirtyPath, "--strict", "--json"]);
    assert.equal(dirtyOverwatchStrict.status, 2, dirtyOverwatchStrict.stderr || dirtyOverwatchStrict.stdout);
    const dirtyOverwatchPayload = JSON.parse(dirtyOverwatchStrict.stdout);
    assert.equal(dirtyOverwatchPayload.readOnly, true);
    assert.equal(dirtyOverwatchPayload.exitCode, 2);
    assert.deepEqual([...new Set(dirtyOverwatchPayload.findings.map((finding) => finding.code))].sort(), [...DRIVE_WORKSPACE_FINDING_CODES].sort());

    const thresholdDefault = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", thresholdPath, "--json"]);
    assert.equal(thresholdDefault.status, 0);
    assert.equal(JSON.parse(thresholdDefault.stdout).ok, true);
    const thresholdCustom = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", thresholdPath, "--max-doc-bytes", "40", "--max-dir-files", "1", "--strict", "--json"]);
    assert.equal(thresholdCustom.status, 2);
    const thresholdPayload = JSON.parse(thresholdCustom.stdout);
    assert.equal(thresholdPayload.maxDocBytes, 40);
    assert.equal(thresholdPayload.maxDirFiles, 1);
    assert.deepEqual(thresholdPayload.findings.map((finding) => finding.kind).sort(), ["catchall", "monolith"]);
    assert.equal(dirtyPayload.readOnly, true);

    const humanClean = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", cleanPath]);
    assert.equal(humanClean.status, 0);
    assert.match(humanClean.stdout, /clean/);
    assert.equal(humanClean.stdout.includes("[DRIVE_"), false);
    const humanAdvisory = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", dirtyPath]);
    assert.equal(humanAdvisory.status, 0);
    assert.match(humanAdvisory.stdout, /\[DRIVE_MISSING_INDEX_MD\]/);
    assert.match(humanAdvisory.stdout, /Advisory mode/);
    const humanStrict = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", dirtyPath, "--strict"]);
    assert.equal(humanStrict.status, 2);
    assert.match(humanStrict.stdout, /\[DRIVE_MISSING_COMPLETE_MARKER\]/);

    const missingFixture = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", path.join(dir, "nope.json"), "--json"]);
    assert.equal(missingFixture.status, 4);
    const missingFixturePayload = JSON.parse(missingFixture.stdout);
    assert.equal(missingFixturePayload.code, "DRIVE_AUDIT_FIXTURE_ERROR");
    assert.equal(missingFixturePayload.readOnly, true);
    const badJsonPath = writeFile(dir, "bad.json", "{not-json");
    const badJson = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", badJsonPath, "--json"]);
    assert.equal(badJson.status, 4);
    assert.equal(JSON.parse(badJson.stdout).code, "DRIVE_AUDIT_FIXTURE_ERROR");
    const invalidFlag = runNode([DRIVE_SYNC_BIN, "--audit-workspace", "--fixture", cleanPath, "--max-doc-bytes", "0"]);
    assert.equal(invalidFlag.status, 1);
    assert.match(invalidFlag.stderr, /positive integer/);

    assert.deepEqual(fs.readdirSync(dir).sort(), [...filesBefore, "bad.json"].sort(), "--audit-workspace must not create extra files");
  } finally {
    fs.rmSync(dir, RM_OPTS);
  }
});

test("v1.3.9 P23: strict 7-part raw .md Drive standard and read-only audit parity hold across skills, templates, CLI docs, how-tos, release notes, and changelog", () => {
  const driveBundle = p23ReadBundle("orchestrator/skills/project-drive-sync");
  const shipBundle = p23ReadBundle("harness/skills/overwatch-drive-ship");
  const sharedBundleTokens = [
    "INDEX.md",
    "`docs/`",
    "`code/`",
    "`data/`",
    "research/<topic>/",
    "results/YYYY-MM-DD-<label>/",
    "snapshots/YYYY-MM-DD-<milestone>/",
    "docs/releases/",
    "docs/decisions/",
    "application/vnd.google-apps.document",
    ".docx",
    "native Google Docs",
    "raw `.md`",
    "rclone copyto",
    "same-stem Google Doc + `.md`",
    "51200",
    "_COMPLETE.json",
    "rclone lsjson",
    "--strict",
    "auditDriveWorkspace",
    ...DRIVE_WORKSPACE_FINDING_CODES,
  ];
  for (const [label, bundle] of [["project-drive-sync", driveBundle], ["overwatch-drive-ship", shipBundle]]) {
    assert.match(bundle, /(?:seven|7)-part/i, `${label} bundle must define the 7-part layout`);
    for (const token of sharedBundleTokens) {
      assert.equal(bundle.includes(token), true, `${label} bundle missing P23 token "${token}"`);
    }
    for (const token of ["drive-code-sync.mjs", "--audit-workspace", "--fixture"]) {
      assert.equal(driveBundle.includes(token), false, `project-drive-sync must stay tool-agnostic (found helper CLI token "${token}")`);
      assert.equal(shipBundle.includes(token), true, `overwatch-drive-ship must keep helper CLI token "${token}"`);
    }
    assert.equal(driveBundle.includes("Read-Only Workspace Hygiene Audit"), true, "project-drive-sync reference must document the read-only workspace audit");
    assert.equal(bundle.includes("Web Skills"), false, `${label} bundle must stay free of Web Skills phrasing`);
    assert.equal(/v1\.\d+\.\d+/.test(bundle), false, `${label} bundle must stay free of hardcoded v1.x gates`);
  }

  const templateFiles = ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"];
  for (const rel of templateFiles) {
    const text = readRepoFile(rel);
    for (const token of ["INDEX.md", "raw `.md`", "native Google Docs", "`docs/`", "`<=1-page pointer map`"]) {
      assert.equal(text.includes(token), true, `${rel} missing P23 token "${token}"`);
    }
    assert.equal(Buffer.byteLength(text, "utf8") <= 4096, true, `${rel} must stay <= 4096 bytes`);
    assert.equal(/(?:six|6)-part|Google Doc vs\. Raw Markdown Convention/i.test(text), false, `${rel} must not retain pre-P23 Drive guidance`);
  }

  const cliDocs = [
    readRepoFile("docs/reference/cli/drive-sync-and-privacy.md"),
    readRepoFile("docs/reference/cli/overwatch-and-models.md"),
  ].join("\n");
  for (const token of [
    "--audit-workspace",
    "--max-doc-bytes",
    "--max-dir-files",
    "--fixture",
    "auditDriveWorkspace",
    "rclone lsjson",
    "INDEX.md",
    "application/vnd.google-apps.document",
    ".docx",
    "docs/",
    "snapshots/YYYY-MM-DD-<milestone>/",
    "_COMPLETE.json",
    "DRIVE_MISSING_INDEX_MD",
    "DRIVE_MISSING_DOCS_FOLDER",
    "DRIVE_NON_MARKDOWN_DOC",
    "DRIVE_DUPLICATE_STEM_FORMATS",
    "DRIVE_DOC_MONOLITH_OR_CATCHALL",
    "DRIVE_MISSING_COMPLETE_MARKER",
    "overwatch.mjs sync --audit-workspace",
  ]) {
    assert.equal(cliDocs.includes(token), true, `docs/reference/cli must document P23 token "${token}"`);
  }

  const howTos = [
    "docs/how-to/supervise-from-web-ai.md",
    "docs/how-to/rotate-sessions-safely.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/how-to/web-supervision-schedule.md",
    "docs/how-to/web-supervisor-prompts.md",
    "docs/how-to/run-an-opt-in-swarm.md",
    "docs/how-to/upgrade-prompts.md",
  ];
  for (const rel of howTos) {
    const text = readRepoFile(rel);
    for (const token of ["INDEX.md", "--audit-workspace", "docs/", "native Google Docs"]) {
      assert.equal(text.includes(token), true, `${rel} missing P23 token "${token}"`);
    }
  }
  const upgrade = readRepoFile("docs/how-to/upgrade-prompts.md");
  const v139Start = upgrade.indexOf("## v1.3.9 Upgrade Notes");
  const v138Start = upgrade.indexOf("## v1.3.8 Upgrade Notes");
  assert.equal(v139Start >= 0, true, "upgrade-prompts.md must include v1.3.9 upgrade notes");
  assert.equal(v139Start < v138Start, true, "v1.3.9 upgrade notes must sit above v1.3.8");
  const v139Notes = upgrade.slice(v139Start, v138Start);
  for (const token of ["P23", "7-part", "INDEX.md", "docs/", "native Google Docs", "--audit-workspace", "--max-doc-bytes", "--max-dir-files", "--fixture", "--strict", ...DRIVE_WORKSPACE_FINDING_CODES]) {
    assert.equal(v139Notes.includes(token), true, `v1.3.9 upgrade notes missing "${token}"`);
  }

  const activeOperational = [
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/project-drive-sync/references/drive-layout-and-receipts.md",
    "orchestrator/skills/project-drive-sync/references/rclone-errors-and-flags.md",
    "harness/skills/overwatch-drive-ship/SKILL.md",
    "harness/skills/overwatch-drive-ship/references/drive-error-classification.md",
    "orchestrator/README.md",
    "examples/theo-t3-recommended/SKILLS.md",
    "examples/single-harness-non-t3/SKILLS.md",
    "examples/combined-harness-non-t3/SKILLS.md",
    "docs/reference/cli/drive-sync-and-privacy.md",
    "docs/reference/cli/overwatch-and-models.md",
    ...howTos,
  ];
  for (const rel of activeOperational) {
    const text = readRepoFile(rel);
    for (const pattern of [/(?:six|6)-part/i, /Google Doc vs\. Raw Markdown Convention/i, /`INDEX` \(Google Doc\)/i, /native Google Docs? \(human-authorized/i, /research briefs, and run summaries are native Google Docs/i]) {
      assert.equal(pattern.test(text), false, `${rel} must not retain pre-P23 Google Doc or six-part guidance (${pattern})`);
    }
  }

  const release = readRepoFile("docs/releases/v1.3.9.md");
  for (const token of [
    "P23",
    "7-part",
    "INDEX.md",
    "docs/",
    "native Google Docs",
    "application/vnd.google-apps.document",
    ".docx",
    "--audit-workspace",
    "--max-doc-bytes",
    "--max-dir-files",
    "--fixture",
    "auditDriveWorkspace",
    "buildAuditWorkspaceRcloneArgs",
    "rclone lsjson",
    "read-only",
    "tests/v139-t3-skills-architecture.test.mjs",
    ...DRIVE_WORKSPACE_FINDING_CODES,
  ]) {
    assert.equal(release.includes(token), true, `docs/releases/v1.3.9.md missing P23 token "${token}"`);
  }
  const changelog = readRepoFile("CHANGELOG.md");
  const cStart = changelog.indexOf("## [1.3.9] - 2026-12-15");
  const cEnd = changelog.indexOf("## [1.3.8] - 2026-12-15");
  const changelogSection = changelog.slice(cStart, cEnd);
  for (const token of ["P23", "INDEX.md", "docs/", "native Google Docs", "--audit-workspace", "--max-doc-bytes", "--max-dir-files", "--fixture", "auditDriveWorkspace", "buildAuditWorkspaceRcloneArgs", ...DRIVE_WORKSPACE_FINDING_CODES]) {
    assert.equal(changelogSection.includes(token), true, `CHANGELOG [1.3.9] missing P23 token "${token}"`);
  }

  const verifySource = readRepoFile("scripts/verify-release.mjs");
  for (const token of ["--audit-workspace", "--max-doc-bytes", "--max-dir-files", "--fixture", "auditDriveWorkspace", "rclone lsjson", "INDEX.md", ...DRIVE_WORKSPACE_FINDING_CODES]) {
    assert.equal(verifySource.includes(token), true, `verify-release.mjs missing P23 coverage token "${token}"`);
  }

  const operatorWords = readRepoFile("docs/reference/requirements/operator-words.md");
  const p23Headings = [...operatorWords.matchAll(/^### P23 \(/gm)];
  assert.equal(p23Headings.length, 1, "P23 must be recorded exactly once in operator-words.md (never re-recorded)");
  for (const phrase of [
    "check the gdrive of the 2 Projects are they up to standards?",
    "is the good pratcice of multiple sub directly and focused documents used?",
    "and i assume a Dedicated docs folder is there per project",
    "and all the formats are in agent friendly .md format instead of .doc or .docx",
    "yes good for v1.3.9 release",
  ]) {
    assert.equal(operatorWords.includes(phrase), true, `operator-words.md must preserve P23 phrase: ${phrase}`);
  }
});

// ---------------------------------------------------------------------------
// v1.3.9 R2 remediation regressions: P0-1, P1-1..P1-7, P2-1.
// ---------------------------------------------------------------------------

test("v1.3.9 R2 P0-1: buildRcloneArgs never mixes --exclude/--filter with --files-from-raw; writeFileList rejects overrides; live rclone sync deletes destination override", (t) => {
  const combinations = [
    { source: "/tmp/source", remote: "gdrive:project/code", listPath: "/tmp/files.txt" },
    { mode: "sync", source: "/tmp/source", remote: "gdrive:project/code", listPath: "/tmp/files.txt" },
    { mode: "sync", source: "/tmp/source", remote: "gdrive:project/code", listPath: "/tmp/files.txt", stopOnUploadLimit: false, configPath: "/tmp/rclone.conf" },
  ];
  for (const combo of combinations) {
    const args = buildRcloneArgs(combo);
    assert.equal(args.includes("--files-from-raw"), true, "rclone args must keep --files-from-raw");
    assert.equal(args.includes("--exclude"), false, "rclone rejects mixing --files-from-raw with --exclude");
    assert.equal(args.includes("--filter"), false, "rclone rejects mixing --files-from-raw with --filter");
    assert.equal(args.includes("/.agent-harness.local.json"), false);
    assert.equal(args.includes("**/.agent-harness.local.json"), false);
  }

  const root = tempDir("v139-r2-p0-1-");
  try {
    const listDir = path.join(root, "lists");
    fs.mkdirSync(listDir, { recursive: true });
    for (const bad of [LOCAL_CONFIG_FILENAME, `sub/${LOCAL_CONFIG_FILENAME}`, `**/${LOCAL_CONFIG_FILENAME}`]) {
      assert.throws(
        () => writeFileList([{ path: "README.md" }, { path: bad }], { dir: listDir, name: "bad.txt" }),
        /local config override/,
        `writeFileList must reject ${bad}`,
      );
      assert.equal(fs.existsSync(path.join(listDir, "bad.txt")), false, "rejected list must never be written");
    }
    assert.throws(() => writeFileList([LOCAL_CONFIG_FILENAME], { dir: listDir, name: "bad-string.txt" }), /local config override/);

    const repo = path.join(root, "repo");
    fs.mkdirSync(repo, { recursive: true });
    writeFile(repo, "README.md", "# drive fixture\n");
    writeFile(repo, ".gitignore", `${LOCAL_CONFIG_FILENAME}\n`);
    writeJson(repo, LOCAL_CONFIG_FILENAME, { tiers: { orchestrator: "local-provider/local-model#variant=high" } });
    writeJson(repo, `sub/${LOCAL_CONFIG_FILENAME}`, { tiers: { bulk: "local-provider/local-model#variant=low" } });
    const gitInit = runGit(repo, ["init", "-q"]);
    assert.equal(gitInit.status, 0, gitInit.stderr);
    assert.equal(runGit(repo, ["add", "README.md", ".gitignore"]).status, 0);
    assert.equal(runGit(repo, ["add", "-f", LOCAL_CONFIG_FILENAME, `sub/${LOCAL_CONFIG_FILENAME}`]).status, 0);

    const whitelist = collectWhitelist(repo);
    assert.equal(whitelist.files.some((file) => /\.agent-harness\.local\.json$/i.test(file.path)), false, "whitelist must never include local overrides");
    assert.equal(whitelist.skipped.some((entry) => entry.path === LOCAL_CONFIG_FILENAME && entry.reason === "local-config-override"), true);
    assert.equal(whitelist.skipped.some((entry) => entry.path === `sub/${LOCAL_CONFIG_FILENAME}` && entry.reason === "local-config-override"), true);
    const listPath = writeFileList(whitelist.files, { dir: listDir, name: "good.txt" });
    const listText = fs.readFileSync(listPath, "utf8");
    assert.equal(listText.includes(LOCAL_CONFIG_FILENAME), false, "generated --files-from-raw list must never contain local overrides");
    assert.equal(listText.includes("README.md"), true);
    const stringListPath = writeFileList(["README.md", { path: "docs/guide.md" }], { dir: listDir, name: "strings.txt" });
    assert.equal(fs.readFileSync(stringListPath, "utf8"), "README.md\ndocs/guide.md\n", "string and object entries must format identically");

    const rcloneProbe = spawnSync("rclone", ["version"], { encoding: "utf8", windowsHide: true });
    if (rcloneProbe.error || rcloneProbe.status !== 0) {
      t.skip("rclone not available on PATH");
      return;
    }
    const dest = path.join(root, "dest");
    fs.mkdirSync(dest, { recursive: true });
    writeFile(dest, "README.md", "# stale readme\n");
    writeJson(dest, LOCAL_CONFIG_FILENAME, { tiers: { orchestrator: "stale-provider/stale-model#variant=high" } });
    writeJson(dest, `sub/${LOCAL_CONFIG_FILENAME}`, { tiers: { bulk: "stale-provider/stale-model#variant=low" } });
    const syncArgs = buildRcloneArgs({ mode: "sync", source: repo, remote: dest, listPath });
    assert.equal(syncArgs.includes("--delete-excluded"), true);
    const rclone = spawnSync("rclone", syncArgs, { encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(rclone.status, 0, `live rclone sync must exit 0: ${rclone.stderr || rclone.stdout}`);
    assert.equal(fs.readFileSync(path.join(dest, "README.md"), "utf8"), "# drive fixture\n");
    assert.equal(fs.existsSync(path.join(dest, LOCAL_CONFIG_FILENAME)), false, "destination root .agent-harness.local.json must be deleted");
    assert.equal(fs.existsSync(path.join(dest, "sub", LOCAL_CONFIG_FILENAME)), false, "destination nested .agent-harness.local.json must be deleted");
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 R2 P1-1: auditDriveWorkspace ignores code/, data/, and immutable snapshots for text-doc monolith and duplicate findings", () => {
  const entries = p23CleanSnapshot();
  entries.push(
    { Path: "code/CHANGELOG.md", Size: 97500, IsDir: false },
    { Path: "snapshots/2026-12-16-v139/code/CHANGELOG.md", Size: 97500, IsDir: false },
    { Path: "snapshots/2026-12-16-v139/_COMPLETE.json", Size: 100, IsDir: false },
    { Path: "data/report.md", Size: 200, IsDir: false },
    { Path: "data/report.docx", Size: 200, IsDir: false },
  );
  const result = auditDriveWorkspace(entries);
  assert.equal(result.findings.filter((finding) => finding.code === "DRIVE_DOC_MONOLITH_OR_CATCHALL").length, 0, "code/data/snapshots must not trigger monolith or catchall");
  assert.equal(result.findings.filter((finding) => finding.code === "DRIVE_DUPLICATE_STEM_FORMATS").length, 0, "data/report.md + report.docx outside project text scope must not trigger duplicate stem findings");
  assert.equal(result.ok, true, JSON.stringify(result.findings));
  assert.deepEqual(result.findings, []);
});

test("v1.3.9 R2 P1-2: nested-only bundles emit missing complete markers and duplicate same-path Drive entries keep distinct formats", () => {
  const nestedOnly = auditDriveWorkspace([
    { Path: "results/2026-12-16-run/charts/out.png", IsDir: false },
    { Path: "snapshots/2026-12-16-rel/nested/_COMPLETE.json", IsDir: false },
  ]);
  const markerPaths = nestedOnly.findings
    .filter((finding) => finding.code === "DRIVE_MISSING_COMPLETE_MARKER")
    .map((finding) => finding.path)
    .sort();
  assert.deepEqual(markerPaths, ["results/2026-12-16-run", "snapshots/2026-12-16-rel"]);

  const samePath = auditDriveWorkspace({
    entries: [
      { Path: "INDEX.md", Size: 500, MimeType: "text/markdown", IsDir: false },
      { Path: "INDEX.md", Size: -1, MimeType: "application/vnd.google-apps.document", IsDir: false },
    ],
  });
  assert.equal(samePath.counts.DRIVE_NON_MARKDOWN_DOC, 1, "native Google Doc sharing raw .md path must be flagged");
  assert.equal(samePath.counts.DRIVE_DUPLICATE_STEM_FORMATS, 1, "same-path md + Google Doc entries must be flagged as duplicate formats");
  assert.equal(samePath.findings.some((finding) => finding.code === "DRIVE_NON_MARKDOWN_DOC" && finding.path === "INDEX.md"), true);
  assert.equal(samePath.findings.some((finding) => finding.code === "DRIVE_DUPLICATE_STEM_FORMATS" && Array.isArray(finding.paths) && finding.paths.length === 2), true);
  assert.equal(samePath.entries, 2, "distinct MIME formats at the same Drive path must not be deduplicated away");
});

test("v1.3.9 R2 P1-3: living-doc archive never archives a checked parent block with an indented open subtask", () => {
  const repo = tempDir("v139-r2-p1-3-");
  try {
    const lines = [
      "# TODO",
      "",
      "- [x] Parent item with open subtask",
      "  - [ ] CRITICAL OPEN SUBTASK keep me active",
      "  - [x] Done child detail",
      "",
      "## Done",
      "",
      ...Array.from({ length: 20 }, (_, i) => `- [x] Completed historical item ${i} ${"q".repeat(40)}`),
      "",
    ];
    const original = lines.join("\n");
    writeFile(repo, "TODO.md", original);
    const result = archiveLivingDoc({
      repoRoot: repo,
      filePath: "TODO.md",
      maxBytes: 400,
      watermarkBytes: 250,
      date: "2026-12-16",
      apply: true,
    });
    assert.equal(result.action, "archive");
    assert.equal(result.applied, true);
    const active = fs.readFileSync(path.join(repo, "TODO.md"), "utf8");
    assert.match(active, /- \[x\] Parent item with open subtask/);
    assert.match(active, /- \[ \] CRITICAL OPEN SUBTASK keep me active/);
    assert.equal(active.includes("Done child detail"), true, "skipped parent block must keep its checked child in the active doc");
    assert.equal(result.remainingOpenItems >= 1, true, `remainingOpenItems should include open subtask, got ${result.remainingOpenItems}`);
    const shard = fs.readFileSync(path.join(repo, result.archivePath), "utf8");
    assert.equal(shard.includes("CRITICAL OPEN SUBTASK"), false);
    assert.equal(shard.includes("Parent item with open subtask"), false, "skipped parent block must not enter archive shard");
    assert.equal(shard.includes("Done child detail"), false, "checked child of a skipped parent block must not enter archive shard");
    assert.equal(active.includes("- [x] Completed historical item 0"), false, "safe completed items still archive");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.9 R2 P2-4: archive command redacts repo paths in error output under --redact-paths", () => {
  const repo = tempDir("v139-r2-p2-4-");
  try {
    writeFile(repo, "TODO.md", "# TODO\n\n- [ ] open item\n");
    const text = runNode([OVERWATCH_BIN, "archive", "--repo", repo, "--file", "TODO.md", "--date", repo, "--redact-paths"]);
    assert.equal(text.status, 1, text.stdout);
    const textOut = `${text.stdout}\n${text.stderr}`;
    assert.equal(textOut.includes("ARCHIVE_INVALID_DATE"), true, textOut);
    assert.equal(textOut.includes(repo), false, "text error output must redact the raw repo path");
    assert.equal(textOut.includes("<repo>"), true, "text error output must contain the redaction placeholder");

    const json = runNode([OVERWATCH_BIN, "archive", "--repo", repo, "--file", "TODO.md", "--date", repo, "--redact-paths", "--json"]);
    assert.equal(json.status, 1, json.stdout);
    const payload = JSON.parse(json.stderr);
    assert.equal(payload.code, "ARCHIVE_INVALID_DATE");
    assert.equal(payload.message.includes(repo), false, "JSON error message must redact the raw repo path");
    assert.equal(payload.message.includes("<repo>"), true, "JSON error message must contain the redaction placeholder");
    const jsonOut = `${json.stdout}\n${json.stderr}`;
    assert.equal(jsonOut.includes(repo), false, "raw JSON output must not contain the repo path");
    assert.equal(jsonOut.includes(JSON.stringify(repo).slice(1, -1)), false, "raw JSON output must not contain the escaped repo path");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.9 R2 P1-4: living-doc archive refuses --archive-dir symlink or junction escaping the repository", () => {
  const root = tempDir("v139-r2-p1-4-");
  const repo = path.join(root, "repo");
  const outside = path.join(root, "outside");
  const archiveDir = path.join(repo, "docs", "progress", "archive");
  try {
    fs.mkdirSync(path.dirname(archiveDir), { recursive: true });
    fs.mkdirSync(outside, { recursive: true });
    fs.symlinkSync(outside, archiveDir, process.platform === "win32" ? "junction" : "dir");
    assert.equal(fs.lstatSync(archiveDir).isSymbolicLink(), true, "fixture archive dir must be a symlink/junction");
    const content = "# TODO\n\n## Done\n\n" + Array.from({ length: 12 }, (_, i) => `- [x] done item ${i} ${"r".repeat(50)}`).join("\n") + "\n";
    writeFile(repo, "TODO.md", content);
    const options = { repoRoot: repo, filePath: "TODO.md", maxBytes: 300, watermarkBytes: 150, date: "2026-12-16" };
    assert.throws(
      () => planLivingDocArchive(options),
      (err) => err && err.code === "ARCHIVE_UNSAFE_PATH",
      "dry-run plan must fail closed on symlink/junction archive dirs",
    );
    assert.throws(
      () => archiveLivingDoc({ ...options, apply: true }),
      (err) => err && err.code === "ARCHIVE_UNSAFE_PATH",
      "apply must fail closed on symlink/junction archive dirs",
    );
    assert.deepEqual(fs.readdirSync(outside), [], "zero files may be written outside the repository");
    assert.equal(fs.readFileSync(path.join(repo, "TODO.md"), "utf8"), content, "active living doc must stay untouched");
  } finally {
    try {
      fs.rmSync(archiveDir, { recursive: false, force: true });
    } catch {}
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 R2 P1-5: model resolver ignores poisoned GIT_DIR, normalizes camelCase thoughtLevel, and accepts .gitignore globs", () => {
  const root = tempDir("v139-r2-p1-5-");
  const previousGitDir = process.env.GIT_DIR;
  try {
    const poisoned = path.join(root, "poisoned");
    fs.mkdirSync(poisoned, { recursive: true });
    writeFile(poisoned, ".gitignore", `${LOCAL_CONFIG_FILENAME}\n`);
    writeJson(poisoned, LOCAL_CONFIG_FILENAME, { tiers: { orchestrator: "poison/poison#variant=high" } });
    assert.equal(runGit(poisoned, ["init", "-q"]).status, 0);
    assert.equal(runGit(poisoned, ["add", "-f", LOCAL_CONFIG_FILENAME]).status, 0);

    const clean = path.join(root, "clean");
    fs.mkdirSync(clean, { recursive: true });
    writeFile(clean, ".gitignore", `${LOCAL_CONFIG_FILENAME}\n`);
    writeFile(clean, "README.md", "# clean\n");
    assert.equal(runGit(clean, ["init", "-q"]).status, 0);
    assert.equal(runGit(clean, ["add", ".gitignore", "README.md"]).status, 0);
    process.env.GIT_DIR = path.join(poisoned, ".git");
    const privacy = checkLocalConfigPrivacy({ repoRoot: clean });
    assert.equal(privacy.status, "pass", privacy.message);
    assert.equal(privacy.code, "LOCAL_CONFIG_PRIVATE");
    assert.equal(privacy.tracked, false);
    if (previousGitDir === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = previousGitDir;

    const modelRepo = path.join(root, "model-repo");
    fs.mkdirSync(modelRepo, { recursive: true });
    writeJson(modelRepo, LOCAL_CONFIG_FILENAME, {
      tiers: {
        orchestrator: { instanceId: "ag", model: "neon", options: { thoughtLevel: "xhigh" } },
      },
    });
    const modelOpts = {
      repoRoot: modelRepo,
      tier: "orchestrator",
      localConfigPath: path.join(modelRepo, LOCAL_CONFIG_FILENAME),
      globalConfigPath: path.join(root, "missing-global.json"),
      t3SettingsPath: path.join(root, "missing-t3.json"),
      env: {},
      homedir: root,
    };
    const resolved = resolveModelTier(modelOpts);
    assert.equal(resolved.ok, true, resolved.message || JSON.stringify(resolved));
    const verified = verifyModelDispatch({ ...modelOpts, actual: "ag/neon#xhigh" });
    assert.equal(verified.ok, true, JSON.stringify(verified.reasons || verified));
    assert.equal(verified.code, MODEL_CODES.MATCH);

    const globRepo = path.join(root, "glob-repo");
    fs.mkdirSync(globRepo, { recursive: true });
    writeFile(globRepo, ".gitignore", "*.local.json\n");
    writeFile(globRepo, "README.md", "# glob\n");
    writeJson(globRepo, LOCAL_CONFIG_FILENAME, { tiers: {} });
    assert.equal(runGit(globRepo, ["init", "-q"]).status, 0);
    assert.equal(runGit(globRepo, ["add", ".gitignore", "README.md"]).status, 0);
    const globPrivacy = checkLocalConfigPrivacy({ repoRoot: globRepo });
    assert.equal(globPrivacy.status, "pass", globPrivacy.message);
    assert.equal(globPrivacy.code, "LOCAL_CONFIG_PRIVATE");
    assert.equal(globPrivacy.exists, true);
    assert.equal(globPrivacy.ignored, true);
    assert.equal(globPrivacy.gitignoreHasEntry, false);
    assert.equal(globPrivacy.status === "warn", false, "valid .gitignore glob must not emit warnings");
  } finally {
    if (previousGitDir === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = previousGitDir;
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 R2 P1-6/P1-7: unified guide documents working repo-local doctor --strict command and skills sync --source outside checkouts", () => {
  const doc = readRepoFile("docs/how-to/unified-t3-mcp-and-skills.md");
  assert.equal(doc.includes("`node scripts/agent/overwatch.mjs doctor --repo <repo> --strict`"), true);
  assert.equal(doc.includes("`agent-overwatch doctor --repo <repo> --strict`"), false, "guide must not document unsupported --strict on agent-overwatch doctor");
  assert.equal(doc.includes("behaves the same inside an onboarded repository"), false, "guide must not claim repo-local skills sync works without --source outside checkouts");
  assert.equal(doc.includes("installed package's bundled `harness/skills/`"), true);
  assert.equal(doc.includes("node scripts/agent/overwatch.mjs skills sync --source <path-to-agent-overwatch>/harness/skills --apply"), true);
  assert.equal(doc.includes("requires `--source` outside an `agent-overwatch` checkout"), true);

  const root = tempDir("v139-r2-p1-6-");
  try {
    const repo = path.join(root, "adopted-repo");
    fs.mkdirSync(repo, { recursive: true });
    initRepo({ targetDir: repo, cockpit: "t3", withDocs: false, withTests: false });
    const gitInit = runGit(repo, ["init", "-q"]);
    assert.equal(gitInit.status, 0, gitInit.stderr);
    const runner = path.join(repo, "scripts", "agent", "overwatch.mjs");
    assert.equal(fs.existsSync(runner), true, "initRepo must scaffold scripts/agent/overwatch.mjs");
    const doctor = runNode([runner, "doctor", "--repo", repo, "--redact-paths", "--strict", "--json"], { cwd: repo });
    assert.equal(doctor.status, 0, `repo-local doctor --strict must work cleanly:\n${doctor.stdout}\n${doctor.stderr}`);
    const doctorPayload = JSON.parse(doctor.stdout);
    const dupCheck = doctorPayload.checks.find((check) => check.name === "duplicate-skill-dirs");
    assert.ok(dupCheck, "doctor must expose duplicate-skill-dirs check");
    assert.equal(dupCheck.status, "PASS");

    const skillsTarget = path.join(root, "synced-skills");
    const noSource = runNode([runner, "skills", "sync", "--dir", skillsTarget, "--json"], { cwd: repo });
    assert.notEqual(noSource.status, 0, "repo-local skills sync without --source must fail outside an agent-overwatch checkout");
    assert.match(`${noSource.stdout}\n${noSource.stderr}`, /SKILLS_SOURCE_MISSING/);
    assert.equal(fs.existsSync(skillsTarget), false);
    const withSource = runNode([
      runner,
      "skills",
      "sync",
      "--dir",
      skillsTarget,
      "--source",
      path.join(REPO_ROOT, "harness", "skills"),
      "--json",
    ], { cwd: repo });
    assert.equal(withSource.status, 0, `${withSource.stdout}\n${withSource.stderr}`);
    assert.equal(fs.existsSync(skillsTarget), false, "default dry-run must write zero files");
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.9 R2 P2-1: skill specs allow i.e./e.g. descriptions, AGENTS.md hygiene skips fenced blocks and respects negation, and aligned magic/version regexes catch single tags", () => {
  const root = tempDir("v139-r2-p2-1-");
  try {
    const repo = path.join(root, "repo");
    writeFile(
      repo,
      ".agents/skills/ie-skill/SKILL.md",
      "---\nname: ie-skill\ndescription: Use when validating edge paths, i.e. fallback states, e.g. missing files.\n---\n# IE skill\n",
    );
    const ieSpecs = auditSkillSpecs(repo, { strict: true });
    assert.equal(ieSpecs.ok, true, JSON.stringify(ieSpecs.findings));
    assert.equal(ieSpecs.findings.length, 0);

    writeFile(
      repo,
      ".agents/skills/run-single/SKILL.md",
      "---\nname: run-single\ndescription: Use when checking single run positional magic.\n---\n# Run single\nRun 3 only here.\n",
    );
    writeFile(
      repo,
      ".agents/skills/workflow-tag/SKILL.md",
      "---\nname: workflow-tag\ndescription: Use when checking workflow zero-padded labels.\n---\n# Workflow tag\nFollow Workflow 04 exactly.\n",
    );
    writeFile(
      repo,
      ".agents/skills/version-tag/SKILL.md",
      "---\nname: version-tag\ndescription: Use when checking version gate tags.\n---\n# Version tag\nUse v1.3.7 checks for release gating.\n",
    );
    const magicSpecs = auditSkillSpecs(repo, { strict: true });
    assert.equal(magicSpecs.findings.some((finding) => finding.file === ".agents/skills/run-single/SKILL.md" && finding.rule === "positional-magic"), true);
    assert.equal(magicSpecs.findings.some((finding) => finding.file === ".agents/skills/workflow-tag/SKILL.md" && finding.rule === "positional-magic"), true);
    assert.equal(magicSpecs.findings.some((finding) => finding.file === ".agents/skills/version-tag/SKILL.md" && finding.rule === "version-gate"), true);

    const agentsClean = [
      "# Rules",
      "```md",
      "Rotate at 1.5-3h or 90-180 min instead of 150 min (2.5h).",
      "Use the 7-scenario matrix; run inbox-watchdog --wait.",
      "## Thin-Coordinator",
      "```",
      "Rotate at 150 min (2.5h) and use the 11-scenario recovery matrix.",
      "<!-- overwatch:managed:end -->",
      "## Project-Specific Rules",
      "- Keep notes short.",
      "",
    ].join("\n");
    writeFile(repo, "AGENTS.md", agentsClean);
    const fencedHygiene = auditAgentsMdHygiene(repo, { cockpit: "t3", strict: true });
    assert.equal(fencedHygiene.ok, true, JSON.stringify(fencedHygiene.findings));
    assert.equal(fencedHygiene.findings.length, 0, "fenced code blocks must be skipped by AGENTS.md hygiene");

    const agentsNegated = [
      "# Rules",
      "Never rotate at 1.5-3h; 150 min (2.5h) replaces 90-180 min.",
      "Deprecated 7-scenario matrix is replaced by 11-scenario; do not use 7-scenario guidance.",
      "<!-- overwatch:managed:end -->",
      "## Project-Specific Rules",
      "- Keep notes short.",
      "",
    ].join("\n");
    writeFile(repo, "AGENTS.md", agentsNegated);
    const negatedHygiene = auditAgentsMdHygiene(repo, { cockpit: "t3", strict: true });
    assert.equal(negatedHygiene.findings.some((finding) => finding.kind === "rotation-cutoff" || finding.kind === "recovery-matrix"), false, JSON.stringify(negatedHygiene.findings));

    const agentsStale = [
      "# Rules",
      "Rotate at 1.5-3h or 90-180 min; use 7-scenario matrix.",
      "<!-- overwatch:managed:end -->",
      "## Project-Specific Rules",
      "- Keep notes short.",
      "",
    ].join("\n");
    writeFile(repo, "AGENTS.md", agentsStale);
    const staleHygiene = auditAgentsMdHygiene(repo, { cockpit: "t3", strict: true });
    assert.equal(staleHygiene.findings.filter((finding) => finding.kind === "rotation-cutoff").length, 2);
    assert.equal(staleHygiene.findings.filter((finding) => finding.kind === "recovery-matrix").length, 1);
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});

test("v1.3.10 Slice 1: cron tier env override, explicit local mapping, bulk fallback, and fail-closed validation", () => {
  const root = tempDir("v1310-cron-tier-");
  try {
    const repo = path.join(root, "repo");
    fs.mkdirSync(repo, { recursive: true });
    const localPath = path.join(repo, LOCAL_CONFIG_FILENAME);
    const globalPath = path.join(root, "global.json");
    const t3Path = path.join(root, "settings.json");
    writeJson(root, "settings.json", {
      defaultModelSelection: { instanceId: "prov-default", model: "heavy", options: { thought_level: "xhigh" } },
      fallbackModelSelection: { instanceId: "prov-fast", model: "bulk-fast", options: { variant: "low" } },
    });
    const baseOpts = {
      repoRoot: repo,
      projectId: "p1",
      localConfigPath: localPath,
      globalConfigPath: globalPath,
      t3SettingsPath: t3Path,
      env: {},
      homedir: root,
    };
    writeJson(repo, LOCAL_CONFIG_FILENAME, {
      tiers: {
        cron: "prov-cron/cron-model#variant=medium",
        bulk: "prov-bulk/bulk-model#variant=low",
      },
    });
    const localCron = resolveModelTier({ ...baseOpts, tier: "cron" });
    assert.equal(localCron.ok, true, localCron.error);
    assert.equal(localCron.source, "repo-local");
    assert.deepEqual(localCron.modelSelection, { instanceId: "prov-cron", model: "cron-model", options: { variant: "medium" } });

    const envRun = runNode(
      [OVERWATCH_BIN, "models", "--repo", repo, "--tier", "cron", "--local-config", localPath, "--global-config", globalPath, "--t3-settings", t3Path, "--json"],
      { env: { ...process.env, OVERWATCH_MODEL_CRON: "prov-env/env-cron#variant=low" } },
    );
    assert.equal(envRun.status, 0, envRun.stderr || envRun.stdout);
    const envJson = JSON.parse(envRun.stdout);
    assert.equal(envJson.code, "MODEL_TIER_RESOLVED");
    assert.equal(envJson.source, "env");
    assert.deepEqual(envJson.modelSelection, { instanceId: "prov-env", model: "env-cron", options: { variant: "low" } });

    const badEnv = resolveModelTier({ ...baseOpts, tier: "cron", env: { OVERWATCH_MODEL_CRON: "not-a-valid-spec" } });
    assert.equal(badEnv.ok, false);
    assert.equal(badEnv.code, "MODEL_TIER_UNRESOLVED");
    assert.match(badEnv.error, /OVERWATCH_MODEL_CRON/);

    writeJson(repo, LOCAL_CONFIG_FILENAME, { tiers: { bulk: "prov-bulk/bulk-model#variant=low" } });
    const localFallback = resolveModelTier({ ...baseOpts, tier: "cron" });
    assert.equal(localFallback.ok, true, localFallback.error);
    assert.equal(localFallback.source, "repo-local");
    assert.deepEqual(localFallback.modelSelection, { instanceId: "prov-bulk", model: "bulk-model", options: { variant: "low" } });

    fs.rmSync(localPath, { force: true });
    fs.rmSync(globalPath, { force: true });
    const t3Fallback = resolveModelTier({ ...baseOpts, tier: "cron" });
    assert.equal(t3Fallback.ok, true, t3Fallback.error);
    assert.equal(t3Fallback.source, "t3-settings");
    assert.deepEqual(t3Fallback.modelSelection, { instanceId: "prov-fast", model: "bulk-fast", options: { variant: "low" } });
    assert.notEqual(t3Fallback.modelSelection.options.thought_level, "xhigh");

    const bulkWithCronEnv = resolveModelTier({ ...baseOpts, tier: "bulk", env: { OVERWATCH_MODEL_CRON: "prov-env/env-cron" } });
    assert.equal(bulkWithCronEnv.ok, true, bulkWithCronEnv.error);
    assert.deepEqual(bulkWithCronEnv.modelSelection, { instanceId: "prov-fast", model: "bulk-fast", options: { variant: "low" } }, "OVERWATCH_MODEL_CRON must not override other tiers");
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});
