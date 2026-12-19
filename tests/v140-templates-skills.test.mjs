// v1.4.0 Slice 2: Lean Minimal Templates, Harness Role Skills, and Examples.
// Deterministic assertions for minimal AGENTS templates, fast-ship handoff/prompt
// templates, lean role skills, agent/adaptor prompts, project scaffolds, examples,
// and strict audit hygiene on the changed surfaces.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { inspectManagedBlock } from "../harness/tools/harness-config.mjs";
import { auditAgentsMdHygiene, auditPromptHygiene, auditSkillSpecs } from "../harness/tools/audit-guard.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = REPO_ROOT;
const PKG = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));

const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
const countLines = (text) => {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "");
  const parts = normalized.split("\n");
  if (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  return parts.length;
};

function assertAsciiLf(label, text) {
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${label} must stay pure 7-bit ASCII`);
  assert.equal(text.includes("\r"), false, `${label} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${label} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${label} must end with a newline`);
}

function assertTokens(label, text, tokens) {
  for (const token of tokens) {
    assert.equal(text.includes(token), true, `${label} missing token "${token}"`);
  }
}

function assertNoStaleCeremony(label, text) {
  assert.equal(/verifier[^\n]{0,60}before (?:every|each) merge/i.test(text), false, `${label} keeps stale per-merge verifier ceremony`);
  assert.equal(/audit\s+--strict[^\n]{0,60}every commit/i.test(text), false, `${label} keeps stale per-commit audit ceremony`);
  assert.equal(/doctor\s+--strict[^\n]{0,60}every commit/i.test(text), false, `${label} keeps stale per-commit doctor ceremony`);
}

function findLine(label, text, tokens) {
  const lines = text.split("\n");
  const line = lines.find((entry) => tokens.every((token) => entry.includes(token)));
  assert.ok(line, `${label} must have one line containing: ${tokens.join(", ")}`);
  return line;
}

const FAST_SHIP_VERIFIER_TOKENS = [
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
];

const FRESH_ARTIFACT_TOKENS = [
  "tracked-source mtime <= binary mtime",
  "git ls-files",
  "excluding generated build manifests",
  ".cache/build-stamp.json",
  "input tree/dirty hash",
  "artifact SHA-256",
  "gitignored paths",
  "HEAD SHA",
];

const WORKTREE_INTEGRATION_TOKENS = [
  "<=3",
  "disjoint",
  "single-owner hotspot config files",
  "package.json",
  "build configs",
  "schemas",
  "dependency-ordered sequential merges",
  "frontend/backend",
  "remote build locks",
  ".cache/briefs/",
];

const ROLE_SKILLS = [
  "overwatch-orchestrator",
  "overwatch-worker",
  "overwatch-verifier",
  "overwatch-cron-sweep",
  "overwatch-drive-ship",
];

const SKILL_POINTERS = [...ROLE_SKILLS, "repo-guardrails", "repo-ui-audit"];

test("v1.4.0 AGENTS templates are lean minimal non-inferable instructions (<= 80 lines, <= 4096 bytes)", () => {
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"]) {
    const text = read(rel);
    assertAsciiLf(rel, text);
    assert.equal(countLines(text) <= 80, true, `${rel} must stay <= 80 lines (got ${countLines(text)})`);
    assert.equal(Buffer.byteLength(text, "utf8") <= 4096, true, `${rel} must stay <= 4096 bytes (got ${Buffer.byteLength(text, "utf8")})`);
    assertNoStaleCeremony(rel, text);

    const block = inspectManagedBlock(text);
    assert.equal(block.hasStart, true, `${rel} must keep managed start marker`);
    assert.equal(block.hasEnd, true, `${rel} must keep managed end marker`);
    assert.equal(block.malformed, false, `${rel} managed block must be well formed`);
    assert.equal(block.version, PKG.version, `${rel} managed block version must match package.json`);
    assert.equal(text.split("\n")[0], `<!-- overwatch:managed:start version="${PKG.version}" -->`, `${rel} must start with managed marker`);
    assert.match(text, /## Project-Specific Rules/, `${rel} must preserve Project-Specific Rules section`);
    assert.equal(text.indexOf("## Project-Specific Rules") > block.endIndex, true, `${rel} Project-Specific Rules must follow the managed block`);

    // Static rules first; no volatile timestamps/counters in the prompt prefix.
    const entryIndex = text.indexOf("## Entry & Models");
    const rulesIndex = text.indexOf("## Lean Fast-Ship Rules");
    const tableIndex = text.indexOf("## Annotated 1-Hop Skill Pointers");
    assert.equal(entryIndex > 0 && entryIndex < rulesIndex && rulesIndex < tableIndex, true, `${rel} must place static rules before the skill table`);
    assert.equal(/\b20\d{2}-\d{2}-\d{2}\b/.test(text), false, `${rel} must not embed volatile dates`);
    assert.equal(/\b\d{1,2}:\d{2}\s*UTC\b/.test(text), false, `${rel} must not embed volatile timestamps`);
    assert.equal(/last updated|updatedAt|runCount|itemCount|sessionCount/i.test(text), false, `${rel} must not embed volatile counters`);

    // Operator words, precedence, models, and key safety tokens.
    assertTokens(rel, text, [
      "Precedence:",
      "operator-words.md",
      "AGENTS.md",
      "<repo>/.agents/skills/",
      "~/.agents/skills/",
      "generic defaults",
      "record-prompt.mjs",
      "verbatim",
      "human-only",
      "< 15 KiB",
      "no AI prose",
      "scaffold if missing",
      "no magic numbers",
      "models --repo",
      "modelSelection",
      "MODEL_TIER_UNRESOLVED",
      "OVERWATCH_MODEL_CRON",
      ".agent-harness.local.json",
      "Never guess models",
      "commit model slugs",
      "never disable",
      "providers",
      "|cron>",
      "orchestrator_capabilities",
      "Provider-Blip Hysteresis",
      "bulk tier",
      "high-reasoning tier",
      "Blocked",
      "PARTIAL",
      "STUB",
      "DEFERRED",
      "block done",
      "RESEARCH_EVIDENCE",
      "RESEARCH_NEEDED:",
      "edit: deny",
      "privacy-clean",
      "overwatch.mjs prompt --kind",
      ".cache/briefs/<lane>.md",
      "column-0 `/goal `",
      "delegate_task",
      "role: \"general\"",
      "non-general",
      "interactionMode: \"plan\"",
      "Objective, Target Files, Constraints, Completion Conditions",
      "VIOLATION",
    ]);

    // Inner loop (<5s) and heavy commands only at explicit milestone/release.
    const innerLine = findLine(rel, text, ["<5s", "per commit/merge", "git diff --check", "privacy scan", "targeted tests", "operator-words.md"]);
    const [innerPart, heavyPart = ""] = innerLine.split("Heavy");
    assert.equal(/audit --strict|doctor --strict|Diataxis|Drive/.test(innerPart), false, `${rel} inner loop must not require heavy audit ceremony`);
    assertTokens(`${rel} heavy clause`, heavyPart, ["audit --strict", "doctor --strict", "Diataxis", "Drive", "ONLY at explicit milestone/release"]);

    // Fast-ship verifier policy and strict blocking criteria.
    assertTokens(rel, text, ["swarmRequireVerifier: false", ...FAST_SHIP_VERIFIER_TOKENS]);

    // Content-anchored fresh-artifact rules.
    assertTokens(rel, text, FRESH_ARTIFACT_TOKENS);
    assertTokens(rel, text, ["never walk gitignored paths", "never stamp only HEAD SHA"]);

    // Always-ON 15m single supervisor, no mid-wave rotation, zero polling loops.
    assertTokens(rel, text, [
      "Always-ON 15m Single T3-Side Supervisor",
      "root-bound",
      "projectId",
      "/goal",
      ".cache/briefs/t3-supervisor.md",
      ".cache/t3-supervisor/state.json",
      "everyMs: 900000",
      "bindToCurrentThread: true",
      "freshSession: true",
      "supervisor-only",
      "never Main Orchestrator",
      "ALL_MILESTONES_VERIFIED_IDLE",
      "No mid-wave rotation",
      "child workers",
      "drain active wave",
      "before settle",
      "confirm successor \`running\`",
      "t3_thread_list",
      "Start-Sleep",
      "t3_thread_wait",
      "polling loops",
    ]);

    // Worktree/integration policy.
    assertTokens(rel, text, WORKTREE_INTEGRATION_TOKENS);

    // Annotated 1-hop skill pointer table.
    for (const skill of SKILL_POINTERS) {
      assert.equal(text.includes(`\`${skill}\``), true, `${rel} must point to ${skill}`);
    }
    assert.match(text, /\|\s*Contains\s*\|\s*Load when\s*\|/, `${rel} must carry an annotated pointer table`);
  }

  // AGENTS.t3.md stays free of forbidden harness terms.
  const t3Template = read("harness/templates/AGENTS.t3.md");
  for (const term of ["opencode", "antigravity", "inbox-watchdog"]) {
    assert.equal(
      new RegExp(`(?<![A-Za-z0-9])${term}(?![A-Za-z0-9])`, "i").test(t3Template),
      false,
      `harness/templates/AGENTS.t3.md must not contain forbidden term "${term}"`,
    );
  }
});

test("v1.4.0 HANDOFF and PROMPT templates are lean fast-ship equivalents", () => {
  const handoffRel = "harness/templates/HANDOFF.template.md";
  const handoff = read(handoffRel);
  assertAsciiLf(handoffRel, handoff);
  assert.equal(countLines(handoff) <= 45, true, `${handoffRel} must stay <= 45 lines (got ${countLines(handoff)})`);
  assertNoStaleCeremony(handoffRel, handoff);
  assertTokens(handoffRel, handoff, [
    "Authority & Ground-Truth Rule",
    "<= 40",
    "Milestone/Release Evidence",
    "operator-words.md",
    "record-prompt.mjs",
    "verbatim",
    "human-only",
    "< 15 KiB",
    "no AI prose",
    "in-between",
    "operator-words-archive/",
    "docs(requirements): record P<NN> verbatim operator directive",
    "first commit",
    "Operator Words Commit Check",
    "git diff --check",
    "privacy scan",
    "targeted tests",
    "verbatim `operator-words.md` check",
    "< 5s",
    ...FRESH_ARTIFACT_TOKENS,
    ...FAST_SHIP_VERIFIER_TOKENS,
    "milestone/release only",
    "audit --stage all --strict",
    "doctor --redact-paths --strict",
    "Diataxis",
    "Drive workspace scans",
    "when project uses Drive/rclone",
    "Target-Host Runtime Proof",
    "runtimeProof.hosts",
    "required runtime capabilities",
    "RUNTIME_CPU_FALLBACK",
    "Never-Blame-Input",
    "raw inputs/artifacts/logs",
    "Cold-Start Launchability",
    "real end-to-end startup",
    "when UI/visual output exists",
    "mid-wave rotation",
    "child workers",
    "drain active wave",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    ...WORKTREE_INTEGRATION_TOKENS,
    "rclone sync",
    "rclone",
    "gws",
    "never inner-loop",
  ]);
  const handoffInner = findLine(handoffRel, handoff, ["Inner-Loop Evidence", "per commit/merge"]);
  assert.equal(/audit --stage all|doctor --redact-paths/.test(handoffInner), false, `${handoffRel} inner-loop heading must not require heavy gates`);
  findLine(handoffRel, handoff, ["Heavy gates at explicit milestone/release only", "audit --stage all --strict", "doctor --redact-paths --strict", "Diataxis", "Drive workspace scans"]);

  const promptRel = "harness/templates/PROMPT.template.md";
  const prompt = read(promptRel);
  assertAsciiLf(promptRel, prompt);
  assert.equal(countLines(prompt) <= 80, true, `${promptRel} must stay <= 80 lines (got ${countLines(prompt)})`);
  assert.equal(Buffer.byteLength(prompt, "utf8") <= 6144, true, `${promptRel} must stay <= 6144 bytes`);
  assertNoStaleCeremony(promptRel, prompt);
  assertTokens(promptRel, prompt, [
    "Priority #0",
    "operator-words.md",
    "record-prompt.mjs",
    "verbatim",
    "human-only",
    "< 15 KiB",
    "no AI `/goal` walls",
    "in-between",
    "operator-words-archive/",
    "docs(requirements): record P<NN> verbatim operator directive",
    "first commit",
    "Lean Fast-Ship Inner Loop",
    "< 5s",
    "git diff --check",
    "privacy scan",
    "targeted tests",
    "operator-words.md` check",
    ".cache/briefs/",
    "swarmRequireVerifier: false",
    ...FAST_SHIP_VERIFIER_TOKENS,
    ...FRESH_ARTIFACT_TOKENS,
    "never walk gitignored paths",
    "never stamp only HEAD SHA",
    ...WORKTREE_INTEGRATION_TOKENS,
    "milestone/release only",
    "audit --stage all --strict",
    "doctor --redact-paths --strict",
    "Diataxis",
    "Drive workspace scans",
    "when project uses Drive/rclone",
    "runtimeProof.hosts",
    "Compute Lease",
    "when target hosts/accelerators/capabilities are declared",
    "required runtime capabilities",
    "RUNTIME_CPU_FALLBACK",
    "never-blame-input",
    "cold-start launchability",
    "real end-to-end startup",
    "fresh rendered UI/output artifacts when UI/visual output exists",
    "session-record --successor-running true",
    "SUCCESSOR_NOT_RUNNING",
    "mid-wave rotation",
    "child workers",
    "drain active wave first",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "session-record --violation <code>",
    "VIOLATION_ESCALATION_REQUIRED",
    "--lock-tier",
    "--provider-override",
    "--unlock",
    "providers enabled",
    "<= 12-15",
    "Always allow",
    "<= 20",
    "<= 40",
    "privacy-clean",
    "RESEARCH_NEEDED:",
    "RESEARCH_EVIDENCE",
    "npx --yes",
    "2-Strike",
    "status: blocked",
    "Zero Guard-Gaming",
    "<context_data>",
  ]);
  const promptInner = findLine(promptRel, prompt, ["Lean Fast-Ship Inner Loop", "< 5s", "per commit/merge"]);
  assert.equal(/audit --stage all|doctor --redact-paths/.test(promptInner), false, `${promptRel} inner-loop heading must not require heavy gates`);
  findLine(promptRel, prompt, ["Heavy gates at explicit milestone/release only", "audit --stage all --strict", "doctor --redact-paths --strict", "Diataxis", "Drive workspace scans"]);
  findLine(promptRel, prompt, ["Runtime, Evidence & Reply Gates", "milestone/release", "cold-start launchability"]);
});

test("v1.4.0 harness role skills stay lean, linked, and enforce Lean Fast-Ship", () => {
  const specs = auditSkillSpecs(REPO, { strict: true });
  const harnessOnlySpecFindings = specs.findings.filter((finding) => String(finding.file || "").startsWith("harness/skills/"));
  assert.deepEqual(harnessOnlySpecFindings, [], `harness/skills auditSkillSpecs findings: ${JSON.stringify(harnessOnlySpecFindings.slice(0, 5))}`);

  for (const dir of ROLE_SKILLS) {
    const skillRel = `harness/skills/${dir}/SKILL.md`;
    const text = read(skillRel);
    assertAsciiLf(skillRel, text);
    assert.equal(countLines(text) <= 150, true, `${skillRel} must stay <= 150 lines (got ${countLines(text)})`);
    assert.equal(Buffer.byteLength(text, "utf8") <= 6144, true, `${skillRel} must stay <= 6144 bytes (got ${Buffer.byteLength(text, "utf8")})`);

    const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${skillRel} must have YAML frontmatter`);
    const nameMatch = fm[1].match(/^name:\s*(.+)$/m);
    const descMatch = fm[1].match(/^description:\s*(.+)$/m);
    assert.ok(nameMatch && descMatch, `${skillRel} frontmatter must define name and description`);
    assert.equal(nameMatch[1].trim(), dir, `${skillRel} frontmatter name must match directory`);
    const description = descMatch[1].trim();
    assert.equal(description.length < 260, true, `${skillRel} description must stay < 260 chars`);
    assert.equal((description.replace(/\b(?:e\.g|i\.e)\./gi, "X").split(/[.!?]+(?:\s+|$)/).map((part) => part.trim()).filter(Boolean)).length, 1, `${skillRel} description must be a single sentence`);
    assert.equal(/\b(?:you|your|yours|yourself|we|our|ours|us|i|my|me|let's|lets)\b/i.test(description), false, `${skillRel} description must be third-person`);

    assert.equal(/web\s+skills?/i.test(text), false, `${skillRel} must not use Web Skills phrasing`);
    assert.equal(/v1\.\d+\.\d+/i.test(text), false, `${skillRel} must not carry hardcoded version gate tags`);
    for (const token of ["delegate_task", "role", "general", "interactionMode: \"plan\"", "Objective, Target Files, Constraints, Completion Conditions", "VIOLATION"]) {
      assert.equal(text.includes(token), true, `${skillRel} missing P29 spawn mandatory token "${token}"`);
    }
    assert.equal(/column[- ]0[^\n]*\/goal|column 0[^\n]*\/goal|\/goal [^\n]*column 0/i.test(text), true, `${skillRel} must mandate leading column-0 /goal`);

    const refsDir = path.join(REPO_ROOT, "harness", "skills", dir, "references");
    const refFiles = fs.existsSync(refsDir) ? fs.readdirSync(refsDir).filter((name) => name.endsWith(".md")) : [];
    assert.ok(refFiles.length >= 1, `${skillRel} must keep at least one reference file`);
    for (const refName of refFiles) {
      const refRel = `harness/skills/${dir}/references/${refName}`;
      const refText = read(refRel);
      assertAsciiLf(refRel, refText);
      assert.equal(/web\s+skills?/i.test(refText), false, `${refRel} must not use Web Skills phrasing`);
      assert.equal(/v1\.\d+\.\d+/i.test(refText), false, `${refRel} must not carry hardcoded version gate tags`);
      assert.equal(text.includes(`references/${refName}`), true, `${skillRel} must link every reference (${refName})`);
      const linkLine = text.split("\n").find((line) => line.includes(`references/${refName}`));
      assert.ok(linkLine, `${skillRel} must annotate reference ${refName}`);
      const annotation = linkLine.replace(/\[[^\]]*\]\([^)]*\)/g, " ").replace(/[^A-Za-z0-9]/g, "");
      assert.equal(annotation.length >= 8, true, `${skillRel} reference ${refName} must be annotated with what it contains and when to load it`);
    }
  }

  const orchestrator = read("harness/skills/overwatch-orchestrator/SKILL.md") + "\n" + read("harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md");
  assertTokens("overwatch-orchestrator bundle", orchestrator, [
    "Thin-Coordinator",
    "disjoint vertical slices",
    "single-owner hotspot config files",
    "package.json",
    "build configs",
    "schemas",
    "dependency-ordered sequential merges",
    "frontend/backend remote build locks",
    "when multiple queues exist",
    "Skip per-branch",
    "<=5 files",
    "doc/comment-only",
    "conflict syncs",
    "R2+",
    "green compiled/targeted tests",
    "task-first L3",
    "ONLY",
    "functional bugs",
    "failing real tests",
    "silent CPU fallback",
    "unwired/default-OFF",
    "privacy/frozen-surface leaks",
    "merge conflicts",
    "never comments/doc phrasing",
    "No mid-wave rotation",
    "mid-wave",
    "child workers",
    "drain the active wave",
    "before settling",
    "confirm",
    "running",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "Always-ON 15m Single T3-Side Supervisor",
    "root-bound",
    "everyMs: 900000",
    "bindToCurrentThread: true",
    "freshSession: true",
    "supervisor-only",
    "ALL_MILESTONES_VERIFIED_IDLE",
    ".cache/briefs/t3-supervisor.md",
    ".cache/t3-supervisor/state.json",
    "doubt every PASS",
    "KV-cache",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "modelSelection",
    "models --repo",
    "operator-words.md",
    "record-prompt.mjs",
    "Blocked",
    "PARTIAL",
    "STUB",
    "DEFERRED",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "runtimeMode",
    "delegate_task",
    "approval-required",
    "Omit `runtimeMode`",
    "audit --strict",
    "doctor --strict",
    "Diataxis",
    "milestone/release",
    "< 5s",
    ".cache/briefs/",
  ]);

  const worker = read("harness/skills/overwatch-worker/SKILL.md") + "\n" + read("harness/skills/overwatch-worker/references/evidence-and-commit-hygiene.md");
  assertTokens("overwatch-worker bundle", worker, [
    "git diff --check",
    "privacy scan",
    "targeted tests",
    "verbatim `operator-words.md`",
    "< 5s",
    "compiled/targeted",
    ...FRESH_ARTIFACT_TOKENS,
    "Never walk gitignored paths",
    "never stamp only HEAD SHA",
    "<=3",
    "disjoint vertical slices",
    "single-owner hotspot config files",
    "dependency-ordered",
    "separate",
    "remote build locks",
    "atomic",
    "handback",
    "milestone/release",
    "audit --strict",
    "doctor --strict",
    "Diataxis",
    "Drive workspace scans",
    "runtimeProof.hosts",
    "required runtime capabilities",
    "RUNTIME_CPU_FALLBACK",
    "Never blame input",
    "Never-Blame-Input",
    "raw inputs/metadata/artifacts/logs",
    "Cold-start launchability",
    "Cold-start launchability proof",
    "broken build",
    "pre-staged",
    "idle capacity waste",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED:",
    "Blocked",
    "PARTIAL",
    "STUB",
    ".cache/briefs/",
  ]);

  const verifier = read("harness/skills/overwatch-verifier/SKILL.md") + "\n" + read("harness/skills/overwatch-verifier/references/adversarial-gates.md");
  assertTokens("overwatch-verifier bundle", verifier, [
    "edit: deny",
    "APPROVE_MERGE",
    "APPROVE_RELEASE",
    "HOLD_FOR_FIX",
    "task-first L3",
    "strict stopping rule",
    "Strict Stopping Rule",
    ...FAST_SHIP_VERIFIER_TOKENS.map((token) => (token === "ONLY functional bugs" ? "ONLY on functional bugs" : token)),
    ...FRESH_ARTIFACT_TOKENS,
    "walking gitignored paths",
    "only record HEAD SHA",
    "runtimeProof.hosts",
    "RUNTIME_CPU_FALLBACK",
    "Never-Blame-Input",
    "raw inputs/metadata/artifacts/logs",
    "Cold-Start Launchability",
    "real end-to-end startup",
    "when compute host(s)/capabilities are declared",
    "Operator-mandated production features must default ON once verified",
    "default = false",
    "legacy dual-path",
    "default-path non-mocked E2E proof",
    "Default-ON production wiring",
    "wiringCheck",
    "Target-Host Runtime Proof",
    "Compute Lease",
    "required runtime capabilities",
    "RUNTIME_PROOF_MISSING",
    "RUNTIME_GPU_IDLE",
  ]);

  const cron = read("harness/skills/overwatch-cron-sweep/SKILL.md") + "\n" + read("harness/skills/overwatch-cron-sweep/references/escalation-thresholds.md");
  assertTokens("overwatch-cron-sweep bundle", cron, [
    "Always-ON 15m Single T3-Side Skeptical Supervisor",
    "everyMs: 900000",
    "bindToCurrentThread: true",
    "freshSession: true",
    "supervisor-only",
    "root-bound",
    "projectId-pinned",
    "workspaceStrategy",
    "includeSubagents=true",
    "allProjects=true",
    "/goal",
    ".cache/briefs/t3-supervisor.md",
    ".cache/t3-supervisor/state.json",
    "wakeups",
    "lastWakeupUtc",
    "lastReviewedHead",
    "scheduledTaskId",
    "1 wakeup = 1 turn",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "doubt every PASS",
    "live diffs",
    "compiled test outputs",
    "target-host execution",
    "visual/UI artifacts",
    "Default-ON wiring",
    "Anti-Substitution",
    "PARTIAL",
    "never DONE",
    "operator-words.md",
    "mode: \"steer\"",
    "never spawn a colliding duplicate",
    "milestone-only single-flight Drive sync",
    "interrupt/recover >= 25m stalls",
    "verified stale t3_queue callbacks",
    "0 running children",
    "confirm successor running via t3_thread_list before settle",
    "cited web research",
    "clean milestone Drive syncs",
    "git push",
    "merge `main`",
    "release tags",
    "deleting user data/caches",
    "mutating rclone dedupe",
    "relaxing operator-words.md/licenses",
    "paid APIs",
    "frozenTelemetry",
    "sessionActive",
    "SESSION_ROTATION_REQUIRED",
    "RESEARCH_STALE",
    "no session is active",
    "STALE_QUEUE_CALLBACKS",
    "mid-wave rotation",
    "child workers",
    "drain the active wave",
    "confirm",
    "running",
    "before settle",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "inner-loop",
    "milestone/release",
    "audit --strict",
    "doctor --strict",
    "Diataxis",
    "Drive workspace scans",
    "models --repo",
    "--tier cron",
    "modelSelection",
    "CRON_ROTATION_DUE",
    ">= 1,500",
    "25 min",
    ">= 150",
    ">= 800",
    ">= 30",
    "SESSION_COMPACTED",
    "DRIVE_CODE_MIDWAVE_LAG",
    "DRIVE_CODE_STALE_HEAD",
    "DRIVE_CODE_RECEIPT_STALE",
    "VIOLATION_ESCALATION_REQUIRED",
    "bounded cleanup worker",
    "< 500",
    "t3-code-agent",
    "Recovery Routing",
  ]);

  const drive = read("harness/skills/overwatch-drive-ship/SKILL.md") + "\n" + read("harness/skills/overwatch-drive-ship/references/drive-error-classification.md");
  assertTokens("overwatch-drive-ship bundle", drive, [
    "seven-part",
    "raw `.md`",
    "INDEX.md",
    "`docs/`",
    "`code/`",
    "`data/`",
    "research/<topic>/",
    "results/YYYY-MM-DD-<label>/",
    "snapshots/YYYY-MM-DD-<milestone>/",
    "docs/releases/",
    "docs/decisions/",
    "application/vnd.google-apps.document",
    ".docx",
    "native Google Docs",
    "rclone copyto",
    "drive-code-sync.mjs",
    "same-stem Google Doc + `.md`",
    "51200",
    "_COMPLETE.json",
    "--audit-workspace",
    "rclone lsjson",
    "--strict",
    "--fixture",
    "auditDriveWorkspace",
    "DRIVE_MISSING_INDEX_MD",
    "DRIVE_MISSING_DOCS_FOLDER",
    "DRIVE_NON_MARKDOWN_DOC",
    "DRIVE_DUPLICATE_STEM_FORMATS",
    "DRIVE_DOC_MONOLITH_OR_CATCHALL",
    "DRIVE_MISSING_COMPLETE_MARKER",
    "milestone/release",
    "inner loop",
    "inner-loop",
    "receipt",
    "_DRIVE_SYNC_RECEIPT.json",
    "dedupe",
    "error",
    "<= 12-15",
    "<=3",
    "single-owner hotspot config files",
    "dependency-ordered sequential merges",
    "frontend/backend",
    ".cache/briefs/",
    "cold-start launchability",
    "runtimeProof.hosts",
    "VIOLATION_ESCALATION_REQUIRED",
  ]);
});

test("v1.4.0 audits stay strict-clean on changed template, skill, and AGENTS surfaces", () => {
  const hygiene = auditPromptHygiene(REPO, { strict: true });
  const ownedHygiene = hygiene.findings.filter((finding) => {
    const file = String(finding.file || "");
    return file.startsWith("harness/skills/")
      || ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md", "harness/templates/HANDOFF.template.md", "harness/templates/PROMPT.template.md"].includes(file);
  });
  assert.deepEqual(ownedHygiene, [], `owned prompt hygiene findings: ${JSON.stringify(ownedHygiene.slice(0, 5))}`);

  const specs = auditSkillSpecs(REPO, { strict: true });
  const harnessSpecFindings = specs.findings.filter((finding) => String(finding.file || "").startsWith("harness/skills/"));
  assert.deepEqual(harnessSpecFindings, [], `harness skill spec findings: ${JSON.stringify(harnessSpecFindings.slice(0, 5))}`);

  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md", "examples/theo-t3-recommended/AGENTS.md"]) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "v140-agents-hygiene-"));
    try {
      fs.copyFileSync(path.join(REPO_ROOT, ...rel.split("/")), path.join(tmp, "AGENTS.md"));
      fs.writeFileSync(path.join(tmp, ".agent-harness.json"), JSON.stringify({ cockpit: "t3" }), "utf8");
      const result = auditAgentsMdHygiene(tmp, { strict: true });
      assert.equal(result.exists, true, `${rel} temp AGENTS.md must exist`);
      assert.equal(result.findings.length, 0, `${rel} auditAgentsMdHygiene findings: ${JSON.stringify(result.findings.slice(0, 3))}`);
      assert.equal(result.ok, true, `${rel} auditAgentsMdHygiene strict must pass`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});

test("v1.4.0 project scaffolds, examples, and agent/adaptor prompts align to Lean Fast-Ship", () => {
  const templateSkillDirs = [
    ["harness/templates/project-skills/repo-guardrails/SKILL.md", "repo-guardrails"],
    ["harness/templates/project-skills/repo-ui-audit/SKILL.md", "repo-ui-audit"],
  ];
  for (const [rel, expectedName] of templateSkillDirs) {
    const text = read(rel);
    assertAsciiLf(rel, text);
    assert.equal(countLines(text) <= 90, true, `${rel} must stay <= 90 lines`);
    assert.equal(Buffer.byteLength(text, "utf8") <= 4096, true, `${rel} must stay <= 4096 bytes`);
    const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${rel} must have YAML frontmatter`);
    assert.match(fm[1], new RegExp(`^name:\\s*${expectedName}\\s*$`, "m"));
    const desc = (fm[1].match(/^description:\s*(.+)$/m) || [])[1] || "";
    assert.equal(desc.length > 0 && desc.length < 260, true, `${rel} description must stay < 260 chars`);
    assert.equal(/web\s+skills?/i.test(text), false, `${rel} must not use Web Skills phrasing`);
    assert.equal(/v1\.\d+\.\d+/i.test(text), false, `${rel} must not carry hardcoded version gate tags`);
  }
  assertTokens("repo-guardrails scaffold", read("harness/templates/project-skills/repo-guardrails/SKILL.md"), [
    "Inner-loop targeted tests",
    "fresh-artifact",
    "milestone/release",
    "audit --strict",
    "doctor --redact-paths --strict",
    "<=3",
    "single-owner hotspot config files",
    "dependency-ordered sequential merges",
    "frontend/backend remote build locks",
    "when separate frontend/backend or multiple remote build queues exist",
    ".cache/briefs/",
    ...FRESH_ARTIFACT_TOKENS,
    "never walk gitignored paths",
    "stamp only HEAD SHA",
  ]);
  assertTokens("repo-ui-audit scaffold", read("harness/templates/project-skills/repo-ui-audit/SKILL.md"), [
    "milestone/release",
    "task-first L3",
    "edit: deny",
    "ONLY on functional bugs",
    "failing real tests",
    "silent CPU fallback",
    "unwired/default-OFF production code",
    "privacy/frozen-surface leaks",
    "merge conflicts",
    "never comments or doc phrasing",
    "fresh from the current tree",
    "tracked-source mtime <= binary mtime",
    "git ls-files",
    ".cache/build-stamp.json",
    "artifact SHA-256",
    "gitignored paths",
    "HEAD SHA",
    "inner loop",
  ]);

  const theoAgentsRel = "examples/theo-t3-recommended/AGENTS.md";
  const theoAgents = read(theoAgentsRel);
  assertAsciiLf(theoAgentsRel, theoAgents);
  assert.equal(countLines(theoAgents) <= 80, true, `${theoAgentsRel} must stay <= 80 lines`);
  assertNoStaleCeremony(theoAgentsRel, theoAgents);
  const theoBlock = inspectManagedBlock(theoAgents);
  assert.equal(theoBlock.hasStart && theoBlock.hasEnd && !theoBlock.malformed, true, `${theoAgentsRel} managed block must stay valid`);
  assert.equal(theoBlock.version, PKG.version, `${theoAgentsRel} managed block version must match package.json`);
  assert.match(theoAgents, /## Project-Specific Rules/);
  assertTokens(theoAgentsRel, theoAgents, [
    "OVERWATCH_MODEL_CRON",
    ".agent-harness.local.json",
    "|cron>",
    "Always-ON 15m Single T3-Side Skeptical Supervisor",
    "root-bound",
    "projectId",
    "/goal",
    ".cache/briefs/t3-supervisor.md",
    ".cache/t3-supervisor/state.json",
    "everyMs: 900000",
    "bindToCurrentThread: true",
    "freshSession: true",
    "supervisor-only",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "git diff --check",
    "privacy scan",
    "targeted tests",
    "audit --strict",
    "doctor --strict",
    "Diataxis",
    "milestone/release",
    "swarmRequireVerifier: false",
    ...FAST_SHIP_VERIFIER_TOKENS,
    ...FRESH_ARTIFACT_TOKENS,
    ...WORKTREE_INTEGRATION_TOKENS,
    "when separate frontend/backend or multiple remote build queues exist",
    "No mid-wave rotation",
    "child workers",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    ...SKILL_POINTERS,
  ]);

  for (const rel of ["examples/theo-t3-recommended/README.md", "examples/theo-t3-recommended/SKILLS.md"]) {
    const text = read(rel);
    assertAsciiLf(rel, text);
    assertNoStaleCeremony(rel, text);
    assertTokens(rel, text, [
      "Always-ON 15m Single T3-Side",
      "everyMs: 900000",
      "bindToCurrentThread: true",
      "freshSession: true",
      "ALL_MILESTONES_VERIFIED_IDLE",
      "init-t3-supervisor",
      "milestone/release",
      "task-first L3",
      "<=3",
      ".cache/briefs/",
      "inner loop",
      "when separate frontend/backend or multiple remote build queues exist",
      "Start-Sleep",
      "t3_thread_wait",
    ]);
    assert.equal(/independent read-only adversarial verifier \(`edit: deny`\) before every merge/i.test(text), false, `${rel} must drop per-merge verifier ceremony`);
  }
  assert.equal(read("examples/theo-t3-recommended/README.md").includes("fresh-artifact"), true, "theo README must document fresh-artifact proof");
  assert.equal(read("examples/theo-t3-recommended/SKILLS.md").includes("Fresh-artifact"), true, "theo SKILLS must document fresh-artifact proof");
  assertTokens("theo README", read("examples/theo-t3-recommended/README.md"), [
    "Fast-ship verification",
    "skip per-branch verifiers on <=5 files",
    "single-owner hotspot config files",
    "dependency-ordered sequential merges",
    "frontend/backend remote build locks",
    "when separate frontend/backend or multiple remote build queues exist",
    "never comments/doc phrasing",
    "never walk gitignored paths",
    "HEAD SHA",
  ]);
  assertTokens("theo SKILLS", read("examples/theo-t3-recommended/SKILLS.md"), [
    "web-session-handoff",
    "single-owner hotspot config files",
    "dependency-ordered sequential merges",
    "frontend/backend remote build locks",
    "when separate frontend/backend or multiple remote build queues exist",
    "never comments/doc phrasing",
    "never walk gitignored paths",
    "HEAD SHA",
    "heavy `audit --strict`",
  ]);

  for (const rel of ["examples/single-harness-non-t3/AGENTS.md", "examples/combined-harness-non-t3/AGENTS.md"]) {
    const text = read(rel);
    assertAsciiLf(rel, text);
    assertNoStaleCeremony(rel, text);
    assertTokens(rel, text, [
      "<5s",
      "git diff --check",
      "privacy scan",
      "targeted tests",
      "operator-words.md",
      "milestone/release",
      "per-branch read-only verifiers on <=5 files",
      "doc/comment-only",
      "conflict syncs",
      "R2+ fixups",
      "task-first L3",
      "ONLY functional bugs",
      "never comments/doc phrasing",
      "<=3",
      "disjoint vertical slices",
      "single-owner hotspot config files",
      "dependency-ordered sequential merges",
      "frontend/backend remote build locks",
      "when separate frontend/backend or multiple remote build queues exist",
      ".cache/briefs/",
      "Always-ON 15m Single T3-Side Supervisor",
      "everyMs: 900000",
      "root-bound",
      "projectId",
      "/goal",
      "never auto-schedule",
      "mid-wave rotation",
      "drain the active wave",
      "Start-Sleep",
      "tracked-source mtime <= binary mtime",
      "git ls-files",
      ".cache/build-stamp.json",
      "artifact SHA-256",
      "gitignored paths",
      "HEAD SHA",
      "<= 40",
      "privacy-clean",
    ]);
  }

  const verifierFiles = [
    "harness/agents/verifier.md",
    "harness/adapters/claude-code/agents/verifier.md",
    "harness/adapters/kilo/agent/verifier.md",
    "harness/adapters/opencode/agents/verifier.md",
  ];
  for (const rel of verifierFiles) {
    const text = read(rel);
    assertAsciiLf(rel, text);
    assertTokens(rel, text, [
      "task-first L3",
      "edit: deny",
      "<=5 files",
      "doc/comment-only",
      "conflict syncs",
      "R2+",
      "ONLY",
      "functional bugs",
      "failing real tests",
      "silent CPU fallback",
      "unwired/default-OFF",
      "privacy/frozen-surface leaks",
      "merge conflicts",
      "comments",
      "doc phrasing",
      "tracked-source mtime <= binary mtime",
      "git ls-files",
      "excluding generated build manifests",
      ".cache/build-stamp.json",
      "input tree/dirty hash",
      "artifact SHA-256",
      "HEAD SHA",
      "gitignored",
      "Target-Host Runtime Proof",
      "runtimeProof.hosts",
      "RUNTIME_CPU_FALLBACK",
      "Never-Blame-Input",
      "raw inputs/metadata/artifacts/logs",
      "Cold-Start Launchability",
      "real end-to-end startup",
      "when compute host(s)/capabilities are declared",
      "guard-gaming",
      "Anti-Substitution Fidelity Gate",
      "Blocked",
      "PARTIAL",
      "STUB",
      "DEFERRED",
      "high-reasoning model",
      "APPROVE_MERGE",
      "APPROVE_RELEASE",
      "HOLD_FOR_FIX",
    ]);
  }

  const implementerFiles = [
    "harness/agents/implementer.md",
    "harness/adapters/claude-code/agents/implementer.md",
    "harness/adapters/kilo/agent/implementer.md",
    "harness/adapters/opencode/agents/implementer.md",
  ];
  for (const rel of implementerFiles) {
    const text = read(rel);
    assertAsciiLf(rel, text);
    assertTokens(rel, text, [
      "git diff --check",
      "privacy scan",
      "targeted tests",
      "operator-words.md",
      "< 5s",
      "audit --strict",
      "doctor --strict",
      "Diataxis",
      "Drive",
      "milestone/release",
      "tracked-source mtime <= binary mtime",
      "git ls-files",
      "excluding generated build manifests",
      ".cache/build-stamp.json",
      "input tree/dirty hash",
      "artifact SHA-256",
      "HEAD SHA",
      "gitignored",
      "<=3",
      "hotspot",
      "dependency-ordered sequential merges",
      "frontend/backend",
      ".cache/briefs/",
      "atomic",
      "RESEARCH_NEEDED",
      "RESEARCH_EVIDENCE",
      "runtimeProof.hosts",
      "RUNTIME_CPU_FALLBACK",
      "cold-start launchability",
    ]);
  }
});

test("v1.4.0 templates, skills, and workflows are stack-agnostic with conditional build-lock and Drive/runtime wording", () => {
  const surfaces = [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "harness/templates/HANDOFF.template.md",
    "harness/templates/PROMPT.template.md",
    "harness/templates/project-skills/repo-guardrails/SKILL.md",
    "harness/templates/project-skills/repo-ui-audit/SKILL.md",
    "harness/skills/overwatch-orchestrator/SKILL.md",
    "harness/skills/overwatch-worker/SKILL.md",
    "harness/skills/overwatch-verifier/SKILL.md",
    "harness/skills/overwatch-cron-sweep/SKILL.md",
    "harness/skills/overwatch-drive-ship/SKILL.md",
    "harness/agents/implementer.md",
    "harness/agents/verifier.md",
    "examples/theo-t3-recommended/AGENTS.md",
    "examples/theo-t3-recommended/README.md",
    "examples/theo-t3-recommended/SKILLS.md",
    "examples/single-harness-non-t3/AGENTS.md",
    "examples/combined-harness-non-t3/AGENTS.md",
  ];
  const forbidden = [
    /CMakeLists\.txt/,
    /GPU\/CUDA\/TRT/,
    /broken GPU binary/i,
    /halt queued GPU runs/i,
    /footage/i,
    /procedural render/i,
    /placeholder model/i,
    /upscaled image/i,
    /automated weight\/prerequisite bootstrap/i,
    /live server startup/i,
  ];
  for (const rel of surfaces) {
    const text = read(rel);
    for (const pattern of forbidden) {
      assert.equal(pattern.test(text), false, `${rel} must stay stack-agnostic (matched ${pattern})`);
    }
  }
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md", "harness/templates/HANDOFF.template.md", "harness/templates/PROMPT.template.md"]) {
    const text = read(rel);
    assert.match(text, /when (?:separate frontend\/backend or )?multiple (?:remote build )?queues exist/, `${rel} must phrase build locks conditionally`);
    assert.match(text, /when (?:the )?project uses Drive\/rclone/, `${rel} must phrase Drive rules conditionally`);
  }
  for (const rel of ["examples/theo-t3-recommended/AGENTS.md", "examples/theo-t3-recommended/README.md", "examples/theo-t3-recommended/SKILLS.md", "examples/single-harness-non-t3/AGENTS.md", "examples/combined-harness-non-t3/AGENTS.md", "harness/templates/project-skills/repo-guardrails/SKILL.md"]) {
    assert.match(read(rel), /when separate frontend\/backend or multiple remote build queues exist/, `${rel} must phrase build locks conditionally`);
  }
});
