import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  loadHarnessConfig,
  resolveToolFilesForCockpit,
  readToolManifest,
  inspectManagedBlock,
  sha256File,
} from "../scripts/agent/harness-config.mjs";
import { auditDocs } from "../scripts/agent/audit-guard.mjs";
import { scanTrackedFilesForPrivacy } from "../scripts/agent/privacy-scan.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("overwatch config, core tool manifest, managed AGENTS.md block, audit-guard, and privacy-scan pass", () => {
  const cfg = loadHarnessConfig(REPO_ROOT);
  const expectedTools = resolveToolFilesForCockpit(cfg.cockpit);
  for (const name of expectedTools) {
    const toolPath = path.join(REPO_ROOT, "scripts", "agent", name);
    assert.equal(fs.existsSync(toolPath), true, `Missing core tool scripts/agent/${name}`);
  }

  const manifestState = readToolManifest(REPO_ROOT);
  assert.equal(manifestState.present, true, "Missing .agent-harness.manifest.json");
  assert.equal(manifestState.valid, true, `Invalid manifest: ${manifestState.error}`);
  for (const name of expectedTools) {
    const rel = `scripts/agent/${name}`;
    const entry = manifestState.manifest.files[rel];
    assert.ok(entry && typeof entry.sha256 === "string", `Manifest missing hash for ${rel}`);
    assert.equal(sha256File(path.join(REPO_ROOT, rel)), entry.sha256.toLowerCase(), `Hash mismatch for ${rel}`);
  }

  const agentsPath = path.join(REPO_ROOT, "AGENTS.md");
  assert.equal(fs.existsSync(agentsPath), true, "Missing AGENTS.md");
  const block = inspectManagedBlock(fs.readFileSync(agentsPath, "utf8"));
  assert.equal(block.malformed, false, `Malformed AGENTS.md managed block: ${block.reason}`);
  assert.equal(block.hasStart && block.hasEnd, true, "AGENTS.md must include overwatch managed block markers");

  const audit = auditDocs(REPO_ROOT);
  assert.equal(audit.owUnder15KB, true, `operator-words.md exceeds configured byte cap (${audit.owSize} B)`);
  assert.deepEqual(audit.aiPackets || [], []);
  assert.deepEqual(audit.brokenLinks, []);
  assert.deepEqual(audit.leaks, []);
  assert.deepEqual(audit.encodingIssues, []);
  assert.deepEqual(audit.forbiddenTerms || [], []);

  const privacy = scanTrackedFilesForPrivacy(REPO_ROOT, { trackedOnly: true });
  assert.equal(privacy.truncated, false, "privacy-scan truncated before scanning all findings");
  assert.deepEqual(privacy.findings, []);
});
