#!/usr/bin/env node
// Harness-agnostic ranked requirement & verbatim operator-words lookup.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig, resolveRequirementsConfig } from "./harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Default maximum number of ranked requirement hits returned by the CLI and library.
const DEFAULT_QUERY_LIMIT = 12;
// Scoring weights for matched query tokens and exact word-boundary matches.
const MATCH_SCORE_PER_TOKEN = 10;
const EXACT_MATCH_BONUS = 2;
// Snippet context window (lines before and after a matching line).
const SNIPPET_CONTEXT_BEFORE_LINES = 1;
const SNIPPET_CONTEXT_AFTER_LINES = 3;
// Dedupe bucket width in lines so nearby hits in the same file collapse to one.
const DEDUPE_BUCKET_LINE_WIDTH = 4;
// File authority ranks (lower rank sorts first).
const RANK_OPERATOR_WORDS = 1;
const RANK_REQUIREMENT_SHARD = 2;
const RANK_REFERENCE_DOC = 3;
const RANK_PROGRESS_DOC = 4;
const RANK_STANDING_DOC = 5;
const RANK_REQUIREMENT_ARCHIVE = 6;

function collectIndexedFiles(repoRoot, includeArchive = false) {
  const cfg = loadHarnessConfig(repoRoot);
  const reqCfg = resolveRequirementsConfig(cfg);
  const ordered = [];
  const seen = new Set();
  const pushIf = (rel, rank) => {
    const norm = String(rel || "").replace(/\\/g, "/");
    if (!norm || seen.has(norm)) return;
    const full = path.join(repoRoot, ...norm.split("/"));
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      seen.add(norm);
      ordered.push({ rel: norm, full, rank });
    }
  };

  pushIf(reqCfg.operatorWordsPath, RANK_OPERATOR_WORDS);
  const owBaseName = path.posix.basename(reqCfg.operatorWordsPath);
  const reqDir = path.join(repoRoot, ...reqCfg.requirementDir.split("/"));
  if (fs.existsSync(reqDir)) {
    for (const e of fs.readdirSync(reqDir, { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith(".md") && e.name !== "operator-words.md" && e.name !== owBaseName) {
        pushIf(`${reqCfg.requirementDir}/${e.name}`, RANK_REQUIREMENT_SHARD);
      }
    }
  }
  for (const specRel of cfg.extraSpecDocs || []) pushIf(specRel, RANK_REFERENCE_DOC);
  const refDir = path.join(repoRoot, "docs/reference");
  if (fs.existsSync(refDir)) {
    for (const e of fs.readdirSync(refDir, { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith(".md")) pushIf(`docs/reference/${e.name}`, RANK_REFERENCE_DOC);
    }
  }
  pushIf("docs/progress/GOAL.md", RANK_PROGRESS_DOC);
  pushIf("docs/progress/TODO.md", RANK_PROGRESS_DOC);
  pushIf("_handoff/HANDOFF.md", RANK_PROGRESS_DOC);
  pushIf("AGENTS.md", RANK_STANDING_DOC);
  pushIf("CLAUDE.md", RANK_STANDING_DOC);

  if (includeArchive) {
    const archDir = path.join(repoRoot, ...reqCfg.archiveDir.split("/"));
    if (fs.existsSync(archDir)) {
      for (const e of fs.readdirSync(archDir, { withFileTypes: true })) {
        if (e.isFile() && e.name.endsWith(".md")) {
          pushIf(`${reqCfg.archiveDir}/${e.name}`, RANK_REQUIREMENT_ARCHIVE);
        }
      }
    }
  }
  return ordered;
}

export function queryRequirements(terms, { repoRoot = REPO_ROOT, limit = DEFAULT_QUERY_LIMIT, includeArchive = false } = {}) {
  const tokens = (Array.isArray(terms) ? terms : String(terms || "").split(/\s+/))
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return [];

  const files = collectIndexedFiles(repoRoot, includeArchive);
  const hits = [];

  for (const file of files) {
    const lines = fs.readFileSync(file.full, "utf8").split(/\r?\n/);
    let heading = "(top)";
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^`{3,}/.test(line.trim())) inFence = !inFence;
      if (!inFence) {
        const hm = line.match(/^#{1,6}\s+(.*)$/);
        if (hm) heading = hm[1].trim();
      }
      const hay = `${heading} ${line}`.toLowerCase();
      let matched = 0;
      for (const tok of tokens) if (hay.includes(tok)) matched++;
      if (matched === 0) continue;
      const exactIdBonus = tokens.some((tok) =>
        new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(line),
      ) ? EXACT_MATCH_BONUS : 0;
      const score = matched * MATCH_SCORE_PER_TOKEN + exactIdBonus - file.rank;
      const start = Math.max(0, i - SNIPPET_CONTEXT_BEFORE_LINES);
      const end = Math.min(lines.length, i + SNIPPET_CONTEXT_AFTER_LINES);
      hits.push({
        file: file.rel,
        rank: file.rank,
        line: i + 1,
        range: `${start + 1}..${end}`,
        heading,
        score,
        snippet: lines.slice(start, end).join("\n").trim(),
      });
    }
  }

  hits.sort((a, b) => b.score - a.score || a.rank - b.rank || a.line - b.line);
  const deduped = [];
  const seen = new Set();
  for (const h of hits) {
    const bucket = `${h.file}:${Math.floor(h.line / DEDUPE_BUCKET_LINE_WIDTH)}`;
    if (seen.has(bucket)) continue;
    seen.add(bucket);
    deduped.push(h);
    if (deduped.length >= limit) break;
  }
  return deduped;
}

if (isMainModule(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    let limit = DEFAULT_QUERY_LIMIT;
    let includeArchive = false;
    let asJson = false;
    let repoRoot = REPO_ROOT;
    const terms = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "--limit") {
        const raw = args[++i];
        const parsed = Number.parseInt(raw, 10);
        if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`Invalid --limit "${raw}".`);
        limit = parsed;
      } else if (a === "--archive") includeArchive = true;
      else if (a === "--json") asJson = true;
      else if (a === "--repo") {
        const raw = args[++i];
        if (!raw || raw.startsWith("-")) throw new Error("Missing value for --repo.");
        repoRoot = path.resolve(raw);
      } else if (a === "-h" || a === "--help") {
        console.log("Usage: node scripts/agent/query-reqs.mjs [--limit N] [--archive] [--json] [--repo <dir>] <query terms...>");
        process.exit(0);
      } else if (a.startsWith("-")) {
        throw new Error(`Unknown option "${a}". Run with --help for usage.`);
      } else {
        terms.push(a);
      }
    }
    const results = queryRequirements(terms, { repoRoot, limit, includeArchive });
    if (asJson) console.log(JSON.stringify(results, null, 2));
    else if (results.length === 0) console.log("No matching requirement rows or operator quotes found.");
    else {
      for (const r of results) {
        console.log(`[Rank ${r.rank}] ${r.file}:${r.line} (${r.range}) \u2014 ${r.heading}`);
        console.log(r.snippet.split("\n").map((l) => `  ${l}`).join("\n") + "\n");
      }
    }
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
