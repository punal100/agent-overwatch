import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectManagedBlock, loadHarnessConfig } from "../harness/tools/harness-config.mjs";
import { auditDiataxis } from "../harness/tools/audit-guard.mjs";
import { generatePrompt } from "../harness/tools/overwatch.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
const readContent = (rel) => {
  if (!rel.startsWith("orchestrator/skills/") || !rel.endsWith("/SKILL.md")) return read(rel);
  const skillPath = path.join(REPO_ROOT, rel);
  const refsDir = path.join(path.dirname(skillPath), "references");
  const parts = [fs.readFileSync(skillPath, "utf8")];
  if (fs.existsSync(refsDir)) {
    for (const entry of fs.readdirSync(refsDir).sort()) {
      if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(refsDir, entry), "utf8"));
    }
  }
  return parts.join("\n");
};

const TEMPLATES = ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"];

const readCliReference = () => {
  const parts = [read("docs/reference/cli-tools.md")];
  const cliDir = path.join(REPO_ROOT, "docs", "reference", "cli");
  if (fs.existsSync(cliDir)) {
    for (const entry of fs.readdirSync(cliDir).sort()) {
      if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(cliDir, entry), "utf8"));
    }
  }
  return parts.join("\n");
};

// Operational supervision surfaces only. Historical release notes (docs/releases/**)
// legitimately describe the old pre-v1.3.3 binding, so they are excluded on purpose.
const SUPERVISION_DOCS = [
  "README.md",
  "orchestrator/README.md",
  "orchestrator/skills/pc-dev-workspace/SKILL.md",
  "orchestrator/skills/t3-code-agent/SKILL.md",
  "orchestrator/skills/project-drive-sync/SKILL.md",
  "orchestrator/workflows/scheduled-wakeup.md",
  "orchestrator/workflows/recovery-playbooks.md",
  "examples/README.md",
  "examples/theo-t3-recommended/README.md",
  "examples/theo-t3-recommended/AGENTS.md",
  "examples/theo-t3-recommended/SKILLS.md",
  "docs/how-to/web-supervision-schedule.md",
  "docs/how-to/t3-self-rotation-and-cron.md",
  "docs/how-to/upgrade-prompts.md",
  "docs/how-to/rotate-sessions-safely.md",
  "docs/how-to/supervise-from-web-ai.md",
  "docs/how-to/run-an-opt-in-swarm.md",
  "docs/explanation/why-dedicated-cron-and-rotation.md",
  "docs/reference/cli-tools.md",
];

const NEW_DOCS = [
  "docs/how-to/web-supervision-schedule.md",
  "docs/how-to/t3-self-rotation-and-cron.md",
  "docs/explanation/why-dedicated-cron-and-rotation.md",
];

const BIND_MARKER_RE = /never|do not|don't|forbidden|avoid|\bnot\b|replace|delete|remove|pause|deprecated|legacy|hijack|orphan|instead/i;

test("v1.3.3 managed AGENTS templates keep valid managed blocks and codify every supervision invariant", () => {
  const pkg = JSON.parse(read("package.json"));
  for (const rel of TEMPLATES) {
    const text = read(rel);
    const block = inspectManagedBlock(text);
    assert.equal(block.hasStart, true, `${rel} must keep the managed start marker`);
    assert.equal(block.hasEnd, true, `${rel} must keep the managed end marker`);
    assert.equal(block.malformed, false, `${rel} managed block must stay well formed`);
    assert.equal(block.version, pkg.version, `${rel} managed block version must track package.json atomically`);
    assert.match(text, /## Project-Specific Rules/, `${rel} must preserve the project-owned section`);

    assert.match(text, /Always-ON 15m Single T3-Side Supervisor/, `${rel} must define the Always-ON 15m Single T3-Side Supervisor`);
    assert.match(text, /t3_thread_list/, `${rel} must discover the orchestrator with t3_thread_list`);
    assert.match(text, /everyMs: 900000/, `${rel} must keep the 15m supervisor interval`);
    assert.match(text, /never Main Orchestrator/, `${rel} must never bind the supervisor to the Main Orchestrator`);
    assert.match(text, /ALL_MILESTONES_VERIFIED_IDLE/, `${rel} must report ALL_MILESTONES_VERIFIED_IDLE`);
    assert.match(text, /column-0 `\/goal `/, `${rel} must mandate column-0 /goal on every spawn`);
    assert.match(text, /modelSelection/, `${rel} must gate explicit modelSelection`);
    assert.match(text, /orchestrator_capabilities/, `${rel} must resolve models from orchestrator_capabilities`);
    assert.match(text, /<=3/, `${rel} must keep the bounded parallel worktree budget`);
    assert.match(text, /single-owner hotspot/, `${rel} must keep single-owner hotspot config files`);
    assert.match(text, /edit: deny/, `${rel} must keep the read-only task-first L3 verifier`);
    assert.match(text, /Blocked/, `${rel} must detect Blocked requirement markers`);
    assert.match(text, /PARTIAL/, `${rel} must detect PARTIAL requirement markers`);
    assert.match(text, /STUB/, `${rel} must detect STUB requirement markers`);
    assert.match(text, /DEFERRED/, `${rel} must detect DEFERRED requirement markers`);
    assert.match(text, /prompt --kind/, `${rel} must reference overwatch.mjs prompt --kind`);
    assert.match(text, /confirm successor `running`/, `${rel} must confirm successor running before settle`);
    assert.match(text, /before settle/, `${rel} must confirm successor running before settle`);
    assert.match(text, /Start-Sleep/, `${rel} must forbid Start-Sleep polling`);
  }

  for (const rel of [...TEMPLATES, "examples/theo-t3-recommended/AGENTS.md"]) {
    const text = read(rel);
    for (const token of ["|cron>", "OVERWATCH_MODEL_CRON", ".agent-harness.local.json"]) {
      assert.equal(text.includes(token), true, `${rel} must document the cron tier token "${token}"`);
    }
  }

  // The T3 greenfield scaffold sets forbiddenHarnessTerms for these vendors, so the T3 template
  // must stay free of them while still carrying the payload/compaction evidence generically.
  const t3Template = read("harness/templates/AGENTS.t3.md");
  for (const term of ["opencode", "antigravity", "inbox-watchdog"]) {
    assert.equal(
      new RegExp(`(?<![A-Za-z0-9])${term}(?![A-Za-z0-9])`, "i").test(t3Template),
      false,
      `harness/templates/AGENTS.t3.md must stay free of the forbidden harness term "${term}"`,
    );
  }
});

test("v1.3.3 supervision docs never prescribe bindToCurrentThread + freshSession on the Main Orchestrator", () => {
  const offenders = [];
  for (const rel of SUPERVISION_DOCS) {
    const text = readContent(rel);
    const fileLines = text.split(/\r?\n/);
    for (let i = 0; i < fileLines.length; i++) {
      if (!/bindToCurrentThread/.test(fileLines[i])) continue;
      if (!BIND_MARKER_RE.test(fileLines[i])) offenders.push(`${rel}:${i + 1}`);
    }
    assert.match(text, /Always-ON 15m Single T3-Side (?:Supervisor|Skeptical Supervisor)|Always-ON Single T3-Side/i, `${rel} must point schedule ownership at the Always-ON 15m T3-Side Supervisor`);
  }
  assert.deepEqual(offenders, [], `these lines prescribe the forbidden orchestrator binding: ${offenders.join(", ")}`);
});

test("v1.3.3 mechanical thresholds, explicit modelSelection, and the 25m watchdog reach every operational surface", () => {
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"]) {
    const text = readContent(rel);
    for (const token of [
      "Always-ON 15m Single T3-Side Supervisor",
      "everyMs: 900000",
      "never Main Orchestrator",
      "ALL_MILESTONES_VERIFIED_IDLE",
      "column-0 `/goal `",
      "t3_thread_list",
      "modelSelection",
      "orchestrator_capabilities",
      "confirm successor `running`",
      "before settle",
      "Start-Sleep",
      "t3_thread_wait",
      "polling loops",
      "<=3",
      "single-owner hotspot",
      "sequential merges",
      "remote build locks",
      "clean `.cache/briefs/`",
      "edit: deny",
      "operator-words.md",
      "privacy-clean",
      "<= 12-15",
      "Always allow",
      "<= 20",
    ]) {
      assert.equal(text.includes(token), true, `${rel} must document "${token}"`);
    }
  }
  const ROTATION_SURFACES = [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "docs/how-to/web-supervision-schedule.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/how-to/rotate-sessions-safely.md",
    "docs/how-to/supervise-from-web-ai.md",
  ];
  for (const rel of ROTATION_SURFACES) {
    const text = readContent(rel);
    for (const token of [">= 150", ">= 800", ">= 30", "~200K", "modelSelection", "25 min"]) {
      assert.equal(text.includes(token), true, `${rel} must document "${token}"`);
    }
    assert.match(text, /2-4|<= ?3|<=3/, `${rel} must document a bounded parallel worktree budget`);
    assert.match(text, /<= ?1\b|one writer|single-writer|single-owner/i, `${rel} must document the single-writer bound`);
    assert.match(text, /edit: deny|task-first L3/i, `${rel} must document the read-only task-first L3 verifier`);
  }

  // All three standing Web skills plus the primary Web supervision prompt must carry both fidelity gates.
  const GATE_SURFACES = [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/workflows/scheduled-wakeup.md",
  ];
  for (const rel of GATE_SURFACES) {
    const text = readContent(rel);
    assert.match(text, /Anti-Substitution/, `${rel} must keep the Anti-Substitution Fidelity Gate`);
    assert.match(text, /Zero-Silent-Block/, `${rel} must keep the Zero-Silent-Block gate`);
    for (const marker of ["Blocked", "PARTIAL", "STUB", "DEFERRED"]) {
      assert.equal(text.includes(marker), true, `${rel} must name the ${marker} requirement marker`);
    }
  }
  for (const rel of ["orchestrator/workflows/scheduled-wakeup.md", "orchestrator/workflows/recovery-playbooks.md"]) {
    assert.equal(readContent(rel).includes("requirementBlockAudit"), true, `${rel} must surface markers through requirementBlockAudit`);
  }
  for (const rel of ["orchestrator/skills/t3-code-agent/SKILL.md", "orchestrator/workflows/scheduled-wakeup.md"]) {
    const text = readContent(rel);
    for (const skill of ["pc-dev-workspace", "t3-code-agent", "project-drive-sync"]) {
      assert.equal(text.includes(skill), true, `${rel} must explicitly name the standing skill ${skill}`);
    }
  }

  const verifierFiles = [
    "harness/agents/verifier.md",
    "harness/adapters/opencode/agents/verifier.md",
    "harness/adapters/claude-code/agents/verifier.md",
    "harness/adapters/kilo/agent/verifier.md",
  ];
  for (const rel of verifierFiles) {
    const text = read(rel);
    assert.match(text, /guard-gaming/i, `${rel} must keep the guard-gaming check`);
    assert.match(text, /Anti-Substitution Fidelity Gate/, `${rel} must keep the Anti-Substitution Fidelity Gate`);
    assert.match(text, /Blocked/, `${rel} must detect Blocked markers`);
    assert.match(text, /PARTIAL/, `${rel} must detect PARTIAL markers`);
    assert.match(text, /STUB/, `${rel} must detect STUB markers`);
    assert.match(text, /DEFERRED/, `${rel} must detect DEFERRED markers`);
    assert.match(text, /high-reasoning model/, `${rel} must escalate milestone/release audits to a high-reasoning model`);
    assert.match(text, /edit: deny|Never edit files|never modify files|read-only/i, `${rel} must stay read-only`);
  }
});

test("v1.3.3 payload, brief, and compaction caps are codified across templates, skills, and docs", () => {
  const BRIEF_CAPS = [".cache/briefs/<lane>.md", "< 1,500", "<= 500"];
  const DETAIL_CAPS = ["#51506", "#53720", "call_mcp_tool", "400 INVALID_ARGUMENT"];
  const CALL_CAP = "1-2";
  const GOAL_CAP = "4,000";

  const DETAILED = [
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/explanation/why-dedicated-cron-and-rotation.md",
  ];
  for (const rel of DETAILED) {
    const text = readContent(rel);
    for (const token of [...BRIEF_CAPS, "#51506", "#53720", "400 INVALID_ARGUMENT", GOAL_CAP]) {
      assert.equal(text.includes(token), true, `${rel} must document the payload/compaction token "${token}"`);
    }
  }
  assert.equal(readContent("orchestrator/skills/t3-code-agent/SKILL.md").includes("call_mcp_tool"), true, "t3-code-agent must keep the lazy call_mcp_tool compaction failure detail");
  for (const rel of DETAILED.filter((entry) => !entry.startsWith("docs/explanation/"))) {
    assert.equal(readContent(rel).includes(CALL_CAP), true, `${rel} must cap T3 MCP calls per planner step at "${CALL_CAP}"`);
  }
  for (const rel of TEMPLATES) {
    const text = readContent(rel);
    for (const token of [".cache/briefs/<lane>.md", "overwatch.mjs prompt --kind"]) {
      assert.equal(text.includes(token), true, `${rel} must keep the brief/pointer routing token "${token}"`);
    }
  }
  const cliRef = readCliReference();
  for (const token of [...BRIEF_CAPS, ...DETAIL_CAPS, GOAL_CAP, CALL_CAP]) {
    assert.equal(cliRef.includes(token), true, `CLI reference must document the payload/compaction token "${token}"`);
  }

  const DRIVE = "orchestrator/skills/project-drive-sync/SKILL.md";
  const driveText = readContent(DRIVE);
  for (const token of [...BRIEF_CAPS, CALL_CAP]) {
    assert.equal(driveText.includes(token), true, `${DRIVE} must document the payload token "${token}"`);
  }

  assert.match(cliRef, /--brief-out <path>/, "the CLI reference must document --brief-out");
  assert.match(cliRef, /--pointer/, "the CLI reference must document --pointer mode");
  assert.match(cliRef, /### Payload, Compaction & Brief Caps\n/, "the CLI reference must section the payload caps");
  assert.match(read("docs/how-to/t3-self-rotation-and-cron.md"), /## 7\. Enforce Payload & Compaction Caps/, "the cron how-to must teach the payload caps");
});

test("v1.3.3 CLI reference documents prompt --kind, session-record, sessionHealth, requirementBlockAudit, and exit codes", () => {
  const cliDoc = readCliReference();
  assert.match(cliDoc, /overwatch\.mjs prompt --kind <web-schedule\|web-instructions\|web-handoff\|cron-supervisor\|orchestrator-goal\|worker-slice\|adversarial-verifier>/);
  assert.match(cliDoc, /overwatch\.mjs session-record/);
  assert.match(cliDoc, /agent-overwatch prompt/);
  assert.match(cliDoc, /agent-overwatch session-record/);
  assert.match(cliDoc, /`sessionHealth`/);
  assert.match(cliDoc, /sessionHealth` block: `\{ present, ageMin, itemCount, runCount, rotationRequired, rotationDue, rotationReasons\[\], stalledWorkers\[\], parallelismDeficit, researchStale, cronHijackRisk, thresholds \}`/);
  assert.match(cliDoc, /requirementBlockAudit/);
  assert.match(cliDoc, /do not read `\.agent-harness\.json` and exit `0` on success or `1`/);
  assert.match(cliDoc, /HarnessConfigError/);
  assert.match(cliDoc, /`2` - invalid or fail-closed configuration/);
  for (const kind of ["web-schedule", "cron-supervisor", "orchestrator-goal", "worker-slice", "adversarial-verifier"]) {
    assert.equal(cliDoc.includes(kind), true, `cli reference must document prompt kind ${kind}`);
  }
  const pointerDocs = [
    "docs/reference/cli-tools.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/workflows/recovery-playbooks.md",
  ];
  for (const rel of pointerDocs) {
    const text = readContent(rel);
    assert.doesNotMatch(
      text,
      /(?:`--brief-out`|\s)or `--pointer`|`--brief-out` or `--pointer`/,
      `${rel} must not describe standalone --pointer as an alternative to --brief-out`,
    );
  }
});

test("v1.3.3 web-custom-instructions template and all 3 Web skills carry the anti-parroting gate", () => {
  const template = read("orchestrator/workflows/web-custom-instructions.md");
  assert.match(template, /prompt --kind web-instructions/, "the template must reference the generator command");
  assert.equal(/\b(chat|tasks?)\b/i.test(template), false, "the template must omit platform-specific mode names");
  const blocks = [...template.matchAll(/```text\n([\s\S]*?)```/g)];
  assert.equal(blocks.length, 1, "the template must contain exactly one copy-paste block");
  const block = blocks[0][1];
  assert.deepEqual(
    [...block.matchAll(/^\d+\.\s/gm)].map((match) => match[0].trim()),
    ["1.", "2.", "3."],
    "the copy-paste block must contain exactly 3 numbered rules",
  );
  assert.equal(/^\s*4\./m.test(block), false, "the copy-paste block must not add a 4th rule");
  const casualLeadTriggers = [
    "should we / shouldn't we",
    "could we / can we / can't we",
    "is it / is X",
    "i assume...",
    "wait so...",
    "did you...",
    "why is...",
    "which is better",
    "seems like / looks idle / i noticed",
    "question...",
    "..., yes?",
  ];
  for (const token of [
    "Verified against:",
    "TODO.md",
    "active roadmaps",
    "t3_thread_list(includeSubagents=true)",
    "pc-dev-workspace",
    "t3-code-agent",
    "project-drive-sync",
    ...casualLeadTriggers,
    "docs/reference/requirements/operator-words.md",
    "freshSession: true",
    "Main Orchestrator",
    "VIOLATION",
  ]) {
    assert.equal(block.includes(token), true, `web-custom-instructions block missing ${token}`);
  }
  assert.equal(generatePrompt("web-instructions").trim(), block.trim(), "generated web-instructions must match the drop-in template block");

  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
  ]) {
    const text = read(rel);
    const lines = text.split(/\r?\n/);
    assert.equal(lines[0], "---", `${rel} must keep YAML frontmatter at line 1`);
    const close = lines.indexOf("---", 1);
    assert.ok(close > 1, `${rel} must close YAML frontmatter`);
    const description = lines.slice(1, close).find((line) => line.startsWith("description:"));
    assert.ok(description, `${rel} must keep a description line`);
    const descText = description.slice("description:".length).trim();
    assert.equal(descText.length < 260, true, `${rel} frontmatter description must stay crisp (< 260 chars, got ${descText.length})`);
    for (const trigger of ["project", "dataset", "asset", "requirement", "status"]) {
      assert.match(descText, new RegExp(`\\b${trigger}\\b`, "i"), `${rel} description must trigger on casual ${trigger} prompts`);
    }
    assert.match(descText, /\bcasual\b/i, `${rel} description must explicitly mention casual prompts`);
    assert.match(descText, /\bleading\b/i, `${rel} description must explicitly mention leading prompts`);
    assert.match(descText, /\bobservational\b/i, `${rel} description must explicitly mention observational prompts`);
    const gateLine = lines[close + 1];
    assert.match(gateLine, /^> \*\*MANDATORY PRE-RESPONSE GATE \(ZERO-PARROT\):\*\*/, `${rel} must open its body with the anti-parroting gate`);
    for (const phrase of casualLeadTriggers) {
      assert.equal(gateLine.includes(phrase), true, `${rel} Line-1 gate must include casual lead trigger "${phrase}"`);
    }
    assert.equal(gateLine.includes("TODO.md"), true, `${rel} Line-1 gate must require checking TODO.md before saying complete`);
    assert.equal(gateLine.includes("active roadmaps"), true, `${rel} Line-1 gate must require checking active roadmaps before saying complete`);
    assert.equal(gateLine.includes("t3_thread_list(includeSubagents=true)"), true, `${rel} Line-1 gate must require t3_thread_list(includeSubagents=true) before claiming idle or recommending rotation`);
    assert.equal(lines[close + 2].startsWith("# "), true, `${rel} heading must follow the anti-parroting gate`);
  }
});

test("v1.3.3 Diataxis stays strict: new docs are indexed, quadrant-pure, and linked from the README", () => {
  const cfg = loadHarnessConfig(REPO_ROOT);
  assert.equal(cfg.diataxisEnforce, true, "this repository enforces strict Diataxis");
  const diataxis = auditDiataxis(REPO_ROOT, { cfg });
  assert.deepEqual(diataxis.errors, [], `strict Diataxis violations: ${diataxis.errors.join("; ")}`);
  assert.equal(diataxis.ok, true);

  const docsIndex = read("docs/README.md");
  for (const rel of NEW_DOCS) {
    assert.equal(docsIndex.includes(rel.replace(/^docs\//, "")), true, `docs/README.md must index ${rel}`);
  }
  assert.equal(docsIndex.includes("how-to/upgrade-prompts.md"), true, "docs/README.md must index the upgrade guide");

  const rootReadme = read("README.md");
  for (const rel of NEW_DOCS) {
    assert.equal(rootReadme.includes(rel), true, `README.md must link ${rel}`);
  }
  assert.equal(rootReadme.includes("docs/how-to/upgrade-prompts.md"), true, "README.md must link the upgrade guide");

  // Explanation quadrant: conceptual prose, no imperative how-to steps.
  const explanation = read("docs/explanation/why-dedicated-cron-and-rotation.md");
  const proseLines = explanation
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 40 && !line.startsWith("#") && !line.startsWith("|"));
  assert.ok(proseLines.length >= 3, "the explanation must carry real conceptual prose, not a checklist");
  assert.match(explanation, /Thread Hijack/, "the explanation must name the Thread Hijack failure");
  assert.match(explanation, /Idle Trap/, "the explanation must name the Idle Trap failure");
  assert.match(explanation, /Context Rot|context rot/, "the explanation must name context rot");
  assert.match(explanation, /Orphaned Schedules?/, "the explanation must name orphaned schedules");
  assert.doesNotMatch(explanation, /^\s*\d+\.\s/m, "the explanation must not contain how-to numbered steps");

  // How-to quadrants: task steps and copy-paste commands only.
  for (const rel of ["docs/how-to/web-supervision-schedule.md", "docs/how-to/t3-self-rotation-and-cron.md"]) {
    const text = read(rel);
    assert.match(text, /^# /m, `${rel} must have a top-level title`);
    assert.match(text, /^\s*(?:1\.|- )/m, `${rel} must contain actionable steps`);
  }
  assert.match(read("docs/how-to/web-supervision-schedule.md"), /prompt --kind web-schedule/, "the schedule guide must use the generated prompt");
  assert.match(read("docs/how-to/t3-self-rotation-and-cron.md"), /prompt --kind cron-supervisor/, "the cron guide must use the generated cron prompt");
});

test("v1.3.3 standing pure docs cover the new guides and stay free of machine-local paths", () => {
  const cfg = loadHarnessConfig(REPO_ROOT);
  const standing = new Set(cfg.standingPureDocs);
  for (const rel of [
    "docs/how-to/web-supervision-schedule.md",
    "docs/how-to/t3-self-rotation-and-cron.md",
    "docs/how-to/upgrade-prompts.md",
    "docs/explanation/why-dedicated-cron-and-rotation.md",
  ]) {
    assert.equal(standing.has(rel), true, `${rel} must be listed in standingPureDocs`);
    assert.equal(fs.existsSync(path.join(REPO_ROOT, rel)), true, `${rel} must exist`);
  }

  const machinePathRe = /(?:[a-zA-Z]:\\|\\Users\\|\/home\/[A-Za-z0-9._-]+\/|\/Users\/[A-Za-z0-9._-]+\/)/;
  for (const rel of cfg.standingPureDocs) {
    const file = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, "utf8");
    raw.split(/\r?\n/).forEach((line, index) => {
      assert.equal(machinePathRe.test(line), false, `${rel}:${index + 1} leaks a machine-local path`);
    });
  }
});

test("v1.3.3 keeps the release-bump boundary intact for the release stage", () => {
  const readme = read("README.md");
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/, "package.json keeps a valid SemVer release version");
  assert.equal(readme.includes(`v${pkg.version}`), true, "README badge/tag must still match the shipped package version");
  assert.match(readme, /Always-ON 15m Single T3-Side Supervisor/, "README must document the Always-ON 15m Single T3-Side Supervisor");
  assert.match(readme, /prompt --kind/, "README must document prompt --kind");
  assert.match(read("examples/README.md"), /inbox-watchdog\.mjs/, "examples/README.md must keep the inbox-watchdog compatibility note");
});
