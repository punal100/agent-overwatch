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
  }

  const cliDocPath = path.join(repoRoot, "docs", "reference", "cli-tools.md");
  if (!fs.existsSync(cliDocPath)) {
    errors.push("Missing docs/reference/cli-tools.md.");
  } else {
    const cliDoc = fs.readFileSync(cliDocPath, "utf8");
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
      for (let i = 0; i < lines.length; i++) {
        if (/[ \t]+$/.test(lines[i])) {
          errors.push(`${rel}:${i + 1} contains trailing whitespace (.editorconfig violation).`);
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
