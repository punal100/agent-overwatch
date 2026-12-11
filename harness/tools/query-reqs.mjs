#!/usr/bin/env node
// Harness-agnostic ranked requirement & verbatim operator-words lookup.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig } from "./harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function collectIndexedFiles(repoRoot, includeArchive = false) {
  const cfg = loadHarnessConfig(repoRoot);
  const ordered = [];
  const seen = new Set();
  const pushIf = (rel, rank) => {
    const norm = rel.replace(/\\/g, "/");
    if (seen.has(norm)) return;
    const full = path.join(repoRoot, norm);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      seen.add(norm);
      ordered.push({ rel: norm, full, rank });
    }
  };

  pushIf("docs/reference/requirements/operator-words.md", 1);
  const reqDir = path.join(repoRoot, "docs/reference/requirements");
  if (fs.existsSync(reqDir)) {
    for (const e of fs.readdirSync(reqDir, { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith(".md") && e.name !== "operator-words.md") {
        pushIf(`docs/reference/requirements/${e.name}`, 2);
      }
    }
  }
  for (const specRel of cfg.extraSpecDocs || []) pushIf(specRel, 3);
  const refDir = path.join(repoRoot, "docs/reference");
  if (fs.existsSync(refDir)) {
    for (const e of fs.readdirSync(refDir, { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith(".md")) pushIf(`docs/reference/${e.name}`, 3);
    }
  }
  pushIf("docs/progress/GOAL.md", 4);
  pushIf("docs/progress/TODO.md", 4);
  pushIf("_handoff/HANDOFF.md", 4);
  pushIf("AGENTS.md", 5);
  pushIf("CLAUDE.md", 5);

  if (includeArchive) {
    const archDir = path.join(reqDir, "operator-words-archive");
    if (fs.existsSync(archDir)) {
      for (const e of fs.readdirSync(archDir, { withFileTypes: true })) {
        if (e.isFile() && e.name.endsWith(".md")) {
          pushIf(`docs/reference/requirements/operator-words-archive/${e.name}`, 6);
        }
      }
    }
  }
  return ordered;
}

export function queryRequirements(terms, { repoRoot = REPO_ROOT, limit = 12, includeArchive = false } = {}) {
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
      ) ? 2 : 0;
      const score = matched * 10 + exactIdBonus - file.rank;
      const start = Math.max(0, i - 1);
      const end = Math.min(lines.length, i + 3);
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
    const bucket = `${h.file}:${Math.floor(h.line / 4)}`;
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
    let limit = 12;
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
