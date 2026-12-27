// v1.5.1 GSD Companion Edition: maintainer coding standard, gsd-companion kit compiler/auditor
// (22 prompts = 15 Web + 7 T3, all <= 3,500 chars / <= 3,600 cap), T3 unstick discipline,
// unfrozen README, verbatim operator-words sharding, and release integrity parity.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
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

test("v1.5.1 gsd-companion build-and-check passes deterministically with 0 findings and all 22 prompts <= 3,500 chars", () => {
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
  assert.match(run1.stdout, /Compiled 22 prompts \(15 web, 7 t3\)/);
  assert.match(run1.stdout, /PASS: 0 findings across all checks\./);
  assert.match(run1.stdout, /goal-char-cap-errors:\s+0/);

  const t3GoalFiles = [
    "gsd-companion/prompts/t3/goal-auto.md",
    "gsd-companion/prompts/t3/goal-semi.md",
    "gsd-companion/prompts/t3/goal-ask-first.md",
    "gsd-companion/prompts/t3/goal-plan.md",
    "gsd-companion/prompts/t3/goal-research-exp.md",
    "gsd-companion/prompts/t3/goal-workstream-split.md",
    "gsd-companion/prompts/t3/drift-close.md",
  ];
  assert.equal(t3GoalFiles.length, 7);
  for (const rel of t3GoalFiles) {
    const text = readRepoFile(rel);
    const blocks = extractFencedBlocks(text);
    assert.equal(blocks.length, 1, `${rel} must contain exactly 1 fenced /goal block`);
    assert.equal(blocks[0].startsWith("/goal "), true, `${rel} must start at column 0 with "/goal "`);
    assert.equal(blocks[0].length <= 3500, true, `${rel} block is ${blocks[0].length} chars (must be <= 3500)`);
    assert.equal(blocks[0].length < 3600, true, `${rel} block must stay strictly under 3600 chars`);
  }

  const webDir = path.join(REPO_ROOT, "gsd-companion", "prompts", "web");
  const webFiles = fs.readdirSync(webDir).filter((f) => f.endsWith(".md")).sort();
  assert.equal(webFiles.length, 15, `expected 15 Web prompts, found ${webFiles.length}`);
  assert.equal(webFiles.includes("gsd-upgrade.md"), true, "prompts/web/gsd-upgrade.md must exist");
  for (const fname of webFiles) {
    const rel = `gsd-companion/prompts/web/${fname}`;
    const text = readRepoFile(rel);
    const blocks = extractFencedBlocks(text);
    assert.ok(blocks.length >= 1, `${rel} must contain at least 1 fenced Web prompt block`);
    for (const [idx, block] of blocks.entries()) {
      assert.equal(block.length <= 3500, true, `${rel} block #${idx + 1} is ${block.length} chars (must be <= 3500)`);
    }
  }

  const indexMd = readRepoFile("gsd-companion/prompts/INDEX.md");
  assert.equal(indexMd.includes("22 short-ID copy-paste prompts"), true, "INDEX.md must list 22 prompts");
  assert.equal(indexMd.includes("15 Gemini Web supervisor prompts"), true, "INDEX.md must list 15 Web prompts");
  assert.equal(indexMd.includes("7 T3 Code `/goal` prompts"), true, "INDEX.md must list 7 T3 prompts");
  for (const id of [
    "thread-cleanup",
    "experiment-launch",
    "workstream-split",
    "gsd-upgrade",
    "goal-research-exp",
    "goal-workstream-split",
  ]) {
    assert.equal(indexMd.includes(id), true, `INDEX.md must link ${id}`);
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
  for (const pid of ["P31", "P32", "P33", "P34", "P35", "P36", "P37"]) {
    assert.equal(owPart2.includes(`### ${pid} (2026-12-27)`), true, `operator-words-part-2.md must record ${pid}`);
  }
  assert.equal(owPart2.includes("\r"), false, "operator-words-part-2.md must use LF line endings");
  assert.equal(owPart2.endsWith("\n"), true, "operator-words-part-2.md must end with trailing newline");
  assert.deepEqual(scanTextForPrivacy(owPart2, { allowTokens: [], identities: [] }), []);

  for (const rel of [
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/web-skills/gsd-t3-cockpit/SKILL.md",
    "gsd-companion/prompts/web/dispatch-goal.md",
    "gsd-companion/prompts/web/status-steer.md",
    "gsd-companion/prompts/web/fleet-rotate.md",
  ]) {
    const text = readRepoFile(rel);
    assert.equal(text.includes("4,000"), true, `${rel} must state the < 4,000-char /goal dispatch cap`);
    assert.equal(text.includes("t3_queue"), true, `${rel} must reference t3_queue unstick rule`);
    assert.match(text, /interrupt and force-send/i, `${rel} must document interrupt and force-send unstick`);
  }

  // Ensure the nonexistent legacy runtime-install subcommand is absent across active v1.5.1 surfaces.
  const nonexistentCmd = ["gsd", "install", "--opencode"].join(" ");
  for (const rel of [
    "gsd-companion/DO-AND-DONT.md",
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/web-skills/gsd-t3-cockpit/SKILL.md",
    "gsd-companion/prompts/web/fleet-rotate.md",
    "gsd-companion/prompts/web/unattended-launch.md",
    "gsd-companion/prompts/ALL-WEB-PROMPTS.md",
    "gsd-companion/prompts/ALL-T3-GOALS.md",
    "docs/releases/v1.5.1.md",
  ]) {
    assert.equal(readRepoFile(rel).includes(nonexistentCmd), false, `${rel} must not contain nonexistent runtime-install command`);
  }
});

test("v1.5.1 maintainer coding standard, release metadata, unfrozen README, docs index, CHANGELOG, and verify-release parity", () => {
  assert.equal(PACKAGE_VERSION, "1.5.1");
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.5.1");
  assert.equal(pkg.files.includes("gsd-companion/"), true, 'package.json "files" must include "gsd-companion/"');
  assert.equal(pkg.scripts.test.includes("tests/v150-gsd-companion.test.mjs"), true);
  assert.equal(pkg.scripts.test.split("tests/v150-gsd-companion.test.mjs").length - 1, 1);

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
  const v151Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.1.md");
  const v150Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.0.md");
  const v140Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.4.0.md");
  assert.equal(v151Idx >= 0, true, "standingPureDocs must include docs/releases/v1.5.1.md");
  assert.equal(v150Idx >= 0, true, "standingPureDocs must include docs/releases/v1.5.0.md");
  assert.equal(v151Idx, v150Idx - 1, "docs/releases/v1.5.1.md must sit directly above docs/releases/v1.5.0.md");
  assert.equal(v150Idx, v140Idx - 1, "docs/releases/v1.5.0.md must sit directly above docs/releases/v1.4.0.md");

  const agentsMd = readRepoFile("AGENTS.md");
  assert.equal(agentsMd.includes("gsd-companion/"), true, "AGENTS.md must document gsd-companion/");
  assert.equal(agentsMd.includes(mcsRel), true, "AGENTS.md must link docs/reference/maintainer-coding-standard.md");
  assert.equal(Buffer.byteLength(agentsMd, "utf8") <= 6144, true, "AGENTS.md must stay <= 6144 B");

  const contributingMd = readRepoFile("CONTRIBUTING.md");
  assert.equal(contributingMd.includes(mcsRel), true, "CONTRIBUTING.md must link docs/reference/maintainer-coding-standard.md");

  for (const [ver, rel] of [
    ["1.5.1", "docs/releases/v1.5.1.md"],
    ["1.5.0", "docs/releases/v1.5.0.md"],
  ]) {
    const releaseNotes = readRepoFile(rel);
    assert.equal(releaseNotes.startsWith(`# Agent Overwatch v${ver} Release Notes\n`), true);
    assert.equal(releaseNotes.includes("- **Release Date:** 2026-12-27"), true);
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
  assert.match(changelog, /^## \[1\.5\.1\] - 2026-12-27$/m);
  assert.match(changelog, /^## \[1\.5\.0\] - 2026-12-27$/m);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.5.1...HEAD"), true);
  assert.equal(changelog.includes("[1.5.1]: https://github.com/punal100/agent-overwatch/releases/tag/v1.5.1"), true);
  assert.equal(changelog.includes("[1.5.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.5.0"), true);
  assert.equal(changelog.indexOf("## [1.5.1] - 2026-12-27") < changelog.indexOf("## [1.5.0] - 2026-12-27"), true);
  assert.equal(changelog.indexOf("## [1.5.0] - 2026-12-27") < changelog.indexOf("## [1.4.0] - 2026-12-19"), true);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.5.1 Release Notes](releases/v1.5.1.md)"), true);
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.5.0 Release Notes](releases/v1.5.0.md)"), true);
  assert.equal(docsReadme.indexOf("releases/v1.5.1.md") < docsReadme.indexOf("releases/v1.5.0.md"), true);
  assert.equal(docsReadme.indexOf("releases/v1.5.0.md") < docsReadme.indexOf("releases/v1.4.0.md"), true);
  assert.equal(docsReadme.includes("../gsd-companion/README.md"), true);
  assert.equal(docsReadme.includes("../gsd-companion/DO-AND-DONT.md"), true);
  assert.equal(docsReadme.includes("reference/maintainer-coding-standard.md"), true, "docs/README.md must index reference/maintainer-coding-standard.md");

  const researchReadme = readRepoFile("docs/research/README.md");
  assert.equal(researchReadme.includes("v1.5.1"), true, "docs/research/README.md must reflect active v1.5.1 maintenance");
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
  assert.equal(readme.includes("Project Status: Frozen / Archived"), false, "README.md must be unfrozen for v1.5.1");
  for (const token of [
    "v1.5.1 GSD Companion Edition",
    "gsd-companion/README.md",
    "gsd-companion/DO-AND-DONT.md",
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/prompts/INDEX.md",
    "docs/reference/maintainer-coding-standard.md",
    "node gsd-companion/scripts/build-and-check.mjs",
    "releases/tag/v1.5.1",
    "docs/releases/v1.5.1.md",
    "docs/releases/v1.5.0.md",
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.5.1 token "${token}"`);
  }

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.5.1" -->', `${rel} must carry version="1.5.1"`);
  }

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verifyReleaseIntegrity failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.5.1");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.5.1.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);

  const tagged = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v1.5.1", allowUntagged: true });
  assert.equal(tagged.ok, true, `verifyReleaseIntegrity(--tag v1.5.1) failed: ${tagged.errors.join("; ")}`);
});
