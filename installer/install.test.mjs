import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { installOverwatch, doctorOverwatch, PACKAGE_VERSION } from "./install.mjs";
import { runCli } from "./cli.mjs";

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

  assert.throws(() => runCli(["unknown-cmd"], { log }), /Unknown command/);
  assert.throws(() => runCli(["init", "--unknown-flag"], { log }), /Unknown or unsupported option/);
  assert.throws(() => runCli(["init", "--min-free-gib", "5"], { log }), /Unknown or unsupported option/);
  assert.throws(() => runCli(["doctor", "--min-free-gib", "not-a-number"], { log }), /Invalid --min-free-gib/);
  assert.throws(() => runCli(["init", "--target"], { log }), /Missing value for --target/);
});

test("runCli supports default t3 cockpit init --dry-run, adopt --dry-run/--apply, and upgrade --dry-run", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-cli-v131-"));
  try {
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
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
