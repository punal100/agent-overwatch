import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";
import { listTrackedFiles, scanTrackedFilesForPrivacy, scanTextForPrivacy } from "../harness/tools/privacy-scan.mjs";
import { cleanGitEnv } from "../harness/tools/harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function runGit(cwd, args) {
  const res = spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true, env: cleanGitEnv() });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  return res.stdout;
}

// Isolated release-verification fixture: a committed git repository with NO tags. It copies the
// real documentation coverage files and builds the minimal changelog/release notes so only the
// local-tag gate can fail, never the surrounding release invariants.
function createUntaggedReleaseRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-release-untagged-"));
  for (const rel of [
    "docs/releases",
    "docs/reference/requirements",
    "docs/research",
    "docs/how-to",
    "gsd-companion/docs",
    "gsd-companion/skills/supervising-cockpit/references",
    "gsd-companion/skills/auditing-visual-ui",
    "gsd-companion/skills/syncing-drive-research",
    "gsd-companion/local-skills/orchestrating-gsd",
    "gsd-companion/local-skills/verifying-live-ui/references",
    "gsd-companion/local-skills/improving-autonomously/references",
    "gsd-companion/templates/testing-and-verification",
    "gsd-companion/prompts/web",
    "gsd-companion/prompts/t3",
    "harness/templates",
    "tests",
  ]) {
    fs.mkdirSync(path.join(dir, rel), { recursive: true });
  }
  fs.writeFileSync(
    path.join(dir, "package.json"),
    `${JSON.stringify({
      name: "release-probe",
      version: PACKAGE_VERSION,
      description: "Isolated untagged release verification fixture.",
      engines: { node: ">=20.0.0" },
      scripts: { test: "node --test tests/v1310-prompt-hygiene-and-t3-efficiency.test.mjs tests/v1311-release.test.mjs tests/v140-core.test.mjs tests/v140-templates-skills.test.mjs tests/v140-web-skills.test.mjs tests/v140-release.test.mjs tests/v150-gsd-companion.test.mjs tests/v160-remediation-tracks.test.mjs" },
      files: ["gsd-companion/"],
    }, null, 2)}\n`,
    "utf8",
  );
  fs.writeFileSync(
    path.join(dir, "CHANGELOG.md"),
    [
      "# Changelog",
      "",
      "Keep a Changelog format with Semantic Versioning adherence.",
      "",
      "## [Unreleased]",
      "",
      `## [${PACKAGE_VERSION}] - 2026-01-01`,
      "",
      "- Fixture entry.",
      "",
      `[Unreleased]: https://github.com/example/release-probe/compare/v${PACKAGE_VERSION}...HEAD`,
      `[${PACKAGE_VERSION}]: https://github.com/example/release-probe/releases/tag/v${PACKAGE_VERSION}`,
      "",
    ].join("\n"),
    "utf8",
  );
  for (const rel of [
    "docs/reference/configuration.md",
    "docs/reference/cli-tools.md",
    "docs/reference/maintainer-coding-standard.md",
    "docs/reference/cause-effect-and-operator-words-matrix.md",
    "docs/reference/operator-words-compliance-ledger.md",
    "docs/reference/requirements/operator-words-part-2.md",
    "docs/reference/requirements/operator-words-part-3.md",
    "docs/research/2026-12-27-operator-goal-prompts-sanitized-archive.md",
    "docs/research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md",
    "docs/research/2026-12-28-9h-unattended-gsd-postmortem-audit.md",
    "docs/research/2026-12-29-delusional-prompting-and-blind-skill-evals.md",
    "docs/research/2026-12-30-blind-qa-telemetry-and-anti-impossible-hard-brakes.md",
    "docs/how-to/operator-prompting-guide.md",
    `docs/releases/v${PACKAGE_VERSION}.md`,
    "docs/releases/v1.6.2.md",
    "docs/releases/v1.6.1.md",
    "docs/releases/v1.6.0.md",
    "docs/releases/v1.5.3.md",
    "docs/releases/v1.5.2.md",
    "docs/releases/v1.5.1.md",
    "docs/releases/v1.5.0.md",
    "docs/releases/v1.4.0.md",
    "docs/releases/v1.3.11.md",
    "gsd-companion/docs/authoring-guide.md",
    "gsd-companion/skills/INSTRUCTIONS-FOR-GEMINI.md",
    "gsd-companion/skills/supervising-cockpit/SKILL.md",
    "gsd-companion/skills/supervising-cockpit/references/routing-and-gates.md",
    "gsd-companion/skills/supervising-cockpit/references/session-handoff.md",
    "gsd-companion/skills/auditing-visual-ui/SKILL.md",
    "gsd-companion/skills/syncing-drive-research/SKILL.md",
    "gsd-companion/local-skills/orchestrating-gsd/SKILL.md",
    "gsd-companion/local-skills/verifying-live-ui/SKILL.md",
    "gsd-companion/local-skills/verifying-live-ui/references/layered-qa-and-telemetry.md",
    "gsd-companion/local-skills/improving-autonomously/SKILL.md",
    "gsd-companion/local-skills/improving-autonomously/references/autonomous-loop.md",
    "gsd-companion/local-skills/improving-autonomously/references/feasibility-and-circuit-breakers.md",
    "gsd-companion/templates/testing-and-verification/README.md",
    "gsd-companion/prompts/web/launch-self-improvement.md",
    "gsd-companion/prompts/web/handoff-dump.md",
    "gsd-companion/prompts/web/handoff-resume.md",
    "gsd-companion/prompts/web/approve-execution.md",
    "gsd-companion/prompts/web/probe-and-triage-ui.md",
    "gsd-companion/prompts/web/reconstruct-requirements.md",
    "gsd-companion/prompts/web/audit-wiring.md",
    "gsd-companion/prompts/web/audit-test-cache.md",
    "gsd-companion/prompts/web/check-workstation.md",
    "gsd-companion/prompts/web/cleanup-codebase.md",
    "gsd-companion/prompts/web/cleanup-threads.md",
    "gsd-companion/prompts/web/launch-experiment.md",
    "gsd-companion/prompts/web/split-workstreams.md",
    "gsd-companion/prompts/web/upgrade-gsd.md",
    "gsd-companion/prompts/t3/improve-autonomously.md",
    "gsd-companion/prompts/t3/probe-and-fix-ui.md",
    "gsd-companion/prompts/t3/audit-wiring.md",
    "gsd-companion/prompts/t3/run-experiment.md",
    "gsd-companion/prompts/t3/split-workstreams.md",
    "tests/v1310-prompt-hygiene-and-t3-efficiency.test.mjs",
    "tests/v1311-release.test.mjs",
    "tests/v140-release.test.mjs",
    "tests/v150-gsd-companion.test.mjs",
    "tests/v160-remediation-tracks.test.mjs",
    "harness/templates/.agent-harness.example.json",
  ]) {
    fs.copyFileSync(path.join(REPO_ROOT, rel), path.join(dir, rel));
  }
  const cliRefSource = path.join(REPO_ROOT, "docs", "reference", "cli");
  if (fs.existsSync(cliRefSource)) {
    fs.cpSync(cliRefSource, path.join(dir, "docs", "reference", "cli"), { recursive: true });
  }
  runGit(dir, ["init"]);
  runGit(dir, ["add", "-A"]);
  runGit(dir, ["-c", "user.name=Release Probe", "-c", "user.email=release-probe@example.com", "commit", "-m", "chore: untagged release fixture"]);
  return dir;
}

test("release integrity, SemVer tag parity, 100% CLI/config documentation coverage, and tracked-tree privacy pass", () => {
  assert.equal(PACKAGE_VERSION, "1.6.3");
  const okRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: `v${PACKAGE_VERSION}` });
  assert.equal(okRes.ok, true, `release errors: ${okRes.errors.join("; ")}`);
  assert.equal(okRes.privacy.findings.length, 0);
  assert.equal(okRes.privacy.truncated, false);
  assert.ok(okRes.diataxis && okRes.diataxis.ok === true, "strict Diataxis check must pass in verifyReleaseIntegrity");

  const untaggedRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(untaggedRes.ok, true, `allowUntagged errors: ${untaggedRes.errors.join("; ")}`);

  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  assert.equal(pkg.version, "1.6.3");
  assert.equal(pkg.files.includes("examples/"), true, "package files must ship the example sets");
  assert.equal(pkg.files.includes("orchestrator/"), true, "package files must ship orchestrator skills and references");

  const v138Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.8.md"), "utf8");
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
    assert.equal(v138Notes.includes(token), true, `v1.3.8 release notes missing required token: ${token}`);
  }

  const v137Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.7.md"), "utf8");
  for (const token of [
    "SESSION_COMPACTED",
    "STALE_QUEUE_CALLBACKS",
    "--compacted",
    "--queued-stale",
    "QUEUE_CLEANUP",
    "DRIVE_RECEIPT",
    "ORCHESTRATOR_GATE",
    "STALL_&_PARALLEL",
    "EXTERNAL_SEARCH",
    "RESEARCH_EVIDENCE",
    "Provider-Blip Hysteresis",
    "Omission Audit",
    "Fresh-Artifact Check",
  ]) {
    assert.equal(v137Notes.includes(token), true, `v1.3.7 release notes missing required token: ${token}`);
  }

  const v136Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.6.md"), "utf8");
  for (const token of [
    "trimSnippet",
    "Node 24/25",
    "isKillableChildProcess",
    "cleanupTrackedProbes",
    "repoRoot",
    "drive-code-sync.mjs",
    "_DRIVE_SYNC_RECEIPT.json",
    "_COMPLETE.json",
    "rclone dedupe --dedupe-mode list",
    "property `17`",
    "property `18`",
    "property `19`",
    "tests/v136-drive-sync-hardening.test.mjs",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
    "SCCACHE_DIR",
    "operator-words.md",
    "Split-by-Audit-Type",
    "v1.3.6",
  ]) {
    assert.equal(v136Notes.includes(token), true, `v1.3.6 release notes missing required token: ${token}`);
  }

  const v135Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.5.md"), "utf8");
  for (const token of [
    "cron-governance",
    "build-cache-env",
    "stale-worktrees",
    "overwatch.mjs doctor",
    "--strict",
    "--redact-paths",
    "tests/v135-doctor-hardening.test.mjs",
    "tests/properties.test.mjs",
    "DEFAULT_T3_CRON_INTERVAL_MS",
    "SCCACHE_DIR",
    "RUSTC_WRAPPER",
    "CMAKE_*_COMPILER_LAUNCHER",
    "worktreeReport",
    "auditStaleWorktrees",
    "operator-words.md",
  ]) {
    assert.equal(v135Notes.includes(token), true, `v1.3.5 release notes missing required token: ${token}`);
  }

  const v134Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.4.md"), "utf8");
  for (const token of [
    "overwatch.mjs prompt",
    "web-handoff",
    "web-session-handoff",
    "web-session-handoff.md",
    "tests/v134-web-handoff.test.mjs",
    "--brief-out",
    "< 500",
    "operator-words.md",
  ]) {
    assert.equal(v134Notes.includes(token), true, `v1.3.4 release notes missing required token: ${token}`);
  }

  const v133Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.3.md"), "utf8");
  for (const token of [
    "overwatch.mjs prompt",
    "web-instructions",
    "web-custom-instructions.md",
    "overwatch.mjs session-record",
    "sessionHealth",
    "requirementBlockAudit",
    "--brief-out",
    "tests/v133-lifecycle.test.mjs",
    "t3-self-rotation-and-cron.md",
    "web-supervision-schedule.md",
  ]) {
    assert.equal(v133Notes.includes(token), true, `v1.3.3 release notes missing required token: ${token}`);
  }

  const v132Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.2.md"), "utf8");
  for (const token of [
    "overwatch.mjs audit",
    "agent-overwatch audit",
    "`hardcodeAudit`",
    "`diataxisEnforce`",
    "tests/properties.test.mjs",
    "`clig.dev`",
    "multi-stage-audit-and-invariants.md",
    "--allow-untagged",
  ]) {
    assert.equal(v132Notes.includes(token), true, `v1.3.2 release notes missing required token: ${token}`);
  }

  const v131Notes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.1.md"), "utf8");
  for (const token of [
    "overwatch:managed:start",
    "overwatch:managed:end",
    "`cockpit`",
    "`t3.mode`",
    "`verifyHooks`",
    "`privacyAllow`",
    "`forbiddenHarnessTerms`",
    "`.agent-harness.manifest.json`",
    "`overwatch.mjs verify`",
    "overwatch.mjs init",
    "overwatch.mjs adopt",
    "overwatch.mjs upgrade",
    "`.git/index.lock`",
    "`T3: MCP`",
    "`*.t3.codes`",
    "`T3_CORE_TOOL_FILES`",
  ]) {
    assert.equal(v131Notes.includes(token), true, `v1.3.1 release notes missing required token: ${token}`);
  }

  const releaseNotes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.3.0.md"), "utf8");
  for (const token of [
    "Theo T3 Code Cockpit",
    "`t3-ctl.mjs`",
    "`report.t3`",
    "`overwatch t3 <flags>`",
    "`t3-code-agent`",
    "OpenCode CLI Transport Fallback",
    "`--transport <auto|http|cli>`",
    "`OPENCODE_BIN`",
    "`UNSUPPORTED_SHIM`",
    "Generic Opt-In Swarm Overlay",
    "`swarmEnabled: false`",
    `\`swarmConcurrencyMode: "demand"\``,
    "`swarmMinConcurrentSessions: null`",
    "`swarmMaxConcurrentSessions: null`",
    "`swarm-plan.mjs --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe>`",
    "`SWARM_TOS_VIOLATION`",
    "`schedule_task`",
    "`freshSession: true`",
    "`watch_pull_request`",
    "`theo-t3-recommended/`",
    "`single-harness-non-t3/`",
    "`combined-harness-non-t3/`",
    "`inbox-watchdog.mjs --wait`",
    "`launch --plan`",
    "`AppData/Local`",
    "`examples/README.md`",
    "Carried-Forward Invariants",
  ]) {
    assert.equal(releaseNotes.includes(token), true, `v1.3.0 release notes missing required token: ${token}`);
  }

  const mismatchRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v9.9.9" });
  assert.equal(mismatchRes.ok, false);
  assert.match(mismatchRes.errors.join(" "), /does not match package\.json version/);

  // CLI option hygiene and --allow-untagged enforcement.
  const verifyScript = path.join(REPO_ROOT, "scripts", "verify-release.mjs");
  const missingTagVal = spawnSync(process.execPath, [verifyScript, "--tag"], { encoding: "utf8", windowsHide: true });
  assert.equal(missingTagVal.status, 1);
  assert.match(missingTagVal.stderr, /Missing value for --tag/);
  const missingRepoVal = spawnSync(process.execPath, [verifyScript, "--repo", "--allow-untagged"], { encoding: "utf8", windowsHide: true });
  assert.equal(missingRepoVal.status, 1);
  assert.match(missingRepoVal.stderr, /Missing value for --repo/);
  const untaggedCli = spawnSync(process.execPath, [verifyScript, "--tag", `v${PACKAGE_VERSION}`, "--allow-untagged"], { encoding: "utf8", windowsHide: true });
  assert.equal(untaggedCli.status, 0, `expected --tag --allow-untagged exit 0: ${untaggedCli.stderr}`);
  assert.match(untaggedCli.stdout, /untagged-ok/);

  // P2-3: requiring a local git tag that does not exist must ALWAYS fail closed. Proven inside an
  // isolated untagged repository so the result never depends on the developer's local tags.
  const untaggedRepo = createUntaggedReleaseRepo();
  try {
    const localTagList = runGit(untaggedRepo, ["tag", "-l"]).trim();
    assert.equal(localTagList, "", "isolated fixture must start with zero git tags");
    const nonexistentTagRes = verifyReleaseIntegrity({
      repoRoot: untaggedRepo,
      expectedTag: `v${PACKAGE_VERSION}`,
      allowUntagged: false,
      requireGitTag: true,
    });
    assert.equal(nonexistentTagRes.ok, false, "requireGitTag without a local tag must fail closed");
    assert.match(nonexistentTagRes.errors.join(" "), /does not exist locally/);
    const missingLocalTagCli = spawnSync(
      process.execPath,
      [verifyScript, "--repo", untaggedRepo, "--tag", `v${PACKAGE_VERSION}`],
      { encoding: "utf8", windowsHide: true, env: cleanGitEnv() },
    );
    assert.equal(missingLocalTagCli.status, 1, "verify-release.mjs --tag vX.Y.Z without --allow-untagged must exit 1 when untagged");
    assert.match(missingLocalTagCli.stderr, /--allow-untagged/);

    const untaggedAllowedRes = verifyReleaseIntegrity({
      repoRoot: untaggedRepo,
      expectedTag: `v${PACKAGE_VERSION}`,
      allowUntagged: true,
      requireGitTag: true,
    });
    assert.equal(untaggedAllowedRes.ok, true, `allowUntagged must bypass the tag gate: ${untaggedAllowedRes.errors.join("; ")}`);

    // P2-3 cleanGitEnv hardening: an inherited GIT_DIR must never hide a real local tag.
    runGit(untaggedRepo, ["tag", `v${PACKAGE_VERSION}`]);
    const previousGitDir = process.env.GIT_DIR;
    process.env.GIT_DIR = path.join(untaggedRepo, "does-not-exist", ".git");
    try {
      const taggedRes = verifyReleaseIntegrity({
        repoRoot: untaggedRepo,
        expectedTag: `v${PACKAGE_VERSION}`,
        allowUntagged: false,
        requireGitTag: true,
      });
      assert.equal(taggedRes.ok, true, `cleanGitEnv must ignore inherited GIT_DIR: ${taggedRes.errors.join("; ")}`);
    } finally {
      if (previousGitDir === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = previousGitDir;
    }
  } finally {
    fs.rmSync(untaggedRepo, RM_OPTS);
  }

  // Positive detection: real-looking leaks must fail, documentation placeholders must pass.
  assert.equal(scanTrackedFilesForPrivacy(REPO_ROOT, { trackedOnly: true }).findings.length, 0);
  const fakeLeak = scanTextForPrivacy(
    `Inspect ${["D:", "Projects", "secret-app"].join("/")} and ${["", "home", "realname", "app"].join("/")}`,
    { allowTokens: [], identities: [] },
  );
  assert.ok(fakeLeak.length >= 1, "the scanner must catch a real-looking workstation path");
  assert.equal(scanTextForPrivacy("Inspect C:/path/to/repo and /home/user/project", { allowTokens: [], identities: [] }).length, 0);
  assert.ok(scanTextForPrivacy("token " + "ghp_" + "a".repeat(36), { allowTokens: [], identities: [] }).length >= 1);
  assert.ok(scanTextForPrivacy("host 192.168.1.50", { allowTokens: [], identities: [] }).some((f) => f.kind === "rfc1918-address")); // privacy-allow: synthetic RFC1918 fixture
  const syntheticPrivateFlag = ["--model", ["acme", "rocket#max"].join("/")].join(" ");
  assert.ok(scanTextForPrivacy(syntheticPrivateFlag, { allowTokens: [], identities: [] }).some((f) => f.kind === "private-model-flag"));
  assert.equal(scanTextForPrivacy("--model provider/model#variant", { allowTokens: [], identities: [] }).length, 0);

  // Tracked-set scanning: gitignored scratch files cannot turn the public gate red.
  const tracked = listTrackedFiles(REPO_ROOT);
  assert.ok(Array.isArray(tracked) && tracked.length > 50);
  assert.equal(tracked.some((file) => file.startsWith(".cache/")), false);

  const blockedExternalBrand = String.fromCharCode(103, 115, 100);
  const blockedPrivateBridge = ["gemini", "pc", "agent"].join("-");
  const forbiddenPatterns = [
    {
      label: "forbidden external brand reference",
      re: new RegExp(`\\b${blockedExternalBrand}\\b|open-${blockedExternalBrand}|${blockedExternalBrand}-core`, "i"),
    },
    { label: "private bridge product reference", re: new RegExp(blockedPrivateBridge, "i") },
    { label: "blender reference", re: /\bblender\b/i },
    { label: "workstation hostname", re: /\bDESKTOP-[A-Z0-9]{4,}\b/ },
    { label: "hardcoded cloud folder ID", re: /(?:parentId\s*=\s*['"]|--parent\s+)(?!<)[A-Za-z0-9_-]{25,}/ },
  ];
  const archiveResearchBrandExempt = (rel) =>
    rel === "README.md" ||
    rel === "CONTRIBUTING.md" ||
    rel === ".github/pull_request_template.md" ||
    rel === "docs/README.md" ||
    rel === "docs/reference/maintainer-coding-standard.md" ||
    rel === "docs/reference/cause-effect-and-operator-words-matrix.md" ||
    rel === "docs/reference/operator-words-compliance-ledger.md" ||
    rel.startsWith("docs/reference/requirements/") ||
    rel.startsWith("docs/research/") ||
    rel.startsWith("gsd-companion/") ||
    rel.startsWith(".planning/") ||
    rel === ".gitignore" ||
    rel === "docs/releases/v1.6.3.md" ||
    rel === "docs/releases/v1.6.2.md" ||
    rel === "docs/releases/v1.6.1.md" ||
    rel === "docs/releases/v1.6.0.md" ||
    rel === "docs/releases/v1.5.3.md" ||
    rel === "docs/releases/v1.5.2.md" ||
    rel === "docs/releases/v1.5.1.md" ||
    rel === "docs/releases/v1.5.0.md" ||
    rel === "CHANGELOG.md" ||
    rel === "AGENTS.md" ||
    rel === "package.json" ||
    rel === ".agent-harness.json" ||
    rel === "scripts/verify-release.mjs" ||
    rel === "scripts/blind-eval-t3.mjs" ||
    /^tests\/v1[56]\d+-.*\.test\.mjs$/.test(rel);
  for (const rel of tracked) {
    if (rel === "tests/release.test.mjs") continue;
    let buffer;
    try {
      buffer = fs.readFileSync(path.join(REPO_ROOT, rel));
    } catch {
      continue;
    }
    if (buffer.includes(0) || buffer.length > 2 * 1024 * 1024) continue;
    const content = buffer.toString("utf8");
    for (const { label, re } of forbiddenPatterns) {
      if (label === "forbidden external brand reference" && archiveResearchBrandExempt(rel)) continue;
      assert.equal(re.test(content), false, `${rel} contains forbidden ${label}`);
    }
  }
});
