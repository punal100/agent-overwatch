import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyReleaseIntegrity } from "../scripts/verify-release.mjs";
import { PACKAGE_VERSION } from "../installer/version.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("release integrity, SemVer tag parity, 100% CLI/config documentation coverage, and zero private/GSD/Blender references pass", () => {
  assert.equal(PACKAGE_VERSION, "1.1.0");
  const okRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: `v${PACKAGE_VERSION}` });
  assert.equal(okRes.ok, true, `release errors: ${okRes.errors.join("; ")}`);

  const mismatchRes = verifyReleaseIntegrity({ repoRoot: REPO_ROOT, expectedTag: "v9.9.9" });
  assert.equal(mismatchRes.ok, false);
  assert.match(mismatchRes.errors.join(" "), /does not match package\.json version/);

  // Full-tree zero private / GSD / Blender / local-PC leak invariant
  const forbiddenPatterns = [
    { label: "gsd reference", re: /\bgsd\b|open-gsd|gsd-core/i },
    { label: "blender reference", re: /\bblender\b/i },
    { label: "local Windows path", re: /[A-Z]:\\(?:Projects|Users|Program Files|Windows)\\/i },
    { label: "workstation hostname", re: /\bDESKTOP-[A-Z0-9]{4,}\b/ },
    { label: "private repo or model endpoint", re: /VisionMonitor|HardwareDefect|PortableVision|MiniCPM|jewelguard|9router|deepseek-v4|Dev_Punal|30\s*TB/i },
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
