// v1.4.0 release metadata, docs token coverage, operator-words P27, and
// verify-release parity tests.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";
import { DEFAULT_HARNESS_CONFIG } from "../harness/tools/harness-config.mjs";
import { scanTextForPrivacy } from "../harness/tools/privacy-scan.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readRepoFile = (rel) => fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");

const V140_TEST_SUITES = [
  "tests/v140-core.test.mjs",
  "tests/v140-templates-skills.test.mjs",
  "tests/v140-web-skills.test.mjs",
  "tests/v140-release.test.mjs",
];

const RELEASE_TOKENS = [
  "P27",
  "Lean Fast-Ship",
  "sub-5s",
  "<5s",
  "git diff --check",
  "privacy scan",
  "targeted tests",
  "operator-words.md",
  "audit --strict",
  "doctor --strict",
  "Diataxis",
  "Drive workspace scans",
  "ONLY at explicit milestone/release",
  "swarmRequireVerifier: false",
  "swarmRequireVerifier",
  "skip per-branch",
  "<=5 files",
  "doc/comment-only",
  "conflict syncs",
  "R2+",
  "green compiled/targeted tests",
  "task-first L3",
  "edit: deny",
  "ONLY functional bugs",
  "failing real tests",
  "silent CPU fallback",
  "unwired/default-OFF",
  "privacy/frozen-surface leaks",
  "merge conflicts",
  "never comments/doc phrasing",
  "tracked-source mtime <= binary mtime",
  "git ls-files",
  "excluding generated build manifests",
  ".cache/build-stamp.json",
  "input tree/dirty hash",
  "artifact SHA-256",
  "never walk gitignored paths",
  "never stamp only HEAD SHA",
  "HEAD SHA",
  "fresh-artifact",
  "--artifact",
  "--stamp",
  "--write",
  "--exclude",
  "FRESH_ARTIFACT_OK",
  "BUILD_STAMP_MISSING",
  "BUILD_STAMP_INVALID",
  "ARTIFACT_MISSING",
  "ARTIFACT_SHA_MISMATCH",
  "INPUT_TREE_CHANGED",
  "SOURCE_NEWER_THAN_ARTIFACT",
  "15m",
  "everyMs: 900000",
  "Always-ON 15m Single T3-Side",
  "root-bound",
  "projectId-pinned",
  "ALL_MILESTONES_VERIFIED_IDLE",
  "init-t3-supervisor",
  "SESSION_ROTATION_REQUIRED",
  "RESEARCH_STALE",
  "sessionActive",
  "frozenTelemetry",
  "mid-wave rotation",
  "t3_thread_list",
  "before settle",
  "Start-Sleep",
  "t3_thread_wait",
  "polling loops",
  "bounded retry",
  "KV-cache",
  "<= 80",
  "<= 4096",
  "240",
  "12288",
  "120",
  "8192",
  "tool-agnostic",
  "agent-overwatch",
  "overwatch.mjs",
  "agent-harness",
  "supervisor-workflows",
  "seven semantic",
  "P29",
  "P30",
  "mtimeDriftOnly",
  "strictMtime",
  "--strict-mtime",
  "gitlink",
  "submodule",
  "lstat",
  "stream-hash",
  "4 MiB",
  "HTTP 530",
  "Error 1033",
  "cloudflared",
  "30-60s",
  "Always-ON Single T3-Side Skeptical Supervisor",
  "column-0 /goal",
  "role omitted or general",
  "role trap",
  "VIOLATION",
  "2-tool",
  "run_command",
  "write_file",
  "read_image disabled",
  "exact image filename(s)",
  "Drive path(s)",
  "paste into chat",
  "never base64-stream",
  "operator image-paste",
  "20-prompt",
  "summary.md",
  "results/",
  "de-hardcode",
  "runtimeProof",
  "enabled: false",
  "requireAccelerator",
  "requiredRuntimes",
  "generic runtime capabilities",
  "no GPU assumptions",
  "forbiddenArtifactExts",
  "buildGateScripts",
  "cmakeGateScripts",
  "deprecated alias",
  "generic generated-build exclusions",
  "native /goal",
  "OpenCode/Codex/Claude",
  "/goal <pointer>",
  "<=500",
  "4,000",
  "[/goal](slashCommand;goal)",
  "/goal pause",
  "/goal resume",
  "/goal clear",
  "<=3",
  "disjoint",
  "single-owner hotspot config files",
  "package.json",
  "build configs",
  "schemas",
  "dependency-ordered sequential merges",
  "frontend/backend",
  ".cache/briefs/",
  "tests/v140-core.test.mjs",
  "tests/v140-templates-skills.test.mjs",
  "tests/v140-web-skills.test.mjs",
  "tests/v140-release.test.mjs",
  "docs/releases/v1.4.0.md",
  "15,360",
  "2026-12-19",
  "verify-release.mjs --tag v1.4.0 --allow-untagged",
];

const CFG_DOC_TOKENS = [
  "runtimeProof",
  "hosts",
  "requireAccelerator",
  "requiredRuntimes",
  "minGpuUtilizationPercent",
  "proofPath",
  "maxProofAgeHours",
  "generic runtime capabilities",
  "no GPU assumptions",
  "forbiddenArtifactExts",
  "buildGateScripts",
  "cmakeGateScripts",
  "deprecated alias",
  "fresh-artifact",
  "--artifact",
  "--stamp",
  "--write",
  "--exclude",
  "FRESH_ARTIFACT_OK",
  "BUILD_STAMP_MISSING",
  "BUILD_STAMP_INVALID",
  "ARTIFACT_MISSING",
  "ARTIFACT_SHA_MISMATCH",
  "INPUT_TREE_CHANGED",
  "SOURCE_NEWER_THAN_ARTIFACT",
  "FRESH_ARTIFACT_INVALID_ARGS",
  ".cache/build-stamp.json",
  "inputTreeHash",
  "git ls-files",
  "tracked-source mtime <= binary mtime",
  "never walk gitignored paths",
  "HEAD SHA",
  "--strict-mtime",
  "mtimeDriftOnly",
  "strictMtime",
  "gitlink",
  "submodule",
  "lstat",
  "stream",
  "4 MiB",
];

const CLI_DOC_TOKENS = [
  "fresh-artifact",
  "overwatch.mjs fresh-artifact",
  "--artifact",
  "--stamp",
  "--stamp <path>",
  "--write",
  "--exclude",
  "--exclude <glob>",
  "--strict-mtime",
  "mtimeDriftOnly",
  "strictMtime",
  "gitlink",
  "submodule",
  "lstat",
  "stream",
  "2-tool",
  "run_command",
  "write_file",
  "read_image",
  "buildGateScripts",
  "cmakeGateScripts",
  "forbiddenArtifactExts",
  "generic runtime capabilities",
  "FRESH_ARTIFACT_OK",
  "BUILD_STAMP_MISSING",
  "BUILD_STAMP_INVALID",
  "ARTIFACT_MISSING",
  "ARTIFACT_SHA_MISMATCH",
  "INPUT_TREE_CHANGED",
  "SOURCE_NEWER_THAN_ARTIFACT",
  "FRESH_ARTIFACT_INVALID_ARGS",
  ".cache/build-stamp.json",
  "inputTreeHash",
  "never walks gitignored paths",
  "HEAD SHA",
  "--lock-tier",
  "--provider-override",
  "--unlock",
  "--dry-run",
  "defaultOnWiring",
  "runtimeProof",
  "RUNTIME_CPU_FALLBACK",
  "--successor-running",
  "--violation",
  "VIOLATION_ESCALATION_REQUIRED",
];

function assertContainsAll(label, text, tokens) {
  for (const token of tokens) {
    assert.equal(text.includes(token), true, `${label} missing token "${token}"`);
  }
}

test("v1.4.0 release metadata: package/version, release notes, changelog, indexes, managed markers, docs, and verify-release parity", () => {
  assert.equal(PACKAGE_VERSION, "1.6.3");
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.6.3");
  for (const rel of V140_TEST_SUITES) {
    assert.equal(pkg.scripts.test.includes(rel), true, `npm test must run ${rel}`);
    assert.equal(pkg.scripts.test.split(rel).length - 1, 1, `${rel} must appear once in scripts.test`);
  }
  assert.equal(pkg.scripts.test.indexOf("tests/v1311-release.test.mjs") < pkg.scripts.test.indexOf("tests/v140-core.test.mjs"), true, "v140 suites append after historical suites");
  assert.equal(pkg.scripts.test.indexOf("tests/v140-core.test.mjs") < pkg.scripts.test.indexOf("tests/v140-templates-skills.test.mjs"), true);
  assert.equal(pkg.scripts.test.indexOf("tests/v140-templates-skills.test.mjs") < pkg.scripts.test.indexOf("tests/v140-web-skills.test.mjs"), true);
  assert.equal(pkg.scripts.test.indexOf("tests/v140-web-skills.test.mjs") < pkg.scripts.test.indexOf("tests/v140-release.test.mjs"), true);
  assert.equal(pkg.scripts.test.split("tests/v140-release.test.mjs").length - 1, 1, "tests/v140-release.test.mjs must appear once in scripts.test");
  assert.equal(readRepoFile("installer/version.mjs").includes("PACKAGE_VERSION"), true, "installer/version.mjs derives PACKAGE_VERSION from package.json");

  const releaseNotes = readRepoFile("docs/releases/v1.4.0.md");
  assert.equal(releaseNotes.startsWith("# Agent Overwatch v1.4.0 Release Notes\n"), true);
  assert.equal(releaseNotes.includes("- **Release Date:** 2026-12-19"), true);
  assert.equal(releaseNotes.includes("- **Tag:** `v1.4.0`"), true);
  for (const section of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(releaseNotes.includes(section), true, `docs/releases/v1.4.0.md missing "${section}"`);
  }
  assertContainsAll("docs/releases/v1.4.0.md", releaseNotes, RELEASE_TOKENS);
  assert.equal(/[^\x00-\x7F]/.test(releaseNotes), false, "docs/releases/v1.4.0.md must stay pure ASCII");
  assert.equal(releaseNotes.includes("\r"), false, "docs/releases/v1.4.0.md must use LF line endings");
  assert.equal(/[ \t]+\n/.test(releaseNotes), false, "docs/releases/v1.4.0.md must not carry trailing whitespace");
  assert.equal(releaseNotes.endsWith("\n"), true, "docs/releases/v1.4.0.md must end with a newline");
  const releasePrivacy = scanTextForPrivacy(releaseNotes, { allowTokens: [], identities: [] });
  assert.deepEqual(releasePrivacy, [], `docs/releases/v1.4.0.md must have 0 privacy leaks: ${JSON.stringify(releasePrivacy.slice(0, 3))}`);
  assert.equal(/(?:[A-Za-z]:\\\\|\\Users\\|\/home\/[A-Za-z0-9._-]+\/|\/Users\/[A-Za-z0-9._-]+\/)/.test(releaseNotes), false, "docs/releases/v1.4.0.md must not leak machine-local paths");

  const changelog = readRepoFile("CHANGELOG.md");
  assert.match(changelog, /^## \[1\.4\.0\] - 2026-12-19$/m);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.6.3...HEAD"), true);
  assert.equal(changelog.includes("[1.4.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.4.0"), true);
  assert.equal(changelog.includes("docs/releases/v1.4.0.md"), true);
  assert.equal(changelog.includes("tests/v140-*.test.mjs"), true);
  for (const rel of V140_TEST_SUITES) {
    assert.equal(changelog.includes(rel), true, `CHANGELOG must reference ${rel}`);
  }
  assert.equal(changelog.indexOf("## [1.4.0] - 2026-12-19") < changelog.indexOf("## [1.3.11] - 2026-12-18"), true);
  assert.equal(changelog.includes("[1.3.11]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.11"), true);
  assert.equal(changelog.includes("[1.3.10]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.10"), true);
  assert.equal(changelog.includes("## [1.3.10] - 2026-12-16"), true);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.4.0 Release Notes](releases/v1.4.0.md)"), true);
  assert.equal(docsReadme.indexOf("releases/v1.4.0.md") < docsReadme.indexOf("releases/v1.3.11.md"), true);
  assert.equal(docsReadme.indexOf("releases/v1.3.11.md") < docsReadme.indexOf("releases/v1.3.10.md"), true);

  const upgrade = readRepoFile("docs/how-to/upgrade-prompts.md");
  assert.equal(upgrade.includes("## v1.4.0 Upgrade Notes"), true);
  assert.equal(upgrade.indexOf("## v1.4.0 Upgrade Notes") < upgrade.indexOf("## v1.3.11 Upgrade Notes"), true);
  for (const token of [
    "stack-agnostic defaults",
    "runtimeProof",
    "declared hosts",
    "enable it only if",
    "forbiddenArtifactExts",
    "buildGateScripts",
    "cmakeGateScripts",
    "deprecated alias",
    "fresh-artifact",
    "tool-agnostic",
    "/goal <pointer>",
    "P29",
    "P30",
    "column-0 `/goal`",
    "role: \"general\"",
    "2-tool",
    "run_command",
    "write_file",
    "read_image",
    "HTTP 530",
    "Error 1033",
    "mtimeDriftOnly",
    "strictMtime",
    "--strict-mtime",
    "gitlink",
    "lstat",
    "[/goal](slashCommand;goal)",
    "Always-ON 15m Single T3-Side",
    "everyMs: 900000",
    "root-bound",
    "projectId-pinned",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "init-t3-supervisor",
    "audit --repo . --stage all --strict",
    "doctor --repo . --redact-paths --strict",
    "verify-release.mjs --tag v1.4.0 --allow-untagged",
  ]) {
    assert.equal(upgrade.includes(token), true, `docs/how-to/upgrade-prompts.md missing v1.4.0 upgrade token "${token}"`);
  }

  const quickstart = readRepoFile("docs/tutorials/quickstart.md");
  for (const token of [
    "v1.4.0",
    "verify-release.mjs --tag v1.4.0 --allow-untagged",
    "Lean Fast-Ship",
    "fresh-artifact",
    "--artifact",
    "--stamp",
    "--write",
    "--exclude",
    "FRESH_ARTIFACT_OK",
    "runtimeProof",
    "enabled: false",
    "forbiddenArtifactExts",
    "buildGateScripts",
    "cmakeGateScripts",
    "native `/goal`",
    "[/goal](slashCommand;goal)",
    "SESSION_ROTATION_REQUIRED",
    "RESEARCH_STALE",
    "Always-ON 15m Single T3-Side",
    "everyMs: 900000",
    "root-bound",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "init-t3-supervisor",
    "P29",
    "P30",
    "column-0 `/goal`",
    "role: \"general\"",
    "2-tool",
    "run_command",
    "write_file",
    "read_image",
    "HTTP 530",
    "mtimeDriftOnly",
    "strictMtime",
    "--strict-mtime",
    "gitlink",
    "lstat",
  ]) {
    assert.equal(quickstart.includes(token), true, `docs/tutorials/quickstart.md missing v1.4.0 token "${token}"`);
  }
  assert.equal(quickstart.includes("v1.3.11"), true, "quickstart must keep historical compatibility notes");

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.6.3" -->', `${rel} managed marker must be 1.6.3`);
  }

  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  const v140Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.4.0.md");
  const v1311Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.11.md");
  assert.equal(v140Index >= 0, true, "standingPureDocs must include docs/releases/v1.4.0.md");
  assert.equal(v140Index, v1311Index - 1, "v1.4.0 release notes must sit directly above v1.3.11");

  const readme = readRepoFile("README.md");
  assert.equal(Buffer.byteLength(readme, "utf8") <= 15360, true, `README.md must stay <= 15360 B (got ${Buffer.byteLength(readme, "utf8")} B)`);
  for (const token of [
    "releases/tag/v1.6.3",
    "Release v1.6.3",
    "git clone --branch v1.6.3 ",
    "verify-release.mjs --tag v1.6.3",
    "docs/releases/v1.6.3.md",
    "docs/releases/v1.6.2.md",
    "docs/releases/v1.6.1.md",
    "docs/releases/v1.6.0.md",
    "docs/releases/v1.5.3.md",
    "docs/releases/v1.5.2.md",
    "docs/releases/v1.5.1.md",
    "docs/releases/v1.5.0.md",
    "docs/releases/v1.4.0.md",
    "docs/releases/v1.3.11.md",
    "docs/releases/v1.3.10.md",
    "docs/releases/v1.3.9.md",
    "docs/releases/v1.3.8.md",
    "docs/releases/v1.3.7.md",
    "Lean Fast-Ship",
    "fresh-artifact",
    "swarmRequireVerifier: false",
    "tool-agnostic",
    "native `/goal`",
    "de-hardcoded",
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.4.0 token "${token}"`);
  }
  assert.equal(/[^\x00-\x7F]/.test(readme), false, "README.md must stay pure ASCII");
  assert.equal(readme.includes("\r"), false, "README.md must use LF line endings");
  assert.equal(readme.endsWith("\n"), true, "README.md must end with a newline");

  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(example, DEFAULT_HARNESS_CONFIG, "example config must stay in parity with DEFAULT_HARNESS_CONFIG");
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.runtimeProof, {
    enabled: false,
    hosts: [],
    requireAccelerator: false,
    requiredRuntimes: [],
    minGpuUtilizationPercent: 0,
    proofPath: ".cache/overwatch-runtime-proof.json",
    maxProofAgeHours: 24,
  });
  assert.deepEqual(example.runtimeProof, DEFAULT_HARNESS_CONFIG.runtimeProof);
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.forbiddenArtifactExts, []);
  assert.deepEqual(example.forbiddenArtifactExts, []);
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.buildGateScripts, []);
  assert.deepEqual(example.buildGateScripts, []);
  assert.equal(Object.prototype.hasOwnProperty.call(DEFAULT_HARNESS_CONFIG, "cmakeGateScripts"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(example, "cmakeGateScripts"), false);
  assert.equal(DEFAULT_HARNESS_CONFIG.swarmRequireVerifier, false);
  assert.equal(example.swarmRequireVerifier, false);

  const cfgDoc = readRepoFile("docs/reference/configuration.md");
  for (const key of Object.keys(DEFAULT_HARNESS_CONFIG)) {
    assert.equal(cfgDoc.includes(`\`${key}\``), true, `docs/reference/configuration.md must document "${key}"`);
  }
  assertContainsAll("docs/reference/configuration.md", cfgDoc, CFG_DOC_TOKENS);
  for (const token of ["DEFAULT_ON_WIRING_VIOLATION", "default-on-allow", "runtimeProof", "RUNTIME_CPU_FALLBACK", "lockedTier", "providerOverride", "repo-local-lock", "MODEL_TIER_LOCKED", "MODEL_TIER_UNLOCKED", "VIOLATION_ESCALATION_REQUIRED", "violationStreak", "violationCode"]) {
    assert.equal(cfgDoc.includes(token), true, `docs/reference/configuration.md missing historical token "${token}"`);
  }

  const cliDir = path.join(REPO_ROOT, "docs", "reference", "cli");
  const cliDocs = [
    readRepoFile("docs/reference/cli-tools.md"),
    ...fs.readdirSync(cliDir).filter((name) => name.endsWith(".md")).sort().map((name) => fs.readFileSync(path.join(cliDir, name), "utf8")),
  ].join("\n");
  assertContainsAll("CLI reference", cliDocs, CLI_DOC_TOKENS);
  assert.equal(readRepoFile("docs/reference/cli/overwatch-and-models.md").includes("overwatch.mjs fresh-artifact"), true, "overwatch-and-models.md must document fresh-artifact");
  assert.equal(readRepoFile("docs/reference/cli/overwatch-and-models.md").includes("FRESH_ARTIFACT_OK"), true);
  assert.equal(readRepoFile("docs/reference/cli-tools.md").includes("fresh-artifact"), true, "cli-tools.md must index fresh-artifact");

  const historical1311 = readRepoFile("docs/releases/v1.3.11.md");
  assert.equal(historical1311.startsWith("# Agent Overwatch v1.3.11 Release Notes\n"), true);
  assert.equal(historical1311.includes("P27") && historical1311.includes("Default-ON"), true);
  for (const rel of ["docs/releases/v1.3.10.md", "docs/releases/v1.3.9.md", "docs/releases/v1.3.8.md"]) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, ...rel.split("/"))), true, `${rel} must remain intact`);
  }

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verify-release failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.6.3");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.6.3.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);
  const tagged = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v1.6.3", allowUntagged: true });
  assert.equal(tagged.ok, true, `verify-release --tag v1.6.3 failed: ${tagged.errors.join("; ")}`);
  const verifySource = readRepoFile("scripts/verify-release.mjs");
  assert.equal(verifySource.includes('const CURRENT_RELEASE_VERSION = "1.6.3";'), true);
  assert.equal(verifySource.includes('const V140_RELEASE_DOC_REL = "docs/releases/v1.4.0.md";'), true);
  assert.equal(verifySource.includes('const V140_TEST_SUITE_REL = "tests/v140-release.test.mjs";'), true);
});

test("v1.4.0 operator-words: P27 verbatim preserved under 15360 B with zero privacy leaks", () => {
  const rel = "docs/reference/requirements/operator-words.md";
  const text = readRepoFile(rel);
  const bytes = Buffer.byteLength(text, "utf8");
  assert.equal(bytes < 15360, true, `${rel} must stay under 15360 B (got ${bytes} B)`);
  const heading = "### P27 (2026-12-18 12:02 UTC)";
  const headingIndex = text.indexOf(heading);
  assert.equal(headingIndex >= 0, true, `${rel} must preserve P27 heading`);
  const match = text.slice(headingIndex).match(/```text\n([\s\S]*?)\n```/);
  assert.ok(match, `${rel} P27 must keep a fenced text directive block`);
  assert.equal(
    match[1],
    [
      "check status,",
      "your entire agent-overwatch is a boilerplate ceremonial bottleneck",
      "https://drive.google.com/drive/folders/<REDACTED_DRIVE_FOLDER_ID>",
      "Aduit it",
      "Complete 1.3.11 and move on to lean 1.4.0 next",
      "only imporatnt stuff needs to be there, no ceremonial stuff",
    ].join("\n"),
    `${rel} must preserve the full verbatim P27 directive body`,
  );
  const p26Index = text.indexOf("### P26 (");
  assert.equal(p26Index > 0 && headingIndex > p26Index, true, "P27 must follow P26 chronologically");
  for (const id of ["P24", "P25", "P26"]) {
    assert.equal(text.includes(`### ${id} (`), true, `${rel} must preserve ${id}`);
  }
  const privacyFindings = scanTextForPrivacy(text, { allowTokens: [], identities: [] });
  assert.deepEqual(privacyFindings, [], `${rel} must have 0 privacy leaks`);
});

test("v1.4.0 native /goal and de-hardcode requirement tokens across release notes, docs, templates, and Web skills", () => {
  const releaseNotes = readRepoFile("docs/releases/v1.4.0.md");
  assertContainsAll("docs/releases/v1.4.0.md", releaseNotes, [
    "P27",
    "Lean Fast-Ship",
    "fresh-artifact",
    "tool-agnostic",
    "de-hardcode",
    "runtimeProof",
    "buildGateScripts",
    "cmakeGateScripts",
    "forbiddenArtifactExts",
    "native /goal",
    "OpenCode/Codex/Claude",
    "/goal <pointer>",
    "<=500",
    "4,000",
    "[/goal](slashCommand;goal)",
    "/goal pause",
    "/goal resume",
    "/goal clear",
  ]);
  const activationDocs = [
    "docs/how-to/upgrade-prompts.md",
    "docs/tutorials/quickstart.md",
    "docs/reference/configuration.md",
    "docs/reference/cli/overwatch-and-models.md",
    "docs/reference/cli-tools.md",
    "README.md",
  ];
  const docsBundle = activationDocs.map((rel) => readRepoFile(rel)).join("\n");
  assertContainsAll("active docs bundle", docsBundle, [
    "runtimeProof",
    "requireAccelerator",
    "requiredRuntimes",
    "generic runtime capabilities",
    "no GPU assumptions",
    "forbiddenArtifactExts",
    "buildGateScripts",
    "cmakeGateScripts",
    "fresh-artifact",
    "/goal <pointer>",
    "[/goal](slashCommand;goal)",
  ]);
  for (const rel of ["docs/how-to/upgrade-prompts.md", "docs/tutorials/quickstart.md"]) {
    const text = readRepoFile(rel);
    assertContainsAll(rel, text, [
      "runtimeProof",
      "enabled: false",
      "requireAccelerator",
      "requiredRuntimes",
      "forbiddenArtifactExts",
      "buildGateScripts",
      "cmakeGateScripts",
      "fresh-artifact",
      "/goal <pointer>",
      "[/goal](slashCommand;goal)",
      "no GPU assumptions",
    ]);
    assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure ASCII`);
    assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
  }

  const agentsTemplate = readRepoFile("harness/templates/AGENTS.md");
  assertContainsAll("harness/templates/AGENTS.md", agentsTemplate, [
    "/goal <pointer>",
    "<=500",
    "4,000",
    "[/goal](slashCommand;goal)",
    "/goal pause",
    "OpenCode/Codex/Claude",
    "generic defaults",
    "when project uses Drive/rclone",
  ]);
  const t3Template = readRepoFile("harness/templates/AGENTS.t3.md");
  assertContainsAll("harness/templates/AGENTS.t3.md", t3Template, [
    "/goal <pointer>",
    "<=500",
    "4,000",
    "/goal pause",
    "generic defaults",
    "when project uses Drive/rclone",
  ]);
  const theoAgents = readRepoFile("examples/theo-t3-recommended/AGENTS.md");
  assertContainsAll("examples/theo-t3-recommended/AGENTS.md", theoAgents, [
    "/goal",
    "<= 500",
    "swarmRequireVerifier: false",
    "generic defaults",
    "when separate frontend/backend or multiple remote build queues exist",
    "Fresh artifacts",
  ]);
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md", "examples/theo-t3-recommended/AGENTS.md"]) {
    const text = readRepoFile(rel);
    assert.equal(text.split("\n")[0], '<!-- overwatch:managed:start version="1.6.3" -->', `${rel} managed marker must be 1.6.3`);
    assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure ASCII`);
    assert.equal(text.includes("\r"), false, `${rel} must use LF line endings`);
  }
  const templateBundle = [agentsTemplate, t3Template, theoAgents].join("\n");
  assertContainsAll("AGENTS template bundle", templateBundle, [
    "generic defaults",
    "when project uses Drive/rclone",
    "when separate frontend/backend or multiple remote build queues exist",
    "swarmRequireVerifier: false",
    "tracked-source mtime <= binary mtime",
    "git ls-files",
    ".cache/build-stamp.json",
    "artifact SHA-256",
    "never walk gitignored paths",
    "never stamp only HEAD SHA",
  ]);

  const skillsRoot = path.join(REPO_ROOT, "orchestrator", "skills");
  const walk = (dir, out = []) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, out);
      else if (entry.isFile() && entry.name.endsWith(".md")) out.push(full);
    }
    return out;
  };
  const webSkillBundle = walk(skillsRoot).map((full) => fs.readFileSync(full, "utf8")).join("\n");
  assertContainsAll("orchestrator/skills markdown bundle", webSkillBundle, [
    "T3 Code natively supports `/goal` on OpenCode, Codex, and Claude",
    "/goal <pointer>",
    "<=500",
    "4,000",
    "[/goal](slashCommand;goal)",
    "/goal pause",
    "/goal resume",
    "/goal clear",
    "runtimeProof.hosts",
    "when hosts/capabilities are declared",
    "when target hosts/capabilities are declared",
    "required runtime capabilities",
    "when multiple queues exist",
    "when project uses Drive/rclone",
    "clean `.cache/briefs/` after use",
  ]);
  assert.equal(/(agent-overwatch|overwatch\.mjs|agent-harness)/i.test(webSkillBundle), false, "bundled Web skills must stay tool-agnostic");
  const supervisorRefs = fs.readdirSync(path.join(skillsRoot, "supervisor-workflows", "references")).filter((name) => name.endsWith(".md")).sort();
  assert.deepEqual(supervisorRefs, [
    "deep-compliance-audit.md",
    "hourly-wakeup.md",
    "init-t3-supervisor.md",
    "pre-live-audit.md",
    "research-and-plan.md",
    "supervision-check.md",
    "unattended-wakeup.md",
  ]);
  assert.equal(fs.existsSync(path.join(skillsRoot, "supervisor-workflows", "references", "harness-upgrade.md")), false);
});
