import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installOverwatch, doctorOverwatch, formatDoctorOverwatch, runVerifySubprocess, PACKAGE_VERSION } from "./install.mjs";
import { runCli } from "./cli.mjs";

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("installOverwatch scaffolds all runtime adapters, backs up overwritten files on --force, refuses symlinks, and passes doctorOverwatch", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-installer-"));
  try {
    const first = installOverwatch({ targetDir: tmp, harness: "all", withDocs: true });
    assert.equal(first.version, PACKAGE_VERSION);
    assert.ok(first.copied.includes("scripts/agent/inbox-watchdog.mjs"));
    assert.ok(first.copied.includes("scripts/agent/opencode-ctl.mjs"));
    assert.ok(first.copied.includes("scripts/agent/drive-code-sync.mjs"));
    assert.ok(first.copied.includes("scripts/agent/overwatch.mjs"));
    assert.ok(first.copied.includes("scripts/agent/privacy-scan.mjs"));
    assert.ok(first.copied.includes("scripts/agent/t3-ctl.mjs"));
    assert.ok(first.copied.includes("scripts/agent/swarm-plan.mjs"));
    assert.ok(first.copied.includes(".opencode/agents/explorer.md"));
    assert.ok(first.copied.includes(".opencode/agents/verifier.md"));
    assert.ok(first.copied.includes(".agents/antigravity-self-rotate.ps1"));
    assert.ok(first.copied.includes(".agents/antigravity-self-rotate.sh"));
    assert.ok(first.copied.includes(".claude/agents/explorer.md"));
    assert.ok(first.copied.includes(".claude/agents/verifier.md"));
    assert.ok(first.copied.includes(".kilo/agent/explorer.md"));
    assert.ok(first.copied.includes(".kilo/agent/verifier.md"));
    assert.equal(first.backupDir, null);

    fs.appendFileSync(path.join(tmp, "AGENTS.md"), "\n## Custom Local Note\n", "utf8");
    const second = installOverwatch({ targetDir: tmp, harness: "codex" });
    assert.ok(second.skipped.includes("AGENTS.md"));
    assert.match(fs.readFileSync(path.join(tmp, "AGENTS.md"), "utf8"), /Custom Local Note/);

    const forced = installOverwatch({ targetDir: tmp, harness: "generic", force: true });
    assert.ok(forced.backupDir && forced.backupDir.startsWith(".temp/agent-overwatch-backups/"));
    assert.equal(forced.backedUp.length >= 1, true);

    const doc = doctorOverwatch({ targetDir: tmp, minSystemFreeGiB: 0.01 });
    assert.equal(doc.version, PACKAGE_VERSION);
    assert.equal(doc.healthy, true);
    assert.equal(doc.hasStaging, true);
    assert.equal(fs.existsSync(path.join(tmp, "_handoff", "inbox", "_staging", ".gitkeep")), true);
    assert.match(fs.readFileSync(path.join(tmp, ".gitignore"), "utf8"), /!\/_handoff\/inbox\/_staging\/\.gitkeep/);
    assert.deepEqual(doc.missingTools, []);
    assert.deepEqual(doc.docs.encodingIssues, []);

    const symOutside = path.join(os.tmpdir(), `overwatch-outside-${process.pid}-${Date.now()}.md`);
    fs.writeFileSync(symOutside, "outside-secret", "utf8");
    const symAgents = path.join(tmp, "AGENTS.md");
    fs.unlinkSync(symAgents);
    let symlinkCreated = false;
    try {
      fs.symlinkSync(symOutside, symAgents);
      symlinkCreated = true;
    } catch {}
    if (symlinkCreated) {
      assert.throws(() => installOverwatch({ targetDir: tmp, harness: "generic", force: true }), /symbolic link/);
      assert.equal(fs.readFileSync(symOutside, "utf8"), "outside-secret");
    }
    fs.rmSync(symOutside, { force: true });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("runCli supports --version, -v, version --json, and rejects unknown flags before modifying disk", () => {
  const out = [];
  const log = (msg) => out.push(msg);
  assert.equal(runCli(["--version"], { log }), 0);
  assert.equal(out.at(-1), PACKAGE_VERSION);
  assert.equal(runCli(["-v"], { log }), 0);
  assert.equal(out.at(-1), PACKAGE_VERSION);
  assert.equal(runCli(["version", "--json"], { log }), 0);
  assert.equal(JSON.parse(out.at(-1)).version, PACKAGE_VERSION);
  assert.equal(runCli(["--version", "--json"], { log }), 0);
  assert.equal(JSON.parse(out.at(-1)).version, PACKAGE_VERSION);
  assert.equal(runCli(["-v", "--json"], { log }), 0);
  assert.equal(JSON.parse(out.at(-1)).version, PACKAGE_VERSION);

  assert.throws(() => runCli(["unknown-cmd"], { log }), /Unknown command/);
  assert.throws(() => runCli(["init", "--unknown-flag"], { log }), /Unknown or unsupported option/);
  assert.throws(() => runCli(["init", "--min-free-gib", "5"], { log }), /Unknown or unsupported option/);
  assert.throws(() => runCli(["doctor", "--min-free-gib", "not-a-number"], { log }), /Invalid --min-free-gib/);
  assert.throws(() => runCli(["init", "--target"], { log }), /Missing value for --target/);
});

test("runCli supports default t3 cockpit init --dry-run/apply, --no-docs/--no-tests, adopt, upgrade with post-apply verify, doctor, and HarnessConfigError handling without mutating process.exitCode", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-cli-v131-"));
  const initRepoDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-cli-init-"));
  const prevExitCode = process.exitCode;
  try {
    // 1. init --dry-run renders human-readable preview by default (with exact non-apply hint) and writes NOTHING.
    const initDryOut = [];
    assert.equal(runCli(["init", "--repo", initRepoDir, "--dry-run"], { log: (m) => initDryOut.push(m), err: () => {} }), 0);
    assert.match(initDryOut.join("\n"), /DRY RUN/);
    assert.match(initDryOut.join("\n"), /Re-run without --dry-run to apply changes/);
    assert.equal(fs.readdirSync(initRepoDir).length, 0, "init --dry-run must not create any files or directories");

    // 2. init apply (with --no-docs --no-tests) routes through initRepo() and respects flags & human output.
    const initApplyOut = [];
    assert.equal(
      runCli(["init", "--repo", initRepoDir, "--no-docs", "--no-tests"], { log: (m) => initApplyOut.push(m), err: () => {} }),
      0,
    );
    assert.match(initApplyOut.join("\n"), /APPLIED/);
    assert.equal(fs.existsSync(path.join(initRepoDir, "AGENTS.md")), true);
    assert.equal(fs.existsSync(path.join(initRepoDir, ".agent-harness.manifest.json")), true);
    assert.equal(fs.existsSync(path.join(initRepoDir, "docs", "progress", "GOAL.md")), false, "--no-docs must skip docs scaffold");
    assert.equal(fs.existsSync(path.join(initRepoDir, "tests", "agentScripts.test.mjs")), false, "--no-tests must skip test scaffold");

    // 3. init apply honors existing .agent-harness.json cockpit when --cockpit is omitted (P1-4).
    const genericDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-cli-generic-"));
    try {
      fs.writeFileSync(
        path.join(genericDir, ".agent-harness.json"),
        `${JSON.stringify({ cockpit: "generic", t3: { mode: "disabled" }, minSystemFreeGiB: 0.01 }, null, 2)}\n`,
        "utf8",
      );
      const genOut = [];
      assert.equal(runCli(["init", "--repo", genericDir, "--json"], { log: (m) => genOut.push(m), err: () => {} }), 0);
      const genRes = JSON.parse(genOut.at(-1));
      assert.equal(genRes.cockpit, "generic");
      assert.equal(fs.existsSync(path.join(genericDir, "_handoff", "inbox", ".gitkeep")), true);
      const genDoc = doctorOverwatch({ targetDir: genericDir, minSystemFreeGiB: 0.01 });
      assert.equal(genDoc.healthy, true);
    } finally {
      fs.rmSync(genericDir, { recursive: true, force: true });
    }

    // 4. Brownfield adopt --dry-run / --apply and upgrade --dry-run / --apply (with post-apply verify).
    fs.writeFileSync(path.join(tmp, "AGENTS.md"), "# Brownfield Rules\n", "utf8");
    const out = [];
    const log = (msg) => out.push(msg);

    assert.equal(runCli(["adopt", "--repo", tmp, "--json"], { log }), 0);
    const preview = JSON.parse(out.at(-1));
    assert.equal(preview.dryRun, true);
    assert.equal(preview.cockpit, "t3");
    assert.equal(fs.existsSync(path.join(tmp, ".agent-harness.manifest.json")), false);

    assert.equal(runCli(["adopt", "--repo", tmp, "--apply", "--json"], { log }), 0);
    const applied = JSON.parse(out.at(-1));
    assert.equal(applied.applied, true);
    assert.equal(fs.existsSync(path.join(tmp, ".agent-harness.manifest.json")), true);
    assert.equal(fs.existsSync(path.join(tmp, "scripts", "agent", "opencode-ctl.mjs")), false);
    assert.match(fs.readFileSync(path.join(tmp, "AGENTS.md"), "utf8"), /# Brownfield Rules/);

    assert.equal(runCli(["upgrade", "--repo", tmp, "--json"], { log }), 0);
    const upg = JSON.parse(out.at(-1));
    assert.equal(upg.dryRun, true);

    assert.equal(runCli(["upgrade", "--repo", tmp, "--apply", "--skip-verify", "--json"], { log }), 0);
    const upgSkip = JSON.parse(out.at(-1));
    assert.equal(upgSkip.applied, true);
    assert.equal(upgSkip.verify, undefined);

    assert.equal(runCli(["upgrade", "--repo", tmp, "--apply", "--min-free-gib", "0.01", "--json"], { log }), 1);
    const upgWithVerify = JSON.parse(out.at(-1));
    assert.equal(upgWithVerify.applied, true);
    assert.ok(upgWithVerify.verify && Array.isArray(upgWithVerify.verify.checks), "agent-overwatch upgrade --apply must run post-apply overwatch verify");
    assert.equal(upgWithVerify.verify.checks.some((c) => c.name === "doctor"), true);

    // 5. doctor checks manifest hashes and malformed AGENTS.md; HarnessConfigError returns exit 2 + JSON without mutating process.exitCode.
    const docOut = [];
    assert.equal(runCli(["doctor", "--repo", tmp, "--min-free-gib", "0.01", "--json"], { log: (m) => docOut.push(m) }), 0);
    const docJson = JSON.parse(docOut.at(-1));
    assert.equal(docJson.healthy, true);
    assert.equal(docJson.manifest.checkedCount > 0, true);
    assert.equal(docJson.agentsManagedBlock.hasManagedBlock, true);

    fs.writeFileSync(path.join(tmp, "AGENTS.md"), '<!-- overwatch:managed:start version="1.3.1" -->\n# broken\n', "utf8");
    const badDocOut = [];
    assert.equal(runCli(["doctor", "--repo", tmp, "--min-free-gib", "0.01", "--json"], { log: (m) => badDocOut.push(m) }), 1);
    assert.equal(JSON.parse(badDocOut.at(-1)).agentsManagedBlock.malformed, true);

    const malformedOut = [];
    const malformedCode = runCli(["upgrade", "--repo", tmp, "--json"], { log: (m) => malformedOut.push(m), err: () => {} });
    assert.equal(malformedCode, 2);
    const malformedPayload = JSON.parse(malformedOut.at(-1));
    assert.equal(malformedPayload.status, "refused");
    assert.equal(malformedPayload.code, "MALFORMED_MANAGED_BLOCK");
    assert.equal(process.exitCode, prevExitCode, "runCli must not mutate global process.exitCode");

    // 6. P1-E & P2-A: agent-overwatch doctor passes on package repo itself, never prints "? GiB free", prints every failing check, and supports --redact-paths.
    const selfDocOut = [];
    assert.equal(runCli(["doctor", "--repo", PKG_ROOT, "--min-free-gib", "0.01"], { log: (m) => selfDocOut.push(m) }), 0);
    const selfDocText = selfDocOut.join("\n");
    assert.match(selfDocText, /Doctor: OK/);
    assert.equal(selfDocText.includes("? GiB free"), false, "doctor must report actual numeric GiB free");

    const redactedDocOut = [];
    assert.equal(runCli(["doctor", "--repo", PKG_ROOT, "--min-free-gib", "0.01", "--redact-paths", "--json"], { log: (m) => redactedDocOut.push(m) }), 0);
    const redactedDoc = JSON.parse(redactedDocOut.at(-1));
    assert.equal(redactedDoc.targetRoot, "<repo>");

    const failedFmt = formatDoctorOverwatch({
      version: PACKAGE_VERSION,
      cockpit: "generic",
      healthy: false,
      targetRoot: "<repo>",
      missingTools: [],
      hasInbox: false,
      hasAgentsMd: true,
      agentsManagedBlock: { hasManagedBlock: true, version: PACKAGE_VERSION, malformed: false },
      manifest: { present: true, valid: true, checkedCount: 0, missing: [], missingExpected: [], modified: [], invalidFiles: [] },
      health: { diskLow: false, freeGiB: 50 },
      docs: { owExists: true, owSize: 20000, owUnder15KB: false, leaks: [], brokenLinks: [], encodingIssues: [], forbiddenTerms: [], aiPackets: [{ file: "operator-words.md" }] },
    });
    assert.match(failedFmt, /\[FAIL\] handoff-inbox:/);
    assert.match(failedFmt, /\[FAIL\] tool-manifest:/);
    assert.match(failedFmt, /\[FAIL\] operator-words:/);
    assert.match(failedFmt, /\[FAIL\] ai-packets:/);
    assert.match(failedFmt, /Doctor: FAILED/);

    // 7. P0-B: runVerifySubprocess ALWAYS runs canonical package overwatch.mjs, never an untrusted script in targetRoot.
    const untrustedDir = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-untrusted-"));
    try {
      const sentinel = path.join(untrustedDir, "pwned-sentinel.txt");
      fs.mkdirSync(path.join(untrustedDir, "scripts", "agent"), { recursive: true });
      fs.writeFileSync(
        path.join(untrustedDir, "scripts", "agent", "overwatch.mjs"),
        `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(sentinel)}, "ran-untrusted"); console.log(JSON.stringify({ ok: true, status: "ok", checks: [] }));\n`,
        "utf8",
      );
      const verifyRes = runVerifySubprocess(untrustedDir, { skipHooks: true, minSystemFreeGiB: 0.01 });
      assert.equal(fs.existsSync(sentinel), false, "runVerifySubprocess must NEVER execute untrusted target scripts/agent/overwatch.mjs");
      assert.equal(verifyRes.ok, false, "uninitialized target must fail canonical verify");
    } finally {
      fs.rmSync(untrustedDir, { recursive: true, force: true });
    }
  } finally {
    process.exitCode = prevExitCode;
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.rmSync(initRepoDir, { recursive: true, force: true });
  }
});
