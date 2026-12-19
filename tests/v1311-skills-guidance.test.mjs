// v1.3.11 Slice 5: skills, workflows, templates, and prompt-template guidance for
// deliverables D2-D7 (runtime proof, never-blame-input, successor-before-settle and GPU
// queue hygiene, 2-turn violation escalation and quota lock, cold-start launchability,
// and reply-cap/approval-friction guidance), plus Slice 1 cleanup and pointer parity checks.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { generatePrompt, buildPromptPointer, VALID_PROMPT_KINDS } from "../harness/tools/overwatch.mjs";
import { auditPromptHygiene, auditSkillSpecs } from "../harness/tools/audit-guard.mjs";
import { DEFAULT_HARNESS_CONFIG } from "../harness/tools/harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = REPO_ROOT;
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
const lower = (rel) => read(rel).toLowerCase();
const countLines = (text) => (text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length);

function assertAsciiLfClean(rel, text) {
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure 7-bit ASCII`);
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
}

function assertContainsAll(rel, text, tokens) {
  for (const token of tokens) {
    assert.equal(text.includes(token), true, `${rel} missing token "${token}"`);
  }
}

function refContainsAll(files, tokens) {
  const combined = files.map((rel) => read(rel)).join("\n");
  for (const token of tokens) {
    assert.equal(combined.includes(token), true, `${files.join(", ")} missing token "${token}"`);
  }
}

const RUNTIME_CODES = [
  "RUNTIME_PROOF_MISSING",
  "RUNTIME_PROOF_INVALID",
  "RUNTIME_PROOF_MISSING_HOST",
  "RUNTIME_PROOF_STALE",
  "RUNTIME_ACCELERATOR_UNLINKED",
  "RUNTIME_GPU_IDLE",
  "RUNTIME_CPU_FALLBACK",
];

test("v1.3.11 D2/D3: target-host runtime proof, never-blame-input, and cold-start launchability gates across skills, templates, and prompts", () => {
  const verifierSkill = read("harness/skills/overwatch-verifier/SKILL.md");
  assertContainsAll("harness/skills/overwatch-verifier/SKILL.md", verifierSkill, [
    "Target-Host Runtime Proof Gate",
    "runtimeProof.hosts",
    "_handoff/HANDOFF.md",
    "Compute Lease",
    "required runtime capabilities",
    ...RUNTIME_CODES,
    "Never-Blame-Input Verification Rule",
    "raw inputs/metadata/artifacts/logs",
    "Cold-Start Launchability Gate",
    "real end-to-end startup and execution appropriate to the project type",
    "fresh rendered UI/output artifacts",
  ]);
  const verifierRef = read("harness/skills/overwatch-verifier/references/adversarial-gates.md");
  assertContainsAll("harness/skills/overwatch-verifier/references/adversarial-gates.md", verifierRef, [
    "Target-host runtime proof",
    "runtimeProof.hosts",
    "Compute Lease",
    ...RUNTIME_CODES,
    "Never-blame-input",
    "Cold-start launchability",
    "session-record --successor-running true",
  ]);
  const pcResearch = read("orchestrator/skills/pc-dev-workspace/references/research-and-verification.md");
  assertContainsAll("orchestrator/skills/pc-dev-workspace/references/research-and-verification.md", pcResearch, [
    "Target-Host Runtime & Capability Proof Gate",
    "runtimeProof.hosts",
    "Compute Lease",
    ...RUNTIME_CODES,
    "Never-Blame-Input Verification Rule",
    "Cold-Start Launchability Gate",
    "fresh rendered UI/output artifacts",
  ]);
  const t3Gates = read("orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md");
  assertContainsAll("orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md", t3Gates, [
    "Target-Host Runtime Proof",
    "runtimeProof.hosts",
    ...RUNTIME_CODES,
    "Never-Blame-Input",
    "Cold-Start Launchability",
    "cancel queued runs",
  ]);
  const workerSkill = read("harness/skills/overwatch-worker/SKILL.md");
  assertContainsAll("harness/skills/overwatch-worker/SKILL.md", workerSkill, [
    "Runtime capability proof & queued-run hygiene",
    "runtimeProof.hosts",
    "RUNTIME_CPU_FALLBACK",
    "Never blame input",
    "raw inputs/artifacts/logs",
    "Cold-start launchability",
    "broken build",
    "pre-staged",
    "idle capacity waste",
  ]);
  const workerRef = read("harness/skills/overwatch-worker/references/evidence-and-commit-hygiene.md");
  assertContainsAll("harness/skills/overwatch-worker/references/evidence-and-commit-hygiene.md", workerRef, [
    "Runtime capability proof",
    "runtimeProof.hosts",
    ...RUNTIME_CODES,
    "Never-Blame-Input raw inspection",
    "Cold-start launchability proof",
    "fresh rendered UI/output artifacts",
  ]);
  for (const rel of ["orchestrator/skills/antigravity-agent/references/telemetry-and-rotation.md", "orchestrator/skills/opencode-agent/references/subagents-and-research.md"]) {
    const text = read(rel);
    assertContainsAll(rel, text, ["successor running", "SUCCESSOR_NOT_RUNNING", "Always allow", "VIOLATION_ESCALATION_REQUIRED"]);
  }
  assertContainsAll("orchestrator/skills/opencode-agent/references/subagents-and-research.md", read("orchestrator/skills/opencode-agent/references/subagents-and-research.md"), [
    "runtimeProof.hosts",
    "RUNTIME_CPU_FALLBACK",
    "never-blame-input",
    "cold-start launchability",
  ]);
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"]) {
    const text = read(rel);
    assertContainsAll(rel, text, [
      "Fresh artifacts",
      "tracked-source mtime <= binary mtime",
      "git ls-files",
      ".cache/build-stamp.json",
      "artifact SHA-256",
      "never walk gitignored paths",
      "Always-ON 15m Single T3-Side Supervisor",
      "everyMs: 900000",
      "ALL_MILESTONES_VERIFIED_IDLE",
      "confirm successor `running`",
      "mid-wave rotation",
      "child workers",
      "drain active wave",
      "t3_thread_list",
      "Start-Sleep",
      "t3_thread_wait",
      "polling loops",
      "<=3",
      "single-owner hotspot",
      "clean `.cache/briefs/`",
      "operator-words.md",
      "privacy-clean",
      "<= 12-15",
      "Always allow",
      "<= 20",
      "Blocked`/`PARTIAL`/`STUB`/`DEFERRED`",
    ]);
  }
  assertContainsAll("harness/templates/PROMPT.template.md", read("harness/templates/PROMPT.template.md"), [
    "Runtime, Evidence & Reply Gates",
    "runtimeProof.hosts",
    "Compute Lease",
    "RUNTIME_CPU_FALLBACK",
    "never-blame-input",
    "cold-start launchability",
    "--successor-running true",
    "SUCCESSOR_NOT_RUNNING",
    "session-record --violation <code>",
    "VIOLATION_ESCALATION_REQUIRED",
    "--lock-tier",
    "--provider-override",
    "--unlock",
    "<= 12-15",
    "Always allow",
    "<= 20",
  ]);
  assertContainsAll("harness/templates/HANDOFF.template.md", read("harness/templates/HANDOFF.template.md"), [
    "Successor Confirmation",
    "session-record --successor-running true",
    "SUCCESSOR_NOT_RUNNING",
    "Milestone/Release Evidence",
    "runtimeProof.hosts",
    "RUNTIME_CPU_FALLBACK",
    "Never-Blame-Input",
    "Cold-Start Launchability",
  ]);
  const verifierFull = generatePrompt("adversarial-verifier");
  assertContainsAll("adversarial-verifier prompt", verifierFull, [
    "Target-Host Runtime Proof",
    "runtimeProof.hosts",
    "RUNTIME_PROOF_MISSING",
    "RUNTIME_CPU_FALLBACK",
    "Never-Blame-Input",
    "Cold-Start Launchability",
    "Default-ON production wiring",
    "Wiring & Default-Path Check",
    "--successor-running true",
  ]);
  const verifierPointer = buildPromptPointer("adversarial-verifier", ".cache/briefs/example.md");
  assertContainsAll("adversarial-verifier pointer", verifierPointer, [
    "runtimeProof.hosts",
    "CPU fallback",
    "Never-Blame-Input",
    "Default-ON play",
    "Omission Audit",
    "Wiring & Default-Path",
    "Fresh-Artifact",
  ]);
  const workerFull = generatePrompt("worker-slice");
  assertContainsAll("worker-slice prompt", workerFull, [
    "required runtimes",
    "RUNTIME_CPU_FALLBACK",
    "cold-start launchability",
    "before/after on runtime paths",
    "Blocked/PARTIAL/STUB",
  ]);
  const workerPointer = buildPromptPointer("worker-slice", ".cache/briefs/example.md");
  assertContainsAll("worker-slice pointer", workerPointer, [
    "declared-host runtime proof",
    "cold-start launchability",
    "Raw artifacts",
  ]);
});

test("v1.3.11 D4: launch-successor-before-settle and runtime-capability queue hygiene guidance across skills, workflows, prompts, and docs", () => {
  const successorFiles = [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md",
    "orchestrator/skills/pc-dev-workspace/references/recovery-matrix.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "orchestrator/skills/t3-code-agent/references/schedules-and-recovery.md",
    "orchestrator/skills/t3-code-agent/references/surface-and-mcp.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/project-drive-sync/references/wakeup-and-rotation.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
    "orchestrator/skills/supervisor-workflows/references/hourly-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/unattended-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/pre-live-audit.md",
    "orchestrator/skills/supervisor-workflows/references/supervision-check.md",
    "orchestrator/skills/supervisor-workflows/references/research-and-plan.md",
    "orchestrator/skills/web-session-handoff/references/handoff-protocol.md",
    "harness/skills/overwatch-orchestrator/SKILL.md",
    "harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md",
    "harness/skills/overwatch-cron-sweep/SKILL.md",
    "harness/skills/overwatch-cron-sweep/references/escalation-thresholds.md",
    "harness/skills/overwatch-verifier/SKILL.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "orchestrator/workflows/web-supervisor-prompts.md",
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "harness/templates/HANDOFF.template.md",
    "harness/templates/PROMPT.template.md",
  ];
  for (const rel of successorFiles) {
    const text = read(rel);
    assertAsciiLfClean(rel, text);
    assert.equal(/successor[^\n]{0,120}(running|successor-running)/i.test(text) || text.includes("--successor-running true") || text.includes("session-record --successor-running true"), true, `${rel} must document successor running confirmation`);
  }
  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md",
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "orchestrator/skills/t3-code-agent/references/schedules-and-recovery.md",
    "harness/skills/overwatch-worker/SKILL.md",
    "harness/skills/overwatch-worker/references/evidence-and-commit-hygiene.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
  ]) {
    const text = read(rel);
    assert.equal(/GPU queue|GPU runs|GPU binary|queued-run|queued runs/i.test(text), true, `${rel} must cover runtime-capability queue hygiene`);
    assert.equal(/broken[^\n]{0,20}(binary|build)|build is broken/i.test(text), true, `${rel} must cover broken build/runtime halt`);
    assert.equal(/pre-stage/i.test(text), true, `${rel} must cover pre-staging the next job`);
  }
  assert.match(read("harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md"), /sole-owner `t3-code-agent`[^\n]*queue/i, "orchestrator delegation reference must route runtime queue hygiene to the sole-owner skill");
  for (const [kind, tokens] of [
    ["web-schedule", ["--successor-running true", "runtimeProof.hosts", "required runtime capabilities", "cold-start launchability"]],
    ["cron-supervisor", ["confirm successor running via t3_thread_list before settle"]],
    ["orchestrator-goal", ["--successor-running true", "SUCCESSOR_NOT_RUNNING", "--violation <code>", "VIOLATION_ESCALATION_REQUIRED"]],
  ]) {
    assertContainsAll(`${kind} prompt`, generatePrompt(kind), tokens);
    assertContainsAll(`${kind} pointer`, buildPromptPointer(kind, ".cache/briefs/example.md"), kind === "cron-supervisor" ? ["--successor-running true", "VIOLATION_ESCALATION_REQUIRED"] : kind === "web-schedule" ? ["--successor-running true", "--violation <code>", "VIOLATION_ESCALATION_REQUIRED"] : ["--successor-running true", "--violation <code>"]);
  }
});

test("v1.3.11 D5: 2-turn violation escalation, DRIVE_NON_MARKDOWN_DOC cleanup, and quota-lock guidance across skills, workflows, templates, and prompts", () => {
  const violationFiles = [
    "orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md",
    "orchestrator/skills/pc-dev-workspace/references/recovery-matrix.md",
    "orchestrator/skills/pc-dev-workspace/references/never-rules.md",
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "orchestrator/skills/t3-code-agent/references/schedules-and-recovery.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/project-drive-sync/references/wakeup-and-rotation.md",
    "orchestrator/skills/project-drive-sync/references/drive-layout-and-receipts.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
    "orchestrator/skills/supervisor-workflows/references/hourly-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/unattended-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/pre-live-audit.md",
    "orchestrator/skills/supervisor-workflows/references/supervision-check.md",
    "orchestrator/skills/supervisor-workflows/references/research-and-plan.md",
    "orchestrator/skills/web-session-handoff/references/handoff-protocol.md",
    "harness/skills/overwatch-orchestrator/SKILL.md",
    "harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md",
    "harness/skills/overwatch-cron-sweep/SKILL.md",
    "harness/skills/overwatch-cron-sweep/references/escalation-thresholds.md",
    "harness/skills/overwatch-drive-ship/SKILL.md",
    "harness/skills/overwatch-drive-ship/references/drive-error-classification.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "orchestrator/workflows/web-supervisor-prompts.md",
    "harness/templates/PROMPT.template.md",
  ];
  for (const rel of violationFiles) {
    const text = read(rel);
    assertContainsAll(rel, text, ["VIOLATION_ESCALATION_REQUIRED"]);
    assert.equal(/2\+? consecutive turns|2 turns|2-turn/i.test(text), true, `${rel} must document 2-turn escalation`);
  }
  for (const rel of ["orchestrator/workflows/scheduled-wakeup.md", "orchestrator/workflows/recovery-playbooks.md", "harness/templates/PROMPT.template.md"]) {
    assertContainsAll(rel, read(rel), ["--violation <code>"]);
  }
  for (const rel of [
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/project-drive-sync/references/wakeup-and-rotation.md",
    "orchestrator/skills/project-drive-sync/references/drive-layout-and-receipts.md",
    "harness/skills/overwatch-drive-ship/SKILL.md",
    "harness/skills/overwatch-drive-ship/references/drive-error-classification.md",
    "orchestrator/workflows/scheduled-wakeup.md",
  ]) {
    const text = read(rel);
    assertContainsAll(rel, text, ["DRIVE_NON_MARKDOWN_DOC", "bounded cleanup worker"]);
  }
  const providerEnabledRe = /providers?\s+(enabled|stay enabled)|keeping providers enabled|Never disable (?:OpenCode )?(?:model )?providers/i;
  for (const rel of [
    "harness/skills/overwatch-orchestrator/SKILL.md",
    "harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md",
    "harness/skills/overwatch-cron-sweep/SKILL.md",
    "harness/skills/overwatch-cron-sweep/references/escalation-thresholds.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "orchestrator/workflows/web-supervisor-prompts.md",
    "harness/templates/PROMPT.template.md",
  ]) {
    const text = read(rel);
    assertContainsAll(rel, text, ["--lock-tier", "--provider-override", "--unlock"]);
    assert.equal(providerEnabledRe.test(text), true, `${rel} must keep providers enabled under quota lock`);
  }
  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "orchestrator/skills/project-drive-sync/references/wakeup-and-rotation.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
    "orchestrator/skills/supervisor-workflows/references/research-and-plan.md",
  ]) {
    const text = read(rel);
    assert.equal(/quota-lock/i.test(text), true, `${rel} must document quota-lock guidance`);
    assert.equal(providerEnabledRe.test(text), true, `${rel} must keep providers enabled under quota lock`);
  }
  assertContainsAll("web-schedule prompt", generatePrompt("web-schedule"), ["--violation <code>", "VIOLATION_ESCALATION_REQUIRED"]);
  assertContainsAll("cron-supervisor prompt", generatePrompt("cron-supervisor"), ["--violation <code>", "VIOLATION_ESCALATION_REQUIRED"]);
  assertContainsAll("orchestrator-goal prompt", generatePrompt("orchestrator-goal"), ["--violation <code>", "VIOLATION_ESCALATION_REQUIRED", "--lock-tier", "--provider-override", "--unlock"]);
});

test("v1.3.11 D6: cold-start launchability gate across verifier, worker, drive, supervisor, templates, workflows, and prompts", () => {
  const launchFiles = [
    "harness/skills/overwatch-verifier/SKILL.md",
    "harness/skills/overwatch-verifier/references/adversarial-gates.md",
    "orchestrator/skills/pc-dev-workspace/references/research-and-verification.md",
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "orchestrator/skills/t3-code-agent/references/schedules-and-recovery.md",
    "orchestrator/skills/t3-code-agent/references/surface-and-mcp.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/project-drive-sync/references/wakeup-and-rotation.md",
    "orchestrator/skills/project-drive-sync/references/drive-layout-and-receipts.md",
    "orchestrator/skills/supervisor-workflows/references/pre-live-audit.md",
    "orchestrator/skills/supervisor-workflows/references/supervision-check.md",
    "orchestrator/skills/supervisor-workflows/references/research-and-plan.md",
    "harness/skills/overwatch-worker/SKILL.md",
    "harness/skills/overwatch-worker/references/evidence-and-commit-hygiene.md",
    "harness/skills/overwatch-drive-ship/SKILL.md",
    "harness/skills/overwatch-drive-ship/references/drive-error-classification.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "orchestrator/workflows/web-supervisor-prompts.md",
  ];
  for (const rel of launchFiles) {
    const text = read(rel);
    assert.equal(/cold-start launchability/i.test(text), true, `${rel} must name cold-start launchability`);
    assert.equal(/real (?:end-to-end )?startup/i.test(text), true, `${rel} must require real end-to-end startup/execution proof`);
    assert.equal(/fresh (?:rendered )?UI|UI\/output|bootstrap\/server\/UI/i.test(text), true, `${rel} must require fresh rendered UI/output artifacts`);
  }
  for (const rel of ["harness/templates/HANDOFF.template.md", "harness/templates/PROMPT.template.md"]) {
    assert.equal(/cold-start launchability/i.test(read(rel)), true, `${rel} must name cold-start launchability`);
  }
  for (const [kind, tokens] of [
    ["adversarial-verifier", ["Cold-Start Launchability", "real end-to-end startup/execution", "fresh UI/output"]],
    ["worker-slice", ["cold-start launchability", "real end-to-end startup/execution", "fresh UI/output"]],
    ["web-schedule", ["cold-start launchability"]],
  ]) {
    assertContainsAll(`${kind} prompt`, generatePrompt(kind), tokens);
  }
  assertContainsAll("worker-slice pointer", buildPromptPointer("worker-slice", ".cache/briefs/example.md"), ["cold-start launchability"]);
  assertContainsAll("adversarial-verifier pointer", buildPromptPointer("adversarial-verifier", ".cache/briefs/example.md"), ["cold-start", "fresh UI/output"]);
});

test("v1.3.11 D7: strict delta-only <=12-15 line cap and Always allow Turn 1 / <=20-line handoff guidance", () => {
  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/project-drive-sync/references/wakeup-and-rotation.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
    "orchestrator/skills/supervisor-workflows/references/hourly-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/unattended-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/pre-live-audit.md",
    "orchestrator/skills/supervisor-workflows/references/supervision-check.md",
    "orchestrator/skills/supervisor-workflows/references/research-and-plan.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
    "orchestrator/skills/web-session-handoff/references/handoff-protocol.md",
    "orchestrator/skills/antigravity-agent/references/telemetry-and-rotation.md",
    "orchestrator/skills/opencode-agent/references/subagents-and-research.md",
    "harness/skills/overwatch-orchestrator/SKILL.md",
    "harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md",
    "harness/skills/overwatch-cron-sweep/SKILL.md",
    "harness/skills/overwatch-cron-sweep/references/escalation-thresholds.md",
    "harness/skills/overwatch-drive-ship/SKILL.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "orchestrator/workflows/web-supervisor-prompts.md",
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "harness/templates/PROMPT.template.md",
  ]) {
    const text = read(rel);
    assert.equal(/<= ?12-15/.test(text), true, `${rel} must state the <= 12-15 line reply cap`);
  }
  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md",
    "orchestrator/skills/pc-dev-workspace/references/never-rules.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
    "orchestrator/skills/supervisor-workflows/references/hourly-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/unattended-wakeup.md",
    "orchestrator/skills/supervisor-workflows/references/pre-live-audit.md",
    "orchestrator/skills/supervisor-workflows/references/supervision-check.md",
    "orchestrator/skills/supervisor-workflows/references/research-and-plan.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
    "orchestrator/skills/web-session-handoff/references/handoff-protocol.md",
    "orchestrator/skills/antigravity-agent/references/telemetry-and-rotation.md",
    "orchestrator/skills/opencode-agent/references/subagents-and-research.md",
    "harness/skills/overwatch-orchestrator/SKILL.md",
    "harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md",
    "harness/skills/overwatch-cron-sweep/references/escalation-thresholds.md",
    "harness/skills/overwatch-drive-ship/SKILL.md",
    "harness/skills/overwatch-drive-ship/references/drive-error-classification.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "orchestrator/workflows/recovery-playbooks.md",
    "orchestrator/workflows/web-supervisor-prompts.md",
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "harness/templates/PROMPT.template.md",
  ]) {
    const text = read(rel);
    assertContainsAll(rel, text, ["Always allow", "<= 20"]);
  }
  for (const rel of [
    "orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md",
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "orchestrator/skills/web-session-handoff/SKILL.md",
    "orchestrator/skills/web-session-handoff/references/handoff-protocol.md",
    "harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md",
  ]) {
    assertContainsAll(rel, read(rel), ["100+"]);
  }
  for (const [kind, tokens] of [
    ["web-schedule", ["<= 12-15", "Always allow", "<= 20"]],
    ["orchestrator-goal", ["<= 12-15", "Always allow"]],
  ]) {
    assertContainsAll(`${kind} prompt`, generatePrompt(kind), tokens);
  }
  assertContainsAll("web-schedule pointer", buildPromptPointer("web-schedule", ".cache/briefs/example.md"), ["12-15", "Always allow", "<=20"]);
  assertContainsAll("orchestrator-goal pointer", buildPromptPointer("orchestrator-goal", ".cache/briefs/example.md"), ["12-15", "Always allow"]);
  assertContainsAll("cron-supervisor pointer", buildPromptPointer("cron-supervisor", ".cache/briefs/example.md"), ["--successor-running true", "VIOLATION_ESCALATION_REQUIRED", "12-15"]);
});

test("v1.3.11 Slice 1 cleanups + delegate_task runtimeMode rule: five standing skills and raw .md INDEX.md wording are consistent", () => {
  const readme = read("orchestrator/README.md");
  assertContainsAll("orchestrator/README.md", readme, [
    "five standing Skills",
    "pc-dev-workspace",
    "t3-code-agent",
    "project-drive-sync",
    "supervisor-workflows",
    "web-session-handoff",
    "raw `.md` `INDEX.md`",
    "mandatory `docs/`",
  ]);
  assert.equal(readme.includes("three standing Skills"), false, "orchestrator/README.md must not retain three-skill wording");
  assert.equal(readme.includes("all three standing"), false, "orchestrator/README.md must not retain three-skill wording");
  for (const rel of [
    "orchestrator/skills/antigravity-agent/SKILL.md",
    "orchestrator/skills/opencode-agent/SKILL.md",
  ]) {
    assertContainsAll(rel, read(rel), ["five standing Skills", "supervisor-workflows", "web-session-handoff"]);
  }
  assertContainsAll("supervision-and-rotation.md", read("orchestrator/skills/pc-dev-workspace/references/supervision-and-rotation.md"), [
    "pc-dev-workspace",
    "t3-code-agent",
    "project-drive-sync",
    "supervisor-workflows",
    "web-session-handoff",
  ]);
  for (const rel of [
    "docs/explanation/context-architecture-and-skills.md",
    "docs/explanation/multi-project-compute-policy.md",
    "docs/explanation/recovery-taxonomy.md",
    "examples/README.md",
  ]) {
    assertContainsAll(rel, read(rel), ["raw `.md` Drive `INDEX.md`", "mandatory `docs/`"]);
  }
  const runtimeModeFiles = [
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "orchestrator/skills/t3-code-agent/references/surface-and-mcp.md",
    "orchestrator/skills/t3-code-agent/references/payload-and-verifier-gates.md",
    "harness/skills/overwatch-orchestrator/SKILL.md",
    "harness/skills/overwatch-orchestrator/references/delegation-and-rotation.md",
  ];
  for (const rel of runtimeModeFiles) {
    const text = read(rel);
    assertContainsAll(rel, text, ["runtimeMode", "delegate_task", "approval-required"]);
    assert.equal(/omit[^\n]{0,20}runtimeMode|omit `runtimeMode`/i.test(text) || text.includes("Omit `runtimeMode`"), true, `${rel} must document omitting runtimeMode`);
  }
});

test("v1.3.11 prompt pointers, caps, parity, skill spec hygiene, and prompt hygiene stay clean", () => {
  const longRef = `.cache/briefs/${"r".repeat(75 - ".cache/briefs/".length - ".md".length)}.md`;
  assert.equal(longRef.length, 75);
  const compact = new Set(["web-instructions", "web-handoff", "orchestrator-goal", "worker-slice", "adversarial-verifier"]);
  let totalPromptBytes = 0;
  for (const kind of VALID_PROMPT_KINDS) {
    const full = generatePrompt(kind);
    const pointer = buildPromptPointer(kind, longRef);
    totalPromptBytes += Buffer.byteLength(full, "utf8");
    assertAsciiLfClean(`${kind} prompt`, full);
    assertAsciiLfClean(`${kind} pointer`, pointer);
    assert.equal(pointer.includes(longRef), true, `${kind} pointer must carry the 75-char brief ref`);
    const limit = compact.has(kind) ? 500 : 1500;
    assert.equal(pointer.length < limit, true, `${kind} pointer length ${pointer.length} must stay under ${limit}`);
    assert.equal(Buffer.byteLength(full, "utf8") < 3000, true, `${kind} full prompt must stay under 3000 bytes`);
  }
  assert.equal(totalPromptBytes < 16000, true, `generated prompt pack must stay under 16000 bytes (got ${totalPromptBytes})`);

  const extractBlock = (rel) => {
    const text = read(rel);
    const match = text.match(/```text\n([\s\S]*?)```/);
    assert.ok(match, `${rel} must contain a fenced text block`);
    return match[1];
  };
  assert.equal(extractBlock("orchestrator/workflows/web-custom-instructions.md"), generatePrompt("web-instructions"), "web-instructions workflow/CLI byte parity");
  assert.equal(extractBlock("orchestrator/workflows/web-session-handoff.md"), generatePrompt("web-handoff"), "web-handoff workflow/CLI byte parity");

  const skillRoots = ["orchestrator/skills", "harness/skills"];
  for (const rootRel of skillRoots) {
    const rootAbs = path.join(REPO_ROOT, "orchestrator", "skills");
    const base = rootRel === "orchestrator/skills" ? rootAbs : path.join(REPO_ROOT, "harness", "skills");
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillRel = `${rootRel}/${entry.name}/SKILL.md`;
      const text = read(skillRel);
      assertAsciiLfClean(skillRel, text);
      const maxBytes = rootRel === "orchestrator/skills" ? 12288 : DEFAULT_HARNESS_CONFIG.audit.maxSkillBytes;
      const maxLines = rootRel === "orchestrator/skills" ? 240 : 150;
      assert.equal(Buffer.byteLength(text, "utf8") <= maxBytes, true, `${skillRel} must stay within ${maxBytes} bytes`);
      assert.equal(countLines(text) <= maxLines, true, `${skillRel} must stay <= ${maxLines} lines`);
    }
  }
  const supervisorRefDir = path.join(REPO_ROOT, "orchestrator", "skills", "supervisor-workflows", "references");
  const supervisorRefs = fs.readdirSync(supervisorRefDir).filter((name) => name.endsWith(".md")).sort();
  assert.equal(supervisorRefs.length, 7);
  assert.equal(supervisorRefs.includes("init-t3-supervisor.md"), true);
  assert.equal(supervisorRefs.includes("harness-upgrade.md"), false, "harness-upgrade.md must stay retired");
  for (const name of supervisorRefs) {
    const rel = `orchestrator/skills/supervisor-workflows/references/${name}`;
    const text = read(rel);
    assertAsciiLfClean(rel, text);
    assert.equal(countLines(text) <= 120, true, `${rel} must stay <= 120 lines (got ${countLines(text)})`);
    assert.equal(Buffer.byteLength(text, "utf8") <= 8192, true, `${rel} must stay <= 8192 bytes (got ${Buffer.byteLength(text, "utf8")})`);
    assertContainsAll(rel, text, ["Skills", "t3-code-agent", 'mode: "steer"', "t3_queue"]);
  }
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"]) {
    const text = read(rel);
    assertAsciiLfClean(rel, text);
    assert.equal(Buffer.byteLength(text, "utf8") <= 4096, true, `${rel} must stay <= 4096 bytes (got ${Buffer.byteLength(text, "utf8")})`);
    assert.equal(countLines(text) <= 80, true, `${rel} must stay <= 80 lines`);
    assert.equal(text.split("\n")[0], '<!-- overwatch:managed:start version="1.4.0" -->', `${rel} must keep current managed marker`);
  }
  const handoff = read("harness/templates/HANDOFF.template.md");
  assertAsciiLfClean("harness/templates/HANDOFF.template.md", handoff);
  assert.equal(countLines(handoff) <= 45, true, "HANDOFF.template.md must stay <= 45 lines");
  assertAsciiLfClean("harness/templates/PROMPT.template.md", read("harness/templates/PROMPT.template.md"));

  const specs = auditSkillSpecs(REPO, { strict: true });
  assert.equal(specs.ok, true, JSON.stringify(specs.findings.slice(0, 3)));
  assert.equal(specs.findings.length, 0);
  const hygiene = auditPromptHygiene(REPO, { strict: true });
  assert.equal(hygiene.ok, true, JSON.stringify(hygiene.findings.slice(0, 3)));
  assert.equal(hygiene.findings.length, 0);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.scripts.test.includes("tests/v1311-skills-guidance.test.mjs"), true, "npm test must run tests/v1311-skills-guidance.test.mjs");
});
