#!/usr/bin/env node
// Git-whitelist Google Drive code sync (zero dependencies, cross-platform).
//
// The remote is a strict mirror of `git ls-files`: the tracked file list is filtered in
// JavaScript (secrets, binaries, heavy artifacts) before it is written to a UTF-8 no-BOM
// forward-slash list and handed to `rclone sync --files-from-raw --delete-excluded`.
// Empty lists and oversized payloads abort before rclone starts (anti-wipe), a machine-wide
// lock prevents cross-repo contention, and credentials are never read or printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { isMainModule, loadHarnessConfig, cleanGitEnv as harnessCleanGitEnv } from "./harness-config.mjs";

// Prefer the shared fs/git safety module; fall back gracefully when an older installed
// scripts/agent copy does not yet ship it alongside this tool.
let fsSafety = null;
try {
  fsSafety = await import("./fs-git-safety.mjs");
} catch {
  fsSafety = null;
}

const DRIVE_SYNC_GIT_MAX_BUFFER = 64 * 1024 * 1024;
const PROCESS_PROBE_MAX_BUFFER = 4 * 1024 * 1024;
const RCLONE_PROBE_MAX_BUFFER = 4 * 1024 * 1024;

const safeCleanGitEnv = typeof fsSafety?.cleanGitEnv === "function" ? fsSafety.cleanGitEnv : harnessCleanGitEnv;

const GIT_GLOBAL_VALUE_FLAGS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env"]);

function hasQuotepathArg(args) {
  for (let index = 0; index < args.length; index++) {
    const arg = String(args[index]);
    if (arg === "--" || !arg.startsWith("-")) break;
    if (/^-ccore\.quotepath=/i.test(arg)) return true;
    if (arg === "-c" && index + 1 < args.length) {
      if (/^core\.quotepath=/i.test(String(args[index + 1]))) return true;
      index += 1;
      continue;
    }
    if (GIT_GLOBAL_VALUE_FLAGS.has(arg)) index += 1;
  }
  return false;
}

function fallbackRunGitSync(args, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const rawArgs = Array.isArray(args) ? args.map(String) : [];
  const finalArgs = hasQuotepathArg(rawArgs) || options.quotePath === true
    ? rawArgs
    : ["-c", "core.quotepath=false", ...rawArgs];
  const baseEnv = options.env && typeof options.env === "object" ? { ...process.env, ...options.env } : process.env;
  try {
    return spawnSync("git", finalArgs, {
      cwd: options.cwd || process.cwd(),
      env: safeCleanGitEnv(baseEnv),
      encoding: options.encoding || "utf8",
      timeout: options.timeout,
      maxBuffer: Number.isFinite(options.maxBuffer) && options.maxBuffer > 0 ? options.maxBuffer : DRIVE_SYNC_GIT_MAX_BUFFER,
      windowsHide: true,
      shell: false,
    });
  } catch (error) {
    return { status: null, signal: null, stdout: "", stderr: "", error };
  }
}

const safeRunGitSync = typeof fsSafety?.runGitSync === "function" ? fsSafety.runGitSync : fallbackRunGitSync;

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

const safeValidateSafeRelativePath = typeof fsSafety?.validateSafeRelativePath === "function"
  ? fsSafety.validateSafeRelativePath
  : fallbackValidateSafeRelativePath;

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

const safeWriteFileAtomicSync = typeof fsSafety?.writeFileAtomicSync === "function"
  ? fsSafety.writeFileAtomicSync
  : fallbackWriteFileAtomicSync;

export const LOCK_FILE_NAME = "agent-overwatch-drive-sync.lock";
export const DEFAULT_MAX_MIB = 250;
export const DEFAULT_TRANSFERS = 3;
export const DEFAULT_CHECKERS = 6;
export const DEFAULT_PACER_MIN_SLEEP = "100ms";
export const DEFAULT_LOCK_MAX_AGE_MS = 6 * 3600 * 1000;
export const DEFAULT_LOCK_HEARTBEAT_MS = 30000;
export const DRIVE_SYNC_RECEIPT_FILE = "_DRIVE_SYNC_RECEIPT.json";
export const LOCAL_SYNC_RECEIPT_REL = ".cache/drive-sync-receipt.json";
export const SYNC_RECEIPT_SCHEMA_VERSION = 1;
export const SYNC_RECEIPT_LEGACY_SCHEMA_CODE = "DRIVE_CODE_RECEIPT_LEGACY_SCHEMA";
export const SYNC_RECEIPT_SCHEMA_UNSUPPORTED_CODE = "DRIVE_CODE_RECEIPT_SCHEMA_UNSUPPORTED";
export const COMPLETE_MARKER_FILE = "_COMPLETE.json";
export const DEFAULT_AUDIT_MAX_DOC_BYTES = 51200;
export const DEFAULT_AUDIT_MAX_DIR_FILES = 25;
export const DRIVE_WORKSPACE_FINDING_CODES = Object.freeze([
  "DRIVE_MISSING_INDEX_MD",
  "DRIVE_MISSING_DOCS_FOLDER",
  "DRIVE_NON_MARKDOWN_DOC",
  "DRIVE_DUPLICATE_STEM_FORMATS",
  "DRIVE_DOC_MONOLITH_OR_CATCHALL",
  "DRIVE_MISSING_COMPLETE_MARKER",
]);
const GOOGLE_DOC_MIME = "application/vnd.google-apps.document";
const ARCHIVE_SEGMENT_RE = /^_?archived?(?:[-_. ]|$)/i;
const LOCK_POLL_INTERVAL_MS = 1000;

function asciiJsonStringify(value, space = 2) {
  return JSON.stringify(value, null, space).replace(/[^\x00-\x7F]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

function sha256Hex(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function compareCodePoint(a, b) {
  const left = String(a);
  const right = String(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

function normalizePathList(files) {
  const list = Array.isArray(files) ? files : [];
  return list
    .map((item) => {
      if (typeof item === "string") return item.replace(/\\/g, "/");
      if (item && typeof item === "object" && item.path !== undefined) return String(item.path).replace(/\\/g, "/");
      return "";
    })
    .filter(Boolean);
}

function createRandomNonce() {
  try {
    return randomBytes(12).toString("hex");
  } catch {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
  }
}

function snapshotString(value) {
  return typeof value === "string" ? value : "";
}

function normalizeWorkspaceEntry(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rawPath = snapshotString(raw.Path)
    || snapshotString(raw.path)
    || snapshotString(raw.Name)
    || snapshotString(raw.name);
  if (!rawPath) return null;
  const candidateRaw = rawPath.replace(/\\/g, "/");
  const rawIsDir = raw.IsDir === true || raw.isDir === true || raw.IsDir === "true" || raw.isDir === "true" || raw.type === "dir" || candidateRaw.endsWith("/");
  let candidate = candidateRaw;
  while (candidate.startsWith("./")) candidate = candidate.slice(2);
  candidate = candidate.replace(/\/+$/, "");
  if (!candidate) return null;
  const verdict = safeValidateSafeRelativePath(candidate);
  if (!verdict.ok) return null;
  const normalized = verdict.value;
  const mimeType = (snapshotString(raw.MimeType) || snapshotString(raw.mimeType)).trim();
  const sizeRaw = raw.Size !== undefined ? raw.Size : raw.size;
  const sizeNumber = sizeRaw === undefined || sizeRaw === null || sizeRaw === "" ? null : Number(sizeRaw);
  const size = Number.isFinite(sizeNumber) ? sizeNumber : null;
  const isNativeGoogleDoc = !rawIsDir && (mimeType === GOOGLE_DOC_MIME || size === -1);
  const slash = normalized.lastIndexOf("/");
  const folder = slash < 0 ? "" : normalized.slice(0, slash);
  const name = slash < 0 ? normalized : normalized.slice(slash + 1);
  return {
    path: normalized,
    folder,
    name,
    segments: normalized.split("/"),
    isDir: rawIsDir,
    size,
    mimeType,
    isNativeGoogleDoc,
  };
}

function workspaceDocFormat(entry) {
  if (entry.isNativeGoogleDoc) return "google-doc";
  const lower = entry.name.toLowerCase();
  if (lower.endsWith(".md")) return "md";
  if (lower.endsWith(".doc") || lower.endsWith(".docx")) return "doc";
  return "other";
}

function canonicalDocStem(name) {
  let stem = String(name).toLowerCase();
  let changed = true;
  while (changed) {
    changed = false;
    for (const ext of [".docx", ".doc", ".md"]) {
      if (stem.endsWith(ext) && stem.length > ext.length) {
        stem = stem.slice(0, -ext.length);
        changed = true;
      }
    }
  }
  return stem;
}

function isArchivePathSegment(segment) {
  return ARCHIVE_SEGMENT_RE.test(String(segment || ""));
}

function isArchiveFolder(folder) {
  if (!folder) return false;
  return folder.split("/").some((segment) => isArchivePathSegment(segment));
}

function isProjectTextDocScope(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (entry.folder === "") return true;
  const topSegment = entry.folder ? entry.folder.split("/")[0].toLowerCase() : "";
  return topSegment === "docs" || topSegment === "research" || topSegment === "results";
}

export function auditDriveWorkspace(snapshot, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const maxDocBytes = Number.isFinite(Number(options.maxDocBytes)) && Number(options.maxDocBytes) > 0
    ? Math.floor(Number(options.maxDocBytes))
    : DEFAULT_AUDIT_MAX_DOC_BYTES;
  const maxDirFiles = Number.isFinite(Number(options.maxDirFiles)) && Number(options.maxDirFiles) > 0
    ? Math.floor(Number(options.maxDirFiles))
    : DEFAULT_AUDIT_MAX_DIR_FILES;
  let rawEntries = [];
  if (Array.isArray(snapshot)) rawEntries = snapshot;
  else if (snapshot && typeof snapshot === "object" && Array.isArray(snapshot.entries)) rawEntries = snapshot.entries;
  else if (snapshot && typeof snapshot === "object" && Array.isArray(snapshot.files)) rawEntries = snapshot.files;

  const entries = [];
  const seenEntries = new Set();
  let ignoredUnsafeEntries = 0;
  for (const raw of rawEntries) {
    const normalized = normalizeWorkspaceEntry(raw);
    if (!normalized) {
      ignoredUnsafeEntries += 1;
      continue;
    }
    const entryFormat = normalized.isDir ? "d" : workspaceDocFormat(normalized);
    const dedupeKey = `${normalized.path}\u0000${entryFormat}\u0000${snapshotString(raw.ID) || snapshotString(raw.id)}`;
    if (seenEntries.has(dedupeKey)) continue;
    seenEntries.add(dedupeKey);
    entries.push(normalized);
  }
  entries.sort((a, b) => compareCodePoint(a.path, b.path));
  const files = entries.filter((entry) => !entry.isDir);
  for (const entry of files) {
    entry.format = workspaceDocFormat(entry);
    entry.stem = canonicalDocStem(entry.name);
  }

  const foldersLower = new Set([""]);
  const addFolderAncestors = (folder) => {
    if (!folder) return;
    const parts = folder.split("/");
    for (let i = 1; i <= parts.length; i++) foldersLower.add(parts.slice(0, i).join("/").toLowerCase());
  };
  for (const entry of entries) {
    if (entry.isDir) addFolderAncestors(entry.path);
    else if (entry.folder) addFolderAncestors(entry.folder);
  }

  const findings = [];
  const pushFinding = (finding) => findings.push(finding);

  // 1. Root INDEX.md must be a raw UTF-8 Markdown file (never a native Google Doc / .docx).
  const rootFiles = files.filter((entry) => entry.folder === "");
  const hasIndexMd = rootFiles.some((entry) => entry.format === "md" && entry.name.toLowerCase() === "index.md");
  if (!hasIndexMd) {
    const indexDoc = rootFiles.find((entry) => (entry.format === "doc" || entry.format === "google-doc") && entry.stem === "index");
    if (!indexDoc) {
      pushFinding({
        code: "DRIVE_MISSING_INDEX_MD",
        path: "INDEX.md",
        detail: "Root INDEX.md is missing; create a raw UTF-8 INDEX.md pointer map at the project root.",
      });
    } else if (indexDoc.format === "google-doc") {
      pushFinding({
        code: "DRIVE_MISSING_INDEX_MD",
        path: "INDEX.md",
        found: indexDoc.path,
        foundFormat: "google-doc",
        detail: `Root INDEX.md is missing; found INDEX stored as a native Google Doc ("${indexDoc.path}"). Upload raw UTF-8 INDEX.md instead.`,
      });
    } else {
      pushFinding({
        code: "DRIVE_MISSING_INDEX_MD",
        path: "INDEX.md",
        found: indexDoc.path,
        foundFormat: "doc",
        detail: `Root INDEX.md is missing; found INDEX stored as .doc/.docx ("${indexDoc.path}"). Upload raw UTF-8 INDEX.md instead.`,
      });
    }
  }

  // 2. Dedicated top-level docs/ folder is mandatory and must not be an empty shell.
  if (!foldersLower.has("docs")) {
    pushFinding({
      code: "DRIVE_MISSING_DOCS_FOLDER",
      path: "docs/",
      detail: "Missing mandatory top-level docs/ folder (expected docs/releases/*.md and docs/decisions/*.md raw .md files).",
    });
  } else {
    const hasDocsFile = files.some((entry) => entry.folder.toLowerCase() === "docs" || entry.folder.toLowerCase().startsWith("docs/"));
    if (!hasDocsFile) {
      pushFinding({
        code: "DRIVE_MISSING_DOCS_FOLDER",
        path: "docs/",
        empty: true,
        detail: "Top-level docs/ folder is an empty shell; add focused raw .md docs under docs/releases/ and docs/decisions/.",
      });
    }
  }

  // 3. Ban native Google Docs and .doc/.docx in root, docs/, research/, and results/.
  for (const entry of files) {
    if (!isProjectTextDocScope(entry)) continue;
    if (entry.format !== "google-doc" && entry.format !== "doc") continue;
    const label = entry.format === "google-doc" ? "Native Google Doc" : "Word .doc/.docx file";
    pushFinding({
      code: "DRIVE_NON_MARKDOWN_DOC",
      path: entry.path,
      foundFormat: entry.format,
      detail: `${label} is forbidden for agent-consumed project text docs; upload raw UTF-8 .md instead.`,
    });
  }

  // 4. Zero split formats: same-stem raw .md and Google Doc / .doc/.docx siblings.
  const formatGroups = new Map();
  for (const entry of files) {
    if (!isProjectTextDocScope(entry)) continue;
    if (entry.format !== "md" && entry.format !== "doc" && entry.format !== "google-doc") continue;
    const key = `${entry.folder.toLowerCase()}\u0000${entry.stem}`;
    if (!formatGroups.has(key)) formatGroups.set(key, []);
    formatGroups.get(key).push(entry);
  }
  for (const [key, group] of [...formatGroups.entries()].sort((a, b) => compareCodePoint(a[0], b[0]))) {
    const mdEntries = group.filter((entry) => entry.format === "md").sort((a, b) => compareCodePoint(a.path, b.path));
    const nonMdEntries = group.filter((entry) => entry.format === "doc" || entry.format === "google-doc").sort((a, b) => compareCodePoint(a.path, b.path));
    if (mdEntries.length === 0 || nonMdEntries.length === 0) continue;
    const paths = [...mdEntries, ...nonMdEntries].map((entry) => entry.path).sort(compareCodePoint);
    const folderLabel = mdEntries[0].folder || "<project root>";
    pushFinding({
      code: "DRIVE_DUPLICATE_STEM_FORMATS",
      path: mdEntries[0].path,
      paths,
      detail: `Same-stem raw .md and Google Doc/.docx siblings in ${folderLabel}: ${paths.join(", ")}.`,
    });
  }

  // Cross root/archive split: same-stem raw .md at root vs Google Doc/.docx in archive/, or vice versa.
  const seenCrossArchivePairs = new Set();
  const rootMdByStem = new Map();
  const rootDocByStem = new Map();
  const archiveMdByStem = new Map();
  const archiveDocByStem = new Map();
  const addStemEntry = (map, stem, entry) => {
    if (!map.has(stem)) map.set(stem, []);
    map.get(stem).push(entry);
  };
  for (const entry of files) {
    if (entry.format !== "md" && entry.format !== "doc" && entry.format !== "google-doc") continue;
    const isDoc = entry.format !== "md";
    if (entry.folder === "") {
      if (isDoc) addStemEntry(rootDocByStem, entry.stem, entry);
      else addStemEntry(rootMdByStem, entry.stem, entry);
    } else if (isArchiveFolder(entry.folder)) {
      if (isDoc) addStemEntry(archiveDocByStem, entry.stem, entry);
      else addStemEntry(archiveMdByStem, entry.stem, entry);
    }
  }
  const pushCrossArchiveDuplicate = (mdEntry, docEntry, label) => {
    const pairKey = [mdEntry.path, docEntry.path].sort(compareCodePoint).join("\u0000");
    if (seenCrossArchivePairs.has(pairKey)) return;
    seenCrossArchivePairs.add(pairKey);
    const paths = [mdEntry.path, docEntry.path].sort(compareCodePoint);
    pushFinding({
      code: "DRIVE_DUPLICATE_STEM_FORMATS",
      path: mdEntry.path,
      paths,
      split: "root-archive",
      detail: `${label}: ${paths.join(", ")}.`,
    });
  };
  for (const [stem, mdEntries] of [...rootMdByStem.entries()].sort((a, b) => compareCodePoint(a[0], b[0]))) {
    const archivedDocs = archiveDocByStem.get(stem);
    if (!archivedDocs) continue;
    for (const mdEntry of mdEntries) {
      for (const docEntry of archivedDocs) {
        pushCrossArchiveDuplicate(mdEntry, docEntry, "Same-stem raw .md at root and Google Doc/.docx in archive split");
      }
    }
  }
  for (const [stem, docEntries] of [...rootDocByStem.entries()].sort((a, b) => compareCodePoint(a[0], b[0]))) {
    const archivedMds = archiveMdByStem.get(stem);
    if (!archivedMds) continue;
    for (const docEntry of docEntries) {
      for (const mdEntry of archivedMds) {
        pushCrossArchiveDuplicate(mdEntry, docEntry, "Same-stem raw .md in archive and Google Doc/.docx at root split");
      }
    }
  }

  // 5. Doc monoliths (> maxDocBytes) and research/ catch-all directories (> maxDirFiles).
  for (const entry of files) {
    if (entry.format !== "md") continue;
    if (!isProjectTextDocScope(entry)) continue;
    if (entry.size === null || entry.size <= maxDocBytes) continue;
    pushFinding({
      code: "DRIVE_DOC_MONOLITH_OR_CATCHALL",
      kind: "monolith",
      path: entry.path,
      bytes: entry.size,
      maxDocBytes,
      detail: `Markdown doc is ${entry.size} B (> ${maxDocBytes} B cap); split into focused single-purpose topic docs.`,
    });
  }
  const researchFolderCounts = new Map();
  for (const entry of files) {
    if (!entry.folder) continue;
    const parts = entry.folder.split("/");
    if (parts[0].toLowerCase() !== "research") continue;
    const key = entry.folder.toLowerCase();
    if (!researchFolderCounts.has(key)) researchFolderCounts.set(key, { folder: entry.folder, count: 0 });
    researchFolderCounts.get(key).count += 1;
  }
  for (const [key, info] of [...researchFolderCounts.entries()].sort((a, b) => compareCodePoint(a[0], b[0]))) {
    if (info.count <= maxDirFiles) continue;
    pushFinding({
      code: "DRIVE_DOC_MONOLITH_OR_CATCHALL",
      kind: "catchall",
      path: info.folder,
      fileCount: info.count,
      maxDirFiles,
      detail: `Research directory "${info.folder}" holds ${info.count} files (> ${maxDirFiles} file cap); split into focused topic subdirectories.`,
    });
  }

  // 6. Non-archive results/ and snapshots/ bundle directories require _COMPLETE.json at their root.
  const completeMarkerFolders = new Set();
  for (const entry of files) {
    if (entry.name.toLowerCase() === COMPLETE_MARKER_FILE.toLowerCase()) completeMarkerFolders.add(entry.folder.toLowerCase());
  }
  const bundleDirs = new Map();
  for (const entry of entries) {
    const folderPath = entry.isDir ? entry.path : entry.folder;
    if (!folderPath) continue;
    const parts = folderPath.split("/");
    if (parts.length < 2) continue;
    const top = parts[0].toLowerCase();
    if (top !== "results" && top !== "snapshots") continue;
    const bundleRoot = `${parts[0]}/${parts[1]}`;
    const key = bundleRoot.toLowerCase();
    if (!bundleDirs.has(key)) bundleDirs.set(key, bundleRoot);
  }
  for (const [key, display] of [...bundleDirs.entries()].sort((a, b) => compareCodePoint(a[0], b[0]))) {
    const parts = display.split("/");
    if (isArchivePathSegment(parts[1])) continue;
    if (completeMarkerFolders.has(key)) continue;
    pushFinding({
      code: "DRIVE_MISSING_COMPLETE_MARKER",
      path: display,
      marker: COMPLETE_MARKER_FILE,
      detail: `Bundle directory "${display}" is missing ${COMPLETE_MARKER_FILE}; write it last via --write-complete <dir>.`,
    });
  }

  const codeOrder = new Map(DRIVE_WORKSPACE_FINDING_CODES.map((code, index) => [code, index]));
  findings.sort((a, b) => {
    const codeDelta = (codeOrder.get(a.code) ?? 999) - (codeOrder.get(b.code) ?? 999);
    if (codeDelta !== 0) return codeDelta;
    const pathDelta = compareCodePoint(a.path || "", b.path || "");
    if (pathDelta !== 0) return pathDelta;
    return compareCodePoint(a.detail || "", b.detail || "");
  });
  const counts = {};
  for (const code of DRIVE_WORKSPACE_FINDING_CODES) {
    counts[code] = findings.filter((finding) => finding.code === code).length;
  }
  return {
    ok: findings.length === 0,
    maxDocBytes,
    maxDirFiles,
    entries: entries.length,
    files: files.length,
    ignoredUnsafeEntries,
    counts,
    findings,
  };
}

export function isUnsupportedWindowsShim(bin, platform = process.platform) {
  if (platform !== "win32") return false;
  const candidate = Array.isArray(bin) ? bin[0] : bin;
  return typeof candidate === "string" && /\.(?:cmd|bat)$/i.test(candidate.trim());
}

function spawnRcloneSync(bin, args, options = {}) {
  const commandArgs = Array.isArray(args) ? args.map(String) : [];
  if (isUnsupportedWindowsShim(bin)) {
    const label = Array.isArray(bin) ? bin[0] : bin;
    const error = Object.assign(
      new Error(`Refusing Windows batch shim "${label}" (UNSUPPORTED_SHIM); pass native rclone.exe instead.`),
      { code: "UNSUPPORTED_SHIM" },
    );
    return { status: null, signal: null, stdout: "", stderr: "", error };
  }
  if (Array.isArray(bin)) {
    const [head, ...prefix] = bin.map(String);
    return spawnSync(head, [...prefix, ...commandArgs], { windowsHide: true, ...options });
  }
  return spawnSync(bin, commandArgs, { windowsHide: true, ...options });
}

const LOCAL_CONFIG_OVERRIDE_FILENAME = ".agent-harness.local.json";

function isLocalConfigOverridePath(relPath) {
  const normalized = String(relPath || "").replace(/\\/g, "/").toLowerCase();
  return normalized === LOCAL_CONFIG_OVERRIDE_FILENAME
    || normalized.endsWith(`/${LOCAL_CONFIG_OVERRIDE_FILENAME}`)
    || normalized.includes(`**/${LOCAL_CONFIG_OVERRIDE_FILENAME}`);
}

const SECRET_PATTERNS = [
  { reason: "local-config-override", re: /(^|\/)\.agent-harness\.local\.json$/i },
  { reason: "env-file", re: /(^|\/)\.env(?:$|\.[^/]*$)/i },
  { reason: "credential-file", re: /(^|\/)(?:\.npmrc|\.netrc|\.git-credentials|\.pgpass|credentials\.json|secrets?\.(?:json|ya?ml|toml))$/i },
  { reason: "private-key", re: /\.(?:pem|key|p12|pfx|jks|keystore|ppk)$/i },
  { reason: "ssh-key", re: /(^|\/)(?:id_rsa|id_ed25519|id_ecdsa)(?:\.pub)?$/i },
  { reason: "cloud-config", re: /(^|\/)rclone\.conf$/i },
];

const BINARY_PATTERNS = [
  { reason: "archive", re: /\.(?:zip|7z|rar|tar|gz|tgz|bz2|xz|iso|dmg|msi)$/i },
  { reason: "executable", re: /\.(?:exe|dll|so|dylib|bin|dat|class|o|a|lib)$/i },
  { reason: "database", re: /\.(?:db|sqlite|sqlite3|mdb)$/i },
  { reason: "model-weight", re: /\.(?:onnx|pt|pth|safetensors|ckpt|gguf)$/i },
  { reason: "media", re: /\.(?:mp4|mov|mkv|avi|webm|wav|flac|mp3|psd|ai|blend|fbx|glb|gltf)$/i },
  { reason: "font-or-image", re: /\.(?:png|jpe?g|gif|webp|ico|bmp|tiff?|pdf|woff2?|ttf|otf)$/i },
];

const HEAVY_DIR_PATTERNS = [
  { reason: "vcs-or-vendor", re: /(^|\/)(?:\.git|node_modules|bower_components|\.venv|venv|__pycache__|\.pytest_cache)(\/|$)/ },
  { reason: "build-output", re: /(^|\/)(?:target|dist|build|coverage|out|\.cache|\.temp|\.next|\.nuxt|\.turbo)(\/|$)/i },
];

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === "EPERM");
  }
}

function sleepSync(ms) {
  const sab = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(sab), 0, 0, Math.max(1, ms));
}

export function classifyTrackedFile(relPath) {
  const rel = String(relPath || "").replace(/\\/g, "/");
  for (const group of [SECRET_PATTERNS, BINARY_PATTERNS, HEAVY_DIR_PATTERNS]) {
    for (const rule of group) {
      if (rule.re.test(rel)) return { excluded: true, reason: rule.reason };
    }
  }
  return { excluded: false, reason: null };
}

function defaultGitRunner(args, cwd) {
  try {
    return safeRunGitSync(args, {
      cwd,
      env: safeCleanGitEnv(),
      encoding: "utf8",
      maxBuffer: DRIVE_SYNC_GIT_MAX_BUFFER,
    });
  } catch {
    return null;
  }
}

function gitOutputText(result) {
  if (result === null || result === undefined) return null;
  if (typeof result === "string") return result;
  if (typeof result === "object" && typeof result.stdout === "string") {
    if (result.error || (Number.isInteger(result.status) && result.status !== 0)) return null;
    return result.stdout;
  }
  return null;
}

function invokeGitRunner(run, args, cwd) {
  try {
    const direct = run(args, cwd);
    if (direct !== undefined && direct !== null) return direct;
  } catch {}
  try {
    const packaged = run({ args, cwd });
    if (packaged !== undefined && packaged !== null) return packaged;
  } catch {}
  return null;
}

function gitArgsWithQuotepath(args) {
  const list = Array.isArray(args) ? args.map(String) : [];
  return hasQuotepathArg(list) ? list : ["-c", "core.quotepath=false", ...list];
}

export function inspectGitSyncState(repoRoot, { gitRunner } = {}) {
  const root = path.resolve(repoRoot);
  const run = typeof gitRunner === "function" ? gitRunner : defaultGitRunner;
  const call = (args) => invokeGitRunner(run, gitArgsWithQuotepath(args), root);
  const headRaw = gitOutputText(call(["rev-parse", "--short", "HEAD"]));
  const branchRaw = gitOutputText(call(["rev-parse", "--abbrev-ref", "HEAD"]));
  const statusRaw = gitOutputText(call(["status", "--porcelain", "--untracked-files=no"]));
  const head = headRaw && headRaw.trim() ? headRaw.trim() : null;
  const branch = branchRaw && branchRaw.trim() ? branchRaw.trim() : null;
  const statusLines = statusRaw ? statusRaw.split(/\r?\n/).filter((line) => line.length > 0) : [];
  const dirtyFiles = [];
  for (const line of statusLines) {
    let rel = line.length >= 4 ? line.slice(3) : line.trim();
    const arrow = rel.indexOf(" -> ");
    if (arrow >= 0) rel = rel.slice(arrow + 4);
    rel = rel.replace(/^"|"$/g, "");
    if (rel) dirtyFiles.push(rel.replace(/\\/g, "/"));
  }
  const dirtyTrackedCount = statusLines.length;
  return {
    head,
    branch,
    dirtyTrackedCount,
    dirtyFiles,
    isDirty: dirtyTrackedCount > 0,
  };
}

export function detectCaseCollisions(files) {
  const list = normalizePathList(files);
  const groups = new Map();
  for (const rel of list) {
    const lower = rel.toLowerCase();
    if (!groups.has(lower)) groups.set(lower, []);
    groups.get(lower).push(rel);
  }
  const collisions = [];
  for (const [lower, paths] of groups.entries()) {
    if (paths.length > 1) {
      const unique = [...new Set(paths)].sort(compareCodePoint);
      if (unique.length > 1) collisions.push({ lower, paths: unique });
    }
  }
  collisions.sort((a, b) => compareCodePoint(a.lower, b.lower));
  return collisions;
}

export function detectCaseRenameDrift(currentPaths, previousPaths) {
  const current = normalizePathList(currentPaths);
  const previous = normalizePathList(previousPaths);
  if (previous.length === 0) return [];
  const previousByLower = new Map();
  for (const rel of previous) {
    const lower = rel.toLowerCase();
    if (!previousByLower.has(lower)) previousByLower.set(lower, new Set());
    previousByLower.get(lower).add(rel);
  }
  const drift = [];
  const seen = new Set();
  for (const cur of current) {
    const candidates = previousByLower.get(cur.toLowerCase());
    if (!candidates) continue;
    for (const prev of candidates) {
      if (prev === cur) continue;
      const key = `${cur}\u0000${prev}`;
      if (seen.has(key)) continue;
      seen.add(key);
      drift.push({ current: cur, previous: prev });
    }
  }
  drift.sort((a, b) => compareCodePoint(a.current, b.current) || compareCodePoint(a.previous, b.previous));
  return drift;
}

export function collectWhitelist(repoRoot, { excludeRegexes = [], forceInclude = [], maxFileSize = 25 * 1024 * 1024 } = {}) {
  const root = path.resolve(repoRoot);
  let raw;
  try {
    const result = safeRunGitSync(["ls-files", "--stage", "-z"], {
      cwd: root,
      env: safeCleanGitEnv(),
      encoding: "buffer",
      maxBuffer: DRIVE_SYNC_GIT_MAX_BUFFER,
    });
    if (!result || result.error || result.status !== 0) {
      const detail = result && result.error ? result.error.message : `exit ${result ? result.status : "unknown"}`;
      throw new Error(detail);
    }
    raw = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.from(String(result.stdout || ""), "utf8");
  } catch (err) {
    throw new Error(`git ls-files failed in "${root}": ${err && err.message ? err.message : String(err)}`);
  }
  const entries = raw.toString("utf8").split("\u0000").filter(Boolean);
  const allow = new Set(forceInclude.map((p) => String(p).replace(/\\/g, "/")));
  const files = [];
  const skipped = [];
  const submodules = [];
  const seenRel = new Set();
  let totalBytes = 0;

  for (const entry of entries) {
    const match = entry.match(/^(\d{6}) ([0-9a-fA-F]+) ([0-3])\t([\s\S]*)$/);
    const mode = match ? match[1] : null;
    const rel = (match ? match[4] : entry).replace(/\\/g, "/");
    if (!rel || !safeValidateSafeRelativePath(rel).ok) {
      skipped.push({ path: rel, reason: "unsafe-filename" });
      continue;
    }
    if (seenRel.has(rel)) continue;
    seenRel.add(rel);
    if (mode === "160000") {
      skipped.push({ path: rel, reason: "submodule" });
      submodules.push(rel);
      continue;
    }
    if (mode === "120000") {
      skipped.push({ path: rel, reason: "symlink" });
      continue;
    }
    const lowerRel = rel.toLowerCase();
    if (isLocalConfigOverridePath(lowerRel)) {
      skipped.push({ path: rel, reason: "local-config-override" });
      continue;
    }
    const verdict = classifyTrackedFile(rel);
    const forced = allow.has(rel);
    if (verdict.excluded && !forced) {
      skipped.push({ path: rel, reason: verdict.reason });
      continue;
    }
    if (verdict.excluded && forced && SECRET_PATTERNS.some((rule) => rule.re.test(rel))) {
      skipped.push({ path: rel, reason: "secret-never-overridable" });
      continue;
    }
    if (!forced) {
      let userExcluded = null;
      for (const re of excludeRegexes) {
        if (re.test(rel)) {
          userExcluded = "user-exclude";
          break;
        }
      }
      if (userExcluded) {
        skipped.push({ path: rel, reason: userExcluded });
        continue;
      }
    }
    if (path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) {
      skipped.push({ path: rel, reason: "absolute-path" });
      continue;
    }
    const relative = path.relative(root, path.resolve(root, rel));
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || relative.startsWith("../") || path.isAbsolute(relative)) {
      skipped.push({ path: rel, reason: "escapes-repo" });
      continue;
    }
    const full = path.join(root, rel);
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch {
      skipped.push({ path: rel, reason: "missing" });
      continue;
    }
    if (stat.isSymbolicLink()) {
      skipped.push({ path: rel, reason: "symlink" });
      continue;
    }
    if (!stat.isFile()) {
      skipped.push({ path: rel, reason: "not-a-file" });
      continue;
    }
    if (stat.size > maxFileSize) {
      skipped.push({ path: rel, reason: "too-large" });
      continue;
    }
    files.push({ path: rel, bytes: stat.size });
    totalBytes += stat.size;
  }
  files.sort((a, b) => compareCodePoint(a.path, b.path));
  submodules.sort(compareCodePoint);
  const skippedByReason = {};
  for (const item of skipped) {
    const reason = item && item.reason ? String(item.reason) : "unknown";
    skippedByReason[reason] = (skippedByReason[reason] || 0) + 1;
  }
  const caseCollisions = detectCaseCollisions(files);
  return { files, skipped, skippedByReason, totalBytes, submodules, caseCollisions };
}

export function buildSyncReceipt({
  head = null,
  branch = null,
  dirty = false,
  mode = "copy",
  remote = null,
  files = [],
  bytes = 0,
  skipped = 0,
  skippedByReason = {},
  syncedAt = null,
} = {}) {
  const paths = normalizePathList(files).sort(compareCodePoint);
  for (const relPath of paths) {
    const verdict = safeValidateSafeRelativePath(relPath);
    if (!verdict.ok) throw new Error(`Unsafe relative path "${relPath}" (${verdict.reason}).`);
  }
  const reasons = {};
  if (skippedByReason && typeof skippedByReason === "object") {
    for (const key of Object.keys(skippedByReason).sort(compareCodePoint)) {
      const count = Number(skippedByReason[key]);
      if (Number.isFinite(count) && count >= 0) reasons[key] = Math.floor(count);
    }
  }
  const skippedCount = Array.isArray(skipped) ? skipped.length : (Number.isFinite(Number(skipped)) ? Math.max(0, Math.floor(Number(skipped))) : 0);
  return {
    schemaVersion: SYNC_RECEIPT_SCHEMA_VERSION,
    syncedAt: syncedAt || new Date().toISOString(),
    head: head ? String(head) : null,
    branch: branch ? String(branch) : null,
    dirty: Boolean(dirty),
    mode: String(mode || "copy"),
    remote: remote ? String(remote) : null,
    files: paths.length,
    bytes: Number.isFinite(Number(bytes)) ? Math.max(0, Math.floor(Number(bytes))) : 0,
    skipped: skippedCount,
    skippedByReason: reasons,
    manifestSha256: sha256Hex(paths.join("\n")),
  };
}

function receiptHasOwn(raw, key) {
  return Boolean(raw && typeof raw === "object" && Object.prototype.hasOwnProperty.call(raw, key));
}

function pickReceiptString(raw, keys) {
  for (const key of keys) {
    if (!receiptHasOwn(raw, key)) continue;
    const value = raw[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return null;
}

function receiptCountFrom(value) {
  if (Array.isArray(value)) return value.length;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return Math.floor(value);
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
  }
  return null;
}

function normalizeReceiptFiles(raw) {
  if (receiptHasOwn(raw, "files")) {
    const value = raw.files;
    if (Array.isArray(value)) return value.length;
    if (typeof value === "number") {
      return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
    }
    if (typeof value === "string" && value.trim()) {
      const parsed = Number(value.trim());
      return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : null;
    }
    return null;
  }
  for (const key of ["fileCount", "count"]) {
    if (!receiptHasOwn(raw, key)) continue;
    const count = receiptCountFrom(raw[key]);
    if (count !== null) return count;
  }
  return 0;
}

function normalizeReceiptSkippedByReason(value) {
  const reasons = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return reasons;
  for (const key of Object.keys(value).sort(compareCodePoint)) {
    const count = receiptCountFrom(value[key]);
    if (count !== null) reasons[key] = count;
  }
  return reasons;
}

function normalizeReceiptDirty(value) {
  if (value === true) return true;
  if (value === false) return false;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const lowered = value.trim().toLowerCase();
    return lowered === "true" || lowered === "1" || lowered === "yes";
  }
  return false;
}

function parseReceiptSchemaVersion(raw) {
  if (!receiptHasOwn(raw, "schemaVersion") || raw.schemaVersion === undefined || raw.schemaVersion === null) {
    return { kind: "legacy", original: null, migratedFrom: null };
  }
  const value = raw.schemaVersion;
  if (typeof value === "string" && value.trim() === "") {
    return { kind: "legacy", original: null, migratedFrom: null };
  }
  if (typeof value === "number") {
    if (Number.isInteger(value) && value === 0) return { kind: "legacy", original: 0, migratedFrom: 0 };
    if (Number.isInteger(value) && value === 1) return { kind: "v1", original: 1, migratedFrom: null };
    return { kind: "unsupported", original: value, migratedFrom: null };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "0") return { kind: "legacy", original: 0, migratedFrom: 0 };
    if (trimmed === "1") return { kind: "v1", original: 1, migratedFrom: null };
    if (/^-?\d+$/.test(trimmed)) return { kind: "unsupported", original: Number(trimmed), migratedFrom: null };
    return { kind: "unsupported", original: trimmed, migratedFrom: null };
  }
  return { kind: "unsupported", original: null, migratedFrom: null };
}

// Canonical receipt normalizer/migrator: accepts canonical v1 receipts plus legacy
// receipts (missing schemaVersion, 0, or "0") with historical field aliases:
// head|sha|commit|headSha, syncedAt|timestamp|at|updatedAt,
// manifestSha256|manifest_sha256, bytes|totalBytes, files|fileCount|count.
// Returns metadata separately so only canonical fields are ever written on disk.
export function normalizeSyncReceipt(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      receipt: null,
      legacy: false,
      supported: false,
      schemaVersion: null,
      originalSchemaVersion: null,
      migratedFrom: null,
      error: "malformed",
      code: null,
    };
  }
  const parsed = parseReceiptSchemaVersion(raw);
  if (parsed.kind === "unsupported") {
    return {
      receipt: null,
      legacy: false,
      supported: false,
      schemaVersion: null,
      originalSchemaVersion: parsed.original,
      migratedFrom: null,
      error: "unsupported-schema",
      code: SYNC_RECEIPT_SCHEMA_UNSUPPORTED_CODE,
    };
  }
  const legacy = parsed.kind === "legacy";
  const skippedByReason = normalizeReceiptSkippedByReason(receiptHasOwn(raw, "skippedByReason") ? raw.skippedByReason : null);
  const rawFiles = normalizeReceiptFiles(raw);
  const bytes = receiptCountFrom(receiptHasOwn(raw, "bytes") ? raw.bytes : null)
    ?? receiptCountFrom(receiptHasOwn(raw, "totalBytes") ? raw.totalBytes : null)
    ?? 0;
  let skipped = receiptHasOwn(raw, "skipped") ? receiptCountFrom(raw.skipped) : null;
  if (skipped === null && !receiptHasOwn(raw, "skipped")) {
    skipped = Object.values(skippedByReason).reduce((sum, count) => sum + count, 0);
  }
  if (skipped === null) skipped = 0;
  const receipt = {
    schemaVersion: SYNC_RECEIPT_SCHEMA_VERSION,
    syncedAt: pickReceiptString(raw, ["syncedAt", "timestamp", "at", "updatedAt"]),
    head: pickReceiptString(raw, ["head", "sha", "commit", "headSha"]),
    branch: pickReceiptString(raw, ["branch"]),
    dirty: normalizeReceiptDirty(raw.dirty),
    mode: pickReceiptString(raw, ["mode"]) || "copy",
    remote: pickReceiptString(raw, ["remote"]),
    files: rawFiles,
    bytes,
    skipped,
    skippedByReason,
    manifestSha256: pickReceiptString(raw, ["manifestSha256", "manifest_sha256"]),
  };
  return {
    receipt,
    legacy,
    supported: true,
    schemaVersion: SYNC_RECEIPT_SCHEMA_VERSION,
    originalSchemaVersion: parsed.original,
    migratedFrom: parsed.migratedFrom,
    error: null,
    code: legacy ? SYNC_RECEIPT_LEGACY_SCHEMA_CODE : null,
  };
}

export function inspectLocalSyncReceipt(repoRoot) {
  const root = path.resolve(repoRoot);
  const target = path.join(root, LOCAL_SYNC_RECEIPT_REL);
  const base = {
    present: false,
    readable: false,
    receipt: null,
    legacy: false,
    schemaVersion: null,
    originalSchemaVersion: null,
    migratedFrom: null,
    error: null,
    warning: null,
  };
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch {
    return base;
  }
  if (!stat.isFile() || stat.isSymbolicLink()) {
    return { ...base, present: true, error: "unreadable" };
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(target, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return { ...base, present: true, error: "unreadable" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ...base, present: true, error: "unreadable" };
  }
  const normalized = normalizeSyncReceipt(parsed);
  if (!normalized.supported || !normalized.receipt) {
    const unsupported = normalized.error === "unsupported-schema";
    return {
      ...base,
      present: true,
      readable: false,
      schemaVersion: null,
      originalSchemaVersion: normalized.originalSchemaVersion,
      migratedFrom: null,
      error: unsupported ? "unsupported-schema" : "unreadable",
      warning: unsupported ? SYNC_RECEIPT_SCHEMA_UNSUPPORTED_CODE : null,
    };
  }
  return {
    present: true,
    readable: true,
    receipt: normalized.receipt,
    legacy: normalized.legacy,
    schemaVersion: SYNC_RECEIPT_SCHEMA_VERSION,
    originalSchemaVersion: normalized.originalSchemaVersion,
    migratedFrom: normalized.migratedFrom,
    error: null,
    warning: normalized.legacy ? SYNC_RECEIPT_LEGACY_SCHEMA_CODE : null,
  };
}

export function writeLocalSyncReceipt(repoRoot, receipt) {
  const normalized = normalizeSyncReceipt(receipt);
  if (!normalized.supported || !normalized.receipt) {
    const unsupported = normalized.error === "unsupported-schema";
    const error = new Error(unsupported
      ? `Refusing to write unsupported sync receipt schemaVersion "${String(normalized.originalSchemaVersion)}".`
      : "Refusing to write malformed sync receipt.");
    error.code = unsupported ? SYNC_RECEIPT_SCHEMA_UNSUPPORTED_CODE : "INVALID_SYNC_RECEIPT";
    throw error;
  }
  const root = path.resolve(repoRoot);
  const target = path.join(root, LOCAL_SYNC_RECEIPT_REL);
  safeWriteFileAtomicSync(target, `${asciiJsonStringify(normalized.receipt, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  return target;
}

export function readLocalSyncReceipt(repoRoot) {
  return inspectLocalSyncReceipt(repoRoot).receipt;
}

export function migrateLocalSyncReceipt(repoRoot) {
  const inspected = inspectLocalSyncReceipt(repoRoot);
  if (!inspected.present || !inspected.readable || !inspected.receipt || !inspected.legacy) {
    return { migrated: false, ...inspected };
  }
  const target = writeLocalSyncReceipt(repoRoot, inspected.receipt);
  return { migrated: true, ...inspected, target };
}

function isTempOrDotFile(name) {
  if (!name || name.startsWith(".")) return true;
  if (name === COMPLETE_MARKER_FILE) return true;
  if (/\.(?:tmp|temp|part|swp|swx)(?:\.|$)/i.test(name) || name.endsWith("~")) return true;
  return false;
}

export function buildBundleCompletePayload(bundleDir, { head = null, createdAt = null } = {}) {
  const root = path.resolve(bundleDir);
  const stat = fs.statSync(root);
  if (!stat.isDirectory()) throw new Error(`Bundle path is not a directory: ${root}`);
  const files = [];
  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => compareCodePoint(a.name, b.name));
    for (const entry of entries) {
      if (isTempOrDotFile(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const fileStat = fs.statSync(full);
      const rel = path.relative(root, full).split(path.sep).join("/");
      const verdict = safeValidateSafeRelativePath(rel);
      if (!verdict.ok) throw new Error(`Unsafe bundle relative path "${rel}" (${verdict.reason}).`);
      const content = fs.readFileSync(full);
      files.push({
        path: rel,
        bytes: fileStat.size,
        sha256: createHash("sha256").update(content).digest("hex"),
      });
    }
  }
  walk(root);
  files.sort((a, b) => compareCodePoint(a.path, b.path));
  const totalBytes = files.reduce((sum, row) => sum + row.bytes, 0);
  const manifestSha256 = sha256Hex(files.map((row) => `${row.path}\t${row.sha256}`).join("\n"));
  return {
    schemaVersion: 1,
    createdAt: createdAt || new Date().toISOString(),
    head: head ? String(head) : null,
    fileCount: files.length,
    totalBytes,
    files,
    manifestSha256,
  };
}

export function writeBundleCompleteMarker(bundleDir, opts = {}) {
  const root = path.resolve(bundleDir);
  const payload = buildBundleCompletePayload(root, opts);
  const target = path.join(root, COMPLETE_MARKER_FILE);
  safeWriteFileAtomicSync(target, `${asciiJsonStringify(payload, 2)}\n`, { encoding: "utf8", mode: 0o644 });
  return payload;
}

const MUTATING_DEDUPE_MODES = new Set(["rename", "newest", "oldest", "largest", "smallest", "first", "path"]);

export function isReadOnlyDedupeArgs(args) {
  if (!Array.isArray(args) || args.length < 5) return false;
  const list = args.map(String);
  if (list[0] !== "dedupe") return false;
  let modeCount = 0;
  let mode = null;
  let dryRunCount = 0;
  for (let i = 1; i < list.length; i++) {
    const arg = list[i];
    const lower = arg.toLowerCase();
    if (arg === "--apply" || arg.startsWith("--apply=")) return false;
    if (MUTATING_DEDUPE_MODES.has(lower)) return false;
    if (arg === "--dry-run") {
      dryRunCount += 1;
      continue;
    }
    if (arg === "--dedupe-mode") {
      const value = list[i + 1];
      if (value === undefined) return false;
      modeCount += 1;
      mode = String(value).toLowerCase();
      if (mode !== "list" || MUTATING_DEDUPE_MODES.has(mode)) return false;
      i += 1;
      continue;
    }
    if (arg.startsWith("--dedupe-mode=")) {
      modeCount += 1;
      mode = arg.slice("--dedupe-mode=".length).toLowerCase();
      if (mode !== "list" || MUTATING_DEDUPE_MODES.has(mode)) return false;
    }
  }
  return modeCount === 1 && mode === "list" && dryRunCount > 0;
}

export function assertReadOnlyDedupeArgs(args) {
  if (!isReadOnlyDedupeArgs(args)) {
    const error = new Error("Refusing non-read-only rclone dedupe arguments: dedupe checks must use --dedupe-mode list --dry-run and never --apply or a mutating dedupe mode.");
    error.code = "DEDUPE_ARGS_NOT_READ_ONLY";
    throw error;
  }
  return Array.isArray(args) ? args : [];
}

export function buildDedupeCheckArgs({ remote, configPath = null } = {}) {
  const args = ["dedupe", "--dedupe-mode", "list", "--dry-run", String(remote || "")];
  if (configPath) args.push("--config", String(configPath));
  return Object.freeze(args);
}

export function parseDedupeOutput(output) {
  const lines = String(output ?? "").split(/\r?\n/);
  let headerCount = 0;
  const pathCounts = new Map();
  const pathSamples = [];
  const entries = [];
  for (const rawLine of lines) {
    const line = rawLine.replace(/^\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2}\s+(?:INFO|NOTICE|ERROR|DEBUG|WARNING)\s*:\s*/i, "").trim();
    if (!line) continue;
    const pathNotice = line.match(/^(.+?):\s+(?:found\s+)?(\d+)\s+(?:(?:files?|director(?:y|ies)|dirs?)\s+with\s+duplicate\s+names?|duplicate\s+(?:files?|director(?:y|ies)|dirs?)|duplicates?)\b/i);
    if (pathNotice) {
      const sample = pathNotice[1].trim();
      const count = Number.parseInt(pathNotice[2], 10) || 0;
      if (sample && count > 0) {
        const previousCount = pathCounts.get(sample) || 0;
        if (count > previousCount) pathCounts.set(sample, count);
        if (!pathSamples.includes(sample)) pathSamples.push(sample);
      }
      continue;
    }
    const header = line.match(/^(?:found\s+)?(\d+)\s+(?:(?:files?|director(?:y|ies)|dirs?)\s+with\s+duplicate\s+names?|duplicate\s+(?:files?|director(?:y|ies)|dirs?)|duplicates?)\b/i);
    if (header) {
      headerCount += Number.parseInt(header[1], 10) || 0;
      continue;
    }
    const numbered = line.match(/^\d+\)\s+(.+)$/);
    if (numbered) {
      let sample = numbered[1].trim();
      sample = sample.replace(/\s+\(\s*\d+(?:\.\d+)?\s*(?:bytes?|b|k|m|g|t|ki|mi|gi|ti|kib|mib|gib|tib)?\s*\)$/i, "").trim();
      if (sample) entries.push(sample);
      continue;
    }
    const bullet = line.match(/^[-*]\s+(.+)$/);
    if (bullet) {
      let sample = bullet[1].trim();
      sample = sample.replace(/\s+\(\s*\d+(?:\.\d+)?\s*(?:bytes?|b|k|m|g|t|ki|mi|gi|ti|kib|mib|gib|tib)?\s*\)$/i, "").trim();
      if (sample) entries.push(sample);
    }
  }
  const pathCount = [...pathCounts.values()].reduce((sum, count) => sum + count, 0);
  const duplicateCount = Math.max(headerCount, pathCount, entries.length);
  let samples;
  if (pathSamples.length > 0) {
    const seenSamples = new Set();
    samples = [];
    for (const sample of [...pathSamples, ...entries]) {
      if (seenSamples.has(sample)) continue;
      seenSamples.add(sample);
      samples.push(sample);
      if (samples.length >= 10) break;
    }
  } else {
    samples = entries.slice(0, 10);
  }
  return {
    hasDuplicates: duplicateCount > 0,
    duplicateCount,
    samples,
  };
}

export function writeFileList(files, { dir = os.tmpdir(), name } = {}) {
  for (const file of files) {
    const relPath = file && typeof file === "object" ? file.path : file;
    const verdict = safeValidateSafeRelativePath(relPath);
    if (!verdict.ok) throw new Error(`Unsafe relative path "${relPath}" (${verdict.reason}).`);
    if (isLocalConfigOverridePath(relPath)) {
      throw new Error(`Refusing to add local config override "${relPath}" to --files-from-raw list.`);
    }
  }
  fs.mkdirSync(dir, { recursive: true });
  const fileName = name || `agent-overwatch-files-${process.pid}-${Date.now()}.txt`;
  const target = path.join(dir, fileName);
  const content = `${files.map((f) => (f && typeof f === "object" ? f.path : f)).join("\n")}\n`;
  fs.writeFileSync(target, content, { encoding: "utf8", mode: 0o600 });
  const buffer = fs.readFileSync(target);
  if (buffer.length === 0) throw new Error("Refusing to use an empty --files-from-raw list.");
  if (buffer[0] === 0xef) throw new Error("File list starts with a UTF-8 BOM; rclone would silently skip the first path.");
  if (buffer.includes(0x0d)) throw new Error("File list contains CR; --files-from-raw preserves it as part of the filename.");
  if (buffer.includes(0x00)) throw new Error("File list contains NUL; use --files-from0 if NUL names are required.");
  if (buffer[buffer.length - 1] !== 0x0a) throw new Error("File list must end with a newline.");
  return target;
}

const EMPTY_LOCK_GRACE_MS = 5000;
const MAX_LOCK_RECLAIM_ATTEMPTS = 8;

function createLockFileAtomically(target, jsonPayload) {
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${target}.init.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`;
  fs.writeFileSync(tmp, jsonPayload, { encoding: "utf8", mode: 0o600 });
  try {
    fs.linkSync(tmp, target);
    return true;
  } catch (err) {
    if (err && err.code === "EEXIST") return false;
    if (err && (err.code === "EXDEV" || err.code === "EPERM" || err.code === "ENOTSUP" || err.code === "ENOSYS")) {
      try {
        fs.writeFileSync(target, jsonPayload, { encoding: "utf8", flag: "wx", mode: 0o600 });
        return true;
      } catch (wxErr) {
        if (wxErr && wxErr.code === "EEXIST") return false;
        throw wxErr;
      }
    }
    throw err;
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {}
  }
}

export function acquireSyncLock({
  lockPath,
  waitSec = 0,
  repoRoot = process.cwd(),
  nowMs = null,
  emptyGraceMs = EMPTY_LOCK_GRACE_MS,
  maxAgeMs = DEFAULT_LOCK_MAX_AGE_MS,
  heartbeatMs = DEFAULT_LOCK_HEARTBEAT_MS,
  nonce = createRandomNonce(),
} = {}) {
  const target = lockPath || path.join(os.tmpdir(), LOCK_FILE_NAME);
  const startNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const payload = {
    pid: process.pid,
    host: os.hostname(),
    repo: path.resolve(repoRoot),
    startedAt: new Date(startNowMs).toISOString(),
    tool: "drive-code-sync",
    nonce,
    heartbeatMs,
  };
  const jsonPayload = JSON.stringify(payload);
  const deadline = Date.now() + Math.max(0, waitSec) * 1000;
  let reclaimAttempts = 0;
  for (;;) {
    if (createLockFileAtomically(target, jsonPayload)) {
      return { acquired: true, lockPath: target, pid: process.pid, nonce };
    }
    let existing = null;
    let stat = null;
    try {
      stat = fs.lstatSync(target);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        continue;
      }
    }
    if (stat && stat.isFile() && !stat.isSymbolicLink() && stat.size > 0) {
      try {
        existing = JSON.parse(fs.readFileSync(target, "utf8"));
      } catch {}
    }
    const existingPid = existing && Number.isInteger(existing.pid) ? existing.pid : null;
    const currentNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
    let alive = existingPid ? isPidAlive(existingPid) : false;
    if (alive && Number.isFinite(maxAgeMs) && maxAgeMs > 0) {
      let referenceMs = null;
      if (existing && typeof existing.startedAt === "string") {
        const parsed = Date.parse(existing.startedAt);
        if (Number.isFinite(parsed)) referenceMs = parsed;
      }
      if (referenceMs === null && stat && stat.isFile()) referenceMs = stat.mtimeMs;
      if (referenceMs !== null && currentNowMs - referenceMs > maxAgeMs) alive = false;
    }
    if (!existing && stat && stat.isFile() && !stat.isSymbolicLink()) {
      const ageMs = currentNowMs - stat.mtimeMs;
      if (emptyGraceMs > 0 && ageMs < emptyGraceMs) {
        alive = true;
      }
    }
    if (!alive) {
      reclaimAttempts++;
      const tombstone = `${target}.stale.${process.pid}.${Date.now()}`;
      try {
        fs.renameSync(target, tombstone);
      } catch {}
      try {
        fs.unlinkSync(tombstone);
      } catch {}
      if (reclaimAttempts < MAX_LOCK_RECLAIM_ATTEMPTS && Date.now() < deadline) {
        continue;
      }
      if (createLockFileAtomically(target, jsonPayload)) {
        return { acquired: true, lockPath: target, pid: process.pid, nonce };
      }
      if (Date.now() >= deadline || reclaimAttempts >= MAX_LOCK_RECLAIM_ATTEMPTS) {
        return { acquired: false, lockPath: target, existingPid, existingRepo: existing && existing.repo };
      }
      continue;
    }
    if (Date.now() >= deadline) {
      return { acquired: false, lockPath: target, existingPid, existingRepo: existing && existing.repo };
    }
    sleepSync(Math.min(LOCK_POLL_INTERVAL_MS, Math.max(10, deadline - Date.now())));
  }
}

export function releaseSyncLock(lockPath, { nonce } = {}) {
  if (!lockPath || !fs.existsSync(lockPath)) return;
  try {
    const existing = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (existing.pid === process.pid && (!nonce || existing.nonce === nonce)) fs.unlinkSync(lockPath);
  } catch {}
}

export function inspectSyncLock({ lockPath, nowMs = Date.now() } = {}) {
  const target = lockPath || path.join(os.tmpdir(), LOCK_FILE_NAME);
  try {
    const stat = fs.lstatSync(target);
    if (!stat.isFile() || stat.isSymbolicLink()) return { present: false };
  } catch {
    return { present: false };
  }
  try {
    const existing = JSON.parse(fs.readFileSync(target, "utf8"));
    const pid = Number.isInteger(existing.pid) ? existing.pid : null;
    return {
      present: true,
      alive: Boolean(pid && isPidAlive(pid)),
      pid,
      repo: typeof existing.repo === "string" ? existing.repo : null,
      startedAt: typeof existing.startedAt === "string" ? existing.startedAt : null,
      ageSec: typeof existing.startedAt === "string"
        ? Math.max(0, Math.round((nowMs - Date.parse(existing.startedAt)) / 1000))
        : null,
      nonce: typeof existing.nonce === "string" ? existing.nonce : null,
      heartbeatMs: Number.isFinite(existing.heartbeatMs) ? existing.heartbeatMs : null,
    };
  } catch {
    return { present: true, alive: false, pid: null, repo: null, startedAt: null, ageSec: null, nonce: null, heartbeatMs: null };
  }
}

function normalizeActiveRcloneCount(value) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.floor(value));
  if (Array.isArray(value)) return value.length;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value && typeof value === "object") {
    if (typeof value.count === "number" && Number.isFinite(value.count)) return Math.max(0, Math.floor(value.count));
    if (Array.isArray(value.pids)) return value.pids.length;
  }
  return 0;
}

export function detectActiveRcloneProcesses({ platform = process.platform, runner } = {}) {
  const run = typeof runner === "function"
    ? runner
    : (bin, args) => spawnSync(bin, args, {
      encoding: "utf8",
      timeout: 4000,
      windowsHide: true,
      maxBuffer: PROCESS_PROBE_MAX_BUFFER,
    });
  const invoke = (bin, args) => {
    try {
      const result = run(bin, args);
      if (result !== undefined && result !== null) return result;
    } catch {}
    try {
      const result = run({ command: bin, bin, args });
      if (result !== undefined && result !== null) return result;
    } catch {}
    return null;
  };
  try {
    if (platform === "win32") {
      const res = invoke("tasklist", ["/FI", "IMAGENAME eq rclone.exe", "/FO", "CSV", "/NH"]);
      if (res === null) return 0;
      const stdout = typeof res === "string" ? res : (res && typeof res.stdout === "string" ? res.stdout : "");
      const failed = res && typeof res === "object" && (res.error || (Number.isInteger(res.status) && res.status !== 0));
      if (failed) return 0;
      let count = 0;
      for (const line of stdout.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (/^"rclone\.exe"/i.test(trimmed) || /(?:^|,)"?rclone\.exe"?/i.test(trimmed)) count++;
      }
      return count;
    }
    const res = invoke("pgrep", ["-x", "rclone"]);
    if (res === null) return 0;
    if (res && typeof res === "object" && res.error) return 0;
    const status = res && typeof res === "object" ? res.status : 0;
    if (status === 1) return 0;
    if (status !== undefined && status !== 0) return 0;
    const stdout = typeof res === "string" ? res : (res && typeof res.stdout === "string" ? res.stdout : "");
    return stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).length;
  } catch {
    return 0;
  }
}

export function classifyRcloneError(stderr = "", stdout = "", exitCode = 1) {
  if (exitCode === 0) {
    return { errorKind: "none", retryable: false, advice: "No rclone error." };
  }
  const text = `${String(stderr ?? "")}\n${String(stdout ?? "")}`;
  if (/invalid_grant|token\s+(?:has\s+)?expired|expired\s+token|\b401\b|unauthorized|re-?authenticate|oauth2[^\n]*(?:expired|invalid)|credentials?\s+(?:have\s+)?expired/i.test(text)) {
    return {
      errorKind: "auth-expired",
      retryable: false,
      advice: "rclone authentication expired; re-run rclone config reconnect for the remote.",
    };
  }
  if (/uploadLimitExceeded|upload\s*limit|daily\s+upload|\b750\s*GB\b|storageQuotaExceeded|storage\s*quota|quota[^\n]*storage|stop[-_]on[-_]upload[-_]limit|userRateLimitExceeded[^\n]*(?:upload|750|daily|stop)|(?:upload|750|daily|stop)[^\n]*userRateLimitExceeded/i.test(text)) {
    return {
      errorKind: "upload-limit",
      retryable: false,
      advice: "Google Drive upload limit or 750 GB/day storage quota reached; stop via --drive-stop-on-upload-limit and retry after the quota window resets.",
    };
  }
  if (/userRateLimitExceeded|\brateLimitExceeded\b|rate\s*limit|too\s+many\s+requests|\b429\b|dailyLimitExceeded|userratelimit|quota\s+exceeded\s+for\s+quota\s+metric|queries\s+per\s+minute/i.test(text)) {
    const sharedClientQuota = /\brateLimitExceeded\b/i.test(text) && !/\buserRateLimitExceeded\b/i.test(text);
    return {
      errorKind: "rate-limit",
      retryable: true,
      advice: sharedClientQuota
        ? "Google Drive shared client ID rateLimitExceeded hit; configure a dedicated personal OAuth client_id and retry single-flight after a cool-down."
        : "Google Drive userRateLimitExceeded/rate limit hit; keep single-flight, honor --drive-stop-on-upload-limit if at the 750 GB/day cap, and retry after a cool-down.",
    };
  }
  if (/(?:remote|config|section|directory|file|bucket|object)[^\n]{0,40}\b(?:not\s+found|does\s+not\s+exist)\b|didn'?t\s+find\s+(?:section|remote|directory|file)|couldn'?t\s+find\s+(?:section|remote|directory|file)|(?:couldn'?t|could\s+not|can'?t|cannot)\s+find\s+(?:remote|config|section|directory|file)|no\s+such\s+remote|dirNotFound|\b404\b/i.test(text)) {
    return {
      errorKind: "remote-not-found",
      retryable: false,
      advice: "Verify the remote name, subdirectory, and --config path before retrying.",
    };
  }
  if (/permission\s+denied|accessDenied|\b403\s+forbidden|forbidden|insufficient\s+permissions?|does\s+not\s+have\s+sufficient\s+permissions?|not\s+authorized|\bEACCES\b/i.test(text)) {
    return {
      errorKind: "permission-denied",
      retryable: false,
      advice: "Check Google Drive folder permissions and the OAuth scope for this remote.",
    };
  }
  if (/dial\s+tcp|i\/o\s+timeout|timed?\s*out|\btimeout\b|deadline\s+exceeded|connection\s+refused|connection\s+reset|no\s+such\s+host|network\s+is\s+unreachable|temporary\s+failure|tls\s+handshake|\bEOF\b|broken\s+pipe|\bDNS\b/i.test(text)) {
    return {
      errorKind: "network",
      retryable: true,
      advice: "Transient network failure; verify connectivity and retry.",
    };
  }
  return {
    errorKind: "unknown",
    retryable: false,
    advice: "Inspect rclone stderr before retrying.",
  };
}

export function listRcloneConfigs({ env = process.env, home = os.homedir(), platform = process.platform } = {}) {
  const candidates = [];
  if (env.RCLONE_CONFIG) candidates.push(env.RCLONE_CONFIG);
  if (platform === "win32" && env.APPDATA) candidates.push(path.join(env.APPDATA, "rclone", "rclone.conf"));
  if (env.XDG_CONFIG_HOME) candidates.push(path.join(env.XDG_CONFIG_HOME, "rclone", "rclone.conf"));
  candidates.push(path.join(home, ".config", "rclone", "rclone.conf"));
  if (platform === "win32" && env.LOCALAPPDATA) candidates.push(path.join(env.LOCALAPPDATA, "rclone", "rclone.conf"));
  candidates.push(path.join(home, ".rclone.conf"));
  const found = [];
  const seen = new Set();
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) found.push(candidate);
    } catch {}
  }
  return found;
}

export function rcloneConfigCandidates({ env = process.env, home = os.homedir(), platform = process.platform } = {}) {
  return [
    "--config <path>",
    env.RCLONE_CONFIG ? "RCLONE_CONFIG" : null,
    platform === "win32" && env.APPDATA ? path.join(env.APPDATA, "rclone", "rclone.conf") : null,
    env.XDG_CONFIG_HOME ? path.join(env.XDG_CONFIG_HOME, "rclone", "rclone.conf") : null,
    path.join(home, ".config", "rclone", "rclone.conf"),
    path.join(home, ".rclone.conf"),
  ].filter(Boolean);
}

function effectiveDriveRepoRoot(opts = {}) {
  const candidate = opts && typeof opts === "object"
    ? (opts.repo || opts.repoRoot || opts.cwd)
    : null;
  return path.resolve(typeof candidate === "string" && candidate.trim() ? candidate : process.cwd());
}

function isUsableConfigFile(candidate) {
  try {
    const raw = typeof candidate === "string" ? candidate : String(candidate || "");
    if (!raw) return false;
    return fs.existsSync(raw) && fs.statSync(raw).isFile();
  } catch {
    return false;
  }
}

function isLocalConfigTrackedByGit(repoRoot, localConfigPath) {
  const root = path.resolve(repoRoot);
  const rel = path.relative(root, path.resolve(localConfigPath));
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return false;
  const relPosix = rel.split(path.sep).join("/");
  const result = safeRunGitSync(["ls-files", "--error-unmatch", "--", relPosix], {
    cwd: root,
    env: safeCleanGitEnv(),
    encoding: "utf8",
    maxBuffer: RCLONE_PROBE_MAX_BUFFER,
  });
  return Boolean(result && !result.error && result.status === 0);
}

function readLocalRcloneConfigPath(repoRoot, opts = {}) {
  const localConfigPath = opts && typeof opts.localConfig === "string" && opts.localConfig.trim()
    ? path.resolve(opts.localConfig)
    : path.join(repoRoot, LOCAL_CONFIG_OVERRIDE_FILENAME);
  let stat;
  try {
    stat = fs.lstatSync(localConfigPath);
  } catch {
    return { present: false, configPath: null, error: null };
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return { present: true, configPath: null, error: `${LOCAL_CONFIG_OVERRIDE_FILENAME} must be a regular untracked file to read rcloneConfigPath.` };
  }
  if (isLocalConfigTrackedByGit(repoRoot, localConfigPath)) {
    return { present: true, configPath: null, error: `${LOCAL_CONFIG_OVERRIDE_FILENAME} is tracked by git; remove it from the index and keep rcloneConfigPath in an untracked local file.` };
  }
  let text;
  try {
    text = fs.readFileSync(localConfigPath, "utf8");
  } catch {
    return { present: true, configPath: null, error: `Unable to read rcloneConfigPath from ${LOCAL_CONFIG_OVERRIDE_FILENAME}.` };
  }
  let parsed;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { present: true, configPath: null, error: `${LOCAL_CONFIG_OVERRIDE_FILENAME} is malformed JSON; fix it or pass --config <path>.` };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { present: true, configPath: null, error: `${LOCAL_CONFIG_OVERRIDE_FILENAME} must contain a JSON object.` };
  }
  if (!Object.prototype.hasOwnProperty.call(parsed, "rcloneConfigPath")) {
    return { present: true, configPath: null, error: null };
  }
  const raw = parsed.rcloneConfigPath;
  if (typeof raw !== "string" || !raw.trim()) {
    return { present: true, configPath: null, error: "rcloneConfigPath in .agent-harness.local.json must be a non-empty string." };
  }
  const trimmed = raw.trim();
  const resolved = path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(repoRoot, trimmed);
  if (!isUsableConfigFile(resolved)) {
    return { present: true, configPath: null, error: `rcloneConfigPath in .agent-harness.local.json does not exist or is not a file: ${resolved}` };
  }
  return { present: true, configPath: resolved, error: null };
}

function resolveRcloneConfigDetailed(opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const env = options.env && typeof options.env === "object" ? options.env : process.env;
  const configuredHome = options["home"];
  const home = typeof configuredHome === "string" && configuredHome ? configuredHome : os.homedir();
  const platform = options.platform || process.platform;
  const repoRoot = effectiveDriveRepoRoot(options);
  if (typeof options.config === "string" && options.config) {
    if (!isUsableConfigFile(options.config)) {
      return { configPath: null, source: "cli", error: `--config does not exist: ${options.config}` };
    }
    return { configPath: options.config, source: "cli", error: null };
  }
  const envConfig = typeof env.RCLONE_CONFIG === "string" ? env.RCLONE_CONFIG.trim() : "";
  if (envConfig) {
    if (!isUsableConfigFile(envConfig)) {
      return { configPath: null, source: "env", error: `RCLONE_CONFIG does not exist: ${envConfig}` };
    }
    return { configPath: envConfig, source: "env", error: null };
  }
  const local = readLocalRcloneConfigPath(repoRoot, options);
  if (local.error) return { configPath: null, source: "local-config", error: local.error };
  if (local.configPath) return { configPath: local.configPath, source: "local-config", error: null };
  const found = listRcloneConfigs({ env, home, platform });
  if (found.length === 0) {
    return {
      configPath: null,
      source: "auto",
      error: `No rclone.conf found. Candidates: ${rcloneConfigCandidates({ env, home, platform }).join(" | ")}. Pass --config <path>, set RCLONE_CONFIG, or set rcloneConfigPath in .agent-harness.local.json.`,
    };
  }
  if (found.length > 1) {
    return {
      configPath: null,
      source: "auto",
      error: `Multiple rclone configs found (${found.join(" | ")}); pass --config <path>, set RCLONE_CONFIG, or set rcloneConfigPath in .agent-harness.local.json to choose deliberately.`,
    };
  }
  return { configPath: found[0], source: "auto", error: null };
}

export function resolveRcloneConfig(opts = {}) {
  try {
    const resolved = resolveRcloneConfigDetailed(opts);
    return resolved.configPath || null;
  } catch {
    return null;
  }
}

export function buildChildEnv(env = process.env, platform = process.platform, home = os.homedir()) {
  const out = { ...env };
  // Target-platform separators, never the host's: a simulated win32 environment built on
  // Linux or macOS must still produce backslashes, and a posix environment keeps forward slashes.
  const joinPath = platform === "win32" ? path.win32.join : path.posix.join;
  if (platform === "win32") {
    if (!out.USERPROFILE) out.USERPROFILE = out.HOME || home;
    if (!out.HOME) out.HOME = out.USERPROFILE;
    if (!out.APPDATA && out.USERPROFILE) out.APPDATA = joinPath(out.USERPROFILE, "AppData", "Roaming");
    if (!out.LOCALAPPDATA && out.USERPROFILE) out.LOCALAPPDATA = joinPath(out.USERPROFILE, "AppData", "Local");
    if (!out.TEMP) out.TEMP = os.tmpdir();
    if (!out.TMP) out.TMP = out.TEMP;
  } else {
    if (!out.HOME) out.HOME = home;
    if (!out.XDG_CONFIG_HOME && out.HOME) out.XDG_CONFIG_HOME = joinPath(out.HOME, ".config");
  }
  return out;
}

export function buildRcloneArgs({
  mode = "copy",
  source,
  remote,
  listPath,
  configPath = null,
  transfers = DEFAULT_TRANSFERS,
  checkers = DEFAULT_CHECKERS,
  pacerMinSleep = DEFAULT_PACER_MIN_SLEEP,
  dryRun = false,
  stopOnUploadLimit = true,
} = {}) {
  const verb = mode === "sync" ? "sync" : "copy";
  const args = [verb, source, remote, "--files-from-raw", listPath];
  // rclone rejects mixing --files-from-raw with --exclude/--filter filters; local-config
  // overrides are already excluded in SECRET_PATTERNS, collectWhitelist(), and writeFileList().
  if (verb === "sync") args.push("--delete-excluded");
  args.push(`--transfers=${transfers}`, `--checkers=${checkers}`, "--fast-list");
  args.push(`--drive-pacer-min-sleep=${pacerMinSleep}`, "--tpslimit=8");
  args.push("--stats=30s", "--stats-one-line");
  if (stopOnUploadLimit) args.push("--drive-stop-on-upload-limit");
  if (dryRun) args.push("--dry-run", "-v");
  if (configPath) args.push("--config", configPath);
  return args;
}

export function validateRemote(remote) {
  const value = String(remote || "").trim();
  const match = /^([^:\s]+):(.*)$/.exec(value);
  if (!match) throw new Error('--remote must look like "<remote>:<subdir>" (for example "gdrive:Projects/<Project>/code").');
  const subdir = match[2].replace(/^\/+|\/+$/g, "");
  if (!subdir || subdir === ".") {
    throw new Error("Refusing a remote-root destination; --remote needs a non-empty subdirectory.");
  }
  const segments = subdir.split("/");
  if (segments.some((segment) => segment === "..")) throw new Error("Refusing a --remote subdirectory containing '..'.");
  if (/[<>]/.test(value)) throw new Error("Replace <placeholder> segments in --remote with your real remote path.");
  return `${match[1]}:${subdir}`;
}

export function evaluateGuards({
  fileCount,
  totalBytes,
  maxMiB,
  force = false,
  maxFiles = 50000,
  minFiles = 10,
  lastCount = null,
  minRatio = 0.5,
  dirtyTrackedCount = 0,
  allowDirty = false,
  caseCollisions = [],
}) {
  if (fileCount === 0) {
    return { ok: false, code: "EMPTY_LIST_ABORT", message: "Refusing to sync an empty file list (this would delete or skip the whole remote copy)." };
  }
  if (Number(dirtyTrackedCount) > 0 && !allowDirty) {
    return {
      ok: false,
      code: "DIRTY_TREE_ABORT",
      message: `Refusing to sync ${dirtyTrackedCount} dirty tracked file(s); commit/stash or pass --allow-dirty explicitly (--force never bypasses this guard).`,
    };
  }
  const collisions = Array.isArray(caseCollisions) ? caseCollisions : [];
  if (collisions.length > 0) {
    const sample = collisions
      .slice(0, 3)
      .map((c) => (c && Array.isArray(c.paths) ? c.paths.join(" | ") : String(c)))
      .join("; ");
    return {
      ok: false,
      code: "CASE_COLLISION_ABORT",
      message: `Refusing to sync ${collisions.length} case-insensitive path collision(s): ${sample} (--force never bypasses this guard).`,
    };
  }
  if (fileCount < minFiles && !force) {
    return { ok: false, code: "MIN_FILES_ABORT", message: `Refusing to sync only ${fileCount} files (< --min-files ${minFiles}); pass --force to override.` };
  }
  if (fileCount > maxFiles && !force) {
    return { ok: false, code: "FILE_COUNT_ABORT", message: `Refusing to sync ${fileCount} files (> ${maxFiles}); pass --force to override.` };
  }
  if (Number.isFinite(lastCount) && lastCount > 0 && fileCount < lastCount * minRatio && !force) {
    return {
      ok: false,
      code: "SHRINK_ABORT",
      message: `Refusing to sync ${fileCount} files after a previous ${lastCount} (>50% shrink); pass --force to override.`,
    };
  }
  const maxBytes = maxMiB * 1024 * 1024;
  if (totalBytes > maxBytes && !force) {
    return {
      ok: false,
      code: "PAYLOAD_CAP_ABORT",
      message: `Refusing to sync ${(totalBytes / 1024 ** 2).toFixed(1)} MiB (> ${maxMiB} MiB); pass --force to override.`,
    };
  }
  return { ok: true };
}

export function parseSyncArgs(argv) {
  const opts = {
    repo: process.cwd(),
    remote: null,
    maxMiB: null,
    force: false,
    waitSec: null,
    apply: false,
    json: false,
    keepList: false,
    rclone: "rclone",
    config: null,
    transfers: DEFAULT_TRANSFERS,
    checkers: DEFAULT_CHECKERS,
    pacerMinSleep: DEFAULT_PACER_MIN_SLEEP,
    exclude: [],
    include: [],
    pruneRemote: false,
    minFiles: 10,
    maxFileSizeMiB: 25,
    maxDeletePct: 5,
    allowMassDelete: false,
    dryRun: false,
    help: false,
    allowDirty: false,
    noReceipt: false,
    writeComplete: null,
    skipRcloneCheck: false,
    stopOnUploadLimit: true,
    checkDedupe: false,
    auditWorkspace: false,
    maxDocBytes: DEFAULT_AUDIT_MAX_DOC_BYTES,
    maxDirFiles: DEFAULT_AUDIT_MAX_DIR_FILES,
    strict: false,
    fixture: null,
  };
  const positiveInt = (value, flag) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`--${flag} must be a positive integer (got "${value}").`);
    return parsed;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("-")) throw new Error(`Missing value for ${a}.`);
      i++;
      return value;
    };
    if (a === "--repo") opts.repo = path.resolve(val());
    else if (a === "--remote") opts.remote = val();
    else if (a === "--max-mib") opts.maxMiB = Number(val());
    else if (a === "--wait-sec") opts.waitSec = Number(val());
    else if (a === "--force") opts.force = true;
    else if (a === "--apply") opts.apply = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--keep-list") opts.keepList = true;
    else if (a === "--rclone") opts.rclone = val();
    else if (a === "--config") opts.config = val();
    else if (a === "--transfers") opts.transfers = Number(val());
    else if (a === "--checkers") opts.checkers = Number(val());
    else if (a === "--pacer-min-sleep") opts.pacerMinSleep = val();
    else if (a === "--exclude") opts.exclude.push(new RegExp(val(), "i"));
    else if (a === "--include") opts.include.push(val());
    else if (a === "--prune-remote" || a === "--mirror") opts.pruneRemote = true;
    else if (a === "--min-files") opts.minFiles = Number(val());
    else if (a === "--max-file-size-mib") opts.maxFileSizeMiB = Number(val());
    else if (a === "--max-delete-pct") opts.maxDeletePct = Number(val());
    else if (a === "--allow-mass-delete") opts.allowMassDelete = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--allow-dirty") opts.allowDirty = true;
    else if (a === "--no-receipt") opts.noReceipt = true;
    else if (a === "--write-complete") opts.writeComplete = val();
    else if (a === "--skip-rclone-check") opts.skipRcloneCheck = true;
    else if (a === "--no-stop-on-upload-limit") opts.stopOnUploadLimit = false;
    else if (a === "--drive-stop-on-upload-limit") opts.stopOnUploadLimit = true;
    else if (a === "--check-dedupe") opts.checkDedupe = true;
    else if (a === "--audit-workspace") opts.auditWorkspace = true;
    else if (a === "--max-doc-bytes") opts.maxDocBytes = positiveInt(val(), "max-doc-bytes");
    else if (a === "--max-dir-files") opts.maxDirFiles = positiveInt(val(), "max-dir-files");
    else if (a === "--strict") opts.strict = true;
    else if (a === "--fixture") opts.fixture = path.resolve(val());
    else if (a === "-h" || a === "--help") opts.help = true;
    else throw new Error(`Unknown option "${a}". Run with --help for usage.`);
  }
  return opts;
}

export const SYNC_HELP = [
  "Usage: node scripts/agent/drive-code-sync.mjs --repo <path> --remote <name:subdir> [flags]",
  "       node scripts/agent/drive-code-sync.mjs --write-complete <dir> [--remote <name:subdir> --apply]",
  "       node scripts/agent/drive-code-sync.mjs --audit-workspace --remote <name:subdir> [--max-doc-bytes 51200] [--max-dir-files 25] [--strict] [--json] [--fixture <json>]",
  "",
  "  --apply                 Actually run rclone (default: print the plan only)",
  "  --allow-dirty           Allow --apply with dirty tracked files (default aborts DIRTY_TREE_ABORT)",
  "  --prune-remote          Mirror deletes with `sync --delete-excluded` (default: `copy`, no deletes)",
  "  --max-mib <N>           Payload cap in MiB (default 250, see .agent-harness.json)",
  "  --min-files <N>         Abort below N files (default 10)",
  "  --force                 Override min-files/payload/count/shrink caps (never empty-list/dirty/case-collision guards)",
  "  --wait-sec <N>          Queue behind the machine-wide lock for up to N seconds",
  "  --config <path>         Explicit rclone.conf path (never read or printed; overrides RCLONE_CONFIG and local rcloneConfigPath)",
  "  rcloneConfigPath        Local-only .agent-harness.local.json key (relative to repo root or absolute; never read or printed; tracked .agent-harness.json is ignored)",
  "  --transfers <N>         rclone transfers (default 3)",
  "  --checkers <N>          rclone checkers (default 6)",
  "  --pacer-min-sleep <dur> Google Drive pacer (default 100ms)",
  "  --max-delete-pct <N>    Prune preflight delete ratio (default 5%)",
  "  --allow-mass-delete     Allow a prune above --max-delete-pct after a manual dry run",
  "  --dry-run               Run rclone with --dry-run",
  "  --exclude <regex>       Additional tracked-file exclusion (repeatable)",
  "  --include <path>        Force-include one tracked path (secrets are never overridable)",
  "  --no-receipt            Skip local and remote _DRIVE_SYNC_RECEIPT.json writes after sync",
  "  --write-complete <dir>  Write an atomic _COMPLETE.json marker for a bundle directory",
  "  --skip-rclone-check     Skip the active-rclone process pre-flight check",
  "  --drive-stop-on-upload-limit    Include --drive-stop-on-upload-limit (default)",
  "  --no-stop-on-upload-limit       Omit --drive-stop-on-upload-limit from rclone args",
  "  --check-dedupe          Run read-only `rclone dedupe --dedupe-mode list --dry-run` before --apply (fail-closed)",
  "  --audit-workspace       Read-only workspace hygiene audit via `rclone lsjson` only (never mutates Drive)",
  "  --max-doc-bytes <N>     Audit: max raw .md doc bytes (default 51200)",
  "  --max-dir-files <N>     Audit: max files per research/ directory (default 25)",
  "  --strict                Audit: exit non-zero on findings (advisory exit 0 by default)",
  "  --fixture <json>        Audit: read an offline rclone lsjson snapshot fixture instead of calling rclone",
  "  --json                  Machine-readable summary",
].join("\n");

function syncStatePath(root, remote) {
  const digest = createHash("sha256").update(`${path.resolve(root)}|${remote}`).digest("hex").slice(0, 16);
  return path.join(os.tmpdir(), `agent-overwatch-sync-${digest}.json`);
}

function readSyncState(statePath) {
  try {
    return JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return null;
  }
}

function writeSyncState(statePath, payload) {
  try {
    safeWriteFileAtomicSync(statePath, JSON.stringify(payload), { encoding: "utf8" });
  } catch {}
}

function resolveSyncLockPath(opts) {
  const custom = opts && typeof opts.lockPath === "string" ? opts.lockPath.trim() : "";
  return custom ? path.resolve(custom) : path.join(os.tmpdir(), LOCK_FILE_NAME);
}

function hasReceiptDeleteNotice(output) {
  const escaped = DRIVE_SYNC_RECEIPT_FILE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const noticeRe = new RegExp(`(?:NOTICE|INFO)\\s*:\\s*[^\\n]*${escaped}\\s*:\\s*(?:Skipped delete|Deleted)`, "i");
  return noticeRe.test(String(output || ""));
}

function parseDeletedCount(output) {
  const text = String(output || "");
  const match = /Deleted:\s*(\d+)/i.exec(text);
  if (!match) return null;
  let count = Number(match[1]);
  if (count > 0 && hasReceiptDeleteNotice(text)) count -= 1;
  return count;
}

function checkActiveRcloneGuard(opts) {
  if (opts.skipRcloneCheck) return { skipped: true, active: 0 };
  const detector = typeof opts.rcloneDetector === "function" ? opts.rcloneDetector : detectActiveRcloneProcesses;
  let active = 0;
  try {
    active = normalizeActiveRcloneCount(detector({ platform: process.platform }));
  } catch {
    active = 0;
  }
  return { skipped: false, active };
}

function resolveConfigOrNull(opts) {
  const resolved = resolveRcloneConfigDetailed(opts);
  if (resolved.error) return { error: resolved.error, source: resolved.source };
  return { configPath: resolved.configPath, source: resolved.source };
}

function runWriteComplete(opts) {
  const root = path.resolve(opts.repo || process.cwd());
  const bundleDir = path.resolve(opts.writeComplete);
  let head = null;
  try {
    head = inspectGitSyncState(root).head;
  } catch {
    head = null;
  }
  const remote = opts.remote ? validateRemote(opts.remote) : null;
  const dryRun = Boolean(opts.dryRun);
  const markerPath = path.join(bundleDir, COMPLETE_MARKER_FILE);
  let tempMarkerPath = null;
  const markerPayload = dryRun
    ? buildBundleCompletePayload(bundleDir, { head })
    : writeBundleCompleteMarker(bundleDir, { head });
  const base = {
    repo: root,
    bundle: bundleDir,
    files: markerPayload.fileCount,
    bytes: markerPayload.totalBytes,
    marker: markerPayload,
  };
  if (!opts.remote || !opts.apply) {
    if (dryRun) {
      if (opts.json) console.log(JSON.stringify({ status: "dry-run", ...base }, null, 2));
      else console.log(`Bundle complete dry-run: ${markerPayload.fileCount} files, ${markerPayload.totalBytes} bytes (marker not written)`);
      return 0;
    }
    if (opts.json) console.log(JSON.stringify({ status: "complete", ...base }, null, 2));
    else console.log(`Bundle complete marker written: ${markerPath} (${markerPayload.fileCount} files, ${markerPayload.totalBytes} bytes)`);
    return 0;
  }
  const waitSec = Number.isFinite(opts.waitSec) && opts.waitSec >= 0 ? opts.waitSec : 0;
  const lock = acquireSyncLock({ lockPath: resolveSyncLockPath(opts), waitSec, repoRoot: root });
  if (!lock.acquired) {
    const message = `Another drive sync is running (pid ${lock.existingPid}, repo ${lock.existingRepo || "unknown"}). Re-run with --wait-sec <n> to queue.`;
    if (opts.json) console.log(JSON.stringify({ status: "locked", message, remote, ...base }, null, 2));
    else console.error(`Error: ${message}`);
    return 3;
  }
  const cleanupTempMarker = () => {
    if (tempMarkerPath) {
      try { fs.unlinkSync(tempMarkerPath); } catch {}
      tempMarkerPath = null;
    }
  };
  const signalHandlers = [];
  const installSignalHandlers = () => {
    for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
      const handler = () => {
        cleanupTempMarker();
        try { releaseSyncLock(lock.lockPath, { nonce: lock.nonce }); } catch {}
        process.exit(code);
      };
      process.on(sig, handler);
      signalHandlers.push([sig, handler]);
    }
  };
  const removeSignalHandlers = () => {
    for (const [sig, handler] of signalHandlers) {
      try { process.removeListener(sig, handler); } catch {}
    }
    signalHandlers.length = 0;
  };
  installSignalHandlers();
  try {
    const active = checkActiveRcloneGuard(opts);
    if (active.active > 0) {
      const message = `Detected ${active.active} active rclone process(es); wait for them to finish or pass --skip-rclone-check.`;
      if (opts.json) console.log(JSON.stringify({ status: "aborted", code: "ACTIVE_RCLONE_RUNNING", message, activeRclone: active.active, remote, ...base }, null, 2));
      else console.error(`ABORT (ACTIVE_RCLONE_RUNNING): ${message}`);
      return 3;
    }
    const childEnv = buildChildEnv();
    const version = spawnRcloneSync(opts.rclone, ["version"], {
      encoding: "utf8",
      env: childEnv,
      maxBuffer: RCLONE_PROBE_MAX_BUFFER,
    });
    if (version.error || version.status !== 0) {
      const unsupportedShim = Boolean(version.error && version.error.code === "UNSUPPORTED_SHIM");
      const message = unsupportedShim ? version.error.message : `rclone is not runnable ("${opts.rclone}"). Install rclone or pass --rclone <path>.`;
      const failure = { status: "error", ...(unsupportedShim ? { code: "UNSUPPORTED_SHIM" } : {}), message, remote, ...base };
      if (opts.json) console.log(JSON.stringify(failure, null, 2));
      else console.error(`Error: ${message}`);
      return 4;
    }
    const resolved = resolveConfigOrNull(opts);
    if (resolved.error) {
      if (opts.json) console.log(JSON.stringify({ status: "error", message: resolved.error, remote, ...base }, null, 2));
      else console.error(`Error: ${resolved.error}`);
      return 4;
    }
    const configPath = resolved.configPath;
    const transfers = opts.transfers ?? DEFAULT_TRANSFERS;
    const checkers = opts.checkers ?? DEFAULT_CHECKERS;
    const pacerMinSleep = opts.pacerMinSleep ?? DEFAULT_PACER_MIN_SLEEP;
    const stopOnUploadLimit = opts.stopOnUploadLimit !== false;
    const bundleArgs = ["copy", bundleDir, remote, "--exclude", COMPLETE_MARKER_FILE];
    for (const pattern of [".*", ".*/**", "*.tmp", "*.temp", "*.part", "*.swp", "*.swx", "*~"]) {
      bundleArgs.push("--exclude", pattern);
    }
    bundleArgs.push(
      "--fast-list",
      "--transfers", String(transfers),
      "--checkers", String(checkers),
      "--drive-pacer-min-sleep", String(pacerMinSleep),
      "--tpslimit=8",
    );
    if (stopOnUploadLimit) bundleArgs.push("--drive-stop-on-upload-limit");
    if (dryRun) bundleArgs.push("--dry-run");
    bundleArgs.push("--config", configPath);
    const bundleResult = spawnRcloneSync(opts.rclone, bundleArgs, { encoding: "utf8", env: childEnv, maxBuffer: 32 * 1024 * 1024 });
    if (!opts.json) {
      if (bundleResult.stdout) process.stdout.write(bundleResult.stdout);
      if (bundleResult.stderr) process.stderr.write(bundleResult.stderr);
    }
    const bundleOk = !bundleResult.error && bundleResult.status === 0;
    if (!bundleOk) {
      const classified = classifyRcloneError(bundleResult.stderr || "", bundleResult.stdout || "", bundleResult.status === null ? 1 : bundleResult.status);
      const payload = { status: "failed", exitCode: bundleResult.status, remote, ...base, ...classified };
      if (opts.json) console.log(JSON.stringify(payload, null, 2));
      else console.log(`Bundle upload failed (rclone exit ${payload.exitCode}, ${classified.errorKind}).`);
      return 4;
    }
    let uploadMarkerPath = markerPath;
    if (dryRun) {
      tempMarkerPath = path.join(os.tmpdir(), `agent-overwatch-complete-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}.json`);
      fs.writeFileSync(tempMarkerPath, `${asciiJsonStringify(markerPayload, 2)}\n`, { encoding: "utf8", mode: 0o600 });
      uploadMarkerPath = tempMarkerPath;
    }
    const markerArgs = ["copyto", uploadMarkerPath, `${remote}/${COMPLETE_MARKER_FILE}`];
    markerArgs.push("--drive-pacer-min-sleep", String(pacerMinSleep), "--tpslimit=8");
    if (stopOnUploadLimit) markerArgs.push("--drive-stop-on-upload-limit");
    if (dryRun) markerArgs.push("--dry-run");
    markerArgs.push("--config", configPath);
    const markerResult = spawnRcloneSync(opts.rclone, markerArgs, { encoding: "utf8", env: childEnv, maxBuffer: 32 * 1024 * 1024 });
    if (!opts.json) {
      if (markerResult.stdout) process.stdout.write(markerResult.stdout);
      if (markerResult.stderr) process.stderr.write(markerResult.stderr);
    }
    const markerOk = !markerResult.error && markerResult.status === 0;
    if (!markerOk) {
      const classified = classifyRcloneError(markerResult.stderr || "", markerResult.stdout || "", markerResult.status === null ? 1 : markerResult.status);
      const payload = { status: "failed", exitCode: markerResult.status, remote, ...base, ...classified };
      if (opts.json) console.log(JSON.stringify(payload, null, 2));
      else console.log(`Complete marker upload failed (rclone exit ${payload.exitCode}, ${classified.errorKind}).`);
      return 4;
    }
    if (opts.json) console.log(JSON.stringify({ status: dryRun ? "dry-run" : "uploaded", exitCode: 0, configResolved: true, remote, ...base }, null, 2));
    else console.log(`Bundle uploaded with ${COMPLETE_MARKER_FILE} last: ${markerPayload.fileCount} files, ${markerPayload.totalBytes} bytes (${remote})`);
    return 0;
  } finally {
    removeSignalHandlers();
    cleanupTempMarker();
    releaseSyncLock(lock.lockPath, { nonce: lock.nonce });
  }
}

export function buildAuditWorkspaceRcloneArgs({ remote, configPath = null } = {}) {
  const target = validateRemote(remote);
  const args = ["lsjson", "--recursive", target];
  if (configPath) args.push("--config", configPath);
  return args;
}

export function runAuditWorkspace(opts = {}) {
  const maxDocBytes = Number.isInteger(opts.maxDocBytes) && opts.maxDocBytes > 0 ? opts.maxDocBytes : DEFAULT_AUDIT_MAX_DOC_BYTES;
  const maxDirFiles = Number.isInteger(opts.maxDirFiles) && opts.maxDirFiles > 0 ? opts.maxDirFiles : DEFAULT_AUDIT_MAX_DIR_FILES;
  const strict = Boolean(opts.strict);
  const auditOpts = { maxDocBytes, maxDirFiles };
  const base = { readOnly: true, strict, maxDocBytes, maxDirFiles };
  let snapshot = null;
  let source = "fixture";
  let remote = null;
  if (opts.fixture) {
    try {
      const raw = fs.readFileSync(path.resolve(opts.fixture), "utf8").replace(/^\uFEFF/, "");
      snapshot = JSON.parse(raw);
    } catch (err) {
      const message = `Failed to read --fixture JSON: ${err && err.message ? err.message : String(err)}`;
      if (opts.json) console.log(JSON.stringify({ status: "error", ok: false, code: "DRIVE_AUDIT_FIXTURE_ERROR", message, ...base }, null, 2));
      else console.error(`Error (DRIVE_AUDIT_FIXTURE_ERROR): ${message}`);
      return 4;
    }
  } else {
    source = "remote";
    remote = validateRemote(opts.remote);
    const resolvedConfig = resolveConfigOrNull(opts);
    if (resolvedConfig.error) {
      if (opts.json) console.log(JSON.stringify({ status: "error", ok: false, code: "DRIVE_AUDIT_CONFIG_ERROR", message: resolvedConfig.error, remote, ...base }, null, 2));
      else console.error(`Error (DRIVE_AUDIT_CONFIG_ERROR): ${resolvedConfig.error}`);
      return 4;
    }
    const childEnv = buildChildEnv();
    const args = buildAuditWorkspaceRcloneArgs({ remote, configPath: resolvedConfig.configPath });
    const result = spawnRcloneSync(opts.rclone || "rclone", args, { encoding: "utf8", env: childEnv, maxBuffer: 64 * 1024 * 1024 });
    if (result.error || result.status !== 0) {
      const exitCode = result.error ? 1 : (result.status === null ? 1 : result.status);
      const classified = classifyRcloneError(result.stderr || "", result.stdout || "", exitCode);
      const message = `rclone lsjson workspace audit failed (exit ${exitCode}, ${classified.errorKind}).`;
      if (opts.json) {
        console.log(JSON.stringify({ status: "error", ok: false, code: "DRIVE_AUDIT_RCLONE_FAILED", message, exitCode: result.status, remote, ...classified, ...base }, null, 2));
      } else {
        console.error(`Error (DRIVE_AUDIT_RCLONE_FAILED): ${message}${classified.advice ? ` ${classified.advice}` : ""}`);
      }
      return 4;
    }
    try {
      snapshot = JSON.parse(String(result.stdout || "").replace(/^\uFEFF/, ""));
    } catch (err) {
      const message = `Failed to parse rclone lsjson output: ${err && err.message ? err.message : String(err)}`;
      if (opts.json) console.log(JSON.stringify({ status: "error", ok: false, code: "DRIVE_AUDIT_PARSE_FAILED", message, remote, ...base }, null, 2));
      else console.error(`Error (DRIVE_AUDIT_PARSE_FAILED): ${message}`);
      return 4;
    }
  }
  const report = auditDriveWorkspace(snapshot, auditOpts);
  const exitCode = report.ok || !strict ? 0 : 2;
  const payload = {
    status: report.ok ? "clean" : "findings",
    ok: report.ok,
    source,
    ...(remote ? { remote } : {}),
    ...base,
    exitCode,
    entries: report.entries,
    files: report.files,
    ignoredUnsafeEntries: report.ignoredUnsafeEntries,
    counts: report.counts,
    findings: report.findings,
  };
  if (opts.json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`Drive workspace audit (read-only via rclone lsjson only): ${report.ok ? "clean" : `${report.findings.length} finding(s)`} (${report.files} files scanned, maxDocBytes=${maxDocBytes}, maxDirFiles=${maxDirFiles}).`);
    for (const finding of report.findings) {
      console.log(`  [${finding.code}] ${finding.path}: ${finding.detail}`);
    }
    if (!report.ok && !strict) {
      console.log("Advisory mode: findings keep exit 0; re-run with --strict to fail on findings.");
    }
  }
  return exitCode;
}

export function runSync(opts) {
  if (opts && opts.auditWorkspace) return runAuditWorkspace(opts);
  if (opts && opts.writeComplete) return runWriteComplete(opts);
  const cfg = loadHarnessConfig(opts.repo);
  const maxMiB = Number.isFinite(opts.maxMiB) && opts.maxMiB > 0
    ? opts.maxMiB
    : (Number.isFinite(Number(cfg.driveSyncMaxMiB)) ? Number(cfg.driveSyncMaxMiB) : DEFAULT_MAX_MIB);
  const waitSec = Number.isFinite(opts.waitSec) && opts.waitSec >= 0
    ? opts.waitSec
    : (Number.isFinite(Number(cfg.driveSyncWaitSec)) ? Number(cfg.driveSyncWaitSec) : 0);
  const remote = validateRemote(opts.remote);

  const root = path.resolve(opts.repo);
  const gitState = inspectGitSyncState(root);
  const whitelist = collectWhitelist(root, {
    excludeRegexes: opts.exclude,
    forceInclude: opts.include,
    maxFileSize: (Number.isFinite(opts.maxFileSizeMiB) ? opts.maxFileSizeMiB : 25) * 1024 * 1024,
  });
  const statePath = syncStatePath(root, remote);
  const previous = readSyncState(statePath);
  const previousPaths = previous && Array.isArray(previous.paths)
    ? previous.paths.filter((relPath) => typeof relPath === "string" && safeValidateSafeRelativePath(relPath).ok)
    : [];
  const currentPaths = whitelist.files.map((f) => f.path);
  const caseRenameDrift = detectCaseRenameDrift(currentPaths, previousPaths);
  const guard = evaluateGuards({
    fileCount: whitelist.files.length,
    totalBytes: whitelist.totalBytes,
    maxMiB,
    force: opts.force,
    minFiles: Number.isFinite(opts.minFiles) ? opts.minFiles : 10,
    lastCount: previous && Number.isFinite(previous.files) ? previous.files : null,
    dirtyTrackedCount: gitState.dirtyTrackedCount,
    allowDirty: Boolean(opts.allowDirty) || !opts.apply,
    caseCollisions: whitelist.caseCollisions,
  });
  const mode = opts.pruneRemote ? "sync" : "copy";
  const warningCodes = mode === "copy" && caseRenameDrift.length > 0 ? ["CASE_RENAME_DRIFT"] : [];
  const base = {
    repo: root,
    remote,
    mode,
    files: whitelist.files.length,
    skipped: whitelist.skipped.length,
    skippedByReason: whitelist.skippedByReason,
    submodules: whitelist.submodules,
    caseCollisions: whitelist.caseCollisions,
    bytes: whitelist.totalBytes,
    mib: Number((whitelist.totalBytes / 1024 ** 2).toFixed(2)),
    maxMiB,
    git: gitState,
  };
  if (!guard.ok) {
    const failure = { status: "aborted", code: guard.code, message: guard.message, ...base };
    if (opts.json) console.log(JSON.stringify(failure, null, 2));
    else console.error(`ABORT (${guard.code}): ${guard.message}`);
    return 2;
  }
  if (!opts.apply) {
    const planResolved = resolveConfigOrNull(opts);
    if (planResolved.error) {
      if (opts.json) console.log(JSON.stringify({ status: "error", message: planResolved.error, ...base }, null, 2));
      else console.error(`Error: ${planResolved.error}`);
      return 4;
    }
    const planConfigPath = planResolved.configPath;
    const dirtyWarning = gitState.isDirty
      ? `Working tree has ${gitState.dirtyTrackedCount} dirty tracked file(s); --apply aborts with DIRTY_TREE_ABORT unless --allow-dirty is passed.`
      : null;
    const plan = {
      status: "plan",
      ...base,
      ...(dirtyWarning ? { dirtyWarning } : {}),
      caseRenameDrift,
      warnings: warningCodes,
      transfers: opts.transfers ?? DEFAULT_TRANSFERS,
      checkers: opts.checkers ?? DEFAULT_CHECKERS,
      pacerMinSleep: opts.pacerMinSleep ?? DEFAULT_PACER_MIN_SLEEP,
      stopOnUploadLimit: opts.stopOnUploadLimit !== false,
      previousFiles: previous && Number.isFinite(previous.files) ? previous.files : null,
      command: ["rclone", ...buildRcloneArgs({
        mode,
        source: root,
        remote,
        listPath: "<list>",
        configPath: planConfigPath,
        transfers: opts.transfers ?? DEFAULT_TRANSFERS,
        checkers: opts.checkers ?? DEFAULT_CHECKERS,
        pacerMinSleep: opts.pacerMinSleep ?? DEFAULT_PACER_MIN_SLEEP,
        stopOnUploadLimit: opts.stopOnUploadLimit !== false,
      })],
      ...(opts.checkDedupe ? { checkDedupe: true, dedupeCommand: ["rclone", ...buildDedupeCheckArgs({ remote, configPath: planConfigPath })] } : {}),
    };
    if (opts.json) console.log(JSON.stringify(plan, null, 2));
    else {
      console.log(`Drive sync plan (${mode}): ${base.files} tracked files, ${base.mib} MiB (cap ${maxMiB} MiB), ${base.skipped} filtered out`);
      if (base.submodules.length > 0) console.log(`  Submodules skipped: ${base.submodules.join(", ")}`);
      if (Object.keys(base.skippedByReason).length > 0) {
        const reasons = Object.keys(base.skippedByReason).sort().map((k) => `${k}=${base.skippedByReason[k]}`).join(", ");
        console.log(`  Skipped by reason: ${reasons}`);
      }
      if (dirtyWarning) console.log(`  Warning (dirty tree): ${dirtyWarning}`);
      if (warningCodes.includes("CASE_RENAME_DRIFT")) {
        console.log(`  WARNING (CASE_RENAME_DRIFT): ${caseRenameDrift.length} case-only rename(s) detected; use --prune-remote to remove stale remote casing.`);
      }
      console.log(`  ${plan.command.join(" ")}`);
      console.log("Plan only. Re-run with --apply to execute rclone.");
    }
    return 0;
  }

  const lock = acquireSyncLock({ lockPath: resolveSyncLockPath(opts), waitSec, repoRoot: root });
  if (!lock.acquired) {
    const message = `Another drive sync is running (pid ${lock.existingPid}, repo ${lock.existingRepo || "unknown"}). Re-run with --wait-sec <n> to queue.`;
    if (opts.json) console.log(JSON.stringify({ status: "locked", message, ...base }, null, 2));
    else console.error(`Error: ${message}`);
    return 3;
  }

  let listPath = null;
  let receiptTempPath = null;
  const cleanupTemps = (forceList = false) => {
    if (listPath && (!opts.keepList || forceList)) {
      try { fs.unlinkSync(listPath); } catch {}
    }
    if (receiptTempPath) {
      try { fs.unlinkSync(receiptTempPath); } catch {}
      receiptTempPath = null;
    }
  };
  const signalHandlers = [];
  for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
    const handler = () => {
      cleanupTemps(true);
      try { releaseSyncLock(lock.lockPath, { nonce: lock.nonce }); } catch {}
      process.exit(code);
    };
    process.on(sig, handler);
    signalHandlers.push([sig, handler]);
  }
  const removeSignalHandlers = () => {
    for (const [sig, handler] of signalHandlers) {
      try { process.removeListener(sig, handler); } catch {}
    }
    signalHandlers.length = 0;
  };

  try {
    const active = checkActiveRcloneGuard(opts);
    if (active.active > 0) {
      const message = `Detected ${active.active} active rclone process(es); wait for them to finish or pass --skip-rclone-check.`;
      const failure = { status: "aborted", code: "ACTIVE_RCLONE_RUNNING", message, activeRclone: active.active, ...base };
      if (opts.json) console.log(JSON.stringify(failure, null, 2));
      else console.error(`ABORT (ACTIVE_RCLONE_RUNNING): ${message}`);
      return 3;
    }

    const childEnv = buildChildEnv();
    const version = spawnRcloneSync(opts.rclone, ["version"], {
      encoding: "utf8",
      env: childEnv,
      maxBuffer: RCLONE_PROBE_MAX_BUFFER,
    });
    if (version.error || version.status !== 0) {
      const unsupportedShim = Boolean(version.error && version.error.code === "UNSUPPORTED_SHIM");
      const message = unsupportedShim ? version.error.message : `rclone is not runnable ("${opts.rclone}"). Install rclone or pass --rclone <path>.`;
      const failure = { status: "error", ...(unsupportedShim ? { code: "UNSUPPORTED_SHIM" } : {}), message, ...base };
      if (opts.json) console.log(JSON.stringify(failure, null, 2));
      else console.error(`Error: ${message}`);
      return 4;
    }

    const resolved = resolveConfigOrNull(opts);
    if (resolved.error) {
      if (opts.json) console.log(JSON.stringify({ status: "error", message: resolved.error, ...base }, null, 2));
      else console.error(`Error: ${resolved.error}`);
      return 4;
    }
    const configPath = resolved.configPath;

    if (opts.checkDedupe) {
      let dedupeArgs;
      try {
        dedupeArgs = assertReadOnlyDedupeArgs(buildDedupeCheckArgs({ remote, configPath }));
      } catch (err) {
        const message = err && err.message ? err.message : String(err);
        const failure = { status: "error", code: "DEDUPE_ARGS_NOT_READ_ONLY", message, ...base };
        if (opts.json) console.log(JSON.stringify(failure, null, 2));
        else console.error(`Error (${failure.code}): ${message}`);
        return 4;
      }
      const dedupe = spawnRcloneSync(opts.rclone, dedupeArgs, { encoding: "utf8", env: childEnv, maxBuffer: 16 * 1024 * 1024 });
      const dedupeOutput = `${dedupe.stdout || ""}\n${dedupe.stderr || ""}`;
      const parsed = parseDedupeOutput(dedupeOutput);
      if (parsed.hasDuplicates) {
        const message = `rclone dedupe found ${parsed.duplicateCount} duplicate file(s); resolve them before syncing${parsed.samples.length ? ` (${parsed.samples.slice(0, 3).join(", ")})` : ""}.`;
        const failure = { status: "aborted", code: "DRIVE_DUPLICATES_DETECTED", message, duplicateCount: parsed.duplicateCount, samples: parsed.samples, ...base };
        if (opts.json) console.log(JSON.stringify(failure, null, 2));
        else console.error(`ABORT (DRIVE_DUPLICATES_DETECTED): ${message}`);
        return 2;
      }
      if (dedupe.error || (Number.isInteger(dedupe.status) && dedupe.status !== 0)) {
        const exitCode = dedupe.status === null || dedupe.status === undefined ? 1 : dedupe.status;
        const classified = classifyRcloneError(dedupe.stderr || "", dedupe.stdout || "", exitCode);
        const message = `rclone dedupe check failed (exit ${exitCode}, ${classified.errorKind}); refusing to sync.`;
        const failure = { status: "error", code: "DRIVE_DEDUPE_CHECK_FAILED", message, exitCode, ...classified, ...base };
        if (opts.json) console.log(JSON.stringify(failure, null, 2));
        else console.error(`Error (${failure.code}): ${message}`);
        return 4;
      }
    }

    listPath = writeFileList(whitelist.files);
    if (mode === "sync") {
      const preflightArgs = buildRcloneArgs({
        mode,
        source: root,
        remote,
        listPath,
        configPath,
        transfers: opts.transfers ?? DEFAULT_TRANSFERS,
        checkers: opts.checkers ?? DEFAULT_CHECKERS,
        pacerMinSleep: opts.pacerMinSleep ?? DEFAULT_PACER_MIN_SLEEP,
        dryRun: true,
        stopOnUploadLimit: opts.stopOnUploadLimit !== false,
      });
      const preflight = spawnRcloneSync(opts.rclone, preflightArgs, { encoding: "utf8", env: childEnv, maxBuffer: 32 * 1024 * 1024 });
      const deleted = parseDeletedCount(`${preflight.stdout || ""}\n${preflight.stderr || ""}`);
      const limit = Math.max(1, Math.ceil(whitelist.files.length * (Number.isFinite(opts.maxDeletePct) ? opts.maxDeletePct : 5) / 100));
      if (preflight.status !== 0) {
        const message = `Prune preflight failed (rclone exit ${preflight.status}); refusing to delete.`;
        if (opts.json) console.log(JSON.stringify({ status: "aborted", code: "PRUNE_PREFLIGHT_FAILED", message, ...base }, null, 2));
        else console.error(`ABORT: ${message}`);
        return 2;
      }
      if (deleted === null) {
        const message = "Could not read a Deleted: count from the prune preflight; refusing to delete. Pass --force only after a manual dry run.";
        if (!opts.force) {
          if (opts.json) console.log(JSON.stringify({ status: "aborted", code: "DELETE_UNVERIFIED", message, ...base }, null, 2));
          else console.error(`ABORT: ${message}`);
          return 2;
        }
      } else if (deleted > limit) {
        const message = `Prune preflight would delete ${deleted} remote files (> ${limit}, ${opts.maxDeletePct}% of ${whitelist.files.length}). Use --allow-mass-delete if intended.`;
        if (!opts.allowMassDelete) {
          if (opts.json) console.log(JSON.stringify({ status: "aborted", code: "DELETE_RATIO_ABORT", message, deleted, ...base }, null, 2));
          else console.error(`ABORT: ${message}`);
          return 2;
        }
      }
    }

    const args = buildRcloneArgs({
      mode,
      source: root,
      remote,
      listPath,
      configPath,
      transfers: opts.transfers ?? DEFAULT_TRANSFERS,
      checkers: opts.checkers ?? DEFAULT_CHECKERS,
      pacerMinSleep: opts.pacerMinSleep ?? DEFAULT_PACER_MIN_SLEEP,
      dryRun: Boolean(opts.dryRun),
      stopOnUploadLimit: opts.stopOnUploadLimit !== false,
    });
    const result = spawnRcloneSync(opts.rclone, args, { encoding: "utf8", env: childEnv, maxBuffer: 32 * 1024 * 1024 });
    if (!opts.json) {
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
    const exitCode = result.status === null || result.status === undefined ? (result.error ? 1 : 0) : result.status;
    const ok = !result.error && exitCode === 0;
    const receiptInfo = { written: false, uploaded: false };
    if (ok && !opts.dryRun) {
      const syncedAt = new Date().toISOString();
      const receipt = buildSyncReceipt({
        head: gitState.head,
        branch: gitState.branch,
        dirty: gitState.isDirty,
        mode,
        remote,
        files: whitelist.files,
        bytes: whitelist.totalBytes,
        skipped: whitelist.skipped,
        skippedByReason: whitelist.skippedByReason,
        syncedAt,
      });
      writeSyncState(statePath, {
        repo: root,
        remote,
        files: whitelist.files.length,
        bytes: whitelist.totalBytes,
        paths: currentPaths,
        at: syncedAt,
      });
      if (!opts.noReceipt) {
        try {
          writeLocalSyncReceipt(root, receipt);
          receiptInfo.written = true;
        } catch {}
        const tmp = path.join(os.tmpdir(), `agent-overwatch-receipt-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}.json`);
        receiptTempPath = tmp;
        try {
          fs.writeFileSync(tmp, `${asciiJsonStringify(receipt, 2)}\n`, { encoding: "utf8", mode: 0o600 });
          const receiptArgs = ["copyto", tmp, `${remote}/${DRIVE_SYNC_RECEIPT_FILE}`];
          if (configPath) receiptArgs.push("--config", configPath);
          const receiptUpload = spawnRcloneSync(opts.rclone, receiptArgs, { encoding: "utf8", env: childEnv, maxBuffer: 16 * 1024 * 1024 });
          receiptInfo.uploaded = !receiptUpload.error && receiptUpload.status === 0;
        } catch {
          receiptInfo.uploaded = false;
        } finally {
          try { fs.unlinkSync(tmp); } catch {}
          receiptTempPath = null;
        }
      }
    }
    if (ok && !opts.dryRun && !opts.noReceipt && receiptInfo.uploaded === false) {
      if (!warningCodes.includes("RECEIPT_UPLOAD_FAILED")) warningCodes.push("RECEIPT_UPLOAD_FAILED");
    }
    const failureClass = ok ? null : classifyRcloneError(result.stderr || "", result.stdout || "", exitCode);
    const payload = {
      status: ok ? (opts.dryRun ? "dry-run" : "synced") : "failed",
      exitCode,
      configResolved: Boolean(configPath),
      ...base,
      caseRenameDrift,
      warnings: warningCodes,
      ...(ok ? { receipt: receiptInfo } : { ...failureClass }),
    };
    if (opts.json) console.log(JSON.stringify(payload, null, 2));
    else {
      console.log(`Drive sync ${payload.status}: ${base.files} files, ${base.mib} MiB (${mode}, rclone exit ${payload.exitCode})`);
      if (base.submodules.length > 0) console.log(`  Submodules skipped: ${base.submodules.join(", ")}`);
      if (Object.keys(base.skippedByReason).length > 0) {
        const reasons = Object.keys(base.skippedByReason).sort().map((k) => `${k}=${base.skippedByReason[k]}`).join(", ");
        console.log(`  Skipped by reason: ${reasons}`);
      }
      if (!ok && failureClass) console.log(`  errorKind=${failureClass.errorKind} retryable=${failureClass.retryable} advice=${failureClass.advice}`);
      if (warningCodes.includes("CASE_RENAME_DRIFT")) {
        console.log(`  WARNING (CASE_RENAME_DRIFT): ${caseRenameDrift.length} case-only rename(s) detected; use --prune-remote to remove stale remote casing.`);
      }
      if (warningCodes.includes("RECEIPT_UPLOAD_FAILED")) {
        console.log(`  WARNING (RECEIPT_UPLOAD_FAILED): remote ${DRIVE_SYNC_RECEIPT_FILE} upload failed; local receipt written=${receiptInfo.written}.`);
      }
    }
    return ok ? 0 : 4;
  } finally {
    removeSignalHandlers();
    cleanupTemps(false);
    releaseSyncLock(lock.lockPath, { nonce: lock.nonce });
  }
}

if (isMainModule(import.meta.url)) {
  try {
    const opts = parseSyncArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(SYNC_HELP);
      process.exit(0);
    }
    process.exit(runSync(opts));
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
