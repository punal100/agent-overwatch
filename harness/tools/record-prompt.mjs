#!/usr/bin/env node
// Harness-agnostic numbered /goal prompt (GP-NN) & verbatim operator prompt (P-NN) recorder with dynamic identity redaction and <15 KB auto-archiving.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig, detectOperatorIdentities } from "./harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function gfmSlug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[`*~]/g, "")
    .replace(/[^\p{L}\p{N}_\s-]/gu, "")
    .replace(/\s/g, "-");
}

export function sanitizePromptText(rawText, repoRoot = REPO_ROOT) {
  let text = String(rawText || "").replace(/\r\n/g, "\n").trim();
  const escapedRoot = repoRoot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (repoRoot && repoRoot.length > 3) {
    text = text.replace(new RegExp(escapedRoot, "gi"), "<repo>");
    const posixRoot = repoRoot.replace(/\\/g, "/").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(posixRoot, "gi"), "<repo>");
  }
  text = text
    .replace(/[A-Za-z]:\\Users\\[^\\\s`"'<>|]+/g, "<user-home>")
    .replace(/\/(?:Users|home)\/[^/\s`"'<>|]+/g, "<user-home>");
  for (const idRe of detectOperatorIdentities(repoRoot)) {
    idRe.lastIndex = 0;
    text = text.replace(idRe, "<operator>");
  }
  return text;
}

function formatUtcTimestamp(dateObj = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${dateObj.getUTCFullYear()}-${pad(dateObj.getUTCMonth() + 1)}-${pad(dateObj.getUTCDate())} ${pad(dateObj.getUTCHours())}:${pad(dateObj.getUTCMinutes())} UTC`;
}

function defaultTitle(text) {
  const firstLine = text.split("\n").map((l) => l.trim()).find(Boolean) || "Recorded prompt";
  const cleaned = firstLine.replace(/^\/goal\s+/i, "").replace(/[`#]/g, "").trim();
  return cleaned.length > 72 ? `${cleaned.slice(0, 69).trimEnd()}...` : cleaned;
}

function normalizeForDupCheck(text) {
  return text.replace(/\s+/g, " ").trim();
}

function chooseFence(text) {
  let maxTicks = 2;
  const matches = text.match(/`{3,}/g);
  if (matches) {
    for (const m of matches) {
      if (m.length > maxTicks) maxTicks = m.length;
    }
  }
  return "`".repeat(Math.max(3, maxTicks + 1));
}

function extractFencedBlocks(markdown) {
  const blocks = [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let fence = null;
  let buf = [];
  for (const line of lines) {
    if (!fence) {
      const m = line.match(/^(`{3,})text\s*$/);
      if (m) {
        fence = m[1];
        buf = [];
      }
    } else if (line.trim() === fence) {
      blocks.push(normalizeForDupCheck(buf.join("\n")));
      fence = null;
      buf = [];
    } else {
      buf.push(line);
    }
  }
  return blocks;
}

export function nextPromptId(kind, repoRoot = REPO_ROOT) {
  const reqDir = path.join(repoRoot, "docs", "reference", "requirements");
  const archDir = path.join(reqDir, "operator-words-archive");
  const prefix = kind === "goal" ? "GP-" : "P";
  const re = kind === "goal" ? /^###\s+GP-(\d+)\b/gm : /^###\s+P(\d+)\b/gm;
  const files = [];
  if (kind === "goal") {
    const gp = path.join(archDir, "goal-prompts.md");
    if (fs.existsSync(gp)) files.push(gp);
  } else {
    const ow = path.join(reqDir, "operator-words.md");
    if (fs.existsSync(ow)) files.push(ow);
    if (fs.existsSync(archDir)) {
      for (const e of fs.readdirSync(archDir)) if (e.endsWith(".md")) files.push(path.join(archDir, e));
    }
  }
  let maxNum = 0;
  for (const f of files) {
    const content = fs.readFileSync(f, "utf8");
    let m;
    while ((m = re.exec(content)) !== null) {
      const n = Number.parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(2, "0")}`;
}

function ensureArchiveShardRow(owContent, shardFileName, scopeLabel, authorityLabel) {
  if (owContent.includes(`operator-words-archive/${shardFileName}`)) return owContent;
  const row = `| [\`${shardFileName}\`](operator-words-archive/${shardFileName}) | ${scopeLabel} | ${authorityLabel} |`;
  const lines = owContent.split(/\r?\n/);
  let insertAt = -1;
  let inTable = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s+Archive shards\b/i.test(lines[i])) inTable = true;
    else if (inTable && lines[i].startsWith("|")) insertAt = i;
    else if (inTable && insertAt !== -1 && !lines[i].startsWith("|")) break;
  }
  if (insertAt === -1) return owContent;
  lines.splice(insertAt + 1, 0, row);
  return lines.join("\n");
}

function rewriteAnchorLinks(repoRoot, oldSlug, shardFileName) {
  const mdFiles = [];
  for (const rootDoc of ["AGENTS.md", "CLAUDE.md", "README.md", "ARCHITECTURE.md"]) {
    const p = path.join(repoRoot, rootDoc);
    if (fs.existsSync(p)) mdFiles.push(p);
  }
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "archive") continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile() && e.name.endsWith(".md")) mdFiles.push(full);
    }
  }
  walk(path.join(repoRoot, "docs"));
  const target = `operator-words.md#${oldSlug}`;
  const replacement = `operator-words-archive/${shardFileName}#${oldSlug}`;
  let updatedFiles = 0;
  for (const f of mdFiles) {
    const raw = fs.readFileSync(f, "utf8");
    if (!raw.includes(target)) continue;
    fs.writeFileSync(f, raw.split(target).join(replacement), "utf8");
    updatedFiles++;
  }
  return updatedFiles;
}

function popOldestOperatorEntry(owContent) {
  const lines = owContent.replace(/\r\n/g, "\n").split("\n");
  let afterHr = lines.findIndex((l) => l.trim() === "---");
  let searchLine = afterHr === -1 ? 0 : afterHr + 1;

  let startLine = -1;
  let fence = null;
  for (let i = searchLine; i < lines.length; i++) {
    const fm = lines[i].match(/^(`{3,})/);
    if (fm) {
      if (!fence) fence = fm[1];
      else if (lines[i].trim() === fence) fence = null;
      continue;
    }
    if (!fence && /^###\s+/.test(lines[i])) {
      startLine = i;
      break;
    }
  }
  if (startLine === -1) return null;

  let endLine = lines.length;
  fence = null;
  for (let i = startLine + 1; i < lines.length; i++) {
    const fm = lines[i].match(/^(`{3,})/);
    if (fm) {
      if (!fence) fence = fm[1];
      else if (lines[i].trim() === fence) fence = null;
      continue;
    }
    if (!fence && (/^##\s+/.test(lines[i]) || /^###\s+/.test(lines[i]) || lines[i].trim() === "---")) {
      endLine = i;
      break;
    }
  }

  const block = lines.slice(startLine, endLine).join("\n").trim();
  const headingLine = lines[startLine].replace(/^###\s+/, "").trim();
  const before = lines.slice(0, startLine).join("\n").replace(/\n{3,}$/, "\n\n");
  const after = lines.slice(endLine).join("\n").replace(/^\n+/, "");
  const updated = after ? `${before.trimEnd()}\n\n${after}` : `${before.trimEnd()}\n`;
  return { block, headingLine, slug: gfmSlug(headingLine), updated };
}

function cleanEmptyH2Sections(owContent) {
  return owContent.replace(/^##\s+[^\n]+\n+(?=(?:---\n+)?##\s+)/gm, "");
}

export function recordPrompt({ kind, text, title, date, repoRoot = REPO_ROOT, maxBytes, dryRun = false }) {
  if (kind !== "goal" && kind !== "operator") throw new Error(`Invalid --kind "${kind}". Expected "goal" or "operator".`);
  const cfg = loadHarnessConfig(repoRoot);
  const effectiveMaxBytes = maxBytes ?? cfg.maxOperatorWordsBytes ?? 14800;
  if (!Number.isInteger(effectiveMaxBytes) || effectiveMaxBytes <= 0) {
    throw new Error(`Invalid maxBytes "${effectiveMaxBytes}".`);
  }
  const cleanText = sanitizePromptText(text, repoRoot);
  if (!cleanText) throw new Error("Prompt text is empty.");

  const stamp = date || formatUtcTimestamp();
  const monthTag = stamp.slice(0, 7);
  const reqDir = path.join(repoRoot, "docs", "reference", "requirements");
  const archDir = path.join(reqDir, "operator-words-archive");
  const owPath = path.join(reqDir, "operator-words.md");
  const gpPath = path.join(archDir, "goal-prompts.md");
  if (!dryRun) fs.mkdirSync(archDir, { recursive: true });

  const entryTitle = (title && title.trim()) || defaultTitle(cleanText);
  const id = nextPromptId(kind, repoRoot);
  const fence = chooseFence(cleanText);
  const entry = `### ${id} (${stamp}) \u2014 ${entryTitle}\n\n${fence}text\n${cleanText}\n${fence}\n`;

  if (kind === "goal") {
    const header = [
      "# Recorded `/goal` prompts (numbered provenance archive)",
      "",
      "> **Provenance notice:** Numbered `/goal` prompts recorded via `scripts/agent/record-prompt.mjs --kind goal`. These track session-level objectives and completion gates separately from Rank-1 verbatim human speech in [`../operator-words.md`](../operator-words.md).",
      "",
    ].join("\n");
    const existing = fs.existsSync(gpPath) ? fs.readFileSync(gpPath, "utf8").replace(/\r\n/g, "\n") : header;
    if (extractFencedBlocks(existing).includes(normalizeForDupCheck(cleanText))) {
      return { status: "duplicate", id: null, file: path.relative(repoRoot, gpPath).replace(/\\/g, "/"), archived: 0 };
    }
    const nextGp = `${existing.trimEnd()}\n\n${entry}`;
    if (!dryRun) {
      fs.writeFileSync(gpPath, nextGp, "utf8");
      if (fs.existsSync(owPath)) {
        const owRaw = fs.readFileSync(owPath, "utf8");
        const owLinked = ensureArchiveShardRow(owRaw, "goal-prompts.md", "Numbered `/goal` prompts (`GP-NN`)", "Goal provenance");
        if (owLinked !== owRaw) fs.writeFileSync(owPath, owLinked, "utf8");
      }
    }
    return { status: "recorded", id, file: path.relative(repoRoot, gpPath).replace(/\\/g, "/"), bytes: Buffer.byteLength(nextGp, "utf8"), archived: 0 };
  }

  if (!fs.existsSync(owPath)) throw new Error(`Missing active operator words file: ${owPath}`);
  let owContent = fs.readFileSync(owPath, "utf8").replace(/\r\n/g, "\n");
  if (extractFencedBlocks(owContent).includes(normalizeForDupCheck(cleanText))) {
    return { status: "duplicate", id: null, file: "docs/reference/requirements/operator-words.md", archived: 0 };
  }

  const shardFileName = `archived-operator-prompts-${monthTag}.md`;
  const shardPath = path.join(archDir, shardFileName);
  const archivedBlocks = [];
  let candidate = `${owContent.trimEnd()}\n\n${entry}`;
  while (Buffer.byteLength(candidate, "utf8") > effectiveMaxBytes) {
    const popped = popOldestOperatorEntry(owContent);
    if (!popped) break;
    owContent = cleanEmptyH2Sections(popped.updated);
    owContent = ensureArchiveShardRow(owContent, shardFileName, `Auto-archived verbatim operator prompts (${monthTag})`, "Historical verbatim");
    archivedBlocks.push(popped);
    candidate = `${owContent.trimEnd()}\n\n${entry}`;
  }

  if (!dryRun) {
    if (archivedBlocks.length > 0) {
      const shardHeader = `# Archived verbatim operator prompts \u2014 ${monthTag}\n\n> Auto-archived from [\`../operator-words.md\`](../operator-words.md) to keep the active file compact (\`< 15 KB\`).\n`;
      const existingShard = fs.existsSync(shardPath) ? fs.readFileSync(shardPath, "utf8").replace(/\r\n/g, "\n") : shardHeader;
      fs.writeFileSync(shardPath, `${existingShard.trimEnd()}\n\n${archivedBlocks.map((b) => b.block).join("\n\n")}\n`, "utf8");
      for (const b of archivedBlocks) rewriteAnchorLinks(repoRoot, b.slug, shardFileName);
    }
    fs.writeFileSync(owPath, candidate, "utf8");
  }

  return {
    status: "recorded",
    id,
    file: "docs/reference/requirements/operator-words.md",
    bytes: Buffer.byteLength(candidate, "utf8"),
    archived: archivedBlocks.length,
    shard: archivedBlocks.length > 0 ? `docs/reference/requirements/operator-words-archive/${shardFileName}` : null,
  };
}

function requireVal(argv, idx, flag) {
  const v = argv[idx + 1];
  if (v === undefined || v.startsWith("-")) throw new Error(`Missing value for ${flag}.`);
  return v;
}

function parseCliArgs(argv) {
  const opts = { kind: null, title: null, date: null, text: null, file: null, repo: REPO_ROOT, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--kind") opts.kind = requireVal(argv, i++, "--kind");
    else if (a === "--title") opts.title = requireVal(argv, i++, "--title");
    else if (a === "--date") opts.date = requireVal(argv, i++, "--date");
    else if (a === "--text") opts.text = requireVal(argv, i++, "--text");
    else if (a === "--file") opts.file = requireVal(argv, i++, "--file");
    else if (a === "--repo") opts.repo = path.resolve(requireVal(argv, i++, "--repo"));
    else if (a === "--max-bytes") {
      const raw = requireVal(argv, i++, "--max-bytes");
      const n = Number.parseInt(raw, 10);
      if (!Number.isInteger(n) || n <= 0) throw new Error(`Invalid --max-bytes "${raw}".`);
      opts.maxBytes = n;
    } else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "-h" || a === "--help") {
      opts.help = true;
    } else {
      throw new Error(`Unknown option "${a}". Run with --help for usage.`);
    }
  }
  return opts;
}

if (isMainModule(import.meta.url)) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      console.log("Usage: node scripts/agent/record-prompt.mjs --kind <goal|operator> [--title <t>] [--date <UTC>] [--max-bytes <N>] [--repo <dir>] (--text <str> | --file <path> | stdin) [--dry-run]");
      process.exit(0);
    }
    let text = opts.text;
    if (!text && opts.file) text = fs.readFileSync(path.resolve(opts.file), "utf8");
    if (!text && !process.stdin.isTTY) text = fs.readFileSync(0, "utf8");
    console.log(JSON.stringify(recordPrompt({ kind: opts.kind, text, title: opts.title, date: opts.date, repoRoot: opts.repo, maxBytes: opts.maxBytes, dryRun: opts.dryRun })));
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
