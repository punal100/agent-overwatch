#!/usr/bin/env node
// Real-disk scale benchmark for privacy scanning, documentation audits, and overwatch CLI commands.
// Zero dependencies; builds a temporary git repository, measures wall-clock latency, RSS, and CPU,
// and removes the fixture unless --keep is passed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import * as privacyScanModule from "../harness/tools/privacy-scan.mjs";
import { auditDocs, auditDiataxis, auditHardcodedValues } from "../harness/tools/audit-guard.mjs";
import { cleanGitEnv } from "../harness/tools/harness-config.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const OVERWATCH_PATH = path.join(REPO_ROOT, "harness", "tools", "overwatch.mjs");

const DEFAULT_FILES = 2000;
const DEFAULT_DOCS = 100;
const DEFAULT_RUNS = 1;
const MIN_DOCS = 4;
const RSS_POLL_INTERVAL_MS = 10;
const CHILD_MAX_BUFFER = 32 * 1024 * 1024;
const GIT_MAX_BUFFER = 32 * 1024 * 1024;
const GIT_NAME = "Fixture Author";
const GIT_EMAIL = "fixture@example.com";
const QUADRANTS = ["tutorials", "how-to", "reference", "explanation"];

function printHelp() {
  console.log([
    "Usage: node scripts/bench-scale.mjs [options]",
    "",
    "Options:",
    `  --files <N>   Number of tracked source/data files to generate (default ${DEFAULT_FILES})`,
    `  --docs <M>    Number of cross-linked Markdown docs across Diataxis quadrants (default ${DEFAULT_DOCS}, min ${MIN_DOCS})`,
    `  --runs <K>    Number of measured runs per workload (default ${DEFAULT_RUNS})`,
    "  --json        Emit machine-readable JSON",
    "  --keep        Keep the temporary fixture repository after the run",
    "  --help        Show this help",
  ].join("\n"));
}

function parsePositiveInt(raw, flag, { min = 1 } = {}) {
  const value = Number(String(raw ?? "").trim());
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`Invalid ${flag} "${raw}". Expected an integer >= ${min}.`);
  }
  return value;
}

function parseArgs(argv) {
  const opts = {
    files: DEFAULT_FILES,
    docs: DEFAULT_DOCS,
    runs: DEFAULT_RUNS,
    json: false,
    keep: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--files") {
      opts.files = parsePositiveInt(argv[++i], "--files");
    } else if (arg === "--docs") {
      opts.docs = parsePositiveInt(argv[++i], "--docs", { min: MIN_DOCS });
    } else if (arg === "--runs") {
      opts.runs = parsePositiveInt(argv[++i], "--runs");
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--keep") {
      opts.keep = true;
    } else if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else {
      throw new Error(`Unknown option "${arg}". Run with --help for usage.`);
    }
  }
  return opts;
}

function writeFile(root, rel, content) {
  const full = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

function sourceFileContent(index) {
  const padded = String(index).padStart(4, "0");
  const variant = index % 5;
  const lines = [
    `// Synthetic benchmark source module ${padded}.`,
    `export const MODULE_ID = "module-${padded}";`,
    "const RETRY_LIMIT = 3;",
    "const DEFAULT_TAGS = [\"alpha\", \"beta\", \"gamma\"];",
    "",
    "export function createRecord(seq) {",
    "  return {",
    "    id: `${MODULE_ID}:${seq}`,",
    "    parity: seq % 2 === 0 ? \"even\" : \"odd\",",
    "    bucket: seq % 3,",
    "    active: Boolean(seq % 4),",
    "    tags: DEFAULT_TAGS.slice(),",
    "  };",
    "}",
    "",
    "export function collectActive(records) {",
    "  const active = records.filter((record) => record.active);",
    "  const buckets = active.map((record) => record.bucket);",
    "  return { total: records.length, active: active.length, buckets };",
    "}",
    "",
  ];
  if (variant === 0) {
    lines.push(
      "export function buildSummary(records) {",
      "  const stats = collectActive(records);",
      "  const summary = { module: MODULE_ID, ...stats, retries: RETRY_LIMIT };",
      "  return summary;",
      "}",
      "",
    );
  } else if (variant === 1) {
    lines.push(
      "export function formatRecord(record) {",
      "  if (!record) return \"missing\";",
      "  const tags = Array.isArray(record.tags) ? record.tags.join(\",\") : \"\";",
      "  return `${record.id} [${record.parity}] (${tags})`;",
      "}",
      "",
    );
  } else if (variant === 2) {
    lines.push(
      "export function mergeRecords(left, right) {",
      "  const merged = new Map();",
      "  for (const record of [...left, ...right]) merged.set(record.id, record);",
      "  return [...merged.values()].sort((a, b) => a.id.localeCompare(b.id));",
      "}",
      "",
    );
  } else if (variant === 3) {
    lines.push(
      "export function groupRecords(records) {",
      "  const groups = {};",
      "  for (const record of records) {",
      "    const key = record.parity;",
      "    if (!groups[key]) groups[key] = [];",
      "    groups[key].push(record.id);",
      "  }",
      "  return groups;",
      "}",
      "",
    );
  } else {
    lines.push(
      "export function validateRecord(record) {",
      "  if (!record || typeof record.id !== \"string\") return false;",
      "  if (!Array.isArray(record.tags)) return false;",
      "  return record.id.length > 0 && record.tags.every((tag) => typeof tag === \"string\");",
      "}",
      "",
    );
  }
  return `${lines.join("\n")}\n`;
}

function jsonFileContent(index) {
  const padded = String(index).padStart(4, "0");
  return `${JSON.stringify({
    name: `dataset-${padded}`,
    schema: 1,
    enabled: index % 2 === 0,
    retries: 3,
    batchSize: 25,
    endpoints: [`/api/v1/datasets/${padded}`, `/api/v1/datasets/${padded}/status`],
    labels: ["synthetic", "benchmark", "scale"],
  }, null, 2)}\n`;
}

function docContent(quadrant, index, rel, nextRel) {
  const title = `${quadrant} document ${String(index).padStart(4, "0")}`;
  const lines = [`# ${title}`, "", "## Overview", ""];
  lines.push(
    `This synthetic document numbered ${index} lives in the ${quadrant} quadrant and participates in cross-document checks.`,
    "",
  );
  if (quadrant === "tutorials") {
    lines.push(
      "1. Open the documentation index and confirm the fixture layout.",
      "2. Follow the cross-link below to continue through the guide set.",
      "",
    );
  } else if (quadrant === "how-to") {
    lines.push(
      "- Run the repository audit command against the fixture tree.",
      "- Inspect the generated report and verify all documentation links resolve.",
      "",
    );
  } else if (quadrant === "reference") {
    lines.push(
      "| Field | Meaning |",
      "| --- | --- |",
      `| Document | ${rel} |`,
      "| Purpose | Synthetic reference entry for audit benchmarks |",
      "",
      "Reference entries describe stable facts without tutorial phrasing or step-by-step narration.",
      "",
    );
  } else {
    lines.push(
      "Explanation documents describe design rationale and trade-offs in enough detail to remain useful.",
      "Each paragraph stays comfortably longer than the minimum prose threshold used by the validator.",
      "Cross-document navigation keeps every quadrant connected to the shared repository index.",
      "",
    );
  }
  lines.push(
    `Continue with [the next document](../${nextRel}#overview) for additional context.`,
    "",
    "Return to the [documentation index](../README.md) when finished.",
    "",
  );
  return `${lines.join("\n")}\n`;
}

function createFixture({ files, docs }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "overwatch-bench-scale-"));
  try {
    writeFile(root, ".agent-harness.json", `${JSON.stringify({
    cockpit: "t3",
    t3: { mode: "disabled" },
    diataxisEnforce: true,
    minSystemFreeGiB: 0,
    docScanDirs: ["docs"],
    standingPureDocs: [
      "README.md",
      "AGENTS.md",
      "docs/README.md",
      "docs/reference/requirements/operator-words.md",
    ],
    autoIncludeRequirementDocsAsStanding: false,
    hardcodeAudit: {
      enabled: true,
      include: ["src"],
      exclude: ["tests/**", "docs/**"],
      allowPatterns: [],
    },
  }, null, 2)}\n`);
  writeFile(root, "package.json", `${JSON.stringify({
    name: "bench-scale-fixture",
    version: "1.0.0",
    private: true,
    description: "Synthetic fixture repository for scale benchmarks.",
    engines: { node: ">=20.0.0" },
  }, null, 2)}\n`);
  writeFile(root, "README.md", [
    "# Synthetic Benchmark Repository",
    "",
    "This repository is generated on disk to measure documentation and privacy scan performance.",
    "",
    "See the [documentation index](docs/README.md) for the generated guide set.",
    "",
  ].join("\n"));
  writeFile(root, "AGENTS.md", [
    "# Fixture Instructions",
    "",
    "Keep generated content synthetic and avoid storing real credentials or machine paths.",
    "",
  ].join("\n"));

  for (let i = 0; i < files; i++) {
    const padded = String(i).padStart(5, "0");
    const mod = i % 6;
    if (mod === 0 || mod === 5) {
      writeFile(root, `src/data/dataset-${padded}.json`, jsonFileContent(i));
    } else if (mod === 2) {
      writeFile(root, `src/utils/module-${padded}.js`, sourceFileContent(i));
    } else if (mod === 1) {
      writeFile(root, `src/core/module-${padded}.mjs`, sourceFileContent(i));
    } else if (mod === 3) {
      writeFile(root, `src/features/module-${padded}.mjs`, sourceFileContent(i));
    } else {
      writeFile(root, `src/services/module-${padded}.mjs`, sourceFileContent(i));
    }
  }

  const docEntries = [];
  for (let i = 0; i < docs; i++) {
    const quadrant = QUADRANTS[i % QUADRANTS.length];
    const name = `doc-${String(i).padStart(4, "0")}.md`;
    docEntries.push({ quadrant, name, rel: `${quadrant}/${name}`, index: i });
  }
  for (let i = 0; i < docEntries.length; i++) {
    const entry = docEntries[i];
    const next = docEntries[(i + 1) % docEntries.length];
    writeFile(root, `docs/${entry.rel}`, docContent(entry.quadrant, entry.index, entry.rel, next.rel));
  }
  const indexLines = [
    "# Documentation Index",
    "",
    "## Quadrants",
    "",
    ...docEntries.map((entry) => `- [${entry.quadrant} document ${String(entry.index).padStart(4, "0")}](${entry.rel})`),
    "",
    "## Requirements",
    "",
    "- [Operator Words](reference/requirements/operator-words.md)",
    "",
  ];
  writeFile(root, "docs/README.md", indexLines.join("\n"));
  writeFile(root, "docs/reference/requirements/operator-words.md", [
    "# Operator Words",
    "",
    "Keep repository instructions concise and factual so readers can verify them quickly.",
    "Prefer explicit commands and short checklists over long narrative paragraphs.",
    "Record decisions next to the code or documentation they govern.",
    "",
  ].join("\n"));

  const env = cleanGitEnv();
  const git = (args) => {
    const res = spawnSync("git", args, {
      cwd: root,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: GIT_MAX_BUFFER,
      windowsHide: true,
    });
    if (res.error) throw res.error;
    if (res.status !== 0) {
      throw new Error(`git ${args[0]} failed (${res.status}): ${String(res.stderr || "").trim()}`);
    }
  };
  git(["init", "-q"]);
  git(["config", "user.name", GIT_NAME]);
  git(["config", "user.email", GIT_EMAIL]);
  git(["config", "core.autocrlf", "false"]);
  git(["add", "-A"]);
  git(["-c", "commit.gpgsign=false", "commit", "-q", "-m", "chore: create scale fixture"]);

  return { root, docEntries };
  } catch (err) {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    throw err;
  }
}

function runOverwatch(args, repoRoot) {
  const res = spawnSync(process.execPath, [OVERWATCH_PATH, ...args, "--repo", repoRoot], {
    cwd: repoRoot,
    env: cleanGitEnv(),
    encoding: "utf8",
    maxBuffer: CHILD_MAX_BUFFER,
    windowsHide: true,
  });
  if (res.error) throw res.error;
  return {
    exitCode: typeof res.status === "number" ? res.status : 1,
    stdoutChars: res.stdout ? res.stdout.length : 0,
    stderrChars: res.stderr ? res.stderr.length : 0,
  };
}

async function measureOnce(fn) {
  const rssBefore = process.memoryUsage().rss;
  let rssPeak = rssBefore;
  const poll = setInterval(() => {
    const rss = process.memoryUsage().rss;
    if (rss > rssPeak) rssPeak = rss;
  }, RSS_POLL_INTERVAL_MS);
  if (typeof poll.unref === "function") poll.unref();
  const cpuStart = process.cpuUsage();
  const wallStart = performance.now();
  let value;
  let error = null;
  try {
    value = await fn();
  } catch (err) {
    error = err && err.message ? err.message : String(err);
  } finally {
    clearInterval(poll);
  }
  const wallMs = performance.now() - wallStart;
  const cpu = process.cpuUsage(cpuStart);
  const rssAfter = process.memoryUsage().rss;
  if (rssAfter > rssPeak) rssPeak = rssAfter;
  if (error) throw new Error(`Workload failed: ${error}`);
  return {
    wallMs,
    cpuUserMs: cpu.user / 1000,
    cpuSystemMs: cpu.system / 1000,
    rssBeforeBytes: rssBefore,
    rssAfterBytes: rssAfter,
    rssPeakBytes: rssPeak,
    value,
  };
}

function round(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

async function measureWorkload(name, runs, fn, summarize) {
  const samples = [];
  let meta = {};
  for (let i = 0; i < runs; i++) {
    const sample = await measureOnce(fn);
    if (summarize) meta = summarize(sample.value);
    samples.push({
      wallMs: round(sample.wallMs),
      cpuUserMs: round(sample.cpuUserMs),
      cpuSystemMs: round(sample.cpuSystemMs),
      rssPeakBytes: sample.rssPeakBytes,
    });
  }
  return {
    name,
    skipped: false,
    runs,
    wallMs: round(median(samples.map((s) => s.wallMs))),
    cpuUserMs: round(median(samples.map((s) => s.cpuUserMs))),
    cpuSystemMs: round(median(samples.map((s) => s.cpuSystemMs))),
    cpuTotalMs: round(median(samples.map((s) => s.cpuUserMs + s.cpuSystemMs))),
    rssPeakBytes: Math.max(...samples.map((s) => s.rssPeakBytes)),
    samples,
    meta,
  };
}

async function runBenchmarks(root, opts) {
  const results = {};
  const privacyOpts = { trackedOnly: true };

  results.privacyScanSync = await measureWorkload(
    "privacyScanSync",
    opts.runs,
    () => privacyScanModule.scanTrackedFilesForPrivacy(root, privacyOpts),
    (res) => ({
      filesScanned: res.filesScanned,
      filesSkipped: res.filesSkipped,
      allowedCount: res.allowedCount,
      findings: res.findings.length,
      truncated: res.truncated,
    }),
  );

  if (typeof privacyScanModule.scanTrackedFilesForPrivacyAsync === "function") {
    results.privacyScanAsync = await measureWorkload(
      "privacyScanAsync",
      opts.runs,
      () => privacyScanModule.scanTrackedFilesForPrivacyAsync(root, privacyOpts),
      (res) => ({
        filesScanned: res.filesScanned,
        filesSkipped: res.filesSkipped,
        allowedCount: res.allowedCount,
        findings: res.findings.length,
        truncated: res.truncated,
      }),
    );
  } else {
    results.privacyScanAsync = {
      name: "privacyScanAsync",
      skipped: true,
      reason: "scanTrackedFilesForPrivacyAsync is not exported",
      runs: 0,
    };
  }

  results.auditDocs = await measureWorkload(
    "auditDocs",
    opts.runs,
    () => auditDocs(root),
    (res) => ({
      docsCount: res.docsCount,
      brokenLinks: res.brokenLinks.length,
      leaks: res.leaks.length,
      encodingIssues: res.encodingIssues.length,
      privacyFindings: res.privacy ? res.privacy.findings.length : 0,
      aiPackets: res.aiPackets.length,
      diataxisErrors: res.diataxis ? res.diataxis.errors.length : 0,
    }),
  );

  results.auditDiataxis = await measureWorkload(
    "auditDiataxis",
    opts.runs,
    () => auditDiataxis(root),
    (res) => ({
      ok: res.ok,
      indexedCount: res.indexedCount,
      errors: res.errors.length,
      warnings: res.warnings.length,
    }),
  );

  results.auditHardcodes = await measureWorkload(
    "auditHardcodes",
    opts.runs,
    () => auditHardcodedValues(root),
    (res) => ({
      enabled: res.enabled,
      ok: res.ok,
      filesScanned: res.filesScanned,
      findings: res.findings.length,
    }),
  );

  results.overwatchAudit = await measureWorkload(
    "overwatchAudit",
    opts.runs,
    () => runOverwatch(["audit"], root),
    (res) => res,
  );

  results.overwatchDoctor = await measureWorkload(
    "overwatchDoctor",
    opts.runs,
    () => runOverwatch(["doctor", "--redact-paths"], root),
    (res) => res,
  );

  results.overwatchWakeup = await measureWorkload(
    "overwatchWakeup",
    opts.runs,
    () => runOverwatch(["wakeup"], root),
    (res) => res,
  );

  return results;
}

function printHumanOutput(opts, trackedCount, results) {
  console.log(`Scale benchmark: files=${opts.files}, docs=${opts.docs}, runs=${opts.runs}, tracked=${trackedCount}`);
  console.log("Note: subprocess workloads (overwatch*) report parent-runner CPU/RSS alongside end-to-end wall(ms).");
  console.log("Workload          wall(ms)   cpuUser(ms)  cpuSys(ms)  peakRSS(MB)  status");
  for (const [key, entry] of Object.entries(results)) {
    if (entry.skipped) {
      console.log(`${key.padEnd(16)}  skipped (${entry.reason})`);
      continue;
    }
    const rssMb = (entry.rssPeakBytes / (1024 * 1024)).toFixed(2);
    const statusLabel = entry.meta && typeof entry.meta.exitCode === "number"
      ? `exit=${entry.meta.exitCode}`
      : "ok";
    console.log(
      `${key.padEnd(16)}  ${String(entry.wallMs).padStart(8)}  ${String(entry.cpuUserMs).padStart(11)}  ${String(entry.cpuSystemMs).padStart(10)}  ${rssMb.padStart(11)}  ${statusLabel}`,
    );
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }
  let fixture = null;
  try {
    fixture = createFixture({ files: opts.files, docs: opts.docs });
    const trackedCount = (privacyScanModule.listTrackedFiles(fixture.root) || []).length;
    const results = await runBenchmarks(fixture.root, opts);
    const payload = {
      generatedAt: new Date().toISOString(),
      node: process.version,
      platform: process.platform,
      fixture: {
        files: opts.files,
        docs: opts.docs,
        trackedFiles: trackedCount,
        root: opts.keep ? fixture.root : null,
      },
      runs: opts.runs,
      results,
    };
    if (opts.json) {
      console.log(JSON.stringify(payload, null, 2));
    } else {
      printHumanOutput(opts, trackedCount, results);
      if (opts.keep) console.log(`Fixture kept at: ${fixture.root}`);
    }
  } finally {
    if (fixture && !opts.keep) {
      fs.rmSync(fixture.root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
}

main().catch((err) => {
  console.error(`Error: ${err && err.message ? err.message : String(err)}`);
  process.exitCode = 1;
});
