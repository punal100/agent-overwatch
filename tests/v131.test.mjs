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
  sha256Text,
  sha256File,
  readToolManifest,
  cleanGitEnv,
} from "../harness/tools/harness-config.mjs";
import { auditDocs } from "../harness/tools/audit-guard.mjs";
import {
  scanTextForPrivacy,
  scanTrackedFilesForPrivacy,
  isPlaceholderPath,
  HARD_ZERO_TOLERANCE_KINDS,
} from "../harness/tools/privacy-scan.mjs";
import {
  collectWakeup,
  formatWakeup,
  runDoctor,
  runVerify,
  formatVerify,
  resolveHookInvocation,
  redactValue,
  trimSnippet,
  runCli as runOverwatchCli,
} from "../harness/tools/overwatch.mjs";
import { T3_STATUS, cmdStatus as cmdT3Status, cmdEnv as cmdT3Env } from "../harness/tools/t3-ctl.mjs";
import { runCli as runOpenCodeCli, classifyPermission } from "../harness/tools/opencode-ctl.mjs";
import { acquireSyncLock, releaseSyncLock } from "../harness/tools/drive-code-sync.mjs";
import {
  initRepo,
  adoptRepo,
  upgradeRepo,
  checkGitSafety,
  GitSafetyError,
  PACKAGE_VERSION,
} from "../installer/install.mjs";
import { runCli as runInstallerCli } from "../installer/cli.mjs";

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
  const dirs = [];
  const files = {};
  const symlinks = {};
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git") continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      if (entry.isSymbolicLink()) {
        symlinks[rel] = fs.readlinkSync(full);
      } else if (entry.isDirectory()) {
        dirs.push(rel);
        walk(full);
      } else if (entry.isFile()) {
        files[rel] = fs.readFileSync(full, "utf8");
      }
    }
  }
  walk(rootDir);
  dirs.sort();
  return { dirs, files, symlinks };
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
    assert.equal(fs.existsSync(path.join(repo, ".agents", "skills", "repo-guardrails", "SKILL.md")), true);
    assert.equal(fs.existsSync(path.join(repo, ".agents", "skills", "repo-ui-audit", "SKILL.md")), true);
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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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
    assert.equal(applyRes.verify.ok, false, "P1-A: real agentScripts.test.mjs execution must fail verify on locally modified core tool hash mismatch");
    const agentTestCheck = applyRes.verify.checks.find((c) => c.name === "agentScripts.test.mjs");
    assert.equal(agentTestCheck.status, "FAIL", "agentScripts.test.mjs must genuinely execute even inside npm test (NODE_TEST_CONTEXT stripped)");
    assert.match(agentTestCheck.output || agentTestCheck.detail, /# fail 1|Hash mismatch|code-outline\.mjs/i);
    assert.equal(applyRes.verify.checks.find((c) => c.name === "doctor").status, "PASS");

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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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

  // Positive UNC detection (ensures the synthetic UNC test above is non-vacuous!).
  const realUncCases = [
    ["\\\\?\\UNC", "corp-nas", "payroll", "secret.json"].join("\\"),
    ["\\\\.\\UNC", "corp-nas", "secrets", "file.txt"].join("\\"),
    ["//?/UNC", "corp-nas", "share", "secret.txt"].join("/"),
    ["\\\\server", "share", "Users", "RealPerson", "secret-app"].join("\\"),
    ["\\\\corp-nas", "x"].join("\\"),
    'const p = "\\\\\\\\?\\\\UNC\\\\corp-nas\\\\payroll\\\\secret.json";',
  ];
  for (const uncLine of realUncCases) {
    assert.ok(
      scanTextForPrivacy(uncLine, { allowTokens: [], identities: [] }).some((f) => f.kind === "unc-share"),
      `real UNC path must be flagged as unc-share: ${uncLine}`,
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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test("v1.3.1 overwatch CLI binary supports --help with init/adopt/upgrade/verify", () => {
  const res = spawnSync(process.execPath, [OVERWATCH_BIN, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(res.status, 0);
  for (const token of ["verify", "init", "adopt", "upgrade", "--cockpit", "--dry-run", "--apply"]) {
    assert.equal(res.stdout.includes(token), true, `overwatch --help missing ${token}`);
  }
});

test("v1.3.1 adversarial audit regressions: privacy hardening (P0-2, P0-3, P1-7)", () => {
  // P0-2: literal '$' path segments ($cache, $work, $alice, $$$), leading-dot dirs (.ssh, .realcompany), and %20 must be caught; real env-var syntax allowed.
  const dollarCache = ["C:", "Users", "jane", "$cache", "app"].join("\\");
  const dollarAlice = ["C:", "Users", "$alice", "repo"].join("\\");
  const dollarTriple = ["C:", "Users", "$$$", "repo"].join("\\");
  const dotHidden = ["C:", "Users", "jane", ".ssh"].join("\\");
  const dotCompany = ["C:", ".realcompany"].join("\\");
  const dollarWork = ["", "Users", "RealPerson", "$work", "repo"].join("/");
  const posixDollarAlice = ["", "Users", "$alice", "repo"].join("/");
  const percentEncoded = ["C:", "Users", "Real%20Name", "repo"].join("/");
  assert.equal(isPlaceholderPath(dollarCache), false);
  assert.equal(isPlaceholderPath(dollarAlice), false);
  assert.equal(isPlaceholderPath(dollarTriple), false);
  assert.equal(isPlaceholderPath(dotHidden), false);
  assert.equal(isPlaceholderPath(dotCompany), false);
  for (const winLeak of [dollarCache, dollarAlice, dollarTriple, dotHidden, dotCompany, percentEncoded]) {
    assert.ok(
      scanTextForPrivacy(winLeak, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-windows-path"),
      `must flag Windows leak: ${winLeak}`,
    );
  }
  for (const posixLeak of [dollarWork, posixDollarAlice]) {
    assert.ok(
      scanTextForPrivacy(posixLeak, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-home-path"),
      `must flag POSIX leak: ${posixLeak}`,
    );
  }

  // Additional UNC & spaced-path edge cases from adversarial review.
  const fourSlashUnc = ["file:////?/UNC", "corp-nas", "payroll", "secret.json"].join("/");
  const oneCharServerUnc = ["\\\\a", "payroll"].join("\\");
  const spacedUnc = ["\\\\server", "share", "Users", "John Smith", "secret.txt"].join("\\");
  const eolSpacedWin = `Inspect ${["C:", "Users", "John Smith"].join("\\")}`;
  const eolSpacedPosix = `Inspect ${["", "Users", "John Smith"].join("/")}`;
  const xmlBounded = `>${["C:", "Users", "RealPerson", "secret"].join("\\")}<`;
  assert.ok(scanTextForPrivacy(fourSlashUnc, { allowTokens: [], identities: [] }).some((f) => f.kind === "unc-share"));
  assert.ok(scanTextForPrivacy(oneCharServerUnc, { allowTokens: [], identities: [] }).some((f) => f.kind === "unc-share"));
  assert.ok(scanTextForPrivacy(spacedUnc, { allowTokens: [], identities: [] }).some((f) => f.kind === "unc-share"));
  assert.ok(scanTextForPrivacy(eolSpacedWin, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-windows-path"));
  assert.ok(scanTextForPrivacy(eolSpacedPosix, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-home-path"));
  assert.ok(scanTextForPrivacy(xmlBounded, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-windows-path"));

  const validEnvPaths = [
    ["C:", "Users", "$USER", "project"].join("\\"),
    ["C:", "Users", "%USERNAME%", "repo"].join("\\"),
    ["C:", "Users", "$env:USERNAME", "repo"].join("\\"),
    ["", "Users", "${USER}", "project"].join("/"),
  ];
  for (const envPath of validEnvPaths) {
    assert.deepEqual(scanTextForPrivacy(envPath, { allowTokens: [], identities: [] }), [], `valid env var path allowed: ${envPath}`);
  }

  // P0-3: inline privacy-allow can NEVER waive HARD_ZERO_TOLERANCE_KINDS (secrets, identity, t3-connect-url, hostnames, private model, Drive URL/ID).
  assert.equal(HARD_ZERO_TOLERANCE_KINDS.has("real-cloud-folder-url"), true);
  assert.equal(HARD_ZERO_TOLERANCE_KINDS.has("real-cloud-folder-id"), true);
  const inlineBypassCases = [
    { line: `// privacy-allow: ${"ghp_" + "a".repeat(36)}`, kind: "github-token" },
    { line: `// privacy-allow: ${["https://env42", "t3.codes/ws"].join(".")}`, kind: "t3-connect-url" },
    { line: `// privacy-allow: ${["desktop", "ab12cd34"].join("-")}`, kind: "workstation-hostname" },
    { line: `// privacy-allow: ${["--model", "acme/private#max"].join("=")}`, kind: "private-model-flag" },
    { line: `// privacy-allow: ${["https://drive.google.com/drive/folders/", "1AbCdEfGhIjKlMn", "OpQrStUvWxYz012345"].join("")}`, kind: "real-cloud-folder-url" },
  ];
  for (const { line, kind } of inlineBypassCases) {
    assert.ok(
      scanTextForPrivacy(line, { allowTokens: [], identities: [] }).some((f) => f.kind === kind),
      `inline privacy-allow must never waive ${kind}`,
    );
  }
  const opIdContext = { allowTokens: [], identities: [{ label: "operator-identity", re: /\bSecretOperatorName\b/gi }] };
  assert.ok(
    scanTextForPrivacy("// privacy-allow: SecretOperatorName", opIdContext).some((f) => f.kind === "operator-identity"),
    "inline privacy-allow must never waive operator-identity",
  );

  // P0-3: declarative privacyAllow matches matched token only (never entire lineText, including minified .agent-harness.json).
  const repo = createTempGitRepo("overwatch-v131-same-line-");
  try {
    const allowedMount = ["Z:", "SyntheticMount", "alpha"].join("/");
    const leakedPath = ["C:", "Users", "RealPerson", "secret-project"].join("/");
    fs.writeFileSync(
      path.join(repo, ".agent-harness.json"),
      JSON.stringify({
        privacyAllow: [{ file: "tests/**", pattern: allowedMount }],
        note: leakedPath,
      }) + "\n",
      "utf8",
    );
    fs.mkdirSync(path.join(repo, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(repo, "tests", "mix.mjs"),
      `const a = "${allowedMount}"; const b = "${leakedPath}";\n`,
      "utf8",
    );
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "test: same-line leak check"]);
    const scan = scanTrackedFilesForPrivacy(repo, { trackedOnly: true });
    assert.ok(scan.findings.some((f) => f.file === "tests/mix.mjs" && f.kind === "personal-windows-path"), "must catch real leak on same line as allowed token");
    assert.ok(scan.findings.some((f) => f.file === ".agent-harness.json" && f.kind === "personal-windows-path"), "must catch real leak on single-line .agent-harness.json");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }

  // P1-7: dotted username directory, spaced usernames, file:/// URIs, --model=, case-insensitive hostnames, uppercase WSL drive paths.
  const dottedDir = ["C:", "Users", "john.smith", "project"].join("\\");
  const dottedUserOnly = ["C:", "Users", "john.smith"].join("\\");
  const spacedWin = ["C:", "Users", "John Smith", "secret-repo"].join("\\");
  const spacedPosix = ["", "Users", "John Smith", "secret-repo"].join("/");
  const fileUri = ["file:///", "D:", "/Projects/secret-app"].join("");
  const modelEq = ["--model", ["acme", "router#max"].join("/")].join("=");
  const lowerHost = ["desktop", "ab12cd34"].join("-");
  const mixedHost = ["MacBook", "Pro2025"].join("-");
  const upperWsl = ["", "mnt", "C", "Users", "RealName", "app"].join("/");

  assert.equal(isPlaceholderPath(dottedDir), false);
  assert.equal(isPlaceholderPath(dottedUserOnly), false);
  assert.ok(scanTextForPrivacy(dottedDir, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-windows-path"));
  assert.ok(scanTextForPrivacy(spacedWin, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-windows-path"));
  assert.ok(scanTextForPrivacy(spacedPosix, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-home-path"));
  assert.ok(scanTextForPrivacy(fileUri, { allowTokens: [], identities: [] }).some((f) => f.kind === "personal-windows-path"));
  assert.ok(scanTextForPrivacy(modelEq, { allowTokens: [], identities: [] }).some((f) => f.kind === "private-model-flag"));
  assert.ok(scanTextForPrivacy(lowerHost, { allowTokens: [], identities: [] }).some((f) => f.kind === "workstation-hostname"));
  assert.ok(scanTextForPrivacy(mixedHost, { allowTokens: [], identities: [] }).some((f) => f.kind === "workstation-hostname"));
  assert.ok(scanTextForPrivacy(upperWsl, { allowTokens: [], identities: [] }).some((f) => f.kind === "wsl-user-path"));
});

test("v1.3.1 adversarial audit regressions: manifest hardening (P0-4), managed-block fences/CRLF (P1-1, P2-1), and audit-guard boundaries (P1-7)", async () => {
  // P1-1 & P2-1: Fenced code blocks ignored, version '>' rejected, CRLF preserved, marker horizontal whitespace trimmed, idempotent slicing.
  const fencedDoc = [
    "# Docs",
    "```markdown",
    '<!-- overwatch:managed:start version="0.0.1" -->',
    "example only",
    "<!-- overwatch:managed:end -->",
    "```",
    '  <!-- overwatch:managed:start version="1.3.0" -->  ',
    "# Old Body",
    "  <!-- overwatch:managed:end -->  ",
    "",
    "## User Section",
    "- Keep CRLF",
    "",
  ].join("\r\n");
  const wrappedReplacement = [
    "EXTRA PREFIX SHOULD BE SLICED",
    '  <!-- overwatch:managed:start version="1.3.1" -->  ',
    "# New Body",
    "<!-- overwatch:managed:end -->",
    "EXTRA SUFFIX SHOULD BE SLICED",
  ].join("\n");
  const rec1 = reconcileManagedBlock(fencedDoc, wrappedReplacement);
  assert.equal(rec1.status, "updated");
  assert.equal(rec1.content.includes("EXTRA PREFIX"), false);
  assert.equal(rec1.content.includes("EXTRA SUFFIX"), false);
  assert.equal(rec1.content.includes("\r\n## User Section\r\n- Keep CRLF\r\n"), true, "must preserve dominant CRLF on user-owned lines");
  assert.equal(rec1.content.includes('<!-- overwatch:managed:start version="1.3.1" -->\r\n'), true, "must trim marker horizontal whitespace");
  const rec2 = reconcileManagedBlock(rec1.content, wrappedReplacement);
  assert.equal(rec2.status, "unchanged");
  assert.equal(rec2.content, rec1.content, "reconcileManagedBlock must be strictly idempotent");
  assert.equal(sha256Text("a\r\nb\r\n"), sha256Text("a\nb\n"), "CRLF/LF SHA-256 normalization must match");

  assert.equal(inspectManagedBlock('<!-- overwatch:managed:start version="1.3>1" -->\n<!-- overwatch:managed:end -->\n').malformed, true);

  // P0-4: Manifest validation rejects arrays, empty maps, traversal keys, bad hashes, directories (no EISDIR), and symlinks.
  const repo = createTempGitRepo("overwatch-v131-manifest-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const manifestPath = path.join(repo, MANIFEST_FILENAME);
    const badManifests = [
      { files: [] },
      { files: {} },
      { files: { "../README.md": { sha256: "a".repeat(64) } } },
      { files: { "README.md": { sha256: "a".repeat(64) } } },
      { files: { "scripts\\agent\\overwatch.mjs": { sha256: "a".repeat(64) } } },
      { files: { "scripts/agent/overwatch.mjs": { sha256: "not-hex" } } },
    ];
    for (const bad of badManifests) {
      fs.writeFileSync(manifestPath, `${JSON.stringify(bad, null, 2)}\n`, "utf8");
      const m = readToolManifest(repo);
      assert.equal(m.valid, false, `must reject invalid manifest: ${JSON.stringify(bad)}`);
      const doc = await runDoctor({ repo, minSystemFreeGiB: 0.01 });
      assert.equal(doc.status, "failed");
      assert.ok(doc.failed.includes("tool-manifest"));
    }

    // Directory at manifest-tracked tool path must FAIL cleanly (zero EISDIR crash).
    const fakeToolDir = path.join(repo, "scripts", "agent", "fake-dir.mjs");
    fs.mkdirSync(fakeToolDir, { recursive: true });
    fs.writeFileSync(
      manifestPath,
      `${JSON.stringify({ schemaVersion: 1, files: { "scripts/agent/fake-dir.mjs": { sha256: "a".repeat(64) } } }, null, 2)}\n`,
      "utf8",
    );
    const dirDoc = await runDoctor({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(dirDoc.status, "failed");
    assert.ok(dirDoc.failed.includes("tool-manifest"));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }

  // P1-7: audit-guard checks fenced code-block info strings (```opencode) and '_' boundaries (OPENCODE_SERVER_URL).
  const fgRepo = createTempGitRepo("overwatch-v131-fence-terms-");
  try {
    fs.writeFileSync(
      path.join(fgRepo, ".agent-harness.json"),
      `${JSON.stringify({ forbiddenHarnessTerms: ["opencode"] }, null, 2)}\n`,
      "utf8",
    );
    fs.writeFileSync(
      path.join(fgRepo, "README.md"),
      [
        "# Test",
        "```opencode",
        "echo clean",
        "```",
        "Use OPENCODE_SERVER_URL in env.",
      ].join("\n") + "\n",
      "utf8",
    );
    const audit = auditDocs(fgRepo);
    assert.equal(audit.forbiddenTerms.length >= 2, true, `expected both fence info string and underscore boundary hits, got: ${JSON.stringify(audit.forbiddenTerms)}`);
    assert.ok(audit.forbiddenTerms.some((h) => h.includes("README.md:2")));
    assert.ok(audit.forbiddenTerms.some((h) => h.includes("README.md:5")));
  } finally {
    fs.rmSync(fgRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test("v1.3.1 adversarial audit regressions: git worktree/subdir/env safety (P1-2), hooks/flags/redaction (P1-5, P1-6, P1-8), and P2 polish", async () => {
  // P1-2: Real git worktree (.git gitfile + common-dir lock), subdirectory --show-prefix, inherited GIT_DIR stripping, renames, Unicode, untracked dir.
  const repo = createTempGitRepo("overwatch-v131-wt-");
  const wtDir = `${repo}-wt`;
  try {
    fs.mkdirSync(path.join(repo, "subpkg"), { recursive: true });
    fs.writeFileSync(path.join(repo, "subpkg", "AGENTS.md"), "# sub\n", "utf8");
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: add subpkg"]);
    git(repo, ["worktree", "add", "-b", "wt-branch", wtDir]);

    // Common-dir index.lock must be detected from the worktree.
    const commonLock = path.join(repo, ".git", "index.lock");
    fs.writeFileSync(commonLock, "lock", "utf8");
    const wtLockSafety = checkGitSafety(wtDir, ["AGENTS.md"]);
    assert.equal(wtLockSafety.ok, false);
    assert.ok(wtLockSafety.indexLock);
    fs.unlinkSync(commonLock);

    // Inherited GIT_DIR pointing to another repo must NOT fool checkGitSafety.
    const prevGitDir = process.env.GIT_DIR;
    process.env.GIT_DIR = path.join(repo, ".git");
    try {
      const subDir = path.join(repo, "subpkg");
      fs.appendFileSync(path.join(subDir, "AGENTS.md"), "dirty\n", "utf8");
      const subSafety = checkGitSafety(subDir, ["AGENTS.md"]);
      assert.equal(subSafety.ok, false, "subdirectory dirty AGENTS.md must overlap via --show-prefix");
      assert.ok(subSafety.overlappingDirtyFiles.includes("AGENTS.md"));
    } finally {
      if (prevGitDir === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = prevGitDir;
    }

    // Untracked directory and Unicode filename overlap.
    fs.mkdirSync(path.join(wtDir, "scripts", "agent"), { recursive: true });
    fs.writeFileSync(path.join(wtDir, "scripts", "agent", "overwatch.mjs"), "// untracked\n", "utf8");
    const untrackedDirSafety = checkGitSafety(wtDir, ["scripts/agent/overwatch.mjs"]);
    assert.equal(untrackedDirSafety.ok, false);
    fs.writeFileSync(path.join(wtDir, "caf\u00e9.md"), "unicode\n", "utf8");
    const unicodeSafety = checkGitSafety(wtDir, ["caf\u00e9.md"]);
    assert.equal(unicodeSafety.ok, false);

    // P1-8: corrupt .agent-harness.json + --force backs up and regenerates cleanly.
    const corruptRepo = createTempGitRepo("overwatch-v131-corrupt-cfg-");
    try {
      fs.writeFileSync(path.join(corruptRepo, ".agent-harness.json"), "{ invalid json", "utf8");
      assert.throws(() => initRepo({ targetDir: corruptRepo }), HarnessConfigError);
      const healed = initRepo({ targetDir: corruptRepo, force: true });
      assert.equal(healed.applied, true);
      assert.ok(healed.backupDir);
      assert.equal(loadHarnessConfig(corruptRepo).cockpit, "t3");
    } finally {
      fs.rmSync(corruptRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  } finally {
    try { git(repo, ["worktree", "remove", "--force", wtDir]); } catch {}
    fs.rmSync(wtDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }

  // P1-5, P1-6, P1-8: verifyHooks timeout / ENOENT / --skip-hooks / ENOBUFS / npm_execpath / drive-relative cwd.
  const hookRepo = createTempGitRepo("overwatch-v131-hooks-");
  try {
    initRepo({ targetDir: hookRepo, cockpit: "t3" });
    const cfgPath = path.join(hookRepo, ".agent-harness.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfg.minSystemFreeGiB = 0.01;
    cfg.verifyHooks = [
      { name: "slow-timeout", command: "node", args: ["-e", "setTimeout(() => {}, 5000)"], timeoutMs: 120, required: true },
      { name: "missing-bin", command: "nonexistent-binary-overwatch-xyz", args: [], required: true },
      { name: "overflow-buf", command: "node", args: ["-e", "process.stdout.write('x'.repeat(2048))"], maxBuffer: 256, required: true },
    ];
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    git(hookRepo, ["add", "-A"]);
    git(hookRepo, ["commit", "-m", "test: hook edge cases"]);

    const vRes = await runVerify({ repo: hookRepo, minSystemFreeGiB: 0.01 });
    assert.equal(vRes.ok, false);
    const tCheck = vRes.checks.find((c) => c.name === "hook:slow-timeout");
    assert.equal(tCheck.timedOut, true);
    assert.match(tCheck.detail, /timeout/);
    const eCheck = vRes.checks.find((c) => c.name === "hook:missing-bin");
    assert.equal(eCheck.timedOut, false);
    assert.equal(eCheck.errorCode, "ENOENT");
    const bCheck = vRes.checks.find((c) => c.name === "hook:overflow-buf");
    assert.equal(bCheck.timedOut, false, "ENOBUFS must NOT be misreported as timeout");
    assert.equal(bCheck.errorCode, "ENOBUFS");
    assert.match(bCheck.detail, /ENOBUFS/);

    // --skip-hooks bypasses verifyHooks cleanly.
    const skipRes = await runVerify({ repo: hookRepo, minSystemFreeGiB: 0.01, skipHooks: true });
    assert.equal(skipRes.ok, true);
    assert.equal(skipRes.checks.some((c) => c.kind === "verifyHook"), false);

    // P2-A: symmetric npm + npx-cli.js must resolve sibling npm-cli.js, never execute npx-cli.js directly.
    const bogusExec = path.join(hookRepo, "npx-cli.js");
    const siblingNpmCli = path.join(hookRepo, "npm-cli.js");
    fs.writeFileSync(bogusExec, "// dummy npx\n", "utf8");
    fs.writeFileSync(siblingNpmCli, "// dummy npm\n", "utf8");
    const npmResolved = resolveHookInvocation("npm", ["--version"], { env: { npm_execpath: bogusExec }, platform: "win32" });
    assert.equal(npmResolved.argv[0], siblingNpmCli, "command=npm with npm_execpath=npx-cli.js must resolve sibling npm-cli.js");

    // Drive-relative cwd rejected fail-closed.
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), verifyHooks: [{ name: "drv", command: "node", cwd: "C:subdir" }] }),
      HarnessConfigError,
    );
  } finally {
    fs.rmSync(hookRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }

  // P1-6 & P2-A: invalid numeric CLI flags rejected, and --redact-paths redacts standalone username, tmpDir before home, and short usernames with word boundaries.
  for (const badArgs of [
    ["doctor", "--min-free-gib", "abc"],
    ["doctor", "--min-free-gib", "0"],
    ["wakeup", "--yellow", "-5"],
    ["wakeup", "--yellow", "200", "--red", "100"],
    ["wakeup", "--timeout-ms", "0"],
    ["wakeup", "--active-window-min", "Infinity"],
  ]) {
    await assert.rejects(() => runOverwatchCli(badArgs, { out: () => {}, err: () => {} }), /Invalid/);
  }
  const sampleUser = ["Alice", "Operator"].join("");
  const fakeHome = ["C:", "Users", sampleUser].join("\\");
  const fakeTmp = [fakeHome, "AppData", "Local", "Temp"].join("\\");
  const fakeRepo = [fakeHome, "work", "repo"].join("\\");
  const redactedStr = redactValue(
    `Author ${sampleUser} ran in ${fakeTmp}\\job.tmp and ${fakeRepo}\\src`,
    { repoRoot: fakeRepo, home: fakeHome, tmpDir: fakeTmp, username: sampleUser },
  );
  assert.equal(redactedStr.includes(sampleUser), false, "standalone username outside paths must be redacted");
  assert.ok(redactedStr.includes("<user>"), "standalone username must map to <user>");
  assert.ok(redactedStr.includes("<tmp>"), "tmpDir nested under home must match <tmp> before <home>");
  assert.ok(redactedStr.includes("<repo>"), "repoRoot must match <repo>");
  const shortUserRedacted = redactValue("user sam opened sample file", { repoRoot: null, home: "", tmpDir: "", username: "sam" });
  assert.equal(shortUserRedacted, "user <user> opened sample file", "short username redaction must respect word boundaries");

  // P2-2: uninitialized repo must FAIL scripts/agent in runDoctor (never fall back to package harness/tools); t3-ctl honors t3.mode; deep-clone & legacy validation (P2-3); opencode-ctl --help & --decision (P2-4).
  const uninitRepo = createTempGitRepo("overwatch-v131-uninit-");
  try {
    const uninitDoc = await runDoctor({ repo: uninitRepo, minSystemFreeGiB: 0.01 });
    assert.equal(uninitDoc.checks.find((c) => c.name === "scripts/agent").status, "FAIL");

    // t3.mode: auto MCP fallback in doctor (deterministically forced absent via t3Locate) and t3-ctl status/env.
    fs.writeFileSync(
      path.join(uninitRepo, ".agent-harness.json"),
      `${JSON.stringify({ cockpit: "all", t3: { mode: "auto" } }, null, 2)}\n`,
      "utf8",
    );
    const autoDoc = await runDoctor({ repo: uninitRepo, minSystemFreeGiB: 0.01, t3Locate: () => null });
    const modeRow = autoDoc.checks.find((c) => c.name === "t3-mode");
    assert.ok(modeRow, "auto -> mcp fallback must emit t3-mode row when t3 binary is absent");
    assert.equal(modeRow.status, "PASS");
    assert.match(modeRow.detail, /auto -> mcp fallback/i);

    // Non-vacuous directory-at-tool-path check: populate every other tool as a regular file so ONLY overwatch.mjs directory causes FAIL.
    const dirToolRepo = createTempGitRepo("overwatch-v131-dirtool-");
    try {
      initRepo({ targetDir: dirToolRepo, cockpit: "t3", withDocs: false, withTests: false });
      fs.unlinkSync(path.join(dirToolRepo, "scripts", "agent", "overwatch.mjs"));
      fs.mkdirSync(path.join(dirToolRepo, "scripts", "agent", "overwatch.mjs"), { recursive: true });
      const dirToolDoc = await runDoctor({ repo: dirToolRepo, minSystemFreeGiB: 0.01 });
      const toolsRow = dirToolDoc.checks.find((c) => c.name === "scripts/agent");
      assert.equal(toolsRow.status, "FAIL");
      assert.match(toolsRow.detail, /overwatch\.mjs/);
      assert.equal(toolsRow.detail.includes("privacy-scan.mjs"), false, "only the directory-replaced tool should be flagged");
    } finally {
      fs.rmSync(dirToolRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), verifyHooks: [{ name: "inf", command: "node", maxBuffer: Infinity }] }),
      HarnessConfigError,
    );

    const mcpCfg = { ...structuredClone(DEFAULT_HARNESS_CONFIG), t3: { mode: "mcp" } };
    const mcpStatus = await cmdT3Status({ repo: uninitRepo }, { cfg: mcpCfg });
    assert.equal(mcpStatus.status, T3_STATUS.MCP);
    const disCfg = { ...structuredClone(DEFAULT_HARNESS_CONFIG), t3: { mode: "disabled" } };
    const disEnv = await cmdT3Env({ repo: uninitRepo }, { cfg: disCfg });
    assert.equal(disEnv.status, T3_STATUS.DISABLED);

    // P2-3: loadHarnessConfig deep-clones defaults; legacy invalid config fails closed.
    const cfg1 = loadHarnessConfig(uninitRepo);
    cfg1.docScanDirs.push("mutated-test");
    assert.equal(DEFAULT_HARNESS_CONFIG.docScanDirs.includes("mutated-test"), false);
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), extraLeakRegexes: ["[invalid"] }),
      HarnessConfigError,
    );
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), privacyAllow: ["file:"] }),
      HarnessConfigError,
    );
    assert.throws(
      () => validateHarnessConfig({ ...structuredClone(DEFAULT_HARNESS_CONFIG), docScanDirs: [""] }),
      HarnessConfigError,
    );

    // P2-4: opencode-ctl --help succeeds cleanly and rejects --decision always.
    assert.equal(await runOpenCodeCli(["--help"]), 0);
    await assert.rejects(() => runOpenCodeCli(["approve-safe", "--repo", uninitRepo, "--decision", "always"]), /once/);
  } finally {
    fs.rmSync(uninitRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test("v1.3.1 independent adversarial audit regressions (P0-A..D, P1-A..I, P2-A..C)", async () => {
  // 1. P0-C & P1-G & P2-C: \r\r\n, double BOM, tab-indented fence, 4-space indented marker, multiline/trailing-text markers.
  const replacement = '<!-- overwatch:managed:start version="1.3.1" -->\n# Fresh Managed\n<!-- overwatch:managed:end -->';
  const crCrLfDoc = [
    "# Top",
    '<!-- overwatch:managed:start version="1.0.0" -->',
    "old body",
    "<!-- overwatch:managed:end -->",
    "# Footer",
    "",
  ].join("\r\r\n");
  const rCr1 = reconcileManagedBlock(crCrLfDoc, replacement, { injectIfMissing: true });
  const rCr2 = reconcileManagedBlock(rCr1.content, replacement, { injectIfMissing: true });
  assert.equal(rCr2.status, "unchanged", "\\r\\r\\n managed block must reconcile cleanly and stay strictly idempotent");
  assert.equal(rCr2.content, rCr1.content);
  assert.ok(rCr1.content.includes("# Top") && rCr1.content.includes("# Footer") && rCr1.content.includes("# Fresh Managed"));

  for (const dblBomDoc of [
    `\uFEFF\uFEFF# Top\n<!-- overwatch:managed:start version="1.0.0" -->\nold\n<!-- overwatch:managed:end -->\n# Footer\n`,
    `\uFEFF\uFEFF<!-- overwatch:managed:start version="1.0.0" -->\nold\n<!-- overwatch:managed:end -->\n`,
  ]) {
    const rb1 = reconcileManagedBlock(dblBomDoc, replacement, { injectIfMissing: true });
    const rb2 = reconcileManagedBlock(rb1.content, replacement, { injectIfMissing: true });
    assert.equal(rb2.status, "unchanged", "double-BOM document must reconcile cleanly and stay strictly idempotent");
    assert.equal(rb1.content.startsWith("\uFEFF"), true);
    assert.equal(rb1.content.slice(1).includes("\uFEFF"), false);
  }

  // Tab-indented fence does NOT open a fence and hide managed markers; 4-space indented marker example IS ignored.
  const tabFenceDoc = '\t```md\n<!-- overwatch:managed:start version="1.0.0" -->\nold\n<!-- overwatch:managed:end -->\n';
  assert.equal(inspectManagedBlock(tabFenceDoc).hasStart, true, "tab-indented backticks must not open a Markdown fence");
  const fourSpaceDoc = '    <!-- overwatch:managed:start version="1.0.0" -->\n    example\n    <!-- overwatch:managed:end -->\n';
  assert.equal(inspectManagedBlock(fourSpaceDoc).hasStart, false, "4-space indented code block marker example must be ignored");
  assert.equal(inspectManagedBlock('<!-- overwatch:managed:start version="1.0.0" --> trailing\n<!-- overwatch:managed:end -->\n').malformed, true);
  assert.equal(inspectManagedBlock('<!-- overwatch:managed:start\nversion="1.0.0" -->\n<!-- overwatch:managed:end -->\n').malformed, true);

  // 2. P0-D & P1-I: inline privacy-allow comment syntax + same-line isolation, assigned-secret env vars, JSON backslash self-exempt, file:// variants, MD5 non-FP.
  const realLeakPath = ["C:", "Users", "RealPerson", "secret-repo"].join("/");
  const fixturePath = ["Z:", "Fixture", "a.txt"].join("/");
  assert.ok(
    scanTextForPrivacy(`const a = "${fixturePath}"; const b = "${realLeakPath}"; // privacy-allow: fixture a`, { allowTokens: [], identities: [] })
      .some((f) => f.detail.includes("RealPerson")),
    "P0-D: inline privacy-allow must NEVER waive an unrelated leak on the same line",
  );
  assert.ok(
    scanTextForPrivacy(`const s = "privacy-allow-list"; const p = "${realLeakPath}";`, { allowTokens: [], identities: [] })
      .some((f) => f.detail.includes("RealPerson")),
    "P0-D: privacy-allow-list in string literal must NEVER waive leaks",
  );
  assert.ok(
    scanTextForPrivacy(`const s = "// privacy-allow: fake"; const p = "${realLeakPath}";`, { allowTokens: [], identities: [] })
      .some((f) => f.detail.includes("RealPerson")),
    "P0-D: // privacy-allow inside a string literal must NEVER waive leaks",
  );

  for (const envVarLine of [
    `${["OPENAI", "API_KEY"].join("_")}=${"A".repeat(16)}`,
    `${["DB", "PASSWORD"].join("_")}=${"P".repeat(16)}`,
    `${["APP", "SECRET"].join("_")}=${"S".repeat(16)}`,
  ]) {
    assert.ok(
      scanTextForPrivacy(envVarLine, { allowTokens: [], identities: [] }).some((f) => f.kind === "assigned-secret"),
      `P1-I: must catch env var assigned-secret: ${envVarLine}`,
    );
  }
  assert.equal(
    scanTextForPrivacy("file:////?/C:/path/to/repo", { allowTokens: [], identities: [] }).length,
    0,
    "P1-I: file:////?/C:/path/to/repo must not false-positive",
  );
  for (const badFileUri of [
    `file:///?/${["C:", "Users", "RealPerson", "secret"].join("/")}`,
    `FILE:///${["Users", "RealPerson", "secret"].join("/")}`,
    `file://localhost/${["Users", "RealPerson", "secret"].join("/")}`,
  ]) {
    assert.ok(
      scanTextForPrivacy(badFileUri, { allowTokens: [], identities: [] }).length >= 1,
      `P1-I: must catch ${badFileUri}`,
    );
  }
  assert.equal(
    scanTextForPrivacy("md5=0d41d8cd98f00b204e9800998ecf8427", { allowTokens: [], identities: [] }).length,
    0,
    "P1-I: pure lowercase hex MD5 must not false-positive as real-cloud-folder-id",
  );
  assert.ok(
    scanTextForPrivacy(`id=${["1AbCdEfGhIjKlMnOpQrStUvWxYz", "01234-"].join("")}`, { allowTokens: [], identities: [] })
      .some((f) => f.kind === "real-cloud-folder-id"),
    "real mixed-case bare Drive ID ending in hyphen must still be caught",
  );

  // JSON-escaped Windows backslash privacyAllow self-exemption without waiving sibling leak.
  const cfgSelfRepo = createTempGitRepo("overwatch-v131-cfgself-");
  try {
    const winMountEscaped = ["Z:", "CustomMount"].join("\\\\");
    fs.writeFileSync(
      path.join(cfgSelfRepo, ".agent-harness.json"),
      `${JSON.stringify({ privacyAllow: [{ file: "tests/**", pattern: winMountEscaped }] }, null, 2)}\n`,
      "utf8",
    );
    git(cfgSelfRepo, ["add", "-A"]);
    git(cfgSelfRepo, ["commit", "-m", "chore: add windows backslash privacyAllow"]);
    const cleanSelf = scanTrackedFilesForPrivacy(cfgSelfRepo, { trackedOnly: true });
    assert.equal(cleanSelf.findings.length, 0, "P1-I: JSON-escaped Windows backslash privacyAllow must not self-flag");
  } finally {
    fs.rmSync(cfgSelfRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }

  // 3. P0-A, P1-F, P1-G, P1-H, P2-A, P2-C: junction escapes, schema-corrupt --force heal, uppercase SHA-256, unborn HEAD, ..tools dir, git mv, JSON error output, live 0-byte sync lock.
  const secRepo = createTempGitRepo("overwatch-v131-sec-");
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v131-outside-"));
  const decoyGit = createTempGitRepo("overwatch-v131-decoygit-");
  try {
    initRepo({ targetDir: secRepo, cockpit: "t3", withDocs: false, withTests: true });
    // P1-F: uppercase SHA-256 hex in manifest must NOT trigger false conflict on upgrade.
    const manifestPath = path.join(secRepo, MANIFEST_FILENAME);
    const mf = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    for (const key of Object.keys(mf.files)) mf.files[key].sha256 = mf.files[key].sha256.toUpperCase();
    fs.writeFileSync(manifestPath, `${JSON.stringify(mf, null, 2)}\n`, "utf8");
    git(secRepo, ["add", "-A"]);
    git(secRepo, ["commit", "-m", "chore: uppercase manifest hashes"]);
    const upgUpper = upgradeRepo({ targetDir: secRepo, apply: true });
    assert.equal(upgUpper.conflicts.length, 0, "P1-F: uppercase SHA-256 hex in manifest must not cause false conflict");

    // P1-F: schema-corrupt valid JSON {"t3": null} fails without --force and heals cleanly with --apply --force.
    fs.writeFileSync(path.join(secRepo, ".agent-harness.json"), '{"t3": null}\n', "utf8");
    git(secRepo, ["add", "-A"]);
    git(secRepo, ["commit", "-m", "chore: corrupt schema config"]);
    assert.throws(() => adoptRepo({ targetDir: secRepo, apply: true }), HarnessConfigError);
    // P2-A: overwatch verify --json on invalid config emits structured JSON error and exits 2.
    const errJsonOut = [];
    const errJsonCode = await runOverwatchCli(["verify", "--repo", secRepo, "--json"], {
      out: (line) => errJsonOut.push(line),
      err: () => {},
    });
    assert.equal(errJsonCode, 2);
    assert.equal(JSON.parse(errJsonOut.at(-1)).code, "INVALID_HARNESS_CONFIG");

    const healed = adoptRepo({ targetDir: secRepo, apply: true, force: true });
    assert.equal(healed.applied, true);
    assert.equal(loadHarnessConfig(secRepo).t3.mode, "mcp");

    // P2-C: directory named "..tools" inside repo must be allowed as verifyHooks.cwd.
    const dotDotToolsDir = path.join(secRepo, "..tools");
    fs.mkdirSync(dotDotToolsDir, { recursive: true });
    const cfgDotDot = JSON.parse(fs.readFileSync(path.join(secRepo, ".agent-harness.json"), "utf8"));
    cfgDotDot.verifyHooks = [{ name: "dotdot-dir", command: "node", args: ["-e", "process.exit(0)"], cwd: "..tools" }];
    fs.writeFileSync(path.join(secRepo, ".agent-harness.json"), `${JSON.stringify(cfgDotDot, null, 2)}\n`, "utf8");
    git(secRepo, ["add", "-A"]);
    git(secRepo, ["commit", "-m", "chore: add ..tools hook"]);
    const dotDotVerify = await runVerify({ repo: secRepo, minSystemFreeGiB: 0.01 });
    assert.equal(dotDotVerify.checks.find((c) => c.name === "hook:dotdot-dir").status, "PASS");

    // P0-A: Windows junction / symlink at tests/ pointing outside repo must FAIL agentScripts.test.mjs EVEN with --skip-hooks.
    const sentinelOutside = path.join(outsideDir, "ran-outside-test.txt");
    fs.writeFileSync(
      path.join(outsideDir, "agentScripts.test.mjs"),
      `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(sentinelOutside)}, "executed");\n`,
      "utf8",
    );
    fs.rmSync(path.join(secRepo, "tests"), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    let junctionCreated = false;
    try {
      fs.symlinkSync(outsideDir, path.join(secRepo, "tests"), process.platform === "win32" ? "junction" : "dir");
      junctionCreated = true;
    } catch {}
    if (junctionCreated) {
      const escVerify = await runVerify({ repo: secRepo, skipHooks: true, minSystemFreeGiB: 0.01 });
      assert.equal(fs.existsSync(sentinelOutside), false, "P0-A: junctioned tests/agentScripts.test.mjs must NEVER execute");
      assert.equal(escVerify.ok, false);
      assert.equal(escVerify.checks.find((c) => c.name === "agentScripts.test.mjs").status, "FAIL");
      fs.unlinkSync(path.join(secRepo, "tests"));

      // P2-B: Windows junction escape via verifyHooks[].cwd must fail closed without executing the hook.
      const hookLinkDir = path.join(secRepo, "escape-hook-cwd");
      fs.symlinkSync(outsideDir, hookLinkDir, process.platform === "win32" ? "junction" : "dir");
      const hookSentinel = path.join(outsideDir, "ran-outside-hook.txt");
      const cfgEsc = JSON.parse(fs.readFileSync(path.join(secRepo, ".agent-harness.json"), "utf8"));
      cfgEsc.verifyHooks = [{
        name: "escape-cwd",
        command: "node",
        args: ["-e", `require("node:fs").writeFileSync(${JSON.stringify(hookSentinel)}, "ran")`],
        cwd: "escape-hook-cwd",
      }];
      fs.writeFileSync(path.join(secRepo, ".agent-harness.json"), `${JSON.stringify(cfgEsc, null, 2)}\n`, "utf8");
      const hookEscRes = await runVerify({ repo: secRepo, minSystemFreeGiB: 0.01 });
      assert.equal(fs.existsSync(hookSentinel), false, "junctioned verifyHooks.cwd must NEVER execute");
      assert.equal(hookEscRes.checks.find((c) => c.name === "hook:escape-cwd").status, "FAIL");
      fs.unlinkSync(hookLinkDir);
      cfgEsc.verifyHooks = [];
      fs.writeFileSync(path.join(secRepo, ".agent-harness.json"), `${JSON.stringify(cfgEsc, null, 2)}\n`, "utf8");
    }

    // P1-G: directory or symlinked .agent-harness.json refused fail-closed by loadHarnessConfig.
    const dirCfgRepo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v131-dircfg-"));
    try {
      fs.mkdirSync(path.join(dirCfgRepo, ".agent-harness.json"));
      assert.throws(() => loadHarnessConfig(dirCfgRepo), HarnessConfigError);
    } finally {
      fs.rmSync(dirCfgRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
    const outsideCfg = path.join(outsideDir, "evil.json");
    fs.writeFileSync(outsideCfg, '{"cockpit":"generic"}\n', "utf8");
    const realCfg = path.join(secRepo, ".agent-harness.json");
    const savedCfg = fs.readFileSync(realCfg, "utf8");
    let cfgLinkCreated = false;
    try {
      fs.unlinkSync(realCfg);
      fs.symlinkSync(outsideCfg, realCfg);
      cfgLinkCreated = true;
    } catch {
      fs.writeFileSync(realCfg, savedCfg, "utf8");
    }
    if (cfgLinkCreated) {
      assert.throws(() => loadHarnessConfig(secRepo), HarnessConfigError);
      fs.unlinkSync(realCfg);
      fs.writeFileSync(realCfg, savedCfg, "utf8");
    }

    // P1-H: poisoned GIT_DIR does not corrupt overwatch doctor; P2-A: fresh git init (unborn HEAD) passes git-repo.
    const unbornRepo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v131-unborn-"));
    const prevGitDir = process.env.GIT_DIR;
    try {
      git(unbornRepo, ["init", "-b", "main"]);
      process.env.GIT_DIR = path.join(decoyGit, ".git");
      const unbornDoc = await runDoctor({ repo: unbornRepo, minSystemFreeGiB: 0.01 });
      assert.equal(unbornDoc.checks.find((c) => c.name === "git-repo").status, "PASS", "P2-A: freshly git init repo (unborn HEAD) must pass git-repo");
    } finally {
      if (prevGitDir === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = prevGitDir;
      fs.rmSync(unbornRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }

    // P2-B: git mv rename detected by checkGitSafety.
    git(secRepo, ["mv", "AGENTS.md", "AGENTS.moved.md"]);
    const mvSafety = checkGitSafety(secRepo, ["AGENTS.md"]);
    assert.equal(mvSafety.ok, false, "git mv rename must mark original path dirty in checkGitSafety");
    assert.ok(mvSafety.overlappingDirtyFiles.includes("AGENTS.md"));
    git(secRepo, ["mv", "AGENTS.moved.md", "AGENTS.md"]);

    // P1-H: acquireSyncLock must NOT steal a freshly created 0-byte lockfile within grace window.
    const lockPath = path.join(outsideDir, "fresh-empty.lock");
    fs.writeFileSync(lockPath, "", "utf8");
    const contended = acquireSyncLock({ lockPath, waitSec: 0, repoRoot: secRepo, emptyGraceMs: 5000 });
    assert.equal(contended.acquired, false, "P1-H: fresh 0-byte lockfile must NOT be stolen within grace window");
    const staleTaken = acquireSyncLock({ lockPath, waitSec: 0, repoRoot: secRepo, emptyGraceMs: 0 });
    assert.equal(staleTaken.acquired, true, "aged empty lockfile outside grace window should be reclaimed");
    releaseSyncLock(lockPath);
  } finally {
    fs.rmSync(secRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    fs.rmSync(outsideDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    fs.rmSync(decoyGit, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test("ship blockers: scripts/agent junction fails closed, assigned-secret precision, cleanGitEnv, NUL boundary", async () => {
  // P1-7: assigned-secret rejects function calls & identifier/property lookups while catching real literals.
  assert.deepEqual(scanTextForPrivacy("const password = getStoredPassword();"), []);
  assert.deepEqual(scanTextForPrivacy("const token = cfg.apiToken;"), []);
  assert.deepEqual(scanTextForPrivacy("const apiKey = process.env.API_KEY;"), []);
  const camelSecret = `const db${"Password"} = "${"SuperSecret"}${"Password123"}";`;
  const envSecret = `${["DB", "PASSWORD"].join("_")}=${"realpass"}${"123"}`;
  assert.ok(
    scanTextForPrivacy(camelSecret).some((f) => f.kind === "assigned-secret"),
    "camelCase quoted secret literal must be caught",
  );
  assert.ok(
    scanTextForPrivacy(envSecret).some((f) => f.kind === "assigned-secret"),
    "unquoted .env DB_PASSWORD secret must be caught",
  );

  // P1-2: cleanGitEnv strips GIT_* keys case-insensitively and pins GIT_OPTIONAL_LOCKS=0.
  const cleaned = cleanGitEnv({
    git_dir: "/tmp/evil",
    Git_Work_Tree: "/tmp/evil",
    GIT_INDEX_FILE: "/tmp/idx",
    git_common_dir: "/tmp/common",
    git_optional_locks: "1",
    SAFE_VAR: "keep",
  });
  assert.equal(cleaned.SAFE_VAR, "keep");
  assert.equal(cleaned.GIT_OPTIONAL_LOCKS, "0");
  assert.equal("git_dir" in cleaned, false);
  assert.equal("Git_Work_Tree" in cleaned, false);
  assert.equal("GIT_INDEX_FILE" in cleaned, false);
  assert.equal("git_common_dir" in cleaned, false);
  assert.equal("git_optional_locks" in cleaned, false);

  // P1-6: opencode-ctl approve-safe must NOT strip > NUL_pwned.txt.
  const nulAttack = classifyPermission({ metadata: { command: "cat README.md > NUL_pwned.txt" } });
  assert.notEqual(nulAttack.decision, "allow", "redirection to NUL_pwned.txt must be refused");
  const nulSafe = classifyPermission({ metadata: { command: "git status > NUL" } });
  assert.equal(nulSafe.decision, "allow", "legitimate git status > NUL remains safe");

  // P0-1 + P1-7 (--redact-paths error redaction): scripts/agent junction must block agentScripts.test.mjs execution.
  const tmpRepo = createTempGitRepo("overwatch-v131-scripts-junc-");
  const outsideTools = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-v131-evil-tools-"));
  try {
    initRepo({ targetDir: tmpRepo, cockpit: "t3", withDocs: false, withTests: true });
    const sentinel = path.join(outsideTools, "scripts-agent-junction-ran.txt");
    // Replace regular tests/agentScripts.test.mjs with a probe that records if verify ever runs it.
    fs.writeFileSync(
      path.join(tmpRepo, "tests", "agentScripts.test.mjs"),
      `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(sentinel)}, "ran");\n`,
      "utf8",
    );
    // Replace scripts/agent with a junction pointing outside the repo.
    const scriptsAgentPath = path.join(tmpRepo, "scripts", "agent");
    fs.rmSync(scriptsAgentPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    let linkOk = false;
    try {
      fs.symlinkSync(outsideTools, scriptsAgentPath, process.platform === "win32" ? "junction" : "dir");
      linkOk = true;
    } catch {}
    if (linkOk) {
      const verifyRes = await runVerify({ repo: tmpRepo, skipHooks: true, minSystemFreeGiB: 0.01 });
      assert.equal(fs.existsSync(sentinel), false, "P0-1: agentScripts.test.mjs MUST NOT run when scripts/agent is a junction");
      assert.equal(verifyRes.ok, false);
      assert.equal(verifyRes.checks.find((c) => c.name === "agentScripts.test.mjs").status, "FAIL");
      fs.unlinkSync(scriptsAgentPath);
    }

    // P1-7: agent-overwatch doctor --redact-paths --json must redact paths in HarnessConfigError output.
    fs.writeFileSync(path.join(tmpRepo, ".agent-harness.json"), "{ invalid json", "utf8");
    const redactedLines = [];
    const code = runInstallerCli(["doctor", "--repo", tmpRepo, "--redact-paths", "--json"], {
      log: (line) => redactedLines.push(line),
      err: () => {},
    });
    assert.equal(code, 2);
    const errText = redactedLines.join("\n");
    assert.equal(errText.includes(tmpRepo), false, "HarnessConfigError JSON must redact target repo path");
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    fs.rmSync(outsideTools, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test("v1.3.6 trimSnippet keeps ranked diagnostic headlines alongside tail context without weakening verify assertions (Bug #1)", () => {
  assert.equal(trimSnippet("", "", 8), "");
  assert.equal(trimSnippet("  \r\n\t ", "   ", 8), "");
  assert.equal(trimSnippet(undefined, null, 8), "");

  assert.equal(trimSnippet("alpha\r\nbeta\r\ngamma", "", 8), "alpha\nbeta\ngamma");
  assert.equal(trimSnippet("alpha\r\nbeta", "gamma", 8), "alpha\nbeta\ngamma");
  assert.equal(trimSnippet("only", "", 1), "only");

  const node22Tap = [
    "TAP version 13",
    "# Subtest: agentScripts.test.mjs",
    "not ok 1 - core tool hash matches manifest",
    "  ---",
    "  duration_ms: 12.34",
    "  type: 'test'",
    "  location: 'scripts/agent/agentScripts.test.mjs:42:3'",
    "  failureType: 'testCodeFailure'",
    "  error: |-",
    "    Hash mismatch for scripts/agent/code-outline.mjs",
    "  code: 'ERR_ASSERTION'",
    "  ...",
    "# tests 1",
    "# suites 0",
    "# pass 0",
    "# fail 1",
    "# cancelled 0",
    "# skipped 0",
    "# todo 0",
    "# duration_ms 123.45",
  ];
  const node22Snippet = trimSnippet(node22Tap.join("\n"), "", 8);
  const node22Lines = node22Snippet.split("\n");
  assert.equal(node22Lines.length, 8);
  assert.ok(node22Lines.includes("not ok 1 - core tool hash matches manifest"));
  assert.ok(node22Lines.includes("# fail 1"));
  assert.ok(node22Lines.includes("# duration_ms 123.45"));
  assert.ok(node22Snippet.includes("not ok 1 - core tool hash matches manifest"));

  const node24Output = [
    "\u25B6 scripts/agent/agentScripts.test.mjs",
    "\u2139 tests 1",
    "\u2139 suites 0",
    "\u2139 pass 0",
    "\u2139 fail 1",
    "\u2139 cancelled 0",
    "\u2139 skipped 0",
    "\u2139 todo 0",
    "\u2139 duration_ms 123.45",
    "",
    "\u2716 failing tests:",
    "",
    "test at scripts/agent/agentScripts.test.mjs:42:3",
    "\u2716 hash mismatch check (3.21ms)",
    "  AssertionError [ERR_ASSERTION]: Hash mismatch for scripts/agent/code-outline.mjs",
    "      at TestContext.<anonymous> (scripts/agent/agentScripts.test.mjs:42:3)",
    "      at Test.runInAsyncScope (node:internal/test_runner/test:1113:25)",
    "      at Test.processPendingSubtests (node:internal/test_runner/test:788:12)",
    "      at node:internal/test_runner/runner:123:4",
    "  {",
    "    generatedMessage: false,",
    "    code: 'ERR_ASSERTION',",
    "    actual: 'bbb',",
    "    expected: 'aaa',",
    "    operator: 'strictEqual',",
    "    diff: 'simple'",
    "  }",
  ].join("\n");
  const node24Snippet = trimSnippet(node24Output, "", 8);
  const node24Lines = node24Snippet.split("\n");
  assert.equal(node24Lines.length, 8);
  assert.ok(node24Lines.includes("  AssertionError [ERR_ASSERTION]: Hash mismatch for scripts/agent/code-outline.mjs"));
  assert.ok(node24Lines.includes("\u2139 fail 1"));
  assert.ok(node24Lines.includes("\u2716 failing tests:"));
  assert.ok(node24Lines.includes("\u2716 hash mismatch check (3.21ms)"));
  assert.ok(node24Lines.includes("  }"));
  assert.equal(node24Snippet.includes("    generatedMessage: false,"), false);
  assert.equal(node24Snippet.includes("      at TestContext.<anonymous>"), false);
  const node24WideLines = trimSnippet(node24Output, "", 10).split("\n");
  assert.equal(node24WideLines.length, 10);
  assert.ok(node24WideLines.includes("test at scripts/agent/agentScripts.test.mjs:42:3"));
  assert.ok(node24WideLines.includes("  AssertionError [ERR_ASSERTION]: Hash mismatch for scripts/agent/code-outline.mjs"));
  assert.ok(node24WideLines.includes("\u2139 fail 1"));

  const plainLines = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`);
  const plain = plainLines.join("\n");
  assert.equal(trimSnippet(plain, "", 0), "line 12");
  assert.equal(trimSnippet(plain, "", 1), "line 12");
  assert.equal(trimSnippet(plain, "", 2), "line 11\nline 12");
  assert.equal(trimSnippet(plain, "", 8), plainLines.slice(-8).join("\n"));
  assert.equal(trimSnippet(plain, "", 3.9), plainLines.slice(-3).join("\n"));
  assert.equal(trimSnippet(plain, "", NaN), plainLines.slice(-8).join("\n"));
  assert.equal(trimSnippet(plain, "", -4), "line 12");

  const mixed = [
    "header",
    "Error: boom",
    "noise 1",
    "noise 2",
    "noise 3",
    "noise 4",
    "noise 5",
    "noise 6",
    "noise 7",
    "tail a",
    "tail b",
    "tail c",
    "tail d",
  ];
  assert.equal(
    trimSnippet(mixed.join("\n"), "", 8),
    ["Error: boom", "noise 5", "noise 6", "noise 7", "tail a", "tail b", "tail c", "tail d"].join("\n"),
  );
});

test("v1.3.6 runVerify hook output preserves Node 24 multi-line failure headline and tail context (Bug #1)", async () => {
  const repo = createTempGitRepo("overwatch-v136-trimsnippet-");
  try {
    initRepo({ targetDir: repo, cockpit: "t3" });
    const cfgPath = path.join(repo, ".agent-harness.json");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    cfg.minSystemFreeGiB = 0.01;
    const failureLines = [
      "\u25B6 scripts/agent/agentScripts.test.mjs",
      "\u2139 tests 1",
      "\u2139 suites 0",
      "\u2139 pass 0",
      "\u2139 fail 1",
      "\u2139 cancelled 0",
      "\u2139 skipped 0",
      "\u2139 todo 0",
      "\u2139 duration_ms 123.45",
      "",
      "\u2716 failing tests:",
      "",
      "test at scripts/agent/agentScripts.test.mjs:42:3",
      "\u2716 hash mismatch check (3.21ms)",
      "  AssertionError [ERR_ASSERTION]: Hash mismatch for scripts/agent/code-outline.mjs",
      "      at TestContext.<anonymous> (scripts/agent/agentScripts.test.mjs:42:3)",
      "      at Test.runInAsyncScope (node:internal/test_runner/test:1113:25)",
      "      at Test.processPendingSubtests (node:internal/test_runner/test:788:12)",
      "      at node:internal/test_runner/runner:123:4",
      "  {",
      "    generatedMessage: false,",
      "    code: 'ERR_ASSERTION',",
      "    actual: 'bbb',",
      "    expected: 'aaa',",
      "    operator: 'strictEqual',",
      "    diff: 'simple'",
      "  }",
    ];
    const asciiJsString = (value) =>
      JSON.stringify(value).replace(/[\u0080-\uffff]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
    const script = `process.stderr.write(${asciiJsString(`${failureLines.join("\n")}\n`)}); process.exit(1);`;
    cfg.verifyHooks = [{ name: "node24-failure", command: "node", args: ["-e", script], required: true }];
    fs.writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    git(repo, ["add", "-A"]);
    git(repo, ["commit", "-m", "chore: add node24 failure hook"]);

    const res = await runVerify({ repo, minSystemFreeGiB: 0.01 });
    assert.equal(res.ok, false);
    const hookCheck = res.checks.find((c) => c.name === "hook:node24-failure");
    assert.ok(hookCheck);
    assert.equal(hookCheck.status, "FAIL");
    const outputLines = hookCheck.output.split("\n");
    assert.ok(outputLines.length <= 8, `expected <=8 output lines, got ${outputLines.length}`);
    assert.ok(hookCheck.output.includes("  AssertionError [ERR_ASSERTION]: Hash mismatch for scripts/agent/code-outline.mjs"));
    assert.ok(hookCheck.output.includes("\u2139 fail 1"));
    assert.ok(hookCheck.output.includes("\u2716 failing tests:"));
    assert.ok(hookCheck.output.includes("  }"));
    const formatted = formatVerify(res);
    assert.match(formatted, /Verify: FAILED/);
    assert.ok(formatted.includes("  AssertionError [ERR_ASSERTION]: Hash mismatch for scripts/agent/code-outline.mjs"));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
