import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("release integrity, SemVer tag parity, 100% CLI/config documentation coverage, and zero private/GSD/Blender references pass", () => {
  assert.equal(PACKAGE_VERSION, "1.1.8");
  const okRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: `v${PACKAGE_VERSION}` });
  assert.equal(okRes.ok, true, `release errors: ${okRes.errors.join("; ")}`);

  const releaseNotes = fs.readFileSync(path.join(REPO_ROOT, "docs", "releases", "v1.1.8.md"), "utf8");
  for (const token of [
    "OpenCode v2.5+ Native `opencode api` Control Surface",
    "/api/session/active",
    "/api/session/<id>/interrupt",
    "/api/session/<id>/prompt",
    "/api/experimental/session/<id>/context/usage",
    "/api/session/<id>/inbox",
    "/api/session/<id>/permission",
    "/api/session/<id>/form",
    "/api/session/<id>/background",
    "HTTP 405",
    "Single-Flight `rclone` Drive Sync Rule",
    "--transfers 4 --checkers 8 --fast-list",
    "403 userRateLimitExceeded",
    "Ultra-Minimal 3-Tool Remote MCP Profile",
    "`run_command`",
    "`read_image`",
    "`write_file`",
    "job quartet",
    "`95%`",
    "2-tool",
    "`job_id`",
    "`git_*`",
    "0-1 Call-Per-Turn Budget",
    "Zero-Probe / No-Polling Discipline",
    "No standalone `get_system_info` probe",
    "`.cache/`",
    "Initial + In-Between Verbatim Operator-Words Capture",
    "`operator-words-archive/`",
    "`< 15 KB`",
  ]) {
    assert.equal(releaseNotes.includes(token), true, `v1.1.8 release notes missing required token: ${token}`);
  }

  const mismatchRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v9.9.9" });
  assert.equal(mismatchRes.ok, false);
  assert.match(mismatchRes.errors.join(" "), /does not match package\.json version/);

  // Full-tree zero hardcoded private config / local-PC / tool-leak invariant
  const forbiddenPatterns = [
    { label: "gsd reference", re: /\bgsd\b|open-gsd|gsd-core/i },
    { label: "blender reference", re: /\bblender\b/i },
    { label: "local Windows path", re: /[A-Z]:\\(?:Projects|Users|Program Files|Windows)\\/i },
    { label: "workstation hostname", re: /\bDESKTOP-[A-Z0-9]{4,}\b/ },
    { label: "hardcoded provider/model flag", re: /-m\s+['"]?(?!<)[a-z0-9._-]+\/[a-z0-9._-]+(?:#[a-z0-9._-]+)?['"]?/i },
    { label: "hardcoded cloud folder ID", re: /(?:parentId\s*=\s*['"]|--parent\s+)(?!<)[A-Za-z0-9_-]{25,}/ },
    { label: "hardcoded secret or OAuth client ID", re: /(?:ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|[0-9]{6,}-[a-z0-9]{16,}\.apps\.googleusercontent\.com)/i },
  ];

  function scanTree(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".temp") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanTree(full);
      } else if (entry.isFile()) {
        const rel = path.relative(REPO_ROOT, full).replace(/\\/g, "/");
        if (rel === "tests/release.test.mjs") continue;
        const content = fs.readFileSync(full, "utf8");
        for (const { label, re } of forbiddenPatterns) {
          assert.equal(re.test(content), false, `${rel} contains forbidden ${label}`);
        }
      }
    }
  }
  scanTree(REPO_ROOT);
});
