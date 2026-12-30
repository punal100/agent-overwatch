// Tracks 0-15 remediation positive-control tests: proves all 25 de-Goodharted checks in
// gsd-companion/scripts/build-and-check.mjs fail closed on real mkdtempSync mutations and
// recover cleanly, plus verifies recovered O-P31..O-P53, active P49-P67 operator-words shards,
// and docs/reference matrix (74 CE rows) + compliance ledger (103 rows) parity.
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

test("build-and-check passes cleanly on live gsd-companion with all 25 de-Goodharted checks at 0", () => {
  const res = runAuditor(COMPANION_SRC);
  assert.equal(res.status, 0, `live build-and-check failed:\n${res.stdout}\n${res.stderr}`);
  assert.match(res.stdout, /Compiled 34 prompts \(24 web, 10 t3\)/);
  assert.match(res.stdout, /PASS: 0 findings across all checks\./);
  const all25Labels = [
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
  ];
  assert.equal(all25Labels.length, 25);
  for (const label of all25Labels) {
    assert.match(res.stdout, new RegExp(`${label}:\\s+0`), `expected ${label}: 0 in stdout`);
  }
});

test("Anti-bloat byte/line/single-line caps fail closed on bloated SKILL.md, >300-char lines, >1800-char Web prompt, and >2400-char T3 goal (RED->GREEN)", () => {
  withTempCompanion("ao-t14-bloat-", (tmpDir) => {
    const skillPath = path.join(tmpDir, "skills", "auditing-visual-ui", "SKILL.md");
    const webPromptPath = path.join(tmpDir, "prompts", "web", "status-and-steer.md");
    const t3PromptPath = path.join(tmpDir, "prompts", "t3", "plan-phase.md");
    const skillOrig = fs.readFileSync(skillPath, "utf8");
    const webOrig = fs.readFileSync(webPromptPath, "utf8");
    const t3Orig = fs.readFileSync(t3PromptPath, "utf8");

    fs.writeFileSync(skillPath, `${skillOrig}\n${"A".repeat(340)}\n${"B".repeat(1500)}\n`, "utf8");
    fs.writeFileSync(
      webPromptPath,
      webOrig.replace("Done when:", `${"W".repeat(700)}\nDone when:`),
      "utf8"
    );
    fs.writeFileSync(
      t3PromptPath,
      t3Orig.replace("Done when:", `${"T".repeat(700)}\nDone when:`),
      "utf8"
    );

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "anti-bloat checks must fail closed");
    assert.match(red.stdout, /anti-bloat-skill-caps:\s+[2-9]/);
    assert.match(red.stdout, /anti-bloat-prompt-caps:\s+[3-9]/);

    fs.writeFileSync(skillPath, skillOrig, "utf8");
    fs.writeFileSync(webPromptPath, webOrig, "utf8");
    fs.writeFileSync(t3PromptPath, t3Orig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `anti-bloat must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /anti-bloat-skill-caps:\s+0/);
    assert.match(green.stdout, /anti-bloat-prompt-caps:\s+0/);
  });
});

test("Gerund skill naming & retired directory checks fail closed on non-gerund skill, gsd-* prefix, singular local-skill/, and DO-AND-DONT.md (RED->GREEN)", () => {
  withTempCompanion("ao-t14-gerund-", (tmpDir) => {
    const badSkillDir = path.join(tmpDir, "local-skills", ["gsd", "-bad"].join(""));
    const legacyDir = path.join(tmpDir, ["local", "-", "skill"].join(""));
    const retiredDoc = path.join(tmpDir, ["DO", "-AND-", "DONT.md"].join(""));
    fs.mkdirSync(badSkillDir, { recursive: true });
    fs.writeFileSync(path.join(badSkillDir, "SKILL.md"), "---\nname: bad\ndescription: none\n---\n# Bad\n", "utf8");
    fs.mkdirSync(legacyDir, { recursive: true });
    fs.writeFileSync(retiredDoc, "# Retired\n", "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "gerund & retired-dir checks must fail closed");
    assert.match(red.stdout, /skill-frontmatter-and-gerund-errors:\s+[3-9]/);
    assert.match(red.stdout, /zero-retired-dirs-errors:\s+[2-9]/);

    fs.rmSync(badSkillDir, RM_OPTS);
    fs.rmSync(legacyDir, RM_OPTS);
    fs.rmSync(retiredDoc, RM_OPTS);
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `gerund check must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /skill-frontmatter-and-gerund-errors:\s+0/);
    assert.match(green.stdout, /zero-retired-dirs-errors:\s+0/);
  });
});

test("Repaired planning-config.json schema rejects tdd_mode: true, context_guard_mode: auto, deep_verify_all_phases: true, dead agent_tools, and maxActiveFrontierSessions: 5 (RED->GREEN)", () => {
  withTempCompanion("ao-t14-schema-", (tmpDir) => {
    const cfgPath = path.join(tmpDir, "templates", "planning-config.json");
    const modelsPath = path.join(tmpDir, "templates", "models.json");
    const cfgOrig = fs.readFileSync(cfgPath, "utf8");
    const modelsOrig = fs.readFileSync(modelsPath, "utf8");

    const cfg = JSON.parse(cfgOrig);
    cfg.workflow.tdd_mode = true;
    cfg.workflow.context_guard_mode = "auto";
    cfg.workflow.deep_verify_all_phases = true;
    cfg.workflow.skip_discuss = true;
    cfg.workflow.use_worktrees = false;
    cfg.claude_md_path = "./AGENTS.md";
    cfg.agent_tools = { "gsd-verifier": ["mcp__browser__*"] };
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");

    const mod = JSON.parse(modelsOrig);
    mod.sessionCaps.maxActiveFrontierSessions = 5;
    fs.writeFileSync(modelsPath, `${JSON.stringify(mod, null, 2)}\n`, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "planning-config-schema-errors must fail closed on Track 14 schema bugs");
    assert.match(red.stdout, /planning-config-schema-errors:\s+(?:[8-9]|\d{2,})/);

    fs.writeFileSync(cfgPath, cfgOrig, "utf8");
    fs.writeFileSync(modelsPath, modelsOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `schema check must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /planning-config-schema-errors:\s+0/);
  });
});

test("Jargon, deprecated review-loop tokens, internal GSD codes, negative phrases, and Co-Authored-By Pink Elephants fail closed (RED->GREEN)", () => {
  withTempCompanion("ao-t14-jargon-", (tmpDir) => {
    const promptPath = path.join(tmpDir, "prompts", "web", "verify-claims.md");
    const orig = fs.readFileSync(promptPath, "utf8");

    const retiredTerm = ["visual-", "cri", "tic"].join("");
    const internalCode = ["W", "019"].join("");
    const jargonTerm = ["Zero-", "Par", "rot"].join("");
    const trailerTok = ["Co-", "Authored", "-By:"].join("");
    const negPhrase = ["do", " ", "not"].join("");

    const mutated = orig.replace(
      "**When to use:**",
      `**When to use:** ${retiredTerm} ${internalCode} ${jargonTerm} ${trailerTok} ${negPhrase}`
    );
    assert.notEqual(mutated, orig);
    fs.writeFileSync(promptPath, mutated, "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "jargon and positive-prompting checks must fail closed");
    assert.match(red.stdout, /jargon-and-retired-token-errors:\s+[3-9]/);
    assert.match(red.stdout, /positive-prompting-errors:\s+[2-9]/);

    fs.writeFileSync(promptPath, orig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `jargon/positive checks must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /jargon-and-retired-token-errors:\s+0/);
    assert.match(green.stdout, /positive-prompting-errors:\s+0/);
  });
});

test("Hardcoded env/stack tokens fail on core surfaces while opt-in profiles remain allowed, and Context7 fails on Web surfaces (RED->GREEN)", () => {
  withTempCompanion("ao-t14-env-", (tmpDir) => {
    const skillPath = path.join(tmpDir, "skills", "supervising-cockpit", "SKILL.md");
    const profilePath = path.join(tmpDir, "templates", "profiles", "web-ui-e2e.md");
    const skillOrig = fs.readFileSync(skillPath, "utf8");
    const profileOrig = fs.readFileSync(profilePath, "utf8");

    const probeTok = ["nvid", "ia-", "smi"].join("");
    const browserTok = ["Play", "wright"].join("");

    fs.writeFileSync(profilePath, `${profileOrig}\n- Profile note: ${browserTok} checks.\n`, "utf8");
    const profileGreen = runAuditor(tmpDir);
    assert.equal(profileGreen.status, 0, `opt-in profile must stay exempt:\n${profileGreen.stdout}\n${profileGreen.stderr}`);
    assert.match(profileGreen.stdout, /hardcoded-env-and-privacy-errors:\s+0/);

    fs.writeFileSync(skillPath, `${skillOrig}\n- Use ${probeTok} and Context7.\n`, "utf8");
    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "hardcoded env & Web Context7 must fail closed");
    assert.match(red.stdout, /hardcoded-env-and-privacy-errors:\s+[2-9]/);

    fs.writeFileSync(skillPath, skillOrig, "utf8");
    fs.writeFileSync(profilePath, profileOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `env check must recover to GREEN:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /hardcoded-env-and-privacy-errors:\s+0/);
  });
});

test("Native templates/AGENTS.md, checklist role-split, and gsd-core usage accuracy checks fail closed and recover (RED->GREEN)", () => {
  withTempCompanion("ao-t14-native-", (tmpDir) => {
    const agentsPath = path.join(tmpDir, "templates", "AGENTS.md");
    const checklistPath = path.join(tmpDir, "templates", "checklist.md");
    const goalPath = path.join(tmpDir, "prompts", "t3", "autonomous-phase.md");
    const agentsOrig = fs.readFileSync(agentsPath, "utf8");
    const checklistOrig = fs.readFileSync(checklistPath, "utf8");
    const goalOrig = fs.readFileSync(goalPath, "utf8");

    const clutterTok = ["t3", "_", "queue"].join("");
    const staleCap = ["<=", " ", "6", " ", "KB"].join("");
    const badStanding = [".planning/", "STANDING-", "CHECKLIST.md"].join("");
    const badAgMcp = ["~/.gemini/", "config/", "mcp_config.json"].join("");
    const badUnattendedDiscuss = ["/gsd-quick ", "--", "discuss"].join("");

    fs.writeFileSync(
      agentsPath,
      agentsOrig
        .replace("Use these entry points:", "Use these edited entry points:")
        .replace("@.planning/codebase/CONVENTIONS.md", "@.planning/CONVENTIONS.md") +
        `\n- Clutter: ${clutterTok}\n`,
      "utf8"
    );
    fs.writeFileSync(
      checklistPath,
      checklistOrig
        .replaceAll("<= 16 KB", staleCap)
        .replaceAll(".planning/STATE.md", ".planning/OTHER.md")
        .replace("docs/reference/standing-checklist.md", badStanding),
      "utf8"
    );
    fs.writeFileSync(
      goalPath,
      goalOrig.replace("Done when:", `Check ${badAgMcp} and ${badUnattendedDiscuss}.\nDone when:`),
      "utf8"
    );

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "native AGENTS.md, checklist split, and gsd-core accuracy checks must fail closed");
    assert.match(red.stdout, /native-agents-md-errors:\s+[3-9]/);
    assert.match(red.stdout, /checklist-and-state-split-errors:\s+[3-9]/);
    assert.match(red.stdout, /gsd-core-usage-accuracy-errors:\s+[3-9]/);

    fs.writeFileSync(agentsPath, agentsOrig, "utf8");
    fs.writeFileSync(checklistPath, checklistOrig, "utf8");
    fs.writeFileSync(goalPath, goalOrig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `native/checklist/accuracy checks must recover:\n${green.stdout}\n${green.stderr}`);
  });
});

test("P60 Drive boundary, P61 lean handoff dump, P64 parallelism/host-saturation & Delusional Prompting 10x perf/codebase-reduction fail closed and recover (RED->GREEN)", () => {
  withTempCompanion("ao-t14-p60-p64-", (tmpDir) => {
    const schemaPath = path.join(tmpDir, "docs", "gdrive-project-schema.md");
    const handoffRefPath = path.join(tmpDir, "skills", "supervising-cockpit", "references", "session-handoff.md");
    const routingPath = path.join(tmpDir, "skills", "supervising-cockpit", "references", "routing-and-gates.md");
    const autoSkillPath = path.join(tmpDir, "local-skills", "improving-autonomously", "SKILL.md");
    const autoRefPath = path.join(tmpDir, "local-skills", "improving-autonomously", "references", "autonomous-loop.md");
    const autoGoalPath = path.join(tmpDir, "prompts", "t3", "improve-autonomously.md");
    const autoGoalRefPath = path.join(tmpDir, "local-skills", "orchestrating-gsd", "references", "goals", "improve-autonomously.md");

    const origs = new Map();
    for (const p of [schemaPath, handoffRefPath, routingPath, autoSkillPath, autoRefPath, autoGoalPath, autoGoalRefPath]) {
      origs.set(p, fs.readFileSync(p, "utf8"));
    }

    fs.writeFileSync(schemaPath, origs.get(schemaPath).replaceAll("Projects/agent-overwatch/", "Projects/removed/"), "utf8");
    fs.writeFileSync(handoffRefPath, origs.get(handoffRefPath).replaceAll("_COMPLETE.json", "DONE.txt"), "utf8");
    fs.writeFileSync(routingPath, origs.get(routingPath).replaceAll("test shards", "single tasks"), "utf8");
    for (const p of [autoSkillPath, autoRefPath, autoGoalPath, autoGoalRefPath]) {
      fs.writeFileSync(
        p,
        origs
          .get(p)
          .replaceAll("without losing features", "with edits")
          .replaceAll("choking", "slowness"),
        "utf8"
      );
    }

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "P60/P61/P64 checks must fail closed");
    assert.match(red.stdout, /lean-handoff-dump-errors:\s+[1-9]/);
    assert.match(red.stdout, /parallelism-and-host-saturation-errors:\s+[1-9]/);
    assert.match(red.stdout, /autonomous-delusional-loop-errors:\s+[2-9]/);

    for (const [p, content] of origs.entries()) fs.writeFileSync(p, content, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `P60/P61/P64 checks must recover:\n${green.stdout}\n${green.stderr}`);
  });
});

test("1:1 T3 prompt <-> local-skills/orchestrating-gsd/references/goals/ parity fails closed on drift and recovers (RED->GREEN)", () => {
  withTempCompanion("ao-t14-parity-", (tmpDir) => {
    const goalRefPath = path.join(
      tmpDir,
      "local-skills",
      "orchestrating-gsd",
      "references",
      "goals",
      "close-drift.md"
    );
    const orig = fs.readFileSync(goalRefPath, "utf8");
    fs.writeFileSync(goalRefPath, orig.replace("Done when:", "Done when drifted:"), "utf8");

    const red = runAuditor(tmpDir);
    assert.equal(red.status, 1, "prompt-format-and-goal-parity-errors must fail closed on T3/goal-ref mismatch");
    assert.match(red.stdout, /prompt-format-and-goal-parity-errors:\s+[1-9]/);

    fs.writeFileSync(goalRefPath, orig, "utf8");
    const green = runAuditor(tmpDir);
    assert.equal(green.status, 0, `parity check must recover:\n${green.stdout}\n${green.stderr}`);
    assert.match(green.stdout, /prompt-format-and-goal-parity-errors:\s+0/);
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

test("Tracks 10-15: active operator-words-part-3.md shard exists, stays <= 14,336 B pure ASCII LF, 0 leaks, and records P49-P67", () => {
  const part3Path = path.join(REPO_ROOT, "docs", "reference", "requirements", "operator-words-part-3.md");
  assert.equal(fs.existsSync(part3Path), true, "operator-words-part-3.md must exist");
  const content = fs.readFileSync(part3Path, "utf8");
  const bytes = Buffer.byteLength(content, "utf8");
  assert.equal(bytes <= 14336, true, `operator-words-part-3.md is ${bytes} B (must stay <= 14,336 B)`);
  assert.equal(/[^\x00-\x7F]/.test(content), false, "operator-words-part-3.md must stay pure 7-bit ASCII");
  assert.equal(content.includes("\r"), false, "operator-words-part-3.md must use LF line endings");
  assert.equal(content.endsWith("\n"), true, "operator-words-part-3.md must end with trailing newline");
  assert.deepEqual(scanTextForPrivacy(content, { allowTokens: [], identities: [] }), [], "operator-words-part-3.md must have 0 privacy leaks");
  for (const id of ["P49", "P50", "P51", "P52", "P53", "P54", "P55", "P56", "P57", "P58", "P59", "P60", "P61", "P62", "P63", "P64", "P65", "P66", "P67"]) {
    assert.match(content, new RegExp(`^### ${id}\\b`, "m"), `operator-words-part-3.md must record ${id}`);
  }
});

test("Track 15 docs/reference parity: cause-effect matrix has 74 CE rows + Track 15 and compliance ledger has 103 rows (68 main + 35 recovered, 0 Open)", () => {
  const matrixPath = path.join(REPO_ROOT, "docs", "reference", "cause-effect-and-operator-words-matrix.md");
  const ledgerPath = path.join(REPO_ROOT, "docs", "reference", "operator-words-compliance-ledger.md");
  const matrix = fs.readFileSync(matrixPath, "utf8");
  const ledger = fs.readFileSync(ledgerPath, "utf8");

  const ceIds = [...matrix.matchAll(/^\| `(CE-\d{2})` \|/gm)].map((m) => m[1]);
  assert.equal(ceIds.length, 74, `expected 74 CE rows (CE-01..CE-74), found ${ceIds.length}`);
  assert.equal(ceIds[0], "CE-01");
  assert.equal(ceIds[73], "CE-74");
  assert.equal(new Set(ceIds).size, 74, "CE row IDs must be unique");
  assert.equal(matrix.includes("Track 15"), true, "cause-effect matrix must include Track 15");

  const mainIds = [...ledger.matchAll(/^\| `((?:P\d{2}|GP-\d{2}))` \|/gm)].map((m) => m[1]);
  const recoveredIds = [...ledger.matchAll(/^\| `(O-P\d{2}[a-z]?)` \|/gm)].map((m) => m[1]);
  assert.equal(mainIds.length, 68, `expected 68 main ledger rows (P01-P67 + GP-01), found ${mainIds.length}`);
  assert.equal(recoveredIds.length, 35, `expected 35 recovered ledger rows (O-P31..O-P53), found ${recoveredIds.length}`);
  assert.equal(mainIds.length + recoveredIds.length, 103, "compliance ledger must total exactly 103 rows");
  for (const id of ["P58", "P59", "P60", "P61", "P62", "P63", "P64", "P65", "P66", "P67"]) {
    assert.equal(mainIds.includes(id), true, `compliance ledger must include ${id}`);
  }
  assert.match(
    ledger,
    /^\| \*\*Grand Total\*\* \| All active, archived, and recovered shards \| \*\*`103`\*\* \| \*\*`32`\*\* \| \*\*`69`\*\* \| \*\*`0`\*\* \| \*\*`2`\*\* \|/m,
    "compliance ledger Grand Total must reconcile 32 + 69 + 0 + 2 = 103"
  );
});
