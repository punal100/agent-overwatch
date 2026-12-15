import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  auditDiataxis,
  auditDocs,
  auditHardcodedValues,
  auditRequirementBlocks,
  detectLineEncodingCorruption,
} from "../harness/tools/audit-guard.mjs";
import {
  DEFAULT_HARNESS_CONFIG,
  HarnessConfigError,
  inspectManagedBlock,
  loadHarnessConfig,
  normalizeLf,
  reconcileManagedBlock,
  stripInlineCodeSpans,
  validateHarnessConfig,
} from "../harness/tools/harness-config.mjs";
import {
  doctorOverwatch,
  formatDoctorOverwatch,
  initRepo,
  runAuditSubprocess,
  runPromptSubprocess,
  runSessionRecordSubprocess,
  runVerifySubprocess,
} from "../installer/install.mjs";
import { HELP_TEXT, runCli } from "../installer/cli.mjs";
import {
  cleanupTrackedProbes,
  isKillableChildProcess,
  runAudit,
  runDoctor,
  runExecFileAsync,
  runVerify,
} from "../harness/tools/overwatch.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const BIN_PATH = path.join(REPO_ROOT, "bin", "agent-overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function makeRepo(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(root, rel, text) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text, "utf8");
  return full;
}

function writeConfig(root, value) {
  return writeFile(root, ".agent-harness.json", typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`);
}

function thresholdNumbers(result) {
  return result.findings
    .filter((finding) => finding.kind === "magic-threshold")
    .map((finding) => Number((finding.detail.match(/\((\d+)\)/) || [])[1]))
    .filter((value) => Number.isFinite(value));
}

function runCliCapture(argv) {
  const lines = [];
  const code = runCli(argv, { log: (line) => lines.push(line), err: (line) => lines.push(line) });
  return { code, lines, text: lines.join("\n") };
}

test("P1-3 hardcodeAudit: postfix division, export default regex, nested templates, JSX expressions, and comment-only allow markers", () => {
  const repo = makeRepo("overwatch-v133-hardcode-");
  try {
    writeFile(repo, "src/postfix.mjs", [
      "export function drift(i, a, b) {",
      "  const r = i++ / 2; if (a > 12000) { return a / b; }",
      "  const s = i-- / 2; if (b > 13000) { return b / a; }",
      "  return r + s;",
      "}",
      "",
    ].join("\n"));
    const postfix = auditHardcodedValues(repo, { files: ["src/postfix.mjs"] });
    const postfixNumbers = thresholdNumbers(postfix);
    assert.ok(postfixNumbers.includes(12000), "a++ / b must divide instead of opening a regex literal");
    assert.ok(postfixNumbers.includes(13000), "a-- / 2 must divide instead of opening a regex literal");

    writeFile(repo, "src/default-export.mjs", [
      "export default /[/*]/;",
      "if (limit > 20000) { hit(); }",
      "",
    ].join("\n"));
    assert.ok(
      thresholdNumbers(auditHardcodedValues(repo, { files: ["src/default-export.mjs"] })).includes(20000),
      "export default /[/*]/ must parse as a regex literal and never open a block comment",
    );

    writeFile(repo, "src/nested-template.mjs", [
      "const label = `outer ${ `inner /* not a comment",
      "tail` } done`;",
      "const quoted = `a ${ fn(\"x`y\") } /* literal */`;",
      "const regexed = `b ${ value(/`/) } tail /* literal`;",
      "if (depth > 15500) { go(); }",
      "",
    ].join("\n"));
    assert.ok(
      thresholdNumbers(auditHardcodedValues(repo, { files: ["src/nested-template.mjs"] })).includes(15500),
      "nested template frames inside ${ ... } must never desync block-comment state",
    );

    writeFile(repo, "src/allow.mjs", [
      "const marker = \"hardcode-allow\"; if (x > 99999) { y(); }",
      "my_hardcode-allow = 1; if (z > 88888) { w(); }",
      "// hardcode-allow-list is not a waiver",
      "if (q > 77777) { r(); } // hardcode-allow: documented synthetic fixture",
      "/* hardcode-allow */ if (q > 66666) { s(); }",
      "",
    ].join("\n"));
    const allowResult = auditHardcodedValues(repo, { files: ["src/allow.mjs"] });
    const allowNumbers = thresholdNumbers(allowResult);
    assert.ok(allowNumbers.includes(99999), "hardcode-allow inside a string literal must not waive a finding");
    assert.ok(allowNumbers.includes(88888), "my_hardcode-allow identifier must not waive a finding");
    assert.ok(allowNumbers.includes(77777) === false, "a same-line comment hardcode-allow must waive the finding");
    assert.ok(allowNumbers.includes(66666) === false, "a same-line block comment hardcode-allow must waive the finding");

    writeFile(repo, "src/component.tsx", [
      "export function Widget(n) { return <Comp limit={n > 12345} />; }",
      "export function Guard(b, c) { if (b <c && c> 5000) { return 1; } return 0; }",
      "export function Attr(n) { return <Panel data-x=\"a > b\" size={n > 4321} />; }",
      "export function Children(items) { return <div>{items.map((i) => i.size > 2222)}</div>; }",
      "",
    ].join("\n"));
    const jsxNumbers = thresholdNumbers(auditHardcodedValues(repo, { files: ["src/component.tsx"] }));
    for (const expected of [12345, 5000, 4321, 2222]) {
      assert.ok(jsxNumbers.includes(expected), `JSX/comparison audit must still expose ${expected}: ${JSON.stringify(jsxNumbers)}`);
    }

    writeFile(repo, "src/clean.tsx", [
      "export function Plain() { return <span>2026</span>; }",
      "export function Frag() { return <>2026</>; }",
      "",
    ].join("\n"));
    assert.deepEqual(
      thresholdNumbers(auditHardcodedValues(repo, { files: ["src/clean.tsx"] })),
      [],
      "plain JSX tags and fragments must not invent hardcode findings",
    );

    // V3 P1-B: nested JSX inside an attribute expression must be stripped recursively.
    writeFile(repo, "src/nested.tsx", [
      "export const Icon = () => <Comp icon={<span>2026</span>} />;",
      "export const Limit = (n) => <Comp icon={<Inner limit={n > 12345} />} />;",
      "",
    ].join("\n"));
    const nestedNumbers = thresholdNumbers(auditHardcodedValues(repo, { files: ["src/nested.tsx"] }));
    assert.equal(nestedNumbers.includes(2026), false, "nested JSX tag text inside { ... } must not masquerade as a comparison");
    assert.ok(nestedNumbers.includes(12345), "nested JSX expression inside { ... } must still expose its magic threshold");

    // V3 P2-1: member-access `default`, postfix `<ident` ternaries, and `</regex/` closing tags.
    writeFile(repo, "src/regex-edges.mjs", [
      "const ratio = obj.default / 2; if (a > 12000) { x = a / b; }",
      "",
    ].join("\n"));
    assert.ok(
      thresholdNumbers(auditHardcodedValues(repo, { files: ["src/regex-edges.mjs"] })).includes(12000),
      "obj.default / 2 is member-access division, not a regex literal",
    );
    writeFile(repo, "src/tsx-edges.tsx", [
      "export function Postfix(a, b, c) { return a++ <b ? c > 5000 : 0; }",
      "export function Closing(a, c) { return a </foo/.source.length && c > 54321; }",
      "",
    ].join("\n"));
    const tsxEdgeNumbers = thresholdNumbers(auditHardcodedValues(repo, { files: ["src/tsx-edges.tsx"] }));
    assert.ok(tsxEdgeNumbers.includes(5000), "a++ <b ? c > 5000 must keep the 5000 comparison auditable");
    assert.ok(tsxEdgeNumbers.includes(54321), "a </foo/.source.length && c > 54321 must not be treated as a closing JSX tag");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("P1-4 managed block: multi-backtick code spans and mixed LF + CR CR LF / CR CR CR LF stay idempotent", () => {
  assert.equal(stripInlineCodeSpans("``a `<!-- overwatch:managed:start -->` b`` tail"), " tail");
  assert.equal(stripInlineCodeSpans("```x `` y``` z"), " z");
  assert.equal(stripInlineCodeSpans("single `a` and double ``b ` c`` end"), "single  and double  end");
  assert.equal(stripInlineCodeSpans("unclosed `` marker"), "unclosed `` marker");

  assert.equal(normalizeLf("a\r\r\nb\r\r\r\nc\r\n"), "a\nb\nc\n");
  assert.equal(normalizeLf("a\nb\n"), "a\nb\n");

  const block = [
    "<!-- overwatch:managed:start version=\"1.3.3\" -->",
    "# Managed",
    "updated body",
    "<!-- overwatch:managed:end -->",
  ].join("\n");

  for (const eol of ["\r\n", "\n", "\r\r\n", "\r\r\r\n"]) {
    const text = ["# Repo", "- keep me", "", ...block.split("\n"), "", "tail", ""].join(eol);
    const first = reconcileManagedBlock(text, block);
    const second = reconcileManagedBlock(first.content, block);
    assert.equal(second.status, "unchanged", `eol=${JSON.stringify(eol)}: second pass must be unchanged`);
    assert.equal(second.content, first.content, `eol=${JSON.stringify(eol)}: reconcile must be strictly idempotent`);
    assert.equal(first.content.replace(/\r\n/g, "").includes("\r"), false, `eol=${JSON.stringify(eol)}: no lone CR may survive`);
    assert.equal(first.content.includes("- keep me"), true, `eol=${JSON.stringify(eol)}: user content must be preserved`);
    assert.equal(first.content.includes("updated body"), true, `eol=${JSON.stringify(eol)}: canonical block must be written`);
  }

  const spanned = [
    "# Doc",
    "",
    "``use `<!-- overwatch:managed:start -->` verbatim``",
    "",
  ].join("\n");
  const info = inspectManagedBlock(spanned);
  assert.equal(info.hasStart, false, "a double-backtick span must not open a managed block");
  assert.equal(info.malformed, false, "a double-backtick span must not look malformed");
  const injected = reconcileManagedBlock(spanned, block, { injectIfMissing: true });
  assert.equal(injected.status, "injected", "double-backtick docs must inject a fresh managed block instead of failing malformed");
  assert.equal(injected.content.includes(block), true);

  // V3 P2-4: all three EOL shapes mixed inside the SAME document must stay strictly idempotent.
  const mixedEols = ["\n", "\r\r\n", "\r\r\r\n"];
  const mixedLines = ["# Repo", "- keep alpha", "", ...block.split("\n"), "", "- keep beta", ""];
  const mixedText = mixedLines.map((line, index) => `${line}${mixedEols[index % mixedEols.length]}`).join("");
  assert.ok(mixedText.includes("\n") && mixedText.includes("\r\r\n") && mixedText.includes("\r\r\r\n"), "fixture must mix all three EOL shapes");
  const mixedFirst = reconcileManagedBlock(mixedText, block);
  const mixedSecond = reconcileManagedBlock(mixedFirst.content, block);
  assert.equal(mixedSecond.status, "unchanged", "mixed-EOL document: second reconcile pass must be unchanged");
  assert.equal(mixedSecond.content, mixedFirst.content, "mixed-EOL document: reconcile must be strictly idempotent");
  assert.equal(mixedFirst.content.replace(/\r\n/g, "").includes("\r"), false, "mixed-EOL document: no lone CR may survive");
  assert.equal(mixedFirst.content.includes("- keep alpha"), true);
  assert.equal(mixedFirst.content.includes("- keep beta"), true);
  assert.equal(mixedFirst.content.includes("updated body"), true);
});

test("P1-8 inline code spans: double and multi backtick spans never produce false link, prose, or encoding findings", () => {
  assert.equal(stripInlineCodeSpans("`` use `code` and [broken](missing.md) ``"), "");
  assert.equal(detectLineEncodingCorruption("Subagents: ``2?4 parallel`` scouts"), null);
  assert.equal(detectLineEncodingCorruption("See ``use `code` and [broken](missing.md)`` verbatim"), null);
  assert.ok(detectLineEncodingCorruption("Subagents: 2?4 parallel scouts"), "real '?' corruption outside code spans must still fail");
  assert.ok(detectLineEncodingCorruption("Range 2?4 outside code"), "real numeric range corruption must still fail");

  const repo = makeRepo("overwatch-v133-inline-");
  try {
    for (const dir of ["tutorials", "how-to", "reference", "explanation"]) {
      fs.mkdirSync(path.join(repo, "docs", dir), { recursive: true });
    }
    writeFile(repo, "docs/tutorials/start.md", "# Start\n\n1. First step\n2. Second step\n");
    writeFile(repo, "docs/how-to/operate.md", "# Operate\n\n- Run verify\n- Read the output\n");
    writeFile(repo, "docs/reference/api.md", [
      "# API",
      "",
      "`` this note says \"in this tutorial\" and [broken](missing-span.md) ``",
      "",
    ].join("\n"));
    writeFile(repo, "docs/reference/real.md", [
      "# Real",
      "",
      "[broken](missing-real.md)",
      "",
    ].join("\n"));
    writeFile(repo, "docs/explanation/design.md", [
      "# Design",
      "",
      "The audit exists so reviewers can see requirement drift before release.",
      "Every finding keeps the requirement block visible instead of silently passing.",
      "Advisory defaults keep first-run noise low while strict mode fails closed for releases.",
      "",
    ].join("\n"));
    writeFile(repo, "docs/README.md", [
      "# Docs",
      "",
      "- [Start](tutorials/start.md)",
      "- [Operate](how-to/operate.md)",
      "- [API](reference/api.md)",
      "- [Real](reference/real.md)",
      "- [Design](explanation/design.md)",
      "",
    ].join("\n"));

    const docs = auditDocs(repo, { checkDiataxis: false });
    assert.equal(docs.brokenLinks.some((link) => link.includes("missing-span.md")), false, "code-span link must be stripped");
    assert.equal(docs.brokenLinks.some((link) => link.includes("missing-real.md")), true, "real broken link must still be reported");

    const diataxis = auditDiataxis(repo);
    assert.equal(diataxis.errors.some((err) => /mixes tutorial prose/i.test(err)), false, "code-span prose must be stripped before reference lint");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("auditRequirementBlocks detects status labels, skips code and negative assertions, and honors enabled/failOnFindings/strict", () => {
  const repo = makeRepo("overwatch-v133-requirements-");
  try {
    writeFile(repo, "docs/progress/TODO.md", [
      "# TODO",
      "",
      "| Requirement | Status |",
      "| --- | --- |",
      "| Auth flow | BLOCKED |",
      "- [PARTIAL] telemetry",
      "Status: DEFERRED",
      "**STUB** placeholder",
      "TODO: SUBSTITUTED proxy",
      "BLOCKED: awaiting operator sign-off",
      "",
      "No deferred requirements remain.",
      "zero stubs are allowed",
      "0 Blocked items",
      "anti-substitution guard is active",
      "",
      "```",
      "| ignored | BLOCKED |",
      "```",
      "",
      "Inline `| BLOCKED |` span stays clean",
      "PARTIAL prose without a label stays clean",
      "",
    ].join("\n"));
    writeFile(repo, "docs/reference/requirements/operator-words.md", "# Operator words\n\n| x | BLOCKED |\n");
    writeFile(repo, "docs/reference/requirements/operator-words-archive.md", "| x | BLOCKED |\n");
    writeFile(repo, "docs/reference/requirements/archive/operator-words-archive/old.md", "| x | BLOCKED |\n");
    writeFile(repo, "docs/reference/requirements/notes.md", "- [PARTIAL] nested note\n");

    const cfg = {
      requirementBlockAudit: {
        enabled: true,
        failOnFindings: false,
        scanPaths: ["docs/reference/requirements", "docs/progress/TODO.md", "docs/does-not-exist"],
        markers: ["BLOCKED", "PARTIAL", "STUB", "DEFERRED", "SUBSTITUTED"],
      },
    };
    const result = auditRequirementBlocks(repo, { cfg });
    assert.equal(result.enabled, true);
    assert.equal(result.failOnFindings, false);
    assert.equal(result.ok, true, "advisory findings must not fail by default");
    assert.equal(typeof result.durationMs, "number");
    assert.deepEqual(Object.keys(result).sort(), ["durationMs", "enabled", "failOnFindings", "filesScanned", "findings", "ok"]);
    assert.equal(result.filesScanned, 2, "operator-words.md and archive shards must be skipped");
    const markersFound = new Set(result.findings.map((finding) => finding.marker));
    for (const marker of ["BLOCKED", "PARTIAL", "STUB", "DEFERRED", "SUBSTITUTED"]) {
      assert.ok(markersFound.has(marker), `marker ${marker} must be detected`);
    }
    const snippets = result.findings.map((finding) => finding.snippet).join("\n");
    assert.equal(/0 Blocked|zero stubs|No deferred|anti-substitution/.test(snippets), false, "negative assertions must never be findings");
    assert.equal(result.findings.some((finding) => finding.file.endsWith("operator-words.md")), false);
    for (const finding of result.findings) {
      assert.equal(typeof finding.file, "string");
      assert.equal(typeof finding.line, "number");
      assert.equal(finding.file.includes("\\"), false, "finding paths must be POSIX-style");
    }

    const strict = auditRequirementBlocks(repo, { cfg, strict: true });
    assert.equal(strict.ok, false, "strict:true must promote advisory findings to failing");

    const failing = auditRequirementBlocks(repo, {
      cfg: { requirementBlockAudit: { ...cfg.requirementBlockAudit, failOnFindings: true } },
    });
    assert.equal(failing.ok, false, "failOnFindings:true must fail on findings");

    const disabled = auditRequirementBlocks(repo, {
      cfg: { requirementBlockAudit: { ...cfg.requirementBlockAudit, enabled: false } },
    });
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.ok, true);
    assert.equal(disabled.findings.length, 0);
    assert.equal(disabled.filesScanned, 0);

    const clean = makeRepo("overwatch-v133-requirements-clean-");
    try {
      writeFile(clean, "docs/progress/TODO.md", "# TODO\n\nAll requirements verified with zero blockers.\n");
      const cleanResult = auditRequirementBlocks(clean, { cfg });
      assert.equal(cleanResult.findings.length, 0);
      assert.equal(cleanResult.ok, true);
    } finally {
      fs.rmSync(clean, RM_OPTS);
    }

    const missingOnly = auditRequirementBlocks(repo, {
      cfg: { requirementBlockAudit: { ...cfg.requirementBlockAudit, scanPaths: ["docs/not-there"] } },
    });
    assert.equal(missingOnly.filesScanned, 0, "missing scan paths must be skipped gracefully");

    // V3 P1-A: `__MARKER__` emphasis labels must match while single-underscore identifier joins stay clean.
    writeFile(repo, "docs/progress/emphasis.md", [
      "# Emphasis",
      "__BLOCKED__ item",
      "Status: __STUB__",
      "__SUBSTITUTED__ backend",
      "my_blocked_var stays clean",
      "my_stub_value stays clean",
      "prefix_substituted_suffix stays clean",
      "__blocked_lower__ stays clean",
      "**Status:** BLOCKED",
      "**Status**: PARTIAL",
      "__Status:__ STUB",
      "__Status__: DEFERRED",
      "",
    ].join("\n"));
    const emphasis = auditRequirementBlocks(repo, {
      cfg: { requirementBlockAudit: { ...cfg.requirementBlockAudit, scanPaths: ["docs/progress/emphasis.md"] } },
    });
    const emphasisByLine = new Map(emphasis.findings.map((finding) => [finding.line, finding.marker]));
    assert.equal(emphasisByLine.get(2), "BLOCKED", "__BLOCKED__ must be detected as a status label");
    assert.equal(emphasisByLine.get(3), "STUB", "Status: __STUB__ must be detected as a status label");
    assert.equal(emphasisByLine.get(4), "SUBSTITUTED", "__SUBSTITUTED__ must be detected as a status label");
    assert.equal(emphasisByLine.get(9), "BLOCKED", "**Status:** BLOCKED must be detected as a status label");
    assert.equal(emphasisByLine.get(10), "PARTIAL", "**Status**: PARTIAL must be detected as a status label");
    assert.equal(emphasisByLine.get(11), "STUB", "__Status:__ STUB must be detected as a status label");
    assert.equal(emphasisByLine.get(12), "DEFERRED", "__Status__: DEFERRED must be detected as a status label");
    for (const cleanLine of [5, 6, 7, 8]) {
      assert.equal(emphasisByLine.has(cleanLine), false, `single-underscore identifier join on line ${cleanLine} must not match`);
    }

    // V3 P2-2: skipped verbatim operator directories stay skipped even when named directly in scanPaths.
    writeFile(repo, "docs/reference/requirements/operator-words-archive/shared.md", "| x | BLOCKED |\n");
    const directSkipped = auditRequirementBlocks(repo, {
      cfg: {
        requirementBlockAudit: {
          ...cfg.requirementBlockAudit,
          scanPaths: ["docs/reference/requirements/operator-words-archive", "docs/reference/requirements/operator-words.md"],
        },
      },
    });
    assert.equal(directSkipped.filesScanned, 0, "directly named operator-words.md / operator-words-archive must stay skipped");
    assert.equal(directSkipped.findings.length, 0);

    // V3 P2-2: a symlinked/junction scan path is skipped via lstat instead of being traversed.
    const linkedRepo = makeRepo("overwatch-v133-requirements-link-");
    try {
      writeFile(linkedRepo, "docs/outside/real.md", "| x | BLOCKED |\n");
      writeFile(linkedRepo, "docs/safe.md", "# Safe\n");
      const linkPath = path.join(linkedRepo, "docs", "linked-parent");
      let linkCreated = false;
      try {
        fs.symlinkSync(path.join(linkedRepo, "docs", "outside"), linkPath, process.platform === "win32" ? "junction" : "dir");
        linkCreated = true;
      } catch {}
      try {
        if (linkCreated) {
          const linkedResult = auditRequirementBlocks(linkedRepo, {
            cfg: {
              requirementBlockAudit: {
                ...cfg.requirementBlockAudit,
                scanPaths: ["docs/linked-parent", "docs/safe.md"],
              },
            },
          });
          assert.equal(linkedResult.filesScanned, 1, "symlinked/junction scan paths must be skipped");
          assert.equal(linkedResult.findings.length, 0);
        }
      } finally {
        if (linkCreated) {
          try { fs.unlinkSync(linkPath); } catch {}
        }
      }
    } finally {
      fs.rmSync(linkedRepo, RM_OPTS);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.3 config keys: locked defaults, fail-closed validation, deep merge, example and docs parity", () => {
  assert.equal(DEFAULT_HARNESS_CONFIG.sessionRotationMaxItems, 800);
  assert.equal(DEFAULT_HARNESS_CONFIG.sessionRotationMaxRuns, 30);
  assert.equal(DEFAULT_HARNESS_CONFIG.workerStallWarnMin, 25);
  assert.equal(DEFAULT_HARNESS_CONFIG.researchStaleWarnMin, 90);
  assert.equal(DEFAULT_HARNESS_CONFIG.minParallelWorkers, 2);
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.requirementBlockAudit, {
    enabled: true,
    failOnFindings: false,
    scanPaths: ["docs/reference/requirements", "docs/progress/TODO.md"],
    markers: ["BLOCKED", "PARTIAL", "STUB", "DEFERRED", "SUBSTITUTED"],
  });

  validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));

  const invalidCases = [
    [{ sessionRotationMaxItems: 0 }, /sessionRotationMaxItems/],
    [{ sessionRotationMaxItems: 1.5 }, /sessionRotationMaxItems/],
    [{ sessionRotationMaxRuns: 0 }, /sessionRotationMaxRuns/],
    [{ workerStallWarnMin: 0 }, /workerStallWarnMin/],
    [{ researchStaleWarnMin: -5 }, /researchStaleWarnMin/],
    [{ minParallelWorkers: -1 }, /minParallelWorkers/],
    [{ minParallelWorkers: 2.5 }, /minParallelWorkers/],
    [{ requirementBlockAudit: null }, /requirementBlockAudit/],
    [{ requirementBlockAudit: { enabled: "yes", failOnFindings: false, scanPaths: [], markers: ["STUB"] } }, /enabled/],
    [{ requirementBlockAudit: { enabled: true, failOnFindings: false, scanPaths: [], markers: [] } }, /markers/],
    [{ requirementBlockAudit: { enabled: true, failOnFindings: false, scanPaths: "docs", markers: ["STUB"] } }, /scanPaths/],
  ];
  for (const [patch, pattern] of invalidCases) {
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), ...patch }),
      (err) => err instanceof HarnessConfigError && pattern.test(err.message),
      `config patch ${JSON.stringify(patch)} must fail closed`,
    );
  }

  const repo = makeRepo("overwatch-v133-config-");
  try {
    writeConfig(repo, {
      requirementBlockAudit: { markers: ["BLOCKED"] },
      sessionRotationMaxItems: 1200,
      minParallelWorkers: 0,
    });
    const merged = loadHarnessConfig(repo);
    assert.equal(merged.sessionRotationMaxItems, 1200);
    assert.equal(merged.minParallelWorkers, 0);
    assert.equal(merged.requirementBlockAudit.enabled, true, "deep merge must keep default enabled");
    assert.equal(merged.requirementBlockAudit.failOnFindings, false);
    assert.deepEqual(merged.requirementBlockAudit.scanPaths, ["docs/reference/requirements", "docs/progress/TODO.md"]);
    assert.deepEqual(merged.requirementBlockAudit.markers, ["BLOCKED"]);

    writeConfig(repo, { requirementBlockAudit: { enabled: true, failOnFindings: true, scanPaths: [], markers: [] } });
    assert.throws(() => loadHarnessConfig(repo), (err) => err instanceof HarnessConfigError);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }

  const example = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", ".agent-harness.example.json"), "utf8"));
  for (const key of ["sessionRotationMaxItems", "sessionRotationMaxRuns", "workerStallWarnMin", "researchStaleWarnMin", "minParallelWorkers", "requirementBlockAudit"]) {
    assert.equal(Object.prototype.hasOwnProperty.call(example, key), true, `example config must document "${key}"`);
    assert.notEqual(example[key], undefined);
  }
  assert.deepEqual(example.requirementBlockAudit, DEFAULT_HARNESS_CONFIG.requirementBlockAudit);

  const cfgDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "reference", "configuration.md"), "utf8");
  for (const key of Object.keys(DEFAULT_HARNESS_CONFIG)) {
    assert.ok(cfgDoc.includes(`\`${key}\``), `docs/reference/configuration.md must document "${key}" with backticks`);
  }
  assert.equal(cfgDoc.includes("C:\\"), false, "configuration reference must not embed local machine paths");
  assert.equal(/\/home\/[a-z]/i.test(cfgDoc), false, "configuration reference must not embed local POSIX paths");
});

test("CLI verify/audit exit code 2 + refusal diagnostics and failing check output snippets", () => {
  const repo = makeRepo("overwatch-v133-cli-refused-");
  try {
    writeConfig(repo, "{ invalid json");
    const verifySub = runVerifySubprocess(repo, { skipHooks: true });
    assert.equal(verifySub.status, "refused");
    assert.equal(verifySub.exitCode, 2, "runVerifySubprocess must preserve the child exit code for HarnessConfigError");
    assert.equal(verifySub.code, "INVALID_HARNESS_CONFIG");
    assert.equal(typeof verifySub.message, "string");

    const auditSub = runAuditSubprocess(repo, {});
    assert.equal(auditSub.status, "refused");
    assert.equal(auditSub.exitCode, 2, "runAuditSubprocess must preserve the child exit code for HarnessConfigError");

    const verifyJson = runCliCapture(["verify", "--repo", repo, "--json"]);
    assert.equal(verifyJson.code, 2, "verify must exit 2 when the child refuses");
    const verifyPayload = JSON.parse(verifyJson.lines.at(-1));
    assert.equal(verifyPayload.status, "refused");
    assert.equal(verifyPayload.exitCode, 2);

    const verifyText = runCliCapture(["verify", "--repo", repo]);
    assert.equal(verifyText.code, 2);
    assert.match(verifyText.text, /INVALID_HARNESS_CONFIG/);
    assert.match(verifyText.text, /Invalid JSON/);
    assert.match(verifyText.text, /Verify: REFUSED/);

    const auditJson = runCliCapture(["audit", "--repo", repo, "--json"]);
    assert.equal(auditJson.code, 2, "audit must exit 2 when the child refuses");
    const auditText = runCliCapture(["audit", "--repo", repo]);
    assert.equal(auditText.code, 2);
    assert.match(auditText.text, /INVALID_HARNESS_CONFIG/);
    assert.match(auditText.text, /Audit: REFUSED/);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }

  // V3 P1-C: runtime errors (`status: "error"`, exit 1) must be formatted as FAILED, never REFUSED.
  const missingRepo = path.join(os.tmpdir(), `overwatch-v133-missing-${process.pid}-${Date.now()}`);
  const verifyMissingSub = runVerifySubprocess(missingRepo, { skipHooks: true });
  assert.equal(verifyMissingSub.ok, false);
  assert.equal(verifyMissingSub.exitCode, 1, "missing repo verify must exit 1");
  assert.notEqual(verifyMissingSub.status, "refused", "missing repo verify is a runtime error, not a refusal");
  assert.equal(verifyMissingSub.code, "ENOENT");
  const verifyMissingJson = runCliCapture(["verify", "--repo", missingRepo, "--json"]);
  assert.equal(verifyMissingJson.code, 1, "verify runtime error must exit 1, not 2");
  const verifyMissing = runCliCapture(["verify", "--repo", missingRepo]);
  assert.equal(verifyMissing.code, 1);
  assert.match(verifyMissing.text, /\[FAIL\]/);
  assert.match(verifyMissing.text, /Verify: FAILED/);
  assert.match(verifyMissing.text, /ENOENT/);
  assert.equal(verifyMissing.text.includes("REFUSED"), false, "runtime error must never print REFUSED");
  assert.equal(verifyMissing.text.includes("invalid .agent-harness.json"), false, "runtime error must not blame .agent-harness.json");

  const auditMissingSub = runAuditSubprocess(missingRepo, {});
  assert.equal(auditMissingSub.ok, false);
  assert.equal(auditMissingSub.exitCode, 1, "missing repo audit must exit 1");
  assert.notEqual(auditMissingSub.status, "refused", "missing repo audit is a runtime error, not a refusal");
  const auditMissing = runCliCapture(["audit", "--repo", missingRepo]);
  assert.equal(auditMissing.code, 1, "audit runtime error must exit 1, not 2");
  assert.match(auditMissing.text, /\[FAIL\]/);
  assert.match(auditMissing.text, /Audit: FAILED/);
  assert.match(auditMissing.text, /ENOENT/);
  assert.equal(auditMissing.text.includes("REFUSED"), false, "audit runtime error must never print REFUSED");

  const auditFailingRepo = makeRepo("overwatch-v133-cli-audit-");
  try {
    writeFile(auditFailingRepo, "docs/reference/broken.md", "# Broken\n\n[x](missing.md)\n");
    writeConfig(auditFailingRepo, { cockpit: "generic", diataxisEnforce: false, docScanDirs: ["docs"] });
    const auditFailing = runCliCapture(["audit", "--repo", auditFailingRepo]);
    assert.equal(auditFailing.code, 1, "a failing audit stage must exit 1, not 2");
    assert.match(auditFailing.text, /\[FAIL\] privacy/);
    assert.match(auditFailing.text, /BROKEN_LINK/);
    assert.match(auditFailing.text, /Audit: FAILED/);
  } finally {
    fs.rmSync(auditFailingRepo, RM_OPTS);
  }

  const failingRepo = makeRepo("overwatch-v133-cli-failing-");
  try {
    initRepo({ targetDir: failingRepo, cockpit: "t3", withDocs: false, withTests: true });
    writeFile(failingRepo, "probe-fail.mjs", [
      "console.log(\"PROBE_FAILURE_MARKER: intentional verify failure\");",
      "process.exitCode = 1;",
      "",
    ].join("\n"));
    writeConfig(failingRepo, {
      cockpit: "t3",
      verifyHooks: [{ name: "probe", command: "node", args: ["probe-fail.mjs"], required: true, timeoutMs: 30000 }],
    });
    const failing = runCliCapture(["verify", "--repo", failingRepo]);
    assert.equal(failing.code, 1, "a failing check must exit 1, not 2");
    assert.match(failing.text, /Verify: FAILED/);
    assert.match(failing.text, /PROBE_FAILURE_MARKER/, "formatVerifyBrief must print the failing check output snippet");
  } finally {
    fs.rmSync(failingRepo, RM_OPTS);
  }
});

test("CLI exposes prompt and session-record passthrough subcommands without breaking synchronization", () => {
  for (const command of ["prompt", "session-record"]) {
    assert.ok(HELP_TEXT.includes(`agent-overwatch ${command}`), `HELP_TEXT must document "${command}"`);
  }
  const repo = makeRepo("overwatch-v133-cli-passthrough-");
  try {
    const promptRes = runPromptSubprocess(["--json"], { targetDir: repo });
    assert.equal(promptRes.command, "prompt");
    assert.equal(typeof promptRes.exitCode, "number");
    assert.equal(typeof promptRes.stdout, "string");
    assert.equal(path.resolve(promptRes.repo), path.resolve(repo));

    const sessionRes = runSessionRecordSubprocess(["--json"], { targetDir: repo });
    assert.equal(sessionRes.command, "session-record");
    assert.equal(typeof sessionRes.exitCode, "number");

    const promptCli = runCliCapture(["prompt", "--repo", repo, "--json"]);
    assert.equal(typeof promptCli.code, "number", "runCli must return an exit code for prompt");
    assert.equal(promptCli.text.includes("Unknown command"), false, "prompt must be part of the allowlist");
    const sessionCli = runCliCapture(["session-record", "--repo", repo, "--json"]);
    assert.equal(typeof sessionCli.code, "number", "runCli must return an exit code for session-record");
    assert.equal(sessionCli.text.includes("Unknown command"), false, "session-record must be part of the allowlist");

    // V3 P2-3: a repo path that is a regular file must not crash spawnSync cwd handling.
    const fileTarget = writeFile(repo, "not-a-directory.txt", "plain file\n");
    const filePrompt = runPromptSubprocess(["--json"], { targetDir: fileTarget });
    assert.equal(filePrompt.command, "prompt");
    assert.equal(typeof filePrompt.exitCode, "number");
    assert.equal(path.resolve(filePrompt.repo), path.resolve(fileTarget));
    const fileSession = runSessionRecordSubprocess(["--json"], { targetDir: fileTarget });
    assert.equal(fileSession.command, "session-record");
    assert.equal(typeof fileSession.exitCode, "number");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("doctor disk alignment: diskLow reflects both system and repo free space and never hides either drive", () => {
  const repo = makeRepo("overwatch-v133-doctor-");
  try {
    const doc = doctorOverwatch({ targetDir: repo, minSystemFreeGiB: 1000000 });
    assert.equal(typeof doc.health.systemFreeGiB, "number");
    assert.equal(typeof doc.health.repoFreeGiB, "number");
    assert.equal(doc.health.diskLow, true, "an impossible floor must fail whenever either drive is low");
    assert.equal(doc.health.systemDiskLow, true);
    assert.equal(doc.health.repoDiskLow, true);
    assert.equal(doc.healthy, false);
    const text = formatDoctorOverwatch(doc);
    assert.match(text, /\[FAIL\] disk-headroom:/);
    assert.match(text, /GiB system \/ /);
    assert.match(text, /GiB repo free/);
    assert.match(text, /system and repo drives below floor/, "both drives below floor must be reported together");
    assert.equal(/\[PASS\] disk-headroom/.test(text), false);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }

  const systemLowText = formatDoctorOverwatch({
    version: "1.3.2",
    cockpit: "generic",
    healthy: false,
    targetRoot: "<repo>",
    missingTools: [],
    hasInbox: true,
    hasAgentsMd: true,
    agentsManagedBlock: { hasManagedBlock: true, version: "1.3.2", malformed: false },
    manifest: { present: true, valid: true, checkedCount: 0, missing: [], missingExpected: [], modified: [], invalidFiles: [] },
    health: {
      diskLow: true,
      freeGiB: 500,
      systemFreeGiB: 1,
      repoFreeGiB: 500,
      headroomFloorGiB: 25,
      systemDiskLow: true,
      repoDiskLow: false,
    },
    docs: { owExists: true, owSize: 100, owUnder15KB: true, leaks: [], brokenLinks: [], encodingIssues: [], forbiddenTerms: [], aiPackets: [], diataxisErrors: [] },
  });
  assert.match(systemLowText, /\[FAIL\] disk-headroom: 1 GiB system \/ 500 GiB repo free \(floor 25 GiB\) - system drive below floor/);
  assert.equal(/\[PASS\] disk-headroom/.test(systemLowText), false, "a low system drive must never render a passing headroom line");

  const repoLowText = formatDoctorOverwatch({
    version: "1.3.2",
    cockpit: "generic",
    healthy: false,
    targetRoot: "<repo>",
    missingTools: [],
    hasInbox: true,
    hasAgentsMd: true,
    agentsManagedBlock: { hasManagedBlock: true, version: "1.3.2", malformed: false },
    manifest: { present: true, valid: true, checkedCount: 0, missing: [], missingExpected: [], modified: [], invalidFiles: [] },
    health: {
      diskLow: true,
      freeGiB: 2,
      systemFreeGiB: 500,
      repoFreeGiB: 2,
      headroomFloorGiB: 25,
      systemDiskLow: false,
      repoDiskLow: true,
    },
    docs: { owExists: true, owSize: 100, owUnder15KB: true, leaks: [], brokenLinks: [], encodingIssues: [], forbiddenTerms: [], aiPackets: [], diataxisErrors: [] },
  });
  assert.match(repoLowText, /\[FAIL\] disk-headroom: 500 GiB system \/ 2 GiB repo free \(floor 25 GiB\) - repo drive below floor/);
});

test("v1.3.3 CLI HELP_TEXT accurately documents prompt --kind, session-record flags, and audit --strict", () => {
  assert.match(HELP_TEXT, /agent-overwatch audit \[--repo\|--target <dir>\] .*\[--strict\] \[--json\]/);
  assert.match(HELP_TEXT, /agent-overwatch prompt --kind <role> \[--repo\|--target <dir>\] \[--brief-out <path>\] \[--pointer\] \[--json\]/);
  assert.match(HELP_TEXT, /Generate canonical skill-anchored prompts \(web-schedule, web-instructions, web-handoff, cron-supervisor, orchestrator-goal, worker-slice, adversarial-verifier\)/);
  assert.match(HELP_TEXT, /agent-overwatch session-record \[--repo\|--target <dir>\] \[--started-at <iso>\] \[--run-count <n>\] \[--item-count <n>\] \[--cron-role <role>\] \[--compacted <true\|false>\] \[--queued-stale <n>\] \[--reset\] \[--json\]/);
  assert.match(HELP_TEXT, /Merge session health telemetry into \.cache\/overwatch-session\.json for wakeup rotation cutoffs/);
  assert.match(HELP_TEXT, /Example: agent-overwatch prompt --kind web-schedule --repo \. --json/);
  assert.match(HELP_TEXT, /Example: agent-overwatch session-record --repo \. --run-count 1 --item-count 50 --json/);
  assert.equal(HELP_TEXT.includes("Record this session's operator prompt verbatim"), false);
  assert.equal(HELP_TEXT.includes("(harness, model, task, outcome)"), false);
});

test("v1.3.3 bin agent-overwatch prompt --kind web-instructions emits the 3-rule JSON block end-to-end", () => {
  const repo = makeRepo("overwatch-v133-web-instructions-");
  try {
    const res = spawnSync(process.execPath, [BIN_PATH, "prompt", "--kind", "web-instructions", "--repo", repo, "--json"], {
      encoding: "utf8",
      windowsHide: true,
    });
    assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
    const payload = JSON.parse(res.stdout);
    assert.equal(payload.kind, "web-instructions");
    assert.equal(payload.version, "1.0.0");
    assert.equal(payload.privacyClean, true);
    assert.equal(payload.prompt.includes("Verified against:"), true);
    assert.equal(payload.prompt.includes("docs/reference/requirements/operator-words.md"), true);
    assert.equal(/\b(chat|tasks?)\b/i.test(payload.prompt), false);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.3 audit Stage 4 wires requirementBlockAudit advisory WARN, strict/failOnFindings FAIL, and CLI exit parity", async () => {
  const repo = makeRepo("overwatch-v133-audit-req-");
  const markers = ["BLOCKED", "PARTIAL", "STUB", "DEFERRED", "SUBSTITUTED"];
  const spawnAudit = (extra = []) => spawnSync(process.execPath, [OVERWATCH_BIN, "audit", "--repo", repo, ...extra], {
    encoding: "utf8",
    windowsHide: true,
  });
  const markerDoc = [
    "# TODO",
    "",
    "| Requirement | Status |",
    "| --- | --- |",
    "| Auth flow | BLOCKED |",
    "- [PARTIAL] telemetry",
    "Status: STUB",
    "",
  ].join("\n");
  try {
    writeFile(repo, "README.md", "# Fixture\n");
    writeFile(repo, "docs/progress/TODO.md", markerDoc);
    writeConfig(repo, {
      cockpit: "generic",
      diataxisEnforce: false,
      requirementBlockAudit: { enabled: true, failOnFindings: false, scanPaths: ["docs/progress/TODO.md"], markers },
    });

    const advisory = await runAudit({ repo, stage: "all" });
    assert.equal(advisory.ok, true, JSON.stringify(advisory));
    assert.deepEqual(advisory.stages.map((s) => s.id), ["privacy", "hardcodes", "diataxis", "invariants"]);
    const inv = advisory.stages.find((s) => s.id === "invariants");
    assert.equal(inv.status, "WARN");
    assert.equal(inv.requirementBlocks.enabled, true);
    assert.equal(inv.requirementBlocks.findings.length, 3);
    assert.equal(inv.requirementBlocks.ok, true);
    assert.match(inv.detail, /requirementBlocks=3/);
    assert.ok(inv.findings.some((line) => line.startsWith("requirement-block-audit: docs/progress/TODO.md:")));
    assert.ok(inv.findings.some((line) => line.includes("[BLOCKED]")));

    const advisoryJson = spawnAudit(["--json"]);
    assert.equal(advisoryJson.status, 0, `${advisoryJson.stdout}\n${advisoryJson.stderr}`);
    const advPayload = JSON.parse(advisoryJson.stdout);
    assert.equal(advPayload.ok, true);
    assert.deepEqual(advPayload.stages.map((s) => s.id), ["privacy", "hardcodes", "diataxis", "invariants"]);
    const advInv = advPayload.stages.find((s) => s.id === "invariants");
    assert.equal(advInv.status, "WARN");
    assert.equal(advInv.requirementBlocks.findings.length, 3);
    assert.match(advInv.detail, /requirementBlocks=3/);
    const advisoryText = spawnAudit([]);
    assert.equal(advisoryText.status, 0);
    assert.match(advisoryText.stdout, /\[WARN\] invariants/);
    assert.match(advisoryText.stdout, /requirement-block-audit: docs\/progress\/TODO\.md:\d+ \[BLOCKED\]/);
    assert.match(advisoryText.stdout, /requirementBlocks=3/);

    const strictRun = await runAudit({ repo, stage: "all", strict: true });
    assert.equal(strictRun.ok, false);
    const strictInv = strictRun.stages.find((s) => s.id === "invariants");
    assert.equal(strictInv.status, "FAIL");
    assert.equal(strictInv.requirementBlocks.ok, false);
    const strictJson = spawnAudit(["--strict", "--json"]);
    assert.equal(strictJson.status, 1);
    const strictPayload = JSON.parse(strictJson.stdout);
    assert.equal(strictPayload.ok, false);
    assert.equal(strictPayload.stages.find((s) => s.id === "invariants").status, "FAIL");
    assert.ok(strictPayload.stages.find((s) => s.id === "invariants").findings.some((line) => line.includes("requirement-block-audit:")));
    const strictText = spawnAudit(["--strict"]);
    assert.equal(strictText.status, 1);
    assert.match(strictText.stdout, /\[FAIL\] invariants/);
    assert.match(strictText.stdout, /requirement-block-audit:/);
    assert.match(strictText.stdout, /Audit: FAILED/);

    writeConfig(repo, {
      cockpit: "generic",
      diataxisEnforce: false,
      requirementBlockAudit: { enabled: true, failOnFindings: true, scanPaths: ["docs/progress/TODO.md"], markers },
    });
    const cfgFail = await runAudit({ repo, stage: "all" });
    assert.equal(cfgFail.ok, false);
    assert.equal(cfgFail.stages.find((s) => s.id === "invariants").status, "FAIL");
    const cfgFailJson = spawnAudit(["--json"]);
    assert.equal(cfgFailJson.status, 1);
    assert.equal(JSON.parse(cfgFailJson.stdout).stages.find((s) => s.id === "invariants").status, "FAIL");

    const cliStrict = runCliCapture(["audit", "--repo", repo, "--strict", "--json"]);
    assert.equal(cliStrict.code, 1);
    assert.equal(JSON.parse(cliStrict.lines.at(-1)).stages.find((s) => s.id === "invariants").status, "FAIL");
    const cliText = runCliCapture(["audit", "--repo", repo, "--strict"]);
    assert.equal(cliText.code, 1);
    assert.match(cliText.text, /requirement-block-audit:/);
    assert.match(cliText.text, /Audit: FAILED/);

    writeConfig(repo, {
      cockpit: "generic",
      diataxisEnforce: false,
      requirementBlockAudit: { enabled: true, failOnFindings: false, scanPaths: ["docs/progress/TODO.md"], markers },
    });
    writeFile(repo, "docs/progress/TODO.md", "# TODO\n\nAll requirements verified with zero blockers.\n");
    const clean = await runAudit({ repo, stage: "all", strict: true });
    assert.equal(clean.ok, true, JSON.stringify(clean));
    const cleanInv = clean.stages.find((s) => s.id === "invariants");
    assert.equal(cleanInv.status, "PASS");
    assert.equal(cleanInv.requirementBlocks.findings.length, 0);
    assert.match(cleanInv.detail, /requirementBlocks=0/);
    const cleanJson = spawnAudit(["--strict", "--json"]);
    assert.equal(cleanJson.status, 0, `${cleanJson.stdout}\n${cleanJson.stderr}`);
    assert.equal(JSON.parse(cleanJson.stdout).stages.find((s) => s.id === "invariants").status, "PASS");
    const cleanText = spawnAudit(["--strict"]);
    assert.equal(cleanText.status, 0);
    assert.match(cleanText.stdout, /\[PASS\] invariants/);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("V3 Bug #2: isKillableChildProcess and cleanupTrackedProbes skip invalid pids, exited, signaled, and killed children", async () => {
  const makeChild = (overrides = {}) => {
    const calls = { kill: 0 };
    const child = {
      pid: 4242,
      exitCode: null,
      signalCode: null,
      killed: false,
      kill() {
        calls.kill += 1;
        this.killed = true;
        return true;
      },
      ...overrides,
    };
    return { child, calls };
  };

  const live = makeChild();
  assert.equal(isKillableChildProcess(live.child), true, "a live positive-PID child must be killable");
  assert.equal(isKillableChildProcess(null), false);
  assert.equal(isKillableChildProcess(undefined), false);

  const invalidCases = [
    ["pid undefined", makeChild({ pid: undefined })],
    ["pid 0", makeChild({ pid: 0 })],
    ["pid -1", makeChild({ pid: -1 })],
    ["pid 1.5", makeChild({ pid: 1.5 })],
    ["already exited", makeChild({ exitCode: 0 })],
    ["terminated by signal", makeChild({ signalCode: "SIGTERM" })],
    ["already killed", makeChild({ killed: true })],
  ];
  for (const [label, mock] of invalidCases) {
    assert.equal(isKillableChildProcess(mock.child), false, `${label} must never be killable`);
  }

  const tracker = new Set([live.child, ...invalidCases.map(([, mock]) => mock.child)]);
  await cleanupTrackedProbes(tracker, Promise.resolve());
  assert.equal(tracker.size, 0, "cleanupTrackedProbes must clear the tracker");
  assert.equal(live.calls.kill, 1, "only the live positive-PID child may receive kill()");
  for (const [label, mock] of invalidCases) {
    assert.equal(mock.calls.kill, 0, `${label} must never receive kill()`);
  }
});

test("V3 Bug #2 subprocess SIGTERM trap: missing repo, non-directory root, and failed spawn never signal pid 0", () => {
  const root = makeRepo("overwatch-v133-kill-trap-");
  try {
    const regularFile = writeFile(root, "not-a-directory.txt", "plain file\n");
    const missingRepo = path.join(root, "missing-repo");
    const script = writeFile(root, "kill-trap.mjs", [
      "import { pathToFileURL } from \"node:url\";",
      "",
      "const overwatch = await import(pathToFileURL(process.argv[2]).href);",
      "const { cleanupTrackedProbes, runDoctor, runExecFileAsync, runVerify } = overwatch;",
      "let sigtermCount = 0;",
      "process.on(\"SIGTERM\", () => { sigtermCount += 1; });",
      "const missingRepo = process.argv[3];",
      "const regularFile = process.argv[4];",
      "const results = {};",
      "async function capture(name, fn) {",
      "  try {",
      "    const value = await fn();",
      "    results[name] = { ok: Boolean(value && value.ok), code: value && value.code ? value.code : null };",
      "  } catch (err) {",
      "    results[name] = { ok: false, code: err && err.code ? err.code : null, message: err && err.message ? err.message : String(err) };",
      "  }",
      "}",
      "await capture(\"verifyMissing\", () => runVerify({ repo: missingRepo, skipHooks: true }));",
      "await capture(\"doctorMissing\", () => runDoctor({ repo: missingRepo }));",
      "await capture(\"verifyFile\", () => runVerify({ repo: regularFile, skipHooks: true }));",
      "const tracker = new Set();",
      "const execPromise = runExecFileAsync(\"overwatch-no-such-bin-xyz\", [\"--version\"], { tracker, timeout: 5000 });",
      "const cleanupPromise = cleanupTrackedProbes(tracker, execPromise);",
      "const execRes = await execPromise;",
      "await cleanupPromise;",
      "results.execMissing = {",
      "  ok: Boolean(execRes && execRes.ok),",
      "  status: execRes && execRes.status,",
      "  code: execRes && execRes.error && execRes.error.code ? execRes.error.code : null,",
      "};",
      "await new Promise((resolve) => setTimeout(resolve, 100));",
      "process.stdout.write(JSON.stringify({ results, trackerSize: tracker.size, sigtermCount }));",
      "",
    ].join("\n"));
    const res = spawnSync(process.execPath, [script, OVERWATCH_BIN, missingRepo, regularFile], {
      encoding: "utf8",
      timeout: 30000,
      windowsHide: true,
    });
    assert.equal(res.error, undefined, res.error ? String(res.error) : "");
    assert.equal(res.signal, null, `SIGTERM trap subprocess must exit normally, got signal ${res.signal}`);
    assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
    const payload = JSON.parse(res.stdout);
    assert.equal(payload.results.verifyMissing.code, "ENOENT", `verify missing repo: ${JSON.stringify(payload.results.verifyMissing)}`);
    assert.equal(payload.results.doctorMissing.code, "ENOENT", `doctor missing repo: ${JSON.stringify(payload.results.doctorMissing)}`);
    assert.equal(payload.results.verifyFile.code, "ENOTDIR", `verify regular file: ${JSON.stringify(payload.results.verifyFile)}`);
    assert.equal(payload.results.execMissing.code, "ENOENT", `exec missing bin: ${JSON.stringify(payload.results.execMissing)}`);
    assert.equal(payload.results.execMissing.ok, false);
    assert.equal(payload.trackerSize, 0, "failed spawn must not remain in the tracker");
    assert.equal(payload.sigtermCount, 0, "failed spawns must never trigger kill(0, SIGTERM)");
  } finally {
    fs.rmSync(root, RM_OPTS);
  }
});
