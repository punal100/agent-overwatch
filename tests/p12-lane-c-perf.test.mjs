import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { cleanGitEnv, loadHarnessConfig } from "../harness/tools/harness-config.mjs";
import {
  collectIdentityPatterns,
  listTrackedFiles,
  scanFileTextForPrivacy,
  scanTextForPrivacy,
  scanTrackedFilesForPrivacy,
  scanTrackedFilesForPrivacyAsync,
} from "../harness/tools/privacy-scan.mjs";
import {
  auditDiataxis,
  auditDocs,
  auditDocsAsync,
} from "../harness/tools/audit-guard.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BENCH_SCRIPT = path.join(REPO_ROOT, "scripts", "bench-scale.mjs");
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 50 };

function runGit(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    env: cleanGitEnv(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
}

function writeFixtureFile(root, rel, content) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

function createFixtureRepo() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-p12-lane-c-"));
  const winLeak = ["C:", "Users", "RealVictim", "proj"].join("\\");
  const posixLeak = ["", "Users", "RealVictim", "proj"].join("/");
  const uncLeak = ["\\\\?\\UNC", "corp-nas", "payroll", "secret.json"].join("\\");
  const ipLeak = [10, 0, 0, 5].join(".");
  const tokenLeak = "ghp_" + "a".repeat(36);

  writeFixtureFile(repo, ".agent-harness.json", `${JSON.stringify({
    t3: { mode: "disabled" },
    diataxisEnforce: true,
    minSystemFreeGiB: 0,
    standingPureDocs: [
      "README.md",
      "docs/README.md",
      "docs/reference/requirements/operator-words.md",
    ],
  }, null, 2)}\n`);
  writeFixtureFile(repo, "README.md", [
    "# Fixture Repository",
    "",
    "Synthetic repository used to compare audit and privacy scan behavior.",
    "",
    "See the [documentation index](docs/README.md).",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "docs/README.md", [
    "# Documentation Index",
    "",
    "## Quadrants",
    "",
    "- [Quickstart](tutorials/quickstart.md)",
    "- [Guide](how-to/guide.md)",
    "- [API](reference/api.md)",
    "- [Why](explanation/why.md)",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "docs/tutorials/quickstart.md", [
    "# Quickstart",
    "",
    "## Overview",
    "",
    "1. Open the fixture documentation.",
    "2. Run the local verification command.",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "docs/how-to/guide.md", [
    "# Guide",
    "",
    "## Overview",
    "",
    "- Run the audit against the fixture tree.",
    "- Inspect the generated report for findings.",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "docs/reference/api.md", [
    "# API Reference",
    "",
    "## Overview",
    "",
    "Reference entries describe stable interfaces without tutorial narration or walkthrough steps.",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "docs/explanation/why.md", [
    "# Design Rationale",
    "",
    "## Overview",
    "",
    "Explanation documents describe design rationale and trade-offs with enough concrete detail.",
    "Each prose paragraph stays comfortably longer than the minimum audit threshold overall.",
    "Cross-document structure keeps every quadrant connected to the shared repository index.",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "docs/reference/requirements/operator-words.md", [
    "# Operator Words",
    "",
    "Keep repository instructions concise and factual for future readers.",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "src/clean.mjs", [
    "export function add(a, b) {",
    "  return a + b;",
    "}",
    "",
  ].join("\n"));
  writeFixtureFile(repo, "src/leaks.txt", [
    `export const ip = "${ipLeak}";`,
    `export const win = "${winLeak}";`,
    `export const posix = "${posixLeak}";`,
    `export const unc = "${uncLeak}";`,
    `export const token = "${tokenLeak}";`,
    "",
  ].join("\n"));

  runGit(repo, ["init", "-q"]);
  runGit(repo, ["config", "user.name", "Fixture Author"]);
  runGit(repo, ["config", "user.email", "fixture@example.com"]);
  runGit(repo, ["config", "core.autocrlf", "false"]);
  runGit(repo, ["add", "-A"]);
  runGit(repo, ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "chore: create lane c fixture"]);
  return repo;
}

function normalizeAuditResult(value) {
  return JSON.parse(JSON.stringify(value, (key, val) => (key === "durationMs" ? undefined : val)));
}

test("Lane C: adversarial 50 KB UNC, Windows path, and POSIX home lines complete in < 100 ms", () => {
  const ctx = { allowTokens: [], identities: [] };
  scanTextForPrivacy("clean warmup line", ctx);
  scanFileTextForPrivacy("clean warmup line\n", ctx);
  const uncLine = ["\\\\server", "share", ""].join("\\") + " a".repeat(25000);
  const winLine = ["C:", "Users", ""].join("\\") + " a".repeat(25000);
  const posixLine = ["", "Users", "john", ""].join("/") + " a".repeat(25000);
  const uncInnerLine = ["\\\\?\\UNC", "srv", "shr"].join("\\") + " a\\".repeat(15000) + "!";
  const winInnerLine = ["C:", "Users", "x"].join("\\") + " Aa".repeat(15000) + "!";
  const posixInnerLine = ["", "Users", "x"].join("/") + " Aa".repeat(15000) + "!";
  const cases = [
    ["unc", uncLine],
    ["windows", winLine],
    ["posix", posixLine],
    ["unc-inner", uncInnerLine],
    ["windows-inner", winInnerLine],
    ["posix-inner", posixInnerLine],
  ];
  for (const [label, line] of cases) {
    assert.ok(line.length >= 45000, `${label} pathological input must be at least 45 KB`);
    const started = performance.now();
    const lineHits = scanTextForPrivacy(line, ctx);
    const fileHits = scanFileTextForPrivacy(`${line}\n`, ctx);
    const elapsed = performance.now() - started;
    assert.ok(Array.isArray(lineHits), `${label} line scan must return an array`);
    assert.ok(Array.isArray(fileHits), `${label} file scan must return an array`);
    assert.ok(elapsed < 100, `${label} pathological scan took ${elapsed.toFixed(1)} ms (limit 100 ms)`);
  }
  const spacedWinSample = ["path = C:", "Users", "Spaced Operator", "My Docs", "file.txt"].join("\\");
  const spacedWinHit = scanTextForPrivacy(spacedWinSample, ctx);
  assert.equal(spacedWinHit.some((hit) => hit.kind === "personal-windows-path"), true, "spaced Windows path must still be detected");
  const spacedPosixSample = ["path = ", "Users", "Spaced Operator", "My Docs", "file.txt"].join("/");
  const spacedPosixHit = scanTextForPrivacy(spacedPosixSample, ctx);
  assert.equal(spacedPosixHit.some((hit) => hit.kind === "personal-home-path"), true, "spaced POSIX path must still be detected");
});

test("Lane C: sync and async privacy scans have exact parity on a real temp git repo", async () => {
  const repo = createFixtureRepo();
  try {
    const syncRes = scanTrackedFilesForPrivacy(repo, { trackedOnly: true });
    assert.ok(syncRes.findings.length >= 4, "fixture must plant multiple synthetic leaks");
    assert.ok(syncRes.filesScanned >= 5, "fixture must scan clean and planted files");

    for (const concurrency of [undefined, 0, -1, Number.NaN, 2, 8]) {
      const opts = concurrency === undefined ? { trackedOnly: true } : { trackedOnly: true, concurrency };
      const asyncRes = await scanTrackedFilesForPrivacyAsync(repo, opts);
      assert.deepEqual(
        { ...asyncRes, durationMs: 0 },
        { ...syncRes, durationMs: 0 },
        `async scan with concurrency=${String(concurrency)} must match sync scan exactly`,
      );
    }

    const syncTruncated = scanTrackedFilesForPrivacy(repo, { trackedOnly: true, maxFindings: 2 });
    const asyncTruncated = await scanTrackedFilesForPrivacyAsync(repo, { trackedOnly: true, maxFindings: 2 });
    assert.equal(syncTruncated.truncated, true, "fixture must exceed maxFindings=2");
    assert.deepEqual(
      { ...asyncTruncated, durationMs: 0 },
      { ...syncTruncated, durationMs: 0 },
      "truncated async scan must match sync counts and finding order",
    );

    const secondAsync = await scanTrackedFilesForPrivacyAsync(repo, { trackedOnly: true });
    assert.deepEqual(secondAsync.findings, syncRes.findings, "async finding ordering must be deterministic");
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("Lane C: uncached, shared-cache, and async auditDocs/auditDiataxis match on a real temp repo", async () => {
  const repo = createFixtureRepo();
  try {
    const baseline = auditDocs(repo);
    assert.equal(baseline.brokenLinks.length, 0);
    assert.equal(baseline.diataxis && baseline.diataxis.ok, true, `diataxis errors: ${(baseline.diataxis && baseline.diataxis.errors || []).join("; ")}`);
    assert.ok(baseline.privacy.findings.length >= 4, "auditDocs must surface planted privacy findings");

    const cache = new Map();
    const cached = auditDocs(repo, { docFileCache: cache });
    assert.ok(cache.size >= 5, "auditDocs must populate the shared doc text cache");
    assert.deepEqual(normalizeAuditResult(cached), normalizeAuditResult(baseline), "shared-cache auditDocs must match uncached");

    const cachedAgain = auditDocs(repo, { docFileCache: cache });
    assert.deepEqual(normalizeAuditResult(cachedAgain), normalizeAuditResult(baseline), "reused cache auditDocs must stay stable");

    const cfg = loadHarnessConfig(repo);
    const trackedFiles = listTrackedFiles(repo);
    const identities = collectIdentityPatterns(repo);
    const privacy = scanTrackedFilesForPrivacy(repo, {
      trackedOnly: true,
      privacyAllow: cfg.privacyAllow,
      trackedFiles,
      identities,
    });
    const sharedContext = auditDocs(repo, {
      cfg,
      trackedFiles,
      identities,
      docFileCache: cache,
      privacyResult: privacy,
    });
    assert.equal(sharedContext.privacy, privacy, "auditDocs must reuse opts.privacyResult");
    assert.deepEqual(normalizeAuditResult(sharedContext), normalizeAuditResult(baseline), "shared-context auditDocs must match baseline");

    const diataxisBaseline = auditDiataxis(repo);
    const diataxisCached = auditDiataxis(repo, { cfg, docFileCache: cache });
    assert.deepEqual(normalizeAuditResult(diataxisCached), normalizeAuditResult(diataxisBaseline), "cached auditDiataxis must match uncached");
    assert.deepEqual(normalizeAuditResult(baseline.diataxis), normalizeAuditResult(diataxisBaseline), "embedded diataxis result must match standalone auditDiataxis");

    const asyncCache = new Map();
    const asyncRes = await auditDocsAsync(repo, { docFileCache: asyncCache });
    assert.ok(asyncCache.size >= 5, "auditDocsAsync must populate the shared doc text cache");
    assert.equal(asyncRes.durationMs >= asyncRes.privacy.durationMs, true, "auditDocsAsync durationMs must cover async privacy scan");
    assert.deepEqual(normalizeAuditResult(asyncRes), normalizeAuditResult(baseline), "auditDocsAsync must match sync auditDocs");
    const asyncFromCache = await auditDocsAsync(repo, { docFileCache: cache });
    assert.deepEqual(normalizeAuditResult(asyncFromCache), normalizeAuditResult(baseline), "auditDocsAsync with warm cache must match baseline");

    // Finding 1 regression: null cache entry must NOT mask a broken link in docs/README.md,
    // and Windows case-differing repo paths must reuse the same cache keys.
    const docsReadmePath = path.join(repo, "docs", "README.md");
    const origReadme = fs.readFileSync(docsReadmePath, "utf8");
    const brokenTarget = path.resolve(repo, "docs", "tutorials", "does-not-exist.md");
    const brokenCache = new Map([[process.platform === "win32" ? brokenTarget.toLowerCase() : brokenTarget, null]]);
    fs.writeFileSync(docsReadmePath, `${origReadme}\n- [Broken](tutorials/does-not-exist.md)\n`, "utf8");
    try {
      const diataxisBroken = auditDiataxis(repo, { cfg, docFileCache: brokenCache });
      assert.equal(diataxisBroken.ok, false, "null docFileCache entry must not hide broken link");
      assert.equal(diataxisBroken.errors.some((e) => e.includes("does-not-exist.md")), true);
    } finally {
      fs.writeFileSync(docsReadmePath, origReadme, "utf8");
    }
    if (process.platform === "win32") {
      const caseCache = new Map();
      auditDocs(repo.toUpperCase(), { docFileCache: caseCache });
      const sizeAfterUpper = caseCache.size;
      auditDiataxis(repo.toLowerCase(), { docFileCache: caseCache });
      assert.equal(caseCache.size, sizeAfterUpper, "Windows case variants must hit identical docFileCache keys");
    }

    // Finding 2 regression: owSize must match on-disk byte size even when operator-words.md contains invalid UTF-8 bytes
    const owPath = path.join(repo, "docs", "reference", "requirements", "operator-words.md");
    const origOw = fs.readFileSync(owPath);
    const invalidBytes = Buffer.concat([Buffer.from("# Operator Words\n", "utf8"), Buffer.from([0xff, 0xfe, 0x0a])]);
    fs.writeFileSync(owPath, invalidBytes);
    try {
      const owAudit = auditDocs(repo, { docFileCache: new Map() });
      assert.equal(owAudit.owExists, true);
      assert.equal(owAudit.owSize, invalidBytes.length, "owSize must equal exact on-disk byte size");
    } finally {
      fs.writeFileSync(owPath, origOw);
    }
  } finally {
    fs.rmSync(repo, RM_OPTS);
  }
});

test("Lane C: bench-scale smoke run reports finite non-negative metrics for every workload", () => {
  const res = spawnSync(process.execPath, [BENCH_SCRIPT, "--files", "120", "--docs", "12", "--json"], {
    cwd: REPO_ROOT,
    env: cleanGitEnv(),
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
  });
  assert.equal(res.status, 0, `bench-scale failed: ${res.stderr || res.stdout}`);
  const payload = JSON.parse(res.stdout);
  assert.equal(payload.fixture.files, 120);
  assert.equal(payload.fixture.docs, 12);
  const expectedWorkloads = [
    "privacyScanSync",
    "privacyScanAsync",
    "auditDocs",
    "auditDiataxis",
    "auditHardcodes",
    "overwatchAudit",
    "overwatchDoctor",
    "overwatchWakeup",
  ];
  const numericFields = ["wallMs", "cpuUserMs", "cpuSystemMs", "cpuTotalMs", "rssPeakBytes"];
  for (const key of expectedWorkloads) {
    const entry = payload.results[key];
    assert.ok(entry, `missing bench-scale workload ${key}`);
    assert.equal(entry.skipped, false, `${key} must be measured, not skipped`);
    for (const field of numericFields) {
      assert.ok(Number.isFinite(entry[field]) && entry[field] >= 0, `${key}.${field} must be finite and non-negative`);
    }
    assert.ok(Array.isArray(entry.samples) && entry.samples.length >= 1, `${key} must include at least one sample`);
    for (const sample of entry.samples) {
      for (const field of ["wallMs", "cpuUserMs", "cpuSystemMs", "rssPeakBytes"]) {
        assert.ok(Number.isFinite(sample[field]) && sample[field] >= 0, `${key} sample ${field} must be finite and non-negative`);
      }
    }
  }
});
