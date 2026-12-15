import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  GLOBAL_SKILL_NAMES,
  DEFAULT_GLOBAL_SKILLS_REL,
  SKILL_SYNC_MANIFEST,
  resolveDefaultSkillsDir,
  resolveBundledSkillsSource,
  planSkillsSync,
  syncGlobalSkills,
  listBundledSkills,
  SKILLS_HELP,
  runSkillsCli,
} from "../harness/tools/skills-sync.mjs";
import { initRepo, upgradeRepo, adoptRepo } from "../installer/install.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_DIR = path.join(REPO_ROOT, "harness", "skills");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function withTempDir(prefix, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, RM_OPTS);
  }
}

function readFileTree(root) {
  const files = {};
  const walk = (absDir, relPrefix) => {
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const abs = path.join(absDir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(abs, rel);
      else files[rel] = fs.readFileSync(abs, "utf8");
    }
  };
  walk(root, "");
  return files;
}

test("v1.3.9 Slice 2: bundled global role skills satisfy lean agentskills.io hygiene and annotated 1-level references", () => {
  assert.deepEqual([...GLOBAL_SKILL_NAMES], [
    "overwatch-orchestrator",
    "overwatch-worker",
    "overwatch-verifier",
    "overwatch-cron-sweep",
    "overwatch-drive-ship",
  ]);
  assert.equal(DEFAULT_GLOBAL_SKILLS_REL, ".agents/skills");
  assert.equal(SKILL_SYNC_MANIFEST, ".overwatch-skills-manifest.json");
  const fakeHome = path.join(os.tmpdir(), "fake-home");
  const customSkillsDir = path.join(os.tmpdir(), "custom-skills");
  assert.equal(resolveDefaultSkillsDir({}, fakeHome), path.resolve(fakeHome, ".agents", "skills"));
  assert.equal(resolveDefaultSkillsDir({ OVERWATCH_SKILLS_DIR: customSkillsDir }, fakeHome), path.resolve(customSkillsDir));
  assert.equal(fs.readdirSync(resolveBundledSkillsSource()).length >= 5, true);
  assert.match(SKILLS_HELP, /agent-overwatch skills sync/);

  const skills = listBundledSkills({});
  assert.equal(skills.length, 5);
  for (const skill of skills) {
    assert.equal(fs.existsSync(path.join(SOURCE_DIR, skill.name, "SKILL.md")), true);
    assert.ok(skill.description && skill.description.length < 260, `${skill.name} description must stay under 260 chars`);
    assert.equal(skill.description.split(/\.\s+/).length, 1, `${skill.name} description must be one sentence`);
    assert.equal(skill.lines <= 150, true, `${skill.name} must stay <= 150 lines (got ${skill.lines})`);
    assert.equal(skill.bytes <= 6144, true, `${skill.name} must stay <= 6144 bytes (got ${skill.bytes})`);

    const skillDir = path.join(SOURCE_DIR, skill.name);
    const skillText = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf8");
    const allText = readFileTree(skillDir);
    const refs = fs.readdirSync(path.join(skillDir, "references")).sort();
    assert.ok(refs.length >= 1, `${skill.name} must ship references`);
    for (const [rel, text] of Object.entries(allText)) {
      assert.equal(/^[\x00-\x7F]*$/.test(text), true, `${skill.name}/${rel} must be ASCII`);
      assert.equal(text.includes("\r"), false, `${skill.name}/${rel} must use LF`);
      assert.equal(/[ \t]+\n/.test(text), false, `${skill.name}/${rel} must not have trailing whitespace`);
      assert.equal(text.endsWith("\n"), true, `${skill.name}/${rel} must end with a newline`);
      assert.equal(text.includes("Web Skills"), false, `${skill.name}/${rel} must not use Web Skills`);
      assert.equal(/v1\.\d+\.\d+/.test(text), false, `${skill.name}/${rel} must not hardcode v1.x gate tags`);
      assert.equal(/\brun [1-8]\b/.test(text), false, `${skill.name}/${rel} must not contain positional run references`);
    }
    for (const ref of refs) {
      const refRel = `references/${ref}`;
      assert.ok(skillText.includes(`references/${ref}`), `${skill.name} must link ${refRel}`);
      const refLines = skillText.split("\n").filter((line) => line.includes(`references/${ref}`));
      assert.ok(refLines.some((line) => / - .*load when /.test(line)), `${skill.name} must annotate ${refRel} with what and when`);
      assert.equal(/\]\(/.test(fs.readFileSync(path.join(skillDir, refRel), "utf8")), false, `${skill.name}/${refRel} must stay 1-level deep`);
    }
  }
});

test("v1.3.9 Slice 2: skills sync is dry-run by default, idempotent on apply, preserves local edits, and never touches unrelated skills", () => {
  withTempDir("overwatch-skills-sync-", (tmp) => {
    const targetDir = path.join(tmp, "skills");
    const dry = syncGlobalSkills({ sourceDir: SOURCE_DIR, targetDir });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.applied, false);
    assert.deepEqual(fs.readdirSync(tmp), [], "dry-run must write nothing");

    const first = syncGlobalSkills({ sourceDir: SOURCE_DIR, targetDir, apply: true });
    assert.equal(first.counts.create, 10);
    assert.equal(first.counts.unchanged, 0);
    assert.equal(first.manifest.action, "create");
    assert.equal(fs.existsSync(path.join(targetDir, SKILL_SYNC_MANIFEST)), true);
    assert.equal(fs.existsSync(path.join(targetDir, "overwatch-orchestrator", "SKILL.md")), true);
    assert.equal(fs.existsSync(path.join(targetDir, "overwatch-orchestrator", "references", "delegation-and-rotation.md")), true);

    const second = syncGlobalSkills({ sourceDir: SOURCE_DIR, targetDir, apply: true });
    assert.equal(second.counts.unchanged, 10);
    assert.equal(second.counts.create, 0);
    assert.equal(second.counts.update, 0);
    assert.equal(second.counts.preserve, 0);
    assert.equal(second.manifest.action, "unchanged");

    fs.mkdirSync(path.join(targetDir, "user-custom"), { recursive: true });
    fs.writeFileSync(path.join(targetDir, "user-custom", "SKILL.md"), "user owned\n", "utf8");
    const workerSkill = path.join(targetDir, "overwatch-worker", "SKILL.md");
    fs.appendFileSync(workerSkill, "local customization\n", "utf8");
    const preservePlan = syncGlobalSkills({ sourceDir: SOURCE_DIR, targetDir });
    assert.equal(preservePlan.counts.preserve, 1);
    assert.deepEqual(preservePlan.conflicts, ["overwatch-worker/SKILL.md"]);
    assert.equal(preservePlan.warnings.length, 1);
    syncGlobalSkills({ sourceDir: SOURCE_DIR, targetDir, apply: true });
    assert.match(fs.readFileSync(workerSkill, "utf8"), /local customization/);
    assert.equal(fs.readFileSync(path.join(targetDir, "user-custom", "SKILL.md"), "utf8"), "user owned\n");

    const forced = syncGlobalSkills({ sourceDir: SOURCE_DIR, targetDir, apply: true, force: true });
    assert.equal(forced.counts.overwrite, 1);
    assert.equal(fs.readFileSync(workerSkill, "utf8"), fs.readFileSync(path.join(SOURCE_DIR, "overwatch-worker", "SKILL.md"), "utf8"));
    assert.equal(fs.readFileSync(path.join(targetDir, "user-custom", "SKILL.md"), "utf8"), "user owned\n");

    const sourceCopy = path.join(tmp, "source");
    fs.cpSync(SOURCE_DIR, sourceCopy, { recursive: true });
    const changedPath = path.join(sourceCopy, "overwatch-verifier", "SKILL.md");
    fs.appendFileSync(changedPath, "- New bundled rule.\n", "utf8");
    const updated = syncGlobalSkills({ sourceDir: sourceCopy, targetDir, apply: true });
    assert.equal(updated.counts.update, 1);
    assert.equal(updated.operations.find((op) => op.rel === "overwatch-verifier/SKILL.md").action, "update");
    assert.match(fs.readFileSync(path.join(targetDir, "overwatch-verifier", "SKILL.md"), "utf8"), /New bundled rule/);

    const redacted = syncGlobalSkills({ sourceDir: SOURCE_DIR, targetDir, apply: true, redactPaths: true });
    const serialized = JSON.stringify(redacted);
    assert.equal(serialized.includes(targetDir), false);
    assert.equal(serialized.includes(SOURCE_DIR), false);
    assert.equal(redacted.targetDir, "<skills-dir>");
    assert.equal(redacted.sourceDir, "<skills-source>");
  });
});

test("v1.3.9 Slice 2: skills sync rejects symlink targets and invalid CLI arguments, and CLI emits JSON", () => {
  withTempDir("overwatch-skills-symlink-", (tmp) => {
    const targetDir = path.join(tmp, "skills");
    fs.mkdirSync(path.join(targetDir, "overwatch-worker"), { recursive: true });
    const linkCreated = (() => {
      try {
        fs.symlinkSync(path.join(tmp, "outside.md"), path.join(targetDir, "overwatch-worker", "SKILL.md"), "file");
        return true;
      } catch {
        return false;
      }
    })();
    if (linkCreated) {
      assert.throws(
        () => planSkillsSync({ sourceDir: SOURCE_DIR, targetDir }),
        (err) => err && err.code === "SKILLS_SYMLINK_REFUSED",
      );
      assert.equal(fs.existsSync(path.join(tmp, "outside.md")), false);
    }

    const out = [];
    const err = [];
    const io = { out: (line) => out.push(line), err: (line) => err.push(line) };
    assert.equal(runSkillsCli(["sync", "--dir", path.join(tmp, "cli"), "--json"], io), 0);
    const dry = JSON.parse(out.at(-1));
    assert.equal(dry.dryRun, true);
    assert.equal(fs.existsSync(path.join(tmp, "cli")), false);
    assert.equal(runSkillsCli(["sync", "--dir", path.join(tmp, "cli"), "--apply", "--json"], io), 0);
    assert.equal(JSON.parse(out.at(-1)).counts.create, 10);
    assert.equal(runSkillsCli(["sync", "--apply", "--dry-run"], io), 1);
    assert.match(err.at(-1), /Cannot combine --apply and --dry-run/);
    assert.equal(runSkillsCli(["bogus"], io), 1);
    assert.equal(runSkillsCli(["--help"], io), 0);
    assert.match(out.at(-1), /Usage: agent-overwatch skills sync/);
  });
});

test("v1.3.9 Slice 2: init/adopt scaffold project skills without overwrite and upgrade preserves existing copies", () => {
  withTempDir("overwatch-project-skills-", (tmp) => {
    const initDir = path.join(tmp, "init");
    fs.mkdirSync(initDir, { recursive: true });
    initRepo({ targetDir: initDir, cockpit: "t3", withDocs: false, withTests: false });
    const guardrails = path.join(initDir, ".agents", "skills", "repo-guardrails", "SKILL.md");
    const uiAudit = path.join(initDir, ".agents", "skills", "repo-ui-audit", "SKILL.md");
    assert.equal(fs.existsSync(guardrails), true);
    assert.equal(fs.existsSync(uiAudit), true);
    for (const file of [guardrails, uiAudit]) {
      const text = fs.readFileSync(file, "utf8");
      assert.equal(text.split("\n").length - 1 <= 90, true);
      assert.equal(Buffer.byteLength(text, "utf8") <= 4096, true);
      assert.match(text, /^---\nname: repo-(?:guardrails|ui-audit)\ndescription: /);
    }

    fs.writeFileSync(guardrails, "# Custom guardrails\n", "utf8");
    fs.rmSync(uiAudit);
    const dryUpgrade = upgradeRepo({ targetDir: initDir, cockpit: "t3" });
    assert.deepEqual(dryUpgrade.preserved, [".agents/skills/repo-guardrails/SKILL.md"]);
    assert.ok(dryUpgrade.created.includes(".agents/skills/repo-ui-audit/SKILL.md"));
    assert.equal(fs.existsSync(uiAudit), false, "upgrade dry-run must not write");
    const appliedUpgrade = upgradeRepo({ targetDir: initDir, cockpit: "t3", apply: true });
    assert.deepEqual(appliedUpgrade.preserved, [".agents/skills/repo-guardrails/SKILL.md"]);
    assert.equal(fs.readFileSync(guardrails, "utf8"), "# Custom guardrails\n");
    assert.equal(fs.existsSync(uiAudit), true);

    const adoptDir = path.join(tmp, "adopt");
    fs.mkdirSync(path.join(adoptDir, ".agents", "skills", "repo-guardrails"), { recursive: true });
    fs.writeFileSync(path.join(adoptDir, ".agents", "skills", "repo-guardrails", "SKILL.md"), "# Pre-existing\n", "utf8");
    adoptRepo({ targetDir: adoptDir, cockpit: "t3", apply: true, withDocs: false, withTests: false });
    assert.equal(fs.readFileSync(path.join(adoptDir, ".agents", "skills", "repo-guardrails", "SKILL.md"), "utf8"), "# Pre-existing\n");
    assert.equal(fs.existsSync(path.join(adoptDir, ".agents", "skills", "repo-ui-audit", "SKILL.md")), true);
  });
});

test("v1.3.9 Slice 2: bin/agent-overwatch skills sync/list smoke through package entrypoints", () => {
  withTempDir("overwatch-skills-bin-", (tmp) => {
    const targetDir = path.join(tmp, "skills");
    const bin = path.join(REPO_ROOT, "bin", "agent-overwatch.mjs");
    const listRes = spawnSync(process.execPath, [bin, "skills", "list", "--json"], { encoding: "utf8", windowsHide: true });
    assert.equal(listRes.status, 0, listRes.stderr);
    assert.equal(JSON.parse(listRes.stdout).count, 5);

    const dryRes = spawnSync(process.execPath, [bin, "skills", "sync", "--dir", targetDir, "--json"], { encoding: "utf8", windowsHide: true });
    assert.equal(dryRes.status, 0, dryRes.stderr);
    assert.equal(JSON.parse(dryRes.stdout).counts.create, 10);
    assert.equal(fs.existsSync(targetDir), false);

    const applyRes = spawnSync(process.execPath, [bin, "skills", "sync", "--dir", targetDir, "--apply", "--json"], { encoding: "utf8", windowsHide: true });
    assert.equal(applyRes.status, 0, applyRes.stderr);
    assert.equal(JSON.parse(applyRes.stdout).counts.create, 10);
    const againRes = spawnSync(process.execPath, [bin, "skills", "sync", "--dir", targetDir, "--apply", "--json"], { encoding: "utf8", windowsHide: true });
    assert.equal(againRes.status, 0, againRes.stderr);
    const again = JSON.parse(againRes.stdout);
    assert.equal(again.counts.unchanged, 10);
    assert.equal(again.manifest.action, "unchanged");

    const helpRes = spawnSync(process.execPath, [bin, "skills", "--help"], { encoding: "utf8", windowsHide: true });
    assert.equal(helpRes.status, 0, helpRes.stderr);
    assert.match(helpRes.stdout, /Purpose:/);
  });
});
