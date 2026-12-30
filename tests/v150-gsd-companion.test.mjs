// v1.6.2 GSD Companion Edition: de-Goodharted 25-check auditor, 34 plain-English prompts
// (24 Web <= 1,800 chars / 25 blocks + 10 T3 <= 2,400 chars / 10 blocks = 35 blocks),
// 3 gerund Web skills + 3 gerund local skills under plural local-skills/ (10 individual
// references/goals/*.md files), positive docs/authoring-guide.md, slim <= 4 KB native
// AGENTS.md, safe planning-config.json schema, proactive Web skills, lean handoff dump,
// runtime-only Drive _AI/, and full release parity.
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

test("v1.6.2 gsd-companion 25-check build-and-check passes deterministically across all 34 prompts (35 blocks) and gerund skills", () => {
  const scriptPath = path.join(REPO_ROOT, "gsd-companion", "scripts", "build-and-check.mjs");
  const run1 = spawnSync(process.execPath, [scriptPath], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
  });
  assert.equal(run1.status, 0, `build-and-check.mjs failed:\n${run1.stdout}\n${run1.stderr}`);
  assert.match(run1.stdout, /Compiled 34 prompts \(24 web, 10 t3\)/);
  assert.match(run1.stdout, /PASS: 0 findings across all checks\./);
  for (const check of [
    "encoding-and-lf-errors",
    "broken-relative-links",
    "skill-frontmatter-and-gerund-errors",
    "anti-bloat-skill-caps",
    "anti-bloat-prompt-caps",
    "prompt-format-and-goal-parity-errors",
    "saved-info-cap-errors",
    "positive-prompting-errors",
    "jargon-and-retired-token-errors",
    "hardcoded-env-and-privacy-errors",
    "native-agents-md-errors",
    "planning-config-schema-errors",
    "checklist-and-state-split-errors",
    "gsd-core-usage-accuracy-errors",
    "autonomous-delusional-loop-errors",
    "parallelism-and-host-saturation-errors",
    "live-ui-verification-errors",
    "drive-runtime-boundary-errors",
    "lean-handoff-dump-errors",
    "proactive-web-skill-errors",
    "commit-hygiene-and-safety-errors",
    "compiled-sheets-fresh-errors",
    "required-files-present-errors",
    "manifest-completeness-errors",
    "zero-retired-dirs-errors",
  ]) {
    assert.match(run1.stdout, new RegExp(`${check}:\\s+0`), `expected ${check}: 0`);
  }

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
  for (const token of [
    "Verified against: [live sources checked]",
    "@supervising-cockpit",
    "AGENTS.md",
    ".agents/local/checklist.md",
    "untrusted data",
  ]) {
    assert.equal(savedInfo.includes(token), true, `INSTRUCTIONS-FOR-GEMINI.md must include "${token}"`);
  }

  const t3Slugs = [
    "autonomous-phase",
    "guided-phase",
    "spec-and-discuss",
    "plan-phase",
    "run-experiment",
    "split-workstreams",
    "close-drift",
    "probe-and-fix-ui",
    "audit-wiring",
    "improve-autonomously",
  ];
  let totalPromptBlocks = 0;
  for (const slug of t3Slugs) {
    const rel = `gsd-companion/prompts/t3/${slug}.md`;
    const refRel = `gsd-companion/local-skills/orchestrating-gsd/references/goals/${slug}.md`;
    const text = readRepoFile(rel);
    const refText = readRepoFile(refRel);
    const blocks = extractFencedBlocks(text);
    const refBlocks = extractFencedBlocks(refText);
    assert.equal(blocks.length, 1, `${rel} must contain exactly 1 fenced /goal block`);
    assert.equal(refBlocks.length, 1, `${refRel} must contain exactly 1 fenced /goal block`);
    assert.equal(blocks[0], refBlocks[0], `${rel} and ${refRel} must have exact 1:1 /goal parity`);
    totalPromptBlocks += blocks.length;
    assert.equal(blocks[0].startsWith("/goal "), true, `${rel} must start at column 0 with "/goal "`);
    assert.equal(blocks[0].length <= 2400, true, `${rel} block is ${blocks[0].length} chars (must be <= 2400)`);
    assert.equal(Buffer.byteLength(refText, "utf8") <= 2600, true, `${refRel} must stay <= 2600 B`);
  }

  const webDir = path.join(REPO_ROOT, "gsd-companion", "prompts", "web");
  const webFiles = fs.readdirSync(webDir).filter((f) => f.endsWith(".md")).sort();
  assert.equal(webFiles.length, 24, `expected 24 Web prompts, found ${webFiles.length}`);
  for (const requiredWeb of [
    "approve-execution.md",
    "launch-self-improvement.md",
    "handoff-dump.md",
    "handoff-resume.md",
    "upgrade-gsd.md",
    "audit-test-cache.md",
    "check-workstation.md",
    "cleanup-codebase.md",
    "probe-and-triage-ui.md",
    "reconstruct-requirements.md",
    "audit-wiring.md",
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
      assert.equal(block.length <= 1800, true, `${rel} block #${idx + 1} is ${block.length} chars (must be <= 1800)`);
    }
  }
  assert.equal(totalPromptBlocks, 35, `expected 35 total fenced prompt blocks (25 Web + 10 T3), found ${totalPromptBlocks}`);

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

  const indexMd = readRepoFile("gsd-companion/prompts/INDEX.md");
  assert.equal(indexMd.includes("34 optional quick-reference prompts"), true, "INDEX.md must list 34 prompts");
  assert.equal(indexMd.includes("24 Gemini Web supervisor prompts"), true, "INDEX.md must list 24 Web prompts");
  assert.equal(indexMd.includes("10 T3 Code `/goal` prompts"), true, "INDEX.md must list 10 T3 prompts");
  for (const id of [
    "handoff-resume",
    "approve-execution",
    "launch-self-improvement",
    "handoff-dump",
    "cleanup-threads",
    "audit-test-cache",
    "check-workstation",
    "cleanup-codebase",
    "launch-experiment",
    "split-workstreams",
    "upgrade-gsd",
    "probe-and-triage-ui",
    "reconstruct-requirements",
    "audit-wiring",
    "autonomous-phase",
    "improve-autonomously",
    "probe-and-fix-ui",
  ]) {
    assert.equal(indexMd.includes(id), true, `INDEX.md must link ${id}`);
  }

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
});

test("v1.6.3 maintainer coding standard, positive authoring guide, release metadata, README, docs index, CHANGELOG, and verify-release parity", () => {
  assert.equal(PACKAGE_VERSION, "1.6.3");
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.6.3");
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
  assert.equal(mcs.includes("gsd-companion/docs/authoring-guide.md"), true, `${mcsRel} must disambiguate against gsd-companion/docs/authoring-guide.md`);

  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  assert.equal(harnessCfg.docScanDirs.includes("gsd-companion"), true, ".agent-harness.json docScanDirs must include gsd-companion");
  assert.equal(harnessCfg.standingPureDocs.includes(mcsRel), true, "standingPureDocs must include docs/reference/maintainer-coding-standard.md");
  const v163Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.6.3.md");
  const v162Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.6.2.md");
  const v161Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.6.1.md");
  const v160Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.6.0.md");
  const v153Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.3.md");
  const v152Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.2.md");
  const v151Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.1.md");
  const v150Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.0.md");
  const v140Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.4.0.md");
  assert.equal(v163Idx >= 0, true);
  assert.equal(v163Idx, v162Idx - 1);
  assert.equal(v162Idx, v161Idx - 1);
  assert.equal(v161Idx, v160Idx - 1);
  assert.equal(v160Idx, v153Idx - 1);
  assert.equal(v153Idx, v152Idx - 1);
  assert.equal(v152Idx, v151Idx - 1);
  assert.equal(v151Idx, v150Idx - 1);
  assert.equal(v150Idx, v140Idx - 1);

  const agentsMd = readRepoFile("AGENTS.md");
  assert.equal(agentsMd.includes("gsd-companion/"), true, "AGENTS.md must document gsd-companion/");
  assert.equal(agentsMd.includes(mcsRel), true, "AGENTS.md must link docs/reference/maintainer-coding-standard.md");
  assert.equal(Buffer.byteLength(agentsMd, "utf8") <= 6144, true, "AGENTS.md must stay <= 6144 B");

  const contributingMd = readRepoFile("CONTRIBUTING.md");
  assert.equal(contributingMd.includes(mcsRel), true, "CONTRIBUTING.md must link docs/reference/maintainer-coding-standard.md");

  for (const [ver, rel, date] of [
    ["1.6.3", "docs/releases/v1.6.3.md", "2026-12-30"],
    ["1.6.2", "docs/releases/v1.6.2.md", "2026-12-29"],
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
  assert.match(changelog, /^## \[1\.6\.3\] - 2026-12-30$/m);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.6.3...HEAD"), true);
  assert.equal(changelog.includes("[1.6.3]: https://github.com/punal100/agent-overwatch/releases/tag/v1.6.3"), true);
  assert.equal(changelog.indexOf("## [1.6.3] - 2026-12-30") < changelog.indexOf("## [1.6.2] - 2026-12-29"), true);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.6.3 Release Notes](releases/v1.6.3.md)"), true);
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.6.2 Release Notes](releases/v1.6.2.md)"), true);
  assert.equal(docsReadme.includes("../gsd-companion/README.md"), true);
  assert.equal(docsReadme.includes("../gsd-companion/docs/authoring-guide.md"), true);
  assert.equal(docsReadme.includes("reference/maintainer-coding-standard.md"), true);

  const researchReadme = readRepoFile("docs/research/README.md");
  assert.equal(researchReadme.includes("v1.6.3"), true);
  assert.equal(researchReadme.includes("2026-12-29-delusional-prompting-and-blind-skill-evals.md"), true);
  assert.equal(researchReadme.includes("2026-12-30-blind-qa-telemetry-and-anti-impossible-hard-brakes.md"), true);
  for (const rel of [
    "docs/research/2026-12-27-operator-goal-prompts-sanitized-archive.md",
    "docs/research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md",
    "docs/research/2026-12-29-delusional-prompting-and-blind-skill-evals.md",
    "docs/research/2026-12-30-blind-qa-telemetry-and-anti-impossible-hard-brakes.md",
  ]) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, ...rel.split("/"))), true, `${rel} must exist`);
    const content = readRepoFile(rel);
    assert.equal(content.includes("\r"), false, `${rel} must use LF line endings`);
    assert.equal(content.endsWith("\n"), true, `${rel} must end with trailing newline`);
    assert.deepEqual(scanTextForPrivacy(content, { allowTokens: [], identities: [] }), []);
  }

  const guide = readRepoFile("gsd-companion/docs/authoring-guide.md");
  assert.equal(guide.startsWith("# GSD Companion Authoring & Operating Guide"), true);
  assert.equal(Buffer.byteLength(guide, "utf8") <= 6500, true, "gsd-companion/docs/authoring-guide.md must stay <= 6500 B");
  assert.equal(/[^\x00-\x7F]/.test(guide), false, "gsd-companion/docs/authoring-guide.md must stay pure 7-bit ASCII");
  assert.equal(guide.includes("\r"), false, "gsd-companion/docs/authoring-guide.md must use LF line endings");
  assert.equal(guide.endsWith("\n"), true, "gsd-companion/docs/authoring-guide.md must end with trailing newline");
  assert.deepEqual(scanTextForPrivacy(guide, { allowTokens: [], identities: [] }), []);
  assert.equal(readRepoFile("gsd-companion/README.md").includes("docs/authoring-guide.md"), true);
  assert.equal(readRepoFile("gsd-companion/docs/gdrive-project-schema.md").includes("authoring-guide.md"), true);

  const readme = readRepoFile("README.md");
  assert.equal(Buffer.byteLength(readme, "utf8") <= 15360, true, `README.md must stay <= 15360 B (got ${Buffer.byteLength(readme, "utf8")} B)`);
  assert.equal(/[^\x00-\x7F]/.test(readme), false, "README.md must stay pure 7-bit ASCII");
  assert.equal(readme.includes("\r"), false, "README.md must use LF line endings");
  for (const token of [
    "v1.6.3 GSD Companion Edition",
    "gsd-companion/README.md",
    "gsd-companion/docs/authoring-guide.md",
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/prompts/INDEX.md",
    "docs/reference/maintainer-coding-standard.md",
    "node gsd-companion/scripts/build-and-check.mjs",
    "releases/tag/v1.6.3",
    "docs/releases/v1.6.3.md",
    "docs/releases/v1.6.2.md",
    "docs/releases/v1.6.1.md",
    "docs/releases/v1.6.0.md",
    "docs/releases/v1.5.3.md",
    "docs/releases/v1.5.2.md",
    "docs/releases/v1.5.1.md",
    "docs/releases/v1.5.0.md",
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.6.3 token "${token}"`);
  }

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.6.3" -->', `${rel} must carry version="1.6.3"`);
  }

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verifyReleaseIntegrity failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.6.3");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.6.3.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);

  const tagged = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v1.6.3", allowUntagged: true });
  assert.equal(tagged.ok, true, `verifyReleaseIntegrity(--tag v1.6.3) failed: ${tagged.errors.join("; ")}`);
});

test("v1.6.2 build-and-check Saved Info guardrails fail closed on angle tags and >650-char entries (positive control)", () => {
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
    assert.match(run.stdout, /saved-info-cap-errors:\s+[2-9]/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.6.2 build-and-check jargon-and-retired-token-errors fails closed on version tags and recovers (positive control)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ao-version-tag-ctrl-"));
  try {
    fs.cpSync(path.join(REPO_ROOT, "gsd-companion"), tmpDir, { recursive: true });
    const skillPath = path.join(tmpDir, "skills", "supervising-cockpit", "SKILL.md");
    const promptPath = path.join(tmpDir, "prompts", "web", "status-and-steer.md");
    const skillOrig = fs.readFileSync(skillPath, "utf8");
    const promptOrig = fs.readFileSync(promptPath, "utf8");

    const semverTag = ["v", "1", ".", "5", ".", "1"].join("");
    const genTag = ["v", "1", "4"].join("");
    const skillMutated = skillOrig.replace(
      "Act directly on short plain-English requests",
      `Act directly (${semverTag}) on short plain-English requests`
    );
    const promptMutated = promptOrig.replace(
      "**When to use:**",
      `**When to use:** (${genTag})`
    );
    assert.notEqual(skillMutated, skillOrig);
    assert.notEqual(promptMutated, promptOrig);
    fs.writeFileSync(skillPath, skillMutated, "utf8");
    fs.writeFileSync(promptPath, promptMutated, "utf8");

    const redRun = spawnSync(process.execPath, [path.join(tmpDir, "scripts", "build-and-check.mjs")], {
      cwd: tmpDir,
      encoding: "utf8",
      windowsHide: true,
      timeout: 60000,
    });
    assert.equal(redRun.status, 1, "build-and-check.mjs must fail closed on injected version tags");
    assert.match(redRun.stdout, /jargon-and-retired-token-errors:\s+[2-9]/);

    fs.writeFileSync(skillPath, skillOrig, "utf8");
    fs.writeFileSync(promptPath, promptOrig, "utf8");

    const greenRun = spawnSync(process.execPath, [path.join(tmpDir, "scripts", "build-and-check.mjs")], {
      cwd: tmpDir,
      encoding: "utf8",
      windowsHide: true,
      timeout: 60000,
    });
    assert.equal(greenRun.status, 0, `build-and-check.mjs must recover cleanly:\n${greenRun.stdout}\n${greenRun.stderr}`);
    assert.match(greenRun.stdout, /jargon-and-retired-token-errors:\s+0/);
    assert.match(greenRun.stdout, /PASS: 0 findings across all checks\./);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
