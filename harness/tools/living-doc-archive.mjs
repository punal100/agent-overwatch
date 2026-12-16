#!/usr/bin/env node
// Harness-agnostic living-doc auto-archiver for TODO.md / GOAL.md / progress logs.
// Dry-run by default; completed sections and checked checklist items are moved into
// docs/progress/archive/<stem>-YYYY-MM.md with hysteresis watermark draining and atomic writes.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule } from "./harness-config.mjs";
import { writeFileAtomicSync, validateSafeRelativePath } from "./fs-git-safety.mjs";

export const DEFAULT_LIVING_DOC_MAX_BYTES = 15360;
export const DEFAULT_LIVING_DOC_WATERMARK_BYTES = 10752;
export const DEFAULT_LIVING_ARCHIVE_DIR = "docs/progress/archive";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const COMPLETED_SECTION_RE = /^(#{2,3})\s+(?:completed|done|shipped|closed)\b/i;
const HEADING_RE = /^(#{1,6})\s+/;
const COMPLETED_ITEM_RE = /^(\s*)[-*]\s+\[[xX]\]\s+/;
const OPEN_ITEM_RE = /^\s*[-*]\s+\[ \]\s+/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;

export const ARCHIVE_HELP = [
  "Usage: agent-overwatch archive --repo <dir> --file <path> [--dry-run | --apply]",
  "       node scripts/agent/overwatch.mjs archive --repo . --file TODO.md [--dry-run | --apply] [--max-bytes N] [--watermark-bytes N] [--archive-dir <dir>] [--date YYYY-MM-DD] [--json]",
  "",
  "Archives completed sections (## Completed|Done|Shipped|Closed) and checked checklist items",
  "(- [x] / * [x] plus indented sub-bullets) from a living progress doc into a monthly shard",
  "under docs/progress/archive/<stem>-YYYY-MM.md, leaving open items untouched.",
  "",
  "Behavior:",
  "  - Dry run by default: nothing is written unless --apply is passed.",
  "  - Hysteresis: triggered above max bytes (default 15360) and drains oldest completed",
  "    blocks until the active file is at or below the watermark (default 10752) or all",
  "    completed blocks are archived.",
  "  - The active file gains a crisp '## Archive' pointer referencing the archive shard.",
  "  - Both archive shard and active file are written atomically; if the archive write",
  "    fails the active file is left untouched.",
  "  - Open items (- [ ]) and active headings are never removed.",
  "",
  "Options:",
  "  --file <path>            Living doc to archive (repo-relative; required).",
  "  --dry-run                Preview the archive plan without writing (default).",
  "  --apply                  Write the archive shard and updated active file.",
  "  --max-bytes <n>          Max living-doc byte cap (default: 15360).",
  "  --watermark-bytes <n>    Target byte size after draining (default: 10752).",
  "  --archive-dir <dir>      Archive shard directory (default: docs/progress/archive).",
  "  --date <YYYY-MM-DD>      Deterministic date/month for the archive shard name.",
  "  --redact-paths           Replace local repo paths with <repo> in output and error messages.",
  "  --json                   Emit machine-readable JSON output.",
  "  --repo <dir>             Repository root (default: current directory).",
  "  --help | -h              Show this help.",
  "",
  "Exit codes:",
  "  0  Plan or archive succeeded (including advisory warnings).",
  "  1  Invalid arguments, missing file, unsafe path, or write failure.",
  "",
  "Examples:",
  "  agent-overwatch archive --repo . --file TODO.md",
  "  agent-overwatch archive --repo . --file TODO.md --apply --json",
  "  node scripts/agent/overwatch.mjs archive --repo . --file docs/progress/TODO.md --apply",
].join("\n");

function archiveError(code, message) {
  const err = new Error(message);
  err.name = "LivingDocArchiveError";
  err.code = code;
  return err;
}

function isAbsoluteAny(value) {
  return path.isAbsolute(value) || path.win32.isAbsolute(value) || /^[A-Za-z]:/.test(value);
}

function resolveInsideRepo(repoRoot, rawPath, label) {
  const root = path.resolve(repoRoot);
  const value = typeof rawPath === "string" ? rawPath.trim() : "";
  if (!value) throw archiveError("ARCHIVE_INVALID_ARGS", `Missing required ${label}.`);
  if (value.includes("\0")) throw archiveError("ARCHIVE_UNSAFE_PATH", `${label} contains a NUL byte.`);
  let resolved;
  if (isAbsoluteAny(value)) {
    resolved = path.resolve(value);
  } else {
    const normalized = value.replace(/\\/g, "/");
    const verdict = validateSafeRelativePath(normalized);
    if (!verdict.ok) {
      throw archiveError("ARCHIVE_UNSAFE_PATH", `${label} must be a safe repo-relative path (${verdict.reason}).`);
    }
    resolved = path.resolve(root, ...verdict.value.split("/"));
  }
  const rel = path.relative(root, resolved);
  if (!rel || rel === ".." || rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || path.isAbsolute(rel)) {
    throw archiveError("ARCHIVE_UNSAFE_PATH", `${label} resolves outside the repository root.`);
  }
  return { root, abs: resolved, rel: rel.replace(/\\/g, "/") };
}

function isInsideRootPath(root, target) {
  const rel = path.relative(root, target);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !rel.startsWith("../") && !path.isAbsolute(rel));
}

function assertArchiveDirSafe(repoRoot, archiveDirInfo, rootReal) {
  const segments = archiveDirInfo.rel.split("/").filter(Boolean);
  let current = repoRoot;
  const traversed = [];
  for (const segment of segments) {
    current = path.join(current, segment);
    traversed.push(segment);
    const label = traversed.join("/");
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (err) {
      if (err && err.code === "ENOENT") return;
      throw archiveError("ARCHIVE_UNSAFE_PATH", `Unable to verify --archive-dir segment ${label}: ${err && err.message ? err.message : String(err)}`);
    }
    if (stat.isSymbolicLink()) {
      throw archiveError("ARCHIVE_UNSAFE_PATH", `--archive-dir must not traverse a symbolic link or junction: ${label}`);
    }
    if (!stat.isDirectory()) {
      throw archiveError("ARCHIVE_UNSAFE_PATH", `--archive-dir path segment must be a directory: ${label}`);
    }
  }
  let realDir;
  try {
    realDir = fs.realpathSync(archiveDirInfo.abs);
  } catch (err) {
    if (err && err.code === "ENOENT") return;
    throw archiveError("ARCHIVE_UNSAFE_PATH", `Unable to resolve --archive-dir: ${err && err.message ? err.message : String(err)}`);
  }
  if (!isInsideRootPath(rootReal, realDir)) {
    throw archiveError("ARCHIVE_UNSAFE_PATH", `--archive-dir resolves outside the repository root: ${archiveDirInfo.rel}`);
  }
}

function normalizeMonthTag(dateInput) {
  if (dateInput instanceof Date) {
    if (Number.isNaN(dateInput.getTime())) throw archiveError("ARCHIVE_INVALID_DATE", "date must be a valid Date.");
    const year = dateInput.getUTCFullYear();
    const month = String(dateInput.getUTCMonth() + 1).padStart(2, "0");
    return `${year}-${month}`;
  }
  if (typeof dateInput === "string" && dateInput.trim().length > 0) {
    const trimmed = dateInput.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})(?:-\d{2})?/);
    if (match) {
      const month = Number.parseInt(match[2], 10);
      if (month >= 1 && month <= 12) return `${match[1]}-${match[2]}`;
      throw archiveError("ARCHIVE_INVALID_DATE", `Invalid date "${trimmed}".`);
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, "0")}`;
    }
    throw archiveError("ARCHIVE_INVALID_DATE", `Invalid date "${trimmed}". Expected YYYY-MM-DD.`);
  }
  if (dateInput === undefined || dateInput === null) {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  throw archiveError("ARCHIVE_INVALID_DATE", "date must be a Date or YYYY-MM-DD string.");
}

function normalizePositiveInteger(raw, fallback, label) {
  if (raw === undefined || raw === null) return fallback;
  if (!Number.isInteger(raw) || raw < 1) {
    throw archiveError("ARCHIVE_INVALID_ARGS", `${label} must be a positive integer.`);
  }
  return raw;
}

function indentWidth(line) {
  let width = 0;
  for (const ch of line) {
    if (ch === " ") width += 1;
    else if (ch === "\t") width += 4;
    else break;
  }
  return width;
}

function walkFenceState(line, current) {
  const match = line.match(FENCE_RE);
  if (!match) return { fence: current, isFenceLine: false };
  const marker = match[1];
  if (!current) return { fence: { ch: marker[0], len: marker.length }, isFenceLine: true };
  if (current.ch === marker[0] && marker.length >= current.len && line.trim() === marker) {
    return { fence: null, isFenceLine: true };
  }
  return { fence: current, isFenceLine: true };
}

function parseArchivableBlocks(lines) {
  const covered = new Set();
  const blocks = [];
  const fenceStates = new Array(lines.length);
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const step = walkFenceState(lines[i], fence);
    fence = step.fence;
    fenceStates[i] = { fence, isFenceLine: step.isFenceLine };
  }

  const isFencedAt = (index) => {
    // A line inside a fenced block (not the delimiter itself) cannot start/stop blocks.
    const state = fenceStates[index];
    if (!state) return false;
    if (state.isFenceLine) return true;
    if (index > 0 && fenceStates[index - 1] && fenceStates[index - 1].fence) return true;
    return false;
  };

  // 1. Completed sections (## Completed|Done|Shipped|Closed ...).
  for (let i = 0; i < lines.length; i++) {
    if (isFencedAt(i)) continue;
    const sectionMatch = lines[i].match(COMPLETED_SECTION_RE);
    if (!sectionMatch) continue;
    const level = sectionMatch[1].length;
    let end = lines.length;
    for (let j = i + 1; j < lines.length; j++) {
      if (isFencedAt(j)) continue;
      const heading = lines[j].match(HEADING_RE);
      if (!heading) continue;
      if (heading[1].length <= level) {
        end = j;
        break;
      }
    }
    let hasOpenItem = false;
    for (let j = i + 1; j < end; j++) {
      if (!isFencedAt(j) && OPEN_ITEM_RE.test(lines[j])) {
        hasOpenItem = true;
        break;
      }
    }
    if (hasOpenItem) continue;
    let blockEnd = end;
    while (blockEnd > i + 1 && lines[blockEnd - 1].trim() === "") blockEnd -= 1;
    const blockText = lines.slice(i, blockEnd).join("\n").trimEnd();
    if (!blockText) continue;
    blocks.push({ start: i, end: blockEnd, kind: "section", text: blockText });
    for (let j = i; j < blockEnd; j++) covered.add(j);
    i = Math.max(i, blockEnd - 1);
  }

  // Precompute lines nested under an open checklist item (- [ ] / * [ ]) using an
  // indentation stack so completed descendants are never detached from open parents.
  const nestedUnderOpenItem = new Array(lines.length).fill(false);
  const openIndentStack = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === "" || isFencedAt(i)) continue;
    const width = indentWidth(lines[i]);
    while (openIndentStack.length > 0 && openIndentStack[openIndentStack.length - 1] >= width) {
      openIndentStack.pop();
    }
    if (openIndentStack.length > 0) nestedUnderOpenItem[i] = true;
    if (OPEN_ITEM_RE.test(lines[i])) openIndentStack.push(width);
  }

  // 2. Completed checklist items (- [x] / * [x]) plus indented sub-bullets.
  for (let i = 0; i < lines.length; i++) {
    if (covered.has(i) || isFencedAt(i)) continue;
    const itemMatch = lines[i].match(COMPLETED_ITEM_RE);
    if (!itemMatch) continue;
    if (nestedUnderOpenItem[i]) continue;
    const baseIndent = indentWidth(itemMatch[1]);
    let end = i + 1;
    while (end < lines.length) {
      if (covered.has(end) || isFencedAt(end)) break;
      const line = lines[end];
      if (line.trim() === "") {
        // Allow a blank line only when an indented continuation follows it.
        let lookahead = end + 1;
        while (lookahead < lines.length && lines[lookahead].trim() === "") lookahead += 1;
        if (lookahead < lines.length && indentWidth(lines[lookahead]) > baseIndent && !covered.has(lookahead) && !isFencedAt(lookahead)) {
          end = lookahead;
          continue;
        }
        break;
      }
      if (indentWidth(line) > baseIndent) {
        end += 1;
        continue;
      }
      break;
    }
    let blockEnd = end;
    while (blockEnd > i + 1 && lines[blockEnd - 1].trim() === "") blockEnd -= 1;
    let hasOpenSubtask = false;
    for (let j = i + 1; j < blockEnd; j++) {
      if (!isFencedAt(j) && OPEN_ITEM_RE.test(lines[j])) {
        hasOpenSubtask = true;
        break;
      }
    }
    if (hasOpenSubtask) {
      i = Math.max(i, blockEnd - 1);
      continue;
    }
    blocks.push({ start: i, end: blockEnd, kind: "item", text: lines.slice(i, blockEnd).join("\n").trimEnd() });
    for (let j = i; j < blockEnd; j++) covered.add(j);
    i = Math.max(i, blockEnd - 1);
  }

  blocks.sort((a, b) => a.start - b.start);
  // Defensive overlap trim in case a completed section absorbed an item block.
  const nonOverlapping = [];
  let lastEnd = -1;
  for (const block of blocks) {
    if (block.start < lastEnd) continue;
    nonOverlapping.push(block);
    lastEnd = block.end;
  }
  return nonOverlapping;
}

function applyArchivePointer(text, { shardRel, linkRel }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const pointerLine = `- Completed history archived to [${shardRel}](${linkRel}).`;
  let headingIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s+Archive\b/i.test(lines[i])) {
      headingIndex = i;
      break;
    }
  }
  if (headingIndex === -1) {
    if (lines.length > 0) lines.push("");
    lines.push("## Archive", pointerLine);
  } else {
    let sectionEnd = lines.length;
    for (let i = headingIndex + 1; i < lines.length; i++) {
      if (/^#{1,2}\s+/.test(lines[i])) {
        sectionEnd = i;
        break;
      }
    }
    let alreadyPresent = false;
    for (let i = headingIndex + 1; i < sectionEnd; i++) {
      if (lines[i].includes(shardRel) || lines[i].includes(linkRel)) {
        alreadyPresent = true;
        break;
      }
    }
    if (!alreadyPresent) lines.splice(headingIndex + 1, 0, pointerLine);
  }
  return `${lines.join("\n")}\n`;
}

function renderActive(lines, removedRanges, pointerInfo) {
  const removed = new Set();
  for (const block of removedRanges) {
    for (let i = block.start; i < block.end; i++) removed.add(i);
  }
  const kept = [];
  let blankRun = 0;
  for (let i = 0; i < lines.length; i++) {
    if (removed.has(i)) continue;
    if (lines[i].trim() === "") {
      blankRun += 1;
      if (blankRun <= 1) kept.push("");
    } else {
      blankRun = 0;
      kept.push(lines[i]);
    }
  }
  while (kept.length > 0 && kept[0].trim() === "") kept.shift();
  while (kept.length > 0 && kept[kept.length - 1].trim() === "") kept.pop();
  const base = kept.join("\n");
  const withPointer = applyArchivePointer(base, pointerInfo);
  return withPointer;
}

function countOpenItems(lines) {
  let count = 0;
  let fence = null;
  for (const line of lines) {
    const step = walkFenceState(line, fence);
    fence = step.fence;
    if (step.isFenceLine) continue;
    if (!fence && OPEN_ITEM_RE.test(line)) count += 1;
  }
  return count;
}

function buildPlan(options = {}) {
  const repoRoot = path.resolve(options.repoRoot || REPO_ROOT);
  const fileInfo = resolveInsideRepo(repoRoot, options.filePath, "--file");
  let rootReal = repoRoot;
  try {
    rootReal = fs.realpathSync(repoRoot);
  } catch {}
  let fileStat;
  try {
    fileStat = fs.lstatSync(fileInfo.abs);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      throw archiveError("ARCHIVE_FILE_NOT_FOUND", `Living doc not found: ${fileInfo.rel}`);
    }
    throw archiveError("ARCHIVE_FILE_UNREADABLE", `Unable to stat living doc ${fileInfo.rel}: ${err && err.message ? err.message : String(err)}`);
  }
  if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
    throw archiveError("ARCHIVE_UNSAFE_PATH", `Living doc must be a regular in-repo file (symlinks refused): ${fileInfo.rel}`);
  }
  try {
    const realFile = fs.realpathSync(fileInfo.abs);
    const relReal = path.relative(rootReal, realFile);
    if (!relReal || relReal.startsWith("..") || path.isAbsolute(relReal)) {
      throw archiveError("ARCHIVE_UNSAFE_PATH", `Living doc escapes repository root via symbolic link: ${fileInfo.rel}`);
    }
  } catch (err) {
    if (err && err.code === "ARCHIVE_UNSAFE_PATH") throw err;
    throw archiveError("ARCHIVE_UNSAFE_PATH", `Living doc escapes repository root: ${fileInfo.rel}`);
  }

  const maxBytes = normalizePositiveInteger(options.maxBytes, DEFAULT_LIVING_DOC_MAX_BYTES, "maxBytes");
  const defaultWatermark = Math.min(DEFAULT_LIVING_DOC_WATERMARK_BYTES, maxBytes);
  let watermarkBytes = normalizePositiveInteger(options.watermarkBytes, defaultWatermark, "watermarkBytes");
  if (watermarkBytes > maxBytes) watermarkBytes = maxBytes;
  const archiveDirInfo = resolveInsideRepo(repoRoot, options.archiveDir || DEFAULT_LIVING_ARCHIVE_DIR, "--archive-dir");
  assertArchiveDirSafe(repoRoot, archiveDirInfo, rootReal);
  const monthTag = normalizeMonthTag(options.date);
  const raw = fs.readFileSync(fileInfo.abs, "utf8");
  const beforeBytes = Buffer.byteLength(raw, "utf8");
  const lines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "").split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();

  const baseResult = {
    ok: true,
    file: fileInfo.rel,
    dryRun: options.apply !== true,
    applied: false,
    maxBytes,
    watermarkBytes,
  };

  if (beforeBytes <= maxBytes) {
    return {
      ...baseResult,
      action: "noop",
      withinCap: true,
      beforeBytes,
      afterBytes: beforeBytes,
      archivedItems: 0,
      archivedEntries: [],
      archivePath: null,
      remainingOpenItems: countOpenItems(lines),
      warning: null,
    };
  }

  const stem = path.parse(fileInfo.rel).name;
  const shardName = `${stem}-${monthTag}.md`;
  const shardRel = `${archiveDirInfo.rel}/${shardName}`;
  const activeDirRel = path.posix.dirname(fileInfo.rel);
  let linkRel = path.posix.relative(activeDirRel === "." ? "" : activeDirRel, shardRel);
  if (!linkRel || linkRel === ".") linkRel = shardName;
  const blocks = parseArchivableBlocks(lines);
  const pointerInfo = { shardRel, linkRel };

  if (blocks.length === 0) {
    return {
      ...baseResult,
      action: "noop",
      withinCap: false,
      beforeBytes,
      afterBytes: beforeBytes,
      archivedItems: 0,
      archivedEntries: [],
      archivePath: null,
      remainingOpenItems: countOpenItems(lines),
      warning: `Active file exceeds ${maxBytes} bytes (${beforeBytes}B) but contains no completed sections or checked items; nothing was archived.`,
    };
  }

  const sizeCache = new Map();
  const sizeAt = (count) => {
    if (sizeCache.has(count)) return sizeCache.get(count);
    const text = renderActive(lines, blocks.slice(0, count), pointerInfo);
    const size = Buffer.byteLength(text, "utf8");
    sizeCache.set(count, { size, text });
    return sizeCache.get(count);
  };

  let selectedCount;
  const all = sizeAt(blocks.length);
  if (all.size > watermarkBytes) {
    selectedCount = blocks.length;
  } else {
    let lo = 1;
    let hi = blocks.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (sizeAt(mid).size <= watermarkBytes) hi = mid;
      else lo = mid + 1;
    }
    selectedCount = lo;
  }
  const selectedBlocks = blocks.slice(0, selectedCount);
  const finalRender = sizeAt(selectedCount);
  const afterText = finalRender.text;
  const afterBytes = finalRender.size;
  const withinCap = afterBytes <= maxBytes;
  const warning = withinCap
    ? null
    : `Active file still exceeds ${maxBytes} bytes (${afterBytes}B) after archiving all completed blocks; remaining content is open or uncompleted.`;
  const remainingOpenItems = countOpenItems(afterText.split("\n"));
  const archivedEntries = selectedBlocks.map((block) => block.text);

  return {
    ...baseResult,
    action: "archive",
    withinCap,
    beforeBytes,
    afterBytes,
    archivedItems: selectedBlocks.length,
    archivedEntries,
    archivePath: shardRel,
    shardPath: path.join(archiveDirInfo.abs, shardName),
    activePath: fileInfo.abs,
    linkRel,
    remainingOpenItems,
    warning,
    _nextActive: afterText,
  };
}

function publicResult(plan) {
  const result = { ...plan };
  delete result._nextActive;
  delete result.shardPath;
  delete result.activePath;
  delete result.linkRel;
  return result;
}

export function planLivingDocArchive(options = {}) {
  const plan = buildPlan({ ...(options || {}), apply: false });
  const result = publicResult(plan);
  result.dryRun = true;
  result.applied = false;
  return result;
}

export function archiveLivingDoc(options = {}) {
  const opts = options && typeof options === "object" ? options : {};
  const plan = buildPlan(opts);
  const apply = opts.apply === true;
  if (!apply || plan.action !== "archive") {
    return publicResult(plan);
  }
  const shardAbs = plan.shardPath;
  const activeAbs = plan.activePath;
  const activeRel = plan.file;
  const shardRel = plan.archivePath;
  const archiveDirRel = path.posix.dirname(shardRel);
  const repoRoot = path.resolve(opts.repoRoot || REPO_ROOT);
  let rootReal = repoRoot;
  try {
    rootReal = fs.realpathSync(repoRoot);
  } catch {}
  const archiveDirInfo = {
    root: repoRoot,
    abs: path.resolve(repoRoot, ...archiveDirRel.split("/")),
    rel: archiveDirRel === "." ? "" : archiveDirRel,
  };
  assertArchiveDirSafe(repoRoot, archiveDirInfo, rootReal);
  let activeLinkFromArchive = path.posix.relative(archiveDirRel === "." ? "" : archiveDirRel, activeRel);
  if (!activeLinkFromArchive) activeLinkFromArchive = path.posix.basename(activeRel);
  const monthTag = normalizeMonthTag(opts.date);
  const stem = path.parse(activeRel).name;
  const maxBytes = plan.maxBytes;

  try {
    fs.mkdirSync(path.dirname(shardAbs), { recursive: true });
    assertArchiveDirSafe(repoRoot, archiveDirInfo, rootReal);
    let shardParentReal;
    try {
      shardParentReal = fs.realpathSync(path.dirname(shardAbs));
    } catch (err) {
      throw archiveError("ARCHIVE_UNSAFE_PATH", `Unable to resolve archive directory: ${err && err.message ? err.message : String(err)}`);
    }
    if (!isInsideRootPath(rootReal, shardParentReal)) {
      throw archiveError("ARCHIVE_UNSAFE_PATH", `Archive directory resolves outside the repository root: ${archiveDirRel}`);
    }
    let shardExisting = "";
    try {
      const shardStat = fs.lstatSync(shardAbs);
      if (shardStat.isSymbolicLink() || !shardStat.isFile()) {
        throw archiveError("ARCHIVE_UNSAFE_PATH", `Archive shard path must be a regular file: ${shardRel}`);
      }
      shardExisting = fs.readFileSync(shardAbs, "utf8").replace(/\r\n/g, "\n");
    } catch (err) {
      if (!err || err.code !== "ENOENT") throw err;
    }
    const header = [
      `# Archived ${stem} history - ${monthTag}`,
      "",
      `> Auto-archived from [\`${activeLinkFromArchive}\`](${activeLinkFromArchive}) to keep the active file compact (< ${maxBytes} B).`,
      "",
    ].join("\n");
    const body = plan.archivedEntries.join("\n\n");
    const nextShard = shardExisting
      ? `${shardExisting.trimEnd()}\n\n${body}\n`
      : `${header}\n${body}\n`;
    writeFileAtomicSync(shardAbs, nextShard, { encoding: "utf8" });
  } catch (err) {
    if (err && err.name === "LivingDocArchiveError") throw err;
    throw archiveError(
      "ARCHIVE_WRITE_FAILED",
      `Failed to write archive shard ${shardRel}; active file was left untouched (${err && err.message ? err.message : String(err)}).`,
    );
  }

  try {
    writeFileAtomicSync(activeAbs, plan._nextActive, { encoding: "utf8" });
  } catch (err) {
    throw archiveError(
      "ARCHIVE_ACTIVE_WRITE_FAILED",
      `Failed to update active living doc ${activeRel} after writing archive shard ${shardRel} (${err && err.message ? err.message : String(err)}).`,
    );
  }

  const result = publicResult(plan);
  result.dryRun = false;
  result.applied = true;
  return result;
}

function parseArchiveCliArgs(argv) {
  const opts = {
    repoRoot: REPO_ROOT,
    filePath: null,
    maxBytes: undefined,
    watermarkBytes: undefined,
    archiveDir: undefined,
    date: undefined,
    apply: false,
    dryRun: false,
    json: false,
    redactPaths: false,
    help: false,
  };
  const args = Array.isArray(argv) ? argv.map((item) => String(item)) : [];
  const requireValue = (idx, flag) => {
    const value = args[idx + 1];
    if (value === undefined || value.startsWith("-")) {
      throw archiveError("ARCHIVE_INVALID_ARGS", `Missing value for ${flag}.`);
    }
    return value;
  };
  const parsePositiveInt = (raw, flag) => {
    const text = String(raw).trim();
    if (!/^[1-9]\d*$/.test(text)) {
      throw archiveError("ARCHIVE_INVALID_ARGS", `Invalid ${flag} "${raw}". Expected a positive integer.`);
    }
    const value = Number.parseInt(text, 10);
    if (!Number.isSafeInteger(value) || value < 1) {
      throw archiveError("ARCHIVE_INVALID_ARGS", `Invalid ${flag} "${raw}". Expected a positive integer.`);
    }
    return value;
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--repo" || a === "--target") opts.repoRoot = path.resolve(requireValue(i++, a));
    else if (a === "--file") opts.filePath = requireValue(i++, "--file");
    else if (a === "--apply") opts.apply = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--max-bytes") opts.maxBytes = parsePositiveInt(requireValue(i++, "--max-bytes"), "--max-bytes");
    else if (a === "--watermark-bytes") opts.watermarkBytes = parsePositiveInt(requireValue(i++, "--watermark-bytes"), "--watermark-bytes");
    else if (a === "--archive-dir") opts.archiveDir = requireValue(i++, "--archive-dir");
    else if (a === "--date") opts.date = requireValue(i++, "--date");
    else if (a === "--json") opts.json = true;
    else if (a === "--redact-paths") opts.redactPaths = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else throw archiveError("ARCHIVE_INVALID_ARGS", `Unknown option "${a}". Run with --help for usage.`);
  }
  if (opts.apply && opts.dryRun) {
    throw archiveError("ARCHIVE_INVALID_ARGS", "Cannot combine --apply and --dry-run.");
  }
  return opts;
}

function redactArchiveText(text, repoRoot) {
  let out = String(text);
  const root = String(repoRoot || "");
  if (!root) return out;
  const variants = new Set([root, root.replace(/\\/g, "/"), root.replace(/\//g, "\\")]);
  for (const variant of [...variants].sort((a, b) => b.length - a.length)) {
    if (!variant) continue;
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(escaped, "gi"), "<repo>");
  }
  return out;
}

function extractArchiveRepoRoot(argv, fallback = REPO_ROOT) {
  const args = Array.isArray(argv) ? argv : [];
  for (let i = 0; i < args.length; i++) {
    const token = String(args[i]);
    if (token === "--repo" || token === "--target") {
      const value = args[i + 1];
      if (value !== undefined && !String(value).startsWith("-")) return path.resolve(String(value));
    }
  }
  return fallback;
}

function redactArchiveResult(result, repoRoot) {
  const walk = (value) => {
    if (typeof value === "string") return redactArchiveText(value, repoRoot);
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") {
      const out = {};
      for (const [key, item] of Object.entries(value)) out[key] = walk(item);
      return out;
    }
    return value;
  };
  return walk(result);
}

function formatArchiveResult(result, { redactPaths = false, repoRoot = null } = {}) {
  const mode = result.dryRun ? "plan (dry-run; pass --apply to write)" : (result.applied ? "applied" : "noop");
  const lines = [
    `Living-doc archive ${mode} for ${result.file}: ${result.beforeBytes}B -> ${result.afterBytes}B`,
    `  action=${result.action} archived=${result.archivedItems} openRemaining=${result.remainingOpenItems} withinCap=${result.withinCap}`,
  ];
  if (result.archivePath) lines.push(`  archive=${result.archivePath}`);
  if (result.warning) lines.push(`  warning=${result.warning}`);
  const text = lines.join("\n");
  return redactPaths ? redactArchiveText(text, repoRoot) : text;
}

export function runArchiveCli(argv = process.argv.slice(2), io = {}) {
  const out = io.out || console.log;
  const errOut = io.err || console.error;
  const rawArgv = Array.isArray(argv) ? argv.map((item) => String(item)) : [];
  const rawRedactPaths = rawArgv.includes("--redact-paths");
  const rawJson = rawArgv.includes("--json");
  let opts;
  try {
    opts = parseArchiveCliArgs(rawArgv);
  } catch (err) {
    const code = err && err.code ? err.code : "ARCHIVE_INVALID_ARGS";
    const rawMessage = err && err.message ? err.message : String(err);
    const message = rawRedactPaths ? redactArchiveText(rawMessage, extractArchiveRepoRoot(rawArgv)) : rawMessage;
    if (rawJson) {
      errOut(JSON.stringify({ status: "error", ok: false, code, message }, null, 2));
    } else {
      errOut(`Error: ${message}`);
    }
    return 1;
  }
  if (opts.help) {
    out(ARCHIVE_HELP);
    return 0;
  }
  try {
    if (!opts.filePath) {
      throw archiveError("ARCHIVE_INVALID_ARGS", "Missing required --file <path>.");
    }
    const result = archiveLivingDoc({
      repoRoot: opts.repoRoot,
      filePath: opts.filePath,
      maxBytes: opts.maxBytes,
      watermarkBytes: opts.watermarkBytes,
      archiveDir: opts.archiveDir,
      date: opts.date,
      apply: opts.apply,
    });
    if (opts.json) {
      const visible = opts.redactPaths ? redactArchiveResult(result, opts.repoRoot) : result;
      out(JSON.stringify(visible, null, 2));
    } else {
      out(formatArchiveResult(result, { redactPaths: opts.redactPaths, repoRoot: opts.repoRoot }));
    }
    return 0;
  } catch (err) {
    const code = err && err.code ? err.code : "ARCHIVE_ERROR";
    const rawMessage = err && err.message ? err.message : String(err);
    const message = opts.redactPaths ? redactArchiveText(rawMessage, opts.repoRoot) : rawMessage;
    if (opts.json) errOut(JSON.stringify({ status: "error", ok: false, code, message }, null, 2));
    else errOut(`Error [${code}]: ${message}`);
    return 1;
  }
}

if (isMainModule(import.meta.url)) {
  const mainArgs = process.argv.slice(2);
  const mainRedactPaths = mainArgs.includes("--redact-paths");
  const mainJson = mainArgs.includes("--json");
  try {
    const code = runArchiveCli(mainArgs);
    if (typeof code === "number") process.exitCode = code;
  } catch (err) {
    const code = err && err.code ? err.code : "ARCHIVE_ERROR";
    const rawMessage = err && err.message ? err.message : String(err);
    const message = mainRedactPaths ? redactArchiveText(rawMessage, extractArchiveRepoRoot(mainArgs)) : rawMessage;
    if (mainJson) console.error(JSON.stringify({ status: "error", ok: false, code, message }, null, 2));
    else console.error(`Error [${code}]: ${message}`);
    process.exitCode = 1;
  }
}
