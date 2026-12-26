// v1.5.0 GSD Companion Edition: gsd-companion kit compiler/auditor, <= 3,600-char
// T3 /goal caps, T3 unstick discipline, unfrozen README, and release integrity parity.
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

test("v1.5.0 gsd-companion build-and-check passes deterministically with 0 findings and <= 3,600-char /goal caps", () => {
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
  assert.match(run1.stdout, /PASS: 0 findings across all checks\./);
  assert.match(run1.stdout, /goal-char-cap-errors:\s+0/);

  const t3GoalFiles = [
    "gsd-companion/prompts/t3/goal-auto.md",
    "gsd-companion/prompts/t3/goal-semi.md",
    "gsd-companion/prompts/t3/goal-ask-first.md",
    "gsd-companion/prompts/t3/goal-plan.md",
    "gsd-companion/prompts/t3/drift-close.md",
  ];
  for (const rel of t3GoalFiles) {
    const text = readRepoFile(rel);
    const blocks = extractFencedBlocks(text);
    assert.equal(blocks.length, 1, `${rel} must contain exactly 1 fenced /goal block`);
    assert.equal(blocks[0].startsWith("/goal "), true, `${rel} must start at column 0 with "/goal "`);
    assert.equal(blocks[0].length <= 3500, true, `${rel} block is ${blocks[0].length} chars (must be <= 3500)`);
    assert.equal(blocks[0].length < 3600, true, `${rel} block must stay strictly under 3600 chars`);
  }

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
});

test("v1.5.0 release metadata, unfrozen README, docs index, CHANGELOG, and verify-release parity", () => {
  assert.equal(PACKAGE_VERSION, "1.5.0");
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.equal(pkg.version, "1.5.0");
  assert.equal(pkg.files.includes("gsd-companion/"), true, 'package.json "files" must include "gsd-companion/"');
  assert.equal(pkg.scripts.test.includes("tests/v150-gsd-companion.test.mjs"), true);
  assert.equal(pkg.scripts.test.split("tests/v150-gsd-companion.test.mjs").length - 1, 1);

  const harnessCfg = JSON.parse(readRepoFile(".agent-harness.json"));
  assert.equal(harnessCfg.docScanDirs.includes("gsd-companion"), true, ".agent-harness.json docScanDirs must include gsd-companion");
  const v150Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.5.0.md");
  const v140Idx = harnessCfg.standingPureDocs.indexOf("docs/releases/v1.4.0.md");
  assert.equal(v150Idx >= 0, true, "standingPureDocs must include docs/releases/v1.5.0.md");
  assert.equal(v150Idx, v140Idx - 1, "docs/releases/v1.5.0.md must sit directly above docs/releases/v1.4.0.md");

  const agentsMd = readRepoFile("AGENTS.md");
  assert.equal(agentsMd.includes("gsd-companion/"), true, "AGENTS.md must document gsd-companion/");

  const releaseNotes = readRepoFile("docs/releases/v1.5.0.md");
  assert.equal(releaseNotes.startsWith("# Agent Overwatch v1.5.0 Release Notes\n"), true);
  assert.equal(releaseNotes.includes("- **Release Date:** 2026-12-27"), true);
  assert.equal(releaseNotes.includes("- **Tag:** `v1.5.0`"), true);
  for (const section of [
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
  ]) {
    assert.equal(releaseNotes.includes(section), true, `docs/releases/v1.5.0.md missing "${section}"`);
  }
  assert.equal(/[^\x00-\x7F]/.test(releaseNotes), false, "docs/releases/v1.5.0.md must stay pure 7-bit ASCII");
  assert.equal(releaseNotes.includes("\r"), false, "docs/releases/v1.5.0.md must use LF line endings");
  assert.equal(releaseNotes.endsWith("\n"), true);
  assert.deepEqual(scanTextForPrivacy(releaseNotes, { allowTokens: [], identities: [] }), []);

  const changelog = readRepoFile("CHANGELOG.md");
  assert.match(changelog, /^## \[1\.5\.0\] - 2026-12-27$/m);
  assert.equal(changelog.includes("[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.5.0...HEAD"), true);
  assert.equal(changelog.includes("[1.5.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.5.0"), true);
  assert.equal(changelog.indexOf("## [1.5.0] - 2026-12-27") < changelog.indexOf("## [1.4.0] - 2026-12-19"), true);

  const docsReadme = readRepoFile("docs/README.md");
  assert.equal(docsReadme.includes("- [Agent Overwatch v1.5.0 Release Notes](releases/v1.5.0.md)"), true);
  assert.equal(docsReadme.indexOf("releases/v1.5.0.md") < docsReadme.indexOf("releases/v1.4.0.md"), true);
  assert.equal(docsReadme.includes("../gsd-companion/README.md"), true);

  const readme = readRepoFile("README.md");
  assert.equal(Buffer.byteLength(readme, "utf8") <= 15360, true, `README.md must stay <= 15360 B (got ${Buffer.byteLength(readme, "utf8")} B)`);
  assert.equal(/[^\x00-\x7F]/.test(readme), false, "README.md must stay pure 7-bit ASCII");
  assert.equal(readme.includes("\r"), false, "README.md must use LF line endings");
  assert.equal(readme.includes("Project Status: Frozen / Archived"), false, "README.md must be unfrozen for v1.5.0");
  for (const token of [
    "v1.5.0 GSD Companion Edition",
    "gsd-companion/README.md",
    "gsd-companion/templates/AGENTS.md",
    "gsd-companion/prompts/INDEX.md",
    "node gsd-companion/scripts/build-and-check.mjs",
    "releases/tag/v1.5.0",
    "docs/releases/v1.5.0.md",
  ]) {
    assert.equal(readme.includes(token), true, `README.md missing v1.5.0 token "${token}"`);
  }

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(readRepoFile(rel).split("\n")[0], '<!-- overwatch:managed:start version="1.5.0" -->', `${rel} must carry version="1.5.0"`);
  }

  const integrity = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, allowUntagged: true });
  assert.equal(integrity.ok, true, `verifyReleaseIntegrity failed: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.version, "1.5.0");
  assert.equal(integrity.releaseNoteRel, "docs/releases/v1.5.0.md");
  assert.equal(integrity.privacy.findings.length, 0);
  assert.equal(integrity.privacy.truncated, false);
  assert.equal(integrity.diataxis && integrity.diataxis.ok, true);

  const tagged = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v1.5.0", allowUntagged: true });
  assert.equal(tagged.ok, true, `verifyReleaseIntegrity(--tag v1.5.0) failed: ${tagged.errors.join("; ")}`);
});
