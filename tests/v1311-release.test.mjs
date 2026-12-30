// v1.3.11 release metadata, docs token coverage, operator-words P27, and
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

const CLI_DOC_TOKENS = [
  "--lock-tier",
  "--provider-override",
  "--unlock",
  "--dry-run",
  "lock-tier",
  "provider-override",
  "lockedTier",
  "providerOverride",
  "repo-local-lock",
  "MODEL_TIER_LOCKED",
  "MODEL_TIER_UNLOCKED",
  "defaultOnWiring",
  "auditDefaultOnWiring",
  "audit.defaultOnWiring",
  "DEFAULT_ON_WIRING_VIOLATION",
  "default-on-wiring",
  "default-on-allow",
  "runtimeProof",
  "hosts",
  "requireAccelerator",
  "requiredRuntimes",
  "minGpuUtilizationPercent",
  "proofPath",
  "maxProofAgeHours",
  "RUNTIME_PROOF_MISSING",
  "RUNTIME_PROOF_INVALID",
  "RUNTIME_PROOF_MISSING_HOST",
  "RUNTIME_PROOF_STALE",
  "RUNTIME_ACCELERATOR_UNLINKED",
  "RUNTIME_GPU_IDLE",
  "RUNTIME_CPU_FALLBACK",
  "--successor-running",
  "--violation",
  "SUCCESSOR_NOT_RUNNING",
  "VIOLATION_ESCALATION_REQUIRED",
  "violationStreak",
  "violationCode",
];

test("v1.3.11 release metadata: package/version, release notes, changelog, indexes, managed markers, docs, and verify-release parity", () => {
  assert.equal(PACKAGE_VERSION, "1.6.3");
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.6.3");
  for (const rel of [
    "tests/v1311-default-on-wiring.test.mjs",
    "tests/v1311-model-lock.test.mjs",
    "tests/v1311-runtime-and-session-gates.test.mjs",
    "tests/v1311-skills-guidance.test.mjs",
    "tests/v1311-release.test.mjs",
  ]) {
    assert.equal(pkg.scripts.test.includes(rel), true, `npm test must run ${rel}`);
    assert.equal(pkg.scripts.test.split(rel).length - 1, 1, `${rel} must appear once in scripts.test`);
  }
  assert.equal(readRepoFile("installer/version.mjs").includes("PACKAGE_VERSION"), true, "installer/version.mjs derives PACKAGE_VERSION from package.json");

  const releaseNotes = readRepoFile("docs/releases/v1.3.11.md");
  assert.equal(releaseNotes.startsWith("# Agent Overwatch v1.3.11 Release Notes\n"), true);
  assert.equal(releaseNotes.includes("- **Release Date:** 2026-12-18"), true);
  assert.equal(releaseNotes.includes("- **Tag:** `v1.3.11`"), true);
  for (const section of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(releaseNotes.includes(section), true, `docs/releases/v1.3.11.md missing "${section}"`);
  }
  for (const token of [
    "P27",
    "Default-ON",
    "auditDefaultOnWiring",
    "audit.defaultOnWiring",
    "DEFAULT_ON_WIRING_VIOLATION",
    "default-on-wiring",
    "default-on-allow",
    "runtimeProof",
    "hosts",
    "requireAccelerator",
    "requiredRuntimes",
    "minGpuUtilizationPercent",
    "proofPath",
    "maxProofAgeHours",
    "RUNTIME_PROOF_MISSING",
    "RUNTIME_PROOF_INVALID",
    "RUNTIME_PROOF_MISSING_HOST",
    "RUNTIME_PROOF_STALE",
    "RUNTIME_ACCELERATOR_UNLINKED",
    "RUNTIME_GPU_IDLE",
    "RUNTIME_CPU_FALLBACK",
    "Never-Blame-Input",
    "Cold-Start Launchability",
    "--successor-running",
    "SUCCESSOR_NOT_RUNNING",
    "--violation",
    "VIOLATION_ESCALATION_REQUIRED",
    "violationStreak",
    "violationCode",
    "--lock-tier",
    "--provider-override",
    "--unlock",
    "--dry-run",
    "lockedTier",
    "providerOverride",
    "repo-local-lock",
    "MODEL_TIER_LOCKED",
    "MODEL_TIER_UNLOCKED",
    "<= 12-15",
    "Always allow",
    "<= 20",
    "100+",
    "v1.3.10 R3 P3",
    "runtimeMode",
    "five standing Skills",
    "raw `.md` Drive `INDEX.md`",
    "docs/README.md",
    "docs/releases/v1.3.11.md",
    "tests/v1311-release.test.mjs",
    "15,360",
  ]) {
    assert.equal(releaseNotes.includes(token), true, `docs/releases/v1.3.11.md missing "${token}"`);
  }
  assert.equal(/[^\x00-\x7F]/.test(releaseNotes), false, "docs/releases/v1.3.11.md must stay pure ASCII");
  assert.equal(releaseNotes.includes("\r"), false, "docs/releases/v1.3.11.md must use LF line endings");
  assert.equal(releaseNotes.endsWith("\n"), true, "docs/releases/v1.3.11.md must end with a newline");

  const changelog = readRepoFile("CHANGELOG.md");
  assert.match(changelog, /^## \[1\.3\.11\] - 2026-12-18$/m);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.6.3...HEAD"), true);
  assert.equal(changelog.includes("[1.3.11]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.11"), true);
  assert.equal(changelog.includes("docs/releases/v1.3.11.md"), true);
  assert.equal(changelog.indexOf("## [1.3.11] - 2026-12-18") < changelog.indexOf("## [1.3.10] - 2026-12-16"), true);
  assert.equal(changelog.includes("[1.3.10]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.10"), true);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.3.11 Release Notes](releases/v1.3.11.md)"), true);
  assert.equal(docsReadme.indexOf("releases/v1.3.11.md") < docsReadme.indexOf("releases/v1.3.10.md"), true);

  const upgrade = readRepoFile("docs/how-to/upgrade-prompts.md");
  assert.equal(upgrade.includes("## v1.3.11 Upgrade Notes"), true);
  assert.equal(upgrade.indexOf("## v1.3.11 Upgrade Notes") < upgrade.indexOf("## v1.3.10 Upgrade Notes"), true);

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
  const v1310Index = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.3.10.md");
  assert.equal(v140Index >= 0, true, "standingPureDocs must include docs/releases/v1.4.0.md");
  assert.equal(v1311Index >= 0, true, "standingPureDocs must include docs/releases/v1.3.11.md");
  assert.equal(v140Index, v1311Index - 1, "v1.4.0 release notes must sit directly above v1.3.11");
  assert.equal(v1311Index, v1310Index - 1, "v1.3.11 release notes must sit directly above v1.3.10");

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
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.4.0 token "${token}"`);
  }

  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(example.audit, DEFAULT_HARNESS_CONFIG.audit);
  assert.deepEqual(example.runtimeProof, DEFAULT_HARNESS_CONFIG.runtimeProof);
  const cfgDoc = readRepoFile("docs/reference/configuration.md");
  for (const key of [
    "audit.defaultOnWiring",
    "defaultOnWiring",
    "DEFAULT_ON_WIRING_VIOLATION",
    "default-on-allow",
    "runtimeProof",
    "hosts",
    "requireAccelerator",
    "requiredRuntimes",
    "minGpuUtilizationPercent",
    "proofPath",
    "maxProofAgeHours",
    "lockedTier",
    "providerOverride",
    "repo-local-lock",
    "MODEL_TIER_LOCKED",
    "MODEL_TIER_UNLOCKED",
    "SUCCESSOR_NOT_RUNNING",
    "VIOLATION_ESCALATION_REQUIRED",
    "violationStreak",
    "violationCode",
  ]) {
    assert.equal(cfgDoc.includes(key), true, `docs/reference/configuration.md missing "${key}"`);
  }

  const cliDir = path.join(REPO_ROOT, "docs", "reference", "cli");
  const cliDocs = [
    readRepoFile("docs/reference/cli-tools.md"),
    ...fs.readdirSync(cliDir).filter((name) => name.endsWith(".md")).sort().map((name) => fs.readFileSync(path.join(cliDir, name), "utf8")),
  ].join("\n");
  for (const token of CLI_DOC_TOKENS) {
    assert.equal(cliDocs.includes(token), true, `CLI reference must document "${token}"`);
  }

  const historical = readRepoFile("docs/releases/v1.3.10.md");
  assert.equal(historical.startsWith("# Agent Overwatch v1.3.10 Release Notes\n"), true);
  assert.equal(historical.includes("P24") && historical.includes("P25") && historical.includes("P26"), true);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.9.md")), true);

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verify-release failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.6.3");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.6.3.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);
});

test("v1.3.11 operator-words: P27 verbatim recorded under 15360 B with zero privacy leaks", () => {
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

test("v1.3.11 active docs and tutorials document runtime proof, quota lock, session flags, and reply caps", () => {
  const howToDocs = [
    "docs/how-to/supervise-from-web-ai.md",
    "docs/how-to/rotate-sessions-safely.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/how-to/web-supervision-schedule.md",
    "docs/how-to/run-an-opt-in-swarm.md",
    "docs/how-to/web-supervisor-prompts.md",
    "docs/how-to/operator-prompting-guide.md",
  ];
  for (const rel of howToDocs) {
    const text = readRepoFile(rel);
    for (const token of ["runtimeProof", "--lock-tier", "--successor-running", "--violation", "VIOLATION_ESCALATION_REQUIRED", "<= 12-15", "Always allow", "<= 20"]) {
      assert.equal(text.includes(token), true, `${rel} missing v1.3.11 guidance token "${token}"`);
    }
    assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure ASCII`);
    assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
  }
  const explanationChecks = {
    "docs/explanation/multi-stage-audit-and-invariants.md": ["audit.defaultOnWiring", "default-on-allow", "runtimeProof", "RUNTIME_CPU_FALLBACK", "Never-Blame-Input", "Cold-Start Launchability", "Launch-Successor-Before-Settle", "--successor-running", "--violation", "VIOLATION_ESCALATION_REQUIRED", "<= 12-15"],
    "docs/explanation/multi-project-compute-policy.md": ["runtimeProof", "RUNTIME_CPU_FALLBACK", "pre-staged"],
    "docs/explanation/recovery-taxonomy.md": ["VIOLATION_ESCALATION_REQUIRED", "SUCCESSOR_NOT_RUNNING", "RUNTIME_CPU_FALLBACK"],
    "docs/explanation/why-dedicated-cron-and-rotation.md": ["t3_thread_list", "--successor-running", "VIOLATION_ESCALATION_REQUIRED", "<= 12-15", "Always allow", "100+"],
    "docs/explanation/context-architecture-and-skills.md": ["Always allow", "<= 20", "<= 12-15", "--lock-tier", "runtimeProof"],
    "docs/explanation/context-engineering.md": ["Always allow", "<= 20", "<= 12-15", "VIOLATION_ESCALATION_REQUIRED"],
  };
  for (const [rel, tokens] of Object.entries(explanationChecks)) {
    const text = readRepoFile(rel);
    for (const token of tokens) {
      assert.equal(text.includes(token), true, `${rel} missing v1.3.11 explanation token "${token}"`);
    }
  }
  const quickstart = readRepoFile("docs/tutorials/quickstart.md");
  for (const token of ["runtimeProof", "audit.defaultOnWiring", "--successor-running", "--violation", "--lock-tier", "--provider-override", "--unlock", "--dry-run", "verify-release.mjs --tag v1.4.0 --allow-untagged"]) {
    assert.equal(quickstart.includes(token), true, `docs/tutorials/quickstart.md missing v1.3.11 token "${token}"`);
  }
});
