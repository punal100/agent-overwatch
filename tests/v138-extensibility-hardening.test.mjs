// v1.3.8 Slice 1: declarative extensibility hardening (config validation, privacy
// ignore/allow rules, configurable requirement paths, audit.customChecks hooks, and
// nested unknown-key diagnostics). Zero runtime dependencies.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_HARNESS_CONFIG,
  HarnessConfigError,
  loadHarnessConfig,
  sha256File,
  validateHarnessConfig,
} from "../harness/tools/harness-config.mjs";
import {
  compileIgnorePathRegexes,
  scanTrackedFilesForPrivacy,
  scanTrackedFilesForPrivacyAsync,
} from "../harness/tools/privacy-scan.mjs";
import {
  auditDiataxis,
  auditDocs,
  auditDocsAsync,
  auditLivingDocs,
  auditRequirementBlocks,
  runCustomAuditChecks,
} from "../harness/tools/audit-guard.mjs";
import { nextPromptId, recordPrompt } from "../harness/tools/record-prompt.mjs";
import { queryRequirements } from "../harness/tools/query-reqs.mjs";
import { detectUnknownConfigKeys } from "../harness/tools/control-plane.mjs";
import {
  adoptRepo,
  computeManifestClean,
  formatLifecycleResult,
  initRepo,
  summarizeUpstreamShaParity,
  upgradeRepo,
} from "../installer/install.mjs";
import { buildPromptPointer, collectWakeup, formatWakeup, generatePrompt, runAudit, VALID_PROMPT_KINDS } from "../harness/tools/overwatch.mjs";
import {
  SYNC_RECEIPT_SCHEMA_VERSION,
  LOCAL_SYNC_RECEIPT_REL,
  buildDedupeCheckArgs,
  isReadOnlyDedupeArgs,
  assertReadOnlyDedupeArgs,
  parseDedupeOutput,
  buildSyncReceipt,
  normalizeSyncReceipt,
  inspectLocalSyncReceipt,
  writeLocalSyncReceipt,
  readLocalSyncReceipt,
  migrateLocalSyncReceipt,
  parseSyncArgs,
  runSync,
} from "../harness/tools/drive-code-sync.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const AGENT_OVERWATCH_BIN = path.join(REPO_ROOT, "bin", "agent-overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(root, rel, text) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text, "utf8");
  return full;
}

function writeConfig(root, value) {
  return writeFile(root, ".agent-harness.json", typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`);
}

function runGit(cwd, args) {
  execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true });
}

function initTempGitRepo(prefix) {
  const repo = makeTempDir(prefix);
  runGit(repo, ["init", "-q"]);
  runGit(repo, ["config", "user.email", "test@example.com"]);
  runGit(repo, ["config", "user.name", "Extensibility Test"]);
  writeFile(repo, "README.md", "# Fixture repository\n");
  runGit(repo, ["add", "-A"]);
  runGit(repo, ["commit", "-qm", "chore: fixture"]);
  return repo;
}

function commitAll(repo, message = "test: update fixture") {
  runGit(repo, ["add", "-A"]);
  runGit(repo, ["commit", "-qm", message]);
}

function cloneDefaultConfig() {
  return structuredClone(DEFAULT_HARNESS_CONFIG);
}

function assertInvalidConfig(patch, pattern, label) {
  assert.throws(
    () => validateHarnessConfig({ ...cloneDefaultConfig(), ...patch }),
    (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG" && pattern.test(err.message),
    label || `invalid config patch must fail closed: ${JSON.stringify(patch)}`,
  );
}

test("v1.3.8 config defaults, fail-closed validation, deep merge, example parity, and installer merge preservation", () => {
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.privacy, { allowRules: [], ignorePathRegexes: [] });
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.audit, {
    customChecks: [],
    maxAgentsMdBytes: 6144,
    maxLivingDocBytes: 15360,
    livingDocs: ["TODO.md", "GOAL.md", "docs/progress/TODO.md", "docs/progress/GOAL.md"],
    maxSkillLines: 150,
    maxSkillBytes: 6144,
    promptHygiene: {
      enabled: true,
      foreignProjectTerms: [],
      maxNegativeConstraintRatio: 0.35,
      maxNegativeLines: 12,
      maxInlinePromptChars: 1800,
    },
    defaultOnWiring: {
      enabled: true,
      include: ["harness/tools", "installer", "bin", "scripts"],
      exclude: ["**/*.test.mjs"],
      allowPatterns: [],
    },
  });
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.requirements, {
    operatorWordsPath: "docs/reference/requirements/operator-words.md",
    archiveDir: "docs/reference/requirements/operator-words-archive",
    requirementDir: "docs/reference/requirements",
    goalPromptsPath: "docs/reference/requirements/operator-words-archive/goal-prompts.md",
    ignorePathRegexes: [
      "(?:^|/)operator-words\\.md$",
      "(?:^|/)operator-words-archive(?:[/.]|$)",
    ],
  });
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.privacyAllow, []);
  validateHarnessConfig(cloneDefaultConfig());

  const invalidCases = [
    [{ privacy: null }, /privacy must be a JSON object/],
    [{ privacy: [] }, /privacy must be a JSON object/],
    [{ privacy: { allowRules: [{}], ignorePathRegexes: [] } }, /privacy\.allowRules\[0\] must specify/],
    [{ privacy: { allowRules: [{ pattern: "[unclosed" }], ignorePathRegexes: [] } }, /privacy\.allowRules\[0\]\.pattern is invalid regex/],
    [{ privacy: { allowRules: ["re:[unclosed"], ignorePathRegexes: [] } }, /privacy\.allowRules\[0\] has invalid regex/],
    [{ privacy: { allowRules: [{}], ignorePathRegexes: [] } }, /privacy\.allowRules\[0\]/],
    [{ privacy: { allowRules: [], ignorePathRegexes: "not-array" } }, /privacy\.ignorePathRegexes must be an array/],
    [{ privacy: { allowRules: [], ignorePathRegexes: [""] } }, /privacy\.ignorePathRegexes\[0\] must be a non-empty string/],
    [{ privacy: { allowRules: [], ignorePathRegexes: ["[unclosed"] } }, /privacy\.ignorePathRegexes\[0\] is an invalid regex/],
    [{ audit: null }, /audit must be a JSON object/],
    [{ audit: { customChecks: "not-array" } }, /audit\.customChecks must be an array/],
    [{ audit: { customChecks: [{ name: "a", command: "node" }, { name: "a", command: "node" }] } }, /audit\.customChecks contains duplicate name "a"/],
    [{ audit: { customChecks: [{ name: "", command: "node" }] } }, /audit\.customChecks\[0\]\.name must be a non-empty string/],
    [{ audit: { customChecks: [{ name: "a", command: "" }] } }, /audit\.customChecks\[0\]\.command must be a non-empty string/],
    [{ audit: { customChecks: [{ name: "a", command: "node", args: ["ok", 2] }] } }, /audit\.customChecks\[0\]\.args must be an array of strings/],
    [{ audit: { customChecks: [{ name: "a", command: "node", cwd: "../outside" }] } }, /audit\.customChecks\[0\]\.cwd must stay inside the repository/],
    [{ audit: { customChecks: [{ name: "a", command: "node", cwd: "docs/../../escape" }] } }, /audit\.customChecks\[0\]\.cwd must stay inside the repository/],
    [{ audit: { customChecks: [{ name: "a", command: "node", timeoutMs: 0 }] } }, /audit\.customChecks\[0\]\.timeoutMs must be a positive integer/],
    [{ audit: { customChecks: [{ name: "a", command: "node", timeoutMs: 1.5 }] } }, /audit\.customChecks\[0\]\.timeoutMs must be a positive integer/],
    [{ audit: { customChecks: [{ name: "a", command: "node", maxBuffer: 0 }] } }, /audit\.customChecks\[0\]\.maxBuffer must be an integer between 1 and 268435456/],
    [{ audit: { customChecks: [{ name: "a", command: "node", maxBuffer: 268435457 }] } }, /audit\.customChecks\[0\]\.maxBuffer must be an integer between 1 and 268435456/],
    [{ audit: { customChecks: [{ name: "a", command: "node", required: "yes" }] } }, /audit\.customChecks\[0\]\.required must be a boolean/],
    [{ audit: { customChecks: [{ name: "a", command: "node", enabled: 1 }] } }, /audit\.customChecks\[0\]\.enabled must be a boolean/],
    [{ requirements: null }, /requirements must be a JSON object/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, operatorWordsPath: "" } }, /requirements\.operatorWordsPath must be a non-empty repo-relative path/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, operatorWordsPath: "../escape.md" } }, /requirements\.operatorWordsPath must be a safe repo-relative path/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, operatorWordsPath: ["C:", "abs", "words.md"].join("/") } }, /requirements\.operatorWordsPath must be a safe repo-relative path/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, archiveDir: "/abs/archive" } }, /requirements\.archiveDir must be a safe repo-relative path/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, requirementDir: "docs/\u0001bad" } }, /requirements\.requirementDir must be a safe repo-relative path/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, goalPromptsPath: "docs/\0goal.md" } }, /requirements\.goalPromptsPath must be a safe repo-relative path/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, goalPromptsPath: " docs/goal.md " } }, /requirements\.goalPromptsPath must be a non-empty repo-relative path/],
    [{ requirements: { ...DEFAULT_HARNESS_CONFIG.requirements, ignorePathRegexes: ["[unclosed"] } }, /requirements\.ignorePathRegexes\[0\] is an invalid regex/],
    [{ verifyHooks: [{ name: "dup", command: "node" }, { name: "dup", command: "node" }] }, /verifyHooks contains duplicate name "dup"/],
    [{ verifyHooks: [{ name: "inf", command: "node", maxBuffer: Infinity }] }, /verifyHooks\[0\]\.maxBuffer must be an integer between 1 and 268435456/],
  ];
  for (const [patch, pattern] of invalidCases) assertInvalidConfig(patch, pattern);

  const example = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", ".agent-harness.example.json"), "utf8"));
  assert.deepEqual(example.privacy, DEFAULT_HARNESS_CONFIG.privacy);
  assert.deepEqual(example.audit, DEFAULT_HARNESS_CONFIG.audit);
  assert.deepEqual(example.requirements, DEFAULT_HARNESS_CONFIG.requirements);
  validateHarnessConfig({ ...cloneDefaultConfig(), ...example });

  const repo = makeTempDir("overwatch-v138-config-");
  try {
    writeConfig(repo, {
      cockpit: "generic",
      privacy: { allowRules: ["tests/**"] },
      audit: { customChecks: [{ name: "smoke", command: "node", args: ["-e", "process.exit(0)"] }] },
      requirements: {
        operatorWordsPath: "docs/req/custom-words.md",
        archiveDir: "docs/req/archive",
        requirementDir: "docs/req",
      },
    });
    writeFile(repo, "docs/req/custom-words.md", "# Custom words\n");
    writeFile(repo, "docs/req/extra.md", "# Extra\n");
    writeFile(repo, "docs/req/archive/goal-prompts.md", "# Goals\n");
    const loaded = loadHarnessConfig(repo);
    assert.deepEqual(loaded.privacy.allowRules, ["tests/**"]);
    assert.deepEqual(loaded.privacy.ignorePathRegexes, [], "partial privacy config must preserve default ignorePathRegexes");
    assert.equal(loaded.audit.customChecks.length, 1);
    assert.equal(loaded.requirements.operatorWordsPath, "docs/req/custom-words.md");
    assert.equal(loaded.requirements.archiveDir, "docs/req/archive");
    assert.equal(loaded.requirements.requirementDir, "docs/req");
    assert.equal(loaded.requirements.goalPromptsPath, DEFAULT_HARNESS_CONFIG.requirements.goalPromptsPath);
    assert.deepEqual(loaded.requirements.ignorePathRegexes, DEFAULT_HARNESS_CONFIG.requirements.ignorePathRegexes);
    for (const rel of ["docs/req/custom-words.md", "docs/req/extra.md", "docs/req/archive/goal-prompts.md"]) {
      assert.equal(loaded.standingPureDocs.includes(rel), true, `autoInclude must add configured requirement doc ${rel}`);
    }
    assert.deepEqual(DEFAULT_HARNESS_CONFIG.privacy.allowRules, [], "loadHarnessConfig must never mutate defaults");
    assert.deepEqual(DEFAULT_HARNESS_CONFIG.requirements.ignorePathRegexes, DEFAULT_HARNESS_CONFIG.requirements.ignorePathRegexes);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }

  const adoptRepoDir = initTempGitRepo("overwatch-v138-adopt-");
  try {
    const partial = {
      cockpit: "generic",
      privacy: { allowRules: ["tests/**"] },
      audit: { customChecks: [{ name: "smoke", command: "node", args: ["-e", "process.exit(0)"] }] },
      requirements: {
        operatorWordsPath: "docs/req/custom-words.md",
        archiveDir: "docs/req/archive",
        requirementDir: "docs/req",
        ignorePathRegexes: ["(?:^|/)custom-words\\.md$"],
      },
    };
    writeConfig(adoptRepoDir, partial);
    commitAll(adoptRepoDir, "test: add partial extensibility config");
    adoptRepo({ targetDir: adoptRepoDir, apply: true, withDocs: false, withTests: false, cockpit: "generic" });
    const persisted = JSON.parse(fs.readFileSync(path.join(adoptRepoDir, ".agent-harness.json"), "utf8"));
    assert.deepEqual(persisted.privacy, partial.privacy);
    assert.deepEqual(persisted.audit, partial.audit);
    assert.deepEqual(persisted.requirements, partial.requirements);
    const persistedLoaded = loadHarnessConfig(adoptRepoDir);
    assert.equal(persistedLoaded.requirements.operatorWordsPath, "docs/req/custom-words.md");
    assert.equal(persistedLoaded.audit.customChecks.length, 1);
    assert.equal(persistedLoaded.audit.maxLivingDocBytes, DEFAULT_HARNESS_CONFIG.audit.maxLivingDocBytes, "installer merge must preserve default living-doc byte cap");
    assert.deepEqual(persistedLoaded.audit.livingDocs, DEFAULT_HARNESS_CONFIG.audit.livingDocs, "installer merge must preserve default living-doc paths");

    writeConfig(adoptRepoDir, { cockpit: "generic", privacy: { allowRules: [{}], ignorePathRegexes: [] } });
    assert.throws(
      () => adoptRepo({ targetDir: adoptRepoDir, dryRun: true, cockpit: "generic" }),
      (err) => err instanceof HarnessConfigError && /privacy\.allowRules\[0\]/.test(err.message),
    );
  } finally {
    fs.rmSync(adoptRepoDir, RM_OPTS);
  }
});

test("v1.3.8 privacy ignorePathRegexes, combined allowRules, sync/async parity, and auditDocs wiring", async () => {
  const compiled = compileIgnorePathRegexes([
    "^Docs/Secret/",
    new RegExp("FOO\\.TXT$", "g"),
    "nested/Bar",
  ]);
  assert.equal(compiled.length, 3);
  assert.equal(compiled.some((re) => re.test("docs/secret/file.md")), true, "string regex must be case-insensitive");
  assert.equal(compiled.some((re) => re.test("nested/foo.txt")), true, "RegExp input must be case-insensitive and stateless");
  assert.equal(compiled.some((re) => re.test("nested/bar/baz.md")), true);
  assert.equal(compiled.some((re) => re.test("docs/public/file.md")), false);
  assert.throws(() => compileIgnorePathRegexes(["[unclosed"]));
  assert.throws(() => compileIgnorePathRegexes([42]), TypeError);
  assert.throws(() => compileIgnorePathRegexes("not-an-array"), TypeError);

  const repo = initTempGitRepo("overwatch-v138-privacy-");
  try {
    const mountA = ["Z:", "SyntheticMount", "alpha"].join("/");
    const mountB = ["Y:", "SyntheticMount", "beta"].join("/");
    const realLeak = ["C:", "Users", "RealPerson", "secret-app", "notes.md"].join("/");
    const token = "ghp_" + "a".repeat(36);
    writeConfig(repo, {
      cockpit: "generic",
      privacyAllow: [
        { file: "tests/allowed-a.md", pattern: mountA, kinds: ["personal-windows-path"], reason: "legacy fixture" },
      ],
      privacy: {
        allowRules: [
          { file: "tests/allowed-b.md", pattern: mountB, kinds: ["personal-windows-path"], reason: "declarative fixture" },
          { file: "tests/secret.md", pattern: token, kinds: ["github-token"], reason: "must never waive hard kind" },
        ],
        ignorePathRegexes: ["^ignored/area/"],
      },
    });
    writeFile(repo, "tests/allowed-a.md", `export const a = "${mountA}/file.dat";\n`);
    writeFile(repo, "tests/allowed-b.md", `export const b = "${mountB}/file.dat";\n`);
    writeFile(repo, "tests/secret.md", `export const token = "${token}";\n`);
    writeFile(repo, "Ignored/Area/skip.md", `export const hidden = "${realLeak}";\n`);
    writeFile(repo, "leaks/real.md", `export const visible = "${realLeak}";\n`);
    writeFile(repo, "docs/guide.md", "# Guide\n\nClean prose.\n");
    commitAll(repo, "test: privacy config fixture");

    const syncRes = scanTrackedFilesForPrivacy(repo, { trackedOnly: true });
    assert.equal(syncRes.filesIgnored, 1, "case-insensitive ignorePathRegexes must skip the ignored file");
    assert.equal(syncRes.findings.some((f) => f.file === "Ignored/Area/skip.md"), false);
    assert.equal(syncRes.findings.some((f) => f.file === "tests/allowed-a.md"), false, "legacy privacyAllow rule must still apply");
    assert.equal(syncRes.findings.some((f) => f.file === "tests/allowed-b.md"), false, "privacy.allowRules must be merged");
    assert.equal(syncRes.findings.some((f) => f.file === "leaks/real.md" && f.kind === "personal-windows-path"), true);
    assert.equal(
      syncRes.findings.some((f) => f.file === "tests/secret.md" && f.kind === "github-token"),
      true,
      "hard zero-tolerance kinds must remain unwaivable via privacy.allowRules",
    );

    for (const concurrency of [undefined, 1, 4]) {
      const opts = concurrency === undefined ? { trackedOnly: true } : { trackedOnly: true, concurrency };
      const asyncRes = await scanTrackedFilesForPrivacyAsync(repo, opts);
      assert.deepEqual(
        { ...asyncRes, durationMs: 0 },
        { ...syncRes, durationMs: 0 },
        `sync/async privacy parity with ignorePathRegexes and concurrency=${String(concurrency)}`,
      );
    }

    const truncatedSync = scanTrackedFilesForPrivacy(repo, { trackedOnly: true, maxFindings: 1 });
    const truncatedAsync = await scanTrackedFilesForPrivacyAsync(repo, { trackedOnly: true, maxFindings: 1 });
    assert.equal(truncatedSync.truncated, true);
    assert.deepEqual(
      { ...truncatedAsync, durationMs: 0 },
      { ...truncatedSync, durationMs: 0 },
      "truncated sync/async scans must keep exact counts including filesIgnored",
    );

    const explicitAllow = scanTrackedFilesForPrivacy(repo, { trackedOnly: true, privacyAllow: [] });
    assert.equal(explicitAllow.filesIgnored, 1, "explicit privacyAllow must still honor config ignorePathRegexes when null");
    assert.equal(explicitAllow.findings.some((f) => f.file === "tests/allowed-b.md"), true, "explicit privacyAllow overrides combined config rules");
    const explicitIgnore = scanTrackedFilesForPrivacy(repo, { trackedOnly: true, ignorePathRegexes: [] });
    assert.equal(explicitIgnore.filesIgnored, 0);
    assert.equal(explicitIgnore.findings.some((f) => f.file === "Ignored/Area/skip.md"), true, "explicit ignorePathRegexes=[] scans ignored files");

    const explicitBothSync = scanTrackedFilesForPrivacy(repo, { trackedOnly: true, privacyAllow: [], ignorePathRegexes: ["^LEAKS/"] });
    const explicitBothAsync = await scanTrackedFilesForPrivacyAsync(repo, { trackedOnly: true, privacyAllow: [], ignorePathRegexes: ["^LEAKS/"] });
    assert.equal(explicitBothSync.filesIgnored, 1);
    assert.equal(explicitBothSync.findings.some((f) => f.file === "leaks/real.md"), false);
    assert.deepEqual({ ...explicitBothAsync, durationMs: 0 }, { ...explicitBothSync, durationMs: 0 });

    const docsSync = auditDocs(repo);
    assert.equal(docsSync.privacy.filesIgnored, 1);
    assert.equal(docsSync.leaks.some((line) => line.includes("Ignored/Area/skip.md")), false);
    assert.equal(docsSync.leaks.some((line) => line.includes("tests/allowed-b.md")), false);
    assert.equal(docsSync.leaks.some((line) => line.includes("tests/secret.md")), true);
    const docsAsync = await auditDocsAsync(repo);
    assert.equal(docsAsync.privacy.filesIgnored, docsSync.privacy.filesIgnored);
    assert.deepEqual(docsAsync.privacy.findings, docsSync.privacy.findings);
    assert.deepEqual(docsAsync.leaks, docsSync.leaks);
    assert.deepEqual(docsAsync.aiPackets, docsSync.aiPackets);
    assert.deepEqual(docsAsync.brokenLinks, docsSync.brokenLinks);

    writeConfig(repo, { privacy: { allowRules: [], ignorePathRegexes: ["[unclosed"] } });
    assert.throws(
      () => loadHarnessConfig(repo),
      (err) => err instanceof HarnessConfigError && /privacy\.ignorePathRegexes\[0\] is an invalid regex/.test(err.message),
    );
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 configurable requirement/archive paths work end-to-end and invalid paths fail closed", async () => {
  const repo = initTempGitRepo("overwatch-v138-reqpaths-");
  try {
    const reqConfig = {
      cockpit: "generic",
      diataxisEnforce: false,
      maxOperatorWordsBytes: 240,
      requirements: {
        operatorWordsPath: "docs/req/custom-words.md",
        archiveDir: "docs/archive/operator-archive",
        requirementDir: "docs/req",
        goalPromptsPath: "docs/archive/operator-archive/goals.md",
        ignorePathRegexes: ["(?:^|/)custom-words\\.md$"],
      },
    };
    writeConfig(repo, reqConfig);
    const largeWords = [
      "# Custom operator words",
      "",
      "CustomNeedle rank-one directive with enough prose to exceed the tiny active cap.",
      "x".repeat(320),
      "| x | BLOCKED |",
      "",
    ].join("\n");
    writeFile(repo, "docs/req/custom-words.md", largeWords);
    writeFile(repo, "docs/req/notes.md", "# Notes\n\n- [PARTIAL] CustomNeedle requierment shard\n");
    writeFile(repo, "docs/archive/operator-archive/old.md", "### Old archived directive\n\nCustomNeedle archived text BLOCKED\n");
    writeFile(repo, "docs/archive/operator-archive/goals.md", [
      "### GP-01",
      "",
      "[SYSTEM]",
      "From: AI",
      "To: worker",
      "packet_id: abc",
      "STATUS: DONE",
      "next_action: rotate",
      "```json",
      "{\"packet\":\"x\"}",
      "```",
      "",
    ].join("\n"));
    commitAll(repo, "test: custom requirement paths fixture");

    const cfg = loadHarnessConfig(repo);
    const reqAudit = auditRequirementBlocks(repo, {
      cfg: { ...cfg, requirementBlockAudit: { ...cfg.requirementBlockAudit, scanPaths: ["docs"] } },
    });
    assert.equal(reqAudit.filesScanned, 1, "configured operatorWordsPath and archiveDir must be skipped automatically");
    assert.equal(reqAudit.findings.length, 1);
    assert.equal(reqAudit.findings[0].file, "docs/req/notes.md");
    assert.equal(reqAudit.findings[0].marker, "PARTIAL");

    const hitsNoArchive = queryRequirements(["CustomNeedle"], { repoRoot: repo });
    assert.equal(hitsNoArchive[0].rank, 1);
    assert.equal(hitsNoArchive[0].file, "docs/req/custom-words.md");
    assert.equal(hitsNoArchive.some((hit) => hit.rank === 2 && hit.file === "docs/req/notes.md"), true);
    assert.equal(hitsNoArchive.some((hit) => hit.file.startsWith("docs/archive/")), false);
    assert.equal(hitsNoArchive.some((hit) => hit.file === "docs/req/custom-words.md" && hit.rank !== 1), false);
    const hitsArchive = queryRequirements(["CustomNeedle"], { repoRoot: repo, includeArchive: true });
    assert.equal(hitsArchive.some((hit) => hit.rank === 6 && hit.file === "docs/archive/operator-archive/old.md"), true);
    assert.equal(hitsArchive.some((hit) => hit.file === "docs/reference/requirements/operator-words.md"), false);

    const docs = auditDocs(repo);
    assert.equal(docs.owExists, true, "auditDocs must size the configured operatorWordsPath");
    assert.equal(docs.owSize, Buffer.byteLength(largeWords, "utf8"));
    assert.equal(docs.owUnder15KB, false);
    assert.equal(docs.brokenLinks.length, 0);
    assert.equal(docs.aiPackets.some((packet) => packet.file === "docs/archive/operator-archive/goals.md"), true, "AI packet scan must include configured archiveDir");
    const docsAsync = await auditDocsAsync(repo);
    assert.equal(docsAsync.owSize, docs.owSize);
    assert.deepEqual(docsAsync.aiPackets, docs.aiPackets);
    assert.deepEqual(docsAsync.brokenLinks, docs.brokenLinks);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }

  const recordRepo = initTempGitRepo("overwatch-v138-requiords-");
  try {
    const customReqConfig = {
      cockpit: "generic",
      archiveHysteresisBytes: 1000,
      archiveWatermarkBytes: 300,
      requirements: {
        operatorWordsPath: "docs/req/custom-words.md",
        archiveDir: "docs/archive/operator-archive",
        requirementDir: "docs/req",
        goalPromptsPath: "docs/archive/operator-archive/goals.md",
      },
    };
    writeConfig(recordRepo, customReqConfig);
    const scaffold = [
      "# Operator words - verbatim (active)",
      "",
      "## Archive shards",
      "",
      "| Shard | Scope | Authority |",
      "| --- | --- | --- |",
      "",
      "---",
      "",
      "## Active Directives",
      "",
    ].join("\n");
    writeFile(recordRepo, "docs/req/custom-words.md", scaffold);

    const dryRun = recordPrompt({ kind: "operator", text: "Dry run custom path directive.", repoRoot: recordRepo, dryRun: true });
    assert.equal(dryRun.status, "recorded");
    assert.equal(dryRun.file, "docs/req/custom-words.md");
    assert.equal(fs.readFileSync(path.join(recordRepo, "docs/req/custom-words.md"), "utf8").includes("Dry run custom path directive."), false);
    assert.equal(fs.existsSync(path.join(recordRepo, "docs/reference/requirements/operator-words.md")), false);

    const first = recordPrompt({ kind: "operator", text: "CustomPathNeedle verbatim directive", repoRoot: recordRepo });
    assert.equal(first.status, "recorded");
    assert.equal(first.id, "P01");
    assert.equal(first.file, "docs/req/custom-words.md");
    assert.equal(fs.existsSync(path.join(recordRepo, "docs/reference/requirements/operator-words.md")), false);
    assert.equal(nextPromptId("operator", recordRepo), "P02");

    const second = recordPrompt({
      kind: "operator",
      text: "Second CustomPathNeedle directive " + "z".repeat(900),
      repoRoot: recordRepo,
      maxBytes: 3000,
    });
    assert.equal(second.status, "recorded");
    assert.equal(second.id, "P02");
    assert.equal(second.archived, 1);
    assert.equal(second.shard.startsWith("docs/archive/operator-archive/archived-operator-prompts-"), true);
    const shardName = path.posix.basename(second.shard);
    const customWordsText = fs.readFileSync(path.join(recordRepo, "docs/req/custom-words.md"), "utf8");
    const nestedLink = `../archive/operator-archive/${shardName}`;
    assert.equal(customWordsText.includes(`| [\`${shardName}\`](${nestedLink}) |`), true, "index row must use a valid relative link to nested archiveDir");
    const shardPath = path.join(recordRepo, ...second.shard.split("/"));
    assert.equal(fs.existsSync(shardPath), true);
    const shardText = fs.readFileSync(shardPath, "utf8");
    assert.equal(shardText.includes("CustomPathNeedle verbatim directive"), true, "archived prompt must stay verbatim");
    assert.equal(shardText.includes("[`../../req/custom-words.md`](../../req/custom-words.md)"), true, "shard header must link back to configured operatorWordsPath");

    const goal = recordPrompt({ kind: "goal", text: "/goal Ship configured paths", repoRoot: recordRepo });
    assert.equal(goal.status, "recorded");
    assert.equal(goal.id, "GP-01");
    assert.equal(goal.file, "docs/archive/operator-archive/goals.md");
    const goalsText = fs.readFileSync(path.join(recordRepo, "docs/archive/operator-archive/goals.md"), "utf8");
    assert.equal(goalsText.includes("[`../../req/custom-words.md`](../../req/custom-words.md)"), true);
    const updatedWords = fs.readFileSync(path.join(recordRepo, "docs/req/custom-words.md"), "utf8");
    assert.equal(updatedWords.includes(`| [\`goals.md\`](../archive/operator-archive/goals.md) |`), true);
    assert.equal(nextPromptId("goal", recordRepo), "GP-02");
    const recordDocs = auditDocs(recordRepo, { checkDiataxis: false });
    assert.equal(recordDocs.brokenLinks.length, 0, `custom archive links must resolve: ${recordDocs.brokenLinks.join("; ")}`);
  } finally {
    fs.rmSync(recordRepo, RM_OPTS);
  }

  const diataxisRepo = makeTempDir("overwatch-v138-diataxis-");
  try {
    writeConfig(diataxisRepo, {
      cockpit: "generic",
      diataxisEnforce: true,
      requirements: { requirementDir: "docs/reference/custom-reqs" },
    });
    writeFile(diataxisRepo, "docs/README.md", [
      "# Docs",
      "",
      "[Tutorial](tutorials/intro.md)",
      "[How](how-to/guide.md)",
      "[Reference](reference/api.md)",
      "[Explanation](explanation/why.md)",
      "",
    ].join("\n"));
    writeFile(diataxisRepo, "docs/tutorials/intro.md", "# Intro\n\n1. Run the command.\n");
    writeFile(diataxisRepo, "docs/how-to/guide.md", "# Guide\n\n- Step one.\n");
    writeFile(diataxisRepo, "docs/reference/api.md", "# API\n\nReference text.\n");
    writeFile(diataxisRepo, "docs/explanation/why.md", "# Why\n\nThis explanation provides enough conceptual prose to describe the design rationale clearly for readers.\n\nAnother paragraph explains trade-offs and constraints in sufficient detail for verification.\n\nA final paragraph covers alternatives and why they were not selected here.\n");
    writeFile(diataxisRepo, "docs/reference/custom-reqs/words.md", "# Custom requirement words\n\nVerbatim directive text.\n");
    const customCfg = loadHarnessConfig(diataxisRepo);
    const customDiataxis = auditDiataxis(diataxisRepo, { cfg: customCfg });
    assert.equal(customDiataxis.ok, true, `custom requirementDir must be exempted: ${customDiataxis.errors.join("; ")}`);
    const defaultDiataxis = auditDiataxis(diataxisRepo, { cfg: { ...cloneDefaultConfig(), diataxisEnforce: true } });
    assert.equal(defaultDiataxis.ok, false);
    assert.equal(defaultDiataxis.errors.some((line) => line.includes("reference/custom-reqs/words.md")), true);
  } finally {
    fs.rmSync(diataxisRepo, RM_OPTS);
  }

  const invalidRepo = makeTempDir("overwatch-v138-invalid-req-");
  try {
    for (const [key, value] of [
      ["operatorWordsPath", "../escape-words.md"],
      ["archiveDir", "/abs/archive"],
      ["requirementDir", "docs/\u0001bad"],
      ["goalPromptsPath", "docs/\0bad.md"],
    ]) {
      writeConfig(invalidRepo, { requirements: { [key]: value } });
      assert.throws(
        () => loadHarnessConfig(invalidRepo),
        (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG" && new RegExp(`requirements\\.${key}`).test(err.message),
        `invalid requirements.${key} must fail closed`,
      );
    }
  } finally {
    fs.rmSync(invalidRepo, RM_OPTS);
  }
});

test("v1.3.8 audit.customChecks runner and runInvariantStage wiring cover pass/fail/optional/disabled/env/cwd/truncation", async () => {
  const repo = initTempGitRepo("overwatch-v138-custom-");
  const outside = makeTempDir("overwatch-v138-outside-");
  try {
    writeFile(repo, "scripts/pass.cjs", "console.log('pass output'); process.exit(0);\n");
    writeFile(repo, "scripts/fail.cjs", "console.error('req failure detail SECRET_OUTPUT'); process.exit(3);\n");
    writeFile(repo, "scripts/optional.cjs", "console.error('optional detail'); process.exit(4);\n");
    writeFile(repo, "scripts/disabled.cjs", "require('fs').writeFileSync('disabled-ran.txt', 'ran'); process.exit(0);\n");
    writeFile(repo, "scripts/env.cjs", "console.log('env=' + (process.env.NODE_TEST_CONTEXT ? 'leaked' : 'clean')); process.exit(0);\n");
    writeFile(repo, "scripts/verbose.cjs", "console.log('v'.repeat(5000)); process.exit(0);\n");
    writeFile(outside, "escape.cjs", "require('fs').writeFileSync('escaped-ran.txt', 'ran'); process.exit(0);\n");

    const passingConfig = {
      cockpit: "generic",
      diataxisEnforce: false,
      requirementBlockAudit: { enabled: false, failOnFindings: false, scanPaths: [], markers: ["BLOCKED"] },
      audit: {
        customChecks: [
          { name: "req-pass", command: "node", args: ["scripts/pass.cjs"], cwd: ".", timeoutMs: 5000, maxBuffer: 1024 * 1024, required: true, enabled: true },
          { name: "opt-fail", command: "node", args: ["scripts/optional.cjs"], required: false },
          { name: "off-skip", command: "node", args: ["scripts/disabled.cjs"], enabled: false },
          { name: "env-clean", command: "node", args: ["env.cjs"], cwd: "scripts" },
          { name: "verbose", command: "node", args: ["scripts/verbose.cjs"], maxBuffer: 1024 * 1024, required: false },
        ],
      },
    };
    writeConfig(repo, passingConfig);
    commitAll(repo, "test: custom audit checks fixture");

    const direct = runCustomAuditChecks(repo, { cfg: loadHarnessConfig(repo) });
    assert.equal(direct.enabled, true);
    assert.equal(direct.ok, true, "optional failure is advisory WARN when strict is false");
    assert.equal(typeof direct.durationMs, "number");
    assert.deepEqual(direct.checks.map((check) => check.name), ["req-pass", "opt-fail", "off-skip", "env-clean", "verbose"]);
    assert.deepEqual(direct.checks.map((check) => check.status), ["PASS", "WARN", "SKIP", "PASS", "PASS"]);
    assert.equal(direct.checks[0].exitCode, 0);
    assert.equal(direct.checks[0].cwd, ".");
    assert.equal(direct.checks[0].output, "pass output");
    assert.equal(direct.checks[1].exitCode, 4);
    assert.equal(direct.checks[1].required, false);
    assert.equal(direct.checks[1].output, "optional detail");
    assert.equal(direct.checks[2].enabled, false);
    assert.equal(fs.existsSync(path.join(repo, "disabled-ran.txt")), false, "enabled:false checks must never spawn");
    assert.equal(direct.checks[3].output, "env=clean", "NODE_TEST_CONTEXT must be stripped from child env");
    assert.equal(direct.checks[4].output.length <= 4020, true, "check output must be bounded");
    assert.equal(direct.checks[4].output.endsWith("...[truncated]"), true);
    assert.deepEqual(direct.findings, ["audit-custom-check: opt-fail failed (exit 4)"]);

    const strictDirect = runCustomAuditChecks(repo, { cfg: loadHarnessConfig(repo), strict: true });
    assert.equal(strictDirect.ok, false);
    assert.equal(strictDirect.checks.find((check) => check.name === "opt-fail").status, "FAIL");

    const emptyDirect = runCustomAuditChecks(repo, { cfg: { ...loadHarnessConfig(repo), audit: { customChecks: [] } } });
    assert.equal(emptyDirect.enabled, false);
    assert.equal(emptyDirect.ok, true);
    assert.deepEqual(emptyDirect.checks, []);
    assert.deepEqual(emptyDirect.findings, []);

    const advisory = await runAudit({ repo, stage: "invariants" });
    assert.equal(advisory.ok, true, JSON.stringify(advisory));
    const advisoryInv = advisory.stages.find((stage) => stage.id === "invariants");
    assert.equal(advisoryInv.status, "WARN");
    assert.equal(advisoryInv.metrics.customChecks, 5);
    assert.equal(advisoryInv.metrics.customCheckWarnings, 1);
    assert.equal(advisoryInv.metrics.customCheckFailures, 0);
    assert.match(advisoryInv.detail, /customChecks=5/);
    assert.equal(advisoryInv.requirementBlocks.enabled, false);
    assert.equal(advisoryInv.customChecks.enabled, true);
    assert.ok(advisoryInv.findings.some((line) => line.startsWith("audit-custom-check: opt-fail")));

    const strictAdvisory = await runAudit({ repo, stage: "invariants", strict: true });
    assert.equal(strictAdvisory.ok, false);
    const strictInv = strictAdvisory.stages.find((stage) => stage.id === "invariants");
    assert.equal(strictInv.status, "FAIL");
    assert.equal(strictInv.metrics.customCheckFailures, 1);
    assert.ok(strictInv.findings.some((line) => line.startsWith("audit-custom-check: opt-fail")));

    const strictCli = spawnSync(process.execPath, [OVERWATCH_BIN, "audit", "--repo", repo, "--stage", "invariants", "--strict", "--json"], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(strictCli.status, 1, `${strictCli.stdout}\n${strictCli.stderr}`);
    const strictCliPayload = JSON.parse(strictCli.stdout);
    assert.equal(strictCliPayload.ok, false);
    assert.equal(strictCliPayload.stages.find((stage) => stage.id === "invariants").status, "FAIL");
    const nonStrictCli = spawnSync(process.execPath, [OVERWATCH_BIN, "audit", "--repo", repo, "--stage", "invariants", "--json"], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(nonStrictCli.status, 0, `${nonStrictCli.stdout}\n${nonStrictCli.stderr}`);
    assert.equal(JSON.parse(nonStrictCli.stdout).ok, true);

    writeConfig(repo, {
      ...passingConfig,
      audit: {
        customChecks: [
          { name: "req-fail", command: "node", args: ["scripts/fail.cjs"], required: true },
          { name: "off-skip", command: "node", args: ["scripts/disabled.cjs"], enabled: false },
        ],
      },
    });
    const requiredFail = await runAudit({ repo, stage: "invariants" });
    assert.equal(requiredFail.ok, false);
    const requiredInv = requiredFail.stages.find((stage) => stage.id === "invariants");
    assert.equal(requiredInv.status, "FAIL");
    assert.equal(requiredInv.metrics.customCheckFailures, 1);
    const requiredFinding = requiredInv.findings.find((line) => line.startsWith("audit-custom-check: req-fail"));
    assert.equal(requiredFinding, "audit-custom-check: req-fail failed (exit 3)");
    assert.equal(requiredInv.findings.join("\n").includes("SECRET_OUTPUT"), false, "findings must not include child output snippets");
    assert.equal(requiredInv.customChecks.checks[0].output.includes("SECRET_OUTPUT"), true, "bounded output belongs in check result only");

    const requiredStrict = await runAudit({ repo, stage: "invariants", strict: true });
    assert.equal(requiredStrict.ok, false);
    const requiredAll = await runAudit({ repo, stage: "all", strict: true });
    assert.equal(requiredAll.ok, false);
    assert.equal(requiredAll.stages.find((stage) => stage.id === "invariants").status, "FAIL");
    const allCli = spawnSync(process.execPath, [OVERWATCH_BIN, "audit", "--repo", repo, "--stage", "all", "--strict", "--json"], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(allCli.status, 1, `${allCli.stdout}\n${allCli.stderr}`);
    const allPayload = JSON.parse(allCli.stdout);
    assert.equal(allPayload.stages.find((stage) => stage.id === "invariants").status, "FAIL");
    const invCli = spawnSync(process.execPath, [OVERWATCH_BIN, "audit", "--repo", repo, "--stage", "invariants", "--strict", "--json"], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(invCli.status, 1, `${invCli.stdout}\n${invCli.stderr}`);

    const traversal = runCustomAuditChecks(repo, {
      cfg: {
        audit: {
          customChecks: [
            { name: "traversal", command: "node", args: ["scripts/pass.cjs"], cwd: "../outside" },
            { name: "absolute", command: "node", args: ["scripts/pass.cjs"], cwd: outside },
            { name: "missing", command: "node", args: ["scripts/pass.cjs"], cwd: "does-not-exist" },
          ],
        },
      },
    });
    assert.equal(traversal.ok, false);
    assert.equal(traversal.checks[0].status, "FAIL");
    assert.equal(traversal.checks[0].errorCode, "CWD_ESCAPE");
    assert.equal(traversal.checks[1].errorCode, "UNSAFE_CWD");
    assert.equal(traversal.checks[2].status, "FAIL");
    assert.equal(traversal.checks[2].errorCode, "ENOENT");
    assert.equal(traversal.findings.some((line) => line.includes("audit-custom-check: traversal failed (cwd escapes repository root)")), true);

    let linkCreated = false;
    try {
      fs.symlinkSync(outside, path.join(repo, "linked-out"), process.platform === "win32" ? "junction" : "dir");
      linkCreated = true;
    } catch {}
    if (linkCreated) {
      const escapeCheck = runCustomAuditChecks(repo, {
        cfg: {
          audit: {
            customChecks: [{ name: "symlink-escape", command: "node", args: ["escape.cjs"], cwd: "linked-out" }],
          },
        },
      });
      assert.equal(escapeCheck.ok, false);
      assert.equal(escapeCheck.checks[0].status, "FAIL");
      assert.equal(escapeCheck.checks[0].errorCode, "CWD_SYMLINK_ESCAPE");
      assert.equal(fs.existsSync(path.join(outside, "escaped-ran.txt")), false, "symlink-escaped cwd check must never execute");
    }

    writeConfig(repo, {
      cockpit: "generic",
      diataxisEnforce: false,
      requirementBlockAudit: { enabled: false, failOnFindings: false, scanPaths: [], markers: ["BLOCKED"] },
      audit: { customChecks: [{ name: "typo-check", command: "node", args: ["-v"], comand: "typo" }] },
    });
    const typoWarn = await runAudit({ repo, stage: "invariants" });
    assert.equal(typoWarn.ok, true);
    const typoInv = typoWarn.stages.find((stage) => stage.id === "invariants");
    assert.equal(typoInv.status, "WARN");
    assert.ok(typoInv.findings.some((line) => line.includes('unknown key "audit.customChecks[0].comand"') && line.includes('did you mean "command"')));
    const typoStrict = await runAudit({ repo, stage: "invariants", strict: true });
    assert.equal(typoStrict.ok, false);
    assert.equal(typoStrict.stages.find((stage) => stage.id === "invariants").status, "FAIL");
  } finally {
    fs.rmSync(repo, RM_OPTS);
    fs.rmSync(outside, RM_OPTS);
  }
});

test("v1.3.8 unknown-key catalog detects nested audit.customChecks and privacy/requirements typos with suggestions", () => {
  assert.deepEqual(detectUnknownConfigKeys(cloneDefaultConfig()), { ok: true, unknownKeys: [] });
  const rawConfig = {
    ...cloneDefaultConfig(),
    privacy: { allowRules: [], ignorePathRegexes: [], allowRule: [] },
    audit: { customChecks: [{ name: "lint", command: "node", args: ["-v"], cwd: ".", comand: "typo" }] },
    requirements: { operatorWordsPath: "docs/req/words.md", operatorWordPath: "typo" },
  };
  const result = detectUnknownConfigKeys(rawConfig);
  assert.equal(result.ok, false);
  const byPath = Object.fromEntries(result.unknownKeys.map((entry) => [entry.path, entry]));
  assert.equal(byPath["audit.customChecks[0].comand"]?.key, "comand");
  assert.equal(byPath["audit.customChecks[0].comand"]?.suggestion, "command");
  assert.ok(byPath["privacy.allowRule"], "nested privacy typo must be reported");
  assert.ok(byPath["requirements.operatorWordPath"], "nested requirements typo must be reported");
  assert.equal(result.unknownKeys.some((entry) => entry.path.startsWith("audit.customChecks[0].name")), false);
  assert.equal(result.unknownKeys.some((entry) => entry.path === "requirements.ignorePathRegexes"), false);
});

test("v1.3.8 R2 B2: nested privacy.allowRules[] typos fail unknown-key detection, doctor --strict, and audit invariants --strict", () => {
  const detected = detectUnknownConfigKeys({ privacy: { allowRules: [{ file: "a.md", patern: "x" }] } });
  assert.equal(detected.ok, false);
  const typo = detected.unknownKeys.find((entry) => entry.path === "privacy.allowRules[0].patern");
  assert.ok(typo, `expected privacy.allowRules[0].patern in ${JSON.stringify(detected.unknownKeys)}`);
  assert.equal(typo.key, "patern");
  assert.equal(typo.suggestion, "pattern");

  const repo = initTempGitRepo("overwatch-v138-allowrules-typo-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const cfgPath = path.join(repo, ".agent-harness.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfg.privacy = { allowRules: [{ file: "a.md", patern: "x" }], ignorePathRegexes: [] };
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    commitAll(repo, "test: seed nested privacy.allowRules typo");

    const doctor = spawnSync(
      process.execPath,
      [OVERWATCH_BIN, "doctor", "--repo", repo, "--redact-paths", "--strict", "--min-free-gib", "0.01", "--json"],
      { encoding: "utf8", windowsHide: true, timeout: 120000 },
    );
    assert.equal(doctor.status, 1, `${doctor.stdout}\n${doctor.stderr}`);
    const doctorPayload = JSON.parse(doctor.stdout);
    const configCheck = doctorPayload.checks.find((check) => check.name === "config-keys");
    assert.ok(configCheck, "doctor must emit config-keys check");
    assert.equal(configCheck.status, "FAIL");
    assert.equal(configCheck.detail.includes("privacy.allowRules[0].patern"), true, configCheck.detail);
    assert.equal(configCheck.detail.includes('did you mean "pattern"'), true, configCheck.detail);

    const audit = spawnSync(
      process.execPath,
      [OVERWATCH_BIN, "audit", "--repo", repo, "--stage", "invariants", "--strict", "--json"],
      { encoding: "utf8", windowsHide: true, timeout: 120000 },
    );
    assert.equal(audit.status, 1, `${audit.stdout}\n${audit.stderr}`);
    const auditPayload = JSON.parse(audit.stdout);
    const invariants = auditPayload.stages.find((stage) => stage.id === "invariants");
    assert.ok(invariants, "audit must emit invariants stage");
    assert.equal(invariants.status, "FAIL");
    assert.equal(invariants.metrics.unknownConfigKeys, 1);
    assert.equal(
      invariants.findings.includes('config-keys: unknown key "privacy.allowRules[0].patern" (did you mean "pattern"?)'),
      true,
      JSON.stringify(invariants.findings),
    );
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 seeded property: ignorePathRegexes, privacy.allowRules, and custom hook validation (80 iterations)", () => {
  let seed = 0x5eed1234;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pick = (items) => items[Math.floor(rnd() * items.length)];
  const tokens = ["Alpha", "beta", "Gamma", "delta", "Epsilon", "zeta"];
  for (let trial = 0; trial < 80; trial++) {
    const token = `${pick(tokens)}${trial}Tok`;
    const lowerToken = token.toLowerCase();
    const marker = pick(["folder", "nested/folder", "docs/file"]);
    let samplePath;
    let pattern;
    let negativePath;
    if (marker === "folder") {
      samplePath = `${token}/area/file.md`;
      negativePath = `other${trial}/area/file.md`;
      pattern = `^${lowerToken}/`;
    } else if (marker === "nested/folder") {
      samplePath = `root/${token}/file.txt`;
      negativePath = `root/other${trial}/file.txt`;
      pattern = `/${lowerToken}/`;
    } else {
      samplePath = `root/${token}.md`;
      negativePath = `root/other${trial}.txt`;
      pattern = `${lowerToken}\\.md$`;
    }
    const regexes = compileIgnorePathRegexes([pattern, new RegExp(pattern.toUpperCase())]);
    assert.equal(regexes.some((re) => re.test(samplePath)), true, `trial ${trial}: pattern ${pattern} must match ${samplePath}`);
    assert.equal(regexes.some((re) => re.test(negativePath)), false, `trial ${trial}: pattern ${pattern} must not match ${negativePath}`);
    const direct = compileIgnorePathRegexes([pattern]);
    assert.equal(direct[0].test(samplePath), direct[0].test(samplePath), `trial ${trial}: compiled regex must be stateless`);

    const validAllowRule = trial % 2 === 0
      ? `tests/fixtures-${trial}/**`
      : { file: `tests/fixture-${trial}.mjs`, pattern: `Synthetic${trial}Token`, kinds: ["personal-windows-path"], reason: "seeded fixture" };
    validateHarnessConfig({ ...cloneDefaultConfig(), privacy: { allowRules: [validAllowRule], ignorePathRegexes: [pattern] } });

    const invalidAllowCases = [
      [{}, /privacy\.allowRules\[0\] must specify/],
      [{ file: "", pattern: "" }, /privacy\.allowRules\[0\] must specify/],
      [{ pattern: `${token}[unclosed` }, /privacy\.allowRules\[0\]\.pattern is invalid regex/],
      ["re:[unclosed", /privacy\.allowRules\[0\] has invalid regex/],
      [17, /privacy\.allowRules\[0\] must be a string or object/],
    ];
    const [badAllow, badAllowRe] = pick(invalidAllowCases);
    assertInvalidConfig({ privacy: { allowRules: [badAllow], ignorePathRegexes: [] } }, badAllowRe, `trial ${trial}: invalid privacy.allowRules must fail closed`);

    const checkCount = 1 + Math.floor(rnd() * 3);
    const entries = [];
    for (let i = 0; i < checkCount; i++) {
      const entry = {
        name: `check-${trial}-${i}`,
        command: pick(["node", "npm", "custom-tool"]),
        args: [pick(["-v", "-e", "process.exit(0)", `--flag=${trial}`])],
        cwd: pick([".", "scripts", "docs/nested"]),
      };
      if (rnd() < 0.7) entry.timeoutMs = 1 + Math.floor(rnd() * 10000);
      if (rnd() < 0.7) entry.maxBuffer = 1 + Math.floor(rnd() * 268435455);
      if (rnd() < 0.5) entry.required = rnd() < 0.5;
      if (rnd() < 0.5) entry.enabled = rnd() < 0.5;
      entries.push(entry);
    }
    validateHarnessConfig({ ...cloneDefaultConfig(), audit: { customChecks: entries } });

    const mutated = entries.map((entry) => ({ ...entry }));
    const mutation = pick(["duplicate", "empty-name", "empty-command", "bad-args", "bad-cwd", "bad-timeout", "bad-buffer", "bad-required", "bad-enabled"]);
    let expectedRe = /audit\.customChecks\[/;
    if (mutation === "duplicate") {
      if (mutated.length < 2) mutated.push({ ...mutated[0] });
      mutated[1].name = mutated[0].name;
      expectedRe = /audit\.customChecks contains duplicate name/;
    } else if (mutation === "empty-name") {
      mutated[0].name = pick(["", "   "]);
      expectedRe = /audit\.customChecks\[0\]\.name/;
    } else if (mutation === "empty-command") {
      mutated[0].command = pick(["", "   "]);
      expectedRe = /audit\.customChecks\[0\]\.command/;
    } else if (mutation === "bad-args") {
      mutated[0].args = [123];
      expectedRe = /audit\.customChecks\[0\]\.args/;
    } else if (mutation === "bad-cwd") {
      mutated[0].cwd = pick(["../outside", "/abs/path", "docs/../../escape"]);
      expectedRe = /audit\.customChecks\[0\]\.cwd/;
    } else if (mutation === "bad-timeout") {
      mutated[0].timeoutMs = pick([0, -1, 1.5, "100"]);
      expectedRe = /audit\.customChecks\[0\]\.timeoutMs/;
    } else if (mutation === "bad-buffer") {
      mutated[0].maxBuffer = pick([0, -5, 268435457, 1.5]);
      expectedRe = /audit\.customChecks\[0\]\.maxBuffer/;
    } else if (mutation === "bad-required") {
      mutated[0].required = pick(["yes", 1, null]);
      expectedRe = /audit\.customChecks\[0\]\.required/;
    } else {
      mutated[0].enabled = pick(["no", 0, null]);
      expectedRe = /audit\.customChecks\[0\]\.enabled/;
    }
    assertInvalidConfig({ audit: { customChecks: mutated } }, expectedRe, `trial ${trial}: mutation ${mutation} must fail closed`);
  }
});

const REQUIREMENT_TEST_MARKERS = ["BLOCKED", "PARTIAL", "STUB", "DEFERRED", "SUBSTITUTED"];

function auditRequirementText(text, { markers = REQUIREMENT_TEST_MARKERS } = {}) {
  const repo = makeTempDir("overwatch-v138-reqparse-");
  try {
    const rel = "docs/progress/TODO.md";
    writeFile(repo, rel, text.endsWith("\n") ? text : `${text}\n`);
    const cfg = {
      requirementBlockAudit: {
        enabled: true,
        failOnFindings: false,
        scanPaths: [rel],
        markers,
      },
    };
    return auditRequirementBlocks(repo, { cfg });
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
}

function requirementFindingsByLine(result) {
  const byLine = new Map();
  for (const finding of result.findings) {
    if (!byLine.has(finding.line)) byLine.set(finding.line, new Set());
    byLine.get(finding.line).add(finding.marker);
  }
  return byLine;
}

test("v1.3.8 requirementBlockAudit keeps v1.3.3 fixture detections and skips prose, negations, and code", () => {
  const lines = [
    "# TODO",
    "",
    "| Requirement | Status |",
    "| --- | --- |",
    "| Auth flow | BLOCKED |",
    "- [PARTIAL] telemetry",
    "Status: DEFERRED",
    "**STUB** placeholder",
    "TODO: SUBSTITUTED proxy",
    "BLOCKED: awaiting operator sign-off",
    "",
    "No deferred requirements remain.",
    "zero stubs are allowed",
    "0 Blocked items",
    "anti-substitution guard is active",
    "",
    "```",
    "| ignored | BLOCKED |",
    "Status: DEFERRED",
    "```",
    "",
    "Inline `| BLOCKED |` span stays clean",
    "PARTIAL prose without a label stays clean",
    "",
    "__BLOCKED__ item",
    "Status: __STUB__",
    "__SUBSTITUTED__ backend",
    "my_blocked_var stays clean",
    "my_stub_value stays clean",
    "prefix_substituted_suffix stays clean",
    "__blocked_lower__ stays clean",
    "**Status:** BLOCKED",
    "**Status**: PARTIAL",
    "__Status:__ STUB",
    "__Status__: DEFERRED",
  ].join("\n");
  const result = auditRequirementText(lines);
  assert.equal(result.enabled, true);
  assert.equal(result.failOnFindings, false);
  assert.equal(result.ok, true);
  assert.equal(result.filesScanned, 1);
  assert.deepEqual(Object.keys(result).sort(), ["durationMs", "enabled", "failOnFindings", "filesScanned", "findings", "ok"]);
  const byLine = requirementFindingsByLine(result);
  const expected = new Map([
    [5, ["BLOCKED"]],
    [6, ["PARTIAL"]],
    [7, ["DEFERRED"]],
    [8, ["STUB"]],
    [9, ["SUBSTITUTED"]],
    [10, ["BLOCKED"]],
    [25, ["BLOCKED"]],
    [26, ["STUB"]],
    [27, ["SUBSTITUTED"]],
    [32, ["BLOCKED"]],
    [33, ["PARTIAL"]],
    [34, ["STUB"]],
    [35, ["DEFERRED"]],
  ]);
  assert.equal(result.findings.length, 13, JSON.stringify(result.findings, null, 2));
  for (const [line, markers] of expected) {
    assert.deepEqual([...byLine.get(line)].sort(), [...markers].sort(), `line ${line}: ${lines.split("\n")[line - 1]}`);
  }
  for (const cleanLine of [12, 13, 14, 15, 18, 19, 22, 23, 28, 29, 30, 31]) {
    assert.equal(byLine.has(cleanLine), false, `line ${cleanLine} must stay clean: ${lines.split("\n")[cleanLine - 1]}`);
  }
  for (const finding of result.findings) {
    assert.equal(REQUIREMENT_TEST_MARKERS.includes(finding.marker), true);
    assert.equal(finding.marker, finding.marker.toUpperCase(), "findings must report configured marker case");
    assert.equal(typeof finding.snippet, "string");
    assert.equal(finding.file, "docs/progress/TODO.md");
  }
});

test("v1.3.8 requirementBlockAudit parses structured status fields/badges and rejects prose false positives", () => {
  const lines = [
    "Status: DEFERRED",
    "- **Status:** BLOCKED",
    "* **Status**: PARTIAL",
    "+ __Status__: DEFERRED",
    "> Status: __STUB__",
    "## TODO: SUBSTITUTED",
    "__Status:__ STUB",
    "status: partial",
    "result = blocked",
    "Requirement Status: deferred",
    "Req Status: blocked",
    "progress: partial",
    "verdict: substituted",
    "state: stub",
    "phase: deferred",
    "gate: blocked",
    "requirement: partial",
    "req: blocked",
    "  status: blocked",
    "Status: DEFERRED and [PARTIAL]",
    "**Status:** BLOCKED [BLOCKED]",
    "- [PARTIAL] [PARTIAL] telemetry",
    "**Status:** not blocked",
    "Status: No DEFERRED",
    "Status: **No** BLOCKED",
    "Status: **PARTIAL**",
    "Status: __SUBSTITUTED__",
    "Status: [STUB]",
    "**Status**: **DEFERRED**",
    "## Status: partial",
    "> - **Progress:** partial",
    "__Status__ = blocked",
    "Status: partial results remain",
    "[PARTIAL] telemetry",
    "![PARTIAL] image label",
    "**PARTIAL:** badge",
    "**STUB** placeholder",
    "__BLOCKED__ item",
    "__SUBSTITUTED__ backend",
    "BLOCKED: awaiting operator sign-off",
    "> **DEFERRED** item",
    "## __STUB__ heading",
    "* **PARTIAL**: spaced",
    "See [PARTIAL] anywhere and ![BLOCKED](https://example.com/x.png)",
    "No [PARTIAL] marker",
    "zero [BLOCKED] badges",
    "ordinary partial: text",
    "blocked: lowercase prose",
    "The **partial** results were published.",
    "The **PARTIAL** results were published.",
    "This is a **stub** proxy and a **blocked** route.",
    "A __deferred__ item and __substituted__ backend are described.",
    "The status of partial results is unknown.",
    "Please note the status: this work is partial and may be blocked.",
    "regular https://example.com/docs/partial?status=blocked now",
    "[partial](https://example.com/partial)",
    "![partial](https://example.com/partial.png)",
    "ordinary partial prose mentions partial blocked stub deferred substituted",
    "In use `Status: PARTIAL` and `[BLOCKED]` remain clean",
    "[partial] lowercase bracket badge stays clean",
    "prefix **BLOCKED** suffix",
    "prefix __STUB__ suffix",
    "Statuses: partial notes are not a status field",
    "The result = partial is not a field mid-sentence",
    "text with __blocked_lower__, my_blocked_var, and my__blocked__var stays clean",
  ];
  const result = auditRequirementText(lines.join("\n"));
  const byLine = requirementFindingsByLine(result);
  const expected = new Map([
    [1, ["DEFERRED"]],
    [2, ["BLOCKED"]],
    [3, ["PARTIAL"]],
    [4, ["DEFERRED"]],
    [5, ["STUB"]],
    [6, ["SUBSTITUTED"]],
    [7, ["STUB"]],
    [8, ["PARTIAL"]],
    [9, ["BLOCKED"]],
    [10, ["DEFERRED"]],
    [11, ["BLOCKED"]],
    [12, ["PARTIAL"]],
    [13, ["SUBSTITUTED"]],
    [14, ["STUB"]],
    [15, ["DEFERRED"]],
    [16, ["BLOCKED"]],
    [17, ["PARTIAL"]],
    [18, ["BLOCKED"]],
    [19, ["BLOCKED"]],
    [20, ["DEFERRED", "PARTIAL"]],
    [21, ["BLOCKED"]],
    [22, ["PARTIAL"]],
    [26, ["PARTIAL"]],
    [27, ["SUBSTITUTED"]],
    [28, ["STUB"]],
    [29, ["DEFERRED"]],
    [30, ["PARTIAL"]],
    [31, ["PARTIAL"]],
    [32, ["BLOCKED"]],
    [33, ["PARTIAL"]],
    [34, ["PARTIAL"]],
    [35, ["PARTIAL"]],
    [36, ["PARTIAL"]],
    [37, ["STUB"]],
    [38, ["BLOCKED"]],
    [39, ["SUBSTITUTED"]],
    [40, ["BLOCKED"]],
    [41, ["DEFERRED"]],
    [42, ["STUB"]],
    [43, ["PARTIAL"]],
    [44, ["PARTIAL", "BLOCKED"]],
  ]);
  for (const [line, markers] of expected) {
    assert.deepEqual([...byLine.get(line)].sort(), [...markers].sort(), `line ${line} must flag ${markers.join(",")}: ${lines[line - 1]}`);
  }
  for (const cleanLine of [23, 24, 25, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66]) {
    assert.equal(byLine.has(cleanLine), false, `line ${cleanLine} must stay clean: ${lines[cleanLine - 1]}`);
  }
  for (const finding of result.findings) {
    assert.equal(finding.marker, finding.marker.toUpperCase(), "lowercase matched text must report the configured marker");
  }
  assert.equal(result.findings.filter((finding) => finding.line === 20).length, 2, "multiple markers on one line are each reported once");
  assert.equal(result.findings.filter((finding) => finding.line === 21).length, 1, "duplicate field/bracket hits dedupe per line/marker");
  assert.equal(result.findings.filter((finding) => finding.line === 22).length, 1, "duplicate bracket hits dedupe per line/marker");
});

test("v1.3.8 requirementBlockAudit parses markdown tables with status columns and exact marker cells", () => {
  const lines = [
    "| Requirement | Status |",
    "| --- | --- |",
    "| Auth flow | BLOCKED |",
    "| Cache | partial |",
    "| Queue | No BLOCKED |",
    "| Sync | zero STUB |",
    "| Retry | not partial |",
    "| Store | my_blocked_var |",
    "| Code | `BLOCKED` |",
    "",
    "| Requirement | **Status** |",
    "| --- | :---: |",
    "| Auth flow | deferred |",
    "| Billing | [STUB] |",
    "",
    "| Item | `Status` |",
    "| --- | --- |",
    "| X | substituted |",
    "",
    "| Item | Notes |",
    "| --- | --- |",
    "| A | BLOCKED |",
    "| B | **partial** |",
    "| C | [STUB] |",
    "| D | deferred work |",
    "| E | partial results |",
    "| F | escaped \\| PARTIAL |",
    "",
    "Item | Status",
    "--- | ---",
    "No outer | DEFERRED",
    "",
    "| Task | Notes | Status |",
    "| --- | --- | --- |",
    "| T1 | deferred work | BLOCKED |",
    "| T2 | partial results | No PARTIAL and zero STUB |",
    "| T3 | zero [STUB] | not DEFERRED |",
    "| T4 | notes | BLOCKED but no DEFERRED |",
  ];
  const result = auditRequirementText(lines.join("\n"));
  const byLine = requirementFindingsByLine(result);
  const expected = new Map([
    [3, ["BLOCKED"]],
    [4, ["PARTIAL"]],
    [13, ["DEFERRED"]],
    [14, ["STUB"]],
    [18, ["SUBSTITUTED"]],
    [22, ["BLOCKED"]],
    [23, ["PARTIAL"]],
    [24, ["STUB"]],
    [31, ["DEFERRED"]],
    [35, ["BLOCKED"]],
    [38, ["BLOCKED"]],
  ]);
  for (const [line, markers] of expected) {
    assert.deepEqual([...byLine.get(line)].sort(), [...markers].sort(), `table line ${line} must flag ${markers.join(",")}: ${lines[line - 1]}`);
  }
  for (const cleanLine of [5, 6, 7, 8, 9, 25, 26, 27, 36, 37]) {
    assert.equal(byLine.has(cleanLine), false, `table line ${cleanLine} must stay clean: ${lines[cleanLine - 1]}`);
  }
  assert.equal(result.findings.filter((finding) => finding.line === 14).length, 1, "status-cell + bracket badge hits dedupe per line/marker");
});

test("v1.3.8 requirementBlockAudit detects shields/HTML badges and ignores ordinary URLs/prose", () => {
  const lines = [
    "![build](https://img.shields.io/badge/status-PARTIAL-red)",
    "![badge](https://img.shields.io/badge/status%3A%20BLOCKED-red)",
    "![badge](https://img.shields.io/badge/status_deferred-yellow)",
    "![badge](https://img.shields.io/badge/status--substituted-blue)",
    "![badge](https://img.shields.io/badge/status-STUB-lightgrey?style=flat-square)",
    "![badge](https://img.shields.io/badge/state-partial-green)",
    "![badge](https://img.shields.io/badge/req_status-blocked-orange)",
    "<span class=\"badge\">PARTIAL</span>",
    "<span class=\"status-badge badge-warning\">DEFERRED</span>",
    "<span class=\"badge\">partial</span>",
    "<img alt=\"status: partial\" src=\"badge.png\">",
    "<img alt=\"BLOCKED\" src=\"x.png\">",
    "<span class=\"badge\">Status: BLOCKED</span>",
    "<span class=\"badge\">**STUB**</span>",
    "![status: partial](chart.png)",
    "![PARTIAL](chart.png)",
    "<img class=\"badge\" alt=\"partial\" src=\"x.png\">",
    "<span class=\"label\">STUB</span>",
    "<span class=\"badge\" alt=\"status: blocked\"></span>",
    "<status>DEFERRED</status>",
    "<span class=\"badge\">Status: not blocked</span>",
    "<span class=\"badge\">No DEFERRED</span>",
    "![coverage](https://img.shields.io/badge/coverage-partial-green)",
    "![partial](https://img.shields.io/badge/partial-red)",
    "![status](https://example.com/partial)",
    "See https://example.com/badge/status-PARTIAL-red for details",
    "[partial](https://example.com/partial)",
    "https://example.com/partial?status=blocked",
    "<span class=\"muted\">partial results</span>",
    "<img alt=\"partial results\" src=\"x.png\">",
    "<a href=\"https://example.com/status/partial\">partial</a>",
    "<img alt=\"partial\" src=\"x.png\">",
    "<span class=\"note\">Status: PARTIAL</span>",
    "![status](https://img.shields.io/badge/status-active-red)",
  ];
  const result = auditRequirementText(lines.join("\n"));
  const byLine = requirementFindingsByLine(result);
  const expected = new Map([
    [1, ["PARTIAL"]],
    [2, ["BLOCKED"]],
    [3, ["DEFERRED"]],
    [4, ["SUBSTITUTED"]],
    [5, ["STUB"]],
    [6, ["PARTIAL"]],
    [7, ["BLOCKED"]],
    [8, ["PARTIAL"]],
    [9, ["DEFERRED"]],
    [10, ["PARTIAL"]],
    [11, ["PARTIAL"]],
    [12, ["BLOCKED"]],
    [13, ["BLOCKED"]],
    [14, ["STUB"]],
    [15, ["PARTIAL"]],
    [16, ["PARTIAL"]],
    [17, ["PARTIAL"]],
    [18, ["STUB"]],
    [19, ["BLOCKED"]],
    [20, ["DEFERRED"]],
  ]);
  for (const [line, markers] of expected) {
    assert.deepEqual([...byLine.get(line)].sort(), [...markers].sort(), `badge line ${line} must flag ${markers.join(",")}: ${lines[line - 1]}`);
  }
  for (const cleanLine of [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34]) {
    assert.equal(byLine.has(cleanLine), false, `badge line ${cleanLine} must stay clean: ${lines[cleanLine - 1]}`);
  }
});

test("v1.3.8 requirementBlockAudit seeded property: prose marker words stay clean and structured contexts always flag (80 iterations)", () => {
  let seed = 0x51ce2a88;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pick = (items) => items[Math.floor(rnd() * items.length)];
  const randCase = (value) => [...value].map((ch) => (rnd() < 0.5 ? ch.toLowerCase() : ch.toUpperCase())).join("");
  const keys = ["status", "state", "result", "verdict", "todo", "phase", "gate", "requirement", "req", "req status", "requirement status", "progress"];
  const repo = makeTempDir("overwatch-v138-reqprop-");
  const rel = "docs/progress/TODO.md";
  const cfg = {
    requirementBlockAudit: {
      enabled: true,
      failOnFindings: false,
      scanPaths: [rel],
      markers: REQUIREMENT_TEST_MARKERS,
    },
  };
  try {
    writeFile(repo, rel, "# TODO\n");
    for (let trial = 0; trial < 80; trial++) {
      const marker = pick(REQUIREMENT_TEST_MARKERS);
      const word = marker.toLowerCase();
      const cleanText = [
        "# Clean",
        "",
        `The **${word}** results from trial ${trial} are summarized in the notes.`,
        `A ${randCase(word)} word appears in ordinary prose with status mentioned but no field syntax.`,
        `The status of ${word} work remains documented in prose trial ${trial}.`,
        `${word}: ordinary lowercase line-leading prose token ${trial}`,
        `my_${word}_var and prefix_${word}_suffix plus __${word}_lower__ stay clean ${trial}`,
        `See https://example.com/${word}?state=${word}&trial=${trial} for details.`,
        `No ${word} items remain; zero ${word} markers and 0 ${marker} entries.`,
        `Inline \`Status: ${marker}\` and \`[${marker}]\` stay clean.`,
        "",
        "```",
        `Status: ${marker}`,
        `| x | ${marker} |`,
        `${marker}: fenced`,
        "```",
        "",
      ].join("\n");
      writeFile(repo, rel, cleanText);
      const cleanResult = auditRequirementBlocks(repo, { cfg });
      assert.equal(cleanResult.findings.length, 0, `trial ${trial}: prose marker ${word} must produce 0 findings: ${JSON.stringify(cleanResult.findings)}`);

      const kind = trial % 4;
      let structuredText;
      if (kind === 0) {
        const key = pick(keys);
        const keyForm = pick([key, `**${key}**`, `__${key}__`, `**${key}:**`, `__${key}:__`]);
        const value = randCase(marker);
        const wrapper = pick([value, `**${value}**`, `__${value}__`, `[${value}]`]);
        const prefix = pick(["", "- ", "* ", "> ", "## ", "  "]);
        let line;
        if (keyForm.endsWith(":**") || keyForm.endsWith(":__")) line = `${prefix}${keyForm} ${wrapper}`;
        else if (keyForm.endsWith("__") || keyForm.endsWith("**")) line = `${prefix}${keyForm}${pick([":", "="])} ${wrapper}`;
        else line = `${prefix}${keyForm}${pick([":", " ="])} ${wrapper}`;
        structuredText = ["# Fields", "", line, ""].join("\n");
      } else if (kind === 1) {
        const line = pick([
          `[${marker}] random badge ${trial}`,
          `![${marker}] random image badge ${trial}`,
          `**${marker}** random bold ${trial}`,
          `__${marker}__ random underscore ${trial}`,
          `**${marker}:** random colon bold ${trial}`,
          `${marker}: random label ${trial}`,
          `- [${marker}] random list ${trial}`,
          `See mid-line [${marker}] badge ${trial}`,
          `See mid-line ![${marker}](https://example.com/${trial}.png) badge`,
        ]);
        structuredText = ["# Badges", "", line, ""].join("\n");
      } else if (kind === 2) {
        const header = pick(["Status", "State", "Result", "**Status**", "`Status`", "Req Status", "__State__"]);
        const value = randCase(marker);
        structuredText = ["# Table", "", `| Item | ${header} |`, "| --- | --- |", `| Item ${trial} | ${value} |`, ""].join("\n");
      } else {
        const form = trial % 8;
        if (form === 0 || form === 1) {
          const sep = pick(["-", "_", "%2D", "%20"]);
          const statusSeg = pick(["status", "state", "phase", "req_status"]);
          const value = randCase(marker);
          structuredText = ["# Shields", "", `![badge](https://img.shields.io/badge/${statusSeg}${sep}${value}-red)`, ""].join("\n");
        } else if (form === 2 || form === 3) {
          const tag = pick(["span", "div"]);
          const cls = pick(["badge", "status-badge", "badge badge-warning"]);
          const text = pick([marker, marker.toLowerCase(), `status: ${marker.toLowerCase()}`, `**${marker}**`]);
          structuredText = ["# Html", "", `<${tag} class="${cls}">${text}</${tag}>`, ""].join("\n");
        } else if (form === 4) {
          structuredText = ["# Img", "", `<img alt="status: ${marker.toLowerCase()}" src="badge-${trial}.png">`, ""].join("\n");
        } else if (form === 5) {
          structuredText = ["# Img", "", `<img alt="${marker}" src="badge-${trial}.png">`, ""].join("\n");
        } else if (form === 6) {
          structuredText = ["# MdAlt", "", `![status: ${marker.toLowerCase()}](chart-${trial}.png)`, ""].join("\n");
        } else {
          const wrapped = pick([marker, marker.toLowerCase(), `**${marker}**`, `__${marker.toLowerCase()}__`, `[${marker}]`]);
          structuredText = ["# Exact", "", "| Item | Notes |", "| --- | --- |", `| X | ${wrapped} |`, ""].join("\n");
        }
      }
      writeFile(repo, rel, structuredText);
      const structuredResult = auditRequirementBlocks(repo, { cfg });
      const got = new Set(structuredResult.findings.map((finding) => finding.marker));
      assert.equal(got.has(marker), true, `trial ${trial} kind ${kind}: expected ${marker} in ${JSON.stringify(structuredResult.findings)}\n${structuredText}`);
      assert.equal(structuredResult.findings.every((finding) => finding.marker === marker), true, `trial ${trial}: only configured marker ${marker} expected`);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

// v1.3.8 Slice 3: default active timer-loop steering ("steer") and safe
// handled-callback t3_queue hygiene across prompts, templates, workflows, skills, docs.

function v138ReadRepoFile(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
}

function v138Squash(text) {
  return String(text).replace(/\s+/g, " ").trim();
}

function v138BriefRefOfLength(total, stem) {
  const prefix = ".cache/briefs/";
  const suffix = ".md";
  const stemLength = total - prefix.length - suffix.length;
  assert.ok(stem.length <= stemLength, `stem ${stem} is too long for a ${total}-char brief reference`);
  const ref = `${prefix}${stem}${"-".repeat(stemLength - stem.length)}${suffix}`;
  assert.equal(ref.length, total);
  return ref;
}

function v138AssertLfHygiene(rel, text, { requireAscii = false } = {}) {
  if (requireAscii) {
    assert.equal([...text].every((ch) => ch.charCodeAt(0) < 128), true, `${rel} must stay pure 7-bit ASCII`);
  }
  assert.equal(text.startsWith("\uFEFF"), false, `${rel} must not carry a UTF-8 BOM`);
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
}

function v138WebPromptSections(text) {
  const headingRe = /^## (\d)\. ([^\n]+)$/gm;
  const matches = [...text.matchAll(headingRe)];
  const sections = new Map();
  for (let i = 0; i < matches.length; i += 1) {
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    sections.set(Number(matches[i][1]), {
      title: matches[i][2],
      body: text.slice(start, end),
    });
  }
  return sections;
}

function v138FencedTextBlocks(body) {
  return [...body.matchAll(/^```text\n([\s\S]*?)^```$/gm)].map((match) => match[1]);
}

const V138_STEER_QUEUE_TOKENS = [
  'mode: "steer"',
  "active timer-loop thread(s)",
  "t3_queue",
  "handled-callback",
  "targetRunId",
];

const V138_WEB_PROMPT_PACK_TITLES = [
  "Pre-Live-Testing Deep Audit & Edge-Case Kickoff",
  "Full Supervision Check (Interactive Standard)",
  "Full Supervision Check (Quick-Ping)",
  "Manual Web Session Handoff (Lean Pointer-Only)",
  "Scheduled Supervision Wakeup (Operator-Gated)",
  "Unattended Scheduled Wakeup (Autonomous Decision + T3 Peer Review)",
  "High-Reasoning Deep Compliance & Omission Audit",
  "Zero-Interference Harness Upgrade",
];

const V138_PROMPT8_PINNED_TOKENS = [
  "t3_thread_list(includeSubagents=true)",
  "GPU/RAM workloads are never disrupted",
  "Do not spawn a colliding duplicate",
  "chore/overwatch-v<ver>",
  "agent-overwatch upgrade --repo .",
  "preserving `.agent-harness.json`",
  "node scripts/agent/overwatch.mjs verify --repo . --skip-hooks",
  "node scripts/agent/overwatch.mjs audit --repo . --stage all --strict",
  "node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict",
  "git worktree remove",
  "git worktree prune",
  "single-flight `drive-code-sync.mjs --check-dedupe --apply`",
  "never stack a second sync on the same folder",
  "Verified against:",
];

test("v1.3.8 generated supervisor prompts and pointers enforce steer-mode steering and safe queue hygiene within caps", () => {
  const ref = v138BriefRefOfLength(75, "steer-queue");
  for (const kind of ["web-schedule", "cron-supervisor", "orchestrator-goal"]) {
    const full = generatePrompt(kind);
    const pointer = buildPromptPointer(kind, ref);
    for (const [label, text] of [[`${kind} full`, full], [`${kind} pointer`, pointer]]) {
      for (const token of V138_STEER_QUEUE_TOKENS) {
        assert.equal(text.includes(token), true, `${label} must include "${token}"`);
      }
      assert.equal(text.includes("never blind-cancel"), true, `${label} must forbid blind queue cancellation`);
      if (label.endsWith(" full")) {
        if (kind === "cron-supervisor") {
          assert.equal(text.includes("t3_queue"), true, `${label} must include t3_queue safety`);
          assert.equal(text.includes("handled-callback/stale/duplicate"), true, `${label} must classify queue callbacks`);
          assert.equal(pointer.includes("STALE_QUEUE_CALLBACKS"), true, `${kind} pointer must include STALE_QUEUE_CALLBACKS telemetry`);
          assert.equal(pointer.includes("queuedStaleCount"), true, `${kind} pointer must include queuedStaleCount telemetry`);
        } else {
          for (const token of ["session-record --queued-stale 0", "_handoff/HANDOFF.md", "STALE_QUEUE_CALLBACKS"]) {
            assert.equal(text.includes(token), true, `${label} must include "${token}"`);
          }
          if (kind === "cron-supervisor") {
            assert.equal(text.includes("queuedStaleCount"), true, `${label} must include queuedStaleCount telemetry`);
          }
        }
      }
      assert.equal(text.includes("\r"), false, `${label} must use LF only`);
      assert.equal(text.endsWith("\n"), true, `${label} must end with a newline`);
      assert.equal(/[ \t]+\n/.test(text), false, `${label} must not carry trailing whitespace`);
      assert.equal([...text].every((ch) => ch.charCodeAt(0) < 128), true, `${label} must stay pure 7-bit ASCII`);
    }
    const flatFull = v138Squash(full).toLowerCase();
    assert.equal(
      flatFull.includes("never on initial launch")
        || flatFull.includes("not on launch"),
      true,
      `${kind} full prompt must preserve the initial-launch steering guardrail`,
    );
    assert.equal(
      flatFull.includes("handled-callback/stale/duplicate"),
      true,
      `${kind} full prompt must classify t3_queue callbacks before cancellation`,
    );
    const flatPointer = v138Squash(pointer);
    assert.equal(
      flatPointer.includes("not on launch") || flatPointer.includes("on initial launches"),
      true,
      `${kind} pointer must warn against steer mode on initial launches`,
    );
    const limit = kind === "orchestrator-goal" ? 500 : 1500;
    assert.equal(pointer.length < limit, true, `${kind} pointer length ${pointer.length} must stay under ${limit}`);
  }

  // All generated pointers keep their caps, LF endings, and no trailing whitespace.
  const compactKinds = new Set(["web-instructions", "web-handoff", "orchestrator-goal", "worker-slice", "adversarial-verifier"]);
  for (const kind of VALID_PROMPT_KINDS) {
    const pointer = buildPromptPointer(kind, ref);
    const limit = compactKinds.has(kind) ? 500 : 1500;
    assert.equal(pointer.length < limit, true, `${kind} pointer length ${pointer.length} must stay under ${limit}`);
    assert.equal(pointer.includes("\r"), false, `${kind} pointer must use LF only`);
    assert.equal(pointer.endsWith("\n"), true, `${kind} pointer must end with a newline`);
    assert.equal(/[ \t]+\n/.test(pointer), false, `${kind} pointer must not carry trailing whitespace`);
    assert.equal([...pointer].every((ch) => ch.charCodeAt(0) < 128), true, `${kind} pointer must stay pure 7-bit ASCII`);
  }
});

test("v1.3.10 Slice 3B: supervisor prompt workflow uses 21-prompt catalog + semantic fallback cards while how-to mirrors steer and queue hygiene", () => {
  const workflowRel = "orchestrator/workflows/web-supervisor-prompts.md";
  const howtoRel = "docs/how-to/web-supervisor-prompts.md";
  const workflow = v138ReadRepoFile(workflowRel);
  const howto = v138ReadRepoFile(howtoRel);
  v138AssertLfHygiene(workflowRel, workflow, { requireAscii: true });
  v138AssertLfHygiene(howtoRel, howto, { requireAscii: true });

  assert.equal(workflow.startsWith("# Lean Web AI Supervisor Prompts (20 @skill Catalog + Fallback Cards)\n"), true);
  assert.equal(/\bPrompts?\s+[1-8]\b/.test(workflow), false, "workflow must not use positional Prompt 1..8 references");
  assert.equal(workflow.includes("Prompts 5-6"), false, "workflow must not use positional Prompts 5-6 references");
  assert.equal(/^\| ([1-8]) \| \[/m.test(workflow), false, "workflow must not keep a numbered Quick Picker table");
  const textBlocks = [...workflow.matchAll(/```text\n([\s\S]*?)```/g)].map((match) => match[1]);
  assert.equal(textBlocks.length, 28, "workflow must expose the formula, 20 lean prompts, and 7 fallback cards as text blocks");
  for (const block of textBlocks) {
    assert.equal(block.trim().length < 1800, true, `workflow fenced card must stay under 1800 chars (got ${block.trim().length})`);
  }

  const fallback = workflow.slice(workflow.indexOf("## Fallback Cards"));
  const cards = [...fallback.matchAll(/^### ([a-z-]+)\n\n```text\n([\s\S]*?)```/gm)].map((match) => ({ slug: match[1], body: match[2] }));
  assert.deepEqual(cards.map((card) => card.slug), [
    "supervision-check",
    "research-and-plan",
    "pre-live-audit",
    "hourly-wakeup",
    "unattended-wakeup",
    "deep-compliance-audit",
    "web-session-handoff",
  ]);
  for (const card of cards) {
    assert.equal(card.body.includes("@supervisor-workflows"), true, `${card.slug} must include @supervisor-workflows`);
    assert.equal(card.body.includes("<T3_CONNECTOR>"), true, `${card.slug} must keep the T3 connector placeholder`);
    assert.equal(card.body.includes("<REMOTE_MCP_BRIDGE>"), true, `${card.slug} must keep the Remote MCP bridge placeholder`);
    assert.equal(card.body.includes("t3-code-agent"), true, `${card.slug} must point to single-owner t3-code-agent`);
  }
  const workflowFlat = v138Squash(workflow);
  for (const token of [
    'mode: "steer"',
    "t3_queue",
    "single-project scope lock",
    "overwatch-*",
    "skills sync",
    "overwatch.mjs models",
    "--audit-workspace",
    "INDEX.md",
    "duplicate-skill-dirs",
    "overwatch.mjs archive",
    "DRIVE_CODE_MIDWAVE_LAG",
    "delegate_task",
    "cron",
    "delta-only",
  ]) {
    assert.equal(workflowFlat.includes(token), true, `${workflowRel} missing capability token "${token}"`);
  }

  const howtoFlat = v138Squash(howto);
  for (const token of [
    ...V138_STEER_QUEUE_TOKENS,
    "never blind-cancel all queued entries",
    "promote still-needed follow-ups to the live successor",
    "session-record --queued-stale 0",
    "_handoff/HANDOFF.md",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "t3_thread_launch",
    "worker launches",
    "operator-prompting-guide.md",
    "20-prompt lean `@skill` catalog",
    "1,800 characters",
  ]) {
    assert.equal(howtoFlat.includes(token), true, `${howtoRel} missing "${token}"`);
  }
  for (const [label, text] of [[workflowRel, workflow], [howtoRel, howto]]) {
    const lower = text.toLowerCase();
    for (const slug of ["neon", "hydrogen", "deepseek", "gemini-4", "punal", "t3.codes", "c:\\", "d:\\", "/users/", "/home/", "file:///"]) {
      assert.equal(lower.includes(slug), false, `${label} must stay vendor-neutral/privacy-clean without "${slug}"`);
    }
  }
});

test("v1.3.8 supervisor templates, skills, scheduled-wakeup, recovery Scenario 10, and how-tos stay synced on steer and queue hygiene", () => {
  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    const flat = v138Squash(v138ReadRepoFile(rel));
    for (const token of [
      "overwatch-orchestrator",
      "Always-ON 15m Single T3-Side",
      "t3_thread_list",
      "modelSelection",
      "ALL_MILESTONES_VERIFIED_IDLE",
      "<=3",
      "single-owner hotspot",
      "clean `.cache/briefs/`",
      "operator-words.md",
      "privacy-clean",
      "Blocked`/`PARTIAL`/`STUB`/`DEFERRED`",
    ]) {
      assert.equal(flat.includes(token), true, `${rel} must keep lean template token "${token}"`);
    }
  }
  const fullProtocolSurfaces = [
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "docs/how-to/web-supervision-schedule.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/how-to/rotate-sessions-safely.md",
    "docs/how-to/supervise-from-web-ai.md",
    "docs/how-to/upgrade-prompts.md",
    "docs/how-to/web-supervisor-prompts.md",
  ];
  const pointerWorkflowSurfaces = [
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
  ];
  const surfaces = [...fullProtocolSurfaces, ...pointerWorkflowSurfaces];
  const sharedTokens = [
    ...V138_STEER_QUEUE_TOKENS,
    "never blind-cancel",
    "promote",
    "_handoff/HANDOFF.md",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "t3_thread_launch",
    "worker launches",
  ];
  for (const rel of [
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/how-to/rotate-sessions-safely.md",
    "docs/how-to/supervise-from-web-ai.md",
    "docs/how-to/web-supervision-schedule.md",
  ]) {
    assert.equal(v138Squash(v138ReadRepoFile(rel)).includes("session-record --queued-stale 0"), true, `${rel} must keep the audit-record stale-telemetry clear command`);
  }
  for (const rel of surfaces) {
    const text = v138ReadRepoFile(rel);
    v138AssertLfHygiene(rel, text);
    const flat = v138Squash(text);
    if (fullProtocolSurfaces.includes(rel)) {
      for (const token of sharedTokens) {
        assert.equal(flat.includes(token), true, `${rel} must include "${token}"`);
      }
    } else {
      assert.equal(flat.includes("t3-code-agent"), true, `${rel} must point to sole-owner t3-code-agent`);
      for (const token of ["STALE_QUEUE_CALLBACKS", "queuedStaleCount", "session-record --queued-stale 0", "_handoff/HANDOFF.md"]) {
        assert.equal(flat.includes(token), true, `${rel} must keep telemetry token "${token}"`);
      }
      for (const duplicate of [
        "handled-callback/stale/duplicate",
        "never blind-cancel all queued entries",
        "cancel ONLY verified handled-callback/stale/duplicate",
        "inspect entries (message + `targetRunId`) and classify",
      ]) {
        assert.equal(flat.includes(duplicate), false, `${rel} must point to t3-code-agent instead of duplicating "${duplicate}"`);
      }
    }
    const lower = text.toLowerCase();
    const forbiddenSlugs = ["neon", "hydrogen", "deepseek", "gemini-4"];
    for (const slug of forbiddenSlugs) {
      assert.equal(lower.includes(slug), false, `${rel} must not contain vendor/model slug "${slug}"`);
    }
    // New steering/queue guidance lines stay pure ASCII even where older prose has arrows/dashes.
    for (const line of text.split("\n")) {
      if (line.includes('mode: "steer"') || line.includes("handled-callback") || line.includes("active timer-loop thread(s)")) {
        assert.equal([...line].every((ch) => ch.charCodeAt(0) < 128), true, `${rel} new guidance line must stay pure ASCII: ${line.slice(0, 80)}`);
      }
    }
  }

  // Single-owner deduplication: t3-code-agent owns the full steer/queue protocol,
  // while non-owner skills carry a crisp pointer to it instead of copy-pasted boilerplate.
  const ownerSkill = v138Squash(v138SkillBundle("t3-code-agent"));
  for (const token of [
    ...sharedTokens,
    "handled-callback/stale/duplicate",
    "never blind-cancel all queued entries or live/unhandled/mid-flight callbacks",
  ]) {
    assert.equal(ownerSkill.includes(token), true, `t3-code-agent sole owner must include "${token}"`);
  }
  for (const dirName of ["pc-dev-workspace", "project-drive-sync", "supervisor-workflows"]) {
    const bundleText = v138SkillBundle(dirName);
    const flat = v138Squash(bundleText);
    assert.equal(bundleText.includes("t3-code-agent"), true, `${dirName} must point to sole-owner t3-code-agent`);
    assert.equal(flat.includes("never blind-cancel all queued entries or live/unhandled/mid-flight callbacks"), false, `${dirName} must not duplicate the full queue-drain procedure`);
  }

  const recovery = v138ReadRepoFile("orchestrator/workflows/recovery-playbooks.md");
  const scenarioStart = recovery.indexOf("## Scenario 10");
  assert.notEqual(scenarioStart, -1, "recovery playbooks must keep Scenario 10");
  const nextHeading = recovery.slice(scenarioStart + "## Scenario 10".length).search(/^## /m);
  const scenario10 = nextHeading === -1 ? recovery.slice(scenarioStart) : recovery.slice(scenarioStart, scenarioStart + "## Scenario 10".length + nextHeading);
  const scenarioFlat = v138Squash(scenario10);
  for (const token of [
    "t3-code-agent",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
    "session-record --queued-stale 0",
    "_handoff/HANDOFF.md",
  ]) {
    assert.equal(scenarioFlat.includes(token), true, `recovery Scenario 10 missing "${token}"`);
  }
  for (const duplicate of [
    "handled-callback/stale/duplicate",
    "never blind-cancel all queued entries",
    "cancel ONLY verified handled-callback/stale/duplicate",
  ]) {
    assert.equal(scenario10.includes(duplicate), false, `Scenario 10 must point to t3-code-agent instead of duplicating "${duplicate}"`);
  }
  for (const token of [
    ...V138_STEER_QUEUE_TOKENS,
    "handled-callback/stale/duplicate",
    "target run already settled/completed or callback already processed",
    "never blind-cancel all queued entries or live/unhandled/mid-flight callbacks",
    "promote still-needed follow-ups to the live successor",
    "clear stale telemetry only after a genuine drain",
    "_handoff/HANDOFF.md",
    "STALE_QUEUE_CALLBACKS",
    "queuedStaleCount",
  ]) {
    assert.equal(ownerSkill.includes(token), true, `t3-code-agent sole owner must preserve Scenario 10 behavioral token "${token}"`);
  }

  const agentsT3 = v138ReadRepoFile("harness/templates/AGENTS.t3.md");
  for (const term of ["opencode", "antigravity", "inbox-watchdog"]) {
    assert.equal(
      new RegExp(`(?<![A-Za-z0-9])${term}(?![A-Za-z0-9])`, "i").test(agentsT3),
      false,
      `harness/templates/AGENTS.t3.md must stay free of the forbidden harness term "${term}"`,
    );
  }
});

const V138_REMOTE = "remote:Projects/App/code";
const V138_RECEIPT_KEYS = [
  "schemaVersion",
  "syncedAt",
  "head",
  "branch",
  "dirty",
  "mode",
  "remote",
  "files",
  "bytes",
  "skipped",
  "skippedByReason",
  "manifestSha256",
];

const V138_MOCK_RCLONE_LINES = [
  'import fs from "node:fs";',
  'import path from "node:path";',
  'import { fileURLToPath } from "node:url";',
  'const here = path.dirname(fileURLToPath(import.meta.url));',
  'const logPath = path.join(here, "mock-rclone-calls.json");',
  'const statePath = path.join(here, "mock-rclone-state.json");',
  'const args = process.argv.slice(2);',
  'let log = [];',
  'try { log = JSON.parse(fs.readFileSync(logPath, "utf8")); } catch {}',
  'log.push(args);',
  'fs.writeFileSync(logPath, JSON.stringify(log, null, 2), "utf8");',
  'let state = {};',
  'try { state = JSON.parse(fs.readFileSync(statePath, "utf8")); } catch {}',
  'if (args[0] === "version") {',
  '  process.stdout.write("rclone v1.99.0-mock\\n");',
  '  process.exit(0);',
  '}',
  'if (args[0] === "dedupe" && state && state.dedupe) {',
  '  if (state.dedupe.stdout) process.stdout.write(String(state.dedupe.stdout));',
  '  if (state.dedupe.stderr) process.stderr.write(String(state.dedupe.stderr));',
  '  process.exit(Number.isInteger(state.dedupe.exit) ? state.dedupe.exit : 0);',
  '}',
  'process.exit(0);',
  '',
].join("\n");

function v138CreateMockRclone(workDir) {
  writeFile(workDir, "mock-rclone.mjs", V138_MOCK_RCLONE_LINES);
  const script = path.join(workDir, "mock-rclone.mjs");
  const logPath = path.join(workDir, "mock-rclone-calls.json");
  const statePath = path.join(workDir, "mock-rclone-state.json");
  return {
    bin: [process.execPath, script],
    setDedupe(dedupe) {
      fs.writeFileSync(statePath, JSON.stringify({ dedupe }), "utf8");
    },
    calls() {
      try {
        return JSON.parse(fs.readFileSync(logPath, "utf8"));
      } catch {
        return [];
      }
    },
    clearCalls() {
      try { fs.rmSync(logPath, { force: true }); } catch {}
    },
  };
}

function v138RunSyncCaptured(opts) {
  const out = [];
  const err = [];
  const oldLog = console.log;
  const oldErr = console.error;
  const oldOut = process.stdout.write;
  const oldErrWrite = process.stderr.write;
  console.log = (...args) => out.push(args.map(String).join(" "));
  console.error = (...args) => err.push(args.map(String).join(" "));
  process.stdout.write = (chunk) => {
    out.push(String(chunk));
    return true;
  };
  process.stderr.write = (chunk) => {
    err.push(String(chunk));
    return true;
  };
  try {
    const code = runSync(opts);
    let json = null;
    if (out.length > 0) {
      try { json = JSON.parse(out.join("\n")); } catch { json = null; }
    }
    return { code, out, err, json };
  } finally {
    console.log = oldLog;
    console.error = oldErr;
    process.stdout.write = oldOut;
    process.stderr.write = oldErrWrite;
  }
}

function v138WriteLocalReceipt(repo, value) {
  const full = path.join(repo, ...LOCAL_SYNC_RECEIPT_REL.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, typeof value === "string" ? value : JSON.stringify(value, null, 2), "utf8");
  return full;
}

function v138CreateRng(seed) {
  let state = seed >>> 0;
  return {
    next() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    bool(prob = 0.5) {
      return this.next() < prob;
    },
    pick(items) {
      return items[this.int(0, items.length - 1)];
    },
    token(len, alphabet = "abcdefghijklmnopqrstuvwxyz0123456789") {
      let out = "";
      for (let i = 0; i < len; i++) out += alphabet[this.int(0, alphabet.length - 1)];
      return out;
    },
  };
}

test("v1.3.8 Slice 4: --check-dedupe args are exact immutable read-only and abort paths fail closed", () => {
  assert.deepEqual(buildDedupeCheckArgs({ remote: V138_REMOTE, configPath: "/tmp/rclone.conf" }), [
    "dedupe", "--dedupe-mode", "list", "--dry-run", V138_REMOTE, "--config", "/tmp/rclone.conf",
  ]);
  assert.deepEqual(buildDedupeCheckArgs({ remote: V138_REMOTE }), [
    "dedupe", "--dedupe-mode", "list", "--dry-run", V138_REMOTE,
  ]);
  const frozenArgs = buildDedupeCheckArgs({ remote: V138_REMOTE });
  assert.equal(Object.isFrozen(frozenArgs), true, "dedupe check args must be immutable");
  assert.throws(() => { frozenArgs.push("--apply"); }, TypeError);
  assert.equal(isReadOnlyDedupeArgs(["dedupe", "--dedupe-mode", "list", "--dry-run", V138_REMOTE]), true);
  assert.equal(assertReadOnlyDedupeArgs(["dedupe", "--dedupe-mode", "list", "--dry-run", V138_REMOTE])[0], "dedupe");
  for (const mode of ["rename", "newest", "oldest", "largest", "smallest", "first", "path"]) {
    const bad = ["dedupe", "--dedupe-mode", mode, "--dry-run", V138_REMOTE];
    assert.equal(isReadOnlyDedupeArgs(bad), false, `mutating mode ${mode} must be rejected`);
    assert.throws(() => assertReadOnlyDedupeArgs(bad), (err) => err && err.code === "DEDUPE_ARGS_NOT_READ_ONLY");
    const badEquals = ["dedupe", `--dedupe-mode=${mode}`, "--dry-run", V138_REMOTE];
    assert.equal(isReadOnlyDedupeArgs(badEquals), false, `mutating mode=${mode} must be rejected`);
  }
  for (const bad of [
    ["dedupe", "--dedupe-mode", "list", "--dry-run", V138_REMOTE, "--apply"],
    ["dedupe", "--apply", "--dedupe-mode", "list", "--dry-run", V138_REMOTE],
    ["dedupe", "--dedupe-mode", "list", V138_REMOTE],
  ]) {
    assert.equal(isReadOnlyDedupeArgs(bad), false);
    assert.throws(() => assertReadOnlyDedupeArgs(bad), (err) => err && err.code === "DEDUPE_ARGS_NOT_READ_ONLY");
  }
  const dupOut = "2 files with duplicate names:\n   1) dir/dup.txt (10 Bytes)\n   2) dir/dup.txt (20 Bytes)\n";
  const parsed = parseDedupeOutput(dupOut);
  assert.equal(parsed.hasDuplicates, true);
  assert.equal(parsed.duplicateCount, 2);
  assert.deepEqual(parsed.samples, ["dir/dup.txt", "dir/dup.txt"]);
  assert.deepEqual(parseDedupeOutput(""), { hasDuplicates: false, duplicateCount: 0, samples: [] });
  assert.deepEqual(parseDedupeOutput("0 files with duplicate names:\n"), { hasDuplicates: false, duplicateCount: 0, samples: [] });

  const repo = initTempGitRepo("overwatch-v138-dedupe-repo-");
  const workDir = makeTempDir("overwatch-v138-dedupe-work-");
  try {
    const configPath = path.join(workDir, "rclone.conf");
    fs.writeFileSync(configPath, "[remote]\ntype = drive\n", "utf8");
    const lockPath = path.join(workDir, "sync.lock");
    const mock = v138CreateMockRclone(workDir);
    const expectedDedupeArgs = ["dedupe", "--dedupe-mode", "list", "--dry-run", V138_REMOTE, "--config", configPath];
    const buildOpts = (extra = []) => ({
      ...parseSyncArgs(["--repo", repo, "--remote", V138_REMOTE, "--config", configPath, "--min-files", "1", ...extra, "--json"]),
      rclone: mock.bin,
      lockPath,
      rcloneDetector: () => 0,
    });
    const mutating = ["copy", "copyto", "sync", "delete", "deletefile", "move", "purge"];

    const plan = v138RunSyncCaptured(buildOpts(["--check-dedupe"]));
    assert.equal(plan.code, 0);
    assert.deepEqual(plan.json.dedupeCommand, ["rclone", ...expectedDedupeArgs]);
    assert.equal(plan.json.dedupeCommand.some((arg) => mutating.includes(arg) || arg === "--apply"), false);

    mock.clearCalls();
    mock.setDedupe({ exit: 0, stdout: dupOut, stderr: "" });
    const blocked = v138RunSyncCaptured(buildOpts(["--apply", "--check-dedupe"]));
    assert.equal(blocked.code, 2);
    assert.equal(blocked.json.code, "DRIVE_DUPLICATES_DETECTED");
    assert.equal(blocked.json.duplicateCount, 2);
    const dedupeCalls = mock.calls().filter((args) => args[0] === "dedupe");
    assert.equal(dedupeCalls.length, 1);
    assert.deepEqual(dedupeCalls[0], expectedDedupeArgs);
    assert.equal(dedupeCalls[0].includes("--apply"), false);
    assert.equal(dedupeCalls[0].some((arg) => ["rename", "newest", "oldest", "largest", "smallest", "first", "path"].includes(arg)), false);
    assert.equal(mock.calls().some((args) => mutating.includes(args[0])), false, "abort must not invoke copy/delete");

    mock.clearCalls();
    mock.setDedupe({ exit: 1, stdout: "", stderr: "dedupe backend exploded\n" });
    const failed = v138RunSyncCaptured(buildOpts(["--apply", "--check-dedupe"]));
    assert.equal(failed.code, 4);
    assert.equal(failed.json.code, "DRIVE_DEDUPE_CHECK_FAILED");
    assert.deepEqual(mock.calls().filter((args) => args[0] === "dedupe")[0], expectedDedupeArgs);
    assert.equal(mock.calls().some((args) => mutating.includes(args[0])), false, "dedupe failure must not invoke copy/delete");

    mock.clearCalls();
    mock.setDedupe({ exit: 0, stdout: "", stderr: "" });
    const clean = v138RunSyncCaptured(buildOpts(["--apply", "--check-dedupe"]));
    assert.equal(clean.code, 0);
    assert.equal(clean.json.status, "synced");
    assert.deepEqual(mock.calls().filter((args) => args[0] === "dedupe")[0], expectedDedupeArgs);
    assert.equal(mock.calls().some((args) => args[0] === "copy"), true);
    const receipt = readLocalSyncReceipt(repo);
    assert.equal(receipt.schemaVersion, 1);
  } finally {
    fs.rmSync(repo, RM_OPTS);
    fs.rmSync(workDir, RM_OPTS);
  }
});

test("v1.3.8 Slice 4: legacy sync receipts normalize to schema v1, migrate atomically, and wakeup warns safely", async () => {
  assert.equal(SYNC_RECEIPT_SCHEMA_VERSION, 1);
  const legacyRaw = {
    sha: "abc1234",
    branch: "main",
    dirty: false,
    mode: "copy",
    remote: V138_REMOTE,
    files: ["a.txt", "b.txt"],
    bytes: 42,
    skippedByReason: { binary: 1, secret: 2 },
    timestamp: "2026-12-14T11:00:00.000Z",
    manifest_sha256: "a".repeat(64),
  };
  const meta = normalizeSyncReceipt(legacyRaw);
  assert.equal(meta.supported, true);
  assert.equal(meta.legacy, true);
  assert.equal(meta.schemaVersion, 1);
  assert.equal(meta.originalSchemaVersion, null);
  assert.equal(meta.migratedFrom, null);
  assert.deepEqual(Object.keys(meta.receipt), V138_RECEIPT_KEYS);
  assert.deepEqual(meta.receipt, {
    schemaVersion: 1,
    syncedAt: "2026-12-14T11:00:00.000Z",
    head: "abc1234",
    branch: "main",
    dirty: false,
    mode: "copy",
    remote: V138_REMOTE,
    files: 2,
    bytes: 42,
    skipped: 3,
    skippedByReason: { binary: 1, secret: 2 },
    manifestSha256: "a".repeat(64),
  });
  for (const schema of [0, "0"]) {
    const zero = normalizeSyncReceipt({
      schemaVersion: schema,
      commit: "deadbee",
      updatedAt: "2026-12-14T10:00:00.000Z",
      fileCount: 4,
      totalBytes: 9,
    });
    assert.equal(zero.legacy, true);
    assert.equal(zero.migratedFrom, 0);
    assert.equal(zero.originalSchemaVersion, 0);
    assert.equal(zero.receipt.schemaVersion, 1);
    assert.equal(zero.receipt.head, "deadbee");
    assert.equal(zero.receipt.syncedAt, "2026-12-14T10:00:00.000Z");
    assert.equal(zero.receipt.files, 4);
    assert.equal(zero.receipt.bytes, 9);
  }
  const v1Receipt = buildSyncReceipt({
    head: "abc1234",
    branch: "main",
    dirty: false,
    mode: "copy",
    remote: V138_REMOTE,
    files: ["a.txt"],
    bytes: 10,
    skipped: 0,
    skippedByReason: {},
    syncedAt: "2026-12-14T11:00:00.000Z",
  });
  const v1Meta = normalizeSyncReceipt(v1Receipt);
  assert.equal(v1Meta.supported, true);
  assert.equal(v1Meta.legacy, false);
  assert.equal(v1Meta.originalSchemaVersion, 1);
  assert.equal(v1Meta.migratedFrom, null);
  assert.deepEqual(v1Meta.receipt, v1Receipt);
  for (const future of [2, "2", 1.5, "1.5", "future"]) {
    const unsupported = normalizeSyncReceipt({ schemaVersion: future, head: "abc1234" });
    assert.equal(unsupported.supported, false, `schemaVersion ${JSON.stringify(future)} must be unsupported`);
    assert.equal(unsupported.receipt, null);
    assert.equal(unsupported.error, "unsupported-schema");
    assert.equal(unsupported.code, "DRIVE_CODE_RECEIPT_SCHEMA_UNSUPPORTED");
  }
  assert.equal(normalizeSyncReceipt(null).supported, false);
  assert.equal(normalizeSyncReceipt([]).supported, false);
  assert.equal(normalizeSyncReceipt("not-an-object").error, "malformed");

  const repo = initTempGitRepo("overwatch-v138-receipt-repo-");
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8", windowsHide: true }).trim();
    const fixedNow = new Date("2026-12-14T12:00:00.000Z").getTime();
    const missingInsp = inspectLocalSyncReceipt(repo);
    assert.equal(missingInsp.present, false);
    assert.equal(missingInsp.readable, false);
    assert.equal(missingInsp.receipt, null);
    assert.equal(missingInsp.error, null);
    assert.equal(readLocalSyncReceipt(repo), null);
    const missingMigrate = migrateLocalSyncReceipt(repo);
    assert.equal(missingMigrate.migrated, false);
    assert.equal(missingMigrate.present, false);
    assert.equal(fs.existsSync(path.join(repo, ...LOCAL_SYNC_RECEIPT_REL.split("/"))), false);

    const receiptPath = v138WriteLocalReceipt(repo, {
      sha: head,
      branch: "main",
      dirty: false,
      mode: "copy",
      remote: V138_REMOTE,
      files: ["a.txt", "b.txt"],
      bytes: 20,
      timestamp: "2026-12-14T11:00:00.000Z",
    });
    const legacyInspect = inspectLocalSyncReceipt(repo);
    assert.equal(legacyInspect.present, true);
    assert.equal(legacyInspect.readable, true);
    assert.equal(legacyInspect.legacy, true);
    assert.equal(legacyInspect.schemaVersion, 1);
    assert.equal(legacyInspect.originalSchemaVersion, null);
    assert.equal(legacyInspect.migratedFrom, null);
    assert.equal(legacyInspect.error, null);
    assert.equal(legacyInspect.warning, "DRIVE_CODE_RECEIPT_LEGACY_SCHEMA");
    assert.equal(legacyInspect.receipt.schemaVersion, 1);
    assert.equal(legacyInspect.receipt.head, head);
    assert.equal(legacyInspect.receipt.files, 2);
    assert.deepEqual(readLocalSyncReceipt(repo), legacyInspect.receipt);
    const freshWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: fixedNow });
    assert.equal(freshWake.drive.receipt.present, true);
    assert.equal(freshWake.drive.receipt.schemaVersion, 1);
    assert.equal(freshWake.drive.receipt.legacySchema, true);
    assert.equal(freshWake.drive.receipt.head, head);
    assert.equal(freshWake.drive.receipt.files, 2);
    assert.equal(freshWake.drive.receipt.stale, false);
    assert.equal(freshWake.warnings.includes("DRIVE_CODE_RECEIPT_LEGACY_SCHEMA"), true);
    assert.equal(freshWake.warnings.includes("DRIVE_CODE_STALE_HEAD"), false);
    assert.equal(formatWakeup(freshWake).includes("DRIVE_CODE_RECEIPT_LEGACY_SCHEMA"), true);

    v138WriteLocalReceipt(repo, {
      sha: "0000000",
      branch: "main",
      dirty: true,
      mode: "copy",
      remote: V138_REMOTE,
      files: 1,
      bytes: 10,
      timestamp: "2026-12-10T00:00:00.000Z",
    });
    const staleWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: fixedNow });
    assert.equal(staleWake.drive.receipt.schemaVersion, 1);
    assert.equal(staleWake.drive.receipt.legacySchema, true);
    assert.equal(staleWake.drive.receipt.head, "0000000");
    assert.equal(staleWake.drive.receipt.stale, true);
    assert.match(staleWake.drive.receipt.reason, /head-mismatch/);
    assert.match(staleWake.drive.receipt.reason, /receipt-age/);
    for (const code of ["DRIVE_CODE_RECEIPT_LEGACY_SCHEMA", "DRIVE_CODE_STALE_HEAD", "DRIVE_CODE_RECEIPT_STALE", "DRIVE_CODE_DIRTY_SYNC"]) {
      assert.equal(staleWake.warnings.includes(code), true, `${code} must be reported for legacy receipt`);
    }

    const legacyContent = JSON.stringify({
      sha: head,
      timestamp: "2026-12-14T11:00:00.000Z",
      files: ["a.txt", "b.txt"],
      bytes: 20,
    });
    fs.writeFileSync(receiptPath, legacyContent, "utf8");
    const migrated = migrateLocalSyncReceipt(repo);
    assert.equal(migrated.migrated, true);
    assert.equal(migrated.legacy, true);
    assert.equal(migrated.readable, true);
    assert.equal(migrated.receipt.schemaVersion, 1);
    assert.equal(migrated.receipt.head, head);
    assert.equal(migrated.receipt.files, 2);
    assert.equal(migrated.migratedFrom, null);
    const migratedRaw = fs.readFileSync(receiptPath, "utf8");
    assert.notEqual(migratedRaw, legacyContent);
    assert.equal(/[^\x00-\x7F]/.test(migratedRaw), false, "migrated local receipt must stay pure ASCII");
    const migratedParsed = JSON.parse(migratedRaw);
    assert.deepEqual(Object.keys(migratedParsed), V138_RECEIPT_KEYS);
    assert.equal(migratedParsed.schemaVersion, 1);
    assert.equal(migratedParsed.head, head);
    assert.equal("sha" in migratedParsed, false);
    assert.equal("timestamp" in migratedParsed, false);
    const afterMigrate = inspectLocalSyncReceipt(repo);
    assert.equal(afterMigrate.legacy, false);
    assert.equal(afterMigrate.schemaVersion, 1);
    assert.equal(afterMigrate.originalSchemaVersion, 1);
    assert.equal(afterMigrate.migratedFrom, null);
    assert.equal(afterMigrate.warning, null);
    const secondMigrate = migrateLocalSyncReceipt(repo);
    assert.equal(secondMigrate.migrated, false);
    assert.equal(secondMigrate.legacy, false);
    assert.equal(fs.readFileSync(receiptPath, "utf8"), migratedRaw, "migration must be idempotent");

    const writtenTarget = writeLocalSyncReceipt(repo, {
      sha: head,
      timestamp: "2026-12-14T11:00:00.000Z",
      files: ["x.txt", "y.txt", "z.txt"],
      totalBytes: 33,
      dirty: "true",
      branch: "main",
      mode: "copy",
      remote: V138_REMOTE,
    });
    assert.equal(writtenTarget, receiptPath);
    const writtenParsed = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
    assert.deepEqual(Object.keys(writtenParsed), V138_RECEIPT_KEYS);
    assert.equal(writtenParsed.schemaVersion, 1);
    assert.equal(writtenParsed.head, head);
    assert.equal(writtenParsed.files, 3);
    assert.equal(writtenParsed.bytes, 33);
    assert.equal(writtenParsed.dirty, true);
    assert.equal("sha" in writtenParsed, false);
    assert.equal(inspectLocalSyncReceipt(repo).legacy, false);

    const unsupportedRaw = JSON.stringify({ schemaVersion: 2, syncedAt: "2026-12-14T11:00:00.000Z", head, files: 1 });
    fs.writeFileSync(receiptPath, unsupportedRaw, "utf8");
    const unsupportedInspect = inspectLocalSyncReceipt(repo);
    assert.equal(unsupportedInspect.present, true);
    assert.equal(unsupportedInspect.readable, false);
    assert.equal(unsupportedInspect.receipt, null);
    assert.equal(unsupportedInspect.legacy, false);
    assert.equal(unsupportedInspect.schemaVersion, null);
    assert.equal(unsupportedInspect.originalSchemaVersion, 2);
    assert.equal(unsupportedInspect.migratedFrom, null);
    assert.equal(unsupportedInspect.error, "unsupported-schema");
    assert.equal(unsupportedInspect.warning, "DRIVE_CODE_RECEIPT_SCHEMA_UNSUPPORTED");
    assert.equal(readLocalSyncReceipt(repo), null);
    const unsupportedMigrate = migrateLocalSyncReceipt(repo);
    assert.equal(unsupportedMigrate.migrated, false);
    assert.equal(unsupportedMigrate.error, "unsupported-schema");
    assert.equal(fs.readFileSync(receiptPath, "utf8"), unsupportedRaw, "unsupported future receipt must not be rewritten");
    assert.throws(
      () => writeLocalSyncReceipt(repo, { schemaVersion: 2 }),
      (err) => err && err.code === "DRIVE_CODE_RECEIPT_SCHEMA_UNSUPPORTED",
    );
    const unsupportedWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: fixedNow });
    assert.equal(unsupportedWake.drive.receipt.present, true);
    assert.equal(unsupportedWake.drive.receipt.stale, true);
    assert.equal(unsupportedWake.drive.receipt.reason, "unsupported-schema");
    assert.equal(unsupportedWake.drive.receipt.schemaVersion, null);
    assert.equal(unsupportedWake.drive.receipt.legacySchema, false);
    assert.equal(unsupportedWake.warnings.includes("DRIVE_CODE_RECEIPT_SCHEMA_UNSUPPORTED"), true);

    fs.writeFileSync(receiptPath, "{broken", "utf8");
    const brokenInspect = inspectLocalSyncReceipt(repo);
    assert.equal(brokenInspect.present, true);
    assert.equal(brokenInspect.readable, false);
    assert.equal(brokenInspect.receipt, null);
    assert.equal(brokenInspect.error, "unreadable");
    assert.equal(brokenInspect.warning, null);
    assert.equal(readLocalSyncReceipt(repo), null);
    const brokenMigrate = migrateLocalSyncReceipt(repo);
    assert.equal(brokenMigrate.migrated, false);
    assert.equal(brokenMigrate.error, "unreadable");
    assert.equal(fs.readFileSync(receiptPath, "utf8"), "{broken");
    const brokenWake = await collectWakeup({ repo, minSystemFreeGiB: 0.001 }, { nowMs: fixedNow });
    assert.equal(brokenWake.drive.receipt.present, false);
    assert.equal(brokenWake.drive.receipt.reason, "unreadable");
    assert.equal(brokenWake.warnings.some((w) => w.startsWith("DRIVE_CODE_")), false);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 Slice 4 property: seeded legacy receipt alias combinations normalize deterministically to ASCII schema v1", () => {
  const rng = v138CreateRng(0x5eed138);
  for (let trial = 0; trial < 80; trial++) {
    const raw = {};
    const schemaKind = rng.pick(["absent", "0-number", "0-string"]);
    if (schemaKind === "0-number") raw.schemaVersion = 0;
    if (schemaKind === "0-string") raw.schemaVersion = "0";

    const headAlias = rng.pick(["head", "sha", "commit", "headSha"]);
    const expectedHead = `h${rng.token(8)}`;
    raw[headAlias] = expectedHead;

    const syncedAlias = rng.pick(["syncedAt", "timestamp", "at", "updatedAt"]);
    const expectedSyncedAt = `2026-12-14T11:${String(rng.int(0, 59)).padStart(2, "0")}:00.000Z`;
    raw[syncedAlias] = expectedSyncedAt;

    const manifestAlias = rng.pick(["manifestSha256", "manifest_sha256"]);
    const expectedManifest = rng.token(64);
    raw[manifestAlias] = expectedManifest;

    const filesMode = rng.pick(["array", "number", "fileCount", "count"]);
    let expectedFiles;
    if (filesMode === "array") {
      const count = rng.int(0, 5);
      const files = [];
      for (let i = 0; i < count; i++) files.push(`f${i}-${rng.token(4)}.txt`);
      raw.files = files;
      expectedFiles = count;
    } else if (filesMode === "number") {
      expectedFiles = rng.int(0, 99);
      raw.files = expectedFiles;
    } else {
      expectedFiles = rng.int(0, 99);
      raw[filesMode] = expectedFiles;
    }

    const bytesAlias = rng.pick(["bytes", "totalBytes"]);
    const expectedBytes = rng.int(0, 100000);
    raw[bytesAlias] = expectedBytes;

    let expectedBranch = null;
    if (rng.bool()) {
      expectedBranch = `main-${rng.token(3)}`;
      raw.branch = expectedBranch;
    }
    const expectedDirty = rng.bool();
    raw.dirty = expectedDirty ? rng.pick([true, "true", 1]) : rng.pick([false, "false", 0]);
    const expectedMode = rng.pick(["copy", "sync"]);
    raw.mode = expectedMode;
    const expectedRemote = `remote:Projects/${rng.token(5)}/code`;
    raw.remote = expectedRemote;

    const expectedReasons = {};
    const reasonCount = rng.int(0, 3);
    for (let i = 0; i < reasonCount; i++) {
      const key = `reason${i}_${rng.token(2)}`;
      expectedReasons[key] = rng.int(0, 20);
    }
    const expectedReasonsSorted = {};
    for (const key of Object.keys(expectedReasons).sort()) expectedReasonsSorted[key] = expectedReasons[key];
    raw.skippedByReason = expectedReasons;

    let expectedSkipped;
    if (rng.bool()) {
      expectedSkipped = rng.int(0, 100);
      raw.skipped = expectedSkipped;
    } else {
      expectedSkipped = Object.values(expectedReasonsSorted).reduce((sum, value) => sum + value, 0);
    }
    raw.extraUnknownField = `ignored-${rng.token(4)}`;

    const first = normalizeSyncReceipt(structuredClone(raw));
    const second = normalizeSyncReceipt(structuredClone(raw));
    assert.equal(first.supported, true, `trial ${trial}: legacy receipt must be supported`);
    assert.equal(first.legacy, true, `trial ${trial}: legacy flag must be true`);
    assert.equal(first.schemaVersion, 1, `trial ${trial}: schemaVersion must be 1`);
    assert.equal(first.originalSchemaVersion, schemaKind === "absent" ? null : 0);
    assert.equal(first.migratedFrom, schemaKind === "absent" ? null : 0);
    assert.deepEqual(first, second, `trial ${trial}: normalization must be deterministic`);
    assert.deepEqual(Object.keys(first.receipt), V138_RECEIPT_KEYS, `trial ${trial}: canonical keys only`);
    assert.equal(first.receipt.schemaVersion, 1);
    assert.equal(first.receipt.head, expectedHead);
    assert.equal(first.receipt.syncedAt, expectedSyncedAt);
    assert.equal(first.receipt.manifestSha256, expectedManifest);
    assert.equal(first.receipt.files, expectedFiles);
    assert.equal(first.receipt.bytes, expectedBytes);
    assert.equal(first.receipt.branch, expectedBranch);
    assert.equal(first.receipt.dirty, expectedDirty);
    assert.equal(first.receipt.mode, expectedMode);
    assert.equal(first.receipt.remote, expectedRemote);
    assert.equal(first.receipt.skipped, expectedSkipped);
    assert.deepEqual(first.receipt.skippedByReason, expectedReasonsSorted);
    const serialized = JSON.stringify(first.receipt);
    assert.equal(/[^\x00-\x7F]/.test(serialized), false, `trial ${trial}: normalized receipt must stay ASCII`);
    assert.equal("extraUnknownField" in first.receipt, false);
    const canonicalAgain = normalizeSyncReceipt(first.receipt);
    assert.equal(canonicalAgain.supported, true);
    assert.equal(canonicalAgain.legacy, false);
    assert.equal(canonicalAgain.originalSchemaVersion, 1);
    assert.deepEqual(canonicalAgain.receipt, first.receipt, `trial ${trial}: canonical receipt must be idempotent`);
  }
});

// v1.3.8 Slice 5: upgrade verify tier (`manifest-clean` on 0 conflicts +
// 100% upstream SHA parity) and path-free upstreamShaParity result metadata.

function v138RunOverwatchSync(args) {
  return spawnSync(process.execPath, [OVERWATCH_BIN, ...args], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 120000,
  });
}

function v138ReadManifest(repo) {
  return JSON.parse(fs.readFileSync(path.join(repo, ".agent-harness.manifest.json"), "utf8"));
}

function v138WriteManifest(repo, manifest) {
  writeFile(repo, ".agent-harness.manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
}

test("v1.3.8 Slice 5: clean upgrade emits manifest-clean verify tier and upstream SHA parity", () => {
  const repo = initTempGitRepo("overwatch-v138-slice5-clean-");
  try {
    const initRes = initRepo({ targetDir: repo, cockpit: "t3" });
    assert.equal(initRes.conflicts.length, 0);
    assert.equal(initRes.upstreamShaParity.total > 0, true);
    assert.equal(initRes.upstreamShaParity.matched, initRes.upstreamShaParity.total);
    assert.equal(initRes.upstreamShaParity.percent, 100);
    assert.equal(initRes.upstreamShaParity.exact, true);
    assert.deepEqual(initRes.upstreamShaParity.mismatches, []);
    assert.equal(initRes.manifestClean, true);

    // Seed an older unmodified core tool + older managed AGENTS block so apply performs real writes.
    const queryRel = "scripts/agent/query-reqs.mjs";
    const queryPath = path.join(repo, ...queryRel.split("/"));
    fs.writeFileSync(queryPath, "// older unmodified v1.3.7 query-reqs\n", "utf8");
    const manifest = v138ReadManifest(repo);
    manifest.files[queryRel].sha256 = sha256File(queryPath);
    v138WriteManifest(repo, manifest);
    const agentsPath = path.join(repo, "AGENTS.md");
    const agentsText = fs.readFileSync(agentsPath, "utf8").replace(/version="[^"]+"/, 'version="1.3.7"');
    fs.writeFileSync(agentsPath, agentsText, "utf8");
    commitAll(repo, "test: seed older unmodified tool and managed block");

    const dry = upgradeRepo({ targetDir: repo });
    assert.equal(dry.conflicts.length, 0);
    assert.ok(dry.updated.includes(queryRel));
    assert.equal(dry.upstreamShaParity.exact, true);
    assert.equal(dry.upstreamShaParity.percent, 100);
    assert.equal(dry.manifestClean, true);
    const dryText = formatLifecycleResult({ ...dry, verifyTier: "manifest-clean" });
    assert.match(dryText, /Upstream SHA parity: \d+\/\d+ \(100%\)/);
    assert.ok(dryText.includes("Verify tier: manifest-clean"));

    const applyCli = v138RunOverwatchSync(["upgrade", "--repo", repo, "--apply", "--min-free-gib", "0.01", "--json"]);
    assert.equal(applyCli.status, 0, `${applyCli.stdout}\n${applyCli.stderr}`);
    const applyRes = JSON.parse(applyCli.stdout);
    assert.equal(applyRes.applied, true);
    assert.equal(applyRes.conflicts.length, 0);
    assert.ok(applyRes.updated.includes(queryRel));
    assert.equal(applyRes.upstreamShaParity.exact, true);
    assert.equal(applyRes.upstreamShaParity.percent, 100);
    assert.equal(applyRes.upstreamShaParity.matched, applyRes.upstreamShaParity.total);
    assert.deepEqual(applyRes.upstreamShaParity.mismatches, []);
    assert.equal(applyRes.manifestClean, true);
    assert.equal(applyRes.verifyTier, "manifest-clean");
    assert.ok(applyRes.verify, "clean --apply must run verify");
    assert.equal(applyRes.verify.ok, true, JSON.stringify(applyRes.verify, null, 2));
    assert.equal(applyRes.verify.tier, "manifest-clean");
    assert.equal(applyRes.verify.verifyTier, "manifest-clean");
    assert.equal(applyRes.verify.manifestClean, true);
    const cleanCheck = applyRes.verify.checks.find((c) => c.name === "manifest-clean");
    assert.ok(cleanCheck, "verify checks must include manifest-clean");
    assert.equal(cleanCheck.kind, "upgrade");
    assert.equal(cleanCheck.status, "PASS");
    assert.equal(cleanCheck.durationMs, 0);
    assert.equal(cleanCheck.detail, "0 conflicts + 100% upstream SHA parity");
    assert.equal(applyRes.verify.summary.total, applyRes.verify.checks.length);
    assert.equal(
      applyRes.verify.summary.passed,
      applyRes.verify.checks.filter((c) => c.status === "PASS").length,
    );
    const serializedNewFields = JSON.stringify({
      parity: applyRes.upstreamShaParity,
      tier: applyRes.verifyTier,
      check: cleanCheck,
    });
    assert.equal(serializedNewFields.includes(repo), false, "new fields must not contain absolute paths");
    assert.equal(serializedNewFields.includes(repo.replace(/\\/g, "/")), false);

    // Up-to-date repo with 0 planned writes remains manifest-clean.
    const upToDate = upgradeRepo({ targetDir: repo, apply: true });
    assert.deepEqual(upToDate.created, []);
    assert.deepEqual(upToDate.updated, []);
    assert.equal(upToDate.conflicts.length, 0);
    assert.equal(upToDate.upstreamShaParity.exact, true);
    assert.equal(upToDate.upstreamShaParity.percent, 100);
    assert.equal(upToDate.manifestClean, true);
    commitAll(repo, "test: commit clean upgrade");

    const humanCli = v138RunOverwatchSync(["upgrade", "--repo", repo, "--apply", "--skip-verify", "--min-free-gib", "0.01"]);
    assert.equal(humanCli.status, 0, `${humanCli.stdout}\n${humanCli.stderr}`);
    assert.match(humanCli.stdout, /Upstream SHA parity: \d+\/\d+ \(100%\)/);
    assert.ok(humanCli.stdout.includes("Verify tier: manifest-clean"), humanCli.stdout);
    assert.ok(humanCli.stdout.includes("manifest-clean"), humanCli.stdout);

    const skipCli = v138RunOverwatchSync([
      "upgrade", "--repo", repo, "--apply", "--skip-verify", "--min-free-gib", "0.01", "--json",
    ]);
    assert.equal(skipCli.status, 0, `${skipCli.stdout}\n${skipCli.stderr}`);
    const skipRes = JSON.parse(skipCli.stdout);
    assert.equal(skipRes.verifyTier, "manifest-clean");
    assert.equal(skipRes.manifestClean, true);
    assert.equal(skipRes.upstreamShaParity.exact, true);
    assert.equal("verify" in skipRes, false);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 R2 B1: primary agent-overwatch upgrade CLI emits manifest-clean verify tier and PASS check", () => {
  const repo = initTempGitRepo("overwatch-v138-b1-cli-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const queryRel = "scripts/agent/query-reqs.mjs";
    const queryPath = path.join(repo, ...queryRel.split("/"));
    fs.writeFileSync(queryPath, "// older unmodified v1.3.7 query-reqs\n", "utf8");
    const manifest = v138ReadManifest(repo);
    manifest.files[queryRel].sha256 = sha256File(queryPath);
    v138WriteManifest(repo, manifest);
    commitAll(repo, "test: seed older unmodified tool for cli upgrade");

    const cli = spawnSync(
      process.execPath,
      [AGENT_OVERWATCH_BIN, "upgrade", "--repo", repo, "--apply", "--skip-hooks", "--json", "--min-free-gib", "0.01"],
      { encoding: "utf8", windowsHide: true, timeout: 120000 },
    );
    assert.equal(cli.status, 0, `${cli.stdout}\n${cli.stderr}`);
    const payload = JSON.parse(cli.stdout);
    assert.equal(payload.applied, true);
    assert.equal(payload.conflicts.length, 0);
    assert.ok(payload.updated.includes(queryRel));
    assert.equal(payload.manifestClean, true);
    assert.equal(payload.verifyTier, "manifest-clean");
    assert.ok(payload.verify, "clean --apply must run verify");
    assert.equal(payload.verify.ok, true, JSON.stringify(payload.verify, null, 2));
    assert.equal(payload.verify.tier, "manifest-clean");
    assert.equal(payload.verify.verifyTier, "manifest-clean");
    assert.equal(payload.verify.manifestClean, true);
    const cleanCheck = payload.verify.checks.find((c) => c.name === "manifest-clean");
    assert.ok(cleanCheck, "primary CLI upgrade verify checks must include manifest-clean");
    assert.equal(cleanCheck.kind, "upgrade");
    assert.equal(cleanCheck.status, "PASS");
    assert.equal(cleanCheck.durationMs, 0);
    assert.equal(cleanCheck.detail, "0 conflicts + 100% upstream SHA parity");
    assert.equal(payload.verify.summary.total, payload.verify.checks.length);
    assert.equal(
      payload.verify.summary.passed,
      payload.verify.checks.filter((c) => c.status === "PASS").length,
    );
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 Slice 5: locally modified core tool blocks manifest-clean and preserves conflict exit 2", () => {
  const repo = initTempGitRepo("overwatch-v138-slice5-conflict-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const outlineRel = "scripts/agent/code-outline.mjs";
    const outlinePath = path.join(repo, ...outlineRel.split("/"));
    fs.appendFileSync(outlinePath, "\n// local customization\n", "utf8");
    commitAll(repo, "test: locally modify core tool");

    const dryCli = v138RunOverwatchSync(["upgrade", "--repo", repo, "--json", "--min-free-gib", "0.01"]);
    assert.equal(dryCli.status, 0, `${dryCli.stdout}\n${dryCli.stderr}`);
    const dryRes = JSON.parse(dryCli.stdout);
    assert.equal(dryRes.dryRun, true);
    assert.equal(dryRes.conflicts.length, 1);
    assert.equal(dryRes.conflicts[0].path, outlineRel);
    assert.equal(dryRes.upstreamShaParity.exact, false);
    assert.equal(dryRes.upstreamShaParity.percent < 100, true);
    assert.equal(dryRes.upstreamShaParity.matched, dryRes.upstreamShaParity.total - 1);
    assert.deepEqual(dryRes.upstreamShaParity.mismatches, [outlineRel]);
    assert.equal(dryRes.manifestClean, false);
    assert.equal(dryRes.verifyTier, "standard");
    assert.notEqual(dryRes.verifyTier, "manifest-clean");

    const applyCli = v138RunOverwatchSync([
      "upgrade", "--repo", repo, "--apply", "--json", "--min-free-gib", "0.01",
    ]);
    assert.equal(applyCli.status, 2, `${applyCli.stdout}\n${applyCli.stderr}`);
    const applyRes = JSON.parse(applyCli.stdout);
    assert.equal(applyRes.conflicts.length, 1);
    assert.equal(applyRes.upstreamShaParity.exact, false);
    assert.equal(applyRes.upstreamShaParity.percent < 100, true);
    assert.equal(applyRes.manifestClean, false);
    assert.equal(applyRes.verifyTier, "standard");
    assert.notEqual(applyRes.verifyTier, "manifest-clean");
    assert.ok(applyRes.verify);
    assert.equal(applyRes.verify.manifestClean, false);
    assert.equal(applyRes.verify.tier, "standard");
    assert.equal(applyRes.verify.checks.some((c) => c.name === "manifest-clean"), false);
    assert.equal(applyRes.verify.ok, false);
    assert.equal(applyRes.verify.checks.find((c) => c.name === "agentScripts.test.mjs").status, "FAIL");

    const humanCli = v138RunOverwatchSync(["upgrade", "--repo", repo, "--min-free-gib", "0.01"]);
    assert.equal(humanCli.status, 0, `${humanCli.stdout}\n${humanCli.stderr}`);
    assert.match(humanCli.stdout, /Upstream SHA parity: \d+\/\d+ \(\d+%\)/);
    assert.equal(humanCli.stdout.includes("manifest-clean"), false);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 Slice 5: upstream drift on unmodified old tool upgrades to 100% parity and manifest-clean", () => {
  const repo = initTempGitRepo("overwatch-v138-slice5-drift-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const toolRel = "scripts/agent/query-reqs.mjs";
    const toolPath = path.join(repo, ...toolRel.split("/"));
    fs.writeFileSync(toolPath, "// simulated older upstream tool content\n", "utf8");
    const manifest = v138ReadManifest(repo);
    manifest.files[toolRel].sha256 = sha256File(toolPath);
    manifest.version = "1.3.7";
    v138WriteManifest(repo, manifest);
    commitAll(repo, "test: simulate older unmodified tool with matching manifest hash");

    const dry = upgradeRepo({ targetDir: repo });
    assert.ok(dry.updated.includes(toolRel));
    assert.equal(dry.conflicts.length, 0);
    assert.equal(dry.upstreamShaParity.exact, true);
    assert.equal(dry.upstreamShaParity.percent, 100);
    assert.equal(dry.manifestClean, true);

    const applied = upgradeRepo({ targetDir: repo, apply: true });
    assert.equal(applied.applied, true);
    assert.ok(applied.updated.includes(toolRel));
    assert.equal(applied.conflicts.length, 0);
    assert.equal(applied.upstreamShaParity.exact, true);
    assert.equal(applied.upstreamShaParity.percent, 100);
    assert.deepEqual(applied.upstreamShaParity.mismatches, []);
    assert.equal(applied.manifestClean, true);
    assert.equal(
      sha256File(toolPath),
      sha256File(path.join(REPO_ROOT, "harness", "tools", "query-reqs.mjs")),
      "upgraded tool must match current upstream source hash",
    );
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 Slice 5 property: seeded upstreamShaParity and manifestClean decisions (80 iterations)", () => {
  const rng = v138CreateRng(0x5eed1385);
  for (let trial = 0; trial < 80; trial++) {
    const total = rng.int(0, 15);
    const mismatchCount = total === 0 ? 0 : rng.int(0, total);
    const indices = new Set();
    while (indices.size < mismatchCount) indices.add(rng.int(0, total - 1));
    const mismatches = [...indices]
      .sort((a, b) => a - b)
      .map((index) => `scripts/agent/tool-${index}.mjs`);
    const conflictCount = rng.int(0, 4);
    const conflicts = Array.from({ length: conflictCount }, (_, index) => ({
      path: `scripts/agent/conflict-${index}.mjs`,
      reason: "locally-modified",
    }));

    const first = summarizeUpstreamShaParity(mismatches, total);
    const second = summarizeUpstreamShaParity(mismatches, total);
    assert.deepEqual(first, second, `trial ${trial}: parity must be deterministic`);
    assert.equal(first.total, total);
    assert.equal(first.matched, total - mismatchCount);
    assert.equal(first.mismatches.length, mismatchCount);
    assert.equal(first.mismatches.join(","), mismatches.join(","));
    const expectedPercent = total > 0 ? Math.round(((total - mismatchCount) / total) * 100) : 0;
    assert.equal(first.percent, expectedPercent);
    assert.equal(first.exact, total > 0 && mismatchCount === 0);

    const expectedClean = conflictCount === 0 && first.exact === true;
    assert.equal(computeManifestClean(conflicts, first), expectedClean);
    assert.equal(computeManifestClean(conflicts, first), conflictCount === 0 && first.exact);

    const formatted = formatLifecycleResult({
      mode: "upgrade",
      dryRun: false,
      targetRoot: "temp-repo",
      cockpit: "t3",
      version: "1.3.8",
      gitSafety: { ok: true, reasons: [] },
      actions: [],
      conflicts,
      backupDir: null,
      backedUp: [],
      upstreamShaParity: first,
      manifestClean: expectedClean,
      verifyTier: expectedClean ? "manifest-clean" : "standard",
      created: [],
      updated: [],
      injected: [],
      skipped: [],
      unchanged: [],
    });
    assert.ok(formatted.includes(`Upstream SHA parity: ${first.matched}/${first.total} (${first.percent}%)`));
    assert.equal(formatted.includes("manifest-clean"), expectedClean);
  }
});

// ---------------------------------------------------------------------------
// v1.3.8 Slice 5B (P16/P17/P20): Skills terminology, version-neutral gates,
// progressive-disclosure skill bundles, supervisor-workflows semantics, and
// the configurable living-doc anti-bloat guard.
// ---------------------------------------------------------------------------

const V138_SKILLS_DIR = path.join(REPO_ROOT, "orchestrator", "skills");
const V138_SUPERVISOR_REFS = [
  "pre-live-audit.md",
  "supervision-check.md",
  "research-and-plan.md",
  "hourly-wakeup.md",
  "unattended-wakeup.md",
  "deep-compliance-audit.md",
  "init-t3-supervisor.md",
];
const V138_REMOVED_SKILL_PHRASES = ["Web Skills", "Web skills", "Required Web Skills", "standing Web skills", "Web skill"];
const V138_ACTIVE_FILES = [
  "harness/templates/AGENTS.md",
  "harness/templates/AGENTS.t3.md",
  "examples/theo-t3-recommended/AGENTS.md",
  "orchestrator/workflows/web-supervisor-prompts.md",
  "orchestrator/workflows/scheduled-wakeup.md",
  "orchestrator/workflows/recovery-playbooks.md",
  "orchestrator/workflows/web-custom-instructions.md",
  "docs/how-to/web-supervisor-prompts.md",
  "docs/how-to/web-supervision-schedule.md",
  "docs/how-to/t3-self-rotation-and-cron.md",
  "docs/how-to/rotate-sessions-safely.md",
  "docs/how-to/supervise-from-web-ai.md",
];

function v138SkillDirs() {
  return fs.readdirSync(V138_SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function v138SkillBundleFiles(dirName) {
  const skillDir = path.join(V138_SKILLS_DIR, dirName);
  const files = [{ rel: `orchestrator/skills/${dirName}/SKILL.md`, text: fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf8") }];
  const refsDir = path.join(skillDir, "references");
  if (fs.existsSync(refsDir)) {
    for (const entry of fs.readdirSync(refsDir).sort()) {
      if (!entry.endsWith(".md")) continue;
      files.push({
        rel: `orchestrator/skills/${dirName}/references/${entry}`,
        text: fs.readFileSync(path.join(refsDir, entry), "utf8"),
      });
    }
  }
  return files;
}

function v138SkillBundle(dirName) {
  return v138SkillBundleFiles(dirName).map((file) => file.text).join("\n");
}

test("v1.3.8 P16: active operational prompts and docs use Skills terminology and version-neutral agent-harness gates", () => {
  const promptTexts = VALID_PROMPT_KINDS.flatMap((kind) => [generatePrompt(kind), buildPromptPointer(kind, `.cache/briefs/${kind}.md`)]);
  for (const [index, text] of promptTexts.entries()) {
    for (const phrase of V138_REMOVED_SKILL_PHRASES) {
      assert.equal(text.includes(phrase), false, `prompt surface ${index} still contains removed phrase "${phrase}"`);
    }
    assert.equal(/v1\.\d+\.\d+/.test(text), false, `prompt surface ${index} still contains a hardcoded v1.x gate tag`);
  }
  const webPrompt = generatePrompt("web-schedule");
  for (const token of ["supervisor-workflows", "pc-dev-workspace", "t3-code-agent", "project-drive-sync", "web-session-handoff"]) {
    assert.equal(webPrompt.includes(token), true, `web-schedule prompt must invoke skill path token "${token}"`);
  }

  for (const rel of V138_ACTIVE_FILES) {
    const text = v138ReadRepoFile(rel);
    for (const phrase of V138_REMOVED_SKILL_PHRASES) {
      assert.equal(text.includes(phrase), false, `${rel} still contains removed phrase "${phrase}"`);
    }
    assert.equal(/v1\.\d+\.\d+/.test(text), false, `${rel} still contains a hardcoded v1.x gate/heading tag`);
  }

  for (const dirName of v138SkillDirs()) {
    for (const file of v138SkillBundleFiles(dirName)) {
      for (const phrase of V138_REMOVED_SKILL_PHRASES) {
        assert.equal(file.text.includes(phrase), false, `${file.rel} still contains removed phrase "${phrase}"`);
      }
      assert.equal(/v1\.\d+\.\d+/.test(file.text), false, `${file.rel} still contains a hardcoded v1.x gate tag`);
    }
  }

  const webSchedulePrompt = generatePrompt("web-schedule");
  assert.equal(webSchedulePrompt.split("\n")[0], "# Web Supervision Schedule (generic project)", "generated web-schedule prompt must keep its title contract");
  for (const token of [
    "Web Supervisor <project-id> (scheduled/fast tier)",
    "supervisor-workflows",
    "pc-dev-workspace",
    "t3-code-agent",
    "project-drive-sync",
  ]) {
    assert.equal(webSchedulePrompt.includes(token), true, `generated web-schedule prompt must include "${token}"`);
  }
  const scheduleCli = spawnSync(process.execPath, [OVERWATCH_BIN, "prompt", "--kind", "web-schedule", "--repo", REPO_ROOT], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    timeout: 120000,
    windowsHide: true,
  });
  assert.equal(scheduleCli.status, 0, `web-schedule CLI prompt must exit 0: ${scheduleCli.stderr}`);
  assert.equal(
    scheduleCli.stdout.replace(/\r\n/g, "\n").trimEnd(),
    webSchedulePrompt.replace(/\r\n/g, "\n").trimEnd(),
    "web-schedule CLI output must match generatePrompt()",
  );
  const scheduleHowto = v138ReadRepoFile("docs/how-to/web-supervision-schedule.md");
  assert.equal(scheduleHowto.includes("# Web Supervision Schedule (generic project)"), true, "schedule how-to must document the generated title");
  assert.equal(scheduleHowto.includes("Web Supervisor <project-id> (scheduled/fast tier)"), true, "schedule how-to must verify the generated Web Supervisor line");
  assert.equal(scheduleHowto.includes("## Required Skills - load on EVERY tick"), false, "schedule how-to must not require a heading the generator does not emit");
  assert.equal(v138ReadRepoFile("orchestrator/workflows/scheduled-wakeup.md").includes("Standing Skills - load all five on EVERY run"), true);
});

test("v1.3.8 P17: every skill bundle stays lean, ASCII/LF, and fully cross-linked without orphan references", () => {
  const pkg = JSON.parse(v138ReadRepoFile("package.json"));
  assert.equal(pkg.files.includes("orchestrator/"), true, 'package.json "files" must ship orchestrator/ recursively');

  for (const dirName of v138SkillDirs()) {
    const files = v138SkillBundleFiles(dirName);
    const skill = files[0];
    const lineCount = skill.text.replace(/\r\n/g, "\n").split("\n").length - 1;
    assert.equal(lineCount <= 240, true, `${skill.rel} must stay at or under 240 lines (got ${lineCount})`);
    assert.equal(Buffer.byteLength(skill.text, "utf8") <= 12288, true, `${skill.rel} must stay at or under 12288 bytes`);
    const descLine = skill.text.split(/\r?\n/).find((line) => line.startsWith("description:"));
    assert.ok(descLine, `${skill.rel} must carry a frontmatter description`);
    const desc = descLine.slice("description:".length).trim();
    assert.equal(desc.length < 260, true, `${skill.rel} description must stay under 260 chars`);
    assert.equal(desc.split(/\.\s+/).length, 1, `${skill.rel} description must be one sentence`);

    const refs = files.slice(1);
    const linkedRefNames = new Set();
    for (const file of files) {
      v138AssertLfHygiene(file.rel, file.text, { requireAscii: true });
      assert.equal(file.text.includes("\r"), false, `${file.rel} must use LF only`);
      assert.equal(file.text.endsWith("\n\n"), false, `${file.rel} must end with exactly one newline`);
      assert.equal(/[ \t]+\n/.test(file.text), false, `${file.rel} must not carry trailing whitespace`);
    }
    for (const match of skill.text.matchAll(/\]\(([^)]+)\)/g)) {
      const target = match[1].trim();
      if (!target || target.startsWith("#") || /^(?:https?|mailto):/i.test(target)) continue;
      const clean = target.split("#")[0];
      if (!clean.toLowerCase().endsWith(".md")) continue;
      const resolved = path.resolve(path.dirname(path.join(V138_SKILLS_DIR, dirName, "SKILL.md")), ...clean.split(/[\\/]/));
      assert.equal(fs.existsSync(resolved), true, `${skill.rel} links a missing local markdown target: ${target}`);
      if (clean.includes("references/")) linkedRefNames.add(path.posix.basename(clean));
    }
    for (const ref of refs) {
      const name = path.posix.basename(ref.rel);
      assert.equal(linkedRefNames.has(name), true, `${ref.rel} is an orphan reference (not linked from ${skill.rel})`);
    }
  }

  assert.equal(fs.existsSync(path.join(V138_SKILLS_DIR, "supervisor-workflows", "SKILL.md")), true);
  const verifySource = v138ReadRepoFile("scripts/verify-release.mjs");
  for (const token of ["collectSkillBundleErrors", "orchestrator/skills", "references/", "12288", "8192", "6144"]) {
    assert.equal(verifySource.includes(token), true, `verify-release.mjs must cover skill bundles with token "${token}"`);
  }
});

test("v1.3.8 P17: progressive-disclosure refactor preserves concrete ownership-bundle rules without loss", () => {
  const drive = v138SkillBundle("project-drive-sync");
  for (const token of [
    "EMPTY_LIST_ABORT",
    "--min-files 10",
    "--max-mib 250",
    "--max-delete-pct 5",
    "--config <path>",
    "%APPDATA%",
    "%XDG_CONFIG_HOME%",
    "~/.config",
    "~/.rclone.conf",
    "gws drive +upload",
    "--page-all --page-limit <N>",
    "gws.exe ENOENT",
    "Expand-Archive",
    "tar.exe -xf",
  ]) {
    assert.equal(drive.includes(token), true, `project-drive-sync skill bundle lost rule token "${token}"`);
  }
  assert.equal((drive.match(/`syncedAt`/g) || []).length >= 1, true, "project-drive-sync bundle must keep `syncedAt` receipt schema field");
  assert.equal(drive.includes("`syncedAt`, and `head`") || drive.includes("`schemaVersion`, `syncedAt`"), true, "project-drive-sync bundle must keep canonical receipt schema fields");

  const pc = v138SkillBundle("pc-dev-workspace");
  for (const token of [
    ".cache/inbox-watchdog.lock",
    "minPacketAgeSec: 30",
    "stalePacketWarnSec: 300",
    "_handoff/inbox/_staging/",
    "< 2%",
    "movement across `2` rounds",
    "`< 2 min` fast-subset preflight",
    "`> 10 min`",
    "3-5` commits",
    "human-only verbatim with highest precedence",
  ]) {
    assert.equal(pc.includes(token), true, `pc-dev-workspace skill bundle lost rule token "${token}"`);
  }
});

test("v1.3.8 P20: supervisor-workflows uses only semantic reference slugs and explicitly routes handoffs", () => {
  const skillDir = path.join(V138_SKILLS_DIR, "supervisor-workflows");
  const refsDir = path.join(skillDir, "references");
  const actual = fs.readdirSync(refsDir).filter((entry) => entry.endsWith(".md")).sort();
  assert.deepEqual(actual, [...V138_SUPERVISOR_REFS].sort(), "supervisor-workflows/references must contain exactly the seven semantic playbooks");
  assert.equal(actual.some((name) => /^\d{2}-/.test(name)), false, "supervisor-workflows/references must never use numbered filenames");
  assert.equal(fs.existsSync(path.join(refsDir, "session-handoff.md")), false, "session handoff must route to web-session-handoff, not a duplicate wrapper");

  const skill = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf8");
  const all = [skill, ...actual.map((name) => fs.readFileSync(path.join(refsDir, name), "utf8"))].join("\n");
  for (const pattern of [/\brun [1-8]\b/, /\bWorkflow 0\d\b/, /(?:^|[\/\s`(])0[1-8]-[a-z]/m, /\|\s*#\s*\|/]) {
    assert.equal(pattern.test(all), false, `supervisor-workflows must not contain positional routing pattern ${pattern}`);
  }
  for (const name of actual) {
    assert.equal(skill.includes(`references/${name}`), true, `supervisor-workflows/SKILL.md must route to references/${name}`);
  }
  assert.equal(skill.includes("../web-session-handoff/SKILL.md"), true, "session handoffs must route directly to web-session-handoff");
  assert.equal(skill.includes("12-15 wakeup rollover"), true, "12-15 wakeup rollovers must route through web-session-handoff");
  for (const name of actual) {
    const refText = fs.readFileSync(path.join(refsDir, name), "utf8");
    for (const token of ["Skills", "t3-code-agent", 'mode: "steer"', "t3_queue"]) {
      assert.equal(refText.includes(token), true, `${name} must mention "${token}"`);
    }
  }

  for (const rel of [
    "orchestrator/README.md",
    "README.md",
    "orchestrator/workflows/web-supervisor-prompts.md",
    "docs/how-to/web-supervisor-prompts.md",
    "docs/how-to/web-supervision-schedule.md",
    "docs/how-to/supervise-from-web-ai.md",
  ]) {
    assert.equal(v138ReadRepoFile(rel).includes("supervisor-workflows"), true, `${rel} must lead with the supervisor-workflows primary path`);
  }
  const fallback = v138ReadRepoFile("orchestrator/workflows/web-supervisor-prompts.md");
  assert.equal((fallback.match(/^```text$/gm) || []).length, 28, "the workflow must expose the formula, 20 lean prompts, and 7 fallback cards");
  assert.equal(fallback.startsWith("# Lean Web AI Supervisor Prompts (20 @skill Catalog + Fallback Cards)\n"), true);
  assert.equal(fallback.includes("20 Lean & Mean `@skill` Prompt Examples"), true);
});

test("v1.3.8 P16: living-doc guard honors boundaries, custom paths, null disable, missing files, and fail-closed config", async () => {
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.audit.livingDocs, ["TODO.md", "GOAL.md", "docs/progress/TODO.md", "docs/progress/GOAL.md"]);
  assert.equal(DEFAULT_HARNESS_CONFIG.audit.maxLivingDocBytes, 15360);
  assert.equal(auditLivingDocs(REPO_ROOT).ok, true, "the default living-doc guard must pass this repository cleanly");

  const repo = initTempGitRepo("overwatch-v138-living-");
  try {
    writeFile(repo, "doc.md", "x".repeat(32));
    const exact = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 32, livingDocs: ["doc.md"] } } });
    assert.equal(exact.enabled, true);
    assert.equal(exact.ok, true);
    assert.equal(exact.filesScanned, 1);
    assert.deepEqual(exact.findings, []);

    writeFile(repo, "doc.md", "x".repeat(33));
    const over = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 32, livingDocs: ["doc.md"] } } });
    assert.equal(over.ok, true, "advisory mode reports advisory findings without failing");
    assert.deepEqual(over.findings, [{ file: "doc.md", bytes: 33, maxBytes: 32 }]);
    const strictOver = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 32, livingDocs: ["doc.md"] } }, strict: true });
    assert.equal(strictOver.ok, false);
    assert.deepEqual(strictOver.findings, [{ file: "doc.md", bytes: 33, maxBytes: 32 }]);

    writeFile(repo, "nested/notes.md", "y".repeat(10));
    const custom = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 1024, livingDocs: ["nested/notes.md", "missing.md"] } } });
    assert.equal(custom.filesScanned, 1);
    assert.deepEqual(custom.findings, []);

    const disabled = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: null, livingDocs: ["doc.md"] } } });
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.ok, true);
    assert.deepEqual(disabled.findings, []);
    const disabledStrict = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: null, livingDocs: ["doc.md"] } }, strict: true });
    assert.equal(disabledStrict.ok, true);

    assert.throws(() => auditLivingDocs(repo, { cfg: { audit: { livingDocs: ["../escape.md"] } } }), (err) => err instanceof HarnessConfigError);
    assert.throws(() => auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 0, livingDocs: [] } } }), (err) => err instanceof HarnessConfigError);
    assert.throws(() => auditLivingDocs(repo, { cfg: { audit: { livingDocs: ["doc.md", "doc.md"] } } }), (err) => err instanceof HarnessConfigError);

    let linkCreated = false;
    try {
      fs.symlinkSync(path.join(repo, "doc.md"), path.join(repo, "linked.md"), "file");
      linkCreated = true;
    } catch {}
    if (linkCreated) {
      const linked = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 1, livingDocs: ["linked.md"] } } });
      assert.equal(linked.filesScanned, 0);
      assert.deepEqual(linked.findings, []);
    }

    writeFile(repo, "_handoff/HANDOFF.md", "z".repeat(80));
    writeConfig(repo, {
      cockpit: "generic",
      diataxisEnforce: false,
      requirementBlockAudit: { enabled: false, failOnFindings: false, scanPaths: [], markers: ["BLOCKED"] },
      audit: { customChecks: [], maxLivingDocBytes: 64, livingDocs: ["_handoff/HANDOFF.md"] },
    });
    commitAll(repo, "test: living doc guard fixture");

    const advisoryAudit = await runAudit({ repo, stage: "invariants" });
    assert.equal(advisoryAudit.ok, true);
    const advisoryStage = advisoryAudit.stages.find((stage) => stage.id === "invariants");
    assert.equal(advisoryStage.status, "WARN");
    assert.equal(advisoryStage.metrics.livingDocs, 1);
    assert.equal(advisoryStage.livingDocs.enabled, true);
    assert.equal(advisoryStage.livingDocs.findings[0].file, "_handoff/HANDOFF.md");
    assert.ok(advisoryStage.findings.some((line) => line.startsWith("living-doc-bloat: _handoff/HANDOFF.md (80B > 64B) - split/archive into modular docs")));

    const strictAudit = await runAudit({ repo, stage: "invariants", strict: true });
    assert.equal(strictAudit.ok, false);
    assert.equal(strictAudit.stages.find((stage) => stage.id === "invariants").status, "FAIL");

    assertInvalidConfig({ audit: { customChecks: [], maxLivingDocBytes: 0 } }, /audit\.maxLivingDocBytes must be null or a positive integer/, "zero maxLivingDocBytes");
    assertInvalidConfig({ audit: { customChecks: [], maxLivingDocBytes: -1 } }, /audit\.maxLivingDocBytes must be null or a positive integer/, "negative maxLivingDocBytes");
    assertInvalidConfig({ audit: { customChecks: [], maxLivingDocBytes: 1.5 } }, /audit\.maxLivingDocBytes must be null or a positive integer/, "fractional maxLivingDocBytes");
    assertInvalidConfig({ audit: { customChecks: [], livingDocs: "doc.md" } }, /audit\.livingDocs must be an array of repo-relative path strings/, "non-array livingDocs");
    assertInvalidConfig({ audit: { customChecks: [], livingDocs: [""] } }, /audit\.livingDocs\[0\] must be a non-empty repo-relative path/, "empty livingDocs item");
    assertInvalidConfig({ audit: { customChecks: [], livingDocs: ["../escape.md"] } }, /audit\.livingDocs\[0\] must be a safe repo-relative path/, "escaping livingDocs path");
    const absoluteWinPath = ["C", ":", "\\", "secret.md"].join("");
    assertInvalidConfig({ audit: { customChecks: [], livingDocs: [absoluteWinPath] } }, /audit\.livingDocs\[0\] must be a safe repo-relative path/, "absolute livingDocs path");
    assertInvalidConfig({ audit: { customChecks: [], livingDocs: ["a.md", "a.md"] } }, /audit\.livingDocs contains duplicate path "a\.md"/, "duplicate livingDocs path");
    const example = JSON.parse(v138ReadRepoFile("harness/templates/.agent-harness.example.json"));
    assert.deepEqual(example.audit, DEFAULT_HARNESS_CONFIG.audit);
    assert.equal(detectUnknownConfigKeys(cloneDefaultConfig()).ok, true);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 P16 seeded property: living-doc threshold boundaries and safe-path resolution (60 iterations)", () => {
  let seed = 0x11a7c0de;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const repo = makeTempDir("overwatch-v138-living-prop-");
  try {
    const paths = ["doc.md", "nested/notes.md", "docs/live.md"];
    for (let trial = 0; trial < 60; trial++) {
      const maxBytes = 1 + Math.floor(rnd() * 512);
      const rel = paths[Math.floor(rnd() * paths.length)];
      const size = rnd() < 0.5 ? maxBytes : maxBytes + 1 + Math.floor(rnd() * 32);
      writeFile(repo, rel, "p".repeat(size));
      const result = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: maxBytes, livingDocs: [rel] } } });
      assert.equal(result.filesScanned, 1, `trial ${trial}: the configured file must be scanned`);
      assert.deepEqual(result.findings, size > maxBytes ? [{ file: rel, bytes: size, maxBytes }] : [], `trial ${trial}: threshold boundary must be exact`);
      assert.equal(result.ok, true, `trial ${trial}: advisory mode never fails`);
      const strict = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: maxBytes, livingDocs: [rel] } }, strict: true });
      assert.equal(strict.ok, size <= maxBytes, `trial ${trial}: strict mode fails only above the threshold`);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.8 P16: anti-bloat modular-doc tokens are present across skills, templates, README, and how-tos", () => {
  const modularTokens = ["<=1-page pointer map", "docs/releases/", "docs/decisions/", "research/<topic>/", "results/YYYY-MM-DD-<label>/"];
  const configTokens = ["maxLivingDocBytes", "livingDocs"];
  const skillBundles = [
    v138SkillBundle("project-drive-sync"),
    v138SkillBundle("pc-dev-workspace"),
  ];
  for (const text of skillBundles) {
    for (const token of modularTokens) assert.equal(text.includes(token), true, `skill bundle missing anti-bloat token "${token}"`);
  }
  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    const text = v138ReadRepoFile(rel);
    for (const token of ["<=1-page pointer map", "docs/"]) assert.equal(text.includes(token), true, `${rel} missing lean living-doc token "${token}"`);
  }
  for (const rel of [
    "README.md",
    "orchestrator/README.md",
    "docs/how-to/web-supervision-schedule.md",
    "docs/how-to/supervise-from-web-ai.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/how-to/rotate-sessions-safely.md",
    "docs/how-to/web-supervisor-prompts.md",
    "docs/how-to/run-an-opt-in-swarm.md",
    "docs/how-to/upgrade-prompts.md",
  ]) {
    const text = v138ReadRepoFile(rel);
    for (const token of ["<=1-page pointer map", "narrative logs", ...modularTokens.slice(1)]) {
      assert.equal(text.includes(token), true, `${rel} missing anti-bloat token "${token}"`);
    }
    if (rel !== "orchestrator/README.md") {
      for (const token of configTokens) assert.equal(text.includes(token), true, `${rel} missing anti-bloat config token "${token}"`);
    }
  }
});

// ---------------------------------------------------------------------------
// v1.3.8 Slice 6 (Final): release metadata, Diataxis docs, CHANGELOG, upgrade
// notes, configuration/CLI reference, templates, and verify-release parity.
// ---------------------------------------------------------------------------

test("v1.3.8 Slice 6: package, CHANGELOG, docs index, standing order, README, release notes, and templates stay in sync", () => {
  const pkg = JSON.parse(v138ReadRepoFile("package.json"));
  assert.equal(pkg.version, "1.4.0");
  assert.equal(pkg.scripts.test.includes("tests/v138-extensibility-hardening.test.mjs"), true);
  if (pkg.scripts.test.includes("tests/v135-doctor-hardening.test.mjs")) {
    assert.equal(
      pkg.scripts.test.indexOf("tests/v138-extensibility-hardening.test.mjs") < pkg.scripts.test.indexOf("tests/v135-doctor-hardening.test.mjs"),
      true,
      "v138 suite must run before v135 in npm test",
    );
  }

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    const text = v138ReadRepoFile(rel);
    assert.equal(text.split("\n")[0], '<!-- overwatch:managed:start version="1.4.0" -->', `${rel} line 1 must carry the 1.4.0 managed marker`);
    v138AssertLfHygiene(rel, text);
  }

  const harnessCfg = JSON.parse(v138ReadRepoFile(".agent-harness.json"));
  assert.equal(harnessCfg.autoIncludeRequirementDocsAsStanding, false);
  const v138Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.8.md");
  const v137Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.7.md");
  const v136Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.6.md");
  assert.equal(v138Index >= 0, true, "standingPureDocs must include docs/releases/v1.3.8.md");
  assert.equal(v137Index >= 0, true, "standingPureDocs must preserve docs/releases/v1.3.7.md");
  assert.equal(v136Index >= 0, true, "standingPureDocs must preserve docs/releases/v1.3.6.md");
  assert.equal(v138Index, v137Index - 1, "v1.3.8 release notes must sit directly above v1.3.7");
  assert.equal(v137Index, v136Index - 1, "v1.3.7 release notes must stay directly above v1.3.6");

  const docsIndex = v138ReadRepoFile("docs/README.md");
  assert.equal(docsIndex.includes("- [Agent Overwatch v1.3.8 Release Notes](releases/v1.3.8.md)"), true);
  assert.equal(docsIndex.indexOf("releases/v1.3.8.md") < docsIndex.indexOf("releases/v1.3.7.md"), true);

  const changelog = v138ReadRepoFile("CHANGELOG.md");
  assert.equal(changelog.includes("## [1.3.8] - 2026-12-15"), true);
  assert.equal(changelog.indexOf("## [1.3.8] - 2026-12-15") < changelog.indexOf("## [1.3.7] - 2026-12-15"), true);
  assert.equal(changelog.includes("docs/releases/v1.3.8.md"), true);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.4.0...HEAD"), true);
  assert.equal(changelog.includes("[1.3.8]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.8"), true);
  assert.equal(changelog.includes("[1.3.7]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.7"), true);
  const v138Section = changelog.slice(changelog.indexOf("## [1.3.8] - 2026-12-15"), changelog.indexOf("## [1.3.7] - 2026-12-15"));
  for (const token of ["P16", "P17", "P20", "supervisor-workflows", "privacy.allowRules", "manifest-clean"]) {
    assert.equal(v138Section.includes(token), true, `CHANGELOG [1.3.8] missing "${token}"`);
  }
  v138AssertLfHygiene("CHANGELOG.md", changelog);

  const readme = v138ReadRepoFile("README.md");
  for (const token of [
    "releases/tag/v1.4.0",
    "Release v1.4.0",
    "git clone --branch v1.4.0 ",
    "verify-release.mjs --tag v1.4.0",
    "docs/releases/v1.3.9.md",
    "docs/releases/v1.3.8.md",
    "docs/releases/v1.3.7.md",
    "supervisor-workflows",
    "agent-harness",
    "progressive-disclosure",
    "Lean Fast-Ship",
    "tool-agnostic",
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.3.8/historical token "${token}"`);
  }
  v138AssertLfHygiene("README.md", readme);

  const releaseRel = "docs/releases/v1.3.8.md";
  const release = v138ReadRepoFile(releaseRel);
  assert.equal(release.startsWith("# Agent Overwatch v1.3.8 Release Notes\n"), true);
  assert.equal(release.includes("- **Release Date:** 2026-12-15"), true);
  assert.equal(release.includes("- **Tag:** `v1.3.8`"), true);
  const releaseLines = release.split("\n");
  for (const heading of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(releaseLines.includes(heading), true, `${releaseRel} missing mandatory heading ${heading}`);
  }
  for (const token of [
    "privacy.allowRules",
    "privacy.ignorePathRegexes",
    "audit.customChecks",
    "requirements",
    "requirementBlockAudit",
    'mode: "steer"',
    "handled-callback",
    "t3_queue",
    "--dedupe-mode list",
    "schemaVersion",
    "DRIVE_CODE_RECEIPT_LEGACY_SCHEMA",
    "manifest-clean",
    "upstreamShaParity",
    "supervisor-workflows",
    "agent-harness",
    "maxLivingDocBytes",
    "livingDocs",
    "references/",
    "web-session-handoff",
    "semantic slugs",
    "tests/v138-extensibility-hardening.test.mjs",
    "docs/releases/v1.3.8.md",
    "v1.3.8",
    "P16",
    "P17",
    "P20",
  ]) {
    assert.equal(release.includes(token), true, `${releaseRel} missing required token "${token}"`);
  }
  v138AssertLfHygiene(releaseRel, release, { requireAscii: true });

  const upgrade = v138ReadRepoFile("docs/how-to/upgrade-prompts.md");
  const v138Notes = upgrade.indexOf("## v1.3.8 Upgrade Notes");
  const v137Notes = upgrade.indexOf("## v1.3.7 Upgrade Notes");
  assert.equal(v138Notes >= 0, true, "upgrade-prompts.md must include v1.3.8 upgrade notes");
  assert.equal(v137Notes >= 0, true, "upgrade-prompts.md must preserve v1.3.7 upgrade notes");
  assert.equal(v138Notes < v137Notes, true, "v1.3.8 upgrade notes must sit above v1.3.7");
  const v138UpgradeSection = upgrade.slice(v138Notes, v137Notes);
  for (const token of [
    "privacy.allowRules",
    "privacy.ignorePathRegexes",
    "audit.customChecks",
    "requirements",
    "requirementBlockAudit",
    'mode: "steer"',
    "handled-callback",
    "t3_queue",
    "--dedupe-mode list",
    "schemaVersion",
    "DRIVE_CODE_RECEIPT_LEGACY_SCHEMA",
    "manifest-clean",
    "upstreamShaParity",
    "supervisor-workflows",
    "agent-harness",
    "maxLivingDocBytes",
    "livingDocs",
    "references/",
    "web-session-handoff",
  ]) {
    assert.equal(v138UpgradeSection.includes(token), true, `v1.3.8 upgrade notes missing "${token}"`);
  }
  v138AssertLfHygiene("docs/how-to/upgrade-prompts.md", upgrade);
});

test("v1.3.8 Slice 6: example config and configuration/CLI reference document all new keys and nested contracts", () => {
  const example = JSON.parse(v138ReadRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(example.privacy, DEFAULT_HARNESS_CONFIG.privacy);
  assert.deepEqual(example.audit, DEFAULT_HARNESS_CONFIG.audit);
  assert.deepEqual(example.requirements, DEFAULT_HARNESS_CONFIG.requirements);
  assert.equal(example.audit.maxLivingDocBytes, 15360);
  assert.deepEqual(example.audit.livingDocs, ["TODO.md", "GOAL.md", "docs/progress/TODO.md", "docs/progress/GOAL.md"]);

  const cfgDoc = v138ReadRepoFile("docs/reference/configuration.md");
  for (const key of Object.keys(DEFAULT_HARNESS_CONFIG)) {
    assert.equal(cfgDoc.includes(`\`${key}\``), true, `configuration.md must document top-level key \`${key}\` with backticks`);
  }
  for (const nested of [
    "privacy.allowRules",
    "privacy.ignorePathRegexes",
    "audit.customChecks",
    "audit.maxLivingDocBytes",
    "audit.livingDocs",
    "requirements.operatorWordsPath",
    "requirements.archiveDir",
    "requirements.requirementDir",
    "requirements.goalPromptsPath",
    "requirements.ignorePathRegexes",
  ]) {
    assert.equal(cfgDoc.includes(nested), true, `configuration.md must document nested key "${nested}"`);
  }
  assert.equal(cfgDoc.includes("C:\\"), false, "configuration reference must not embed local machine paths");

  const cliDocParts = [v138ReadRepoFile("docs/reference/cli-tools.md")];
  const cliRefDir = path.join(REPO_ROOT, "docs", "reference", "cli");
  for (const entry of fs.readdirSync(cliRefDir).sort()) {
    if (entry.endsWith(".md")) cliDocParts.push(fs.readFileSync(path.join(cliRefDir, entry), "utf8"));
  }
  const cliDoc = cliDocParts.join("\n");
  for (const token of [
    "privacy.allowRules",
    "privacy.ignorePathRegexes",
    "audit.customChecks",
    "requirements",
    'mode: "steer"',
    "handled-callback",
    "schemaVersion",
    "DRIVE_CODE_RECEIPT_LEGACY_SCHEMA",
    "manifest-clean",
    "upstreamShaParity",
    "--dedupe-mode list",
    "maxLivingDocBytes",
    "livingDocs",
    "supervisor-workflows",
    "references/pre-live-audit.md",
    "agent-harness",
    "--tag v1.3.8",
    "--tag v1.3.7",
  ]) {
    assert.equal(cliDoc.includes(token), true, `CLI reference missing required token "${token}"`);
  }
  for (const token of ["privacy.allowRules", "privacy.ignorePathRegexes", "audit.customChecks", "requirements", 'mode: "steer"', "handled-callback", "schemaVersion", "DRIVE_CODE_RECEIPT_LEGACY_SCHEMA", "manifest-clean", "upstreamShaParity", "--dedupe-mode list", "maxLivingDocBytes", "livingDocs", "supervisor-workflows", "references/pre-live-audit.md", "agent-harness"]) {
    assert.equal(v138ReadRepoFile("scripts/verify-release.mjs").includes(token), true, `verify-release.mjs must enforce CLI doc token "${token}"`);
  }
});

test("v1.3.8 Slice 6: operator-words preserves P16/P17 verbatim, P20 recorded, and verify-release passes", () => {
  const operatorWords = v138ReadRepoFile("docs/reference/requirements/operator-words.md");
  const p16Start = operatorWords.indexOf("### P16 (2026-12-15 14:42 UTC)");
  const p17Start = operatorWords.indexOf("### P17 (2026-12-15 14:43 UTC)");
  const p18Start = operatorWords.indexOf("### P18 (");
  assert.equal(p16Start >= 0, true, "P16 heading must be present");
  assert.equal(p17Start > p16Start, true, "P17 must follow P16 chronologically");
  const p16Body = v138Squash(operatorWords.slice(p16Start, p17Start));
  const p17Body = v138Squash(operatorWords.slice(p17Start, p18Start === -1 ? operatorWords.length : p18Start));
  assert.equal(
    p16Body.includes(v138Squash("Many issues regarding the prompt engineering for agent-harness, so update v1.3.8 1. when i wrote the operator prompts, i mentioned web skills for reference, why is it called web skills here? it is just skills 2. for some unknown reason magic number`v1.3.7` gates is hardcoded into prompts, and i assume same hardcode is done for the internal toos, it should be called `agent-harness` gates 3. There are 8 web prompts, ideally there should be skill equivalent as well, so a user does not need to copy paste and rot the web context with same repeated copy of prompts, instead they can just reference the skill 4. the docs that get updated are bloated on every turn instead of having smaller dedicated docs and subfolders in gdrive")),
    true,
    "P16 directive must stay verbatim",
  );
  assert.equal(
    p17Body.includes(v138Squash("would you agree that the current web skills we have are word salads and break every possible prompt engineering good pratices? yes make it part of v1.3.8")),
    true,
    "P17 directive must stay verbatim",
  );
  assert.equal(operatorWords.includes("### P20 (2026-12-15 15:32 UTC)"), true, "P20 directive must be recorded");
  assert.equal(operatorWords.includes("what is this run 2,3,5 magic numbers? Absolute worst form of prompt engineering, this is anti pattern as well"), true, "P20 directive must stay verbatim");

  const res = spawnSync(process.execPath, ["scripts/verify-release.mjs", "--allow-untagged"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    timeout: 180000,
    windowsHide: true,
  });
  assert.equal(res.status, 0, `verify-release must pass:\n${res.stdout}\n${res.stderr}`);
  assert.match(res.stdout, /v1\.4\.0/);
  assert.match(res.stdout, /coverage=100%/);
  assert.match(res.stdout, /ascii-mjs=true/);
  assert.match(res.stdout, /diataxis=strict-ok/);
  assert.match(res.stdout, /deps=0/);
});
