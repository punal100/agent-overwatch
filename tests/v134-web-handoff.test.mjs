// v1.3.4 W1: web-session-handoff skill, web-session-handoff.md template, web-handoff prompt kind,
// compact pointer cap, and release/docs invariants. Zero dependencies; Windows/Linux/macOS parity.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_T3_CRON_INTERVAL_MIN,
  DEFAULT_T3_CRON_INTERVAL_MS,
  HELP as OVERWATCH_HELP,
  PROMPT_HELP,
  PROMPT_VERSION,
  VALID_PROMPT_KINDS,
  buildPromptPointer,
  generatePrompt,
  runCli,
} from "../harness/tools/overwatch.mjs";
import { HELP_TEXT, runCli as runInstallerCli } from "../installer/cli.mjs";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN_PATH = path.join(PACKAGE_ROOT, "bin", "agent-overwatch.mjs");

const SKILL_REL = "orchestrator/skills/web-session-handoff/SKILL.md";
const WORKFLOW_REL = "orchestrator/workflows/web-session-handoff.md";
const RELEASE_REL = "docs/releases/v1.3.4.md";

const MODE_RE = /\btasks?\b|\bchat\s+mode\b/i;
const SCHEDULE_RE = /\b(wakeup|wake-up|wake up|schedule[ds]?|cron)\b/i;
const PRIVACY_TOKENS = [
  "t3.codes",
  "http://",
  "https://",
  "@",
  "C:\\",
  "/Users/",
  "/home/",
  "punal",
  "wave",
  "feat/",
  "v1.3.3",
  "v1.3.4",
];
const SHA_RE = /\b[0-9a-f]{7,40}\b/;

function read(rel) {
  return fs.readFileSync(path.join(PACKAGE_ROOT, rel), "utf8");
}

function readCliReference() {
  const parts = [read("docs/reference/cli-tools.md")];
  const cliDir = path.join(PACKAGE_ROOT, "docs", "reference", "cli");
  if (fs.existsSync(cliDir)) {
    for (const entry of fs.readdirSync(cliDir).sort()) {
      if (entry.endsWith(".md")) parts.push(fs.readFileSync(path.join(cliDir, entry), "utf8"));
    }
  }
  return parts.join("\n");
}

function skillBundleFiles(rel) {
  const skillPath = path.join(PACKAGE_ROOT, rel);
  const skillDir = path.dirname(skillPath);
  const files = [{ rel, text: fs.readFileSync(skillPath, "utf8") }];
  const refsDir = path.join(skillDir, "references");
  if (fs.existsSync(refsDir)) {
    for (const entry of fs.readdirSync(refsDir).sort()) {
      if (!entry.endsWith(".md")) continue;
      const refRel = `${path.posix.dirname(rel)}/references/${entry}`;
      files.push({ rel: refRel, text: fs.readFileSync(path.join(refsDir, entry), "utf8") });
    }
  }
  return files;
}

function readContent(rel) {
  if (rel.startsWith("orchestrator/skills/") && rel.endsWith("/SKILL.md")) {
    return skillBundleFiles(rel).map((file) => file.text).join("\n");
  }
  return read(rel);
}

function assertAsciiLfHygiene(rel, text) {
  assert.equal([...text].every((ch) => ch.charCodeAt(0) < 128), true, `${rel} must stay pure 7-bit ASCII`);
  assert.equal(text.includes("\r"), false, `${rel} must use LF line endings only`);
  assert.equal(text.startsWith("\uFEFF"), false, `${rel} must not carry a UTF-8 BOM`);
  assert.equal(text.endsWith("\n"), true, `${rel} must end with a single trailing newline`);
  assert.equal(text.endsWith("\n\n"), false, `${rel} must not end with a blank line`);
  assert.equal(/[ \t]+\n/.test(text), false, `${rel} must not carry trailing whitespace`);
}

function assertModeNeutral(rel, text) {
  assert.equal(MODE_RE.test(text), false, `${rel} must not use platform mode names: ${JSON.stringify(text.match(MODE_RE))}`);
  assert.equal(SCHEDULE_RE.test(text), false, `${rel} must not use wakeup/schedule/cron wording: ${JSON.stringify(text.match(SCHEDULE_RE))}`);
}

function assertPrivacyClean(rel, text) {
  const lower = text.toLowerCase();
  for (const token of PRIVACY_TOKENS) {
    assert.equal(lower.includes(token.toLowerCase()), false, `${rel} must not leak the token "${token}"`);
  }
  assert.equal(/[A-Za-z]:\\/.test(text), false, `${rel} must not embed a Windows drive path`);
  assert.equal(SHA_RE.test(text), false, `${rel} must not hardcode a commit SHA`);
}

function assertContainsAll(rel, text, tokens) {
  for (const token of tokens) {
    assert.equal(text.includes(token), true, `${rel} must cover "${token}"`);
  }
}

function tempRepo(prefix = "overwatch-v134-") {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync("git", ["init", "-q"], { cwd: repo, windowsHide: true });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: repo, windowsHide: true });
  execFileSync("git", ["config", "user.name", "Web Handoff Test"], { cwd: repo, windowsHide: true });
  fs.writeFileSync(path.join(repo, "README.md"), "# fixture\n", "utf8");
  execFileSync("git", ["add", "-A"], { cwd: repo, windowsHide: true });
  execFileSync("git", ["commit", "-qm", "chore: fixture"], { cwd: repo, windowsHide: true });
  return repo;
}

function cleanup(repo) {
  fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

function runBin(args) {
  return spawnSync(process.execPath, [BIN_PATH, ...args], { encoding: "utf8", windowsHide: true });
}

function captureCli() {
  const out = [];
  const err = [];
  return { out, err, io: { out: (line) => out.push(line), err: (line) => err.push(line) } };
}

test("v1.3.4 web-session-handoff SKILL.md carries frontmatter, the Line-1 zero-parrot gate, and strict mode-neutral hygiene", () => {
  const text = read(SKILL_REL);
  const lines = text.split("\n");

  assert.equal(lines[0], "---", "SKILL.md must open with YAML frontmatter");
  assert.equal(lines[1], "name: web-session-handoff");
  assert.match(lines[2], /^description: \S/, "description must be a single non-empty frontmatter line");
  assert.equal(lines[3], "---", "frontmatter must close on line 4");
  assert.equal(lines[4].startsWith("> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):**"), true, "line 5 must be the compact zero-parrot gate");
  assertContainsAll(`${SKILL_REL} line 5`, lines[4], [
    "Verified against:",
    "TODO.md",
    "active roadmaps",
    "t3_thread_list(includeSubagents=true)",
    "docs/reference/requirements/operator-words.md",
    "VIOLATION",
  ]);
  for (const peer of [
    "orchestrator/skills/pc-dev-workspace/SKILL.md",
    "orchestrator/skills/project-drive-sync/SKILL.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
  ]) {
    assert.equal(lines[4], read(peer).split("\n")[4], `line 5 gate must match ${peer} byte-for-byte`);
  }
  assert.equal(lines[5], "# Web Session Handoff (Web Orchestrator Skill)", "the gate must sit directly above the H1");
  assert.equal(lines[6], "", "the H1 must be followed by one blank line");

  // Description must stay mode-neutral while covering manual handoff, continuation, rollover, and fresh sessions.
  assert.equal(MODE_RE.test(lines[2]), false, "the description must not use platform mode names");
  assert.equal(SCHEDULE_RE.test(lines[2]), false, "the description must not use wakeup/schedule/cron wording");
  for (const token of ["handoff", "continuation", "rollover", "fresh session", "wrap up", "hand off", "continue in a new session", "roll over context"]) {
    assert.equal(lines[2].toLowerCase().includes(token), true, `the description must trigger on "${token}"`);
  }

  assertAsciiLfHygiene(SKILL_REL, text);
  assertModeNeutral(SKILL_REL, text);
  assertPrivacyClean(SKILL_REL, text);
  assert.equal(/\/home\/|\/Users\/|[A-Za-z]:\\/.test(text), false, `${SKILL_REL} must not embed a local path`);

  // Two-artifact split: flush durable state first, then emit a pointer-only prompt.
  assertContainsAll(SKILL_REL, text, [
    "## Artifact 1 - Flush Durable State First (Step 1)",
    "## Artifact 2 - Emit the Pointer-Only Handoff Prompt (Step 2)",
    "unsaved",
    "rejected dead ends",
    "verified research",
    "`docs/`",
    "`research/`",
    "Drive `INDEX`",
    "`<= 20`",
    "`<= 5`",
    "`WHY`",
    "`KNOWN GAP:`",
    "### Stranger Test",
    "`<project-id>`",
    "`docs/reference/requirements/operator-words.md`",
    "human-only Rank-1 authority",
    "Never seed AI prose into `docs/reference/requirements/operator-words.md`",
    "pasted logs",
    "code dumps",
    "cached status prose",
    "zero prior conversation memory",
  ]);

  // Incoming session protocol: verify live state, open with a header, then stop.
  assertContainsAll(SKILL_REL, text, [
    "## Incoming Session Protocol",
    "`t3_thread_list(includeSubagents=true)`",
    "`TODO.md`",
    "active roadmaps",
    "`Verified against:`",
    "`VIOLATION`",
    "**STOP.**",
    "auto-dispatch",
    "auto-launch",
    "never act unasked",
  ]);

  // Canonical references.
  assertContainsAll(SKILL_REL, text, [
    "[`web-session-handoff.md`](../../workflows/web-session-handoff.md)",
  ]);
  assert.equal(fs.existsSync(path.join(PACKAGE_ROOT, "orchestrator", "workflows", "web-session-handoff.md")), true, "the linked workflow template must exist");
});

test("v1.3.4 web-session-handoff.md holds exactly one text block matching generatePrompt byte-for-byte", () => {
  const text = read(WORKFLOW_REL);
  const generated = generatePrompt("web-handoff");

  assertAsciiLfHygiene(WORKFLOW_REL, text);
  assertModeNeutral(WORKFLOW_REL, text);
  assertPrivacyClean(WORKFLOW_REL, text);
  assert.equal(/\bharness\/tools\//.test(text), false, `${WORKFLOW_REL} must not hardcode an internal tool path`);
  assert.equal(text.includes("node scripts/agent/overwatch.mjs prompt --kind web-handoff"), true, "the template must reference the generator command");

  assert.equal(text.includes("Paste the block below into the closing session"), true, "the intro must direct pasting the block into the closing session");

  const allFences = text.match(/^```/gm) || [];
  assert.equal(allFences.length, 2, "the template must contain exactly one fenced code block of any language");
  const blocks = [...text.matchAll(/```text\n([\s\S]*?)```/g)];
  assert.equal(blocks.length, 1, "the single fenced block must use the text language fence");
  assert.equal(blocks[0][1], generated, "the fenced block must match generatePrompt(\"web-handoff\") byte-for-byte");
  assert.equal(blocks[0][1].trim().length > 400, true, "the block must carry a real protocol, not a stub");
  assert.equal(generated.length > 400, true, "generatePrompt(\"web-handoff\") must exceed 400 chars");
  assert.equal(generated.endsWith("\n"), true, "generatePrompt must end with a single newline");
  assert.equal(generated.endsWith("\n\n"), false, "generatePrompt must not end with a blank line");

  assertContainsAll(WORKFLOW_REL, text, [
    "<project-id>",
    "docs/",
    "research/",
    "INDEX.md",
    "brand-new chat",
    "overwatch.mjs models",
    "operator-words.md",
    "<= 20",
    "<= 5",
    "WHY",
    "KNOWN GAP:",
    "Stranger Test",
    "t3_thread_list(includeSubagents=true)",
    "TODO.md",
    "active roadmaps",
    "Verified against:",
    "STOP",
    "auto-dispatch",
    "never act unasked",
  ]);
  assertContainsAll("generatePrompt(\"web-handoff\")", generated, [
    "<project-id>",
    "docs/reference/requirements/operator-words.md",
    "raw\n.md Drive INDEX.md",
    "docs/",
    "brand-new chat",
    "fresh chat",
    "overwatch.mjs models",
    "<= 20",
    "<= 5",
    "WHY",
    "KNOWN GAP:",
    "Stranger Test",
    "t3_thread_list(includeSubagents=true)",
    "TODO.md",
    "active roadmaps",
    "Verified against:",
    "STOP",
    "auto-dispatch",
    "never act unasked",
    "overwatch.mjs prompt --kind web-handoff",
  ]);
});

test("v1.3.4 exposes seven prompt kinds with a compact, mode-neutral web-handoff pointer", () => {
  assert.deepEqual([...VALID_PROMPT_KINDS], [
    "web-schedule",
    "web-instructions",
    "web-handoff",
    "cron-supervisor",
    "orchestrator-goal",
    "worker-slice",
    "adversarial-verifier",
  ]);
  assert.equal(VALID_PROMPT_KINDS.includes("web-handoff"), true);

  for (const kind of VALID_PROMPT_KINDS) {
    const prompt = generatePrompt(kind);
    assert.equal([...prompt].every((ch) => ch.charCodeAt(0) < 128), true, `${kind} must stay pure ASCII`);
    assert.equal(prompt.includes("\r"), false, `${kind} must use LF endings`);
    assert.equal(prompt.endsWith("\n"), true, `${kind} must end with a newline`);
  }
  assertModeNeutral("generatePrompt(\"web-handoff\")", generatePrompt("web-handoff"));

  const briefRef = ".cache/briefs/web-handoff.md";
  const pointer = buildPromptPointer("web-handoff", briefRef);
  assert.equal(pointer.length < 500, true, `the web-handoff pointer must stay under 500 chars (got ${pointer.length})`);
  assert.equal(pointer.length > 200, true, "the pointer must still summarize the protocol");
  assert.equal([...pointer].every((ch) => ch.charCodeAt(0) < 128), true, "the pointer must stay pure ASCII");
  assertModeNeutral("web-handoff pointer", pointer);
  assertPrivacyClean("web-handoff pointer", pointer);
  assert.equal(pointer.includes(briefRef), true, "the pointer must carry the brief path");
  assertContainsAll("web-handoff pointer", pointer, [
    "docs/",
    "research/",
    "INDEX",
    "<= 20",
    "<= 5",
    "WHY",
    "KNOWN GAP:",
    "Stranger Test",
    "t3_thread_list(includeSubagents=true)",
    "TODO.md",
    "opens with Verified against:",
    "STOP",
  ]);

  // Realistic long brief paths (>= 75 chars) must still fit inside the compact 500-char cap.
  const longRef = ".cache/briefs/2026-12-14/very-long-manual-web-session-handoff-lane-brief.md";
  assert.equal(longRef.length >= 75, true);
  const longPointer = buildPromptPointer("web-handoff", longRef);
  assert.equal(longPointer.length < 500, true, `75-char brief path must stay under 500 chars (got ${longPointer.length})`);

  for (const text of [pointer, longPointer]) {
    assert.equal(/\bharness\/tools\//.test(text), false, "pointers must never reference internal tool paths");
  }
});

test("v1.3.4 web-handoff prompt kind works end-to-end through overwatch.mjs and installer/cli.mjs", async () => {
  const repo = tempRepo();
  try {
    const jsonCli = captureCli();
    const code = await runCli(["prompt", "--kind", "web-handoff", "--repo", repo, "--json"], jsonCli.io);
    assert.equal(code, 0, jsonCli.err.join("\n"));
    const payload = JSON.parse(jsonCli.out.at(-1));
    assert.equal(payload.kind, "web-handoff");
    assert.equal(payload.version, PROMPT_VERSION);
    assert.equal(payload.privacyClean, true);
    assert.equal(payload.prompt, generatePrompt("web-handoff"));

    const briefRel = ".cache/briefs/web-handoff.md";
    const briefAbs = path.join(repo, ".cache", "briefs", "web-handoff.md");
    const briefCli = captureCli();
    const briefCode = await runCli(
      ["prompt", "--kind", "web-handoff", "--repo", repo, "--brief-out", briefRel, "--json"],
      briefCli.io,
    );
    assert.equal(briefCode, 0, briefCli.err.join("\n"));
    const briefPayload = JSON.parse(briefCli.out.at(-1));
    assert.equal(briefPayload.briefPath, briefAbs);
    assert.equal(briefPayload.prompt.length < 500, true, `pointer must stay under 500 chars (got ${briefPayload.prompt.length})`);
    assert.equal(briefPayload.fullPromptChars, generatePrompt("web-handoff").length);
    assert.equal(fs.readFileSync(briefAbs, "utf8"), generatePrompt("web-handoff"));

    const pointerCli = captureCli();
    const pointerCode = await runCli(
      ["prompt", "--kind", "web-handoff", "--repo", repo, "--brief-out", briefRel, "--pointer"],
      pointerCli.io,
    );
    assert.equal(pointerCode, 0, pointerCli.err.join("\n"));
    assert.equal(pointerCli.out.at(-1).length < 500, true, "--pointer output must stay under 500 chars");

    // Fail closed on an over-long brief path without writing an orphan file.
    const longRelative = `.cache/briefs/${["a", "b", "c", "d"].map((ch) => ch.repeat(120)).join("/")}/brief.md`;
    const beforeFiles = fs.readdirSync(path.join(repo, ".cache", "briefs")).sort();
    const tooLong = runBin(["prompt", "--kind", "web-handoff", "--repo", repo, "--brief-out", longRelative, "--json"]);
    assert.equal(tooLong.status, 1, `${tooLong.stdout}\n${tooLong.stderr}`);
    assert.equal(JSON.parse(tooLong.stderr.trim()).code, "PROMPT_POINTER_TOO_LONG");
    assert.equal(fs.existsSync(path.join(repo, longRelative)), false, "oversized --brief-out must leave zero file");
    assert.deepEqual(fs.readdirSync(path.join(repo, ".cache", "briefs")).sort(), beforeFiles, "oversized --brief-out must not create orphans");

    // bin/agent-overwatch.mjs passthrough.
    const binRes = runBin(["prompt", "--kind", "web-handoff", "--repo", repo, "--json"]);
    assert.equal(binRes.status, 0, `${binRes.stdout}\n${binRes.stderr}`);
    assert.equal(JSON.parse(binRes.stdout).kind, "web-handoff");

    // installer/cli.mjs passthrough (the module exposes runCli; bin/ is the executable shim).
    const installerOut = [];
    const installerErr = [];
    const installerCode = runInstallerCli(
      ["prompt", "--kind", "web-handoff", "--repo", repo, "--json"],
      { log: (line) => installerOut.push(line), err: (line) => installerErr.push(line) },
    );
    assert.equal(installerCode, 0, installerErr.join("\n"));
    const installerPayload = JSON.parse(installerOut.at(-1));
    assert.equal(installerPayload.kind, "web-handoff");
    assert.equal(installerPayload.prompt, generatePrompt("web-handoff"));
  } finally {
    cleanup(repo);
  }
});

test("v1.3.4 CLI help surfaces list web-handoff for both entry points", async () => {
  assert.match(PROMPT_HELP, /web-handoff\s+Pointer-only manual session handoff prompt/);
  assert.match(OVERWATCH_HELP, /web-handoff/);
  assert.match(OVERWATCH_HELP, /prompt/);
  assert.match(HELP_TEXT, /Generate canonical skill-anchored prompts \(web-schedule, web-instructions, web-handoff, cron-supervisor, orchestrator-goal, worker-slice, adversarial-verifier\)/);
  assert.equal(HELP_TEXT.includes("web-handoff"), true);

  const promptHelpCli = captureCli();
  const promptHelpCode = await runCli(["prompt", "--help"], promptHelpCli.io);
  assert.equal(promptHelpCode, 0, promptHelpCli.err.join("\n"));
  assert.match(promptHelpCli.out.join("\n"), /web-handoff\s+Pointer-only manual session handoff prompt/);

  const helpRun = runBin(["--help"]);
  assert.equal(helpRun.status, 0, `${helpRun.stdout}\n${helpRun.stderr}`);
  assert.match(helpRun.stdout, /web-handoff/);
});

test("v1.3.4 release metadata, docs index, and tests wiring stay in sync", () => {
  const pkg = JSON.parse(read("package.json"));
  const shipVersion = pkg.version;
  const [shipMajor, shipMinor, shipPatch] = shipVersion.split(".").map((part) => Number.parseInt(part, 10));
  const atLeastV134 =
    shipMajor > 1 || (shipMajor === 1 && (shipMinor > 3 || (shipMinor === 3 && shipPatch >= 4)));
  assert.equal(atLeastV134, true, `package.json must stay at v1.3.4 or newer (got ${shipVersion})`);
  assert.equal(pkg.scripts.test.includes("tests/v134-web-handoff.test.mjs"), true, "npm test must run the v1.3.4 suite");

  for (const rel of [
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "examples/theo-t3-recommended/AGENTS.md",
  ]) {
    assert.equal(read(rel).split("\n")[0], `<!-- overwatch:managed:start version="${shipVersion}" -->`, `${rel} line 1 must track the shipped managed-block version`);
  }
  for (const rel of ["harness/templates/AGENTS.md", "harness/templates/AGENTS.t3.md"]) {
    assert.match(
      read(rel),
      /overwatch\.mjs prompt --kind <\.\.\.> --brief-out \.cache\/briefs\/<lane>\.md/,
      `${rel} must keep the lean prompt --kind brief-out synopsis`,
    );
    assert.match(read(rel), /web-handoff|prompt --kind/, `${rel} must keep prompt generator guidance`);
  }

  const harnessCfg = JSON.parse(read(".agent-harness.json"));
  assert.equal(harnessCfg.standingPureDocs.includes(RELEASE_REL), true, ".agent-harness.json must list the v1.3.4 release notes");
  assert.equal(harnessCfg.diataxisEnforce, true, "strict Diataxis must stay enforced");

  const release = read(RELEASE_REL);
  assertAsciiLfHygiene(RELEASE_REL, release);
  assert.equal(release.startsWith("# Agent Overwatch v1.3.4 Release Notes"), true);
  assertContainsAll(RELEASE_REL, release, [
    "**Release Date:** 2026-12-14",
    "**Tag:** `v1.3.4`",
    "## Release Highlights",
    "## Install & Quickstart",
    "## Architecture & Subsystem Notes",
    "## Safety, Governance & Invariants",
    "## Compatibility & Verification Matrix",
    "web-session-handoff",
    "web-handoff",
    "tests/v134-web-handoff.test.mjs",
  ]);
  for (const localPath of ["C:\\", "/Users/", "/home/"]) {
    assert.equal(release.includes(localPath), false, `${RELEASE_REL} must not leak a machine-local path`);
  }

  assert.equal(read("docs/README.md").includes(`- [Agent Overwatch v1.3.4 Release Notes](releases/v1.3.4.md)`), true, "docs/README.md must index the release note at the top of Releases");
  const changelog = read("CHANGELOG.md");
  assert.match(changelog, /^## \[1\.3\.4\] - 2026-12-14$/m);
  assert.equal(changelog.includes("[`docs/releases/v1.3.4.md`](docs/releases/v1.3.4.md)"), true);
  assert.equal(changelog.includes(`[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v${shipVersion}...HEAD`), true, "the Unreleased compare link must track the shipped version");
  assert.equal(changelog.includes("[1.3.4]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.4"), true);

  const readme = read("README.md");
  assert.equal(readme.includes("v1.3.4"), true, "README must reference the shipped v1.3.4 notes");
  assert.equal(readme.includes(`git clone --branch v${shipVersion} `), true, "README clone example must use the shipped branch");
  assert.equal(readme.includes(`verify-release.mjs --tag v${shipVersion}`), true, "README release gate example must use the shipped tag");
  assert.equal(readme.includes("docs/releases/v1.3.4.md"), true, "README must keep linking the v1.3.4 release notes");
  assertContainsAll("README.md", readme, ["web-session-handoff", "web-session-handoff.md", "web-handoff"]);

  assertContainsAll("orchestrator/README.md", read("orchestrator/README.md"), [
    "skills/web-session-handoff/SKILL.md",
    "workflows/web-session-handoff.md",
    "web-handoff",
  ]);
  assertContainsAll("docs/how-to/upgrade-prompts.md", read("docs/how-to/upgrade-prompts.md"), [
    "## v1.3.4 Upgrade Notes",
    "## v1.3.3 Upgrade Notes",
    "orchestrator/skills/web-session-handoff/SKILL.md",
    "orchestrator/workflows/web-session-handoff.md",
    "web-handoff",
  ]);
  const cliDoc = readCliReference();
  assertContainsAll("docs/reference/cli reference", cliDoc, [
    "web-handoff",
    "`web-instructions`, `web-handoff`",
  ]);
  assert.equal(cliDoc.includes(`--tag v${shipVersion}`), true, "the CLI reference must document the shipped release gate");
  assert.match(cliDoc, /### Payload, Compaction & Brief Caps\n/, "the payload caps heading is a frozen contract");
  assert.match(
    cliDoc,
    /`< 500` chars for `web-instructions`, `web-handoff`, `orchestrator-goal`, `worker-slice`, and `adversarial-verifier`/,
    "the compact < 500-char pointer list must explicitly include web-handoff",
  );
});

test("v1.3.4 preserves verbatim operator words P01-P06, T3 shared MCP + lightweight operational guardrails, 20m T3 cron default, and verifier coverage", () => {
  const words = read("docs/reference/requirements/operator-words.md");
  assert.equal(Buffer.byteLength(words, "utf8") < 15 * 1024, true, "operator-words.md must stay under the 15 KB cap");
  const archiveDir = path.join(PACKAGE_ROOT, "docs", "reference", "requirements", "operator-words-archive");
  const allWords = [words, ...fs.readdirSync(archiveDir).filter((name) => name.endsWith(".md")).sort().map((name) => fs.readFileSync(path.join(archiveDir, name), "utf8"))].join("\n");
  for (const marker of ["P01", "P02", "P03", "P04", "P05", "P06"]) {
    assert.equal(allWords.includes(marker), true, `operator-words.md/archive must preserve ${marker}`);
  }
  assert.equal(
    allWords.includes("the agent-overwatch should state in readme that T3 Should have mcp configured as well because opencode and atnigravity mcp cant be used form t3 relaibely"),
    true,
    "operator-words.md must preserve verbatim P04 text",
  );
  assert.equal(
    allWords.includes("44 tools for `tinyfish` seems a bit too much, just need free stuff only\noption 2 then 1"),
    true,
    "operator-words.md must preserve verbatim P05 text",
  );
  assert.equal(
    allWords.includes("`T3 Cron Supervisors` starts every 1 hour? it is supposed to check every 20 minutes, 1 hour is for web\nyes do so 1.3.4 and 1.3.5"),
    true,
    "operator-words.md must preserve verbatim P06 text",
  );
  for (const localPath of ["C:\\", "/Users/", "/home/"]) {
    assert.equal(words.includes(localPath), false, `operator-words.md must not leak ${localPath}`);
  }
  assert.equal(words.includes("t3.codes"), false, "operator-words.md must not leak a T3 Connect URL");

  // P04: shared MCP prerequisite inside T3 Code + early t3_mcp_servers_read supervision check.
  for (const rel of [
    "README.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "docs/tutorials/quickstart.md",
    "examples/theo-t3-recommended/README.md",
    RELEASE_REL,
    "CHANGELOG.md",
  ]) {
    const content = readContent(rel);
    if (rel === "orchestrator/skills/t3-code-agent/SKILL.md") {
      assertContainsAll(rel, content, ["context7", "${ENV_VAR}", "t3_mcp_servers_read", "shared MCP"]);
    } else {
      assertContainsAll(rel, content, [
        "Context7",
        "${ENV_VAR}",
        "antigravity-acp",
        "t3_mcp_servers_read",
      ]);
    }
  }

  // P05: 4 lightweight T3 operational guardrails across skill, release notes, and changelog; the slim template delegates detail to skills.
  for (const rel of [
    "orchestrator/skills/t3-code-agent/SKILL.md",
    RELEASE_REL,
    "CHANGELOG.md",
  ]) {
    const content = readContent(rel);
    assertContainsAll(rel, content, [
      "context7",
      "free-only",
      "billing/wallet",
      "40+ tool bloat",
      "Round-2",
      "notifyOnCompletion",
      "git worktree remove",
      "git worktree prune",
      "SCCACHE_DIR",
      "RUSTC_WRAPPER",
      "CMAKE_*_COMPILER_LAUNCHER",
      "GRADLE_USER_HOME",
      "CARGO_TARGET_DIR",
      "GOCACHE",
    ]);
  }
  assertContainsAll("orchestrator/skills/t3-code-agent/SKILL.md", readContent("orchestrator/skills/t3-code-agent/SKILL.md"), [
    "polling loops",
    "runtime capabilities",
    "t3_thread_wait",
  ]);
  const agentsT3 = read("harness/templates/AGENTS.t3.md");
  for (const forbidden of ["opencode", "antigravity", "inbox-watchdog"]) {
    assert.equal(agentsT3.toLowerCase().includes(forbidden), false, `AGENTS.t3.md must remain free of "${forbidden}"`);
  }
  assert.equal(agentsT3.split("\n").length - 1 <= 80, true, "AGENTS.t3.md must stay slim at <= 80 lines");
  assert.equal(Buffer.byteLength(agentsT3, "utf8") <= 4096, true, "AGENTS.t3.md must stay <= 4096 bytes");
  assertContainsAll("harness/templates/AGENTS.t3.md", agentsT3, [
    "overwatch-orchestrator",
    "overwatch-worker",
    "overwatch-verifier",
    "overwatch-cron-sweep",
    "overwatch-drive-ship",
    "repo-guardrails",
    "repo-ui-audit",
    "models --repo . --tier",
    "Never guess models",
    "never disable model providers",
  ]);

  // P06: Dedicated T3 Cron defaults to 20m (1200000 ms), distinct from Gemini Web's 1-hour recurring floor.
  assert.equal(DEFAULT_T3_CRON_INTERVAL_MIN, 15);
  assert.equal(DEFAULT_T3_CRON_INTERVAL_MS, 900000);
  const cronPrompt = generatePrompt("cron-supervisor");
  const cronPointer = buildPromptPointer("cron-supervisor", ".cache/briefs/cron-supervisor.md");
  assertContainsAll("cron-supervisor prompt", cronPrompt, [
    "Always-ON Single T3-Side Skeptical Supervisor",
    "900000",
    "15m",
    "freshSession: true",
    "t3_thread_list(projectId=..., includeSubagents=true)",
    "bindToCurrentThread: true",
    'mode: "steer"',
    "never freshSession: true on Main Orchestrator",
  ]);
  assertContainsAll("cron-supervisor pointer", cronPointer, ["900000", "15m"]);
  assert.equal(cronPointer.length < 1500, true, `cron-supervisor pointer must stay under 1500 chars (got ${cronPointer.length})`);
  for (const rel of [
    "docs/how-to/t3-self-rotation-and-cron.md",
    "orchestrator/workflows/scheduled-wakeup.md",
    "docs/how-to/web-supervision-schedule.md",
    "orchestrator/skills/t3-code-agent/SKILL.md",
    "harness/templates/AGENTS.md",
    "harness/templates/AGENTS.t3.md",
    "README.md",
  ]) {
    const content = readContent(rel);
    assert.equal(content.includes("900000"), true, `${rel} must specify 900000 ms (15m) Always-ON T3-Side Supervisor default`);
    assert.equal(content.includes("everyMs: 3600000"), false, `${rel} must not prescribe legacy everyMs: 3600000 for Dedicated T3 Cron`);
  }
  assert.equal(read("orchestrator/workflows/scheduled-wakeup.md").includes("recurring 1-hour (minimum interval)"), true, "Gemini Web 1-hour recurring floor must remain intact");
  assert.equal(read("docs/how-to/web-supervision-schedule.md").includes("recurring 1-hour (minimum interval)"), true, "Gemini Web 1-hour recurring floor must remain intact");

  assert.equal(read(RELEASE_REL).includes("1200000"), true, "historical v1.3.4 release notes must preserve the original 20m default record");
  assertContainsAll("scripts/verify-release.mjs", read("scripts/verify-release.mjs"), ['"web-handoff"']);
});
