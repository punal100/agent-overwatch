// v1.4.0 Slice 1: Lean Fast-Ship core runtime, content-anchored fresh-artifact tooling,
// frozen-telemetry suppression, Windows probe retry, and prompt generator updates.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { DEFAULT_HARNESS_CONFIG, cleanGitEnv } from "../harness/tools/harness-config.mjs";
import {
  BUILD_HASH_STREAM_THRESHOLD_BYTES,
  BUILD_STAMP_REL,
  BUILD_STAMP_SCHEMA_VERSION,
  DEFAULT_BUILD_EXCLUDE_PATTERNS,
  listTrackedInputFiles,
  computeInputTreeHash,
  writeBuildStamp,
  checkFreshArtifact,
} from "../harness/tools/fs-git-safety.mjs";
import {
  HELP as OVERWATCH_HELP,
  DEFAULT_T3_CRON_INTERVAL_MIN,
  DEFAULT_T3_CRON_INTERVAL_MS,
  auditCronGovernance,
  buildPromptPointer,
  checkFreshArtifact as overwatchCheckFreshArtifact,
  collectWakeup,
  computeInputTreeHash as overwatchComputeInputTreeHash,
  evaluateSessionHealth,
  generatePrompt,
  listTrackedInputFiles as overwatchListTrackedInputFiles,
  runDoctor,
  runProbeWithRetry,
  VALID_PROMPT_KINDS,
  writeBuildStamp as overwatchWriteBuildStamp,
} from "../harness/tools/overwatch.mjs";
import { planSwarm, SwarmPlanError } from "../harness/tools/swarm-plan.mjs";
import { SUBCOMMAND_HELP, getSubcommandHelp } from "../harness/tools/cli-ux.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OVERWATCH_BIN = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");
const AGENT_BIN = path.join(REPO_ROOT, "bin", "agent-overwatch.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 8, retryDelay: 60 };

function withTemp(prefix, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const cleanup = () => fs.rmSync(dir, RM_OPTS);
  try {
    const result = fn(dir);
    if (result && typeof result.then === "function") return result.finally(cleanup);
    cleanup();
    return result;
  } catch (error) {
    cleanup();
    throw error;
  }
}

function writeFile(root, rel, content) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return full;
}

function writeJson(root, rel, value) {
  return writeFile(root, rel, `${JSON.stringify(value, null, 2)}\n`);
}

function readRepoFile(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, ...rel.split("/")), "utf8");
}

function gitRun(cwd, args) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
    env: cleanGitEnv(),
  });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  return String(res.stdout || "").trim();
}

function initRepo(dir, files = {}) {
  fs.mkdirSync(dir, { recursive: true });
  gitRun(dir, ["init", "-q"]);
  gitRun(dir, ["config", "core.autocrlf", "false"]);
  gitRun(dir, ["config", "user.email", "v140@example.com"]);
  gitRun(dir, ["config", "user.name", "v140 Test"]);
  const base = { ".gitignore": "dist/\n.cache/\nignored/\n", "README.md": "# v140 fixture\n", ...files };
  for (const [rel, content] of Object.entries(base)) writeFile(dir, rel, content);
  gitRun(dir, ["add", "-A"]);
  gitRun(dir, ["commit", "-q", "-m", "chore: fixture"]);
  return dir;
}

function setMtime(target, ms) {
  const date = new Date(ms);
  fs.utimesSync(target, date, date);
}

function runNode(bin, args, options = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: options.cwd || REPO_ROOT,
    encoding: "utf8",
    timeout: 120000,
    windowsHide: true,
    env: process.env,
  });
}

test("v1.4.0 Fast-Ship verifier default is false with explicit true path preserved", () => {
  assert.equal(DEFAULT_HARNESS_CONFIG.swarmRequireVerifier, false);
  const source = readRepoFile("harness/tools/harness-config.mjs");
  assert.match(source, /swarmRequireVerifier:\s*false,\s*\/\/ default-on-allow:/);
  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.equal(example.swarmRequireVerifier, false);
  assert.equal(JSON.parse(readRepoFile("examples/theo-t3-recommended/.agent-harness.json")).swarmRequireVerifier, false);
  assert.equal(JSON.parse(readRepoFile("examples/combined-harness-non-t3/.agent-harness.json")).swarmRequireVerifier, false);

  const baseCfg = {
    ...structuredClone(DEFAULT_HARNESS_CONFIG),
    swarmEnabled: true,
    swarmConcurrencyMode: "demand",
    swarmMinConcurrentSessions: null,
    swarmMaxConcurrentSessions: null,
  };
  const defaultPlan = planSwarm({ cfg: baseCfg, tasks: 3, provider: "acme", model: "acme/rocket" });
  assert.equal(defaultPlan.swarmRequireVerifier, false);
  assert.equal(defaultPlan.demand.verifiers, 0);
  assert.equal(defaultPlan.lanes.some((lane) => lane.kind === "verifier"), false);

  const explicitPlan = planSwarm({
    cfg: { ...baseCfg, swarmRequireVerifier: true },
    tasks: 3,
    provider: "acme",
    model: "acme/rocket",
  });
  assert.equal(explicitPlan.swarmRequireVerifier, true);
  assert.equal(explicitPlan.demand.verifiers, 1);
  assert.equal(explicitPlan.lanes.at(-1).kind, "verifier");
  assert.equal(explicitPlan.lanes.at(-1).gate, "last");

  assert.throws(
    () => planSwarm({
      cfg: {
        ...baseCfg,
        swarmRequireVerifier: true,
        swarmRoles: DEFAULT_HARNESS_CONFIG.swarmRoles.filter((role) => role.kind !== "verifier"),
      },
      tasks: 1,
      provider: "acme",
      model: "acme/rocket",
    }),
    (err) => err instanceof SwarmPlanError && err.code === "SWARM_VERIFIER_REQUIRED",
  );
});

test("v1.4.0 fresh-artifact: content-anchored stamp, gitignored immunity, mtime/hash gates, CLI", () => {
  withTemp("v140-fresh-artifact-", (root) => {
    const repo = path.join(root, "repo");
    initRepo(repo, {
      "src/a.txt": "alpha\n",
      "src/generated/gen.txt": "generated\n",
      "build/manifest.json": "manifest-v1\n",
      "package-lock.json": "{}\n",
      "generated/out.json": "generated-v1\n",
    });
    const stampRel = BUILD_STAMP_REL;
    const artifactRel = "dist/app.bin";
    const sourcePath = path.join(repo, "src", "a.txt");
    const artifactPath = path.join(repo, "dist", "app.bin");
    const stampPath = path.join(repo, ".cache", "build-stamp.json");
    writeFile(repo, artifactRel, "artifact-bytes-v1");
    const sourceBaseMtime = 1_700_000_005_000;
    setMtime(sourcePath, sourceBaseMtime);
    setMtime(path.join(repo, "src", "generated", "gen.txt"), 1_700_000_001_000);
    setMtime(path.join(repo, "build", "manifest.json"), 1_700_000_001_000);
    setMtime(path.join(repo, "package-lock.json"), 1_700_000_001_000);
    setMtime(path.join(repo, "generated", "out.json"), 1_700_000_001_000);
    setMtime(path.join(repo, "README.md"), 1_700_000_001_000);
    setMtime(path.join(repo, ".gitignore"), 1_700_000_001_000);
    const artifactMtime = 1_700_000_010_000;
    setMtime(artifactPath, artifactMtime);

    const tracked = listTrackedInputFiles(repo);
    assert.equal(tracked.includes("src/a.txt"), true);
    assert.equal(tracked.includes("README.md"), true);
    assert.equal(tracked.includes("build/manifest.json"), false);
    assert.equal(tracked.includes("package-lock.json"), false);
    assert.equal(tracked.includes("generated/out.json"), false);
    assert.equal(tracked.includes(stampRel), false);
    assert.equal(tracked.includes("dist/app.bin"), false);
    assert.deepEqual(tracked, [...tracked].sort());
    for (const pattern of ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "*.tsbuildinfo", "dist/**", "build/**", "out/**", "target/**", ".cache/**", "node_modules/**", "coverage/**", "generated/**"]) {
      assert.equal(DEFAULT_BUILD_EXCLUDE_PATTERNS.includes(pattern), true);
    }
    for (const removed of ["compile_commands.json", "CMakeCache.txt", "build.ninja", "CMakeFiles/**"]) {
      assert.equal(DEFAULT_BUILD_EXCLUDE_PATTERNS.includes(removed), false);
    }

    const treeBefore = computeInputTreeHash(repo);
    assert.equal(treeBefore.dirty, false);
    assert.match(treeBefore.inputTreeHash, /^[0-9a-f]{64}$/);
    assert.equal(treeBefore.fileCount, tracked.length);
    const headSha = gitRun(repo, ["rev-parse", "HEAD"]);
    assert.notEqual(treeBefore.inputTreeHash, headSha, "input tree hash must not reuse HEAD SHA");

    // Untracked and gitignored files never affect the tracked input tree hash.
    writeFile(repo, "ignored/newer.dat", "ignored-newer");
    writeFile(repo, "untracked.txt", "untracked");
    setMtime(path.join(repo, "ignored", "newer.dat"), 1_900_000_000_000);
    setMtime(path.join(repo, "untracked.txt"), 1_900_000_000_000);
    assert.equal(computeInputTreeHash(repo).inputTreeHash, treeBefore.inputTreeHash);

    const wrote = writeBuildStamp({ repoRoot: repo, artifactPath: artifactRel });
    assert.equal(wrote.ok, true);
    assert.equal(wrote.artifactPath, artifactRel);
    assert.equal(wrote.stampPath, stampRel);
    assert.equal(wrote.dirty, false);
    assert.equal(fs.existsSync(stampPath), true);
    const stamp = JSON.parse(fs.readFileSync(stampPath, "utf8"));
    assert.equal(stamp.schemaVersion, BUILD_STAMP_SCHEMA_VERSION);
    assert.equal(stamp.inputTreeHash, treeBefore.inputTreeHash);
    assert.equal(stamp.dirty, false);
    assert.equal(Number.isFinite(Date.parse(stamp.updatedAt)), true);
    assert.equal(stamp.artifacts[artifactRel].path, artifactRel);
    assert.match(stamp.artifacts[artifactRel].sha256, /^[0-9a-f]{64}$/);
    assert.equal(stamp.artifacts[artifactRel].size, Buffer.byteLength("artifact-bytes-v1"));
    assert.equal(stamp.artifacts[artifactRel].mtimeMs, artifactMtime);
    assert.equal(stamp.headSha, undefined);

    const fresh = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel });
    assert.equal(fresh.ok, true);
    assert.equal(fresh.fresh, true);
    assert.equal(fresh.status, "fresh");
    assert.deepEqual(fresh.codes, ["FRESH_ARTIFACT_OK"]);
    assert.equal(fresh.artifactPath, artifactRel);
    assert.equal(fresh.inputTreeHash, treeBefore.inputTreeHash);
    assert.equal(fresh.recordedInputTreeHash, treeBefore.inputTreeHash);
    assert.equal(fresh.recordedArtifactSha256, fresh.artifactSha256);
    assert.equal(fresh.newestSourcePath, "src/a.txt");
    assert.equal(fresh.newestSourceMtimeMs <= artifactMtime, true);
    assert.equal(fresh.artifactMtimeMs, artifactMtime);
    assert.equal(fresh.dirty, false);

    // Newest gitignored/untracked files and excluded generated manifests never make it stale.
    setMtime(path.join(repo, "build", "manifest.json"), artifactMtime + 9000);
    setMtime(path.join(repo, "package-lock.json"), artifactMtime + 9000);
    setMtime(path.join(repo, "generated", "out.json"), artifactMtime + 9000);
    const stillFresh = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel });
    assert.equal(stillFresh.ok, true, JSON.stringify(stillFresh));
    assert.equal(stillFresh.newestSourcePath, "src/a.txt");

    // Content-identical checkout/rebase mtime reset stays fresh with mtimeDriftOnly advisory.
    setMtime(sourcePath, artifactMtime + 5000);
    const newer = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel });
    assert.equal(newer.ok, true, JSON.stringify(newer));
    assert.equal(newer.fresh, true);
    assert.equal(newer.status, "fresh");
    assert.deepEqual(newer.codes, ["FRESH_ARTIFACT_OK"]);
    assert.equal(newer.mtimeDriftOnly, true);
    assert.equal(newer.advisory.includes("MTIME_DRIFT_ONLY"), true);
    assert.equal(newer.message.includes("mtime-only drift advisory"), true);
    assert.equal(newer.newestSourcePath, "src/a.txt");
    assert.equal(newer.newestSourceMtimeMs, artifactMtime + 5000);
    // Explicit strictMtime: true still fails closed on mtime-only drift.
    const strictNewer = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel, strictMtime: true });
    assert.equal(strictNewer.ok, false);
    assert.equal(strictNewer.strictMtime, true);
    assert.equal(strictNewer.mtimeDriftOnly, false);
    assert.equal(strictNewer.codes.includes("SOURCE_NEWER_THAN_ARTIFACT"), true);
    assert.equal(strictNewer.status, "stale");

    // Dirty content change with unchanged mtime -> INPUT_TREE_CHANGED (content anchored, not HEAD only).
    fs.writeFileSync(sourcePath, "beta!\n", "utf8");
    setMtime(sourcePath, sourceBaseMtime);
    const dirtyTree = computeInputTreeHash(repo);
    assert.equal(dirtyTree.dirty, true);
    assert.notEqual(dirtyTree.inputTreeHash, treeBefore.inputTreeHash);
    const dirty = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel });
    assert.equal(dirty.ok, false);
    assert.equal(dirty.codes.includes("INPUT_TREE_CHANGED"), true);
    assert.equal(dirty.codes.includes("SOURCE_NEWER_THAN_ARTIFACT"), false);
    assert.equal(dirty.dirty, true);

    // Restoring committed content makes the original content-anchored stamp fresh again.
    fs.writeFileSync(sourcePath, "alpha\n", "utf8");
    setMtime(sourcePath, sourceBaseMtime);
    assert.equal(checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel }).ok, true);

    // Artifact content tamper with preserved mtime -> ARTIFACT_SHA_MISMATCH.
    fs.writeFileSync(artifactPath, "artifact-bytes-v2", "utf8");
    setMtime(artifactPath, artifactMtime);
    const tampered = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel });
    assert.equal(tampered.ok, false);
    assert.equal(tampered.codes.includes("ARTIFACT_SHA_MISMATCH"), true);
    assert.equal(tampered.codes.includes("SOURCE_NEWER_THAN_ARTIFACT"), false);

    // Missing / invalid / schema-mismatched stamps fail closed.
    const missingStamp = checkFreshArtifact({
      repoRoot: repo,
      artifactPath: artifactRel,
      stampPath: ".cache/absent-stamp.json",
    });
    assert.equal(missingStamp.ok, false);
    assert.equal(missingStamp.status, "missing-stamp");
    assert.deepEqual(missingStamp.codes, ["BUILD_STAMP_MISSING"]);

    const badStampPath = path.join(repo, ".cache", "bad-stamp.json");
    fs.writeFileSync(badStampPath, "{broken json\n", "utf8");
    const malformed = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel, stampPath: ".cache/bad-stamp.json" });
    assert.equal(malformed.ok, false);
    assert.deepEqual(malformed.codes, ["BUILD_STAMP_INVALID"]);

    fs.writeFileSync(badStampPath, `${JSON.stringify({ ...stamp, schemaVersion: 99 }, null, 2)}\n`, "utf8");
    const schemaMismatch = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel, stampPath: ".cache/bad-stamp.json" });
    assert.equal(schemaMismatch.ok, false);
    assert.deepEqual(schemaMismatch.codes, ["BUILD_STAMP_INVALID"]);

    // Missing artifact and containment refusals fail closed.
    const missingArtifact = checkFreshArtifact({ repoRoot: repo, artifactPath: "dist/missing.bin" });
    assert.equal(missingArtifact.ok, false);
    assert.equal(missingArtifact.codes.includes("ARTIFACT_MISSING"), true);
    const escapedArtifact = checkFreshArtifact({ repoRoot: repo, artifactPath: path.join(root, "outside.bin") });
    assert.equal(escapedArtifact.ok, false);
    assert.equal(escapedArtifact.codes.includes("ARTIFACT_MISSING"), true);
    const escapedStamp = checkFreshArtifact({
      repoRoot: repo,
      artifactPath: artifactRel,
      stampPath: path.join(root, "outside-stamp.json"),
    });
    assert.equal(escapedStamp.ok, false);
    assert.equal(escapedStamp.codes.includes("BUILD_STAMP_INVALID"), true);
    assert.throws(
      () => writeBuildStamp({ repoRoot: repo, artifactPath: path.join(root, "outside.bin") }),
      (err) => Boolean(err && err.code),
    );
    assert.throws(
      () => writeBuildStamp({ repoRoot: repo, artifactPath: "dist/absent.bin" }),
      (err) => err && err.code === "ARTIFACT_MISSING",
    );

    // Symlink escapes are refused when the platform permits symlink creation.
    let symlinkSupported = true;
    const linkOutside = path.join(root, "outside-link.bin");
    try {
      writeFile(root, "outside-target.bin", "outside");
      fs.symlinkSync(path.join(root, "outside-target.bin"), linkOutside);
    } catch {
      symlinkSupported = false;
    }
    if (symlinkSupported) {
      const linkInRepo = path.join(repo, "dist", "link.bin");
      try {
        fs.symlinkSync(path.join(root, "outside-target.bin"), linkInRepo);
        const symlinkArtifact = checkFreshArtifact({ repoRoot: repo, artifactPath: "dist/link.bin" });
        assert.equal(symlinkArtifact.ok, false);
        assert.equal(symlinkArtifact.codes.includes("ARTIFACT_MISSING"), true);
        assert.throws(
          () => writeBuildStamp({ repoRoot: repo, artifactPath: "dist/link.bin" }),
          (err) => err && err.code === "ARTIFACT_SYMLINK_REFUSED",
        );
      } catch (error) {
        if (!error || !error.code) throw error;
      }
      const stampLink = path.join(repo, ".cache", "linked-stamp.json");
      fs.mkdirSync(path.dirname(stampLink), { recursive: true });
      try {
        fs.symlinkSync(linkOutside, stampLink);
        const symlinkStamp = checkFreshArtifact({ repoRoot: repo, artifactPath: artifactRel, stampPath: ".cache/linked-stamp.json" });
        assert.equal(symlinkStamp.ok, false);
        assert.equal(symlinkStamp.codes.includes("BUILD_STAMP_INVALID"), true);
      } catch {}
    }

    // Custom excludePatterns exclude generated tracked trees from listing/hash/freshness.
    const excludedFiles = listTrackedInputFiles(repo, { excludePatterns: ["src/generated/**"] });
    assert.equal(excludedFiles.includes("src/generated/gen.txt"), false);
    writeFile(repo, artifactRel, "artifact-bytes-v3");
    setMtime(artifactPath, artifactMtime);
    const wroteExcluded = writeBuildStamp({
      repoRoot: repo,
      artifactPath: artifactRel,
      excludePatterns: ["src/generated/**"],
    });
    setMtime(path.join(repo, "src", "generated", "gen.txt"), artifactMtime + 9000);
    const excludedFresh = checkFreshArtifact({
      repoRoot: repo,
      artifactPath: artifactRel,
      excludePatterns: ["src/generated/**"],
    });
    assert.equal(excludedFresh.ok, true, JSON.stringify(excludedFresh));
    assert.equal(excludedFresh.inputTreeHash, wroteExcluded.inputTreeHash);
    assert.equal(excludedFresh.newestSourcePath !== "src/generated/gen.txt", true);
    setMtime(path.join(repo, "src", "generated", "gen.txt"), sourceBaseMtime);

    // multiple artifacts merge into one stamp map
    writeFile(repo, "dist/other.bin", "other-artifact");
    writeBuildStamp({ repoRoot: repo, artifactPath: "dist/other.bin", excludePatterns: ["src/generated/**"] });
    const merged = JSON.parse(fs.readFileSync(stampPath, "utf8"));
    assert.equal(Boolean(merged.artifacts[artifactRel]), true);
    assert.equal(Boolean(merged.artifacts["dist/other.bin"]), true);

    // CLI --write / verify JSON and exit codes.
    const cliWrite = runNode(OVERWATCH_BIN, [
      "fresh-artifact", "--repo", repo, "--artifact", artifactRel, "--json", "--redact-paths",
    ]);
    // No --write means verify; artifact was stamped with custom exclusion above, so default verify may be stale.
    assert.equal(Number.isInteger(cliWrite.status), true);
    assert.doesNotThrow(() => JSON.parse(cliWrite.stdout));
    assert.equal(cliWrite.stdout.includes(repo), false, "redacted JSON must not leak absolute repo path");

    const cliRewrite = runNode(OVERWATCH_BIN, [
      "fresh-artifact", "--repo", repo, "--artifact", artifactRel, "--write", "--json",
    ]);
    assert.equal(cliRewrite.status, 0, cliRewrite.stderr || cliRewrite.stdout);
    const wrotePayload = JSON.parse(cliRewrite.stdout);
    assert.equal(wrotePayload.ok, true);
    assert.equal(wrotePayload.status, "written");
    assert.equal(wrotePayload.artifactPath, artifactRel);

    const cliFresh = runNode(OVERWATCH_BIN, [
      "fresh-artifact", "--repo", repo, "--artifact", artifactRel, "--json",
    ]);
    assert.equal(cliFresh.status, 0, cliFresh.stderr || cliFresh.stdout);
    const freshPayload = JSON.parse(cliFresh.stdout);
    assert.equal(freshPayload.ok, true);
    assert.deepEqual(freshPayload.codes, ["FRESH_ARTIFACT_OK"]);

    fs.appendFileSync(sourcePath, "dirty-edit\n", "utf8");
    const cliStale = runNode(OVERWATCH_BIN, [
      "fresh-artifact", "--repo", repo, "--artifact", artifactRel, "--json",
    ]);
    assert.equal(cliStale.status, 1);
    const stalePayload = JSON.parse(cliStale.stdout);
    assert.equal(stalePayload.ok, false);
    assert.equal(stalePayload.codes.includes("INPUT_TREE_CHANGED"), true);

    const cliMissing = runNode(OVERWATCH_BIN, [
      "fresh-artifact", "--repo", repo, "--artifact", "dist/nope.bin", "--json",
    ]);
    assert.equal(cliMissing.status, 1);
    assert.equal(JSON.parse(cliMissing.stdout).codes.includes("ARTIFACT_MISSING"), true);

    // CLI re-export surface matches fs-git-safety exports.
    assert.equal(overwatchCheckFreshArtifact, checkFreshArtifact);
    assert.equal(overwatchWriteBuildStamp, writeBuildStamp);
    assert.equal(overwatchComputeInputTreeHash, computeInputTreeHash);
    assert.equal(overwatchListTrackedInputFiles, listTrackedInputFiles);
  });
});

test("v1.4.0 fresh-artifact hardening: gitlink OID sensitivity, lstat symlink safety, streaming large files, strictMtime", () => {
  withTemp("v140-fresh-hardening-", (root) => {
    // (a) content-identical checkout/rebase mtime reset stays fresh; content edit fails stale; strictMtime fails closed.
    const repoA = path.join(root, "repo-a");
    initRepo(repoA, { "src/a.txt": "alpha\n" });
    writeFile(repoA, "dist/app.bin", "binary-v1");
    const wroteA = writeBuildStamp({ repoRoot: repoA, artifactPath: "dist/app.bin" });
    assert.equal(wroteA.ok, true);
    assert.equal(computeInputTreeHash(repoA).inputTreeHash.length, 64);
    const freshA = checkFreshArtifact({ repoRoot: repoA, artifactPath: "dist/app.bin" });
    assert.equal(freshA.ok, true);
    assert.equal(freshA.mtimeDriftOnly, false);
    const sourcePathA = path.join(repoA, "src", "a.txt");
    setMtime(sourcePathA, freshA.artifactMtimeMs + 60000);
    const drift = checkFreshArtifact({ repoRoot: repoA, artifactPath: "dist/app.bin" });
    assert.equal(drift.ok, true);
    assert.equal(drift.fresh, true);
    assert.equal(drift.status, "fresh");
    assert.equal(drift.mtimeDriftOnly, true);
    assert.deepEqual(drift.codes, ["FRESH_ARTIFACT_OK"]);
    assert.match(drift.advisory, /MTIME_DRIFT_ONLY/);
    assert.match(drift.message, /mtime-only drift advisory/);
    const strictDrift = checkFreshArtifact({ repoRoot: repoA, artifactPath: "dist/app.bin", strictMtime: true });
    assert.equal(strictDrift.ok, false);
    assert.equal(strictDrift.mtimeDriftOnly, false);
    assert.equal(strictDrift.codes.includes("SOURCE_NEWER_THAN_ARTIFACT"), true);
    const cliDrift = runNode(OVERWATCH_BIN, ["fresh-artifact", "--repo", repoA, "--artifact", "dist/app.bin", "--strict-mtime", "--json"]);
    assert.equal(cliDrift.status, 1, cliDrift.stderr || cliDrift.stdout);
    assert.equal(JSON.parse(cliDrift.stdout).codes.includes("SOURCE_NEWER_THAN_ARTIFACT"), true);
    writeFile(repoA, "src/a.txt", "beta\n");
    setMtime(sourcePathA, freshA.artifactMtimeMs - 60000);
    const edited = checkFreshArtifact({ repoRoot: repoA, artifactPath: "dist/app.bin" });
    assert.equal(edited.ok, false);
    assert.equal(edited.mtimeDriftOnly, false);
    assert.equal(edited.codes.includes("INPUT_TREE_CHANGED"), true);

    // (b) lstatSync symlink safety: tracked-source mtime loop uses lstatSync, never statSync.
    const repoB = path.join(root, "repo-b");
    initRepo(repoB, { "src/tracked.txt": "tracked\n" });
    writeFile(repoB, "dist/app.bin", "binary-b");
    writeBuildStamp({ repoRoot: repoB, artifactPath: "dist/app.bin" });
    const trackedPathB = path.join(repoB, "src", "tracked.txt");
    const origLstat = fs.lstatSync;
    const origStat = fs.statSync;
    let lstatTracked = 0;
    let statTracked = 0;
    fs.lstatSync = function patchedLstat(target, ...args) {
      if (path.resolve(String(target)) === path.resolve(trackedPathB)) lstatTracked += 1;
      return origLstat.call(fs, target, ...args);
    };
    fs.statSync = function patchedStat(target, ...args) {
      if (path.resolve(String(target)) === path.resolve(trackedPathB)) statTracked += 1;
      return origStat.call(fs, target, ...args);
    };
    try {
      const checkedB = checkFreshArtifact({ repoRoot: repoB, artifactPath: "dist/app.bin" });
      assert.equal(checkedB.ok, true);
      assert.equal(lstatTracked >= 1, true, "checkFreshArtifact must inspect tracked sources with lstatSync");
      assert.equal(statTracked, 0, "checkFreshArtifact must not statSync tracked sources");
    } finally {
      fs.lstatSync = origLstat;
      fs.statSync = origStat;
    }
    // When the OS supports symlinks, a tracked symlink pointing at a newer target must not be followed by statSync.
    try {
      const repoLink = path.join(root, "repo-link");
      initRepo(repoLink, {});
      const targetPath = writeFile(repoLink, "src/real.txt", "real\n");
      const linkPath = path.join(repoLink, "src", "link.txt");
      fs.symlinkSync(targetPath, linkPath);
      gitRun(repoLink, ["add", "src/link.txt", "src/real.txt"]);
      gitRun(repoLink, ["commit", "-q", "-m", "chore: symlink"]);
      writeFile(repoLink, "dist/app.bin", "binary-link");
      writeBuildStamp({ repoRoot: repoLink, artifactPath: "dist/app.bin" });
      const checkedLink = checkFreshArtifact({ repoRoot: repoLink, artifactPath: "dist/app.bin" });
      assert.equal(checkedLink.ok, true);
    } catch (error) {
      if (!error || !/EPERM|EACCES|ENOSYS/i.test(String(error.code || error.message))) throw error;
    }

    // (c) gitlink/submodule hash sensitivity from a real gitlink index entry.
    const repoC = path.join(root, "repo-c");
    initRepo(repoC, { "file.txt": "one\n" });
    const firstOid = gitRun(repoC, ["rev-parse", "HEAD"]);
    writeFile(repoC, "file.txt", "two\n");
    gitRun(repoC, ["add", "file.txt"]);
    gitRun(repoC, ["commit", "-q", "-m", "chore: second"]);
    const secondOid = gitRun(repoC, ["rev-parse", "HEAD"]);
    assert.notEqual(firstOid, secondOid);
    gitRun(repoC, ["update-index", "--add", "--cacheinfo", `160000,${firstOid},modules/sub`]);
    const hash1 = computeInputTreeHash(repoC);
    gitRun(repoC, ["update-index", "--add", "--cacheinfo", `160000,${secondOid},modules/sub`]);
    const hash2 = computeInputTreeHash(repoC);
    assert.notEqual(hash1, hash2, "gitlink OID update must change inputTreeHash");
    gitRun(repoC, ["update-index", "--add", "--cacheinfo", `160000,${firstOid},modules/sub`]);
    writeFile(repoC, "dist/app.bin", "binary-c");
    writeBuildStamp({ repoRoot: repoC, artifactPath: "dist/app.bin" });
    gitRun(repoC, ["update-index", "--add", "--cacheinfo", `160000,${secondOid},modules/sub`]);
    const gitlinkStale = checkFreshArtifact({ repoRoot: repoC, artifactPath: "dist/app.bin" });
    assert.equal(gitlinkStale.ok, false);
    assert.equal(gitlinkStale.codes.includes("INPUT_TREE_CHANGED"), true);

    // (d) streaming/large file: tracked files above the 4 MiB threshold stream-hash in chunks and detect edits.
    const repoD = path.join(root, "repo-d");
    const bigRel = "src/big.bin";
    const bigContent = Buffer.alloc(BUILD_HASH_STREAM_THRESHOLD_BYTES + 1024, 0x41);
    initRepo(repoD, {});
    const bigPath = writeFile(repoD, bigRel, bigContent);
    gitRun(repoD, ["add", bigRel]);
    gitRun(repoD, ["commit", "-q", "-m", "chore: big"]);
    let readFileBig = 0;
    const origReadFile = fs.readFileSync;
    fs.readFileSync = function patchedReadFile(target, ...args) {
      if (path.resolve(String(target)) === path.resolve(bigPath)) readFileBig += 1;
      return origReadFile.call(fs, target, ...args);
    };
    let hashBig;
    try {
      hashBig = computeInputTreeHash(repoD);
    } finally {
      fs.readFileSync = origReadFile;
    }
    assert.equal(hashBig.inputTreeHash.length, 64);
    assert.equal(readFileBig, 0, "tracked files above 4 MiB must stream-hash instead of readFileSync");
    writeFile(repoD, "dist/app.bin", "binary-d");
    writeBuildStamp({ repoRoot: repoD, artifactPath: "dist/app.bin" });
    setMtime(bigPath, Date.now() + 120000);
    const bigDrift = checkFreshArtifact({ repoRoot: repoD, artifactPath: "dist/app.bin" });
    assert.equal(bigDrift.mtimeDriftOnly, true);
    assert.equal(bigDrift.ok, true);
    const fd = fs.openSync(bigPath, "r+");
    try {
      fs.writeSync(fd, Buffer.from([0x42]), 0, 1, 1000);
    } finally {
      fs.closeSync(fd);
    }
    const bigEdited = checkFreshArtifact({ repoRoot: repoD, artifactPath: "dist/app.bin" });
    assert.equal(bigEdited.ok, false);
    assert.equal(bigEdited.codes.includes("INPUT_TREE_CHANGED"), true);
  });
});

test("v1.4.0 fresh-artifact CLI help and reverse-index parity document subcommand and flags", () => {
  for (const bin of [OVERWATCH_BIN, AGENT_BIN]) {
    const res = runNode(bin, ["--help"]);
    assert.equal(res.status, 0, `${bin} --help failed: ${res.stderr}`);
    for (const token of ["fresh-artifact", "--artifact", "--stamp", "--write", "--exclude"]) {
      assert.equal(res.stdout.includes(token), true, `${bin} --help missing ${token}`);
    }
  }
  const focused = runNode(OVERWATCH_BIN, ["fresh-artifact", "--help"]);
  assert.equal(focused.status, 0, focused.stderr);
  for (const token of ["fresh-artifact", "--artifact", "--stamp", "--write", "--exclude", "Purpose:", "Options:", "Examples:", "Exit codes:"]) {
    assert.equal(focused.stdout.includes(token), true, `fresh-artifact --help missing ${token}`);
  }
  assert.equal(OVERWATCH_HELP.includes("fresh-artifact"), true);
  assert.equal(SUBCOMMAND_HELP["fresh-artifact"].usage.includes("--write"), true);
  const flags = SUBCOMMAND_HELP["fresh-artifact"].options.map((entry) => entry.flag);
  for (const flag of ["--artifact <path>", "--stamp <path>", "--write", "--exclude <glob>"]) {
    assert.equal(flags.includes(flag), true, `SUBCOMMAND_HELP missing ${flag}`);
  }
  const help = getSubcommandHelp("fresh-artifact", { binName: "node scripts/agent/overwatch.mjs" });
  assert.match(help, /fresh-artifact/);
  assert.match(help, /--exclude <glob>/);
});

function healthState(overrides = {}) {
  const now = Date.parse("2026-12-18T12:00:00.000Z");
  const minutesAgo = (m) => new Date(now - m * 60000).toISOString();
  return {
    startedAt: minutesAgo(300),
    updatedAt: minutesAgo(2),
    runCount: 40,
    itemCount: 900,
    activeWorkers: 0,
    activeVerifiers: 0,
    workerIdleMin: {},
    backlogOpen: false,
    lastResearchAt: minutesAgo(200),
    lastRotationAt: null,
    cronThreadRole: "dedicated-supervisor",
    ...overrides,
  };
}

test("v1.4.0 frozen local telemetry suppresses SESSION_ROTATION_REQUIRED and RESEARCH_STALE while active sessions still warn", () => {
  const NOW_MS = Date.parse("2026-12-18T12:00:00.000Z");
  const minutesAgo = (m) => new Date(NOW_MS - m * 60000).toISOString();
  const oldFrozen = healthState({
    startedAt: minutesAgo(400),
    updatedAt: minutesAgo(300),
    lastResearchAt: minutesAgo(250),
    activeWorkers: 0,
    activeVerifiers: 0,
    queuedStaleCount: 2,
    cronThreadRole: "main-orchestrator",
  });
  const frozen = evaluateSessionHealth(oldFrozen, { cfg: DEFAULT_HARNESS_CONFIG, nowMs: NOW_MS });
  assert.equal(frozen.sessionActive, false);
  assert.equal(frozen.frozenTelemetry, true);
  assert.equal(frozen.rotationRequired, false);
  assert.equal(frozen.rotationDue, false);
  assert.deepEqual(frozen.rotationReasons, []);
  assert.equal(frozen.researchStale, false);
  assert.equal(frozen.warnings.includes("SESSION_ROTATION_REQUIRED"), false);
  assert.equal(frozen.warnings.includes("RESEARCH_STALE"), false);
  // Other telemetry warnings remain intact.
  assert.equal(frozen.warnings.includes("STALE_QUEUE_CALLBACKS"), true);
  assert.equal(frozen.warnings.includes("CRON_HIJACK_RISK"), true);

  const frozenCompacted = evaluateSessionHealth(
    healthState({
      startedAt: minutesAgo(400),
      updatedAt: minutesAgo(300),
      activeWorkers: 0,
      activeVerifiers: 0,
      compacted: true,
    }),
    { cfg: DEFAULT_HARNESS_CONFIG, nowMs: NOW_MS },
  );
  assert.equal(frozenCompacted.rotationRequired, false);
  assert.equal(frozenCompacted.warnings.includes("SESSION_ROTATION_REQUIRED"), false);
  assert.equal(frozenCompacted.warnings.includes("SESSION_COMPACTED"), true);

  // Active old-age session: activeWorkers > 0 keeps warnings alive.
  const oldActiveWorker = evaluateSessionHealth(
    healthState({
      startedAt: minutesAgo(400),
      updatedAt: minutesAgo(300),
      lastResearchAt: minutesAgo(250),
      activeWorkers: 1,
    }),
    { cfg: DEFAULT_HARNESS_CONFIG, nowMs: NOW_MS },
  );
  assert.equal(oldActiveWorker.sessionActive, true);
  assert.equal(oldActiveWorker.frozenTelemetry, false);
  assert.equal(oldActiveWorker.rotationRequired, true);
  assert.equal(oldActiveWorker.rotationReasons.includes("age"), true);
  assert.equal(oldActiveWorker.rotationReasons.includes("items"), true);
  assert.equal(oldActiveWorker.rotationReasons.includes("runs"), true);
  assert.equal(oldActiveWorker.warnings.includes("SESSION_ROTATION_REQUIRED"), true);
  assert.equal(oldActiveWorker.researchStale, true);
  assert.equal(oldActiveWorker.warnings.includes("RESEARCH_STALE"), true);

  // Active old-age session: recent updatedAt keeps warnings alive even with zero workers/verifiers.
  const oldActiveRecent = evaluateSessionHealth(
    healthState({
      startedAt: minutesAgo(180),
      updatedAt: minutesAgo(5),
      lastResearchAt: minutesAgo(120),
      activeWorkers: 0,
      activeVerifiers: 0,
    }),
    { cfg: DEFAULT_HARNESS_CONFIG, nowMs: NOW_MS },
  );
  assert.equal(oldActiveRecent.sessionActive, true);
  assert.equal(oldActiveRecent.frozenTelemetry, false);
  assert.equal(oldActiveRecent.rotationRequired, true);
  assert.equal(oldActiveRecent.warnings.includes("SESSION_ROTATION_REQUIRED"), true);
  assert.equal(oldActiveRecent.warnings.includes("RESEARCH_STALE"), true);

  // Active recent healthy session: no rotation warning, research warning when stale.
  const activeVerifierOnly = evaluateSessionHealth(
    healthState({ updatedAt: minutesAgo(300), lastResearchAt: minutesAgo(120), activeVerifiers: 1 }),
    { cfg: DEFAULT_HARNESS_CONFIG, nowMs: NOW_MS },
  );
  assert.equal(activeVerifierOnly.sessionActive, true);
  assert.equal(activeVerifierOnly.researchStale, true);

  const absent = evaluateSessionHealth(null, { cfg: DEFAULT_HARNESS_CONFIG, nowMs: NOW_MS });
  assert.equal(absent.sessionActive, false);
  assert.equal(absent.frozenTelemetry, false);
});

test("v1.4.0 collectWakeup does not inherit rotation/research warnings from frozen local telemetry", async () => {
  await withTemp("v140-frozen-wakeup-", async (root) => {
    const repo = path.join(root, "repo");
    initRepo(repo, { ".agent-harness.json": JSON.stringify({ cockpit: "t3", t3: { mode: "mcp" }, minSystemFreeGiB: 0.001 }) });
    const now = Date.now();
    const old = new Date(now - 400 * 60000).toISOString();
    writeJson(repo, ".cache/overwatch-session.json", {
      startedAt: old,
      updatedAt: old,
      runCount: 45,
      itemCount: 950,
      activeWorkers: 0,
      activeVerifiers: 0,
      workerIdleMin: {},
      backlogOpen: false,
      lastResearchAt: old,
      lastRotationAt: null,
      cronThreadRole: "dedicated-supervisor",
      compacted: false,
      queuedStaleCount: 0,
    });
    const report = await collectWakeup({ repo });
    assert.equal(report.sessionHealth.sessionActive, false);
    assert.equal(report.sessionHealth.frozenTelemetry, true);
    assert.equal(report.sessionHealth.rotationRequired, false);
    assert.equal(report.sessionHealth.researchStale, false);
    assert.equal(report.warnings.includes("SESSION_ROTATION_REQUIRED"), false);
    assert.equal(report.warnings.includes("RESEARCH_STALE"), false);
    assert.equal(report.critical.includes("SESSION_ROTATION_REQUIRED"), false);
    assert.equal(report.critical.includes("RESEARCH_STALE"), false);
  });
});

test("v1.4.0 runProbeWithRetry retries once on timeout, never on non-timeout, and stays bounded", async () => {
  const sleeps = [];
  let timeoutAttempts = 0;
  const recovered = await runProbeWithRetry(
    async () => {
      timeoutAttempts += 1;
      if (timeoutAttempts === 1) return { ok: false, status: null, stdout: "", stderr: "", timedOut: true };
      return { ok: true, status: 0, stdout: "ok\n", stderr: "", timedOut: false };
    },
    { retries: 1, sleepFn: async (ms) => { sleeps.push(ms); }, delayMs: 7 },
  );
  assert.equal(recovered.ok, true);
  assert.equal(timeoutAttempts, 2, "timeout probe must be retried exactly once");
  assert.deepEqual(sleeps, [7]);

  let nonTimeoutAttempts = 0;
  const genuine = await runProbeWithRetry(
    async () => {
      nonTimeoutAttempts += 1;
      return { ok: false, status: 1, stdout: "", stderr: "fatal", timedOut: false };
    },
    { sleepFn: async () => { throw new Error("sleep must not run for non-timeout"); } },
  );
  assert.equal(genuine.status, 1);
  assert.equal(nonTimeoutAttempts, 1, "genuine failure must not be retried");

  let boundedAttempts = 0;
  const exhausted = await runProbeWithRetry(
    async () => {
      boundedAttempts += 1;
      return { ok: false, status: null, stdout: "", stderr: "", timedOut: true };
    },
    { sleepFn: async () => {} },
  );
  assert.equal(exhausted.timedOut, true);
  assert.equal(boundedAttempts, 2, "default retry budget must bound total attempts to 2");

  let zeroRetryAttempts = 0;
  await runProbeWithRetry(
    async () => {
      zeroRetryAttempts += 1;
      return { timedOut: true };
    },
    { retries: 0, sleepFn: async () => {} },
  );
  assert.equal(zeroRetryAttempts, 1);

  let thrownAttempts = 0;
  const thrownRecovered = await runProbeWithRetry(
    async () => {
      thrownAttempts += 1;
      if (thrownAttempts === 1) {
        const err = new Error("timeout");
        err.code = "ETIMEDOUT";
        throw err;
      }
      return { ok: true, status: 0, stdout: "recovered", timedOut: false };
    },
    { sleepFn: async () => {} },
  );
  assert.equal(thrownRecovered.ok, true);
  assert.equal(thrownAttempts, 2);
});

test("v1.4.0 runDoctor retries a timed-out git probe once and reports PASS on second success", async () => {
  await withTemp("v140-doctor-retry-", async (root) => {
    const repo = path.join(root, "repo");
    initRepo(repo, {
      ".agent-harness.json": JSON.stringify({
        cockpit: "t3",
        t3: { mode: "mcp" },
        minSystemFreeGiB: 0.001,
      }),
    });
    const absentT3 = {
      status: "absent",
      bin: null,
      version: null,
      reachable: false,
      projectId: null,
      threads: { running: 0, needsInput: 0, stale: 0, duplicateWriters: [] },
      worktrees: [],
      reason: "t3-not-found",
    };
    let gitCalls = 0;
    let rcloneCalls = 0;
    const probeRunner = async (bin) => {
      if (bin === "git") {
        gitCalls += 1;
        if (gitCalls === 1) return { ok: false, status: null, stdout: "", stderr: "", error: null, timedOut: true };
        return { ok: true, status: 0, stdout: "git version 2.99.0-v140\n", stderr: "", error: null, timedOut: false };
      }
      if (bin === "rclone") {
        rcloneCalls += 1;
        return { ok: true, status: 0, stdout: "rclone v1.99.0-mock\n", stderr: "", error: null, timedOut: false };
      }
      return { ok: false, status: 1, stdout: "", stderr: "unexpected probe", error: null, timedOut: false };
    };
    const doctor = await runDoctor({
      repo,
      t3: absentT3,
      minSystemFreeGiB: 0.001,
      probeRunner,
    });
    assert.equal(gitCalls, 2, "timed-out git --version probe must retry once");
    assert.equal(rcloneCalls, 1, "healthy rclone probe must run once");
    const gitCheck = doctor.checks.find((check) => check.name === "git");
    assert.equal(gitCheck.status, "PASS");
    assert.match(gitCheck.detail, /2\.99\.0-v140/);
  });
});

test("v1.4.0 Lean Fast-Ship prompts preserve caps, ASCII/LF hygiene, privacy, and new policy tokens", () => {
  const ref75 = `.cache/briefs/${"r".repeat(75 - ".cache/briefs/".length - ".md".length)}.md`;
  assert.equal(ref75.length, 75);
  const compact = new Set(["web-instructions", "web-handoff", "orchestrator-goal", "worker-slice", "adversarial-verifier"]);
  let totalBytes = 0;
  const allFull = [];
  for (const kind of VALID_PROMPT_KINDS) {
    const full = generatePrompt(kind);
    const pointer = buildPromptPointer(kind, ref75);
    allFull.push(full);
    totalBytes += Buffer.byteLength(full, "utf8");
    for (const [label, text] of [[`${kind} full`, full], [`${kind} pointer`, pointer]]) {
      assert.equal(/[^\x00-\x7F]/.test(text), false, `${label} must be pure 7-bit ASCII`);
      assert.equal(text.includes("\r"), false, `${label} must use LF only`);
      assert.equal(text.endsWith("\n"), true, `${label} must end with newline`);
      assert.equal(/[ \t]+\n/.test(text), false, `${label} must not carry trailing whitespace`);
      assert.equal(text.includes("harness/tools/"), false, `${label} must not leak internal tool path`);
      for (const token of ["t3.codes", "http://", "https://", "@", "feat/", "C:\\", "/Users/", "punal"]) {
        assert.equal(text.includes(token), false, `${label} leaked privacy token ${token}`);
      }
    }
    assert.equal(Buffer.byteLength(full, "utf8") < 3000, true, `${kind} full prompt must stay under 3000 bytes`);
    assert.equal(full.length > 400, true, `${kind} full prompt must stay substantive`);
    const cap = compact.has(kind) ? 500 : 1500;
    assert.equal(pointer.length < cap, true, `${kind} pointer must stay under ${cap} chars (got ${pointer.length})`);
    assert.equal(pointer.includes(ref75), true, `${kind} pointer must carry the brief path`);
  }
  assert.equal(totalBytes < 15000, true, `generated prompt pack must stay under 15000 bytes (got ${totalBytes})`);

  const fullByKind = Object.fromEntries(VALID_PROMPT_KINDS.map((kind, index) => [kind, allFull[index]]));
  assert.equal(fullByKind["web-schedule"].split("\n")[0], "# Web Supervision Schedule (generic project)");
  for (const kind of ["orchestrator-goal", "worker-slice", "adversarial-verifier", "cron-supervisor"]) {
    assert.equal(generatePrompt(kind).startsWith("/goal "), true, `${kind} full prompt must start with column-0 /goal `);
    assert.equal(buildPromptPointer(kind, ref75).startsWith("/goal "), true, `${kind} pointer must start with column-0 /goal `);
    assert.equal(/^[ \t\r\n]+\/goal/.test(generatePrompt(kind)), false, `${kind} full prompt must have zero leading whitespace before /goal`);
  }
  for (const kind of ["orchestrator-goal", "worker-slice", "adversarial-verifier"]) {
    const text = `${generatePrompt(kind)}\n${buildPromptPointer(kind, ref75)}`;
    assert.equal(/delegate_task/.test(text), true, `${kind} must mention delegate_task`);
    assert.equal(/role/.test(text), true, `${kind} must document the delegate_task role trap`);
    assert.equal(/VIOLATION/.test(text), true, `${kind} must flag missing column-0 /goal as VIOLATION`);
  }
  assert.equal(generatePrompt("cron-supervisor").includes("role"), true, "cron-supervisor full prompt must mention the delegate_task role trap");
  assert.equal(generatePrompt("orchestrator-goal").includes("role: general") || generatePrompt("orchestrator-goal").includes('role: "general"') || generatePrompt("orchestrator-goal").includes("role omitted"), true);
  assert.equal(generatePrompt("orchestrator-goal").includes("Objective, Target Files, Constraints, Completion Conditions"), true);
  assert.match(generatePrompt("web-instructions"), /^\d+\.\s/m);
  assert.equal((generatePrompt("web-instructions").match(/^\d+\.\s/gm) || []).length, 3);
  assert.equal(/\b(chat|tasks?)\b/i.test(generatePrompt("web-instructions")), false);

  const pointerAll = VALID_PROMPT_KINDS.map((kind) => buildPromptPointer(kind, ".cache/briefs/example.md")).join("\n");
  assert.equal(pointerAll.includes("role omitted"), true, "pointers must document omitting non-general delegate_task role");
  assert.equal(pointerAll.includes("delegate_task"), true);
  assert.equal(pointerAll.includes("projectId"), true);
  assert.equal(pointerAll.includes("scope lock"), true);

  const all = allFull.join("\n");
  for (const token of [
    "git diff --check",
    "privacy scan",
    "targeted tests",
    "operator-words",
    "audit --strict",
    "doctor --strict",
    "Diataxis",
    "milestone/release",
    "<=5 files",
    "doc/comment-only",
    "conflict syncs",
    "R2+",
    "task-first L3",
    "ONLY functional bugs",
    "failing real tests",
    "silent CPU fallback",
    "unwired/default-OFF",
    "privacy/frozen-surface leaks",
    "merge conflicts",
    "never comments/doc phrasing",
    "Always-ON",
    "everyMs: 900000",
    "root-bound",
    "bindToCurrentThread: true",
    "freshSession: true",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "t3-supervisor.md",
    "t3-supervisor/state.json",
    "mid-wave rotation",
    "child workers",
    "drain active wave",
    "confirm successor running",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "<=3 disjoint",
    "single-owner hotspot config files",
    "package.json",
    "build configs",
    "schemas",
    "dependency-ordered sequential merges",
    "frontend/backend remote build locks",
    "when multiple queues exist",
    "clean .cache/briefs/",
  ]) {
    assert.equal(all.includes(token), true, `generated prompt pack missing Lean Fast-Ship token "${token}"`);
  }

  const ws = fullByKind["web-schedule"];
  for (const token of [
    "git diff --check",
    "privacy scan",
    "targeted tests",
    "operator-words",
    "audit --strict",
    "doctor --strict",
    "Diataxis",
    "milestone/release",
    "<=5 files",
    "doc/comment-only",
    "conflict syncs",
    "R2+",
    "task-first L3",
    "ONLY functional bugs",
    "failing real tests",
    "silent CPU fallback",
    "unwired/default-OFF",
    "privacy/frozen-surface leaks",
    "merge conflicts",
    "never comments/doc phrasing",
    "Always-ON 15m Single T3-Side Supervisor",
    "everyMs: 900000",
    "root-bound",
    "projectId-pinned",
    "/goal wakeup",
    ".cache/briefs/t3-supervisor.md",
    ".cache/t3-supervisor/state.json",
    "bindToCurrentThread: true",
    "freshSession: true",
    "supervisor-only",
    "1 wakeup = 1 turn",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "mid-wave rotation",
    "child workers",
    "drain active wave",
    "confirm successor running",
    "Start-Sleep",
    "t3_thread_wait",
    "polling loops",
    "single-owner hotspot config files",
    "package.json",
    "build configs",
    "schemas",
    "dependency-ordered sequential merges",
    "frontend/backend remote build locks",
    "when multiple queues exist",
    "clean .cache/briefs/",
    "cold-start launchability",
    "runtimeProof.hosts",
    "required runtime capabilities",
    "Never-Blame-Input",
    "real end-to-end startup and execution appropriate to the project type",
    "fresh rendered UI/output artifacts when UI/visual output exists",
  ]) {
    assert.equal(ws.includes(token), true, `web-schedule full prompt missing ${token}`);
  }
  const cronFull = fullByKind["cron-supervisor"];
  const cronPointer = buildPromptPointer("cron-supervisor", ref75);
  assert.equal(cronFull.startsWith("/goal "), true, "cron-supervisor full prompt must be /goal-prefixed");
  assert.equal(cronPointer.startsWith("/goal "), true, "cron-supervisor pointer must be /goal-prefixed");
  for (const token of [
    "Always-ON Single T3-Side Skeptical Supervisor",
    "15m",
    "everyMs: 900000",
    "root-bound",
    "workspaceStrategy: { type: \"root\" }",
    "projectId",
    "includeSubagents=true",
    "never allProjects=true",
    "bindToCurrentThread: true",
    "freshSession: true",
    "Main Orchestrator",
    "100% bulk tier",
    "high-reasoning tier ONLY",
    ".cache/briefs/t3-supervisor.md",
    ".cache/t3-supervisor/state.json",
    "wakeups",
    "lastWakeupUtc",
    "lastReviewedHead",
    "scheduledTaskId",
    "1 wakeup = 1 turn",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "never disable/delete/settle schedule autonomously",
    "Zero-sleep",
    "Start-Sleep",
    "t3_thread_wait",
    "doubt every PASS",
    "live diffs",
    "compiled test outputs",
    "target-host execution",
    "visual/UI artifacts",
    "Default-ON wiring",
    "Anti-Substitution",
    "PARTIAL",
    "never DONE",
    "operator-words.md",
    "mode: \"steer\"",
    "never spawn duplicate",
    "milestone-only single-flight Drive sync",
    "interrupt/recover >= 25m stalls",
    "verified stale t3_queue callbacks",
    "0 running children",
    "confirm successor running via t3_thread_list before settle",
    "cited web research",
    "clean milestone Drive syncs",
    "git push",
    "merge main",
    "release tags",
    "deleting user data/caches",
    "mutating rclone dedupe",
    "relaxing operator-words/licenses",
    "paid APIs",
    "Verified against:",
  ]) {
    assert.equal(cronFull.includes(token), true, `cron-supervisor full prompt missing "${token}"`);
  }
  for (const token of [
    "Always-ON Single T3-Side Skeptical Supervisor pointer",
    "15m",
    "everyMs: 900000",
    "root-bound",
    "projectId-pinned",
    "bindToCurrentThread: true",
    "freshSession: true",
    "supervisor-only",
    "ALL_MILESTONES_VERIFIED_IDLE",
    "1 wakeup = 1 turn",
    "never disable/delete/settle schedule autonomously",
    "doubt every PASS",
    "mode: \"steer\"",
    "0 running children",
    "git push",
    "merge main",
    "rclone dedupe",
    "paid APIs",
  ]) {
    assert.equal(cronPointer.includes(token), true, `cron-supervisor pointer missing "${token}"`);
  }
  assert.equal(fullByKind["worker-slice"].includes("git diff --check"), true);
  assert.equal(fullByKind["worker-slice"].includes("cold-start launchability"), true);
  assert.equal(fullByKind["adversarial-verifier"].includes("task-first L3 review"), true);
  assert.equal(fullByKind["adversarial-verifier"].includes("never comments/doc phrasing"), true);
  assert.equal(fullByKind["orchestrator-goal"].includes("single-owner hotspot config files"), true);
  assert.equal(fullByKind["orchestrator-goal"].includes("15m Single T3-Side Supervisor"), true);
  assert.equal(fullByKind["orchestrator-goal"].includes("bindToCurrentThread: true + freshSession: true supervisor-only"), true);
  assert.equal(fullByKind["orchestrator-goal"].includes("ALL_MILESTONES_VERIFIED_IDLE"), true);
  assert.equal(fullByKind["orchestrator-goal"].includes("never freshSession: true on Main Orchestrator"), true);
  assert.equal(fullByKind["web-handoff"].includes("git diff --check"), true);
  assert.equal(fullByKind["web-handoff"].includes("raw\n.md Drive INDEX.md"), true);

  // Mode-neutral / schedule-neutral handoff contract preserved.
  assert.equal(/\btasks?\b|\bchat\s+mode\b/i.test(generatePrompt("web-handoff")), false);
  assert.equal(/\b(wakeup|wake-up|wake up|schedule[ds]?|cron)\b/i.test(generatePrompt("web-handoff")), false);
});

test("v1.4.0 de-hardcoded defaults: runtimeProof opt-in, forbidden artifact policy opt-in, and generic build gates", async () => {
  const example = JSON.parse(readRepoFile("harness/templates/.agent-harness.example.json"));
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.runtimeProof, {
    enabled: false,
    hosts: [],
    requireAccelerator: false,
    requiredRuntimes: [],
    minGpuUtilizationPercent: 0,
    proofPath: ".cache/overwatch-runtime-proof.json",
    maxProofAgeHours: 24,
  });
  assert.deepEqual(example.runtimeProof, DEFAULT_HARNESS_CONFIG.runtimeProof);
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.forbiddenArtifactExts, []);
  assert.deepEqual(example.forbiddenArtifactExts, []);
  assert.deepEqual(DEFAULT_HARNESS_CONFIG.buildGateScripts, []);
  assert.equal(Object.prototype.hasOwnProperty.call(DEFAULT_HARNESS_CONFIG, "cmakeGateScripts"), false);
  assert.deepEqual(example.buildGateScripts, []);
  assert.equal(Object.prototype.hasOwnProperty.call(example, "cmakeGateScripts"), false);

  const { validateHarnessConfig, normalizeBuildGateScripts } = await import("../harness/tools/harness-config.mjs");
  const { runBuildGates, runCmakeGates, auditDiff } = await import("../harness/tools/audit-guard.mjs");
  assert.equal(runCmakeGates, runBuildGates, "runCmakeGates must remain a backward-compatible alias of runBuildGates");

  const cfg = structuredClone(DEFAULT_HARNESS_CONFIG);
  cfg.buildGateScripts = [{ command: process.execPath, args: ["-e", "process.exit(0)"] }];
  cfg.cmakeGateScripts = [{ script: "legacy-gate.cmake", withSourceDir: true }];
  validateHarnessConfig(cfg);
  const normalized = normalizeBuildGateScripts(cfg);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].command, process.execPath);
  assert.equal(normalized[1].script, "legacy-gate.cmake");
  assert.equal(normalized[1].withSourceDir, true);
  assert.equal(normalized[1].legacyAlias, true);

  const invalid = structuredClone(DEFAULT_HARNESS_CONFIG);
  invalid.buildGateScripts = [{ withSourceDir: true }];
  assert.throws(
    () => validateHarnessConfig(invalid),
    (err) => err && err.code === "INVALID_HARNESS_CONFIG" && /buildGateScripts\[0\]/.test(err.message),
  );

  withTemp("v140-build-gates-", (root) => {
    const repo = path.join(root, "repo");
    initRepo(repo, {
      ".agent-harness.json": JSON.stringify({
        buildGateScripts: [
          { command: process.execPath, args: ["-e", "require('node:fs').writeFileSync('gate-ran.txt','ok')"] },
        ],
      }),
    });
    const passed = runBuildGates(repo);
    assert.equal(passed.length, 1);
    assert.equal(fs.readFileSync(path.join(repo, "gate-ran.txt"), "utf8"), "ok");
  });

  withTemp("v140-artifact-policy-", (root) => {
    const repo = path.join(root, "repo");
    initRepo(repo, { "weights.onnx": "v1\n", "src/a.txt": "alpha\n" });
    fs.writeFileSync(path.join(repo, "weights.onnx"), "v2\n", "utf8");
    const defaultDiff = auditDiff({ repoRoot: repo });
    assert.deepEqual(defaultDiff.forbiddenArtifacts, [], "default forbiddenArtifactExts policy must be empty");
    writeFile(repo, ".agent-harness.json", JSON.stringify({ forbiddenArtifactExts: [".onnx"] }));
    const configuredDiff = auditDiff({ repoRoot: repo });
    assert.deepEqual(configuredDiff.forbiddenArtifacts, ["weights.onnx"]);
  });
});


test("v1.4.0 always-ON 15m supervisor defaults and cron governance", () => {
  assert.equal(DEFAULT_T3_CRON_INTERVAL_MIN, 15);
  assert.equal(DEFAULT_T3_CRON_INTERVAL_MS, 900000);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "v140-cron-gov-"));
  try {
    fs.mkdirSync(path.join(tmp, "harness", "templates"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "AGENTS.md"), "Always-ON 15m Single T3-Side Supervisor: everyMs: 900000.\n", "utf8");
    const pass = auditCronGovernance(tmp);
    assert.deepEqual(pass.findings, [], "900000 ms default must not be flagged");
    fs.writeFileSync(path.join(tmp, "AGENTS.md"), "Always-ON 15m Single T3-Side Supervisor: everyMs: 1200000.\n", "utf8");
    const fail = auditCronGovernance(tmp);
    assert.equal(fail.findings.some((finding) => finding.code === "CRON_T3_INTERVAL_TOO_LONG"), true, "1200000 ms interval must fail closed");
    fs.writeFileSync(path.join(tmp, "AGENTS.md"), "Updated from everyMs: 1200000 to everyMs: 900000.\n", "utf8");
    assert.deepEqual(auditCronGovernance(tmp).findings, [], "historical 20m -> 15m migration line must be ignored");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
