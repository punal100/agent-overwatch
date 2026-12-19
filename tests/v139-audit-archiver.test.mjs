// v1.3.9 Slice 4: deterministic anti-smell doctor/audit guardrails and living-doc auto-archiver.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

import {
  DEFAULT_HARNESS_CONFIG,
  HarnessConfigError,
  TOOL_FILES,
  T3_CORE_TOOL_FILES,
  loadHarnessConfig,
  validateHarnessConfig,
} from "../harness/tools/harness-config.mjs";
import { detectUnknownConfigKeys } from "../harness/tools/control-plane.mjs";
import {
  auditAgentsMdHygiene,
  auditDuplicateSkillDirs,
  auditLivingDocs,
  auditPromptHygiene,
  auditSkillSpecs,
} from "../harness/tools/audit-guard.mjs";
import {
  ARCHIVE_HELP,
  DEFAULT_LIVING_ARCHIVE_DIR,
  DEFAULT_LIVING_DOC_MAX_BYTES,
  DEFAULT_LIVING_DOC_WATERMARK_BYTES,
  archiveLivingDoc,
  planLivingDocArchive,
  runArchiveCli,
} from "../harness/tools/living-doc-archive.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RM_OPTS = { recursive: true, force: true };

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(root, rel, content) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
  return full;
}

function runCli(args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: 180000, windowsHide: true });
}

test("v1.3.9 Slice 4: legacy provider skill directories emit DUPLICATE_SKILL_DIRS and fail only under --strict", () => {
  const repo = tempDir("v139-dup-skills-");
  try {
    writeFile(repo, ".agents/skills/demo/SKILL.md", "---\nname: demo\ndescription: Use when demo.\n---\n# Demo\n");
    writeFile(repo, ".claude/skills/demo/SKILL.md", "---\nname: demo\ndescription: Use when demo.\n---\n# Demo\n");
    writeFile(repo, ".opencode/skills/other/SKILL.md", "---\nname: other\ndescription: Use when other.\n---\n# Other\n");
    const advisory = auditDuplicateSkillDirs(repo);
    assert.equal(advisory.ok, true);
    assert.equal(advisory.findings.length, 2);
    assert.equal(advisory.findings.every((f) => f.code === "DUPLICATE_SKILL_DIRS"), true);
    assert.deepEqual(advisory.findings.map((f) => f.dir).sort(), [".claude/skills", ".opencode/skills"]);
    const strict = auditDuplicateSkillDirs(repo, { strict: true });
    assert.equal(strict.ok, false);
    assert.match(strict.findings[0].message, /DUPLICATE_SKILL_DIRS/);

    const clean = tempDir("v139-dup-skills-clean-");
    try {
      writeFile(clean, ".agents/skills/demo/SKILL.md", "---\nname: demo\ndescription: Use when demo.\n---\n# Demo\n");
      assert.equal(auditDuplicateSkillDirs(clean, { strict: true }).ok, true);
    } finally {
      fs.rmSync(clean, RM_OPTS);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.9 Slice 4: AGENTS.md hygiene detects bloat, init fossilization, and conflicting instructions without flagging bans", () => {
  const repo = tempDir("v139-agents-hygiene-");
  try {
    const clean = [
      "# Repo rules",
      "",
      "Thin-Coordinator and project-owned facts only.",
      "<!-- overwatch:managed:end -->",
      "## Project-Specific Rules",
      "- Run npm test before commit.",
      "",
    ].join("\n");
    writeFile(repo, "AGENTS.md", clean);
    assert.equal(auditAgentsMdHygiene(repo, { strict: true }).ok, true);

    const bloated = "x".repeat(6200) + "\n";
    writeFile(repo, "AGENTS.md", bloated);
    const bloat = auditAgentsMdHygiene(repo, { audit: { maxAgentsMdBytes: 6144 }, strict: true });
    assert.equal(bloat.ok, false);
    assert.equal(bloat.findings.some((f) => f.code === "AGENTS_MD_BLOAT"), true);

    const conflict = [
      "# Rules",
      "Rotate at 1.5-3h or 90-180 min instead of 150 min (2.5h).",
      "Use the 7-scenario recovery matrix next to 11-scenario.",
      "Run inbox-watchdog.mjs --wait in the background.",
      "Never use inbox-watchdog.mjs --wait inside T3 (banned legacy playbook).",
      "<!-- overwatch:managed:end -->",
      "## Thin-Coordinator",
      "## Session Rotation",
      "",
    ].join("\n");
    writeFile(repo, "AGENTS.md", conflict);
    const res = auditAgentsMdHygiene(repo, { cockpit: "t3", audit: { maxAgentsMdBytes: 6144 }, strict: true });
    assert.equal(res.ok, false);
    const findings = res.findings;
    assert.equal(findings.some((f) => f.code === "AGENTS_MD_FOSSILIZED"), true);
    const rotation = findings.filter((f) => f.kind === "rotation-cutoff");
    assert.equal(rotation.length, 2, "both stale 1.5-3h and 90-180 min lines must be flagged");
    assert.equal(findings.some((f) => f.kind === "recovery-matrix"), true);
    const watchdog = findings.filter((f) => f.kind === "watchdog-wait");
    assert.equal(watchdog.length, 1, "negated banned --wait line must not false-positive");
    assert.equal(watchdog[0].line, 4);
    assert.equal(findings.some((f) => f.code === "AGENTS_MD_CONFLICT"), true);

    const opencode = auditAgentsMdHygiene(repo, { cockpit: "opencode", strict: true });
    assert.equal(opencode.findings.some((f) => f.kind === "watchdog-wait"), false);

    const cleanNegations = [
      "# Rules",
      "The legacy inbox-watchdog --wait directive is banned in T3; do not run it.",
      "<!-- overwatch:managed:end -->",
      "## Project-Specific Rules",
      "- Keep notes short.",
      "",
    ].join("\n");
    writeFile(repo, "AGENTS.md", cleanNegations);
    assert.equal(auditAgentsMdHygiene(repo, { strict: true }).ok, true);

    assert.throws(
      () => auditAgentsMdHygiene(repo, { audit: { maxAgentsMdBytes: 0 }, strict: false }),
      (err) => err instanceof HarnessConfigError && /audit\.maxAgentsMdBytes/.test(err.message),
    );
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.9 Slice 4: living-doc guard exposes LIVING_DOC_BLOAT code/remediation while preserving legacy finding shape", () => {
  const repo = tempDir("v139-living-guard-");
  try {
    writeFile(repo, "TODO.md", "# TODO\n" + "a".repeat(40) + "\n");
    const strict = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 32, livingDocs: ["TODO.md"] } }, strict: true });
    assert.equal(strict.ok, false);
    const finding = strict.findings[0];
    assert.deepEqual(finding, { file: "TODO.md", bytes: 48, maxBytes: 32 });
    assert.equal(finding.code, "LIVING_DOC_BLOAT");
    assert.match(finding.remediation, /overwatch\.mjs archive --file TODO\.md --apply/);
    assert.equal(JSON.parse(JSON.stringify(finding)).code, "LIVING_DOC_BLOAT");

    const advisory = auditLivingDocs(repo, { cfg: { audit: { maxLivingDocBytes: 32, livingDocs: ["TODO.md"] } } });
    assert.equal(advisory.ok, true);
    assert.equal(advisory.findings.length, 1);

    assert.deepEqual(DEFAULT_HARNESS_CONFIG.audit.livingDocs, [
      "TODO.md",
      "GOAL.md",
      "docs/progress/TODO.md",
      "docs/progress/GOAL.md",
    ]);
    assert.equal(DEFAULT_HARNESS_CONFIG.audit.maxLivingDocBytes, 15360);
    assert.equal(DEFAULT_HARNESS_CONFIG.audit.maxAgentsMdBytes, 6144);
    assert.equal(DEFAULT_HARNESS_CONFIG.audit.maxSkillLines, 150);
    assert.equal(DEFAULT_HARNESS_CONFIG.audit.maxSkillBytes, 6144);
    assert.equal(TOOL_FILES.length, 18);
    assert.equal(T3_CORE_TOOL_FILES.length, 16);
    assert.equal(TOOL_FILES.includes("living-doc-archive.mjs"), true);
    assert.equal(T3_CORE_TOOL_FILES.includes("living-doc-archive.mjs"), true);
    validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), audit: { ...DEFAULT_HARNESS_CONFIG.audit, maxSkillLines: 0 } }),
      (err) => err instanceof HarnessConfigError && /audit\.maxSkillLines/.test(err.message),
    );
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), audit: { ...DEFAULT_HARNESS_CONFIG.audit, maxSkillBytes: 1.5 } }),
      (err) => err instanceof HarnessConfigError && /audit\.maxSkillBytes/.test(err.message),
    );
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

function validSkill(name, body = "# Skill\n") {
  return `---\nname: ${name}\ndescription: Use when validating ${name} governance checks.\n---\n${body}`;
}

test("v1.3.9 Slice 4: skill-spec-hygiene validates frontmatter, caps, 1-level annotated references, orphans, chains, and forbidden phrasing", () => {
  const repo = tempDir("v139-skill-specs-");
  try {
    writeFile(
      repo,
      "harness/skills/good/SKILL.md",
      validSkill("good", "# Good\n\n- [`references/guide.md`](references/guide.md) - Contains usage guidance; load when needed.\n"),
    );
    writeFile(repo, "harness/skills/good/references/guide.md", "# Guide\n\nPlain reference.\n");
    writeFile(repo, ".agents/skills/also-good/SKILL.md", validSkill("also-good"));
    writeFile(
      repo,
      "orchestrator/skills/big/SKILL.md",
      validSkill("big", "# Big\n" + "line\n".repeat(245)),
    );
    const clean = auditSkillSpecs(repo, { strict: true });
    assert.equal(clean.ok, false, "245-line orchestrator skill exceeds 240-line cap");
    assert.equal(clean.findings.some((f) => f.code === "SKILL_SPEC_HYGIENE" && f.rule === "size-lines"), true);

    const badRepo = tempDir("v139-skill-bad-");
    try {
      writeFile(
        badRepo,
        "harness/skills/bad-name/SKILL.md",
        [
          "---",
          "name: wrong-name",
          "description: You can use this skill. It has two sentences and is much too long " + "x".repeat(240),
          "---",
          "# Bad",
          "[references/bare.md](references/bare.md)",
          "[missing](references/missing.md)",
          "Run steps 2,3,5 and use Web Skills with v1.3.9 gates.",
          "",
        ].join("\n"),
      );
      writeFile(badRepo, "harness/skills/bad-name/references/bare.md", "# Bare\n\nSee [sibling](other.md).\n");
      writeFile(badRepo, "harness/skills/bad-name/references/other.md", "# Other\n");
      writeFile(badRepo, "harness/skills/bad-name/references/orphan.md", "# Orphan\n");
      const res = auditSkillSpecs(badRepo, { strict: true });
      assert.equal(res.ok, false);
      const rules = new Set(res.findings.map((f) => f.rule));
      for (const expected of [
        "frontmatter-name",
        "frontmatter-description",
        "blind-reference",
        "broken-link",
        "multi-hop",
        "orphan-reference",
        "positional-magic",
        "forbidden-term",
        "version-gate",
      ]) {
        assert.equal(rules.has(expected), true, `expected rule ${expected}; got ${[...rules].join(",")}`);
      }
      assert.equal(res.findings.every((f) => f.code === "SKILL_SPEC_HYGIENE"), true);
      const capped = auditSkillSpecs(badRepo, { audit: { maxSkillLines: 2, maxSkillBytes: 10 }, strict: false });
      assert.equal(capped.ok, true);
      assert.equal(capped.findings.some((f) => f.rule === "size-lines"), true);
      assert.equal(capped.findings.some((f) => f.rule === "size-bytes"), true);
    } finally {
      fs.rmSync(badRepo, RM_OPTS);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.9 Slice 4: local-config privacy fails audit privacy/all stages and doctor under --strict", () => {
  const repo = tempDir("v139-local-config-privacy-");
  try {
    writeFile(repo, ".gitignore", ".agent-harness.local.json\n");
    writeFile(repo, ".agent-harness.local.json", "{\"models\":{}}\n");
    const gitInit = spawnSync("git", ["init", "-q"], { cwd: repo, encoding: "utf8", windowsHide: true });
    if (gitInit.status !== 0) return;
    const add = spawnSync("git", ["add", "-f", ".agent-harness.local.json"], { cwd: repo, encoding: "utf8", windowsHide: true });
    assert.equal(add.status, 0);

    const auditJson = runCli(["harness/tools/overwatch.mjs", "audit", "--repo", repo, "--stage", "privacy", "--json"]);
    assert.equal(auditJson.status, 1, auditJson.stderr || auditJson.stdout);
    assert.match(auditJson.stdout, /LOCAL_CONFIG_TRACKED/);
    const doctorJson = runCli(["harness/tools/overwatch.mjs", "doctor", "--repo", repo, "--redact-paths", "--strict", "--json"]);
    assert.equal(doctorJson.status, 1, doctorJson.stderr || doctorJson.stdout);
    assert.match(doctorJson.stdout, /LOCAL_CONFIG_TRACKED/);
    assert.equal(doctorJson.stdout.includes(repo), false, "redacted doctor JSON must not leak the repo path");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

function syntheticLivingDoc(completedCount = 560) {
  const completed = [];
  for (let i = 0; i < completedCount; i += 1) {
    completed.push(`- [x] Completed task ${i}: archive old progress notes with deterministic evidence ${"x".repeat(16)}`);
  }
  const open = [];
  for (let i = 0; i < 24; i += 1) {
    open.push(`- [ ] Open task ${i}: keep active until operator verification completes`);
  }
  return [
    "# TODO",
    "",
    "## Active",
    "",
    ...open,
    "",
    "## Completed Archive Wave",
    "",
    "- [x] Wave item A",
    "- [x] Wave item B",
    "",
    "## Backlog",
    "",
    ...completed,
    "",
  ].join("\n");
}

test("v1.3.9 Slice 4: living-doc archiver dry-run is side-effect free, drains to watermark with oldest-first completed blocks, and preserves open items", () => {
  assert.equal(DEFAULT_LIVING_DOC_MAX_BYTES, 15360);
  assert.equal(DEFAULT_LIVING_DOC_WATERMARK_BYTES, 10752);
  assert.equal(DEFAULT_LIVING_ARCHIVE_DIR, "docs/progress/archive");
  assert.match(ARCHIVE_HELP, /--apply/);
  const repo = tempDir("v139-archive-");
  try {
    const original = syntheticLivingDoc();
    writeFile(repo, "TODO.md", original);
    const underCap = tempDir("v139-archive-undercap-");
    try {
      writeFile(underCap, "TODO.md", "# TODO\n\n- [ ] small active item\n");
      const small = planLivingDocArchive({ repoRoot: underCap, filePath: "TODO.md", maxBytes: 4096, watermarkBytes: 2048, date: "2026-12-16" });
      assert.equal(small.action, "noop");
      assert.equal(small.withinCap, true);
    } finally {
      fs.rmSync(underCap, RM_OPTS);
    }
    const noopDoc = tempDir("v139-archive-noop-");
    try {
      writeFile(noopDoc, "TODO.md", "# TODO\n\n- [ ] one open item\n");
      const noop = planLivingDocArchive({ repoRoot: noopDoc, filePath: "TODO.md" });
      assert.equal(noop.action, "noop");
      assert.equal(noop.withinCap, true);
      assert.equal(fs.existsSync(path.join(noopDoc, "docs")), false);
    } finally {
      fs.rmSync(noopDoc, RM_OPTS);
    }

    const plan = planLivingDocArchive({ repoRoot: repo, filePath: "TODO.md", date: "2026-12-16" });
    assert.equal(plan.action, "archive");
    assert.equal(plan.dryRun, true);
    assert.equal(plan.applied, false);
    assert.equal(plan.archivePath, "docs/progress/archive/TODO-2026-12.md");
    assert.equal(plan.withinCap, true);
    assert.equal(plan.afterBytes <= DEFAULT_LIVING_DOC_WATERMARK_BYTES, true, `expected <= watermark, got ${plan.afterBytes}`);
    assert.equal(plan.remainingOpenItems, 24);
    assert.equal(plan.warning, null);
    assert.equal(fs.existsSync(path.join(repo, "docs")), false, "dry-run must not write or create directories");
    assert.equal(fs.readFileSync(path.join(repo, "TODO.md"), "utf8"), original);

    const applied = archiveLivingDoc({ repoRoot: repo, filePath: "TODO.md", date: "2026-12-16", apply: true });
    assert.equal(applied.action, "archive");
    assert.equal(applied.dryRun, false);
    assert.equal(applied.applied, true);
    assert.equal(applied.archivedItems, plan.archivedItems);
    assert.equal(applied.archivePath, "docs/progress/archive/TODO-2026-12.md");
    const active = fs.readFileSync(path.join(repo, "TODO.md"), "utf8");
    const shard = fs.readFileSync(path.join(repo, applied.archivePath), "utf8");
    assert.equal(Buffer.byteLength(active, "utf8") <= DEFAULT_LIVING_DOC_WATERMARK_BYTES, true);
    assert.equal(active.includes("- [ ] Open task 0"), true, "open items must never be archived");
    assert.match(active, /## Archive/);
    assert.match(active, /docs\/progress\/archive\/TODO-2026-12\.md/);
    assert.equal(shard.includes("## Completed Archive Wave"), true);
    assert.equal(shard.includes("Completed task 0"), true);
    assert.equal(shard.includes(completedLast(shard)), true);
    assert.equal(shard.includes("Open task 0"), false, "open items must never enter archive shard");
    assert.equal(active.includes("- [x] Completed task 0"), false, "oldest completed item must be archived");

    const second = archiveLivingDoc({ repoRoot: repo, filePath: "TODO.md", date: "2026-12-16", apply: true });
    assert.equal(second.action, "noop");
    assert.equal(second.withinCap, true);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

function completedLast(shard) {
  const matches = [...shard.matchAll(/- \[x\] Completed task (\d+):/g)];
  return `- [x] Completed task ${matches[matches.length - 1][1]}:`;
}

test("v1.3.9 Slice 4: living-doc archiver warns on all-open over-cap files and leaves the active file untouched when the archive write fails", () => {
  const repo = tempDir("v139-archive-warn-");
  try {
    const openOnly = "# GOAL\n\n" + Array.from({ length: 80 }, (_, i) => `- [ ] Open goal item ${i} ${"y".repeat(40)}`).join("\n") + "\n";
    writeFile(repo, "GOAL.md", openOnly);
    const res = planLivingDocArchive({ repoRoot: repo, filePath: "GOAL.md", maxBytes: 1024, watermarkBytes: 512 });
    assert.equal(res.action, "noop");
    assert.equal(res.withinCap, false);
    assert.equal(res.archivedItems, 0);
    assert.match(res.warning, /no completed sections|nothing was archived/i);
    assert.equal(res.remainingOpenItems, 80);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }

  const failed = tempDir("v139-archive-fail-");
  try {
    const content = syntheticLivingDoc(120);
    writeFile(failed, "TODO.md", content);
    fs.mkdirSync(path.join(failed, "docs", "progress", "archive", "TODO-2026-12.md"), { recursive: true });
    assert.throws(
      () => archiveLivingDoc({ repoRoot: failed, filePath: "TODO.md", date: "2026-12-16", apply: true, maxBytes: 2048 }),
      (err) => err && err.code === "ARCHIVE_UNSAFE_PATH",
    );
    assert.equal(fs.readFileSync(path.join(failed, "TODO.md"), "utf8"), content, "active file must stay untouched when archive write fails");
  } finally {
    fs.rmSync(failed, RM_OPTS);
  }
});

test("v1.3.9 Slice 4: 80 KB synthetic TODO.md archives below 11 KB in under 50 ms and CLI surfaces work through overwatch and installer bin", () => {
  const repo = tempDir("v139-archive-bench-");
  try {
    const header = "# TODO\n\n## Active\n\n" + Array.from({ length: 20 }, (_, i) => `- [ ] Open task ${i} pending review`).join("\n") + "\n\n## Done\n\n";
    const filler = `- [x] Historical completed item ${"q".repeat(70)}\n`;
    const count = Math.ceil((80 * 1024 - Buffer.byteLength(header, "utf8")) / Buffer.byteLength(filler, "utf8"));
    writeFile(repo, "TODO.md", `${header}${filler.repeat(count)}`);
    const before = fs.statSync(path.join(repo, "TODO.md")).size;
    assert.equal(before >= 80 * 1024 - 100 && before <= 82 * 1024, true, `synthetic size ${before}`);
    const started = performance.now();
    const result = archiveLivingDoc({ repoRoot: repo, filePath: "TODO.md", date: "2026-12-16", apply: true });
    const elapsedMs = performance.now() - started;
    assert.equal(result.action, "archive");
    assert.equal(result.afterBytes < 11 * 1024, true, `afterBytes=${result.afterBytes}`);
    assert.equal(result.withinCap, true);
    assert.equal(Buffer.byteLength(fs.readFileSync(path.join(repo, "TODO.md"), "utf8"), "utf8") < 11 * 1024, true);
    assert.equal(elapsedMs < 50, true, `archive must finish < 50 ms (took ${elapsedMs.toFixed(2)} ms)`);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }

  const cliRepo = tempDir("v139-archive-cli-");
  try {
    const content = syntheticLivingDoc(120);
    writeFile(cliRepo, "docs/progress/TODO.md", content);
    const out = [];
    const errs = [];
    const dryCode = runArchiveCli(["--repo", cliRepo, "--file", "docs/progress/TODO.md", "--max-bytes", "2048", "--watermark-bytes", "1024", "--date", "2026-12-16", "--json"], {
      out: (line) => out.push(line),
      err: (line) => errs.push(line),
    });
    assert.equal(dryCode, 0);
    assert.equal(errs.length, 0);
    const dryPayload = JSON.parse(out.join("\n"));
    assert.equal(dryPayload.dryRun, true);
    assert.equal(fs.existsSync(path.join(cliRepo, "docs", "progress", "archive")), false);

    const overwatch = runCli(["harness/tools/overwatch.mjs", "archive", "--repo", cliRepo, "--file", "docs/progress/TODO.md", "--max-bytes", "2048", "--watermark-bytes", "1024", "--date", "2026-12-16", "--apply", "--json"]);
    assert.equal(overwatch.status, 0, overwatch.stderr || overwatch.stdout);
    const payload = JSON.parse(overwatch.stdout);
    assert.equal(payload.applied, true);
    assert.equal(payload.archivePath, "docs/progress/archive/TODO-2026-12.md");
    const active = fs.readFileSync(path.join(cliRepo, "docs", "progress", "TODO.md"), "utf8");
    assert.match(active, /\[docs\/progress\/archive\/TODO-2026-12\.md\]\(archive\/TODO-2026-12\.md\)/);

    const bin = runCli(["bin/agent-overwatch.mjs", "archive", "--repo", cliRepo, "--file", "docs/progress/TODO.md", "--max-bytes", "2048", "--watermark-bytes", "1024", "--date", "2026-12-16", "--json"]);
    assert.equal(bin.status, 0, bin.stderr || bin.stdout);
    const binPayload = JSON.parse(bin.stdout);
    assert.equal(binPayload.action, "noop");
    assert.equal(binPayload.withinCap, true);

    const help = runArchiveCli(["--help"], { out: () => {}, err: () => {} });
    assert.equal(help, 0);
  } finally {
    fs.rmSync(cliRepo, RM_OPTS);
  }
});

test("v1.3.10 Slice 1: drive.midwaveLagWarnHours defaults to 6, deep-merges, validates positive finite values, and rejects unknown nested keys", () => {
  assert.equal(DEFAULT_HARNESS_CONFIG.drive.midwaveLagWarnHours, 6);
  validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));
  const example = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", ".agent-harness.example.json"), "utf8"));
  assert.deepEqual(example.drive, DEFAULT_HARNESS_CONFIG.drive);
  for (const bad of [0, -2, Infinity, NaN, "6", null]) {
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), drive: { midwaveLagWarnHours: bad } }),
      (err) => err instanceof HarnessConfigError && /drive\.midwaveLagWarnHours/.test(err.message),
      `drive.midwaveLagWarnHours=${String(bad)} must fail closed`,
    );
  }
  assert.throws(
    () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), drive: null }),
    (err) => err instanceof HarnessConfigError && /drive/.test(err.message),
  );
  const repo = tempDir("v1310-drive-config-");
  try {
    writeFile(repo, ".agent-harness.json", JSON.stringify({ cockpit: "t3", t3: { mode: "disabled" }, drive: { midwaveLagWarnHours: 2.5 } }));
    assert.equal(loadHarnessConfig(repo).drive.midwaveLagWarnHours, 2.5);
    writeFile(repo, ".agent-harness.json", JSON.stringify({ cockpit: "t3", t3: { mode: "disabled" }, drive: {} }));
    assert.equal(loadHarnessConfig(repo).drive.midwaveLagWarnHours, 6, "partial drive config must deep-merge defaults");
    const unknown = detectUnknownConfigKeys({ drive: { midwaveLagWarnHours: 6, bogus: 1 } });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.unknownKeys.some((entry) => entry.path === "drive.bogus"), true);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.10 Slice 1: living-doc archive keeps completed descendants nested under open parents at arbitrary indentation and redacts standalone CLI errors", () => {
  const repo = tempDir("v1310-archive-open-parent-");
  try {
    const lines = [
      "# TODO",
      "",
      "## Active",
      "",
      "- [ ] Open parent keep me",
      "  - [x] child done two spaces KEEP_CHILD_2",
      "    - [x] grandchild done four spaces KEEP_GRAND_4",
      "      - [ ] open grandchild KEEP_OPEN_GRAND",
      "\t- [x] tab child done KEEP_TAB_CHILD",
      "  plain continuation KEEP_CONTINUATION",
      "  - plain sub-bullet KEEP_PLAIN_SUB",
      "- [ ] Another open parent",
      "  - [x] nested checked KEEP_NESTED_CHECKED",
      "",
      "## Done",
      "",
      "- [x] Completed top-level parent ARCHIVE_PARENT",
      "  - [x] Completed child of completed parent ARCHIVE_CHILD",
      ...Array.from({ length: 24 }, (_, i) => `- [x] Completed historical item ${i} ${"q".repeat(48)}`),
      "",
    ];
    writeFile(repo, "TODO.md", lines.join("\n"));
    const result = archiveLivingDoc({
      repoRoot: repo,
      filePath: "TODO.md",
      maxBytes: 900,
      watermarkBytes: 600,
      date: "2026-12-16",
      apply: true,
    });
    assert.equal(result.action, "archive");
    assert.equal(result.applied, true);
    const active = fs.readFileSync(path.join(repo, "TODO.md"), "utf8");
    const shard = fs.readFileSync(path.join(repo, result.archivePath), "utf8");
    for (const token of [
      "- [ ] Open parent keep me",
      "child done two spaces KEEP_CHILD_2",
      "grandchild done four spaces KEEP_GRAND_4",
      "open grandchild KEEP_OPEN_GRAND",
      "tab child done KEEP_TAB_CHILD",
      "plain continuation KEEP_CONTINUATION",
      "plain sub-bullet KEEP_PLAIN_SUB",
      "- [ ] Another open parent",
      "nested checked KEEP_NESTED_CHECKED",
    ]) {
      assert.equal(active.includes(token), true, `open parent block must stay intact in active doc: ${token}`);
      assert.equal(shard.includes(token.replace(/^- \[[ x]\] /, "")), false, `checked descendant must not be detached into shard: ${token}`);
    }
    assert.equal(active.includes("ARCHIVE_PARENT"), false, "completed top-level block must still archive");
    assert.equal(shard.includes("Completed top-level parent ARCHIVE_PARENT"), true);
    assert.equal(shard.includes("Completed child of completed parent ARCHIVE_CHILD"), true);

    const text = spawnSync(process.execPath, [path.join(REPO_ROOT, "harness", "tools", "living-doc-archive.mjs"), "--repo", repo, "--file", "TODO.md", "--date", repo, "--redact-paths"], { encoding: "utf8", timeout: 180000, windowsHide: true });
    assert.equal(text.status, 1, text.stdout);
    const textOut = `${text.stdout}\n${text.stderr}`;
    assert.equal(textOut.includes("ARCHIVE_INVALID_DATE"), true, textOut);
    assert.equal(textOut.includes(repo), false, "standalone text error output must redact the raw repo path");
    assert.equal(textOut.includes("<repo>"), true);

    const json = spawnSync(process.execPath, [path.join(REPO_ROOT, "harness", "tools", "living-doc-archive.mjs"), "--repo", repo, "--file", "TODO.md", "--date", repo, "--redact-paths", "--json"], { encoding: "utf8", timeout: 180000, windowsHide: true });
    assert.equal(json.status, 1, json.stdout);
    const payload = JSON.parse(json.stderr);
    assert.equal(payload.code, "ARCHIVE_INVALID_DATE");
    assert.equal(payload.message.includes(repo), false, "standalone JSON error message must redact the raw repo path");
    assert.equal(payload.message.includes("<repo>"), true);
    assert.equal(`${json.stdout}\n${json.stderr}`.includes(repo), false);

    assert.equal(ARCHIVE_HELP.includes("--redact-paths"), true, "archive help must document --redact-paths");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.10 Slice 2: auditPromptHygiene scans active prompt surfaces for foreign-term leaks, negative density, and oversized cards", () => {
  const repo = tempDir("v1310-prompt-hygiene-");
  try {
    writeFile(repo, "AGENTS.md", "# Agents\n\nVerify live state first and always record evidence.\n");
    writeFile(repo, "orchestrator/workflows/wakeup.md", "```text\nObjective: supervise and verify live state.\n```\n");
    writeFile(repo, "orchestrator/skills/demo/SKILL.md", "---\nname: demo\ndescription: Use when demo.\n---\n# Demo\n\nPrefer pointers over inline prose.\n");
    writeFile(repo, "harness/skills/demo/SKILL.md", "---\nname: demo\ndescription: Use when demo.\n---\n# Demo\n\nRun verification.\n");
    writeFile(repo, "harness/templates/TEMPLATE.md", "Keep prompts pointer-first.\n");
    writeFile(repo, "docs/reference/requirements/operator-words.md", "NEVER edit this mirror; ACME foreign-looking historical text.\n");
    writeFile(repo, "docs/releases/v1.3.9.md", "NEVER mention ACME in archived release notes.\n");

    const clean = auditPromptHygiene(repo, { strict: true });
    assert.equal(clean.ok, true, JSON.stringify(clean.findings));
    assert.equal(clean.filesScanned, 5, "only active prompt/skill/workflow/template surfaces are scanned");
    assert.equal(clean.cardsScanned, 1);
    assert.deepEqual(clean.findings, []);

    const foreignCfg = { audit: { promptHygiene: { foreignProjectTerms: ["Acme", "go"] } } };
    writeFile(repo, "harness/templates/TEMPLATE.md", "Keep Acme and ACMECORP workflows; Google stays clean.\n");
    const leaked = auditPromptHygiene(repo, { ...foreignCfg, strict: true });
    assert.equal(leaked.ok, false);
    const leaks = leaked.findings.filter((f) => f.code === "PROMPT_FOREIGN_TERM_LEAK");
    assert.deepEqual(leaks.map((f) => `${f.file}:${f.line}:${f.term}`), ["harness/templates/TEMPLATE.md:1:Acme"]);

    const negHeavy = Array.from({ length: 13 }, (_, i) => `NEVER edit frozen file ${i}.`).join("\n");
    writeFile(repo, "AGENTS.md", `# Agents\n\n${negHeavy}\n`, "utf8");
    const dense = auditPromptHygiene(repo, { strict: true });
    assert.equal(dense.ok, false);
    const density = dense.findings.find((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY");
    assert.ok(density, "prohibition-heavy prompt must trigger density finding");
    assert.equal(density.file, "AGENTS.md");
    assert.equal(density.bareNegativeLines, 13);
    assert.equal(density.instructionLines, 13);
    assert.equal(density.ratio, 1);

    writeFile(repo, "AGENTS.md", "# Agents\n\nNever edit frozen files; always prefer pointers instead.\n");
    const paired = auditPromptHygiene(repo, { strict: true });
    assert.equal(paired.findings.some((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY"), false, "paired positive alternative must clear density");

    const ratioLines = [
      "NEVER alter config.",
      "DO NOT touch frozen files.",
      "FORBIDDEN: edit schema.",
      "MUST NOT delete ledger.",
      "Always verify.",
      "Prefer pointers.",
      "Verify evidence.",
    ].join("\n");
    writeFile(repo, "AGENTS.md", `# Agents\n\n${ratioLines}\n`, "utf8");
    const ratioDense = auditPromptHygiene(repo, { strict: true });
    const ratioFinding = ratioDense.findings.find((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY");
    assert.ok(ratioFinding, "four bare lines among seven instruction lines must exceed ratio");
    assert.equal(ratioFinding.bareNegativeLines, 4);
    assert.equal(ratioFinding.instructionLines, 7);
    assert.equal(ratioFinding.ratio > 0.35, true);

    writeFile(repo, "orchestrator/workflows/wakeup.md", `\`\`\`text\n${"x".repeat(13000)}\n\`\`\`\n`, "utf8");
    const oversized = auditPromptHygiene(repo, { strict: true });
    const card = oversized.findings.find((f) => f.code === "PROMPT_OVERSIZED_INLINE_CARD");
    assert.ok(card);
    assert.equal(card.file, "orchestrator/workflows/wakeup.md");
    assert.equal(card.line, 1);
    assert.equal(card.chars, 13000);
    assert.equal(card.limit, DEFAULT_HARNESS_CONFIG.audit.promptHygiene.maxInlinePromptChars);
    assert.match(card.message, /pointer-first semantic skill/i);
    const configured = auditPromptHygiene(repo, { audit: { promptHygiene: { maxInlinePromptChars: 100 } }, strict: true });
    assert.equal(configured.findings.some((f) => f.code === "PROMPT_OVERSIZED_INLINE_CARD" && f.limit === 100), true);

    const disabled = auditPromptHygiene(repo, { audit: { promptHygiene: { enabled: false } }, strict: true });
    assert.equal(disabled.ok, true);
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.findings.length, 0);

    for (const bad of [
      { enabled: "yes" },
      { foreignProjectTerms: "Acme" },
      { foreignProjectTerms: [123] },
      { maxNegativeConstraintRatio: 0 },
      { maxNegativeConstraintRatio: 1.5 },
      { maxNegativeLines: 0 },
      { maxInlinePromptChars: 1.5 },
    ]) {
      assert.throws(
        () => auditPromptHygiene(repo, { audit: { promptHygiene: bad } }),
        (err) => err instanceof HarnessConfigError,
        JSON.stringify(bad),
      );
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.10 Slice 2: auditPromptHygiene passes this repository cleanly and config deep-merges with documented defaults", () => {
  const result = auditPromptHygiene(REPO_ROOT, { strict: true });
  assert.equal(result.ok, true, JSON.stringify(result.findings.slice(0, 5)));
  assert.equal(result.findings.length, 0);
  assert.ok(result.filesScanned >= 5);
  assert.ok(result.cardsScanned >= 1);

  assert.deepEqual(DEFAULT_HARNESS_CONFIG.audit.promptHygiene, {
    enabled: true,
    foreignProjectTerms: [],
    maxNegativeConstraintRatio: 0.35,
    maxNegativeLines: 12,
    maxInlinePromptChars: 1800,
  });
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.audit.defaultOnWiring, {
    enabled: true,
    include: ["harness/tools", "installer", "bin", "scripts"],
    exclude: ["**/*.test.mjs"],
    allowPatterns: [],
  });
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.sessionHealth, {
    maxCronRuns: 100,
    maxCronItems: 1500,
    protectedCronWorktreeBranches: [
      "^(?:feat/)?t3-cron-supervisor$",
      "(?:^|[/-])cron(?:-supervisor)?$",
    ],
  });
  const example = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "harness", "templates", ".agent-harness.example.json"), "utf8"));
  assert.deepEqual(example.audit, DEFAULT_HARNESS_CONFIG.audit);
  assert.deepEqual(example.sessionHealth, DEFAULT_HARNESS_CONFIG.sessionHealth);
  const cfgDoc = fs.readFileSync(path.join(REPO_ROOT, "docs", "reference", "configuration.md"), "utf8");
  for (const key of ["audit.promptHygiene", "audit.defaultOnWiring", "sessionHealth", "maxCronRuns", "maxCronItems", "protectedCronWorktreeBranches", "maxNegativeConstraintRatio", "maxNegativeLines", "maxInlinePromptChars"]) {
    assert.equal(cfgDoc.includes(key), true, `configuration reference must document ${key}`);
  }

  const repo = tempDir("v1310-prompt-hygiene-cfg-");
  try {
    writeFile(repo, ".agent-harness.json", JSON.stringify({
      audit: { promptHygiene: { foreignProjectTerms: ["Acme"], maxNegativeLines: 7 } },
      sessionHealth: { maxCronRuns: 12 },
    }));
    const merged = loadHarnessConfig(repo);
    assert.deepEqual(merged.audit.promptHygiene, {
      enabled: true,
      foreignProjectTerms: ["Acme"],
      maxNegativeConstraintRatio: 0.35,
      maxNegativeLines: 7,
      maxInlinePromptChars: 1800,
    });
    assert.deepEqual(merged.sessionHealth, {
      maxCronRuns: 12,
      maxCronItems: 1500,
      protectedCronWorktreeBranches: DEFAULT_HARNESS_CONFIG.sessionHealth.protectedCronWorktreeBranches,
    });
    validateHarnessConfig(structuredClone(DEFAULT_HARNESS_CONFIG));
    for (const patch of [
      { sessionHealth: null },
      { sessionHealth: { maxCronRuns: 0 } },
      { sessionHealth: { maxCronItems: 1.5 } },
      { sessionHealth: { protectedCronWorktreeBranches: "cron" } },
      { sessionHealth: { protectedCronWorktreeBranches: ["("] } },
      { audit: { promptHygiene: null } },
      { audit: { promptHygiene: { maxNegativeConstraintRatio: 0 } } },
    ]) {
      assert.throws(
        () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), ...patch }),
        (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG",
        JSON.stringify(patch),
      );
    }
    const unknown = detectUnknownConfigKeys({
      audit: { promptHygiene: { enabled: true, bogus: 1 } },
      sessionHealth: { maxCronRuns: 3, bogus: 2 },
    });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.unknownKeys.some((entry) => entry.path === "audit.promptHygiene.bogus"), true);
    assert.equal(unknown.unknownKeys.some((entry) => entry.path === "sessionHealth.bogus"), true);
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("v1.3.10 Slice 2: audit Stage 4 and doctor surface prompt-hygiene findings advisory by default and fail closed under --strict", () => {
  const repo = tempDir("v1310-prompt-hygiene-cli-");
  try {
    writeFile(repo, "AGENTS.md", `# Agents\n\n${Array.from({ length: 13 }, (_, i) => `NEVER edit frozen file ${i}.`).join("\n")}\n`);
    fs.mkdirSync(path.join(repo, ".cache"), { recursive: true });
    const advisoryAudit = runCli(["harness/tools/overwatch.mjs", "audit", "--repo", repo, "--stage", "invariants", "--json"]);
    assert.equal(advisoryAudit.status, 0, advisoryAudit.stderr);
    const advisoryPayload = JSON.parse(advisoryAudit.stdout);
    const advisoryStage = advisoryPayload.stages.find((s) => s.id === "invariants");
    assert.equal(advisoryStage.status, "WARN");
    assert.equal(advisoryStage.promptHygiene.findings.some((f) => f.code === "PROMPT_NEGATIVE_CONSTRAINT_DENSITY"), true);
    assert.match(advisoryStage.detail, /promptHygiene=1/);
    assert.equal(advisoryStage.metrics.promptHygiene, 1);

    const strictAudit = runCli(["harness/tools/overwatch.mjs", "audit", "--repo", repo, "--stage", "invariants", "--strict", "--json"]);
    assert.equal(strictAudit.status, 1, strictAudit.stderr);
    const strictPayload = JSON.parse(strictAudit.stdout);
    const strictStage = strictPayload.stages.find((s) => s.id === "invariants");
    assert.equal(strictStage.status, "FAIL");
    assert.equal(strictStage.findings.some((line) => line.includes("PROMPT_NEGATIVE_CONSTRAINT_DENSITY")), true);

    const advisoryDoctor = runCli(["harness/tools/overwatch.mjs", "doctor", "--repo", repo, "--redact-paths", "--json"]);
    const advisoryDoctorPayload = JSON.parse(advisoryDoctor.stdout);
    const warnCheck = advisoryDoctorPayload.checks.find((c) => c.name === "prompt-hygiene");
    assert.equal(warnCheck.status, "WARN");
    assert.match(warnCheck.detail, /PROMPT_NEGATIVE_CONSTRAINT_DENSITY/);
    assert.equal(advisoryDoctor.status, 1, "doctor without a git repo still fails node/git environment checks as before");

    const strictDoctor = runCli(["harness/tools/overwatch.mjs", "doctor", "--repo", repo, "--redact-paths", "--strict", "--json"]);
    const strictDoctorPayload = JSON.parse(strictDoctor.stdout);
    assert.equal(strictDoctorPayload.checks.find((c) => c.name === "prompt-hygiene").status, "FAIL");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});
