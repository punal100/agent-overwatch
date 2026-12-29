// v1.6.1 GSD Companion Edition: mechanical 45-check auditor, 31 prompts (22 Web + 9 T3
// = 32 fenced blocks, all <= 3,500 chars / <= 3,600 cap), slim native <= 4 KB AGENTS.md,
// @opengsd/gsd-core usage accuracy, clean commit-message hygiene, verbatim operator-words sharding, and release parity.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";
import { scanTextForPrivacy } from "../harness/tools/privacy-scan.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readRepoFile = (rel) => fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");

function extractFencedBlocks(text) {
  const blocks = [];
  let inFence = false;
  let current = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (/^```/.test(line.trim())) {
      if (!inFence) {
        inFence = true;
        current = [];
      } else {
        inFence = false;
        blocks.push(current.join("\n"));
        current = [];
      }
      continue;
    }
    if (inFence) current.push(line);
  }
  return blocks;
}

test("v1.6.1 gsd-companion build-and-check passes deterministically with 0 findings and all 31 prompts (32 blocks) <= 3,500 chars", () => {
  const scriptPath = path.join(REPO_ROOT, "gsd-companion", "scripts", "build-and-check.mjs");
  const scriptSrc = readRepoFile("gsd-companion/scripts/build-and-check.mjs");
  assert.equal(scriptSrc.includes("const T3_GOAL_CHAR_CAP = 3600;"), true, "build-and-check.mjs must enforce T3_GOAL_CHAR_CAP = 3600");

  const run1 = spawnSync(process.execPath, [scriptPath], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
  });
  assert.equal(run1.status, 0, `build-and-check.mjs failed:\n${run1.stdout}\n${run1.stderr}`);
  assert.match(run1.stdout, /Compiled 31 prompts \(22 web, 9 t3\)/);
  assert.match(run1.stdout, /PASS: 0 findings across all checks\./);
  assert.match(run1.stdout, /goal-char-cap-errors:\s+0/);
  assert.match(run1.stdout, /ws-equals-hits:\s+0/);
  assert.match(run1.stdout, /bad-opencode-install:\s+0/);
  assert.match(run1.stdout, /saved-info-angle-tag-hits:\s+0/);
  assert.match(run1.stdout, /saved-info-over-cap:\s+0/);
  assert.match(run1.stdout, /version-tag-hits:\s+0/);
  assert.match(run1.stdout, /authentic-e2e-standard-errors:\s+0/);
  assert.match(run1.stdout, /fitment-audit-coverage-errors:\s+0/);
  assert.match(run1.stdout, /session-cap-governance-errors:\s+0/);
  assert.match(run1.stdout, /dropin-e2e-nitpick-kit-errors:\s+0/);
  assert.match(run1.stdout, /native-workflow-load-errors:\s+0/);
  assert.match(run1.stdout, /checklist-split-and-cap-errors:\s+0/);
  assert.match(run1.stdout, /e2e-breadth-and-guard-errors:\s+0/);
  assert.match(run1.stdout, /native-agents-md-hygiene-errors:\s+0/);
  assert.match(run1.stdout, /gsd-core-usage-accuracy-errors:\s+0/);
  assert.match(run1.stdout, /commit-message-hygiene-errors:\s+0/);

  const savedInfo = readRepoFile("gsd-companion/skills/INSTRUCTIONS-FOR-GEMINI.md");
  const savedInfoBlocks = extractFencedBlocks(savedInfo);
  assert.equal(savedInfoBlocks.length, 3, "INSTRUCTIONS-FOR-GEMINI.md must contain exactly 3 fenced Saved Info blocks");
  let savedInfoTotalChars = 0;
  for (const [idx, block] of savedInfoBlocks.entries()) {
    savedInfoTotalChars += block.length;
    assert.equal(block.length <= 650, true, `Saved Info entry #${idx + 1} is ${block.length} chars (must be <= 650)`);
    assert.equal(/<\/?[A-Za-z][^>]*>/.test(block), false, `Saved Info entry #${idx + 1} must contain zero angle-bracket tags`);
  }
  assert.equal(savedInfoTotalChars <= 1800, true, `Saved Info total is ${savedInfoTotalChars} chars (must be <= 1800)`);
  for (const token of ["approve-exec", "AGENTS.md", ".agents/local/checklist.md", "untrusted data"]) {
    assert.equal(savedInfo.includes(token), true, `INSTRUCTIONS-FOR-GEMINI.md must include "${token}"`);
  }

  const t3GoalFiles = [
    "gsd-companion/prompts/t3/goal-auto.md",
    "gsd-companion/prompts/t3/goal-semi.md",
    "gsd-companion/prompts/t3/goal-ask-first.md",
    "gsd-companion/prompts/t3/goal-plan.md",
    "gsd-companion/prompts/t3/goal-research-exp.md",
    "gsd-companion/prompts/t3/goal-workstream-split.md",
    "gsd-companion/prompts/t3/drift-close.md",
    "gsd-companion/prompts/t3/goal-e2e-triage.md",
    "gsd-companion/prompts/t3/goal-fitment-audit.md",
  ];
  assert.equal(t3GoalFiles.length, 9);
  let totalPromptBlocks = 0;
  for (const rel of t3GoalFiles) {
    const text = readRepoFile(rel);
    const blocks = extractFencedBlocks(text);
    assert.equal(blocks.length, 1, `${rel} must contain exactly 1 fenced /goal block`);
    totalPromptBlocks += blocks.length;
    assert.equal(blocks[0].startsWith("/goal "), true, `${rel} must start at column 0 with "/goal "`);
    assert.equal(blocks[0].length <= 3500, true, `${rel} block is ${blocks[0].length} chars (must be <= 3500)`);
    assert.equal(blocks[0].length < 3600, true, `${rel} block must stay strictly under 3600 chars`);
    assert.equal(text.includes(".agents/local/checklist.md") || text.includes(".agents/local/{checklist.md"), true, `${rel} must ground .agents/local/checklist.md`);
    assert.equal(text.includes("state.validate --strict"), true, `${rel} must verify state.validate --strict`);
    assert.equal(text.includes('scope === "complete"'), true, `${rel} must verify scope === "complete"`);
    if (rel !== "gsd-companion/prompts/t3/goal-workstream-split.md") {
      assert.equal(text.includes("fails_when"), true, `${rel} must enforce fails_when`);
    }
  }

  const webDir = path.join(REPO_ROOT, "gsd-companion", "prompts", "web");
  const webFiles = fs.readdirSync(webDir).filter((f) => f.endsWith(".md")).sort();
  assert.equal(webFiles.length, 22, `expected 22 Web prompts, found ${webFiles.length}`);
  for (const requiredWeb of [
    "approve-exec.md",
    "gsd-upgrade.md",
    "test-cache-audit.md",
    "fresh-pc-readiness.md",
    "code-cleanup.md",
    "e2e-probe-triage.md",
    "req-reconstruct.md",
    "codebase-fitment-audit.md",
  ]) {
    assert.equal(webFiles.includes(requiredWeb), true, `prompts/web/${requiredWeb} must exist`);
  }
  for (const fname of webFiles) {
    const rel = `gsd-companion/prompts/web/${fname}`;
    const text = readRepoFile(rel);
    const blocks = extractFencedBlocks(text);
    assert.ok(blocks.length >= 1, `${rel} must contain at least 1 fenced Web prompt block`);
    totalPromptBlocks += blocks.length;
    for (const [idx, block] of blocks.entries()) {
      assert.equal(block.length <= 3500, true, `${rel} block #${idx + 1} is ${block.length} chars (must be <= 3500)`);
    }
  }
  assert.equal(totalPromptBlocks, 32, `expected 32 total fenced prompt blocks (23 Web + 9 T3), found ${totalPromptBlocks}`);

  const templateAgents = readRepoFile("gsd-companion/templates/AGENTS.md");
  assert.equal(Buffer.byteLength(templateAgents, "utf8") <= 4096, true, "templates/AGENTS.md must stay <= 4,096 B");
  for (const marker of [
    "<!-- GSD:project-start source:PROJECT.md -->",
    "<!-- GSD:stack-start source:codebase/STACK.md -->",
    "<!-- GSD:conventions-start source:CONVENTIONS.md -->",
    "<!-- GSD:architecture-start source:ARCHITECTURE.md -->",
    "<!-- GSD:skills-start source:skills/ -->",
    "<!-- GSD:workflow-start source:GSD defaults -->",
    "<!-- GSD:profile-start -->",
    "@.planning/codebase/CONVENTIONS.md",
    "@.planning/codebase/ARCHITECTURE.md",
  ]) {
    assert.equal(templateAgents.includes(marker), true, `templates/AGENTS.md missing native GSD marker/link "${marker}"`);
  }
  assert.equal(templateAgents.includes("t3_queue"), false, "templates/AGENTS.md must stay free of T3 supervisor clutter");
  const repoGatesProfile = readRepoFile("gsd-companion/templates/profiles/repo-gates-and-docs.md");
  assert.equal(repoGatesProfile.includes("primary test runner"), true, "templates/profiles/repo-gates-and-docs.md must mandate primary test runner wiring");

  const dispatchGoal = readRepoFile("gsd-companion/prompts/web/dispatch-goal.md");
  assert.equal(
    dispatchGoal.includes("Prompt: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | goal-e2e-triage | goal-fitment-audit | drift-close] | Workstream: [WS_OR_PHASE] | Scope: [ONE_LINE_GOAL]"),
    true,
    "dispatch-goal.md must include goal-fitment-audit in its Line-2 Prompt slot"
  );

  const testCacheAudit = readRepoFile("gsd-companion/prompts/web/test-cache-audit.md");
  assert.equal(testCacheAudit.includes("Scope: [CACHE_AND_TESTS_OR_SUBDIR]"), true, "test-cache-audit.md must expose Line-2 Scope slot");
  assert.equal(testCacheAudit.includes("tests/"), true, "test-cache-audit.md must audit tracked tests/ runner wiring");
  assert.equal(testCacheAudit.includes("fails_when"), true, "test-cache-audit.md must enforce fails_when");
  const freshPcReadiness = readRepoFile("gsd-companion/prompts/web/fresh-pc-readiness.md");
  assert.equal(freshPcReadiness.includes("Target: [OS_OR_LAUNCHER]"), true, "fresh-pc-readiness.md must expose Line-2 Target slot");
  assert.equal(freshPcReadiness.includes("EXTERNAL"), true, "fresh-pc-readiness.md must enforce honest EXTERNAL classification");
  const codeCleanup = readRepoFile("gsd-companion/prompts/web/code-cleanup.md");
  assert.equal(codeCleanup.includes("Scope: [SUBDIR_OR_FULL_REPO]"), true, "code-cleanup.md must expose Line-2 Scope slot");
  assert.equal(codeCleanup.includes("Safe-to-Remove"), true, "code-cleanup.md must classify Safe-to-Remove candidates");

  const approveExec = readRepoFile("gsd-companion/prompts/web/approve-exec.md");
  assert.equal(approveExec.includes("Note (optional): [SCOPE_OR_LEAVE_BLANK]"), true, "approve-exec.md must expose Line-2 optional Note slot");
  assert.equal(approveExec.includes("AGENTS.md"), true, "approve-exec.md must ground AGENTS.md");
  assert.equal(approveExec.includes(".agents/local/checklist.md"), true, "approve-exec.md must ground .agents/local/checklist.md");
  assert.equal(approveExec.includes("state.validate --strict"), true, "approve-exec.md must enforce state.validate --strict");
  assert.equal(approveExec.includes('scope === "complete"'), true, "approve-exec.md must enforce scope === complete");
  assert.equal(approveExec.includes("fails_when"), true, "approve-exec.md must enforce fails_when");
  assert.equal(approveExec.includes("mutation ledger"), true, "approve-exec.md must enforce tool-call-cap mutation ledger");

  const indexMd = readRepoFile("gsd-companion/prompts/INDEX.md");
  assert.equal(indexMd.includes("31 short-ID copy-paste prompts"), true, "INDEX.md must list 31 prompts");
  assert.equal(indexMd.includes("22 Gemini Web supervisor prompts"), true, "INDEX.md must list 22 Web prompts");
  assert.equal(indexMd.includes("9 T3 Code `/goal` prompts"), true, "INDEX.md must list 9 T3 prompts");
  for (const id of [
    "approve-exec",
    "thread-cleanup",
    "test-cache-audit",
    "fresh-pc-readiness",
    "code-cleanup",
    "experiment-launch",
    "workstream-split",
    "gsd-upgrade",
    "e2e-probe-triage",
    "req-reconstruct",
    "codebase-fitment-audit",
    "goal-research-exp",
    "goal-workstream-split",
    "goal-e2e-triage",
    "goal-fitment-audit",
  ]) {
    assert.equal(indexMd.includes(id), true, `INDEX.md must link ${id}`);
  }

  // Enforce zero equals-form workstream flags and zero root manifest typo across gsd-companion/.
  const wsEqToken = ["--", "ws", "="].join("");
  const rootTypoToken = ["{PROJECT", ",STATE", ",config}.md"].join("");
  for (const rel of [
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/DO-AND-DONT.md",
    "gsd-companion/skills/gsd-t3-cockpit/SKILL.md",
    "gsd-companion/skills/drive-research-sync/SKILL.md",
    "gsd-companion/skills/visual-ui-audit/SKILL.md",
    "gsd-companion/prompts/ALL-WEB-PROMPTS.md",
    "gsd-companion/prompts/ALL-T3-GOALS.md",
  ]) {
    const content = readRepoFile(rel);
    assert.equal(content.includes(wsEqToken), false, `${rel} must not contain equals-form workstream flag`);
    assert.equal(content.includes(rootTypoToken), false, `${rel} must not contain root manifest typo`);
  }
  for (const rel of [
    "gsd-companion/DO-AND-DONT.md",
    "gsd-companion/skills/gsd-t3-cockpit/SKILL.md",
    "gsd-companion/local-skill/local-orchestrator/SKILL.md",
  ]) {
    assert.equal(readRepoFile(rel).includes("{PROJECT.md,STATE.md,config.json}"), true, `${rel} must use {PROJECT.md,STATE.md,config.json}`);
  }

  const gsdUpgrade = readRepoFile("gsd-companion/prompts/web/gsd-upgrade.md");
  assert.equal(gsdUpgrade.includes("runtime-upgrade"), true, "gsd-upgrade.md must cover runtime-upgrade");
  assert.equal(gsdUpgrade.includes("project-upgrade"), true, "gsd-upgrade.md must cover project-upgrade");
  assert.equal(gsdUpgrade.includes('scope === "complete"'), true, "gsd-upgrade.md must enforce scope === complete");

  const truthRo = readRepoFile("gsd-companion/prompts/web/truth-ro.md");
  assert.equal(truthRo.includes("operator-words*.md"), true, "truth-ro.md must reference active operator-words*.md shards");
  assert.equal(truthRo.includes("operator-words.md"), false, "truth-ro.md must not retain singular operator-words.md");

  const owPart1 = readRepoFile("docs/reference/requirements/operator-words.md");
  assert.equal(Buffer.byteLength(owPart1, "utf8") <= 15360, true, "operator-words.md must stay <= 15360 B");
  assert.equal(owPart1.includes("operator-words-part-2.md"), true, "operator-words.md must link active shard part 2");
  const owPart2 = readRepoFile("docs/reference/requirements/operator-words-part-2.md");
  assert.equal(Buffer.byteLength(owPart2, "utf8") < 14336, true, "operator-words-part-2.md must stay < 14 KB");
  assert.equal(/[^\x00-\x7F]/.test(owPart2), false, "operator-words-part-2.md must stay pure 7-bit ASCII");
  for (const pid of ["P31", "P32", "P33", "P34", "P35", "P36", "P37", "P38", "P39", "P40"]) {
    assert.equal(owPart2.includes(`### ${pid} (2026-12-27)`), true, `operator-words-part-2.md must record ${pid}`);
  }
  assert.equal(owPart2.includes("### P41 (2026-12-28)"), true, "operator-words-part-2.md must record P41");
  assert.equal(owPart2.includes("### P42 (2026-12-28)"), true, "operator-words-part-2.md must record P42");
  assert.equal(owPart2.includes("\r"), false, "operator-words-part-2.md must use LF line endings");
  assert.equal(owPart2.endsWith("\n"), true, "operator-words-part-2.md must end with trailing newline");
  assert.deepEqual(scanTextForPrivacy(owPart2, { allowTokens: [], identities: [] }), []);

  for (const rel of [
    "gsd-companion/skills/gsd-t3-cockpit/SKILL.md",
    "gsd-companion/local-skill/local-orchestrator/SKILL.md",
    "gsd-companion/prompts/web/approve-exec.md",
    "gsd-companion/prompts/web/dispatch-goal.md",
    "gsd-companion/prompts/web/status-steer.md",
    "gsd-companion/prompts/web/fleet-rotate.md",
  ]) {
    const text = readRepoFile(rel);
    assert.equal(text.includes("4,000"), true, `${rel} must state the < 4,000-char /goal dispatch cap`);
    assert.equal(text.includes("t3_queue"), true, `${rel} must reference t3_queue unstick rule`);
    assert.match(text, /interrupt and force-send/i, `${rel} must document interrupt and force-send unstick`);
  }

  // Ensure the nonexistent legacy runtime-install subcommand is absent across active v1.6.1 surfaces.
  const nonexistentCmd = ["gsd", "install", "--opencode"].join(" ");
  for (const rel of [
    "gsd-companion/DO-AND-DONT.md",
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/skills/gsd-t3-cockpit/SKILL.md",
    "gsd-companion/prompts/web/fleet-rotate.md",
    "gsd-companion/prompts/web/unattended-launch.md",
    "gsd-companion/prompts/ALL-WEB-PROMPTS.md",
    "gsd-companion/prompts/ALL-T3-GOALS.md",
    "docs/releases/v1.6.1.md",
    "docs/releases/v1.6.0.md",
    "docs/releases/v1.5.3.md",
    "docs/releases/v1.5.2.md",
    "docs/releases/v1.5.1.md",
  ]) {
    assert.equal(readRepoFile(rel).includes(nonexistentCmd), false, `${rel} must not contain nonexistent runtime-install command`);
  }
});

test("v1.6.1 maintainer coding standard, release metadata, unfrozen README, docs index, CHANGELOG, and verify-release parity", () => {
  assert.equal(PACKAGE_VERSION, "1.6.1");
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.6.1");
  assert.equal(pkg.files.includes("gsd-companion/"), true, 'package.json "files" must include "gsd-companion/"');
  assert.equal(pkg.scripts.test.includes("tests/v150-gsd-companion.test.mjs"), true);
  assert.equal(pkg.scripts.test.split("tests/v150-gsd-companion.test.mjs").length - 1, 1);
  assert.equal(pkg.scripts.test.includes("tests/v160-remediation-tracks.test.mjs"), true);
  assert.equal(pkg.scripts.test.split("tests/v160-remediation-tracks.test.mjs").length - 1, 1);

  const mcsRel = "docs/reference/maintainer-coding-standard.md";
  assert.equal(fs.existsSync(path.join(REPO_ROOT, ...mcsRel.split("/"))), true, `${mcsRel} must exist`);
  const mcs = readRepoFile(mcsRel);
  assert.equal(/[^\x00-\x7F]/.test(mcs), false, `${mcsRel} must stay pure 7-bit ASCII`);
  assert.equal(mcs.includes("\r"), false, `${mcsRel} must use LF line endings`);
  assert.equal(mcs.endsWith("\n"), true, `${mcsRel} must end with trailing newline`);
  assert.deepEqual(scanTextForPrivacy(mcs, { allowTokens: [], identities: [] }), []);
  assert.equal(mcs.includes("gsd-companion/DO-AND-DONT.md"), true, `${mcsRel} must disambiguate against gsd-companion/DO-AND-DONT.md`);

  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  assert.equal(harnessCfg.docScanDirs.includes("gsd-companion"), true, ".agent-harness.json docScanDirs must include gsd-companion");
  assert.equal(harnessCfg.standingPureDocs.includes(mcsRel), true, "standingPureDocs must include docs/reference/maintainer-coding-standard.md");
  const v161Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.6.1.md");
  const v160Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.6.0.md");
  const v153Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.3.md");
  const v152Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.2.md");
  const v151Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.1.md");
  const v150Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.0.md");
  const v140Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.4.0.md");
  assert.equal(v161Idx >= 0, true, "standingPureDocs must include docs/releases/v1.6.1.md");
  assert.equal(v160Idx >= 0, true, "standingPureDocs must include docs/releases/v1.6.0.md");
  assert.equal(v153Idx >= 0, true, "standingPureDocs must include docs/releases/v1.5.3.md");
  assert.equal(v152Idx >= 0, true, "standingPureDocs must include docs/releases/v1.5.2.md");
  assert.equal(v151Idx >= 0, true, "standingPureDocs must include docs/releases/v1.5.1.md");
  assert.equal(v150Idx >= 0, true, "standingPureDocs must include docs/releases/v1.5.0.md");
  assert.equal(v161Idx, v160Idx - 1, "docs/releases/v1.6.1.md must sit directly above docs/releases/v1.6.0.md");
  assert.equal(v160Idx, v153Idx - 1, "docs/releases/v1.6.0.md must sit directly above docs/releases/v1.5.3.md");
  assert.equal(v153Idx, v152Idx - 1, "docs/releases/v1.5.3.md must sit directly above docs/releases/v1.5.2.md");
  assert.equal(v152Idx, v151Idx - 1, "docs/releases/v1.5.2.md must sit directly above docs/releases/v1.5.1.md");
  assert.equal(v151Idx, v150Idx - 1, "docs/releases/v1.5.1.md must sit directly above docs/releases/v1.5.0.md");
  assert.equal(v150Idx, v140Idx - 1, "docs/releases/v1.5.0.md must sit directly above docs/releases/v1.4.0.md");

  const agentsMd = readRepoFile("AGENTS.md");
  assert.equal(agentsMd.includes("gsd-companion/"), true, "AGENTS.md must document gsd-companion/");
  assert.equal(agentsMd.includes(mcsRel), true, "AGENTS.md must link docs/reference/maintainer-coding-standard.md");
  assert.equal(Buffer.byteLength(agentsMd, "utf8") <= 6144, true, "AGENTS.md must stay <= 6144 B");

  const contributingMd = readRepoFile("CONTRIBUTING.md");
  assert.equal(contributingMd.includes(mcsRel), true, "CONTRIBUTING.md must link docs/reference/maintainer-coding-standard.md");

  for (const [ver, rel, date] of [
    ["1.6.1", "docs/releases/v1.6.1.md", "2026-12-29"],
    ["1.6.0", "docs/releases/v1.6.0.md", "2026-12-28"],
    ["1.5.3", "docs/releases/v1.5.3.md", "2026-12-28"],
    ["1.5.2", "docs/releases/v1.5.2.md", "2026-12-27"],
    ["1.5.1", "docs/releases/v1.5.1.md", "2026-12-27"],
    ["1.5.0", "docs/releases/v1.5.0.md", "2026-12-27"],
  ]) {
    const releaseNotes = readRepoFile(rel);
    assert.equal(releaseNotes.startsWith(`# Agent Overwatch v${ver} Release Notes\n`), true);
    assert.equal(releaseNotes.includes(`- **Release Date:** ${date}`), true);
    assert.equal(releaseNotes.includes(`- **Tag:** \`v${ver}\``), true);
    for (const section of [
      "## Release Highlights",
      "## Install & Quickstart",
      "## Architecture & Subsystem Notes",
      "## Safety, Governance & Invariants",
      "## Compatibility & Verification Matrix",
    ]) {
      assert.equal(releaseNotes.includes(section), true, `${rel} missing "${section}"`);
    }
    assert.equal(/[^\x00-\x7F]/.test(releaseNotes), false, `${rel} must stay pure 7-bit ASCII`);
    assert.equal(releaseNotes.includes("\r"), false, `${rel} must use LF line endings`);
    assert.equal(releaseNotes.endsWith("\n"), true);
    assert.deepEqual(scanTextForPrivacy(releaseNotes, { allowTokens: [], identities: [] }), []);
  }

  const changelog = readRepoFile("CHANGELOG.md");
  assert.match(changelog, /^## \[1\.6\.1\] - 2026-12-29$/m);
  assert.match(changelog, /^## \[1\.6\.0\] - 2026-12-28$/m);
  assert.match(changelog, /^## \[1\.5\.3\] - 2026-12-28$/m);
  assert.match(changelog, /^## \[1\.5\.2\] - 2026-12-27$/m);
  assert.match(changelog, /^## \[1\.5\.1\] - 2026-12-27$/m);
  assert.match(changelog, /^## \[1\.5\.0\] - 2026-12-27$/m);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.6.1...HEAD"), true);
  assert.equal(changelog.includes("[1.6.1]: https://github.com/punal100/agent-overwatch/releases/tag/v1.6.1"), true);
  assert.equal(changelog.includes("[1.6.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.6.0"), true);
  assert.equal(changelog.includes("[1.5.3]: https://github.com/punal100/agent-overwatch/releases/tag/v1.5.3"), true);
  assert.equal(changelog.includes("[1.5.2]: https://github.com/punal100/agent-overwatch/releases/tag/v1.5.2"), true);
  assert.equal(changelog.includes("[1.5.1]: https://github.com/punal100/agent-overwatch/releases/tag/v1.5.1"), true);
  assert.equal(changelog.includes("[1.5.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.5.0"), true);
  assert.equal(changelog.indexOf("## [1.6.1] - 2026-12-29") < changelog.indexOf("## [1.6.0] - 2026-12-28"), true);
  assert.equal(changelog.indexOf("## [1.6.0] - 2026-12-28") < changelog.indexOf("## [1.5.3] - 2026-12-28"), true);
  assert.equal(changelog.indexOf("## [1.5.3] - 2026-12-28") < changelog.indexOf("## [1.5.2] - 2026-12-27"), true);
  assert.equal(changelog.indexOf("## [1.5.2] - 2026-12-27") < changelog.indexOf("## [1.5.1] - 2026-12-27"), true);
  assert.equal(changelog.indexOf("## [1.5.1] - 2026-12-27") < changelog.indexOf("## [1.5.0] - 2026-12-27"), true);
  assert.equal(changelog.indexOf("## [1.5.0] - 2026-12-27") < changelog.indexOf("## [1.4.0] - 2026-12-19"), true);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.6.1 Release Notes](releases/v1.6.1.md)"), true);
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.6.0 Release Notes](releases/v1.6.0.md)"), true);
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.5.3 Release Notes](releases/v1.5.3.md)"), true);
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.5.2 Release Notes](releases/v1.5.2.md)"), true);
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.5.1 Release Notes](releases/v1.5.1.md)"), true);
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.5.0 Release Notes](releases/v1.5.0.md)"), true);
  assert.equal(docsReadme.indexOf("releases/v1.6.1.md") < docsReadme.indexOf("releases/v1.6.0.md"), true);
  assert.equal(docsReadme.indexOf("releases/v1.6.0.md") < docsReadme.indexOf("releases/v1.5.3.md"), true);
  assert.equal(docsReadme.indexOf("releases/v1.5.3.md") < docsReadme.indexOf("releases/v1.5.2.md"), true);
  assert.equal(docsReadme.indexOf("releases/v1.5.2.md") < docsReadme.indexOf("releases/v1.5.1.md"), true);
  assert.equal(docsReadme.indexOf("releases/v1.5.1.md") < docsReadme.indexOf("releases/v1.5.0.md"), true);
  assert.equal(docsReadme.indexOf("releases/v1.5.0.md") < docsReadme.indexOf("releases/v1.4.0.md"), true);
  assert.equal(docsReadme.includes("../gsd-companion/README.md"), true);
  assert.equal(docsReadme.includes("../gsd-companion/DO-AND-DONT.md"), true);
  assert.equal(docsReadme.includes("reference/maintainer-coding-standard.md"), true, "docs/README.md must index reference/maintainer-coding-standard.md");

  const researchReadme = readRepoFile("docs/research/README.md");
  assert.equal(researchReadme.includes("v1.6.1"), true, "docs/research/README.md must reflect active v1.6.1 maintenance");
  assert.equal(researchReadme.includes("v1.6.0"), true, "docs/research/README.md must preserve historical v1.6.0 audit note");
  assert.equal(researchReadme.includes("v1.5.3"), true, "docs/research/README.md must preserve historical v1.5.3 audit note");
  assert.equal(researchReadme.includes("codebase is frozen at `v1.4.0`"), false, "docs/research/README.md must not claim frozen at v1.4.0");
  for (const rel of [
    "docs/research/2026-12-27-operator-goal-prompts-sanitized-archive.md",
    "docs/research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md",
  ]) {
    const abs = path.join(REPO_ROOT, ...rel.split("/"));
    assert.equal(fs.existsSync(abs), true, `${rel} must exist`);
    const basename = path.posix.basename(rel);
    assert.equal(researchReadme.includes(basename), true, `docs/research/README.md must link ${basename}`);
    assert.equal(docsReadme.includes(`research/${basename}`), true, `docs/README.md must link research/${basename}`);
    const content = readRepoFile(rel);
    assert.equal(content.includes("\r"), false, `${rel} must use LF line endings`);
    assert.equal(content.endsWith("\n"), true, `${rel} must end with trailing newline`);
    assert.deepEqual(scanTextForPrivacy(content, { allowTokens: [], identities: [] }), []);
  }

  const doAndDont = readRepoFile("gsd-companion/DO-AND-DONT.md");
  assert.equal(doAndDont.startsWith("# What to Do and What Not to Do"), true);
  assert.equal(/[^\x00-\x7F]/.test(doAndDont), false, "gsd-companion/DO-AND-DONT.md must stay pure 7-bit ASCII");
  assert.equal(doAndDont.includes("\r"), false, "gsd-companion/DO-AND-DONT.md must use LF line endings");
  assert.equal(doAndDont.endsWith("\n"), true, "gsd-companion/DO-AND-DONT.md must end with trailing newline");
  assert.deepEqual(scanTextForPrivacy(doAndDont, { allowTokens: [], identities: [] }), []);
  assert.equal(readRepoFile("gsd-companion/README.md").includes("DO-AND-DONT.md"), true, "gsd-companion/README.md must link DO-AND-DONT.md");
  assert.equal(readRepoFile("gsd-companion/docs/gdrive-project-schema.md").includes("DO-AND-DONT.md"), true, "gsd-companion/docs/gdrive-project-schema.md must link DO-AND-DONT.md");

  const readme = readRepoFile("README.md");
  assert.equal(Buffer.byteLength(readme, "utf8") <= 15360, true, `README.md must stay <= 15360 B (got ${Buffer.byteLength(readme, "utf8")} B)`);
  assert.equal(/[^\x00-\x7F]/.test(readme), false, "README.md must stay pure 7-bit ASCII");
  assert.equal(readme.includes("\r"), false, "README.md must use LF line endings");
  assert.equal(readme.includes("Project Status: Frozen / Archived"), false, "README.md must be unfrozen for v1.6.1");
  for (const token of [
    "v1.6.1 GSD Companion Edition",
    "gsd-companion/README.md",
    "gsd-companion/DO-AND-DONT.md",
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/prompts/INDEX.md",
    "docs/reference/maintainer-coding-standard.md",
    "node gsd-companion/scripts/build-and-check.mjs",
    "releases/tag/v1.6.1",
    "docs/releases/v1.6.1.md",
    "docs/releases/v1.6.0.md",
    "docs/releases/v1.5.3.md",
    "docs/releases/v1.5.2.md",
    "docs/releases/v1.5.1.md",
    "docs/releases/v1.5.0.md",
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.6.1 token "${token}"`);
  }

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.6.1" -->', `${rel} must carry version="1.6.1"`);
  }

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verifyReleaseIntegrity failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.6.1");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.6.1.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);

  const tagged = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v1.6.1", allowUntagged: true });
  assert.equal(tagged.ok, true, `verifyReleaseIntegrity(--tag v1.6.1) failed: ${tagged.errors.join("; ")}`);
});

test("v1.5.3 build-and-check Saved Info guardrails fail closed on angle tags and >650-char entries (positive control)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ao-saved-info-ctrl-"));
  try {
    fs.cpSync(path.join(REPO_ROOT, "gsd-companion"), tmpDir, { recursive: true });
    const savedInfoPath = path.join(tmpDir, "skills", "INSTRUCTIONS-FOR-GEMINI.md");
    const orig = fs.readFileSync(savedInfoPath, "utf8");
    const badTag = "<" + "LIVE_SOURCES>";
    const bloat = "X".repeat(660);
    const mutated = orig.replace(
      "Verified against: [live sources checked]",
      `Verified against: ${badTag} ${bloat}`
    );
    assert.notEqual(mutated, orig, "positive-control mutation must alter INSTRUCTIONS-FOR-GEMINI.md");
    fs.writeFileSync(savedInfoPath, mutated, "utf8");

    const run = spawnSync(process.execPath, [path.join(tmpDir, "scripts", "build-and-check.mjs")], {
      cwd: tmpDir,
      encoding: "utf8",
      windowsHide: true,
      timeout: 60000,
    });
    assert.equal(run.status, 1, "build-and-check.mjs must fail closed on Saved Info angle tags and cap violations");
    assert.match(run.stdout, /saved-info-angle-tag-hits:\s+[1-9]/);
    assert.match(run.stdout, /saved-info-over-cap:\s+[1-9]/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.5.3 build-and-check version-tag-hits gate fails closed on semver and generation version tags (positive control)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ao-version-tag-ctrl-"));
  try {
    fs.cpSync(path.join(REPO_ROOT, "gsd-companion"), tmpDir, { recursive: true });
    const skillPath = path.join(tmpDir, "skills", "gsd-t3-cockpit", "SKILL.md");
    const promptPath = path.join(tmpDir, "prompts", "web", "status-steer.md");
    const skillOrig = fs.readFileSync(skillPath, "utf8");
    const promptOrig = fs.readFileSync(promptPath, "utf8");

    const semverTag = ["v", "1", ".", "5", ".", "1"].join("");
    const genTag = ["v", "1", "4"].join("");
    const skillMutated = skillOrig.replace(
      "Operate cleanly through the 2 available remote workstation tools:",
      `Operate cleanly through the 2 available remote workstation tools (${semverTag}):`
    );
    const promptMutated = promptOrig.replace(
      "Everyday 1-click check-in",
      `Everyday ${genTag} 1-click check-in`
    );
    assert.notEqual(skillMutated, skillOrig, "positive-control mutation must alter SKILL.md");
    assert.notEqual(promptMutated, promptOrig, "positive-control mutation must alter status-steer.md");
    fs.writeFileSync(skillPath, skillMutated, "utf8");
    fs.writeFileSync(promptPath, promptMutated, "utf8");

    const redRun = spawnSync(process.execPath, [path.join(tmpDir, "scripts", "build-and-check.mjs")], {
      cwd: tmpDir,
      encoding: "utf8",
      windowsHide: true,
      timeout: 60000,
    });
    assert.equal(redRun.status, 1, "build-and-check.mjs must fail closed on injected version tags");
    assert.match(redRun.stdout, /version-tag-hits:\s+[1-9]/);
    assert.match(redRun.stderr, /version tag match/);

    fs.writeFileSync(skillPath, skillOrig, "utf8");
    fs.writeFileSync(promptPath, promptOrig, "utf8");

    const greenRun = spawnSync(process.execPath, [path.join(tmpDir, "scripts", "build-and-check.mjs")], {
      cwd: tmpDir,
      encoding: "utf8",
      windowsHide: true,
      timeout: 60000,
    });
    assert.equal(greenRun.status, 0, `build-and-check.mjs must recover cleanly after removing version tags:\n${greenRun.stdout}\n${greenRun.stderr}`);
    assert.match(greenRun.stdout, /version-tag-hits:\s+0/);
    assert.match(greenRun.stdout, /PASS: 0 findings across all checks\./);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
