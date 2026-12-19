// v1.4.0 Slice 3: Tool-agnostic lean bundled Web skills, workflow prompt parity,
// and release-gate hygiene.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { auditPromptHygiene, auditSkillSpecs } from "../harness/tools/audit-guard.mjs";
import { generatePrompt } from "../harness/tools/overwatch.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS_ROOT = path.join(REPO_ROOT, "orchestrator", "skills");

const readRel = (rel) => fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
const relFromRoot = (abs) => path.relative(REPO_ROOT, abs).replace(/\\/g, "/");
const lineCount = (text) => (text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length);

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function assertAsciiLfClean(rel, text) {
  assert.equal(/[^\x00-\x7F]/.test(text), false, `${rel} must stay pure 7-bit ASCII`);
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a newline`);
}

function assertContainsAll(label, text, tokens) {
  for (const token of tokens) {
    assert.equal(text.includes(token), true, `${label} missing token "${token}"`);
  }
}

const COUPLING_RE = /(agent-overwatch|overwatch\.mjs|agent-harness)/i;
const EXTRA_COUPLING_RE = /overwatch-[a-z-]+|session-record|drive-code-sync\.mjs|record-prompt\.mjs|node scripts\/|models --repo|prompt --kind|skills sync|inbox-watchdog\.mjs|opencode-ctl\.mjs|t3-ctl\.mjs/i;
const SUPERVISOR_REFS = [
  "deep-compliance-audit.md",
  "hourly-wakeup.md",
  "init-t3-supervisor.md",
  "pre-live-audit.md",
  "research-and-plan.md",
  "supervision-check.md",
  "unattended-wakeup.md",
];

test("v1.4.0 bundled Web skills stay tool-agnostic and ASCII/LF clean", () => {
  const allFiles = walkFiles(SKILLS_ROOT);
  assert.equal(allFiles.length > 0, true, "orchestrator/skills must contain bundled skill files");
  for (const full of allFiles) {
    const rel = relFromRoot(full);
    const text = fs.readFileSync(full, "utf8");
    assert.equal(COUPLING_RE.test(text), false, `${rel} must stay tool-agnostic (no agent-overwatch / overwatch.mjs / agent-harness coupling)`);
    assert.equal(EXTRA_COUPLING_RE.test(text), false, `${rel} must not couple to repo helper CLIs or role-skill names`);
  }
  for (const full of allFiles.filter((f) => f.endsWith(".md"))) {
    const rel = relFromRoot(full);
    const text = fs.readFileSync(full, "utf8");
    assertAsciiLfClean(rel, text);
    assert.equal(/Web [Ss]kills?|Required Web|standing Web [Ss]kills?/.test(text), false, `${rel} must not use removed Web Skills phrasing`);
    assert.equal(/v1\.\d+\.\d+/.test(text), false, `${rel} must not carry version gate tags`);
  }

  const legacyRef = path.join(SKILLS_ROOT, "supervisor-workflows", "references", "harness-upgrade.md");
  assert.equal(fs.existsSync(legacyRef), false, "harness-upgrade.md must be removed from supervisor-workflows references");
  const supervisorRefDir = path.join(SKILLS_ROOT, "supervisor-workflows", "references");
  const supervisorRefNames = fs.readdirSync(supervisorRefDir).filter((name) => name.endsWith(".md")).sort();
  assert.deepEqual(supervisorRefNames, SUPERVISOR_REFS, "supervisor-workflows references must contain exactly seven semantic refs");

  for (const rel of [
    "orchestrator/README.md",
    "orchestrator/skills/supervisor-workflows/SKILL.md",
    ...allFiles.filter((f) => f.endsWith(".md")).map(relFromRoot),
    ...walkFiles(path.join(REPO_ROOT, "orchestrator", "workflows")).map(relFromRoot),
  ]) {
    assert.equal(/harness-upgrade\.md/i.test(readRel(rel)), false, `${rel} must not reference removed harness-upgrade.md`);
  }
});

test("v1.4.0 lean fast-ship policy tokens are present across bundled Web skills", () => {
  const markdownFiles = walkFiles(SKILLS_ROOT).filter((f) => f.endsWith(".md"));
  const combined = markdownFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  assertContainsAll("orchestrator/skills markdown bundle", combined, [
    "inner loop <5s",
    "Sub-5s",
    "<=5 files",
    "doc/comment-only",
    "conflict syncs",
    "R2+ fixups",
    "single task-first L3",
    "functional bugs",
    "failing real tests",
    "silent CPU fallback",
    "unwired/default-OFF",
    "privacy/frozen-surface leaks",
    "merge conflicts",
    "never comments or doc phrasing",
    "content-anchored",
    "tracked-source mtime <= binary mtime",
    "git ls-files",
    "excluding generated build manifests",
    ".cache/build-stamp.json",
    "git-tracked input tree/dirty hash",
    "artifact SHA-256",
    "never walk gitignored paths",
    "never stamp or rely on HEAD SHA alone",
    "Always-ON 15m",
    "everyMs: 900000",
    "root-bound",
    "projectId-pinned",
    "allProjects=true",
    "includeSubagents=true",
    "bindToCurrentThread: true",
    "freshSession: true",
    "supervisor-only",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "1 wakeup = 1 turn",
    ".cache/briefs/t3-supervisor.md",
    ".cache/t3-supervisor/state.json",
    "scheduledTaskId",
    "doubt every PASS",
    "Anti-premature",
    "Zero-sleep",
    "frozen local telemetry",
    "SESSION_ROTATION_REQUIRED",
    "RESEARCH_STALE",
    "no session is active",
    "sessionActive: false",
    "mid-wave rotation",
    "child workers are running",
    "drain active wave first",
    "confirm successor running before settle",
    "confirm successor running via `t3_thread_list` before settle",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "<=3 disjoint",
    "domain/vertical slices",
    "single-owner hotspot config files",
    "package.json",
    "build configs",
    "schemas",
    "when multiple queues exist",
    "dependency-ordered sequential merges",
    "separate frontend/backend remote build locks",
    "when project uses Drive/rclone",
    "when hosts/capabilities are declared",
    "clean `.cache/briefs/` after use",
    "static rules first",
    "volatile timestamps/counters",
    "prompt prefixes",
    "KV-cache",
    "Provider-Blip Hysteresis",
    "orchestrator_capabilities",
    "one clean retry",
    "Blocked",
    "PARTIAL",
    "STUB",
    "DEFERRED",
    "Anti-Substitution",
    "human-only",
    "privacy leaks",
    "personal paths",
    "never guess models",
    "providers enabled",
    "7-part",
    "INDEX.md",
    "_DRIVE_SYNC_RECEIPT.json",
    "_COMPLETE.json",
    "rclone dedupe --dedupe-mode list",
    "bare `rclone dedupe`",
    "<= 12-15",
    "Always allow",
    "<= 20",
    "audit --strict",
    "doctor --strict",
    "Diataxis",
    "milestone/release",
    "skip per-branch read-only verifiers on <=5 files",
  ]);
});

test("v1.4.0 bundled skill caps, frontmatter, reference links, and orphan checks stay clean", () => {
  const skillDirs = fs.readdirSync(SKILLS_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.equal(skillDirs.length >= 7, true, "expected all bundled tool and workflow skill directories");
  for (const skillName of skillDirs) {
    const skillDir = path.join(SKILLS_ROOT, skillName);
    const skillRel = `orchestrator/skills/${skillName}/SKILL.md`;
    const skillText = readRel(skillRel);
    assert.equal(Buffer.byteLength(skillText, "utf8") <= 12288, true, `${skillRel} must stay <= 12288 bytes`);
    assert.equal(lineCount(skillText) <= 240, true, `${skillRel} must stay <= 240 lines`);
    const fm = skillText.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${skillRel} must open with YAML frontmatter`);
    const frontmatter = fm[1];
    const nameMatch = frontmatter.match(/^name:\s*(\S+)\s*$/m);
    assert.equal(nameMatch && nameMatch[1], skillName, `${skillRel} frontmatter name must match directory`);
    const descMatch = frontmatter.match(/^description:\s*(.+)$/m);
    assert.ok(descMatch, `${skillRel} must carry a description`);
    const description = descMatch[1].trim();
    assert.equal(description.length < 260, true, `${skillRel} description must stay < 260 chars`);
    const descWithoutAbbr = description.replace(/\b(?:e\.g|i\.e)\./gi, "X");
    const sentences = descWithoutAbbr.replace(/\b(?:etc|vs)\./gi, "X").split(/[.!?]+(?:\s+|$)/).map((p) => p.trim()).filter(Boolean);
    assert.equal(sentences.length, 1, `${skillRel} description must be one sentence`);

    const refsDir = path.join(skillDir, "references");
    if (!fs.existsSync(refsDir)) continue;
    for (const refName of fs.readdirSync(refsDir).filter((name) => name.endsWith(".md")).sort()) {
      const refRel = `orchestrator/skills/${skillName}/references/${refName}`;
      const refText = readRel(refRel);
      assert.equal(Buffer.byteLength(refText, "utf8") <= 8192, true, `${refRel} must stay <= 8192 bytes`);
      assert.equal(lineCount(refText) <= 120, true, `${refRel} must stay <= 120 lines`);
      assert.equal(skillText.includes(`references/${refName}`), true, `${refRel} must be linked from ${skillRel}`);
      assertAsciiLfClean(refRel, refText);
    }
    for (const match of skillText.matchAll(/\]\((references\/[^)#]+\.md)\)/g)) {
      const target = path.join(skillDir, ...match[1].split("/"));
      assert.equal(fs.existsSync(target), true, `${skillRel} links missing reference ${match[1]}`);
    }
  }
});

test("v1.4.0 workflow prompt byte parity and lean workflow alignment", () => {
  const extractBlock = (rel) => {
    const text = readRel(rel);
    const blocks = [...text.matchAll(/```text\n([\s\S]*?)```/g)];
    assert.equal(blocks.length, 1, `${rel} must contain exactly one fenced text block`);
    return { text, block: blocks[0][1] };
  };
  const instructions = extractBlock("orchestrator/workflows/web-custom-instructions.md");
  const handoff = extractBlock("orchestrator/workflows/web-session-handoff.md");
  assert.equal(instructions.block, generatePrompt("web-instructions"), "web-custom-instructions.md must byte-match generatePrompt('web-instructions')");
  assert.equal(handoff.block, generatePrompt("web-handoff"), "web-session-handoff.md must byte-match generatePrompt('web-handoff')");
  assertAsciiLfClean("orchestrator/workflows/web-custom-instructions.md", instructions.text);
  assertAsciiLfClean("orchestrator/workflows/web-session-handoff.md", handoff.text);

  const workflows = ["scheduled-wakeup", "recovery-playbooks", "web-supervisor-prompts"].map((name) => readRel(`orchestrator/workflows/${name}.md`));
  const combined = workflows.join("\n");
  assertContainsAll("orchestrator/workflows lean policy", combined, [
    "inner loop <5s",
    "milestone/release",
    "skip per-branch",
    "single task-first L3",
    "functional bugs",
    "failing real tests",
    "silent CPU fallback",
    "unwired/default-OFF",
    "privacy/frozen-surface leaks",
    "merge conflicts",
    "never comments",
    "content-anchored",
    "git ls-files",
    ".cache/build-stamp.json",
    "artifact SHA-256",
    "Always-ON 15m Single T3-Side",
    "everyMs: 900000",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "bindToCurrentThread: true",
    "freshSession: true",
    "supervisor-only",
    "root-bound",
    "projectId-pinned",
    "init-t3-supervisor",
    "frozen local telemetry",
    "no mid-wave rotation",
    "drain active wave first",
    "confirm successor running",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "<=3 disjoint",
    "hotspot",
    "sequential merges",
    "build locks",
    ".cache/briefs/",
    "static rules first",
    "KV-cache",
  ]);
  for (const rel of ["orchestrator/workflows/scheduled-wakeup.md", "orchestrator/workflows/recovery-playbooks.md", "orchestrator/workflows/web-supervisor-prompts.md"]) {
    assertAsciiLfClean(rel, readRel(rel));
  }
  const promptWorkflow = readRel("orchestrator/workflows/web-supervisor-prompts.md");
  const blocks = [...promptWorkflow.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 28, "web-supervisor-prompts.md must keep formula + 20 prompts + 7 fallback cards");
  for (const block of blocks) {
    assert.equal(block.trim().length < 1800, true, `fenced card must stay under 1800 chars (got ${block.trim().length})`);
  }
});

test("v1.4.0 strict prompt hygiene and skill spec audits report zero findings", () => {
  const prompt = auditPromptHygiene(REPO_ROOT, { strict: true });
  assert.equal(prompt.ok, true, JSON.stringify(prompt.findings.slice(0, 3)));
  assert.equal(prompt.findings.length, 0);
  const specs = auditSkillSpecs(REPO_ROOT, { strict: true });
  assert.equal(specs.ok, true, JSON.stringify(specs.findings.slice(0, 3)));
  assert.equal(specs.findings.length, 0);
});

test("v1.4.0 verify-release gate enforces tool-agnostic skills, relaxed caps, and seven supervisor refs", () => {
  const source = readRel("scripts/verify-release.mjs");
  for (const token of [
    "const MAX_SKILL_LINES = 240;",
    "const MAX_SKILL_BYTES = 12288;",
    "const MAX_SKILL_REFERENCE_LINES = 120;",
    "const MAX_SKILL_REFERENCE_BYTES = 8192;",
    "const forbiddenCouplingRe = /(agent-overwatch|overwatch\\.mjs|agent-harness)/i;",
  ]) {
    assert.equal(source.includes(token), true, `verify-release.mjs missing gate token "${token}"`);
  }
  const start = source.indexOf("function collectSkillBundleErrors");
  const end = source.indexOf("function hasSkillReferenceAnnotation");
  assert.equal(start >= 0 && end > start, true, "collectSkillBundleErrors slice must exist");
  const bundleFn = source.slice(start, end);
  assert.match(bundleFn, /forbiddenCouplingRe/, "collectSkillBundleErrors must scan all skill Markdown for coupling");
  assert.match(bundleFn, /MAX_SKILL_REFERENCE_LINES/, "collectSkillBundleErrors must enforce reference line caps");
  assert.match(bundleFn, /MAX_SKILL_REFERENCE_BYTES/, "collectSkillBundleErrors must enforce reference byte caps");
  for (const refName of SUPERVISOR_REFS) {
    assert.equal(bundleFn.includes(`"${refName}"`), true, `verify-release supervisor ref list missing ${refName}`);
  }
  assert.equal(bundleFn.includes("harness-upgrade.md"), false, "verify-release supervisor ref list must not include harness-upgrade.md");
  assert.equal(/harness-upgrade\.md/i.test(readRel("orchestrator/README.md")), false, "orchestrator/README.md must not reference harness-upgrade.md");
  const initRef = readRel("orchestrator/skills/supervisor-workflows/references/init-t3-supervisor.md");
  assert.equal(Buffer.byteLength(initRef, "utf8") <= 8192, true, "init-t3-supervisor.md must stay <= 8192 bytes");
  assert.equal(lineCount(initRef) <= 120, true, "init-t3-supervisor.md must stay <= 120 lines");
  assertAsciiLfClean("orchestrator/skills/supervisor-workflows/references/init-t3-supervisor.md", initRef);
  assertContainsAll("init-t3-supervisor.md", initRef, [
    "list_scheduled_tasks",
    "t3_thread_list(projectId=",
    "includeSubagents=true",
    "workspaceStrategy: { type: \"root\" }",
    "everyMs: 900000",
    "bindToCurrentThread: true",
    "freshSession: true",
    "15m",
    "/goal",
    ".cache/briefs/t3-supervisor.md",
    ".cache/t3-supervisor/state.json",
    "wakeups",
    "lastWakeupUtc",
    "lastReviewedHead",
    "scheduledTaskId",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "One wakeup = one turn",
    "running",
    "Duplicate",
    "Recovery",
    "Main Orchestrator",
  ]);
  for (const stale of ["20m", "1200000", "OFF by default", "opt-in unattended", "AFK", "unattended/overnight"]) {
    assert.equal(initRef.includes(stale), false, `init-t3-supervisor.md must not contain stale wording "${stale}"`);
  }
  assert.equal(readRel("orchestrator/skills/supervisor-workflows/SKILL.md").includes("references/init-t3-supervisor.md"), true, "supervisor-workflows SKILL.md must route init-t3-supervisor");
  assert.equal(readRel("orchestrator/README.md").includes("seven semantic references"), true, "orchestrator/README.md must document the seven semantic supervisor references");
});

test("v1.4.0 /goal parity and high-signal lean fast-ship rules remain across Web skills, role skills, and cron how-to", () => {
  const skillsDir = path.join(REPO_ROOT, "orchestrator", "skills");
  const webSkillFiles = walkFiles(skillsDir).filter((f) => f.endsWith(".md"));
  const webBundle = webSkillFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  for (const stale of ["does not expand", "No native `/goal` expansion", "/goal` Limitation", "OpenCode uses a structured `Session /goal` block"]) {
    assert.equal(webBundle.includes(stale), false, `Web skills must not retain stale OpenCode /goal claim "${stale}"`);
  }
  const roleSkillsDir = path.join(REPO_ROOT, "harness", "skills");
  const roleBundle = walkFiles(roleSkillsDir).filter((f) => f.endsWith(".md")).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const cronHowTo = readRel("docs/how-to/t3-self-rotation-and-cron.md");
  for (const [label, text] of [["orchestrator/skills", webBundle], ["harness/skills", roleBundle], ["docs/how-to/t3-self-rotation-and-cron.md", cronHowTo]]) {
    assertContainsAll(label, text, [
      "T3 Code natively supports `/goal` on OpenCode, Codex, and Claude",
      "/goal <pointer>",
      "<=500",
      "4,000",
      "[/goal](slashCommand;goal)",
      "/goal pause",
      "/goal resume",
      "/goal clear",
      "Objective, Target",
      "Constraints",
      "Completion Conditions",
    ]);
  }
  assertContainsAll("orchestrator/skills P29/P30 and recovery bundle", webBundle, [
    "`/goal` on EVERY spawned session",
    "EVERY spawn",
    "delegate_task` omit `role` or pass `role: \"general\"`",
    "non-general prepends `Act as ...`",
    "Objective, Target Files, Constraints, Completion Conditions",
    "VIOLATION",
    "2-tool",
    "run_command",
    "write_file",
    "read_image` is disabled/unreliable",
    "exact image filename(s)/Drive path(s)",
    "paste into chat",
    "never base64-stream binaries over MCP stdout",
    "local T3/coding agents inspect full-resolution visual artifacts locally",
    "summary.md",
    "HTTP 530",
    "Error 1033",
    "cloudflared",
    "30-60s",
    "mtimeDriftOnly",
    "strictMtime",
    "Gitlinks/submodules",
    "lstat",
    "stream-hash",
  ]);
  assertContainsAll("orchestrator/skills high-signal bundle", webBundle, [
    "confirm successor running via `t3_thread_list` before settle",
    "default = false",
    "legacy dual-path",
    "default-path",
    "E2E",
    "content-anchored",
    "git ls-files",
    ".cache/build-stamp.json",
    "artifact SHA-256",
    "when hosts/capabilities are declared",
    "without silent local or degraded fallback",
    "linked required runtime capabilities",
    "broken build",
    "cancel queued runs",
    "pre-staged",
    "2 consecutive turns",
    "VIOLATION_ESCALATION_REQUIRED",
    "bounded cleanup worker",
    "Cold-Start Launchability",
    "Anti-Substitution",
    "PARTIAL",
    "flatline",
    "< 2%",
    "> 10 min",
    "< 2 min",
    "fast-subset preflight",
    "SCCACHE_DIR",
    "RUSTC_WRAPPER",
    "CMAKE_*_COMPILER_LAUNCHER",
    "GRADLE_USER_HOME",
    "CARGO_TARGET_DIR",
    "GOCACHE",
    "t3_mcp_servers_read",
    "free-only",
    "hotspot config files",
    ".cache/briefs/",
    "PYTHONUTF8",
    "PYTHONIOENCODING",
    "RESEARCH_EVIDENCE",
    "RESEARCH_NEEDED",
    "Pitfalls",
    "EMPTY_LIST_ABORT",
    "--min-files 10",
    "--max-mib 250",
    "--prune-remote",
    "--max-delete-pct 5",
  ]);
});
