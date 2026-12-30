#!/usr/bin/env node
// Release, documentation coverage, and EditorConfig hygiene verifier (zero dependencies, pure 7-bit ASCII).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DEFAULT_HARNESS_CONFIG, cleanGitEnv, isMainModule, loadHarnessConfig } from "../harness/tools/harness-config.mjs";
import { scanTrackedFilesForPrivacy } from "../harness/tools/privacy-scan.mjs";
import { auditDiataxis } from "../harness/tools/audit-guard.mjs";
import { VALID_HARNESSES } from "../installer/install.mjs";

const MAX_SKILL_LINES = 240;
const MAX_SKILL_BYTES = 12288;
const MAX_SKILL_REFERENCE_LINES = 120;
const MAX_SKILL_REFERENCE_BYTES = 8192;
const MAX_GLOBAL_SKILL_LINES = 150;
const MAX_GLOBAL_SKILL_BYTES = 6144;
const CURRENT_RELEASE_VERSION = "1.6.3";
const V1310_RELEASE_DOC_REL = "docs/releases/v1.3.10.md";
const V1310_PROMPT_GUIDE_REL = "docs/how-to/operator-prompting-guide.md";
const V1310_TEST_SUITE_REL = "tests/v1310-prompt-hygiene-and-t3-efficiency.test.mjs";
const V1311_RELEASE_DOC_REL = "docs/releases/v1.3.11.md";
const V1311_PROMPT_GUIDE_REL = "docs/how-to/operator-prompting-guide.md";
const V1311_TEST_SUITE_REL = "tests/v1311-release.test.mjs";
const V140_RELEASE_DOC_REL = "docs/releases/v1.4.0.md";
const V140_TEST_SUITE_REL = "tests/v140-release.test.mjs";
const V140_TEST_SUITES = [
  "tests/v140-core.test.mjs",
  "tests/v140-templates-skills.test.mjs",
  "tests/v140-web-skills.test.mjs",
  "tests/v140-release.test.mjs",
];
const V150_RELEASE_DOC_REL = "docs/releases/v1.5.0.md";
const V151_RELEASE_DOC_REL = "docs/releases/v1.5.1.md";
const V152_RELEASE_DOC_REL = "docs/releases/v1.5.2.md";
const V153_RELEASE_DOC_REL = "docs/releases/v1.5.3.md";
const V150_TEST_SUITE_REL = "tests/v150-gsd-companion.test.mjs";
const V160_RELEASE_DOC_REL = "docs/releases/v1.6.0.md";
const V161_RELEASE_DOC_REL = "docs/releases/v1.6.1.md";
const V162_RELEASE_DOC_REL = "docs/releases/v1.6.2.md";
const V163_RELEASE_DOC_REL = "docs/releases/v1.6.3.md";
const V160_TEST_SUITE_REL = "tests/v160-remediation-tracks.test.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function hasLocalGitTag(repoRoot, tagName) {
  // Strip every repo-redirecting variable in GIT_INHERITED_ENV_KEYS (GIT_DIR, GIT_WORK_TREE,
  // GIT_INDEX_FILE, GIT_COMMON_DIR, GIT_OBJECT_DIRECTORY, GIT_ALTERNATE_OBJECT_DIRECTORIES) so an
  // inherited hook environment can never point tag discovery at another repository.
  const env = cleanGitEnv();
  try {
    const out = execFileSync("git", ["tag", "-l", tagName], {
      cwd: repoRoot,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    return out.split(/\r?\n/).map((line) => line.trim()).includes(tagName);
  } catch {
    return false;
  }
}

function collectSkillBundleErrors(repoRoot) {
  const errors = [];
  const skillsDir = path.join(repoRoot, "orchestrator", "skills");
  if (!fs.existsSync(skillsDir) || !fs.statSync(skillsDir).isDirectory()) return errors;
  const supervisorNames = new Set([
    "pre-live-audit.md",
    "supervision-check.md",
    "research-and-plan.md",
    "hourly-wakeup.md",
    "unattended-wakeup.md",
    "deep-compliance-audit.md",
    "init-t3-supervisor.md",
  ]);
  const positionalRe = /\brun [1-8]\b|\bWorkflow 0\d\b|(?:^|[\/\s`(])0[1-8]-[a-z]/m;
  const forbiddenTermRe = /Web [Ss]kills?|Required Web|standing Web [Ss]kills?/;
  const forbiddenCouplingRe = /(agent-overwatch|overwatch\.mjs|agent-harness)/i;
  const versionGateRe = /v1\.\d+\.\d+/;
  // Fail closed across every Markdown file under orchestrator/skills (including nested
  // references) so bundled Web skills stay tool-agnostic.
  const skillMarkdownFiles = [];
  const walkSkillsMarkdown = (dir) => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) walkSkillsMarkdown(full);
      else if (item.isFile() && item.name.toLowerCase().endsWith(".md")) skillMarkdownFiles.push(full);
    }
  };
  walkSkillsMarkdown(skillsDir);
  for (const full of skillMarkdownFiles.sort()) {
    const rel = path.relative(repoRoot, full).replace(/\\/g, "/");
    const raw = fs.readFileSync(full, "utf8");
    const coupling = raw.match(forbiddenCouplingRe);
    if (coupling) {
      errors.push(`${rel} must stay tool-agnostic (found forbidden coupling term "${coupling[0]}").`);
    }
  }
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(skillsDir, entry.name);
    const skillRel = `orchestrator/skills/${entry.name}/SKILL.md`;
    const skillPath = path.join(skillDir, "SKILL.md");
    if (!fs.existsSync(skillPath)) {
      errors.push(`Missing skill file "${skillRel}".`);
      continue;
    }
    const files = [skillRel];
    const refsDir = path.join(skillDir, "references");
    if (fs.existsSync(refsDir) && fs.statSync(refsDir).isDirectory()) {
      for (const ref of fs.readdirSync(refsDir).sort()) {
        if (ref.endsWith(".md")) files.push(`orchestrator/skills/${entry.name}/references/${ref}`);
      }
    }
    const referenced = new Set();
    for (const rel of files) {
      const full = path.join(repoRoot, ...rel.split("/"));
      const raw = fs.readFileSync(full, "utf8");
      if (!/^[\x00-\x7F]*$/.test(raw)) errors.push(`${rel} must stay pure 7-bit ASCII.`);
      if (raw.includes("\r")) errors.push(`${rel} must use LF line endings only.`);
      if (forbiddenTermRe.test(raw)) errors.push(`${rel} must use Skills terminology (removed Web Skills phrasing).`);
      if (versionGateRe.test(raw)) errors.push(`${rel} must use version-neutral agent-harness gates (found v1.x tag).`);
      if (rel.endsWith(`/supervisor-workflows/SKILL.md`) || rel.includes(`/supervisor-workflows/references/`)) {
        if (positionalRe.test(raw)) errors.push(`${rel} must not contain positional workflow numbering.`);
      }
      if (rel.endsWith("/SKILL.md")) {
        const lines = raw.replace(/\r\n/g, "\n").split("\n");
        const lineCount = raw.endsWith("\n") ? lines.length - 1 : lines.length;
        if (lineCount > MAX_SKILL_LINES) errors.push(`${rel} must stay at or under ${MAX_SKILL_LINES} lines (found ${lineCount}).`);
        if (Buffer.byteLength(raw, "utf8") > MAX_SKILL_BYTES) errors.push(`${rel} must stay at or under ${MAX_SKILL_BYTES} bytes.`);
        if (!/^---\n[\s\S]*?\n---\n/.test(raw)) errors.push(`${rel} must open with YAML frontmatter.`);
        const desc = raw.match(/^description:\s*(.+)$/m);
        if (!desc || desc[1].trim().length >= 260) errors.push(`${rel} must carry a 1-sentence description under 260 chars.`);
      } else if (rel.includes("/references/") && rel.endsWith(".md")) {
        const lines = raw.replace(/\r\n/g, "\n").split("\n");
        const lineCount = raw.endsWith("\n") ? lines.length - 1 : lines.length;
        if (lineCount > MAX_SKILL_REFERENCE_LINES) errors.push(`${rel} must stay at or under ${MAX_SKILL_REFERENCE_LINES} lines (found ${lineCount}).`);
        if (Buffer.byteLength(raw, "utf8") > MAX_SKILL_REFERENCE_BYTES) errors.push(`${rel} must stay at or under ${MAX_SKILL_REFERENCE_BYTES} bytes.`);
      }
      for (const match of raw.matchAll(/\]\(([^)]+)\)/g)) {
        const target = match[1].trim();
        if (!target || target.startsWith("#") || /^(?:https?|mailto):/i.test(target)) continue;
        const clean = target.split("#")[0];
        if (!clean.toLowerCase().endsWith(".md")) continue;
        const resolved = path.resolve(path.dirname(full), ...clean.split(/[\\/]/));
        const relResolved = path.relative(repoRoot, resolved).replace(/\\/g, "/");
        if (relResolved.startsWith("..") || path.isAbsolute(relResolved)) {
          errors.push(`${rel} links outside the repository: ${target}`);
          continue;
        }
        if (!fs.existsSync(resolved)) errors.push(`${rel} links a missing reference: ${target}`);
        if (rel.endsWith("/SKILL.md") && clean.includes("references/")) {
          referenced.add(path.posix.basename(clean));
        }
      }
    }
    if (files.length > 1) {
      for (const rel of files.slice(1)) {
        const name = path.posix.basename(rel);
        if (!referenced.has(name)) errors.push(`${rel} is an orphan reference (not linked from ${skillRel}).`);
      }
    }
    if (entry.name === "supervisor-workflows") {
      const actual = files.slice(1).map((rel) => path.posix.basename(rel)).sort();
      const expected = [...supervisorNames].sort();
      if (actual.length !== expected.length || actual.some((name, index) => name !== expected[index])) {
        errors.push(`orchestrator/skills/supervisor-workflows/references must contain exactly: ${expected.join(", ")}.`);
      }
    }
  }
  return errors;
}

function hasSkillReferenceAnnotation(line) {
  const withoutLinks = String(line).replace(/\[[^\]]*\]\([^)]*\)/g, " ");
  const cleaned = withoutLinks
    .replace(/[`*_~>[\]()|:;,.!?\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned.match(/[A-Za-z0-9]/g) || []).length >= 3;
}

function collectGlobalSkillBundleErrors(repoRoot) {
  const errors = [];
  const skillsDir = path.join(repoRoot, "harness", "skills");
  if (!fs.existsSync(skillsDir) || !fs.statSync(skillsDir).isDirectory()) return errors;
  const forbiddenTermRe = /Web [Ss]kills?|Required Web|standing Web [Ss]kills?/;
  const versionGateRe = /v1\.\d+\.\d+/;
  const positionalRe = /\brun [1-8]\b|\bWorkflow 0\d\b|(?:^|[\/\s`(])0[1-8]-[a-z]/m;
  const dirs = fs.readdirSync(skillsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));
  if (dirs.length === 0) {
    errors.push("harness/skills must contain canonical overwatch-* skill bundles.");
    return errors;
  }
  for (const entry of dirs) {
    const skillDir = path.join(skillsDir, entry.name);
    const skillRel = `harness/skills/${entry.name}/SKILL.md`;
    const skillPath = path.join(skillDir, "SKILL.md");
    if (!fs.existsSync(skillPath)) {
      errors.push(`Missing global skill file "${skillRel}".`);
      continue;
    }
    const files = [skillRel];
    const refsDir = path.join(skillDir, "references");
    if (fs.existsSync(refsDir) && fs.statSync(refsDir).isDirectory()) {
      for (const refEntry of fs.readdirSync(refsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (refEntry.isDirectory()) {
          errors.push(`harness/skills/${entry.name}/references/${refEntry.name} must stay 1-level-deep (nested reference directory forbidden).`);
        } else if (refEntry.isFile() && refEntry.name.endsWith(".md")) {
          files.push(`harness/skills/${entry.name}/references/${refEntry.name}`);
        }
      }
    }
    const referenced = new Set();
    for (const rel of files) {
      const full = path.join(repoRoot, ...rel.split("/"));
      const raw = fs.readFileSync(full, "utf8");
      if (!/^[\x00-\x7F]*$/.test(raw)) errors.push(`${rel} must stay pure 7-bit ASCII.`);
      if (raw.includes("\r")) errors.push(`${rel} must use LF line endings only.`);
      if (forbiddenTermRe.test(raw)) errors.push(`${rel} must use Skills terminology (removed Web Skills phrasing).`);
      if (versionGateRe.test(raw)) errors.push(`${rel} must use version-neutral agent-harness gates (found v1.x tag).`);
      if (positionalRe.test(raw)) errors.push(`${rel} must not contain positional workflow numbering.`);
      if (rel.endsWith("/SKILL.md")) {
        const lines = raw.replace(/\r\n/g, "\n").split("\n");
        const lineCount = raw.endsWith("\n") ? lines.length - 1 : lines.length;
        if (lineCount > MAX_GLOBAL_SKILL_LINES) {
          errors.push(`${rel} must stay at or under ${MAX_GLOBAL_SKILL_LINES} lines (found ${lineCount}).`);
        }
        if (Buffer.byteLength(raw, "utf8") > MAX_GLOBAL_SKILL_BYTES) {
          errors.push(`${rel} must stay at or under ${MAX_GLOBAL_SKILL_BYTES} bytes.`);
        }
        const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n/);
        if (!fmMatch) {
          errors.push(`${rel} must open with YAML frontmatter.`);
        } else {
          const nameLine = fmMatch[1].match(/^name:\s*(.+)$/m);
          if (!nameLine || nameLine[1].trim() !== entry.name) {
            errors.push(`${rel} frontmatter name must match directory "${entry.name}".`);
          }
        }
        const desc = raw.match(/^description:\s*(.+)$/m);
        if (!desc || desc[1].trim().length >= 260 || desc[1].trim().split(/\.\s+/).length > 1) {
          errors.push(`${rel} must carry a 1-sentence description under 260 chars.`);
        }
        for (const line of lines) {
          for (const match of line.matchAll(/\]\(([^)]+)\)/g)) {
            const target = match[1].trim();
            if (!target || target.startsWith("#") || /^(?:https?|mailto):/i.test(target)) continue;
            const clean = target.split("#")[0].trim();
            if (!clean.toLowerCase().endsWith(".md")) continue;
            const normalized = clean.replace(/\\/g, "/").replace(/^\.\//, "");
            const resolved = path.resolve(path.dirname(full), ...clean.split(/[\\/]/));
            const relResolved = path.relative(repoRoot, resolved).replace(/\\/g, "/");
            if (relResolved.startsWith("..") || path.isAbsolute(relResolved)) {
              errors.push(`${rel} links outside the repository: ${target}`);
              continue;
            }
            if (!fs.existsSync(resolved)) errors.push(`${rel} links a missing reference: ${target}`);
            if (normalized.startsWith("references/")) {
              if (!/^references\/[^/]+\.md$/.test(normalized)) {
                errors.push(`${rel} reference link must stay 1-level-deep (references/<file>.md): ${target}`);
              }
              if (!hasSkillReferenceAnnotation(line)) {
                errors.push(`${rel} reference link must be annotated with what it contains and when to load it: ${target}`);
              }
              referenced.add(path.posix.basename(clean));
            }
          }
        }
      } else {
        for (const match of raw.matchAll(/\]\(([^)]+)\)/g)) {
          const target = match[1].trim();
          if (!target || target.startsWith("#") || /^(?:https?|mailto):/i.test(target)) continue;
          const clean = target.split("#")[0].trim();
          if (!clean.toLowerCase().endsWith(".md")) continue;
          errors.push(`${rel} must stay 1-level-deep (references must not link other Markdown files): ${target}`);
        }
      }
    }
    if (files.length > 1) {
      for (const rel of files.slice(1)) {
        const name = path.posix.basename(rel);
        if (!referenced.has(name)) errors.push(`${rel} is an orphan reference (not linked from ${skillRel}).`);
      }
    }
  }
  return errors;
}

export function verifyReleaseIntegrity({
  repoRoot = REPO_ROOT,
  expectedTag = null,
  allowUntagged = false,
  requireGitTag = false,
} = {}) {
  const errors = [];
  const pkgPath = path.join(repoRoot, "package.json");
  if (!fs.existsSync(pkgPath)) {
    return { ok: false, version: null, errors: ["Missing package.json"] };
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const version = pkg.version;

  if (!version || !SEMVER_RE.test(version)) {
    errors.push(`package.json version "${version}" is not valid Semantic Versioning 2.0.0.`);
  }
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    errors.push("package.json must maintain zero runtime dependencies.");
  }
  if (!pkg.engines || pkg.engines.node !== ">=20.0.0") {
    errors.push('package.json engines.node must be ">=20.0.0".');
  }
  if (expectedTag && expectedTag !== `v${version}`) {
    errors.push(`Git tag "${expectedTag}" does not match package.json version "v${version}".`);
  } else if (expectedTag && requireGitTag && !allowUntagged && !hasLocalGitTag(repoRoot, expectedTag)) {
    errors.push(`Git tag "${expectedTag}" does not exist locally (re-run with --allow-untagged before tagging).`);
  }

  for (const entry of pkg.files || []) {
    if (entry.startsWith("!")) continue;
    const clean = entry.replace(/\/+$/, "");
    if (!fs.existsSync(path.join(repoRoot, clean))) {
      errors.push(`package.json "files" entry "${entry}" does not exist on disk.`);
    }
  }
  if (fs.existsSync(path.join(repoRoot, "orchestrator", "skills"))) {
    if (!(pkg.files || []).includes("orchestrator/")) {
      errors.push('package.json "files" must ship "orchestrator/" so skill references are packaged.');
    }
    for (const err of collectSkillBundleErrors(repoRoot)) errors.push(err);
  }
  if (fs.existsSync(path.join(repoRoot, "gsd-companion"))) {
    if (!(pkg.files || []).includes("gsd-companion/")) {
      errors.push('package.json "files" must ship "gsd-companion/" so the lean GSD companion kit is packaged.');
    }
  }
  if (fs.existsSync(path.join(repoRoot, "harness", "skills"))) {
    if (!(pkg.files || []).includes("harness/")) {
      errors.push('package.json "files" must ship "harness/" so global role skills are packaged.');
    }
    for (const err of collectGlobalSkillBundleErrors(repoRoot)) errors.push(err);
  }

  const changelogPath = path.join(repoRoot, "CHANGELOG.md");
  if (!fs.existsSync(changelogPath)) {
    errors.push("Missing CHANGELOG.md.");
  } else {
    const cl = fs.readFileSync(changelogPath, "utf8");
    if (!cl.includes("Keep a Changelog")) errors.push("CHANGELOG.md must declare Keep a Changelog convention.");
    if (!cl.includes("Semantic Versioning")) errors.push("CHANGELOG.md must declare Semantic Versioning adherence.");
    if (!/^## \[Unreleased\]$/m.test(cl)) errors.push("CHANGELOG.md must include an ## [Unreleased] section.");
    const escVer = String(version).replace(/\./g, "\\.");
    if (!new RegExp(`^## \\[${escVer}\\] - \\d{4}-\\d{2}-\\d{2}$`, "m").test(cl)) {
      errors.push(`CHANGELOG.md missing dated heading "## [${version}] - YYYY-MM-DD".`);
    }
    if (!new RegExp(`^\\[Unreleased\\]: https://github\\.com/.+/compare/v${escVer}\\.\\.\\.HEAD$`, "m").test(cl)) {
      errors.push(`CHANGELOG.md missing "[Unreleased]" compare reference link anchored at v${version}.`);
    }
    if (!new RegExp(`^\\[${escVer}\\]: https://github\\.com/.+/releases/tag/v${escVer}$`, "m").test(cl)) {
      errors.push(`CHANGELOG.md missing "[${version}]" release tag reference link.`);
    }
  }

  const releaseNoteRel = `docs/releases/v${version}.md`;
  const releaseNotePath = path.join(repoRoot, releaseNoteRel);
  if (!fs.existsSync(releaseNotePath)) {
    errors.push(`Missing curated release notes file "${releaseNoteRel}".`);
  } else {
    const rn = fs.readFileSync(releaseNotePath, "utf8");
    for (const requiredSection of [
      "## Release Highlights",
      "## Install & Quickstart",
      "## Architecture & Subsystem Notes",
      "## Safety, Governance & Invariants",
      "## Compatibility & Verification Matrix",
    ]) {
      if (!rn.includes(requiredSection)) {
        errors.push(`${releaseNoteRel} missing required section "${requiredSection}".`);
      }
    }
  }

  if (version === "1.3.10") {
    for (const [rel, label] of [
      [V1310_RELEASE_DOC_REL, "v1.3.10 curated release notes"],
      [V1310_PROMPT_GUIDE_REL, "operator prompting guide"],
      [V1310_TEST_SUITE_REL, "v1.3.10 prompt-hygiene/T3-efficiency test suite"],
    ]) {
      if (!fs.existsSync(path.join(repoRoot, rel))) {
        errors.push(`Missing ${label} at "${rel}".`);
      }
    }
    const guidePath = path.join(repoRoot, V1310_PROMPT_GUIDE_REL);
    if (fs.existsSync(guidePath)) {
      const guide = fs.readFileSync(guidePath, "utf8");
      for (const requiredSection of [
        "## How to Write Lean & Mean Prompts",
        "## Prompt Engineering Best-Practices Scorecard",
        "## Ready-to-Use Lean `@skill` Prompt Library",
        "## Self-Check Command",
      ]) {
        if (!guide.includes(requiredSection)) {
          errors.push(`${V1310_PROMPT_GUIDE_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "4-part formula",
        "@supervisor-workflows",
        "auditPromptHygiene()",
        "PROMPT_OVERSIZED_INLINE_CARD",
        "PROMPT_NEGATIVE_CONSTRAINT_DENSITY",
        "PROMPT_FOREIGN_TERM_LEAK",
        "maxInlinePromptChars",
      ]) {
        if (!guide.includes(token)) errors.push(`${V1310_PROMPT_GUIDE_REL} missing required token "${token}".`);
      }
    }
    const v1310TestPath = path.join(repoRoot, V1310_TEST_SUITE_REL);
    if (fs.existsSync(v1310TestPath)) {
      const suite = fs.readFileSync(v1310TestPath, "utf8");
      if (!suite.includes('from "node:test"')) errors.push(`${V1310_TEST_SUITE_REL} must be a node:test suite.`);
    }
    if (!pkg.scripts || typeof pkg.scripts.test !== "string" || !pkg.scripts.test.includes(V1310_TEST_SUITE_REL)) {
      errors.push(`package.json scripts.test must include "${V1310_TEST_SUITE_REL}".`);
    }
  }

  if (version === CURRENT_RELEASE_VERSION) {
    for (const [rel, label] of [
      [V1311_RELEASE_DOC_REL, "v1.3.11 curated release notes"],
      [V1311_PROMPT_GUIDE_REL, "operator prompting guide"],
      [V1311_TEST_SUITE_REL, "v1.3.11 release test suite"],
    ]) {
      if (!fs.existsSync(path.join(repoRoot, rel))) {
        errors.push(`Missing ${label} at "${rel}".`);
      }
    }
    const v1311ReleasePath = path.join(repoRoot, V1311_RELEASE_DOC_REL);
    if (fs.existsSync(v1311ReleasePath)) {
      const notes = fs.readFileSync(v1311ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V1311_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "P27",
        "Default-ON",
        "auditDefaultOnWiring",
        "audit.defaultOnWiring",
        "DEFAULT_ON_WIRING_VIOLATION",
        "default-on-allow",
        "runtimeProof",
        "hosts",
        "requireAccelerator",
        "requiredRuntimes",
        "minGpuUtilizationPercent",
        "proofPath",
        "maxProofAgeHours",
        "RUNTIME_PROOF_MISSING",
        "RUNTIME_PROOF_INVALID",
        "RUNTIME_PROOF_MISSING_HOST",
        "RUNTIME_PROOF_STALE",
        "RUNTIME_ACCELERATOR_UNLINKED",
        "RUNTIME_GPU_IDLE",
        "RUNTIME_CPU_FALLBACK",
        "Never-Blame-Input",
        "Cold-Start Launchability",
        "--successor-running",
        "SUCCESSOR_NOT_RUNNING",
        "--violation",
        "VIOLATION_ESCALATION_REQUIRED",
        "violationStreak",
        "violationCode",
        "--lock-tier",
        "--provider-override",
        "--unlock",
        "--dry-run",
        "lockedTier",
        "providerOverride",
        "repo-local-lock",
        "MODEL_TIER_LOCKED",
        "MODEL_TIER_UNLOCKED",
        "<= 12-15",
        "Always allow",
        "<= 20",
        "100+",
        "v1.3.10 R3 P3",
        "runtimeMode",
        "five standing Skills",
        "tests/v1311-release.test.mjs",
      ]) {
        if (!notes.includes(token)) errors.push(`${V1311_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v1311TestPath = path.join(repoRoot, V1311_TEST_SUITE_REL);
    if (fs.existsSync(v1311TestPath)) {
      const suite = fs.readFileSync(v1311TestPath, "utf8");
      if (!suite.includes('from "node:test"')) errors.push(`${V1311_TEST_SUITE_REL} must be a node:test suite.`);
    }
    if (!pkg.scripts || typeof pkg.scripts.test !== "string" || !pkg.scripts.test.includes(V1311_TEST_SUITE_REL)) {
      errors.push(`package.json scripts.test must include "${V1311_TEST_SUITE_REL}".`);
    }
  }

  if (version === CURRENT_RELEASE_VERSION) {
    for (const [rel, label] of [
      [V140_RELEASE_DOC_REL, "v1.4.0 curated release notes"],
      [V140_TEST_SUITE_REL, "v1.4.0 release test suite"],
    ]) {
      if (!fs.existsSync(path.join(repoRoot, rel))) {
        errors.push(`Missing ${label} at "${rel}".`);
      }
    }
    const v140ReleasePath = path.join(repoRoot, V140_RELEASE_DOC_REL);
    if (fs.existsSync(v140ReleasePath)) {
      const notes = fs.readFileSync(v140ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V140_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "P27",
        "Lean Fast-Ship",
        "sub-5s",
        "<5s",
        "git diff --check",
        "privacy scan",
        "targeted tests",
        "audit --strict",
        "doctor --strict",
        "Diataxis",
        "Drive workspace scans",
        "milestone/release",
        "swarmRequireVerifier: false",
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
        "tracked-source mtime <= binary mtime",
        "git ls-files",
        "excluding generated build manifests",
        ".cache/build-stamp.json",
        "input tree/dirty hash",
        "artifact SHA-256",
        "never walk gitignored paths",
        "never stamp only HEAD SHA",
        "HEAD SHA",
        "fresh-artifact",
        "--artifact",
        "--stamp",
        "--write",
        "--exclude",
        "FRESH_ARTIFACT_OK",
        "BUILD_STAMP_MISSING",
        "BUILD_STAMP_INVALID",
        "ARTIFACT_MISSING",
        "ARTIFACT_SHA_MISMATCH",
        "INPUT_TREE_CHANGED",
        "SOURCE_NEWER_THAN_ARTIFACT",
        "P29",
        "P30",
        "mtimeDriftOnly",
        "strictMtime",
        "--strict-mtime",
        "gitlink",
        "submodule",
        "lstat",
        "stream-hash",
        "4 MiB",
        "HTTP 530",
        "Error 1033",
        "cloudflared",
        "30-60s",
        "Always-ON Single T3-Side Skeptical Supervisor",
        "15m",
        "everyMs: 900000",
        "seven semantic",
        "init-t3-supervisor",
        "column-0 /goal",
        "delegate_task",
        "role trap",
        "role omitted or general",
        "VIOLATION",
        "2-tool",
        "run_command",
        "write_file",
        "read_image disabled",
        "exact image filename(s)",
        "Drive path(s)",
        "paste into chat",
        "never base64-stream",
        "summary.md",
        "results/",
        "operator image-paste",
        "20-prompt",
        "SESSION_ROTATION_REQUIRED",
        "RESEARCH_STALE",
        "sessionActive",
        "frozenTelemetry",
        "mid-wave rotation",
        "t3_thread_list",
        "before settle",
        "Start-Sleep",
        "t3_thread_wait",
        "polling loops",
        "bounded retry",
        "KV-cache",
        "<= 80",
        "<= 4096",
        "240",
        "12288",
        "120",
        "8192",
        "tool-agnostic",
        "agent-overwatch",
        "overwatch.mjs",
        "agent-harness",
        "supervisor-workflows",
        "de-hardcode",
        "runtimeProof",
        "enabled: false",
        "requireAccelerator",
        "requiredRuntimes",
        "generic runtime capabilities",
        "no GPU assumptions",
        "forbiddenArtifactExts",
        "buildGateScripts",
        "cmakeGateScripts",
        "deprecated alias",
        "generic generated-build exclusions",
        "native /goal",
        "OpenCode/Codex/Claude",
        "/goal <pointer>",
        "<=500",
        "4,000",
        "[/goal](slashCommand;goal)",
        "/goal pause",
        "/goal resume",
        "/goal clear",
        "<=3",
        "disjoint",
        "single-owner hotspot config files",
        "package.json",
        "build configs",
        "schemas",
        "dependency-ordered sequential merges",
        "frontend/backend",
        ".cache/briefs/",
        "tests/v140-core.test.mjs",
        "tests/v140-templates-skills.test.mjs",
        "tests/v140-web-skills.test.mjs",
        "tests/v140-release.test.mjs",
        "docs/releases/v1.4.0.md",
        "15,360",
        "2026-12-19",
        "verify-release.mjs --tag v1.4.0 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V140_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v140TestPath = path.join(repoRoot, V140_TEST_SUITE_REL);
    if (fs.existsSync(v140TestPath)) {
      const suite = fs.readFileSync(v140TestPath, "utf8");
      if (!suite.includes('from "node:test"')) errors.push(`${V140_TEST_SUITE_REL} must be a node:test suite.`);
    }
    if (!pkg.scripts || typeof pkg.scripts.test !== "string") {
      errors.push(`package.json scripts.test must include "${V140_TEST_SUITE_REL}".`);
    } else {
      for (const rel of V140_TEST_SUITES) {
        if (!pkg.scripts.test.includes(rel)) {
          errors.push(`package.json scripts.test must include "${rel}".`);
        }
      }
    }

    for (const [rel, label] of [
      [V150_RELEASE_DOC_REL, "v1.5.0 curated release notes"],
      [V151_RELEASE_DOC_REL, "v1.5.1 curated release notes"],
      [V152_RELEASE_DOC_REL, "v1.5.2 curated release notes"],
      [V153_RELEASE_DOC_REL, "v1.5.3 curated release notes"],
      [V150_TEST_SUITE_REL, "v1.5.3 GSD companion test suite"],
      [V160_RELEASE_DOC_REL, "v1.6.0 curated release notes"],
      [V161_RELEASE_DOC_REL, "v1.6.1 curated release notes"],
      [V162_RELEASE_DOC_REL, "v1.6.2 curated release notes"],
      [V163_RELEASE_DOC_REL, "v1.6.3 curated release notes"],
      [V160_TEST_SUITE_REL, "v1.6.0 remediation tracks test suite"],
      ["docs/reference/maintainer-coding-standard.md", "v1.5.1 repository maintainer coding standard"],
      ["docs/reference/requirements/operator-words-part-2.md", "v1.5.1 active operator-words part 2 shard"],
      ["docs/reference/requirements/operator-words-part-3.md", "v1.6.0 active operator-words part 3 shard"],
      ["docs/reference/cause-effect-and-operator-words-matrix.md", "v1.6.0 cause-effect and operator-words matrix"],
      ["docs/reference/operator-words-compliance-ledger.md", "v1.6.0 operator-words compliance ledger"],
      ["docs/research/2026-12-28-9h-unattended-gsd-postmortem-audit.md", "v1.6.0 unattended GSD post-mortem audit"],
      ["docs/research/2026-12-29-delusional-prompting-and-blind-skill-evals.md", "v1.6.2 Track 14 delusional prompting and blind eval research brief"],
      ["docs/research/2026-12-30-blind-qa-telemetry-and-anti-impossible-hard-brakes.md", "v1.6.3 Track 15 Blind QA telemetry and anti-impossible hard-brakes brief"],
      ["gsd-companion/docs/authoring-guide.md", "v1.6.2 positive GSD companion authoring guide"],
      ["gsd-companion/skills/INSTRUCTIONS-FOR-GEMINI.md", "v1.6.2 Gemini Saved Info instructions"],
      ["gsd-companion/skills/supervising-cockpit/SKILL.md", "v1.6.2 supervising-cockpit Web skill"],
      ["gsd-companion/skills/supervising-cockpit/references/routing-and-gates.md", "v1.6.2 supervising-cockpit routing reference"],
      ["gsd-companion/skills/supervising-cockpit/references/session-handoff.md", "v1.6.2 lean handoff context-dump reference"],
      ["gsd-companion/skills/auditing-visual-ui/SKILL.md", "v1.6.2 auditing-visual-ui Web skill"],
      ["gsd-companion/skills/syncing-drive-research/SKILL.md", "v1.6.2 syncing-drive-research Web skill"],
      ["gsd-companion/local-skills/orchestrating-gsd/SKILL.md", "v1.6.2 local orchestrating-gsd skill"],
      ["gsd-companion/local-skills/verifying-live-ui/SKILL.md", "v1.6.2 local verifying-live-ui skill"],
      ["gsd-companion/local-skills/verifying-live-ui/references/layered-qa-and-telemetry.md", "v1.6.3 Track 15 layered QA and fail-closed telemetry reference"],
      ["gsd-companion/local-skills/improving-autonomously/SKILL.md", "v1.6.2 local improving-autonomously skill"],
      ["gsd-companion/local-skills/improving-autonomously/references/autonomous-loop.md", "v1.6.2 autonomous self-improve loop reference"],
      ["gsd-companion/local-skills/improving-autonomously/references/feasibility-and-circuit-breakers.md", "v1.6.3 Track 15 feasibility and circuit-breakers reference"],
      ["gsd-companion/templates/testing-and-verification/README.md", "v1.6.0 drop-in testing and verification pack"],
      ["gsd-companion/prompts/web/launch-self-improvement.md", "v1.6.2 launch-self-improvement Web prompt"],
      ["gsd-companion/prompts/web/handoff-dump.md", "v1.6.2 handoff-dump Web prompt"],
      ["gsd-companion/prompts/web/handoff-resume.md", "v1.6.2 handoff-resume Web prompt"],
      ["gsd-companion/prompts/web/approve-execution.md", "v1.6.2 approve-execution Web prompt"],
      ["gsd-companion/prompts/web/probe-and-triage-ui.md", "v1.6.2 probe-and-triage-ui Web prompt"],
      ["gsd-companion/prompts/web/reconstruct-requirements.md", "v1.6.2 reconstruct-requirements Web prompt"],
      ["gsd-companion/prompts/web/audit-wiring.md", "v1.6.2 audit-wiring Web prompt"],
      ["gsd-companion/prompts/web/audit-test-cache.md", "v1.6.2 audit-test-cache Web prompt"],
      ["gsd-companion/prompts/web/check-workstation.md", "v1.6.2 check-workstation Web prompt"],
      ["gsd-companion/prompts/web/cleanup-codebase.md", "v1.6.2 cleanup-codebase Web prompt"],
      ["gsd-companion/prompts/web/cleanup-threads.md", "v1.6.2 cleanup-threads Web prompt"],
      ["gsd-companion/prompts/web/launch-experiment.md", "v1.6.2 launch-experiment Web prompt"],
      ["gsd-companion/prompts/web/split-workstreams.md", "v1.6.2 split-workstreams Web prompt"],
      ["gsd-companion/prompts/web/upgrade-gsd.md", "v1.6.2 upgrade-gsd Web prompt"],
      ["gsd-companion/prompts/t3/improve-autonomously.md", "v1.6.2 improve-autonomously T3 prompt"],
      ["gsd-companion/prompts/t3/probe-and-fix-ui.md", "v1.6.2 probe-and-fix-ui T3 prompt"],
      ["gsd-companion/prompts/t3/audit-wiring.md", "v1.6.2 audit-wiring T3 prompt"],
      ["gsd-companion/prompts/t3/run-experiment.md", "v1.6.2 run-experiment T3 prompt"],
      ["gsd-companion/prompts/t3/split-workstreams.md", "v1.6.2 split-workstreams T3 prompt"],
      ["docs/research/2026-12-27-operator-goal-prompts-sanitized-archive.md", "v1.5.1 sanitized operator prompt archive"],
      ["docs/research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md", "v1.5.1 gsd-core prompting & upgrade guideline"],
    ]) {
      if (!fs.existsSync(path.join(repoRoot, rel))) {
        errors.push(`Missing ${label} at "${rel}".`);
      }
    }
    const v163ReleasePath = path.join(repoRoot, V163_RELEASE_DOC_REL);
    if (fs.existsSync(v163ReleasePath)) {
      const notes = fs.readFileSync(v163ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V163_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "Turn 2",
        "P65",
        "P66",
        "P67",
        "CE-69",
        "CE-70",
        "CE-74",
        "layered-qa-and-telemetry.md",
        "feasibility-and-circuit-breakers.md",
        "2026-12-30-blind-qa-telemetry-and-anti-impossible-hard-brakes.md",
        "INSTRUCTIONS-FOR-GEMINI.md",
        "recorded_clicks > 0",
        "INFEASIBLE",
        "K=2",
        "YES/NO/PARTIAL",
        "verify-release.mjs --tag v1.6.3 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V163_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v162ReleasePath = path.join(repoRoot, V162_RELEASE_DOC_REL);
    if (fs.existsSync(v162ReleasePath)) {
      const notes = fs.readFileSync(v162ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V162_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "skill-frontmatter-and-gerund-errors",
        "anti-bloat-skill-caps",
        "planning-config-schema-errors",
        "autonomous-delusional-loop-errors",
        "parallelism-and-host-saturation-errors",
        "lean-handoff-dump-errors",
        "gsd-companion/local-skills/improving-autonomously/",
        "gsd-companion/skills/supervising-cockpit/references/session-handoff.md",
        "gsd-companion/docs/authoring-guide.md",
        "gsd-companion/prompts/web/handoff-dump.md",
        "gsd-companion/prompts/web/launch-self-improvement.md",
        "gsd-companion/prompts/t3/improve-autonomously.md",
        "docs/reference/cause-effect-and-operator-words-matrix.md",
        "docs/reference/operator-words-compliance-ledger.md",
        "docs/research/2026-12-29-delusional-prompting-and-blind-skill-evals.md",
        "operator-words-part-3.md",
        "P58",
        "P59",
        "P60",
        "P61",
        "P62",
        "P63",
        "P64",
        "verify-release.mjs --tag v1.6.2 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V162_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v161ReleasePath = path.join(repoRoot, V161_RELEASE_DOC_REL);
    if (fs.existsSync(v161ReleasePath)) {
      const notes = fs.readFileSync(v161ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V161_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "native-workflow-load-errors",
        "checklist-split-and-cap-errors",
        "e2e-breadth-and-guard-errors",
        "native-agents-md-hygiene-errors",
        "gsd-core-usage-accuracy-errors",
        "commit-message-hygiene-errors",
        "gsd-companion/local-skill/local-orchestrator/",
        "gsd-companion/local-skill/e2e-human-verifier/",
        "docs/reference/cause-effect-and-operator-words-matrix.md",
        "docs/reference/operator-words-compliance-ledger.md",
        "operator-words-part-3.md",
        "P52",
        "P55",
        "P56",
        "P57",
        "verify-release.mjs --tag v1.6.1 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V161_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v160ReleasePath = path.join(repoRoot, V160_RELEASE_DOC_REL);
    if (fs.existsSync(v160ReleasePath)) {
      const notes = fs.readFileSync(v160ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V160_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "anti-parrot-saved-info-errors",
        "hardcoded-env-hits",
        "authentic-e2e-standard-errors",
        "fitment-audit-coverage-errors",
        "session-cap-governance-errors",
        "dropin-e2e-nitpick-kit-errors",
        "gsd-companion/skills/INSTRUCTIONS-FOR-GEMINI.md",
        "gsd-companion/local-skill/gsd-local-orchestrator/SKILL.md",
        "gsd-companion/local-skill/gsd-e2e-human-verifier/SKILL.md",
        "gsd-companion/templates/testing-and-verification/README.md",
        "gsd-companion/prompts/web/codebase-fitment-audit.md",
        "gsd-companion/prompts/t3/goal-fitment-audit.md",
        "docs/reference/cause-effect-and-operator-words-matrix.md",
        "docs/reference/operator-words-compliance-ledger.md",
        "operator-words-part-3.md",
        "P43",
        "P51",
        "verify-release.mjs --tag v1.6.0 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V160_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v153ReleasePath = path.join(repoRoot, V153_RELEASE_DOC_REL);
    if (fs.existsSync(v153ReleasePath)) {
      const notes = fs.readFileSync(v153ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V153_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "version-tag-hits",
        "test-cache-audit",
        "fresh-pc-readiness",
        "code-cleanup",
        "gsd-companion/prompts/web/test-cache-audit.md",
        "gsd-companion/prompts/web/fresh-pc-readiness.md",
        "gsd-companion/prompts/web/code-cleanup.md",
        "Test Graduation & Runner/CI Wiring",
        "operator-words-part-2.md",
        "P40",
        "P42",
        "verify-release.mjs --tag v1.5.3 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V153_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v152ReleasePath = path.join(repoRoot, V152_RELEASE_DOC_REL);
    if (fs.existsSync(v152ReleasePath)) {
      const notes = fs.readFileSync(v152ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V152_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "approve-exec",
        "gsd-companion/prompts/web/approve-exec.md",
        "state.validate --strict",
        'scope === "complete"',
        "fails_when",
        "{PROJECT.md,STATE.md,config.json}",
        "ws-equals-hits",
        "bad-opencode-install",
        "operator-words-part-2.md",
        "P38",
        "verify-release.mjs --tag v1.5.2 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V152_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v151ReleasePath = path.join(repoRoot, V151_RELEASE_DOC_REL);
    if (fs.existsSync(v151ReleasePath)) {
      const notes = fs.readFileSync(v151ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V151_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "docs/reference/maintainer-coding-standard.md",
        "gsd-companion/DO-AND-DONT.md",
        "operator-words-part-2.md",
        "thread-cleanup",
        "experiment-launch",
        "workstream-split",
        "gsd-upgrade",
        "goal-research-exp",
        "goal-workstream-split",
        "2026-12-27-operator-goal-prompts-sanitized-archive.md",
        "2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md",
        "verify-release.mjs --tag v1.5.1 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V151_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v150ReleasePath = path.join(repoRoot, V150_RELEASE_DOC_REL);
    if (fs.existsSync(v150ReleasePath)) {
      const notes = fs.readFileSync(v150ReleasePath, "utf8");
      for (const requiredSection of [
        "## Release Highlights",
        "## Install & Quickstart",
        "## Architecture & Subsystem Notes",
        "## Safety, Governance & Invariants",
        "## Compatibility & Verification Matrix",
      ]) {
        if (!notes.includes(requiredSection)) {
          errors.push(`${V150_RELEASE_DOC_REL} missing required section "${requiredSection}".`);
        }
      }
      for (const token of [
        "gsd-companion/",
        "@opengsd/gsd-core",
        "build-and-check.mjs",
        "3,600",
        "4,000",
        "t3_queue",
        "tests/v150-gsd-companion.test.mjs",
        "verify-release.mjs --tag v1.5.0 --allow-untagged",
      ]) {
        if (!notes.includes(token)) errors.push(`${V150_RELEASE_DOC_REL} missing required token "${token}".`);
      }
    }
    const v150TestPath = path.join(repoRoot, V150_TEST_SUITE_REL);
    if (fs.existsSync(v150TestPath)) {
      const suite = fs.readFileSync(v150TestPath, "utf8");
      if (!suite.includes('from "node:test"')) errors.push(`${V150_TEST_SUITE_REL} must be a node:test suite.`);
    }
    if (!pkg.scripts || typeof pkg.scripts.test !== "string" || !pkg.scripts.test.includes(V150_TEST_SUITE_REL)) {
      errors.push(`package.json scripts.test must include "${V150_TEST_SUITE_REL}".`);
    }
    const v160TestPath = path.join(repoRoot, V160_TEST_SUITE_REL);
    if (fs.existsSync(v160TestPath)) {
      const suite = fs.readFileSync(v160TestPath, "utf8");
      if (!suite.includes('from "node:test"')) errors.push(`${V160_TEST_SUITE_REL} must be a node:test suite.`);
    }
    if (!pkg.scripts || typeof pkg.scripts.test !== "string" || !pkg.scripts.test.includes(V160_TEST_SUITE_REL)) {
      errors.push(`package.json scripts.test must include "${V160_TEST_SUITE_REL}".`);
    }
  }

  // Documentation coverage invariant: every config key, CLI verb/flag, and harness adapter must be documented.
  const cfgDocPath = path.join(repoRoot, "docs", "reference", "configuration.md");
  if (!fs.existsSync(cfgDocPath)) {
    errors.push("Missing docs/reference/configuration.md.");
  } else {
    const cfgDoc = fs.readFileSync(cfgDocPath, "utf8");
    for (const key of Object.keys(DEFAULT_HARNESS_CONFIG)) {
      if (!cfgDoc.includes(`\`${key}\``)) {
        errors.push(`Undocumented DEFAULT_HARNESS_CONFIG key "${key}" in docs/reference/configuration.md.`);
      }
    }
    for (const key of ["maxAgentsMdBytes", "maxLivingDocBytes", "livingDocs", "maxSkillLines", "maxSkillBytes", "customChecks", "allowRules", "ignorePathRegexes", "operatorWordsPath", "archiveDir", "requirementDir", "goalPromptsPath", "defaultOnWiring", "include", "exclude", "allowPatterns", "DEFAULT_ON_WIRING_VIOLATION", "default-on-allow", "runtimeProof", "hosts", "requireAccelerator", "requiredRuntimes", "minGpuUtilizationPercent", "proofPath", "maxProofAgeHours", "RUNTIME_PROOF_MISSING", "RUNTIME_PROOF_INVALID", "RUNTIME_PROOF_MISSING_HOST", "RUNTIME_PROOF_STALE", "RUNTIME_ACCELERATOR_UNLINKED", "RUNTIME_GPU_IDLE", "RUNTIME_CPU_FALLBACK", "lockedTier", "providerOverride", "repo-local-lock", "MODEL_TIER_LOCKED", "MODEL_TIER_UNLOCKED", "SUCCESSOR_NOT_RUNNING", "VIOLATION_ESCALATION_REQUIRED", "violationStreak", "violationCode", "buildGateScripts", "cmakeGateScripts", "forbiddenArtifactExts", "deprecated alias", "generic runtime capabilities", "no GPU assumptions", "fresh-artifact", "--artifact", "--stamp", "--write", "--exclude", "--strict-mtime", "FRESH_ARTIFACT_OK", "BUILD_STAMP_MISSING", "BUILD_STAMP_INVALID", "ARTIFACT_MISSING", "ARTIFACT_SHA_MISMATCH", "INPUT_TREE_CHANGED", "SOURCE_NEWER_THAN_ARTIFACT", "FRESH_ARTIFACT_INVALID_ARGS", "FRESH_ARTIFACT_ERROR", ".cache/build-stamp.json", "inputTreeHash", "git ls-files", "tracked-source mtime <= binary mtime", "never walk gitignored paths", "HEAD SHA", "mtimeDriftOnly", "strictMtime", "gitlink", "submodule", "lstat", "stream", "4 MiB"]) {
      if (!cfgDoc.includes(key)) {
        errors.push(`Undocumented nested config key "${key}" in docs/reference/configuration.md.`);
      }
    }
  }

  const cliDocPath = path.join(repoRoot, "docs", "reference", "cli-tools.md");
  if (!fs.existsSync(cliDocPath)) {
    errors.push("Missing docs/reference/cli-tools.md.");
  } else {
    const cliDocParts = [fs.readFileSync(cliDocPath, "utf8")];
    const cliRefDir = path.join(repoRoot, "docs", "reference", "cli");
    if (fs.existsSync(cliRefDir) && fs.statSync(cliRefDir).isDirectory()) {
      for (const entry of fs.readdirSync(cliRefDir).sort()) {
        if (!entry.endsWith(".md")) continue;
        const partPath = path.join(cliRefDir, entry);
        if (fs.statSync(partPath).isFile()) cliDocParts.push(fs.readFileSync(partPath, "utf8"));
      }
    }
    const cliDoc = cliDocParts.join("\n");
    for (const token of [
      "agent-overwatch init",
      "agent-overwatch adopt",
      "agent-overwatch upgrade",
      "agent-overwatch verify",
      "agent-overwatch audit",
      "agent-overwatch prompt",
      "agent-overwatch session-record",
      "agent-overwatch doctor",
      "agent-overwatch version",
      "--version",
      "--target",
      "--cockpit",
      "--harness",
      "--with-docs",
      "--with-tests",
      "--include-legacy",
      "--dry-run",
      "--force",
      "--yes",
      "--min-free-gib",
      "--draft",
      "--send",
      "--recall",
      "--min-age-sec",
      "--immediate",
      "inbox-watchdog.mjs",
      "query-reqs.mjs",
      "code-outline.mjs",
      "record-prompt.mjs",
      "audit-guard.mjs",
      "harness-config.mjs",
      "privacy-scan.mjs",
      "fs-git-safety.mjs",
      "control-plane.mjs",
      "cli-ux.mjs",
      "opencode-ctl.mjs",
      "t3-ctl.mjs",
      "swarm-plan.mjs",
      "--lane-files",
      "--touched-files",
      "drive-code-sync.mjs",
      "--allow-dirty",
      "--check-dedupe",
      "--write-complete",
      "--no-receipt",
      "--drive-stop-on-upload-limit",
      "--no-stop-on-upload-limit",
      "--skip-rclone-check",
      "overwatch.mjs",
      "overwatch.mjs verify",
      "overwatch.mjs audit",
      "overwatch.mjs prompt",
      "web-instructions",
      "web-handoff",
      "overwatch.mjs session-record",
      "--consecutive-failures",
      "--record-failure",
      "--reset-failures",
      "--error-signature",
      "--checkpoint-sha",
      "--state-signature",
      "--head-sha",
      "--compacted",
      "--queued-stale",
      "cron-governance",
      "build-cache-env",
      "stale-worktrees",
      "git-locks",
      "config-keys",
      "git-hooks",
      "--no-color",
      "bench-scale.mjs",
      "overwatch.mjs init",
      "overwatch.mjs adopt",
      "overwatch.mjs upgrade",
      "--stage",
      "--kind",
      "--brief-out",
      "--pointer",
      "--diataxis",
      "--allow-untagged",
      "--skip-hooks",
      "--skip-verify",
      "--repo",
      "--dir",
      "--model",
      "--url",
      "--transport",
      "--bin",
      "--t3-bin",
      "--workspace",
      "--base-ref",
      "--plan",
      "--phase",
      "--pressure",
      "--scouts",
      "--apply",
      "--decision",
      "--keep",
      "--remote",
      "--max-mib",
      "--wait-sec",
      "--pacer-min-sleep",
      "--ag-home",
      "--index",
      "--yellow",
      "--red",
      "--strict",
      "privacy.allowRules",
      "privacy.ignorePathRegexes",
      "audit.customChecks",
      "requirements",
      'mode: "steer"',
      "handled-callback",
      "schemaVersion",
      "DRIVE_CODE_RECEIPT_LEGACY_SCHEMA",
      "manifest-clean",
      "upstreamShaParity",
      "--dedupe-mode list",
      "--audit-workspace",
      "--max-doc-bytes",
      "--max-dir-files",
      "--fixture",
      "auditDriveWorkspace",
      "DRIVE_MISSING_INDEX_MD",
      "DRIVE_MISSING_DOCS_FOLDER",
      "DRIVE_NON_MARKDOWN_DOC",
      "DRIVE_DUPLICATE_STEM_FORMATS",
      "DRIVE_DOC_MONOLITH_OR_CATCHALL",
      "DRIVE_MISSING_COMPLETE_MARKER",
      "INDEX.md",
      "rclone lsjson",
      "maxLivingDocBytes",
      "livingDocs",
      "maxAgentsMdBytes",
      "maxSkillLines",
      "maxSkillBytes",
      "agent-overwatch archive",
      "archive",
      "overwatch.mjs archive",
      "duplicate-skill-dirs",
      "agents-md-hygiene",
      "living-doc-bloat",
      "skill-spec-hygiene",
      "LIVING_DOC_BLOAT",
      "supervisor-workflows",
      "references/pre-live-audit.md",
      "agent-harness",
      "skills-sync.mjs",
      "agent-overwatch skills sync",
      "agent-overwatch skills list",
      "skills sync",
      "overwatch.mjs skills",
      ".overwatch-skills-manifest.json",
      "repo-guardrails",
      "repo-ui-audit",
      "models",
      "overwatch.mjs models",
      "--tier",
      "--all",
      "--verify",
      "--redact",
      "--local-config",
      "--t3-settings",
      "MODEL_TIER_UNRESOLVED",
      "MODEL_TIER_MISMATCH",
      "LOCAL_CONFIG_TRACKED",
      ".agent-harness.local.json",
      "cron",
      "OVERWATCH_MODEL_CRON",
      "rcloneConfigPath",
      "midwaveLagWarnHours",
      "DRIVE_CODE_MIDWAVE_LAG",
      "--cron-runs",
      "--cron-items",
      "CRON_ROTATION_DUE",
      "maxCronRuns",
      "maxCronItems",
      "protectedCronWorktreeBranches",
      "prompt-hygiene",
      "auditPromptHygiene",
      "PROMPT_FOREIGN_TERM_LEAK",
      "PROMPT_NEGATIVE_CONSTRAINT_DENSITY",
      "PROMPT_OVERSIZED_INLINE_CARD",
      "maxInlinePromptChars",
      "foreignProjectTerms",
      "operator-prompting-guide.md",
      "--lock-tier",
      "--provider-override",
      "--unlock",
      "lock-tier",
      "provider-override",
      "lockedTier",
      "providerOverride",
      "repo-local-lock",
      "MODEL_TIER_LOCKED",
      "MODEL_TIER_UNLOCKED",
      "defaultOnWiring",
      "auditDefaultOnWiring",
      "audit.defaultOnWiring",
      "DEFAULT_ON_WIRING_VIOLATION",
      "default-on-wiring",
      "default-on-allow",
      "runtimeProof",
      "hosts",
      "requireAccelerator",
      "requiredRuntimes",
      "minGpuUtilizationPercent",
      "proofPath",
      "maxProofAgeHours",
      "RUNTIME_PROOF_MISSING",
      "RUNTIME_PROOF_INVALID",
      "RUNTIME_PROOF_MISSING_HOST",
      "RUNTIME_PROOF_STALE",
      "RUNTIME_ACCELERATOR_UNLINKED",
      "RUNTIME_GPU_IDLE",
      "RUNTIME_CPU_FALLBACK",
      "--successor-running",
      "--violation",
      "SUCCESSOR_NOT_RUNNING",
      "VIOLATION_ESCALATION_REQUIRED",
      "violationStreak",
      "violationCode",
      "fresh-artifact",
      "overwatch.mjs fresh-artifact",
      "--artifact",
      "--stamp",
      "--stamp <path>",
      "--write",
      "--exclude",
      "--exclude <glob>",
      "buildGateScripts",
      "cmakeGateScripts",
      "forbiddenArtifactExts",
      "generic runtime capabilities",
      "FRESH_ARTIFACT_OK",
      "BUILD_STAMP_MISSING",
      "BUILD_STAMP_INVALID",
      "ARTIFACT_MISSING",
      "ARTIFACT_SHA_MISMATCH",
      "INPUT_TREE_CHANGED",
      "SOURCE_NEWER_THAN_ARTIFACT",
      "FRESH_ARTIFACT_INVALID_ARGS",
      ".cache/build-stamp.json",
      "inputTreeHash",
      "never walks gitignored paths",
      "HEAD SHA",
    ]) {
      if (!cliDoc.includes(token)) {
        errors.push(`Undocumented CLI surface "${token}" in docs/reference/cli-tools.md.`);
      }
    }
    for (const h of VALID_HARNESSES) {
      if (!cliDoc.includes(h)) {
        errors.push(`Undocumented harness option "${h}" in docs/reference/cli-tools.md.`);
      }
    }
  }

  // Full-tree EditorConfig, UTF-8 BOM, JSON validity, and pure-ASCII .mjs hygiene check.
  function walkHygiene(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".temp" || entry.name === ".cache") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkHygiene(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const rel = path.relative(repoRoot, full).replace(/\\/g, "/");
      const raw = fs.readFileSync(full, "utf8");
      if (raw.charCodeAt(0) === 0xFEFF) errors.push(`${rel} contains a UTF-8 BOM.`);
      if (raw.length > 0 && !raw.endsWith("\n")) errors.push(`${rel} missing final newline.`);
      const lines = raw.replace(/\r\n/g, "\n").split("\n");
      const allowVerbatimTrailingWhitespace = rel === "docs/reference/requirements/operator-words.md";
      for (let i = 0; i < lines.length; i++) {
        if (/[ \t]+$/.test(lines[i])) {
          if (!allowVerbatimTrailingWhitespace) {
            errors.push(`${rel}:${i + 1} contains trailing whitespace (.editorconfig violation).`);
          }
          break;
        }
      }
      if (rel.endsWith(".json")) {
        try {
          JSON.parse(raw);
        } catch (err) {
          errors.push(`${rel} is not valid JSON: ${err.message}`);
        }
      }
      if (rel.endsWith(".mjs") && !rel.endsWith(".test.mjs")) {
        if (/[^\x00-\x7F]/.test(raw)) {
          errors.push(`${rel} contains non-ASCII characters (use \\uXXXX escapes).`);
        }
      }
    }
  }
  walkHygiene(repoRoot);

  // Scaffold config parity: every default key must be present in the example file.
  const examplePath = path.join(repoRoot, "harness", "templates", ".agent-harness.example.json");
  if (!fs.existsSync(examplePath)) {
    errors.push("Missing harness/templates/.agent-harness.example.json.");
  } else {
    try {
      const example = JSON.parse(fs.readFileSync(examplePath, "utf8").replace(/^\uFEFF/, ""));
      for (const key of Object.keys(DEFAULT_HARNESS_CONFIG)) {
        if (!Object.prototype.hasOwnProperty.call(example, key)) {
          errors.push(`Scaffold config is missing "${key}".`);
        }
      }
    } catch (err) {
      errors.push(`harness/templates/.agent-harness.example.json is invalid: ${err.message}`);
    }
  }

  // Strict Diataxis documentation structure check (when enabled in .agent-harness.json).
  const cfg = loadHarnessConfig(repoRoot);
  let diataxis = null;
  if (cfg.diataxisEnforce) {
    diataxis = auditDiataxis(repoRoot, { cfg });
    if (!diataxis.ok) {
      for (const err of diataxis.errors) errors.push(`Diataxis violation: ${err}`);
    }
  }

  // Public-release privacy scan over every git-tracked file.
  const privacy = scanTrackedFilesForPrivacy(repoRoot, { trackedOnly: true });
  if (privacy.truncated) {
    errors.push("Privacy scan truncated before scanning all findings.");
  }
  for (const finding of privacy.findings.slice(0, 25)) {
    errors.push(`${finding.file}:${finding.line} leaks ${finding.kind} (${finding.detail}).`);
  }
  if (privacy.findings.length > 25) {
    errors.push(`...and ${privacy.findings.length - 25} more privacy findings.`);
  }

  return { ok: errors.length === 0, version, releaseNoteRel, allowUntagged: Boolean(allowUntagged), diataxis, privacy, errors };
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  let expectedTag = null;
  let allowUntagged = false;
  let repoRoot = REPO_ROOT;
  function requireOptValue(flag, idx) {
    const val = args[idx + 1];
    if (val === undefined || val === "" || val.startsWith("-")) {
      console.error(`Error: Missing value for ${flag}.`);
      process.exit(1);
    }
    return val;
  }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--tag") {
      expectedTag = requireOptValue("--tag", i);
      i++;
    } else if (args[i] === "--allow-untagged") {
      allowUntagged = true;
    } else if (args[i] === "--repo") {
      repoRoot = path.resolve(requireOptValue("--repo", i));
      i++;
    } else if (args[i] === "-h" || args[i] === "--help") {
      console.log("Usage: node scripts/verify-release.mjs [--tag vX.Y.Z] [--allow-untagged] [--repo <dir>]");
      process.exit(0);
    } else {
      console.error(`Error: Unknown option "${args[i]}".`);
      process.exit(1);
    }
  }
  const res = verifyReleaseIntegrity({
    repoRoot,
    expectedTag,
    allowUntagged,
    requireGitTag: Boolean(expectedTag) && !allowUntagged,
  });
  if (!res.ok) {
    console.error(`Release verification FAILED for v${res.version}:`);
    for (const e of res.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(
    `Release verification OK: v${res.version} (${res.releaseNoteRel}, coverage=100%, deps=0, ascii-mjs=true, editorconfig=true, diataxis=${res.diataxis ? "strict-ok" : "opt-in"}, privacy=${res.privacy ? res.privacy.filesScanned : 0}-files${res.allowUntagged ? ", untagged-ok" : ""})`,
  );
}
