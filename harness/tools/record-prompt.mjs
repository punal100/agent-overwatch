#!/usr/bin/env node
// Harness-agnostic numbered /goal prompt (GP-NN) & verbatim operator prompt (P-NN) recorder with dynamic identity redaction and <15 KB auto-archiving.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig, detectOperatorIdentities, resolveRequirementsConfig } from "./harness-config.mjs";

// Prefer the shared fs/git safety module; fall back gracefully when an older installed
// scripts/agent copy does not yet ship it alongside this tool.
let fsSafety = null;
try {
  fsSafety = await import("./fs-git-safety.mjs");
} catch {
  fsSafety = null;
}

function fallbackValidateSafeRelativePath(relPath) {
  if (typeof relPath !== "string" || !relPath) return { ok: false, reason: "INVALID_PATH", value: null };
  if (relPath.includes("\0") || /[\x00-\x1f\x7f]/.test(relPath)) return { ok: false, reason: "CONTROL_CHAR", value: null };
  if (relPath.includes(":") || path.posix.isAbsolute(relPath) || path.win32.isAbsolute(relPath) || /^[\\/]/.test(relPath)) {
    return { ok: false, reason: "ABSOLUTE_PATH", value: null };
  }
  const normalized = relPath.replace(/\\/g, "/");
  for (const segment of normalized.split("/")) {
    if (!segment || segment === "." || segment === ".." || /[. ]$/.test(segment)) {
      return { ok: false, reason: "UNSAFE_SEGMENT", value: null };
    }
    const base = segment.split(".")[0].trimEnd().toUpperCase();
    if (/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(base)) {
      return { ok: false, reason: "RESERVED_DEVICE_NAME", value: null };
    }
  }
  return { ok: true, reason: null, value: normalized };
}

function fallbackWriteFileAtomicSync(targetPath, content, opts = {}) {
  const options = typeof opts === "string"
    ? { encoding: opts }
    : (opts && typeof opts === "object" ? opts : {});
  const target = path.resolve(targetPath);
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(target)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`);
  const writeOpts = { encoding: options.encoding === undefined ? "utf8" : options.encoding };
  if (options.mode !== undefined) writeOpts.mode = options.mode;
  let renamed = false;
  try {
    fs.writeFileSync(tmp, content, writeOpts);
    fs.renameSync(tmp, target);
    renamed = true;
    return target;
  } finally {
    if (!renamed) {
      try {
        fs.unlinkSync(tmp);
      } catch {}
    }
  }
}

const validateSafeRelativePath = typeof fsSafety?.validateSafeRelativePath === "function"
  ? fsSafety.validateSafeRelativePath
  : fallbackValidateSafeRelativePath;
const writeFileAtomicSync = typeof fsSafety?.writeFileAtomicSync === "function"
  ? fsSafety.writeFileAtomicSync
  : fallbackWriteFileAtomicSync;

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function posixDirname(relPath) {
  const norm = String(relPath || "").replace(/\\/g, "/");
  const idx = norm.lastIndexOf("/");
  return idx === -1 ? "" : norm.slice(0, idx);
}

function relativePosixLink(fromDirRel, toRel) {
  const from = String(fromDirRel || "").replace(/\\/g, "/") || ".";
  const to = String(toRel || "").replace(/\\/g, "/");
  const rel = path.posix.relative(from, to);
  return rel || path.posix.basename(to);
}

function archiveShardLinkPath(owRel, archRel, shardFileName) {
  const owDir = posixDirname(owRel);
  const rel = path.posix.relative(owDir || ".", archRel);
  return !rel || rel === "." ? shardFileName : `${rel}/${shardFileName}`;
}

function resolveSafeRepoRelative(repoRoot, relPath) {
  const verdict = validateSafeRelativePath(relPath);
  if (!verdict.ok) {
    throw new Error(`Unsafe relative path "${relPath}" (${verdict.reason}).`);
  }
  const root = path.resolve(repoRoot);
  const resolved = path.resolve(root, ...verdict.value.split("/"));
  const rel = path.relative(root, resolved);
  if (!rel || rel === ".." || rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || path.isAbsolute(rel)) {
    throw new Error(`Path "${relPath}" resolves outside repository root.`);
  }
  return resolved;
}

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

const AI_PACKET_SIGNALS = [
  { id: "envelope-from", re: /^\s*(?:from|role|actor|sender)\s*:\s*(?:ai|agent|assistant|supervisor|coordinator|orchestrator)\b/im },
  { id: "envelope-to", re: /^\s*(?:to|recipient|worker)\s*:\s*\S+/im },
  { id: "correlation", re: /^\s*(?:ack|acknowledge|ack_required|packet[_-]?id|correlation[_-]?id|trace[_-]?id)\s*:/im },
  { id: "status-line", re: /^\s*STATUS\s*:\s*(?:DONE|BLOCKED|PARTIAL|IN_PROGRESS|OK)\s*$/im },
  { id: "next-action", re: /^\s*(?:next[_-]?action|recommendation|verdict|confidence)\s*:/im },
  { id: "json-block", re: /^\s*```(?:json|yaml|yml)\s*$/m },
  { id: "packet-object", re: /^\s*\{\s*"(?:packet|type|role|status)"\s*:/m },
  { id: "supervisor-boilerplate", re: /\b(?:steering packet|handoff packet|supervisor directive|wakeup report)\b/i },
  { id: "schema-fields", re: /\b(?:context_data|packet_type|schema_version)\b\s*[:=]/i },
  { id: "background-result", re: /<\/?background-result\b/i },
  { id: "system-tag", re: /^\s*\[SYSTEM\]/im },
  { id: "role-directive", re: /^\s*You are (?:the|a) (?:single main )?(?:coordinator|supervisor|subagent)\b/im },
];

const SECTION_LABEL_RE = /^\s*(?:mission|rules|constraints|deliverables|acceptance criteria|verification|scope|budget rules)\s*:/gim;
const PACKET_SHAPE_RE = /^\s*(?:[A-Za-z_][A-Za-z0-9_.-]{0,40}\s*:|[{}[\]`#=~-]{1,}|<[^>]+>)/;

export function analyzePromptText(text) {
  const value = String(text || "");
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const signals = [];
  for (const rule of AI_PACKET_SIGNALS) {
    if (rule.re.test(value)) signals.push(rule.id);
  }
  const sectionLabels = (value.match(SECTION_LABEL_RE) || []).length;
  const shapedLines = lines.filter((line) => PACKET_SHAPE_RE.test(line)).length;
  const shapeRatio = lines.length === 0 ? 0 : shapedLines / lines.length;
  const shaped = shapeRatio >= 0.6 || sectionLabels >= 3;
  const strong = signals.includes("background-result") || signals.includes("system-tag");
  const score = signals.length;
  const aiPacket = (score >= 3 && shaped) || (score >= 2 && shaped && strong) || score >= 5;
  return {
    aiPacket,
    score,
    shaped,
    shapeRatio: Number(shapeRatio.toFixed(2)),
    sectionLabels,
    signals,
    totalLines: lines.length,
  };
}

export function nextPromptId(kind, repoRoot = REPO_ROOT, options = {}) {
  const reqCfg = options && options.requirements
    ? options.requirements
    : resolveRequirementsConfig(loadHarnessConfig(repoRoot));
  const archDir = resolveSafeRepoRelative(repoRoot, reqCfg.archiveDir);
  const owPath = resolveSafeRepoRelative(repoRoot, reqCfg.operatorWordsPath);
  const gpPath = resolveSafeRepoRelative(repoRoot, reqCfg.goalPromptsPath);
  const prefix = kind === "goal" ? "GP-" : "P";
  const re = kind === "goal" ? /^###\s+GP-(\d+)\b/gm : /^###\s+P(\d+)\b/gm;
  const files = [];
  if (kind === "goal") {
    if (fs.existsSync(gpPath)) files.push(gpPath);
  } else {
    if (fs.existsSync(owPath)) files.push(owPath);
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

function ensureArchiveShardRow(owContent, shardFileName, scopeLabel, authorityLabel, shardLinkPath = null) {
  const linkPath = shardLinkPath || `operator-words-archive/${shardFileName}`;
  if (owContent.includes(linkPath)) return owContent;
  const row = `| [\`${shardFileName}\`](${linkPath}) | ${scopeLabel} | ${authorityLabel} |`;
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

function rewriteAnchorLinks(repoRoot, oldSlug, shardFileName, reqCfg = null) {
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
  const effectiveReq = reqCfg || resolveRequirementsConfig(loadHarnessConfig(repoRoot));
  const owBaseName = path.posix.basename(String(effectiveReq.operatorWordsPath).replace(/\\/g, "/"));
  const owDir = posixDirname(effectiveReq.operatorWordsPath);
  const archiveRel = path.posix.relative(owDir || ".", String(effectiveReq.archiveDir).replace(/\\/g, "/"));
  const archivePrefix = !archiveRel || archiveRel === "." ? "" : `${archiveRel}/`;
  const target = `${owBaseName}#${oldSlug}`;
  const replacement = `${archivePrefix}${shardFileName}#${oldSlug}`;
  let updatedFiles = 0;
  for (const f of mdFiles) {
    const raw = fs.readFileSync(f, "utf8");
    if (!raw.includes(target)) continue;
    const rel = path.relative(repoRoot, f).replace(/\\/g, "/");
    if (!validateSafeRelativePath(rel).ok) continue;
    writeFileAtomicSync(f, raw.split(target).join(replacement), { encoding: "utf8" });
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
    if (!fence && /^###\s+(?:GP-\d+|P\d+)\b/.test(lines[i])) {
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

export function recordPrompt({ kind, text, title, date, repoRoot = REPO_ROOT, maxBytes, dryRun = false, allowAiPacket = false }) {
  if (kind !== "goal" && kind !== "operator") throw new Error(`Invalid --kind "${kind}". Expected "goal" or "operator".`);
  if (title && /[\r\n]/.test(String(title))) throw new Error("--title must not contain newlines.");
  if (date && !/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?( UTC)?$/.test(String(date))) {
    throw new Error('--date must look like "YYYY-MM-DD" or "YYYY-MM-DD HH:MM UTC".');
  }
  const cfg = loadHarnessConfig(repoRoot);
  const reqCfg = resolveRequirementsConfig(cfg);
  const owRel = reqCfg.operatorWordsPath;
  const archRel = reqCfg.archiveDir;
  const gpRel = reqCfg.goalPromptsPath;
  const effectiveMaxBytes = maxBytes ?? cfg.maxOperatorWordsBytes ?? 15360;
  if (!Number.isInteger(effectiveMaxBytes) || effectiveMaxBytes <= 0) {
    throw new Error(`Invalid maxBytes "${effectiveMaxBytes}".`);
  }
  const cleanText = sanitizePromptText(text, repoRoot);
  if (!cleanText) throw new Error("Prompt text is empty.");
  const packet = analyzePromptText(cleanText);
  if (kind !== "goal" && !allowAiPacket && packet.aiPacket) {
    return {
      status: "rejected_ai_packet",
      id: null,
      file: null,
      archived: 0,
      score: packet.score,
      signals: packet.signals,
      analysis: packet,
      message: "Refusing to record AI/supervisor packet boilerplate in operator-words.md. Record only verbatim human speech, or pass --allow-ai-packet after confirming it is human-authored.",
    };
  }

  const stamp = date || formatUtcTimestamp();
  const monthTag = stamp.slice(0, 7);
  const archDir = resolveSafeRepoRelative(repoRoot, archRel);
  const owPath = resolveSafeRepoRelative(repoRoot, owRel);
  const gpPath = resolveSafeRepoRelative(repoRoot, gpRel);
  if (!dryRun) fs.mkdirSync(archDir, { recursive: true });

  const entryTitle = (title && title.trim()) || defaultTitle(cleanText);
  const id = nextPromptId(kind, repoRoot, { requirements: reqCfg });
  const fence = chooseFence(cleanText);
  const entry = `### ${id} (${stamp}) \u2014 ${entryTitle}\n\n${fence}text\n${cleanText}\n${fence}\n`;

  if (kind === "goal") {
    const owLink = relativePosixLink(posixDirname(gpRel), owRel);
    const header = [
      "# Recorded `/goal` prompts (numbered provenance archive)",
      "",
      `> **Provenance notice:** Numbered \`/goal\` prompts recorded via \`scripts/agent/record-prompt.mjs --kind goal\`. These track session-level objectives and completion gates separately from Rank-1 verbatim human speech in [\`${owLink}\`](${owLink}).`,
      "",
    ].join("\n");
    const existing = fs.existsSync(gpPath) ? fs.readFileSync(gpPath, "utf8").replace(/\r\n/g, "\n") : header;
    if (extractFencedBlocks(existing).includes(normalizeForDupCheck(cleanText))) {
      return { status: "duplicate", id: null, file: gpRel, archived: 0 };
    }
    const nextGp = `${existing.trimEnd()}\n\n${entry}`;
    if (!dryRun) {
      writeFileAtomicSync(gpPath, nextGp, { encoding: "utf8" });
      if (fs.existsSync(owPath)) {
        const owRaw = fs.readFileSync(owPath, "utf8");
        const goalFileName = path.posix.basename(gpRel);
        const goalRowLink = archiveShardLinkPath(owRel, archRel, goalFileName);
        const owLinked = ensureArchiveShardRow(owRaw, goalFileName, "Numbered `/goal` prompts (`GP-NN`)", "Goal provenance", goalRowLink);
        if (owLinked !== owRaw) writeFileAtomicSync(owPath, owLinked, { encoding: "utf8" });
      }
    }
    return { status: "recorded", id, file: gpRel, bytes: Buffer.byteLength(nextGp, "utf8"), archived: 0 };
  }

  if (!fs.existsSync(owPath)) throw new Error(`Missing active operator words file: ${owPath}`);
  let owContent = fs.readFileSync(owPath, "utf8").replace(/\r\n/g, "\n");
  if (extractFencedBlocks(owContent).includes(normalizeForDupCheck(cleanText))) {
    return { status: "duplicate", id: null, file: owRel, archived: 0 };
  }

  const shardFileName = `archived-operator-prompts-${monthTag}.md`;
  const shardRel = `${archRel}/${shardFileName}`;
  const shardLink = archiveShardLinkPath(owRel, archRel, shardFileName);
  const shardPath = resolveSafeRepoRelative(repoRoot, shardRel);
  const archivedBlocks = [];
  const hysteresisBytes = Number.isFinite(Number(cfg.archiveHysteresisBytes)) && Number(cfg.archiveHysteresisBytes) > 0
    ? Math.min(Number(cfg.archiveHysteresisBytes), effectiveMaxBytes)
    : Math.floor(effectiveMaxBytes * 0.98);
  const watermarkBytes = Number.isFinite(Number(cfg.archiveWatermarkBytes)) && Number(cfg.archiveWatermarkBytes) > 0
    ? Math.min(Number(cfg.archiveWatermarkBytes), hysteresisBytes)
    : Math.floor(effectiveMaxBytes * 0.71);
  let candidate = `${owContent.trimEnd()}\n\n${entry}`;
  while (Buffer.byteLength(candidate, "utf8") > hysteresisBytes) {
    const popped = popOldestOperatorEntry(owContent);
    if (!popped) break;
    owContent = cleanEmptyH2Sections(popped.updated);
    owContent = ensureArchiveShardRow(owContent, shardFileName, `Auto-archived verbatim operator prompts (${monthTag})`, "Historical verbatim", shardLink);
    archivedBlocks.push(popped);
    candidate = `${owContent.trimEnd()}\n\n${entry}`;
    if (Buffer.byteLength(candidate, "utf8") <= watermarkBytes) break;
  }

  if (Buffer.byteLength(candidate, "utf8") > effectiveMaxBytes) {
    return {
      status: "over_ceiling",
      id: null,
      file: owRel,
      bytes: Buffer.byteLength(candidate, "utf8"),
      archived: archivedBlocks.length,
      message: `Entry is still ${Buffer.byteLength(candidate, "utf8")} bytes after draining to the watermark; split the directive and retry. Nothing was written.`,
    };
  }

  if (!dryRun) {
    if (archivedBlocks.length > 0) {
      const owFromArchive = relativePosixLink(archRel, owRel);
      const shardHeader = `# Archived verbatim operator prompts \u2014 ${monthTag}\n\n> Auto-archived from [\`${owFromArchive}\`](${owFromArchive}) to keep the active file compact (\`< 15 KB\`).\n`;
      const existingShard = fs.existsSync(shardPath) ? fs.readFileSync(shardPath, "utf8").replace(/\r\n/g, "\n") : shardHeader;
      writeFileAtomicSync(shardPath, `${existingShard.trimEnd()}\n\n${archivedBlocks.map((b) => b.block).join("\n\n")}\n`, { encoding: "utf8" });
      for (const b of archivedBlocks) rewriteAnchorLinks(repoRoot, b.slug, shardFileName, reqCfg);
    }
    writeFileAtomicSync(owPath, candidate, { encoding: "utf8" });
  }

  return {
    status: "recorded",
    id,
    file: owRel,
    bytes: Buffer.byteLength(candidate, "utf8"),
    archived: archivedBlocks.length,
    shard: archivedBlocks.length > 0 ? shardRel : null,
  };
}

function requireVal(argv, idx, flag) {
  const v = argv[idx + 1];
  if (v === undefined || v.startsWith("-")) throw new Error(`Missing value for ${flag}.`);
  return v;
}

function parseCliArgs(argv) {
  const opts = { kind: null, title: null, date: null, text: null, file: null, repo: REPO_ROOT, dryRun: false, allowAiPacket: false };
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
    else if (a === "--allow-ai-packet") opts.allowAiPacket = true;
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
    const result = recordPrompt({ kind: opts.kind, text, title: opts.title, date: opts.date, repoRoot: opts.repo, maxBytes: opts.maxBytes, dryRun: opts.dryRun, allowAiPacket: opts.allowAiPacket });
    console.log(JSON.stringify(result));
    if (result && result.status === "rejected_ai_packet") process.exitCode = 2;
    else if (result && result.status === "over_ceiling") process.exitCode = 3;
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
