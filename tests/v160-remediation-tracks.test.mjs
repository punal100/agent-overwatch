// Tracks 0-10 remediation positive-control tests: proves mechanical checks #28-#39 in
// gsd-companion/scripts/build-and-check.mjs fail closed on real temp-dir mutations and
// recover cleanly, plus verifies recovered O-P31..O-P53 and active P49-P51 operator-words shards.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { scanTextForPrivacy } from "../harness/tools/privacy-scan.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COMPANION_SRC = path.join(REPO_ROOT, "gsd-companion");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function runAuditor(cwdDir) {
  return spawnSync(process.execPath, [path.join(cwdDir, "scripts", "build-and-check.mjs")], {
    cwd: cwdDir,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
  });
}

function withTempCompanion(prefix, fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    fs.cpSync(COMPANION_SRC, tmpDir, { recursive: true });
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, RM_OPTS);
  }
}

function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".cache") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (entry.isFile()) acc.push(full);
  }
  return acc;
}

test("build-and-check passes cleanly on live gsd-companion with all 39 mechanical checks at 0", () => {
  const res = runAuditor(COMPANION_SRC);
  assert.equal(res.status, 0, `live build-and-check failed:\n${res.stdout}\n${res.stderr}`);
  assert.match(res.stdout, /Compiled 31 prompts \(22 web, 9 t3\)/);
  assert.match(res.stdout, /PASS: 0 findings across all checks\./);
  const all39Labels = [
    "banned-vendor-hits",
    "magic-id-hits",
    "negative-phrase-hits",
    "excess-never-hits",
    "leak-hits",
    "broken-links",
    "crlf-files",
    "bom-files",
    "missing-eof-newline",
    "trailing-whitespace",
    "mojibake-hits",
    "skill-line-cap-errors",
    "script-ascii-errors",
    "prompt-plane-errors",
    "web-context7-errors",
    "standalone-skill-errs",
    "retired-mixed-sheet",
    "angle-tag-errors",
    "body-placeholder-errors",
    "mid-body-at-chip-errors",
    "inline-example-errors",
    "goal-char-cap-errors",
    "ws-equals-hits",
    "bad-opencode-install",
    "saved-info-angle-tag-hits",
    "saved-info-over-cap",
    "version-tag-hits",
    "anti-parrot-saved-info-errors",
    "skip-discuss-true-hits",
    "hardcoded-env-hits",
    "legacy-web-skills-path-hits",
    "starter-template-schema-errors",
    "local-skill-goal-errors",
    "gsd-lifecycle-coverage-errors",
    "anti-livelock-media-errors",
    "authentic-e2e-standard-errors",
    "fitment-audit-coverage-errors",
    "session-cap-governance-errors",
    "dropin-e2e-nitpick-kit-errors",
  ];
  assert.equal(all39Labels.length, 39);
  for (const label of all39Labels) {
    assert.match(res.stdout, new RegExp(`${label}:\\s+0`), `expected ${label}: 0 in stdout`);
  }
});

test("Check #28 positive control: stripping anti-parroting/counter/web-search from Saved Info fails closed and recovers", () => {
  withTempCompanion("ao-chk28-", (tmpDir) => {
    const filePath = path.join(tmpDir, "skills", "INSTRUCTIONS-FOR-GEMINI.md");
    const orig = fs.readFileSync(filePath, "utf8");
    const mutated = orig
      .replace(/parroting/gi, "echoing")
      .replace(/Counter /g, "Review ")
      .replace(/web search/gi, "reference lookup");
    assert.notEqual(mutated, orig, "mutation must alter INSTRUCTIONS-FOR-GEMINI.md");
    fs.writeFileSync(filePath, mutated, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #28 must fail closed when anti-parroting/counter/web-search are stripped");
    assert.match(red.stdout, /anti-parrot-saved-info-errors:\s+[3-9]/);

    fs.writeFileSync(filePath, orig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #28 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /anti-parrot-saved-info-errors:\s+0/);
  });
});

test("Check #29 positive control: injecting discussion bypass in markdown and JSON fails closed and recovers", () => {
  withTempCompanion("ao-chk29-", (tmpDir) => {
    const promptPath = path.join(tmpDir, "prompts", "web", "experiment-launch.md");
    const cfgPath = path.join(tmpDir, "templates", "planning-config.json");
    const promptOrig = fs.readFileSync(promptPath, "utf8");
    const cfgOrig = fs.readFileSync(cfgPath, "utf8");

    const bypassKey = ["skip", "_", "discuss"].join("");
    const promptMutated = promptOrig.replace(
      `${bypassKey}: false`,
      `${bypassKey}: true`,
    );
    const cfgMutated = cfgOrig.replace(
      `"${bypassKey}": false`,
      `"${bypassKey}": true`,
    );
    assert.notEqual(promptMutated, promptOrig, "mutation must alter experiment-launch.md");
    assert.notEqual(cfgMutated, cfgOrig, "mutation must alter planning-config.json");
    fs.writeFileSync(promptPath, promptMutated, "utf8");
    fs.writeFileSync(cfgPath, cfgMutated, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #29 must fail closed on discussion bypass in .md and .json");
    assert.match(red.stdout, /skip-discuss-true-hits:\s+[2-9]/);

    fs.writeFileSync(promptPath, promptOrig, "utf8");
    fs.writeFileSync(cfgPath, cfgOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #29 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /skip-discuss-true-hits:\s+0/);
  });
});

test("Check #30 positive control: hardcoded hardware/stack tokens fail on core surfaces while opt-in profiles remain allowed", () => {
  withTempCompanion("ao-chk30-", (tmpDir) => {
    const skillPath = path.join(tmpDir, "skills", "gsd-t3-cockpit", "SKILL.md");
    const agentsPath = path.join(tmpDir, "templates", "AGENTS.md");
    const profilePath = path.join(tmpDir, "templates", "profiles", "web-ui-e2e.md");
    const skillOrig = fs.readFileSync(skillPath, "utf8");
    const agentsOrig = fs.readFileSync(agentsPath, "utf8");
    const profileOrig = fs.readFileSync(profilePath, "utf8");

    const probeTok = ["nvid", "ia", "-", "smi"].join("");
    const browserTok = ["Play", "wright"].join("");
    const cssTok = ["Tail", "wind"].join("");

    // Opt-in profiles MAY reference stack/hardware specifics cleanly.
    fs.writeFileSync(profilePath, `${profileOrig}\n- Profile note: ${browserTok} and ${cssTok} checks.\n`, "utf8");
    const profileGreen = runAuditor(tmpDir);
    assert.equal(profileGreen.status, 0, `opt-in profile must stay exempt from check #30:\n${profileGreen.stdout}\n${profileGreen.stderr}`);
    assert.match(profileGreen.stdout, /hardcoded-env-hits:\s+0/);

    // Core generic surfaces MUST fail closed when hardware/stack tokens are injected.
    fs.writeFileSync(skillPath, `${skillOrig}\n- Probe with ${probeTok} before launch.\n`, "utf8");
    fs.writeFileSync(agentsPath, `${agentsOrig}\n- Stack uses ${browserTok} and ${cssTok}.\n`, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #30 must fail closed on core generic surfaces");
    assert.match(red.stdout, /hardcoded-env-hits:\s+[3-9]/);

    fs.writeFileSync(skillPath, skillOrig, "utf8");
    fs.writeFileSync(agentsPath, agentsOrig, "utf8");
    fs.writeFileSync(profilePath, profileOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #30 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /hardcoded-env-hits:\s+0/);
  });
});

test("Check #31 positive control: legacy skills directory path in README.md fails closed and recovers", () => {
  withTempCompanion("ao-chk31-", (tmpDir) => {
    const readmePath = path.join(tmpDir, "README.md");
    const orig = fs.readFileSync(readmePath, "utf8");
    const legacyPath = ["web", "-", "skills", "/"].join("");
    fs.writeFileSync(readmePath, `${orig}\nLegacy ref: ${legacyPath}README.md\n`, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #31 must fail closed on legacy skills directory path");
    assert.match(red.stdout, /legacy-web-skills-path-hits:\s+[1-9]/);

    fs.writeFileSync(readmePath, orig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #31 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /legacy-web-skills-path-hits:\s+0/);
  });
});

test("Check #32 positive control: broken planning-config, oversized checklist, and bad models policy fail closed and recover", () => {
  withTempCompanion("ao-chk32-", (tmpDir) => {
    const cfgPath = path.join(tmpDir, "templates", "planning-config.json");
    const checklistPath = path.join(tmpDir, "templates", "checklist.md");
    const modelsPath = path.join(tmpDir, "templates", "models.json");
    const cfgOrig = fs.readFileSync(cfgPath, "utf8");
    const checklistOrig = fs.readFileSync(checklistPath, "utf8");
    const modelsOrig = fs.readFileSync(modelsPath, "utf8");

    fs.writeFileSync(cfgPath, cfgOrig.replace('"deep_verify": true', '"deep_verify": false'), "utf8");
    fs.writeFileSync(checklistPath, `${checklistOrig}\n${"A".repeat(6200)}\n`, "utf8");
    fs.writeFileSync(modelsPath, modelsOrig.replace('"bulkVariantPolicy": "max"', '"bulkVariantPolicy": "low"'), "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #32 must fail closed on schema/size violations");
    assert.match(red.stdout, /starter-template-schema-errors:\s+[3-9]/);

    fs.writeFileSync(cfgPath, cfgOrig, "utf8");
    fs.writeFileSync(checklistPath, checklistOrig, "utf8");
    fs.writeFileSync(modelsPath, modelsOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #32 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /starter-template-schema-errors:\s+0/);
  });
});

test("Check #33 positive control: bloated or non-column-0 local-skill /goal template fails closed and recovers", () => {
  withTempCompanion("ao-chk33-", (tmpDir) => {
    const gtPath = path.join(tmpDir, "local-skill", "gsd-local-orchestrator", "references", "goal-templates.md");
    const orig = fs.readFileSync(gtPath, "utf8");
    const mutated = orig
      .replace("/goal # auto-phase", "goal # auto-phase")
      .replace("# Step 2 -- Execute & Wire Permanent Tests", `# Step 2 -- Execute & Wire Permanent Tests\n${"B".repeat(3600)}`);
    assert.notEqual(mutated, orig, "mutation must alter goal-templates.md");
    fs.writeFileSync(gtPath, mutated, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #33 must fail closed on missing /goal prefix and >3500-char bloat");
    assert.match(red.stdout, /local-skill-goal-errors:\s+[2-9]/);

    fs.writeFileSync(gtPath, orig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #33 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /local-skill-goal-errors:\s+0/);
  });
});

test("Check #34 positive control: removing /gsd-spec-phase across kit fails closed and recovers", () => {
  withTempCompanion("ao-chk34-", (tmpDir) => {
    const snapshots = new Map();
    for (const filePath of walkFiles(tmpDir)) {
      if (!filePath.endsWith(".md") && !filePath.endsWith(".json")) continue;
      const orig = fs.readFileSync(filePath, "utf8");
      if (orig.includes("/gsd-spec-phase")) {
        snapshots.set(filePath, orig);
        fs.writeFileSync(filePath, orig.replaceAll("/gsd-spec-phase", "/gsd-removed-cmd"), "utf8");
      }
    }
    assert.ok(snapshots.size >= 1, "live kit must reference /gsd-spec-phase in at least one file");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #34 must fail closed when /gsd-spec-phase is removed across kit");
    assert.match(red.stdout, /gsd-lifecycle-coverage-errors:\s+[1-9]/);

    for (const [filePath, orig] of snapshots.entries()) {
      fs.writeFileSync(filePath, orig, "utf8");
    }
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #34 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /gsd-lifecycle-coverage-errors:\s+0/);
  });
});

test("Check #35 positive control: removing taxonomy code, max-2 cap, or bounded Drive retries fails closed and recovers", () => {
  withTempCompanion("ao-chk35-", (tmpDir) => {
    const visSkillPath = path.join(tmpDir, "skills", "visual-ui-audit", "SKILL.md");
    const visRefPath = path.join(tmpDir, "skills", "visual-ui-audit", "references", "e2e-and-media-protocol.md");
    const driveSkillPath = path.join(tmpDir, "skills", "drive-research-sync", "SKILL.md");
    const visSkillOrig = fs.readFileSync(visSkillPath, "utf8");
    const visRefOrig = fs.readFileSync(visRefPath, "utf8");
    const driveSkillOrig = fs.readFileSync(driveSkillPath, "utf8");

    const visSkillMut = visSkillOrig
      .replace(/Max-2/gi, "Unbounded")
      .replace(/max `2` rounds/gi, "unbounded rounds");
    const visRefMut = visRefOrig.replace(/UNWIRED_PROD_PATH/g, "REMOVED_CODE");
    const driveSkillMut = driveSkillOrig.replace(/`3` bounded backoff retries/gi, "zero retries");
    assert.notEqual(visSkillMut, visSkillOrig);
    assert.notEqual(visRefMut, visRefOrig);
    assert.notEqual(driveSkillMut, driveSkillOrig);

    fs.writeFileSync(visSkillPath, visSkillMut, "utf8");
    fs.writeFileSync(visRefPath, visRefMut, "utf8");
    fs.writeFileSync(driveSkillPath, driveSkillMut, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #35 must fail closed on missing taxonomy code, max-2 cap, or Drive retries");
    assert.match(red.stdout, /anti-livelock-media-errors:\s+[3-9]/);

    fs.writeFileSync(visSkillPath, visSkillOrig, "utf8");
    fs.writeFileSync(visRefPath, visRefOrig, "utf8");
    fs.writeFileSync(driveSkillPath, driveSkillOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #35 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /anti-livelock-media-errors:\s+0/);
  });
});

test("Track 1 CE-08: all 3 recovered operator-words shards exist, stay < 14 KB pure ASCII, and cover all 35 O-P31..O-P53 directives", () => {
  const expectedByShard = {
    "operator-words-recovered-part-1.md": [
      "O-P31", "O-P31a", "O-P31b", "O-P32", "O-P33", "O-P33a", "O-P33b", "O-P34", "O-P35",
    ],
    "operator-words-recovered-part-2.md": [
      "O-P36", "O-P36a", "O-P37", "O-P38", "O-P39", "O-P40", "O-P40a", "O-P41", "O-P42", "O-P42a", "O-P42b", "O-P43",
    ],
    "operator-words-recovered-part-3.md": [
      "O-P44", "O-P44a", "O-P44b", "O-P44c", "O-P44d", "O-P45", "O-P46", "O-P47", "O-P48", "O-P49", "O-P50", "O-P51", "O-P52", "O-P53",
    ],
  };

  const reqDir = path.join(REPO_ROOT, "docs", "reference", "requirements");
  const seen = new Set();
  for (const [filename, expectedIds] of Object.entries(expectedByShard)) {
    const abs = path.join(reqDir, filename);
    assert.equal(fs.existsSync(abs), true, `missing recovered shard ${filename}`);
    const content = fs.readFileSync(abs, "utf8");
    const bytes = Buffer.byteLength(content, "utf8");
    assert.equal(bytes < 14336, true, `${filename} is ${bytes} B (must stay < 14,336 B)`);
    assert.equal(/[^\x00-\x7F]/.test(content), false, `${filename} must stay pure 7-bit ASCII`);
    assert.equal(content.includes("\r"), false, `${filename} must use LF line endings`);
    assert.equal(content.endsWith("\n"), true, `${filename} must end with trailing newline`);
    assert.deepEqual(scanTextForPrivacy(content, { allowTokens: [], identities: [] }), [], `${filename} must have 0 privacy leaks`);

    const foundIds = [...content.matchAll(/^### (O-P\d+[a-z]?)\b/gm)].map((m) => m[1]);
    assert.deepEqual(foundIds, expectedIds, `${filename} directive headings mismatch`);
    for (const id of foundIds) {
      assert.equal(seen.has(id), false, `duplicate recovered directive ID ${id}`);
      seen.add(id);
    }
  }
  assert.equal(seen.size, 35, `expected exactly 35 recovered O-P31..O-P53 directives, found ${seen.size}`);
});

test("Check #32 sessionCaps positive control: setting maxActiveFrontierSessions to 5 fails closed and recovers", () => {
  withTempCompanion("ao-chk32-caps-", (tmpDir) => {
    const modelsPath = path.join(tmpDir, "templates", "models.json");
    const orig = fs.readFileSync(modelsPath, "utf8");
    const mutated = orig.replace('"maxActiveFrontierSessions": 1', '"maxActiveFrontierSessions": 5');
    assert.notEqual(mutated, orig, "mutation must alter templates/models.json maxActiveFrontierSessions");
    fs.writeFileSync(modelsPath, mutated, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #32 must fail closed when maxActiveFrontierSessions is mutated to 5");
    assert.match(red.stdout, /starter-template-schema-errors:\s+[1-9]/);

    fs.writeFileSync(modelsPath, orig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #32 sessionCaps must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /starter-template-schema-errors:\s+0/);
  });
});

test("Check #36 positive control: stripping naturalWidth > 0 and visible-cursor lines fails closed and recovers", () => {
  withTempCompanion("ao-chk36-", (tmpDir) => {
    const visSkillPath = path.join(tmpDir, "skills", "visual-ui-audit", "SKILL.md");
    const visRefPath = path.join(tmpDir, "skills", "visual-ui-audit", "references", "e2e-and-media-protocol.md");
    const e2ePromptPath = path.join(tmpDir, "prompts", "web", "e2e-probe-triage.md");
    const visSkillOrig = fs.readFileSync(visSkillPath, "utf8");
    const visRefOrig = fs.readFileSync(visRefPath, "utf8");
    const e2ePromptOrig = fs.readFileSync(e2ePromptPath, "utf8");

    const stripE2e = (text) =>
      text
        .replace(/naturalWidth\s*>\s*0/gi, "imgLoaded")
        .replace(/visible[^\n]*cursor/gi, "standard pointer");

    const visSkillMut = stripE2e(visSkillOrig);
    const visRefMut = stripE2e(visRefOrig);
    const e2ePromptMut = stripE2e(e2ePromptOrig);
    assert.notEqual(visSkillMut, visSkillOrig);
    assert.notEqual(visRefMut, visRefOrig);
    assert.notEqual(e2ePromptMut, e2ePromptOrig);

    fs.writeFileSync(visSkillPath, visSkillMut, "utf8");
    fs.writeFileSync(visRefPath, visRefMut, "utf8");
    fs.writeFileSync(e2ePromptPath, e2ePromptMut, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #36 must fail closed when naturalWidth > 0 & visible-cursor lines are stripped");
    assert.match(red.stdout, /authentic-e2e-standard-errors:\s+[1-9]/);

    fs.writeFileSync(visSkillPath, visSkillOrig, "utf8");
    fs.writeFileSync(visRefPath, visRefOrig, "utf8");
    fs.writeFileSync(e2ePromptPath, e2ePromptOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #36 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /authentic-e2e-standard-errors:\s+0/);
  });
});

test("Check #37 positive control: stripping Split-Brain Store or docs/how-to/testing-and-verification/ fails closed and recovers", () => {
  withTempCompanion("ao-chk37-", (tmpDir) => {
    const fitmentWebPath = path.join(tmpDir, "prompts", "web", "codebase-fitment-audit.md");
    const agentsPath = path.join(tmpDir, "templates", "AGENTS.md");
    const fitmentWebOrig = fs.readFileSync(fitmentWebPath, "utf8");
    const agentsOrig = fs.readFileSync(agentsPath, "utf8");

    const fitmentWebMut = fitmentWebOrig.replace(/Split-Brain Store/gi, "Unrelated Layer");
    const agentsMut = agentsOrig.replaceAll("docs/how-to/testing-and-verification/", "docs/how-to/removed/");
    assert.notEqual(fitmentWebMut, fitmentWebOrig);
    assert.notEqual(agentsMut, agentsOrig);

    fs.writeFileSync(fitmentWebPath, fitmentWebMut, "utf8");
    fs.writeFileSync(agentsPath, agentsMut, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #37 must fail closed when Split-Brain Store or testing-and-verification path is stripped");
    assert.match(red.stdout, /fitment-audit-coverage-errors:\s+[2-9]/);

    fs.writeFileSync(fitmentWebPath, fitmentWebOrig, "utf8");
    fs.writeFileSync(agentsPath, agentsOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #37 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /fitment-audit-coverage-errors:\s+0/);
  });
});

test("Check #38 positive control: stripping frontier session cap references fails closed and recovers", () => {
  withTempCompanion("ao-chk38-", (tmpDir) => {
    const cockpitPath = path.join(tmpDir, "skills", "gsd-t3-cockpit", "SKILL.md");
    const launchPath = path.join(tmpDir, "prompts", "web", "unattended-launch.md");
    const doDontPath = path.join(tmpDir, "DO-AND-DONT.md");
    const cockpitOrig = fs.readFileSync(cockpitPath, "utf8");
    const launchOrig = fs.readFileSync(launchPath, "utf8");
    const doDontOrig = fs.readFileSync(doDontPath, "utf8");

    const stripCaps = (text) =>
      text
        .replace(/maxActiveFrontierSessions/gi, "unboundedTierSlots")
        .replace(/\bmax\s+`?1`?\s+(?:active\s+)?frontier/gi, "unlimited high-tier");

    const cockpitMut = stripCaps(cockpitOrig);
    const launchMut = stripCaps(launchOrig);
    const doDontMut = stripCaps(doDontOrig);
    assert.notEqual(cockpitMut, cockpitOrig);
    assert.notEqual(launchMut, launchOrig);
    assert.notEqual(doDontMut, doDontOrig);

    fs.writeFileSync(cockpitPath, cockpitMut, "utf8");
    fs.writeFileSync(launchPath, launchMut, "utf8");
    fs.writeFileSync(doDontPath, doDontMut, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #38 must fail closed when frontier session cap references are stripped");
    assert.match(red.stdout, /session-cap-governance-errors:\s+[3-9]/);

    fs.writeFileSync(cockpitPath, cockpitOrig, "utf8");
    fs.writeFileSync(launchPath, launchOrig, "utf8");
    fs.writeFileSync(doDontPath, doDontOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #38 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /session-cap-governance-errors:\s+0/);
  });
});

test("Check #39 positive control: stripping CLS === 0, scrollWidth <= clientWidth, and Binary Oracle across drop-in E2E/nitpick kit fails closed and recovers", () => {
  withTempCompanion("ao-chk39-", (tmpDir) => {
    const kitFiles = [
      path.join(tmpDir, "templates", "testing-and-verification", "README.md"),
      path.join(tmpDir, "templates", "testing-and-verification", "run-iterative-human-e2e-and-gsd-triage.md"),
      path.join(tmpDir, "templates", "testing-and-verification", "ui-ux-nitpick-and-requirements-audit.md"),
      path.join(tmpDir, "templates", "testing-and-verification", "operator-word-verification-methods.md"),
      path.join(tmpDir, "local-skill", "gsd-e2e-human-verifier", "SKILL.md"),
      path.join(tmpDir, "local-skill", "gsd-e2e-human-verifier", "references", "human-e2e-and-nitpick-oracles.md"),
    ];
    const snapshots = new Map();
    let mutatedCount = 0;
    for (const filePath of kitFiles) {
      const orig = fs.readFileSync(filePath, "utf8");
      const mutated = orig
        .replace(/CLS\s*===\s*0/gi, "layoutStable")
        .replace(/scrollWidth\s*<=\s*clientWidth/gi, "widthWithinBounds")
        .replace(/Binary Oracle/gi, "Pass Criterion");
      if (mutated !== orig) {
        snapshots.set(filePath, orig);
        fs.writeFileSync(filePath, mutated, "utf8");
        mutatedCount += 1;
      }
    }
    assert.ok(mutatedCount >= 4, `expected >= 4 drop-in kit files mutated, got ${mutatedCount}`);

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "check #39 must fail closed when CLS === 0, scrollWidth <= clientWidth, and Binary Oracle are stripped");
    assert.match(red.stdout, /dropin-e2e-nitpick-kit-errors:\s+[3-9]/);

    for (const [filePath, orig] of snapshots.entries()) {
      fs.writeFileSync(filePath, orig, "utf8");
    }
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `check #39 must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /dropin-e2e-nitpick-kit-errors:\s+0/);
  });
});

test("Track 10: active operator-words-part-3.md shard exists, stays < 14 KB pure ASCII LF, 0 leaks, and records P49, P50, and P51", () => {
  const part3Path = path.join(REPO_ROOT, "docs", "reference", "requirements", "operator-words-part-3.md");
  assert.equal(fs.existsSync(part3Path), true, "operator-words-part-3.md must exist");
  const content = fs.readFileSync(part3Path, "utf8");
  const bytes = Buffer.byteLength(content, "utf8");
  assert.equal(bytes < 14336, true, `operator-words-part-3.md is ${bytes} B (must stay < 14,336 B)`);
  assert.equal(/[^\x00-\x7F]/.test(content), false, "operator-words-part-3.md must stay pure 7-bit ASCII");
  assert.equal(content.includes("\r"), false, "operator-words-part-3.md must use LF line endings");
  assert.equal(content.endsWith("\n"), true, "operator-words-part-3.md must end with trailing newline");
  assert.deepEqual(scanTextForPrivacy(content, { allowTokens: [], identities: [] }), [], "operator-words-part-3.md must have 0 privacy leaks");
  assert.match(content, /^### P49\b/m, "operator-words-part-3.md must record P49");
  assert.match(content, /^### P50\b/m, "operator-words-part-3.md must record P50");
  assert.match(content, /^### P51\b/m, "operator-words-part-3.md must record P51");
});
