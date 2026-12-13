import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_HARNESS_CONFIG,
  T3_CORE_TOOL_FILES,
  TOOL_FILES,
  MANIFEST_FILENAME,
  loadHarnessConfig,
  validateHarnessConfig,
  HarnessConfigError,
  inspectManagedBlock,
  reconcileManagedBlock,
  sha256File,
  readToolManifest,
} from "../harness/tools/harness-config.mjs";
import { auditDocs } from "../harness/tools/audit-guard.mjs";
import { scanTextForPrivacy, scanTrackedFilesForPrivacy, isPlaceholderPath } from "../harness/tools/privacy-scan.mjs";
import { collectWakeup, formatWakeup, runDoctor, runVerify, formatVerify, runCli as runOverwatchCli } from "../harness/tools/overwatch.mjs";
import { T3_STATUS } from "../harness/tools/t3-ctl.mjs";
import {
  initRepo,
  adoptRepo,
  upgradeRepo,
  checkGitSafety,
  GitSafetyError,
  PACKAGE_VERSION,
} from "../installer/install.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  }).trim();
}

function createTempGitRepo(prefix = "overwatch-v131-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test Operator"]);
  fs.writeFileSync(path.join(dir, "README.md"), "# Sample Repo\n", "utf8");
  git(dir, ["add", "README.md"]);
  git(dir, ["commit", "-m", "chore: initial commit"]);
  return dir;
}

function snapshotTree(rootDir) {
  const files = {};
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const rel = path.relative(rootDir, full).replace(/\\/g, "/");
        files[rel] = fs.readFileSync(full, "utf8");
      }
    }
  }
  walk(rootDir);
  return files;
}

test("v1.3.1 config schema defaults to cockpit=t3, t3.mode=mcp, and validates verifyHooks/privacyAllow/forbiddenHarnessTerms fail-closed", () => {
  assert.equal(DEFAULT_HARNESS_CONFIG.cockpit, "t3");
  assert.equal(DEFAULT_HARNESS_CONFIG.t3.mode, "mcp");
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.verifyHooks, []);
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.privacyAllow, []);
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.forbiddenHarnessTerms, []);

  const valid = validateHarnessConfig({
    ...DEFAULT_HARNESS_CONFIG,
    cockpit: "t3",
    t3: { mode: "mcp" },
    verifyHooks: [
      { name: "smoke", command: "node", args: ["-e", "process.exit(0)"], cwd: ".", timeoutMs: 5000, required: true, enabled: true },
    ],
    privacyAllow: [
      "tests/fixtures/**",
      { file: "tests/win.test.mjs", pattern: "SyntheticDrive", kinds: ["personal-windows-path"], reason: "unit fixture" },
    ],
    forbiddenHarnessTerms: ["legacy-harness-a", "legacy-harness-b"],
  });
  assert.equal(valid.cockpit, "t3");
  assert.equal(valid.t3.mode, "mcp");
  assert.equal(valid.verifyHooks.length, 1);

  const invalidCases = [
    { ...DEFAULT_HARNESS_CONFIG, cockpit: "unknown-cockpit" },
    { ...DEFAULT_HARNESS_CONFIG, t3: "mcp" },
    { ...DEFAULT_HARNESS_CONFIG, t3: { mode: "telnet" } },
    { ...DEFAULT_HARNESS_CONFIG, verifyHooks: "not-array" },
    { ...DEFAULT_HARNESS_CONFIG, verifyHooks: [{ name: "", command: "node" }] },
    { ...DEFAULT_HARNESS_CONFIG, verifyHooks: [{ name: "dup", command: "node" }, { name: "dup", command: "node" }] },
    { ...DEFAULT_HARNESS_CONFIG, verifyHooks: [{ name: "escape", command: "node", cwd: "../outside" }] },
    { ...DEFAULT_HARNESS_CONFIG, verifyHooks: [{ name: "bad-args", command: "node", args: [123] }] },
    { ...DEFAULT_HARNESS_CONFIG, privacyAllow: [{}] },
    { ...DEFAULT_HARNESS_CONFIG, privacyAllow: [{ pattern: "[unclosed" }] },
    { ...DEFAULT_HARNESS_CONFIG, privacyAllow: ["re:[unclosed"] },
    { ...DEFAULT_HARNESS_CONFIG, forbiddenHarnessTerms: [""] },
  ];
  for (const bad of invalidCases) {
    assert.throws(
      () => validateHarnessConfig(bad),
      (err) => err instanceof HarnessConfigError && err.code === "INVALID_HARNESS_CONFIG",
    );
  }
});

test("v1.3.1 managed AGENTS.md block reconciliation preserves project-owned content byte-for-byte and fails closed on malformed markers", () => {
  const v1Block = [
    '<!-- overwatch:managed:start version="1.3.0" -->',
    "# Old Managed Content",
    "<!-- overwatch:managed:end -->",
  ].join("\n");
  const v2Block = [
    '<!-- overwatch:managed:start version="1.3.1" -->',
    "# New Managed Content",
    "<!-- overwatch:managed:end -->",
  ].join("\n");

  const doc = [
    "# Top Project Preamble",
    "Custom top line.",
    "",
    v1Block,
    "",
    "## Project-Specific Rules",
    "- Never touch this custom section.",
    "",
  ].join("\n");

  const updated = reconcileManagedBlock(doc, v2Block);
  assert.equal(updated.status, "updated");
  assert.equal(updated.previousVersion, "1.3.0");
  assert.equal(updated.nextVersion, "1.3.1");
  assert.ok(updated.content.includes("# Top Project Preamble\nCustom top line.\n"));
  assert.ok(updated.content.includes("# New Managed Content"));
  assert.equal(updated.content.includes("# Old Managed Content"), false);
  assert.ok(updated.content.includes("## Project-Specific Rules\n- Never touch this custom section.\n"));

  const idempotent = reconcileManagedBlock(updated.content, v2Block);
  assert.equal(idempotent.status, "unchanged");

  const unmarked = "# Legacy Project Instructions\n- Keep rule A.\n";
  assert.equal(reconcileManagedBlock(unmarked, v2Block, { injectIfMissing: false }).status, "unmarked");
  const injected = reconcileManagedBlock(unmarked, v2Block, { injectIfMissing: true });
  assert.equal(injected.status, "injected");
  assert.ok(injected.content.startsWith('<!-- overwatch:managed:start version="1.3.1" -->'));
  assert.ok(injected.content.includes("# Legacy Project Instructions\n- Keep rule A.\n"));

  assert.throws(
    () => reconcileManagedBlock('<!-- overwatch:managed:start version="1.3.0" -->\n# Missing end\n', v2Block),
    (err) => err instanceof HarnessConfigError && err.code === "MALFORMED_MANAGED_BLOCK",
  );
  assert.throws(
    () => reconcileManagedBlock('<!-- overwatch:managed:end -->\n<!-- overwatch:managed:start version="1.3.0" -->\n', v2Block),
    (err) => err instanceof HarnessConfigError && err.code === "MALFORMED_MANAGED_BLOCK",
  );
});

test("v1.3.1 greenfield init scaffolds T3-only core tools, managed AGENTS.md, manifest, docs, and agentScripts.test.mjs that passes installed overwatch verify", async () => {
  const repo = createTempGitRepo("overwatch-v131-init-");
  try {
    // 1. --dry-run must not mutate anything on disk.
    const beforeDry = snapshotTree(repo);
    const dryOut = [];
    const dryCode = await runOverwatchCli(["init", "--repo", repo, "--cockpit", "t3", "--dry-run", "--json"], {
      out: (line) => dryOut.push(line),
      err: () => {},
    });
    assert.equal(dryCode, 0);
    const dryPayload = JSON.parse(dryOut.at(-1));
    assert.equal(dryPayload.dryRun, true);
    assert.equal(dryPayload.applied, false);
    assert.deepEqual(snapshotTree(repo), beforeDry, "init --dry-run must not create or modify any file");

    // 2. Real greenfield init (defaults to cockpit=t3).
    const initOut = [];
    const initCode = await runOverwatchCli(["init", "--repo", repo, "--json"], {
      out: (line) => initOut.push(line),
      err: () => {},
    });
    assert.equal(initCode, 0);
    const initPayload = JSON.parse(initOut.at(-1));
    assert.equal(initPayload.applied, true);
    assert.equal(initPayload.cockpit, "t3");

    // Verify ONLY T3 core toolset installed (non-T3 tools and adapters omitted).
    for (const tool of T3_CORE_TOOL_FILES) {
      assert.equal(fs.existsSync(path.join(repo, "scripts", "agent", tool)), true, `missing T3 tool ${tool}`);
    }
    assert.equal(fs.existsSync(path.join(repo, "scripts", "agent", "opencode-ctl.mjs")), false, "opencode-ctl.mjs must be omitted in cockpit=t3");
    assert.equal(fs.existsSync(path.join(repo, "scripts", "agent", "inbox-watchdog.mjs")), false, "inbox-watchdog.mjs must be omitted in cockpit=t3");
    assert.equal(fs.existsSync(path.join(repo, ".opencode")), false);
    assert.equal(fs.existsSync(path.join(repo, ".agents")), false);
    assert.equal(fs.existsSync(path.join(repo, ".claude")), false);
    assert.equal(fs.existsSync(path.join(repo, ".kilo")), false);

    // Verify config, managed AGENTS.md, docs scaffold, manifest, and agentScripts.test.mjs.
    const cfg = loadHarnessConfig(repo);
    assert.equal(cfg.cockpit, "t3");
    assert.equal(cfg.t3.mode, "mcp");

    const agentsText = fs.readFileSync(path.join(repo, "AGENTS.md"), "utf8");
    const block = inspectManagedBlock(agentsText);
    assert.equal(block.hasStart && block.hasEnd && !block.malformed, true);
    assert.equal(block.version, PACKAGE_VERSION);
    assert.match(agentsText, /## Project-Specific Rules/);

    assert.equal(fs.existsSync(path.join(repo, "docs", "progress", "GOAL.md")), true);
    assert.equal(fs.existsSync(path.join(repo, "docs", "progress", "TODO.md")), true);
    assert.equal(fs.existsSync(path.join(repo, "docs", "reference", "requirements", "operator-words.md")), true);
    assert.equal(fs.existsSync(path.join(repo, "tests", "agentScripts.test.mjs")), true);

    const manifest = readToolManifest(repo);
    assert.equal(manifest.present && manifest.valid, true);
    assert.equal(Object.keys(manifest.manifest.files).length, T3_CORE_TOOL_FILES.length);
    for (const tool of T3_CORE_TOOL_FILES) {
      const rel = `scripts/agent/${tool}`;
      assert.equal(manifest.manifest.files[rel].sha256, sha256File(path.join(repo, rel)));
    }

    // Commit scaffold and execute the INSTALLED scripts/agent/overwatch.mjs directly (proves zero missing imports without opencode-ctl/inbox-watchdog!).
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: scaffold agent-overwatch"]);

    const installedVerify = spawnSync(
      process.execPath,
      [path.join(repo, "scripts", "agent", "overwatch.mjs"), "verify", "--repo", repo, "--min-free-gib", "0.01", "--json"],
      { cwd: repo, encoding: "utf8", windowsHide: true },
    );
    assert.equal(installedVerify.status, 0, `installed overwatch verify failed:\n${installedVerify.stdout}\n${installedVerify.stderr}`);
    const verifyPayload = JSON.parse(installedVerify.stdout);
    assert.equal(verifyPayload.ok, true);
    assert.equal(verifyPayload.cockpit, "t3");
    assert.equal(verifyPayload.t3Mode, "mcp");
    assert.equal(verifyPayload.checks.find((c) => c.name === "agentScripts.test.mjs").status, "PASS");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 brownfield adopt previews safely by default and non-destructively preserves existing AGENTS.md, docs, config keys, and custom scripts", async () => {
  const repo = createTempGitRepo("overwatch-v131-adopt-");
  try {
    // Seed brownfield repository assets.
    const existingAgents = "# Existing Project Guide\n\n- Always run custom domain lint.\n- Never drop legacy table.\n";
    fs.writeFileSync(path.join(repo, "AGENTS.md"), existingAgents, "utf8");
    fs.mkdirSync(path.join(repo, "docs", "progress"), { recursive: true });
    fs.writeFileSync(path.join(repo, "docs", "progress", "GOAL.md"), "# Existing Custom Goal\nKeep untouched.\n", "utf8");
    fs.mkdirSync(path.join(repo, "scripts", "agent"), { recursive: true });
    const customScriptPath = path.join(repo, "scripts", "agent", "custom-domain-check.mjs");
    const customScriptBody = "// Project-owned custom helper\nconsole.log('ok');\n";
    fs.writeFileSync(customScriptPath, customScriptBody, "utf8");
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ minSystemFreeGiB: 10, extraSpecDocs: ["docs/SPEC.md"] }, null, 2)}\n`,
      "utf8",
    );
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: seed brownfield project"]);

    // 1. Default adopt is --dry-run (zero mutations).
    const beforePreview = snapshotTree(repo);
    const previewOut = [];
    const previewCode = await runOverwatchCli(["adopt", "--repo", repo, "--json"], {
      out: (line) => previewOut.push(line),
      err: () => {},
    });
    assert.equal(previewCode, 0);
    const preview = JSON.parse(previewOut.at(-1));
    assert.equal(preview.dryRun, true);
    assert.equal(preview.applied, false);
    assert.deepEqual(preview.preservedCustomScripts, ["scripts/agent/custom-domain-check.mjs"]);
    assert.equal(preview.detected.agentsMd.present, true);
    assert.equal(preview.detected.agentsMd.hasManagedBlock, false);
    assert.deepEqual(snapshotTree(repo), beforePreview, "default adopt (dry-run) must not mutate any file");

    // 2. adopt --apply writes non-destructively.
    const applyOut = [];
    const applyCode = await runOverwatchCli(["adopt", "--repo", repo, "--apply", "--json"], {
      out: (line) => applyOut.push(line),
      err: () => {},
    });
    assert.equal(applyCode, 0);
    const applied = JSON.parse(applyOut.at(-1));
    assert.equal(applied.applied, true);
    assert.deepEqual(applied.preservedCustomScripts, ["scripts/agent/custom-domain-check.mjs"]);
    assert.deepEqual(applied.conflicts, []);

    // Verify existing project assets preserved 100%.
    assert.equal(fs.readFileSync(customScriptPath, "utf8"), customScriptBody);
    assert.equal(fs.readFileSync(path.join(repo, "docs", "progress", "GOAL.md"), "utf8"), "# Existing Custom Goal\nKeep untouched.\n");

    const adoptedAgents = fs.readFileSync(path.join(repo, "AGENTS.md"), "utf8");
    assert.equal(inspectManagedBlock(adoptedAgents).version, PACKAGE_VERSION);
    assert.ok(adoptedAgents.includes(existingAgents), "all original brownfield AGENTS.md lines must remain intact outside markers");

    const mergedCfg = JSON.parse(fs.readFileSync(path.join(repo, ".agent-harness.json"), "utf8"));
    assert.equal(mergedCfg.minSystemFreeGiB, 10);
    assert.deepEqual(mergedCfg.extraSpecDocs, ["docs/SPEC.md"]);
    assert.equal(mergedCfg.cockpit, "t3");
    assert.equal(mergedCfg.t3.mode, "mcp");
    assert.deepEqual(mergedCfg.verifyHooks, []);

    // Commit and run composite verify.
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: adopt agent-overwatch"]);
    const verify = await runVerify({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(verify.ok, true, `verify failed: ${formatVerify(verify)}`);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 upgrade updates unmodified core tools + managed AGENTS.md block, protects locally modified tools, and runs verify on --apply", async () => {
  const repo = createTempGitRepo("overwatch-v131-upgrade-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });

    // Add custom project rules before and after managed block, simulate older version in managed block.
    const agentsPath = path.join(repo, "AGENTS.md");
    const oldAgents = [
      "# Custom Header Preamble",
      "",
      '<!-- overwatch:managed:start version="1.3.0" -->',
      "# Old v1.3.0 Governance Body",
      "<!-- overwatch:managed:end -->",
      "",
      "## Project-Specific Rules",
      "- Keep our custom release checklist intact.",
      "",
    ].join("\n");
    fs.writeFileSync(agentsPath, oldAgents, "utf8");

    // Simulate an unmodified older core tool (query-reqs.mjs) whose hash matches the manifest.
    const queryReqsPath = path.join(repo, "scripts", "agent", "query-reqs.mjs");
    fs.writeFileSync(queryReqsPath, "// older unmodified v1.3.0 query-reqs\n", "utf8");
    const manifestPath = path.join(repo, MANIFEST_FILENAME);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    manifest.version = "1.3.0";
    manifest.files["scripts/agent/query-reqs.mjs"].sha256 = sha256File(queryReqsPath);
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

    // Simulate a locally modified core tool (code-outline.mjs) whose hash DOES NOT match the manifest.
    const outlinePath = path.join(repo, "scripts", "agent", "code-outline.mjs");
    const localModContent = `${fs.readFileSync(outlinePath, "utf8")}\n// local-customization-must-be-protected\n`;
    fs.writeFileSync(outlinePath, localModContent, "utf8");

    // Add a custom non-core script to prove it is preserved.
    const customPath = path.join(repo, "scripts", "agent", "repo-custom.mjs");
    fs.writeFileSync(customPath, "export const custom = true;\n", "utf8");

    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: baseline before upgrade"]);

    // 1. Default upgrade (--dry-run) must NOT modify any file and must report the conflict.
    const beforeDry = snapshotTree(repo);
    const dryOut = [];
    const dryCode = await runOverwatchCli(["upgrade", "--repo", repo, "--json"], {
      out: (line) => dryOut.push(line),
      err: () => {},
    });
    assert.equal(dryCode, 0);
    const dryRes = JSON.parse(dryOut.at(-1));
    assert.equal(dryRes.dryRun, true);
    assert.equal(dryRes.conflicts.length, 1);
    assert.equal(dryRes.conflicts[0].path, "scripts/agent/code-outline.mjs");
    assert.equal(dryRes.conflicts[0].reason, "locally-modified");
    assert.deepEqual(snapshotTree(repo), beforeDry, "upgrade --dry-run must not touch disk");

    // 2. upgrade --apply (without --force): updates unmodified query-reqs.mjs + managed AGENTS.md block,
    //    PROTECTS locally modified code-outline.mjs, preserves custom script, runs verify, and exits 2 for conflict.
    const applyOut = [];
    const applyCode = await runOverwatchCli(["upgrade", "--repo", repo, "--apply", "--min-free-gib", "0.01", "--json"], {
      out: (line) => applyOut.push(line),
      err: () => {},
    });
    assert.equal(applyCode, 2, "upgrade --apply with protected local modification must exit 2");
    const applyRes = JSON.parse(applyOut.at(-1));
    assert.equal(applyRes.applied, true);
    assert.ok(applyRes.updated.includes("scripts/agent/query-reqs.mjs"), "unmodified core tool must be updated");
    assert.ok(applyRes.updated.includes("AGENTS.md"), "managed AGENTS.md block must be updated");
    assert.equal(applyRes.conflicts.length, 1);
    assert.equal(applyRes.conflicts[0].path, "scripts/agent/code-outline.mjs");
    assert.ok(applyRes.verify, "upgrade --apply must run overwatch verify");

    // Confirm locally modified file was NOT clobbered and custom script is untouched.
    assert.equal(fs.readFileSync(outlinePath, "utf8"), localModContent);
    assert.equal(fs.readFileSync(customPath, "utf8"), "export const custom = true;\n");
    assert.equal(
      sha256File(queryReqsPath),
      sha256File(path.join(REPO_ROOT, "harness", "tools", "query-reqs.mjs")),
      "unmodified tool must match latest package source",
    );

    // Confirm AGENTS.md preserved project header & footer verbatim while updating managed block.
    const upgradedAgents = fs.readFileSync(agentsPath, "utf8");
    assert.ok(upgradedAgents.startsWith("# Custom Header Preamble\n\n"));
    assert.equal(inspectManagedBlock(upgradedAgents).version, PACKAGE_VERSION);
    assert.equal(upgradedAgents.includes("# Old v1.3.0 Governance Body"), false);
    assert.ok(upgradedAgents.includes("## Project-Specific Rules\n- Keep our custom release checklist intact.\n"));

    // 3. Commit and re-run upgrade --apply --force to cleanly backup and overwrite the conflicted tool -> exits 0 with verify OK!
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: commit partial upgrade"]);
    const forcedOut = [];
    const forcedCode = await runOverwatchCli(["upgrade", "--repo", repo, "--apply", "--force", "--min-free-gib", "0.01", "--json"], {
      out: (line) => forcedOut.push(line),
      err: () => {},
    });
    assert.equal(forcedCode, 0, `forced upgrade failed: ${forcedOut.at(-1)}`);
    const forcedRes = JSON.parse(forcedOut.at(-1));
    assert.equal(forcedRes.conflicts.length, 0);
    assert.ok(forcedRes.backupDir && forcedRes.backupDir.startsWith(".temp/agent-overwatch-backups/"));
    assert.ok(forcedRes.backedUp.some((p) => p.endsWith("scripts/agent/code-outline.mjs")));
    assert.equal(forcedRes.verify.ok, true);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 git safety guard refuses .git/index.lock and overlapping dirty files cleanly unless --force", async () => {
  const repo = createTempGitRepo("overwatch-v131-gitsafety-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: baseline"]);

    // 1. .git/index.lock blocks upgrade --apply (and init) with exit 2 and ZERO writes.
    const lockPath = path.join(repo, ".git", "index.lock");
    fs.writeFileSync(lockPath, "lock", "utf8");
    const agentsPath = path.join(repo, "AGENTS.md");
    const dirtyAgents = fs.readFileSync(agentsPath, "utf8").replace(`version="${PACKAGE_VERSION}"`, 'version="1.2.0"');
    fs.writeFileSync(agentsPath, dirtyAgents, "utf8");

    const lockOut = [];
    const lockCode = await runOverwatchCli(["upgrade", "--repo", repo, "--apply", "--json"], {
      out: (line) => lockOut.push(line),
      err: () => {},
    });
    assert.equal(lockCode, 2);
    const lockPayload = JSON.parse(lockOut.at(-1));
    assert.equal(lockPayload.status, "refused");
    assert.equal(lockPayload.code, "GIT_INDEX_LOCK");
    assert.equal(fs.readFileSync(agentsPath, "utf8"), dirtyAgents, "refused upgrade must not touch AGENTS.md");
    fs.unlinkSync(lockPath);

    // 2. Overlapping dirty target file (AGENTS.md modified & uncommitted) blocks upgrade --apply with exit 2.
    const overlapOut = [];
    const overlapCode = await runOverwatchCli(["upgrade", "--repo", repo, "--apply", "--json"], {
      out: (line) => overlapOut.push(line),
      err: () => {},
    });
    assert.equal(overlapCode, 2);
    const overlapPayload = JSON.parse(overlapOut.at(-1));
    assert.equal(overlapPayload.status, "refused");
    assert.equal(overlapPayload.code, "GIT_DIRTY_OVERLAP");
    assert.ok(overlapPayload.gitSafety.overlappingDirtyFiles.includes("AGENTS.md"));
    assert.equal(fs.readFileSync(agentsPath, "utf8"), dirtyAgents, "refused dirty-overlap upgrade must not write");

    // 3. Commit AGENTS.md, then dirty a NON-overlapping file (README.md): upgrade --apply proceeds cleanly!
    git(repo, ["add", "AGENTS.md"]);
    git(repo, ["commit", "-m", "chore: simulate old AGENTS version"]);
    fs.appendFileSync(path.join(repo, "README.md"), "\nunrelated edit\n", "utf8");
    const nonOverlapSafety = checkGitSafety(repo, ["AGENTS.md"]);
    assert.equal(nonOverlapSafety.ok, true);
    const cleanRes = upgradeRepo({ targetDir: repo, apply: true });
    assert.equal(cleanRes.applied, true);
    assert.ok(cleanRes.updated.includes("AGENTS.md"));

    // 4. --force overrides dirty overlap cleanly.
    git(repo, ["add", "AGENTS.md"]);
    git(repo, ["commit", "-m", "chore: commit upgraded AGENTS"]);
    fs.writeFileSync(agentsPath, dirtyAgents, "utf8");
    assert.throws(() => upgradeRepo({ targetDir: repo, apply: true }), GitSafetyError);
    const forced = upgradeRepo({ targetDir: repo, apply: true, force: true });
    assert.equal(forced.applied, true);
    assert.equal(forced.gitSafety.bypassedWithForce, true);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 composite verify runs audit-guard, privacy-scan, doctor, agentScripts.test.mjs, and declarative verifyHooks", async () => {
  const repo = createTempGitRepo("overwatch-v131-verify-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const cfgPath = path.join(repo, ".agent-harness.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfg.minSystemFreeGiB = 0.01;
    cfg.verifyHooks = [
      { name: "custom-pass", command: "node", args: ["-e", "console.log('hook ok')"], required: true },
      { name: "optional-warn", command: "node", args: ["-e", "console.error('soft warning'); process.exit(1)"], required: false },
      { name: "disabled-hook", command: "node", args: ["-e", "process.exit(9)"], enabled: false },
    ];
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: init with verifyHooks"]);

    // 1. Passing verify (with optional WARN hook and SKIP disabled hook) exits 0.
    const passOut = [];
    const passCode = await runOverwatchCli(["verify", "--repo", repo, "--json"], {
      out: (line) => passOut.push(line),
      err: () => {},
    });
    assert.equal(passCode, 0, passOut.join("\n"));
    const passRes = JSON.parse(passOut.at(-1));
    assert.equal(passRes.ok, true);
    assert.equal(passRes.checks.find((c) => c.name === "audit-guard").status, "PASS");
    assert.equal(passRes.checks.find((c) => c.name === "privacy-scan").status, "PASS");
    assert.equal(passRes.checks.find((c) => c.name === "doctor").status, "PASS");
    assert.equal(passRes.checks.find((c) => c.name === "agentScripts.test.mjs").status, "PASS");
    assert.equal(passRes.checks.find((c) => c.name === "hook:custom-pass").status, "PASS");
    assert.equal(passRes.checks.find((c) => c.name === "hook:optional-warn").status, "WARN");
    assert.equal(passRes.checks.find((c) => c.name === "hook:disabled-hook").status, "SKIP");
    assert.match(formatVerify(passRes), /Verify: OK/);

    // 2. Required failing verifyHook causes verify to fail cleanly with exit 1.
    cfg.verifyHooks.push({ name: "required-fail", command: "node", args: ["-e", "console.error('boom'); process.exit(3)"], required: true });
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    const failOut = [];
    const failCode = await runOverwatchCli(["verify", "--repo", repo, "--json"], {
      out: (line) => failOut.push(line),
      err: () => {},
    });
    assert.equal(failCode, 1);
    const failRes = JSON.parse(failOut.at(-1));
    assert.equal(failRes.ok, false);
    assert.deepEqual(failRes.failed, ["hook:required-fail"]);
    assert.match(formatVerify(failRes), /Verify: FAILED \(hook:required-fail/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 privacy-scan respects privacyAllow and synthetic Windows verbatim path fixtures while staying zero-tolerance on real leaks and *.t3.codes", () => {
  // 1. Synthetic unit-test path fixtures (including Windows verbatim \\?\ paths) produce zero false positives.
  assert.equal(isPlaceholderPath("\\\\?\\C:\\foo\\bar\\baz.txt"), true);
  assert.equal(isPlaceholderPath("\\\\?\\C:\\fixture\\sub1\\file1.json"), true);
  const realUserFixture = ["\\\\?\\C:", "Users", "RealPerson", "secret-app"].join("\\");
  assert.equal(isPlaceholderPath(realUserFixture), false);

  const syntheticFixtures = [
    'const p1 = "\\\\?\\C:\\foo\\bar\\file.txt";',
    'const p2 = "\\\\?\\UNC\\server\\share\\fixture.json";',
    "const p3 = 'C:/path/to/repo/sub/file1.txt';",
  ];
  for (const line of syntheticFixtures) {
    assert.deepEqual(
      scanTextForPrivacy(line, { allowTokens: [], identities: [] }),
      [],
      `synthetic fixture must not false-positive: ${line}`,
    );
  }

  // 2. Real leaks and *.t3.codes URLs MUST be caught.
  const syntheticT3Url = ["https://abc123", "t3.codes/ws"].join(".");
  assert.ok(
    scanTextForPrivacy(`connect ${syntheticT3Url}`, { allowTokens: [], identities: [] }).some((f) => f.kind === "t3-connect-url"),
    "*.t3.codes URL must be flagged as t3-connect-url",
  );
  assert.ok(
    scanTextForPrivacy(`inspect ${realUserFixture}`, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-windows-path"),
    "real user path behind Windows verbatim prefix must still be flagged",
  );

  // 3. Declarative privacyAllow in .agent-harness.json exempts matching fixture paths/patterns,
  //    but NEVER waives secrets, operator identities, hostnames, *.t3.codes URLs, or personal router slugs.
  const repo = createTempGitRepo("overwatch-v131-privacy-");
  try {
    fs.mkdirSync(path.join(repo, "tests"), { recursive: true });
    const mountPrefix = ["Z:", "CustomSyntheticMount", ""].join("/");
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({
        privacyAllow: [
          { file: "tests/fixture-paths.test.mjs", pattern: mountPrefix, kinds: ["personal-windows-path"], reason: "synthetic mount fixture" },
        ],
      }, null, 2)}\n`,
      "utf8",
    );
    fs.writeFileSync(
      path.join(repo, "tests", "fixture-paths.test.mjs"),
      `export const fixture = "${mountPrefix}alpha/beta.dat";\n`,
      "utf8",
    );
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "test: add allowed synthetic fixture"]);

    const cleanScan = scanTrackedFilesForPrivacy(repo, { trackedOnly: true });
    assert.deepEqual(cleanScan.findings, []);
    assert.equal(cleanScan.allowedCount, 2, "must exempt both the fixture line and its self-declaration in .agent-harness.json");

    // Now place hard zero-tolerance leaks inside the SAME allowlisted file (even with a broad file glob!).
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      `${JSON.stringify({ privacyAllow: ["tests/**"] }, null, 2)}\n`,
      "utf8",
    );
    const badHostVal = ["DESKTOP", "ABCD1234"].join("-");
    const badT3Val = ["https://env99", "t3.codes/socket"].join(".");
    const badRouterVal = ["--model", "acme/private-router#max"].join(" ");
    fs.writeFileSync(
      path.join(repo, "tests", "fixture-paths.test.mjs"),
      [
        `export const okFixture = "${mountPrefix}alpha/beta.dat";`,
        `export const badT3 = "${badT3Val}";`,
        `export const badSecret = "${"ghp_" + "z".repeat(36)}";`,
        `export const badHost = "${badHostVal}";`,
        `export const badRouter = "${badRouterVal}";`,
      ].join("\n") + "\n",
      "utf8",
    );
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "test: inject hard zero-tolerance leaks"]);

    const strictScan = scanTrackedFilesForPrivacy(repo, { trackedOnly: true });
    const kinds = new Set(strictScan.findings.map((f) => f.kind));
    assert.equal(kinds.has("personal-windows-path"), false, "allowlisted synthetic fixture path should be allowed");
    assert.equal(kinds.has("t3-connect-url"), true, "privacyAllow must NEVER waive *.t3.codes URLs");
    assert.equal(kinds.has("github-token"), true, "privacyAllow must NEVER waive secrets");
    assert.equal(kinds.has("workstation-hostname"), true, "privacyAllow must NEVER waive workstation hostnames");
    assert.equal(kinds.has("private-model-flag"), true, "privacyAllow must NEVER waive personal router slugs");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 forbiddenHarnessTerms is enforced by audit-guard, doctor, and verify while T3 greenfield scaffold stays clean", async () => {
  const repo = createTempGitRepo("overwatch-v131-forbidden-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const cfgPath = path.join(repo, ".agent-harness.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfg.minSystemFreeGiB = 0.01;
    cfg.forbiddenHarnessTerms = ["opencode", "antigravity", "inbox-watchdog"];
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: strict T3 config with forbiddenHarnessTerms"]);

    // Greenfield T3 scaffold must pass with ZERO violations (even though .agent-harness.json lists those terms!).
    const cleanAudit = auditDocs(repo);
    assert.deepEqual(cleanAudit.forbiddenTerms, []);
    const cleanDoctor = await runDoctor({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(cleanDoctor.status, "ok");
    assert.equal(cleanDoctor.checks.find((c) => c.name === "forbidden-harness-terms").status, "PASS");

    // Introduce a forbidden term in a markdown doc -> audit-guard, doctor, and verify all FAIL.
    fs.appendFileSync(path.join(repo, "README.md"), "\nRun opencode locally for legacy tasks.\n", "utf8");
    const dirtyAudit = auditDocs(repo);
    assert.ok(dirtyAudit.forbiddenTerms.length >= 1);
    assert.match(dirtyAudit.forbiddenTerms[0], /README\.md.*opencode/i);

    const dirtyDoctor = await runDoctor({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(dirtyDoctor.status, "failed");
    assert.ok(dirtyDoctor.failed.includes("forbidden-harness-terms"));

    const dirtyVerify = await runVerify({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(dirtyVerify.ok, false);
    assert.ok(dirtyVerify.failed.includes("audit-guard"));
    assert.ok(dirtyVerify.failed.includes("doctor"));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 overwatch wakeup recognizes t3.mode=mcp cleanly without UNSUPPORTED_SHIM and disables legacy probes by default", async () => {
  const repo = createTempGitRepo("overwatch-v131-mcp-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: init t3 mcp repo"]);

    const report = await collectWakeup({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(report.cockpit, "t3");
    assert.equal(report.t3Mode, "mcp");
    assert.equal(report.t3.status, T3_STATUS.MCP);
    assert.equal(report.t3.mode, "mcp");
    assert.equal(report.t3.healthy, true);
    assert.equal(report.t3.reachable, true);
    assert.equal(report.t3.orchestratedBy, "mcp");
    assert.notEqual(report.t3.status, T3_STATUS.UNSUPPORTED_SHIM);
    assert.equal(report.opencode.skipped, true);
    assert.equal(report.antigravity.skipped, true);
    assert.equal(report.inbox.skipped, true);
    assert.equal(report.ok, true);

    const formatted = formatWakeup(report);
    assert.match(formatted, /T3: MCP \(healthy; orchestrated via T3 Code MCP/);
    assert.match(formatted, /Legacy probes: disabled \(cockpit=t3\)/);
    assert.equal(formatted.includes("UNSUPPORTED_SHIM"), false);

    // Doctor also reports clean PASS t3-mode without WARN noise in MCP mode.
    const doctor = await runDoctor({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(doctor.status, "ok");
    const modeCheck = doctor.checks.find((c) => c.name === "t3-mode");
    assert.ok(modeCheck);
    assert.equal(modeCheck.status, "PASS");
    assert.match(modeCheck.detail, /mcp/i);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("v1.3.1 overwatch CLI binary supports --help with init/adopt/upgrade/verify", () => {
  const res = spawnSync(process.execPath, [OVERWATCH_BIN, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(res.status, 0);
  for (const token of ["verify", "init", "adopt", "upgrade", "--cockpit", "--dry-run", "--apply"]) {
    assert.equal(res.stdout.includes(token), true, `overwatch --help missing ${token}`);
  }
});
