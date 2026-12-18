#!/usr/bin/env node
// Shared harness-agnostic configuration & runtime identity helpers (zero dependencies).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_GIT_MAX_BUFFER,
  GIT_INHERITED_ENV_KEYS,
  cleanGitEnv,
  validateSafeRelativePath,
} from "./fs-git-safety.mjs";

export { GIT_INHERITED_ENV_KEYS, cleanGitEnv };
export { DEFAULT_BUILD_EXCLUDE_PATTERNS } from "./fs-git-safety.mjs";

const GENERIC_NAMES = new Set(["user", "admin", "administrator", "root", "runner", "ubuntu", "git", "dev", "test"]);

// Canonical installed helper list. It lives here because harness-config.mjs is itself always
// copied into <repo>/scripts/agent/, so installed projects can detect every missing helper
// without importing package-only installer code.
export const TOOL_FILES = [
  "fs-git-safety.mjs",
  "harness-config.mjs",
  "control-plane.mjs",
  "cli-ux.mjs",
  "privacy-scan.mjs",
  "inbox-watchdog.mjs",
  "query-reqs.mjs",
  "code-outline.mjs",
  "record-prompt.mjs",
  "audit-guard.mjs",
  "living-doc-archive.mjs",
  "opencode-ctl.mjs",
  "t3-ctl.mjs",
  "model-resolver.mjs",
  "skills-sync.mjs",
  "swarm-plan.mjs",
  "drive-code-sync.mjs",
  "overwatch.mjs",
];

// Core toolset installed when cockpit === "t3" (omits non-T3 tools such as opencode-ctl.mjs
// and legacy inbox-watchdog.mjs unless explicitly opted in).
export const T3_CORE_TOOL_FILES = [
  "fs-git-safety.mjs",
  "harness-config.mjs",
  "control-plane.mjs",
  "cli-ux.mjs",
  "privacy-scan.mjs",
  "query-reqs.mjs",
  "code-outline.mjs",
  "record-prompt.mjs",
  "audit-guard.mjs",
  "living-doc-archive.mjs",
  "t3-ctl.mjs",
  "model-resolver.mjs",
  "skills-sync.mjs",
  "swarm-plan.mjs",
  "drive-code-sync.mjs",
  "overwatch.mjs",
];

export const LEGACY_TOOL_FILES = [
  "inbox-watchdog.mjs",
  "opencode-ctl.mjs",
];

export const COCKPITS = new Set([
  "t3",
  "opencode",
  "antigravity",
  "claude-code",
  "kilo",
  "codex",
  "generic",
  "all",
]);

export const T3_MODES = new Set(["mcp", "cli", "auto", "disabled"]);

export const MANIFEST_FILENAME = ".agent-harness.manifest.json";
export const MANIFEST_SCHEMA_VERSION = 1;

export const MANAGED_BLOCK_END = "<!-- overwatch:managed:end -->";
const MANAGED_START_LINE_RE = /^ {0,3}<!--\s*overwatch:managed:start(?:\s+version="([^"\r\n>]*)")?\s*-->[ \t]*$/;
const MANAGED_END_LINE_RE = /^ {0,3}<!--\s*overwatch:managed:end\s*-->[ \t]*$/;
const INDENTED_CODE_LINE_RE = /^(?: {4}|\t)/;
const RAW_START_MARKER_RE = /<!--\s*overwatch:managed:start\b/i;
const RAW_END_MARKER_RE = /<!--\s*overwatch:managed:end\b/i;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;

// CommonMark 6.1 inline code span stripper. An opening run of exactly N backticks is closed
// only by the next run of exactly N backticks, so a double-backtick span such as
// `` ``a `<!-- overwatch:managed:start -->` b`` `` is removed wholesale instead of leaking
// its inner single-backtick sequences and HTML comment markers into prose checks.
export function stripInlineCodeSpans(text) {
  const source = String(text || "");
  const out = [];
  let i = 0;
  while (i < source.length) {
    if (source[i] !== "`") {
      out.push(source[i]);
      i++;
      continue;
    }
    let openLen = 0;
    while (i + openLen < source.length && source[i + openLen] === "`") openLen++;
    let search = i + openLen;
    let closeAt = -1;
    while (search < source.length) {
      const tick = source.indexOf("`", search);
      if (tick === -1) break;
      let closeLen = 0;
      while (tick + closeLen < source.length && source[tick + closeLen] === "`") closeLen++;
      if (closeLen === openLen) {
        closeAt = tick;
        break;
      }
      search = tick + closeLen;
    }
    if (closeAt === -1) {
      out.push(source.slice(i, i + openLen));
      i += openLen;
      continue;
    }
    i = closeAt + openLen;
  }
  return out.join("");
}

function stepMarkdownFence(line, currentFence) {
  if (!currentFence) {
    const openMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (!openMatch) return { fence: null, isDelimiter: false };
    const ch = openMatch[1][0];
    const info = openMatch[2] || "";
    if (ch === "`" && info.includes("`")) return { fence: null, isDelimiter: false };
    return { fence: { ch, len: openMatch[1].length }, isDelimiter: true };
  }
  const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
  if (closeMatch && closeMatch[1][0] === currentFence.ch && closeMatch[1].length >= currentFence.len) {
    return { fence: null, isDelimiter: true };
  }
  return { fence: currentFence, isDelimiter: false };
}

function detectDominantEol(text) {
  const raw = String(text || "");
  const crlfCount = (raw.match(/\r\n/g) || []).length;
  const lfOnlyCount = (raw.replace(/\r\n/g, "").match(/\n/g) || []).length;
  return crlfCount > lfOnlyCount ? "\r\n" : "\n";
}

function isRelativeEscape(rel) {
  return rel === ".." || rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || path.isAbsolute(rel);
}

function isPathWithinDir(parentReal, childReal) {
  const normParent = process.platform === "win32" ? parentReal.toLowerCase() : parentReal;
  const normChild = process.platform === "win32" ? childReal.toLowerCase() : childReal;
  const rel = path.relative(normParent, normChild);
  return rel !== "" && !isRelativeEscape(rel);
}

export function isValidManifestRelPath(relKey) {
  if (typeof relKey !== "string" || relKey.length === 0) return false;
  if (relKey.includes("\0") || relKey.includes("\\")) return false;
  if (relKey.startsWith("/") || path.isAbsolute(relKey) || path.win32.isAbsolute(relKey) || /^[A-Za-z]:/.test(relKey)) {
    return false;
  }
  const normalized = path.posix.normalize(relKey);
  if (normalized !== relKey) return false;
  if (!normalized.startsWith("scripts/agent/") || normalized.length <= "scripts/agent/".length) return false;
  const parts = normalized.split("/");
  if (parts.some((p) => !p || p === "." || p === "..")) return false;
  if (!validateSafeRelativePath(normalized).ok) return false;
  return true;
}

export function resolveToolFilesForCockpit(cockpit = "t3", { includeLegacy = false } = {}) { // default-on-allow: legacy non-T3 tools require explicit --include-legacy opt-in
  if (cockpit === "t3" && !includeLegacy) return [...T3_CORE_TOOL_FILES];
  return [...TOOL_FILES];
}

export function normalizeLf(text) {
  // `\r\r\n` and `\r\r\r\n` corruption must collapse to a single LF; leftover lone CRs are
  // dropped so marker matching and reconcile offsets never carry stray carriage returns.
  return String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "");
}

export function sha256Text(text) {
  return createHash("sha256").update(normalizeLf(text), "utf8").digest("hex");
}

export function sha256File(filePath) {
  return sha256Text(fs.readFileSync(filePath, "utf8"));
}

export function formatManagedStartMarker(version) {
  return `<!-- overwatch:managed:start version="${version}" -->`;
}

function inspectNormalizedManagedBlock(text) {
  const lines = String(text || "").split("\n");
  const starts = [];
  const ends = [];
  let fence = null;
  let offset = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const cleanLine = line.replace(/\r+$/, "");
    const stepped = stepMarkdownFence(cleanLine, fence);
    fence = stepped.fence;
    if (!stepped.isDelimiter && !fence && !INDENTED_CODE_LINE_RE.test(cleanLine)) {
      const sm = cleanLine.match(MANAGED_START_LINE_RE);
      if (sm) {
        starts.push({ index: offset, length: line.length, version: sm[1] || null, lineIndex: i });
      } else if (MANAGED_END_LINE_RE.test(cleanLine)) {
        ends.push({ index: offset, length: line.length, lineIndex: i });
      } else {
        const prose = stripInlineCodeSpans(cleanLine);
        if (RAW_START_MARKER_RE.test(prose)) {
          return {
            hasStart: true,
            hasEnd: ends.length > 0,
            malformed: true,
            reason: `Malformed managed start marker on line ${i + 1} (must be a standalone single-line marker without extra text, newlines, or '>').`,
            version: null,
          };
        }
        if (RAW_END_MARKER_RE.test(prose)) {
          return {
            hasStart: starts.length > 0,
            hasEnd: true,
            malformed: true,
            reason: `Malformed managed end marker on line ${i + 1} (must be a standalone single-line marker without extra text).`,
            version: null,
          };
        }
      }
    }
    offset += line.length + 1;
  }

  if (starts.length === 0 && ends.length === 0) {
    return { hasStart: false, hasEnd: false, malformed: false, reason: null, version: null };
  }
  if (starts.length !== 1 || ends.length !== 1) {
    return {
      hasStart: starts.length > 0,
      hasEnd: ends.length > 0,
      malformed: true,
      reason: `Expected exactly 1 managed start and 1 managed end marker (found ${starts.length} start, ${ends.length} end).`,
      version: null,
    };
  }
  const s = starts[0];
  const e = ends[0];
  if (e.index < s.index + s.length) {
    return {
      hasStart: true,
      hasEnd: true,
      malformed: true,
      reason: "Managed end marker appears before or overlaps start marker.",
      version: s.version,
    };
  }
  return {
    hasStart: true,
    hasEnd: true,
    malformed: false,
    reason: null,
    version: s.version,
    startIndex: s.index,
    startLength: s.length,
    endIndex: e.index,
    endLength: e.length,
  };
}

export function inspectManagedBlock(content) {
  const raw = String(content || "").replace(/^\uFEFF+/, "");
  const text = normalizeLf(raw);
  return inspectNormalizedManagedBlock(text);
}

export function extractManagedBlock(templateContent) {
  const text = normalizeLf(String(templateContent || "").replace(/^\uFEFF+/, ""));
  const info = inspectNormalizedManagedBlock(text);
  if (info.malformed || !info.hasStart || !info.hasEnd) {
    throw new HarnessConfigError(
      "MALFORMED_MANAGED_BLOCK",
      info.reason || "Template is missing overwatch managed block markers.",
    );
  }
  const blockLines = text.slice(info.startIndex, info.endIndex + info.endLength).split("\n");
  blockLines[0] = blockLines[0].trim();
  blockLines[blockLines.length - 1] = blockLines[blockLines.length - 1].trim();
  return {
    version: info.version,
    block: blockLines.join("\n"),
  };
}

export function reconcileManagedBlock(existingContent, newManagedBlock, { injectIfMissing = false } = {}) {
  const rawExisting = String(existingContent || "");
  const hasBom = rawExisting.startsWith("\uFEFF");
  const existingWithoutBom = hasBom ? rawExisting.replace(/^\uFEFF+/, "") : rawExisting;
  const normalizedExisting = normalizeLf(existingWithoutBom);

  const normalizedNewInput = normalizeLf(String(newManagedBlock || "").replace(/^\uFEFF+/, ""));
  const blockInfo = inspectNormalizedManagedBlock(normalizedNewInput);
  if (blockInfo.malformed || !blockInfo.hasStart || !blockInfo.hasEnd) {
    throw new HarnessConfigError(
      "MALFORMED_MANAGED_BLOCK",
      blockInfo.reason || "Replacement managed block is missing valid start/end markers.",
    );
  }
  // Slice strictly to the managed markers and trim marker-line horizontal whitespace for strict idempotency.
  const slicedBlockLines = normalizedNewInput
    .slice(blockInfo.startIndex, blockInfo.endIndex + blockInfo.endLength)
    .split("\n");
  slicedBlockLines[0] = slicedBlockLines[0].trim();
  slicedBlockLines[slicedBlockLines.length - 1] = slicedBlockLines[slicedBlockLines.length - 1].trim();
  const canonicalBlock = slicedBlockLines.join("\n");

  const info = inspectNormalizedManagedBlock(normalizedExisting);
  if (info.malformed) {
    throw new HarnessConfigError("MALFORMED_MANAGED_BLOCK", info.reason);
  }
  const formatOutput = (lfText, eol) => {
    const withNewline = lfText.endsWith("\n") ? lfText : `${lfText}\n`;
    const body = eol === "\r\n" ? withNewline.replace(/\n/g, "\r\n") : withNewline;
    return hasBom ? `\uFEFF${body}` : body;
  };

  if (info.hasStart && info.hasEnd) {
    const beforeLf = normalizedExisting.slice(0, info.startIndex);
    const afterLf = normalizedExisting.slice(info.endIndex + info.endLength);
    // Preserve dominant EOL from user-owned content outside the managed block (falling back to whole file).
    const beforeRaw = existingWithoutBom.slice(0, beforeLf.length + (existingWithoutBom.slice(0, info.startIndex).match(/\r\n/g) || []).length);
    const userOwnedRaw = (() => {
      const rawLines = existingWithoutBom.split(/\r?\n/);
      const startLine = beforeLf.split("\n").length - 1;
      const endLine = normalizedExisting.slice(0, info.endIndex).split("\n").length - 1;
      const re = /\r?\n/g;
      const eols = [];
      let m;
      let lineIdx = 0;
      while ((m = re.exec(existingWithoutBom)) !== null) {
        if (lineIdx < startLine || lineIdx > endLine) eols.push(m[0]);
        lineIdx++;
      }
      if (eols.length > 0) return eols.join("");
      return rawLines.length > 1 ? existingWithoutBom : beforeRaw;
    })();
    const eol = detectDominantEol(userOwnedRaw || existingWithoutBom);
    const nextLf = `${beforeLf}${canonicalBlock}${afterLf}`;
    const finalText = formatOutput(nextLf, eol);
    return {
      status: finalText === rawExisting ? "unchanged" : "updated",
      content: finalText,
      previousVersion: info.version,
      nextVersion: blockInfo.version,
    };
  }
  if (!injectIfMissing) {
    return {
      status: "unmarked",
      content: rawExisting,
      previousVersion: null,
      nextVersion: blockInfo.version,
    };
  }
  const eol = detectDominantEol(existingWithoutBom);
  const trimmedExisting = normalizedExisting.replace(/^\n+/, "");
  const combinedLf = trimmedExisting
    ? `${canonicalBlock}\n\n${trimmedExisting}`
    : `${canonicalBlock}\n`;
  const finalText = formatOutput(combinedLf, eol);
  return {
    status: "injected",
    content: finalText,
    previousVersion: null,
    nextVersion: blockInfo.version,
  };
}

export function readToolManifest(repoRoot) {
  const resolvedRoot = path.resolve(repoRoot);
  const manifestPath = path.join(resolvedRoot, MANIFEST_FILENAME);
  let stat;
  try {
    stat = fs.lstatSync(manifestPath);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return { present: false, valid: true, path: manifestPath, manifest: null, error: null };
    }
    return {
      present: true,
      valid: false,
      path: manifestPath,
      manifest: null,
      error: err && err.message ? err.message : String(err),
    };
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return {
      present: true,
      valid: false,
      path: manifestPath,
      manifest: null,
      error: "Manifest must be a regular file (symlinks and directories are refused).",
    };
  }
  try {
    const rootReal = fs.realpathSync(resolvedRoot);
    const manifestReal = fs.realpathSync(manifestPath);
    if (!isPathWithinDir(rootReal, manifestReal)) {
      return {
        present: true,
        valid: false,
        path: manifestPath,
        manifest: null,
        error: "Manifest realpath escapes repository root.",
      };
    }
    const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, ""));
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      !parsed.files ||
      typeof parsed.files !== "object" ||
      Array.isArray(parsed.files)
    ) {
      return {
        present: true,
        valid: false,
        path: manifestPath,
        manifest: null,
        error: "Manifest must be a JSON object with a plain-object files map.",
      };
    }
    if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
      return {
        present: true,
        valid: false,
        path: manifestPath,
        manifest: null,
        error: `Unsupported manifest schemaVersion: ${parsed.schemaVersion}.`,
      };
    }
    const fileEntries = Object.entries(parsed.files);
    if (fileEntries.length === 0) {
      return {
        present: true,
        valid: false,
        path: manifestPath,
        manifest: null,
        error: "Manifest files map cannot be empty.",
      };
    }
    for (const [relKey, entry] of fileEntries) {
      if (!isValidManifestRelPath(relKey)) {
        return {
          present: true,
          valid: false,
          path: manifestPath,
          manifest: null,
          error: `Invalid manifest file key "${relKey}": must be a repo-relative POSIX path under scripts/agent/.`,
        };
      }
      const full = path.resolve(resolvedRoot, relKey);
      const relFromRoot = path.relative(resolvedRoot, full);
      if (isRelativeEscape(relFromRoot)) {
        return {
          present: true,
          valid: false,
          path: manifestPath,
          manifest: null,
          error: `Manifest file key "${relKey}" escapes repository root.`,
        };
      }
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return {
          present: true,
          valid: false,
          path: manifestPath,
          manifest: null,
          error: `Manifest entry for "${relKey}" must be an object.`,
        };
      }
      if (typeof entry.sha256 !== "string" || !SHA256_HEX_RE.test(entry.sha256)) {
        return {
          present: true,
          valid: false,
          path: manifestPath,
          manifest: null,
          error: `Manifest entry for "${relKey}" must have a valid 64-character hex sha256.`,
        };
      }
    }
    return { present: true, valid: true, path: manifestPath, manifest: parsed, error: null };
  } catch (err) {
    return {
      present: true,
      valid: false,
      path: manifestPath,
      manifest: null,
      error: err && err.message ? err.message : String(err),
    };
  }
}

export function verifyManifestFiles(repoRoot, manifest) {
  const resolvedRoot = path.resolve(repoRoot);
  const rootReal = fs.realpathSync(resolvedRoot);
  const missing = [];
  const modified = [];
  const invalidFiles = [];
  const filesMap = manifest && manifest.files && typeof manifest.files === "object" && !Array.isArray(manifest.files)
    ? manifest.files
    : null;
  if (!filesMap) {
    return { ok: false, missing, modified, invalidFiles: [{ rel: MANIFEST_FILENAME, reason: "invalid-files-map" }], checkedCount: 0 };
  }
  let checkedCount = 0;
  for (const [rel, entry] of Object.entries(filesMap)) {
    if (!isValidManifestRelPath(rel)) {
      invalidFiles.push({ rel, reason: "invalid-manifest-key" });
      continue;
    }
    if (!entry || typeof entry !== "object" || typeof entry.sha256 !== "string" || !SHA256_HEX_RE.test(entry.sha256)) {
      invalidFiles.push({ rel, reason: "invalid-sha256" });
      continue;
    }
    const full = path.resolve(resolvedRoot, rel);
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        missing.push(rel);
        continue;
      }
      invalidFiles.push({ rel, reason: err && err.code ? err.code : "lstat-error" });
      continue;
    }
    if (stat.isSymbolicLink() || !stat.isFile()) {
      invalidFiles.push({ rel, reason: stat.isSymbolicLink() ? "symlink-refused" : "not-a-regular-file" });
      continue;
    }
    try {
      const fullReal = fs.realpathSync(full);
      const agentsDir = path.join(resolvedRoot, "scripts", "agent");
      const agentsReal = fs.existsSync(agentsDir) ? fs.realpathSync(agentsDir) : null;
      if (!isPathWithinDir(rootReal, fullReal) || !agentsReal || !isPathWithinDir(agentsReal, fullReal)) {
        invalidFiles.push({ rel, reason: "realpath-escape" });
        continue;
      }
      checkedCount++;
      if (sha256File(full).toLowerCase() !== entry.sha256.toLowerCase()) {
        modified.push(rel);
      }
    } catch (err) {
      invalidFiles.push({ rel, reason: err && err.code ? err.code : "read-error" });
    }
  }
  return {
    ok: missing.length === 0 && modified.length === 0 && invalidFiles.length === 0,
    missing,
    modified,
    invalidFiles,
    checkedCount,
  };
}

export function tokenPressure(tokens, { yellow = 180000, red = 220000 } = {}) {
  if (!Number.isFinite(tokens)) return "UNKNOWN";
  if (tokens >= red) return "RED";
  if (tokens >= yellow) return "YELLOW";
  return "OK";
}

// Canonical, cross-platform lease identity for a workspace directory. Both the T3 cockpit
// and the OpenCode spawn path hash this exact normalized value, so their OS-temp lock files
// collide by design and two cockpits can never become two writers on one tree.
export function normalizeLeaseDir(input) {
  let resolved = path.resolve(String(input || "."));
  try {
    resolved = fs.realpathSync.native(resolved);
  } catch {}
  resolved = resolved.replace(/[\\/]+$/, "") || resolved;
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function launchLease(dir) {
  const canonical = normalizeLeaseDir(dir);
  const key = createHash("sha256").update(canonical).digest("hex");
  return {
    canonical,
    key,
    lockPath: path.join(os.tmpdir(), `agent-overwatch-launch-${key}.lock`),
  };
}

export function isMainModule(importMetaUrl) {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(path.resolve(process.argv[1]));
    const b = fs.realpathSync(path.resolve(fileURLToPath(importMetaUrl)));
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    const a = path.resolve(process.argv[1]);
    const b = path.resolve(fileURLToPath(importMetaUrl));
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
}

export const DEFAULT_HARNESS_CONFIG = {
  cockpit: "t3",
  t3: {
    mode: "mcp",
  },
  verifyHooks: [],
  privacyAllow: [],
  privacy: {
    allowRules: [],
    ignorePathRegexes: [],
  },
  audit: {
    customChecks: [],
    maxAgentsMdBytes: 6144,
    maxLivingDocBytes: 15360,
    livingDocs: ["TODO.md", "GOAL.md", "docs/progress/TODO.md", "docs/progress/GOAL.md"],
    maxSkillLines: 150,
    maxSkillBytes: 6144,
    promptHygiene: {
      enabled: true,
      foreignProjectTerms: [],
      maxNegativeConstraintRatio: 0.35,
      maxNegativeLines: 12,
      maxInlinePromptChars: 1800,
    },
    defaultOnWiring: {
      enabled: true,
      include: ["harness/tools", "installer", "bin", "scripts"],
      exclude: ["**/*.test.mjs"],
      allowPatterns: [],
    },
  },
  forbiddenHarnessTerms: [],
  hardcodeAudit: {
    enabled: true,
    include: ["src", "lib", "app", "scripts", "harness/tools", "installer", "bin"],
    exclude: ["tests/**", "test/**", "**/*.test.*", "**/*.spec.*", "**/fixtures/**", "docs/**", "examples/**"],
    allowPatterns: [],
  },
  diataxisEnforce: false, // default-on-allow: brownfield repos adopt strict Diataxis incrementally
  diataxisAllowedExtraDirs: ["releases", "progress"],
  maxOperatorWordsBytes: 15360,
  archiveHysteresisBytes: 15360,
  archiveWatermarkBytes: 10752,
  minSystemFreeGiB: 25.0,
  minPacketAgeSec: 30,
  stalePacketWarnSec: 300,
  stagingDraftWarnSec: 900,
  inboxUnreadWarnSec: 300,
  permissionDwellSec: 20,
  tokenPressureYellow: 180000,
  tokenPressureRed: 220000,
  agentAgeWarnMin: 150,
  driveSyncMaxMiB: 250,
  driveSyncWaitSec: 0,
  driveIndexMaxAgeHours: 24,
  drive: {
    midwaveLagWarnHours: 6,
  },
  docScanDirs: ["docs"],
  extraSpecDocs: [],
  standingPureDocs: [
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
    "docs/reference/requirements/operator-words.md",
    "docs/reference/requirements/README.md",
  ],
  autoIncludeRequirementDocsAsStanding: true,
  forbiddenArtifactExts: [],
  forbiddenPathRegexes: [],
  allowedArtifactExceptions: [],
  uiTokensFile: null,
  uiScanDirs: [],
  uiCssDiffRegex: null,
  minUiFontPx: 12,
  buildGateScripts: [], // primary generic build gate hooks; legacy alias cmakeGateScripts is accepted when supplied
  extraLeakRegexes: [],
  t3AutoDetect: true,
  t3Bin: null,
  t3CliTimeoutMs: 5000,
  t3StaleThreadMin: 180,
  t3MinVersion: "0.1.0",
  t3WakeupCritical: false,
  t3DefaultWorkspaceStrategy: "worktree",
  openCodeTransport: "auto",
  openCodeProbeTimeoutMs: 1500,
  openCodeCliTimeoutMs: 60000,
  swarmEnabled: false, // default-on-allow: opt-in swarm requires explicit operator enable
  swarmConcurrencyMode: "demand",
  swarmMinConcurrentSessions: null,
  swarmMaxConcurrentSessions: null,
  swarmRoles: [
    { id: "coordinator", kind: "coordinator", maxConcurrent: 1, readOnly: false },
    { id: "implementer", kind: "implementer", maxConcurrent: null, readOnly: false },
    { id: "scout", kind: "scout", maxConcurrent: null, readOnly: true },
    { id: "verifier", kind: "verifier", maxConcurrent: null, readOnly: true },
  ],
  swarmInteractiveOnlyProviders: ["antigravity"],
  swarmRequireVerifier: false, // default-on-allow: fast-ship skips per-branch verifier lanes; opt in with true
  sessionRotationMaxItems: 800,
  sessionRotationMaxRuns: 30,
  sessionHealth: {
    maxCronRuns: 100,
    maxCronItems: 1500,
    protectedCronWorktreeBranches: [
      "^(?:feat/)?t3-cron-supervisor$",
      "(?:^|[/-])cron(?:-supervisor)?$",
    ],
  },
  runtimeProof: {
    enabled: false, // default-on-allow: opt-in gate; disabled/unconfigured returns not-configured with zero warnings
    hosts: [],
    requireAccelerator: false,
    requiredRuntimes: [],
    minGpuUtilizationPercent: 0,
    proofPath: ".cache/overwatch-runtime-proof.json",
    maxProofAgeHours: 24,
  },
  workerStallWarnMin: 25,
  researchStaleWarnMin: 90,
  minParallelWorkers: 2,
  requirementBlockAudit: {
    enabled: true,
    failOnFindings: false,
    scanPaths: ["docs/reference/requirements", "docs/progress/TODO.md"],
    markers: ["BLOCKED", "PARTIAL", "STUB", "DEFERRED", "SUBSTITUTED"],
  },
  requirements: {
    operatorWordsPath: "docs/reference/requirements/operator-words.md",
    archiveDir: "docs/reference/requirements/operator-words-archive",
    requirementDir: "docs/reference/requirements",
    goalPromptsPath: "docs/reference/requirements/operator-words-archive/goal-prompts.md",
    ignorePathRegexes: [
      "(?:^|/)operator-words\\.md$",
      "(?:^|/)operator-words-archive(?:[/.]|$)",
    ],
  },
};

export const OPENCODE_TRANSPORTS = new Set(["auto", "http", "cli"]);
export const T3_WORKSPACE_STRATEGIES = new Set(["worktree", "root", "existing_worktree"]);
export const SWARM_ROLE_KINDS = new Set(["coordinator", "implementer", "scout", "verifier"]);
export const SWARM_CONCURRENCY_MODES = new Set(["demand", "bounded"]);
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export class HarnessConfigError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "HarnessConfigError";
    this.code = code;
  }
}

function configError(code, message) {
  throw new HarnessConfigError(code, message);
}

function requireBoolean(cfg, key) {
  if (typeof cfg[key] !== "boolean") configError("INVALID_HARNESS_CONFIG", `${key} must be a boolean.`);
}

function requireNumber(cfg, key, { integer = false, min = null } = {}) {
  const value = cfg[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be a finite number.`);
  }
  if (integer && !Number.isInteger(value)) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be an integer.`);
  }
  if (min !== null && value < min) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be >= ${min}.`);
  }
}

function requireString(cfg, key, { nullable = false } = {}) {
  const value = cfg[key];
  if (nullable && value === null) return;
  if (typeof value !== "string" || value.trim().length === 0) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be a non-empty string${nullable ? " or null" : ""}.`);
  }
}

function requireNullableInteger(cfg, key, min) {
  const value = cfg[key];
  if (value === null) return;
  if (!Number.isInteger(value) || value < min) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be null or an integer >= ${min}.`);
  }
}

function requireEnum(cfg, key, allowed) {
  if (!allowed.has(cfg[key])) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be one of: ${[...allowed].join(", ")}.`);
  }
}

function roleProvider(role) {
  for (const key of ["provider", "providerID", "providerInstance", "providerInstanceId"]) {
    if (typeof role[key] === "string" && role[key].trim()) return role[key].trim();
  }
  return null;
}

function requireStringArray(cfg, key, { allowEmpty = true } = {}) {
  if (!Array.isArray(cfg[key])) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be an array of strings.`);
  }
  if (!allowEmpty && cfg[key].length === 0) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be a non-empty array of strings.`);
  }
  for (const [index, item] of cfg[key].entries()) {
    if (typeof item !== "string" || item.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}] must be a non-empty string.`);
    }
  }
}

function requireRegexArray(cfg, key) {
  requireStringArray(cfg, key);
  for (const [index, pattern] of cfg[key].entries()) {
    try {
      new RegExp(pattern, "i");
    } catch (err) {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}] is an invalid regex: ${err.message}`);
    }
  }
}

const PRIVACY_FILE_LIKE_RE = /^(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+$|^[A-Za-z0-9_.-]+\.(?:mjs|cjs|js|ts|tsx|jsx|json|md|txt|py|rs|go|ps1|sh|yml|yaml|toml|css|html)$/i;
const REQUIREMENT_PATH_KEYS = ["operatorWordsPath", "archiveDir", "requirementDir", "goalPromptsPath"];

function validateRegexStringArrayValue(value, label) {
  if (!Array.isArray(value)) {
    configError("INVALID_HARNESS_CONFIG", `${label} must be an array of strings.`);
  }
  for (const [index, pattern] of value.entries()) {
    if (typeof pattern !== "string" || pattern.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}] must be a non-empty string.`);
    }
    try {
      new RegExp(pattern, "i");
    } catch (err) {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}] is an invalid regex: ${err.message}`);
    }
  }
}

function validateCommandHookList(hooks, label) {
  if (!Array.isArray(hooks)) {
    configError("INVALID_HARNESS_CONFIG", `${label} must be an array.`);
  }
  const hookNames = new Set();
  for (const [index, hook] of hooks.entries()) {
    if (!hook || typeof hook !== "object" || Array.isArray(hook)) {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}] must be an object.`);
    }
    if (typeof hook.name !== "string" || hook.name.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}].name must be a non-empty string.`);
    }
    if (hookNames.has(hook.name.trim())) {
      configError("INVALID_HARNESS_CONFIG", `${label} contains duplicate name "${hook.name.trim()}".`);
    }
    hookNames.add(hook.name.trim());
    if (typeof hook.command !== "string" || hook.command.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}].command must be a non-empty string.`);
    }
    if (hook.args !== undefined) {
      if (!Array.isArray(hook.args) || !hook.args.every((arg) => typeof arg === "string")) {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}].args must be an array of strings.`);
      }
    }
    if (hook.cwd !== undefined) {
      if (typeof hook.cwd !== "string") {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}].cwd must be a repo-relative path.`);
      }
      const trimmedCwd = hook.cwd.trim();
      if (
        trimmedCwd.length === 0 ||
        trimmedCwd.includes("\0") ||
        /^[A-Za-z]:/.test(trimmedCwd) ||
        path.isAbsolute(trimmedCwd) ||
        path.win32.isAbsolute(trimmedCwd)
      ) {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}].cwd must be a repo-relative path.`);
      }
      const norm = path.posix.normalize(trimmedCwd.replace(/\\/g, "/"));
      if (norm === ".." || norm.startsWith("../")) {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}].cwd must stay inside the repository.`);
      }
      if (norm !== ".") {
        const cleanNorm = norm.replace(/^\.\//, "").replace(/\/+$/, "");
        const verdict = validateSafeRelativePath(cleanNorm);
        if (!verdict.ok) {
          configError("INVALID_HARNESS_CONFIG", `${label}[${index}].cwd contains an unsafe path segment (${verdict.reason}).`);
        }
      }
    }
    if (hook.timeoutMs !== undefined && (!Number.isInteger(hook.timeoutMs) || hook.timeoutMs < 1)) {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}].timeoutMs must be a positive integer.`);
    }
    if (hook.maxBuffer !== undefined && (!Number.isInteger(hook.maxBuffer) || hook.maxBuffer < 1 || hook.maxBuffer > 256 * 1024 * 1024)) {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}].maxBuffer must be an integer between 1 and 268435456.`);
    }
    if (hook.required !== undefined && typeof hook.required !== "boolean") {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}].required must be a boolean.`);
    }
    if (hook.enabled !== undefined && typeof hook.enabled !== "boolean") {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}].enabled must be a boolean.`);
    }
  }
}

function validateAuditLivingDocs(auditCfg) {
  if (Object.prototype.hasOwnProperty.call(auditCfg, "maxAgentsMdBytes")) {
    const maxAgentsBytes = auditCfg.maxAgentsMdBytes;
    if (maxAgentsBytes !== null && (!Number.isInteger(maxAgentsBytes) || maxAgentsBytes < 1)) {
      configError("INVALID_HARNESS_CONFIG", "audit.maxAgentsMdBytes must be null or a positive integer.");
    }
  }
  for (const key of ["maxSkillLines", "maxSkillBytes"]) {
    if (!Object.prototype.hasOwnProperty.call(auditCfg, key)) continue;
    const value = auditCfg[key];
    if (!Number.isInteger(value) || value < 1) {
      configError("INVALID_HARNESS_CONFIG", `audit.${key} must be a positive integer.`);
    }
  }
  if (Object.prototype.hasOwnProperty.call(auditCfg, "maxLivingDocBytes")) {
    const maxBytes = auditCfg.maxLivingDocBytes;
    if (maxBytes !== null && (!Number.isInteger(maxBytes) || maxBytes < 1)) {
      configError("INVALID_HARNESS_CONFIG", "audit.maxLivingDocBytes must be null or a positive integer.");
    }
  }
  if (Object.prototype.hasOwnProperty.call(auditCfg, "promptHygiene")) {
    const rawPromptHygiene = auditCfg.promptHygiene;
    if (!rawPromptHygiene || typeof rawPromptHygiene !== "object" || Array.isArray(rawPromptHygiene)) {
      configError("INVALID_HARNESS_CONFIG", "audit.promptHygiene must be a JSON object.");
    }
    const promptHygiene = { ...DEFAULT_HARNESS_CONFIG.audit.promptHygiene, ...rawPromptHygiene };
    if (typeof promptHygiene.enabled !== "boolean") {
      configError("INVALID_HARNESS_CONFIG", "audit.promptHygiene.enabled must be a boolean.");
    }
    if (!Array.isArray(promptHygiene.foreignProjectTerms)) {
      configError("INVALID_HARNESS_CONFIG", "audit.promptHygiene.foreignProjectTerms must be an array of strings.");
    }
    for (const [index, term] of promptHygiene.foreignProjectTerms.entries()) {
      if (typeof term !== "string") {
        configError("INVALID_HARNESS_CONFIG", `audit.promptHygiene.foreignProjectTerms[${index}] must be a string.`);
      }
    }
    if (
      typeof promptHygiene.maxNegativeConstraintRatio !== "number"
      || !Number.isFinite(promptHygiene.maxNegativeConstraintRatio)
      || promptHygiene.maxNegativeConstraintRatio <= 0
      || promptHygiene.maxNegativeConstraintRatio > 1
    ) {
      configError("INVALID_HARNESS_CONFIG", "audit.promptHygiene.maxNegativeConstraintRatio must be a finite number in (0, 1].");
    }
    for (const key of ["maxNegativeLines", "maxInlinePromptChars"]) {
      const value = promptHygiene[key];
      if (!Number.isInteger(value) || value < 1) {
        configError("INVALID_HARNESS_CONFIG", `audit.promptHygiene.${key} must be a positive integer.`);
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(auditCfg, "defaultOnWiring")) {
    const rawDefaultOn = auditCfg.defaultOnWiring;
    if (!rawDefaultOn || typeof rawDefaultOn !== "object" || Array.isArray(rawDefaultOn)) {
      configError("INVALID_HARNESS_CONFIG", "audit.defaultOnWiring must be a JSON object.");
    }
    const defaultOnWiring = { ...DEFAULT_HARNESS_CONFIG.audit.defaultOnWiring, ...rawDefaultOn };
    if (typeof defaultOnWiring.enabled !== "boolean") {
      configError("INVALID_HARNESS_CONFIG", "audit.defaultOnWiring.enabled must be a boolean.");
    }
    for (const key of ["include", "exclude", "allowPatterns"]) {
      if (!Array.isArray(defaultOnWiring[key])) {
        configError("INVALID_HARNESS_CONFIG", `audit.defaultOnWiring.${key} must be an array of strings.`);
      }
      for (const [index, value] of defaultOnWiring[key].entries()) {
        if (typeof value !== "string" || value.trim().length === 0) {
          configError("INVALID_HARNESS_CONFIG", `audit.defaultOnWiring.${key}[${index}] must be a non-empty string.`);
        }
        if (key === "allowPatterns") {
          try {
            new RegExp(value, "i");
          } catch (err) {
            configError("INVALID_HARNESS_CONFIG", `audit.defaultOnWiring.allowPatterns[${index}] is an invalid regex: ${err.message}`);
          }
        }
      }
    }
  }
  if (!Object.prototype.hasOwnProperty.call(auditCfg, "livingDocs")) return;
  const livingDocs = auditCfg.livingDocs;
  if (!Array.isArray(livingDocs)) {
    configError("INVALID_HARNESS_CONFIG", "audit.livingDocs must be an array of repo-relative path strings.");
  }
  const seen = new Set();
  for (const [index, value] of livingDocs.entries()) {
    const label = `audit.livingDocs[${index}]`;
    if (typeof value !== "string" || value.trim().length === 0 || value !== value.trim()) {
      configError("INVALID_HARNESS_CONFIG", `${label} must be a non-empty repo-relative path.`);
    }
    if (value.includes("\0") || /^[A-Za-z]:/.test(value) || path.isAbsolute(value) || path.win32.isAbsolute(value)) {
      configError("INVALID_HARNESS_CONFIG", `${label} must be a safe repo-relative path (absolute paths refused).`);
    }
    const normalized = value.replace(/\\/g, "/");
    const verdict = validateSafeRelativePath(normalized);
    if (!verdict.ok) {
      configError("INVALID_HARNESS_CONFIG", `${label} must be a safe repo-relative path (${verdict.reason}).`);
    }
    if (seen.has(normalized)) {
      configError("INVALID_HARNESS_CONFIG", `audit.livingDocs contains duplicate path "${normalized}".`);
    }
    seen.add(normalized);
  }
}

function validateRuntimeProofObject(runtimeProofCfg) {
  if (!runtimeProofCfg || typeof runtimeProofCfg !== "object" || Array.isArray(runtimeProofCfg)) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof must be a JSON object.");
  }
  const rp = { ...structuredClone(DEFAULT_HARNESS_CONFIG.runtimeProof), ...runtimeProofCfg };
  if (typeof rp.enabled !== "boolean") {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.enabled must be a boolean.");
  }
  if (typeof rp.requireAccelerator !== "boolean") {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.requireAccelerator must be a boolean.");
  }
  if (!Array.isArray(rp.hosts)) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.hosts must be an array of host strings.");
  }
  for (const [index, host] of rp.hosts.entries()) {
    if (typeof host !== "string" || host.trim().length === 0 || host !== host.trim()) {
      configError("INVALID_HARNESS_CONFIG", `runtimeProof.hosts[${index}] must be a non-empty trimmed string.`);
    }
  }
  if (!Array.isArray(rp.requiredRuntimes)) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.requiredRuntimes must be an array of runtime names.");
  }
  for (const [index, runtime] of rp.requiredRuntimes.entries()) {
    if (typeof runtime !== "string" || runtime.trim().length === 0 || runtime !== runtime.trim()) {
      configError("INVALID_HARNESS_CONFIG", `runtimeProof.requiredRuntimes[${index}] must be a non-empty trimmed string.`);
    }
  }
  if (
    typeof rp.minGpuUtilizationPercent !== "number"
    || !Number.isFinite(rp.minGpuUtilizationPercent)
    || rp.minGpuUtilizationPercent < 0
    || rp.minGpuUtilizationPercent > 100
  ) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.minGpuUtilizationPercent must be a finite number between 0 and 100.");
  }
  if (
    typeof rp.maxProofAgeHours !== "number"
    || !Number.isFinite(rp.maxProofAgeHours)
    || rp.maxProofAgeHours <= 0
  ) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.maxProofAgeHours must be a positive finite number.");
  }
  if (typeof rp.proofPath !== "string" || rp.proofPath.trim().length === 0 || rp.proofPath !== rp.proofPath.trim()) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.proofPath must be a non-empty repo-relative path.");
  }
  if (rp.proofPath.includes("\0") || /^[A-Za-z]:/.test(rp.proofPath) || path.isAbsolute(rp.proofPath) || path.win32.isAbsolute(rp.proofPath)) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.proofPath must be a safe repo-relative path (absolute paths refused).");
  }
  const normalized = rp.proofPath.replace(/\\/g, "/");
  if (normalized === "." || normalized.startsWith("../") || normalized.includes("/../") || normalized.endsWith("/..")) {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof.proofPath must stay inside the repository.");
  }
  const verdict = validateSafeRelativePath(normalized);
  if (!verdict.ok) {
    configError("INVALID_HARNESS_CONFIG", `runtimeProof.proofPath must be a safe repo-relative path (${verdict.reason}).`);
  }
}

function validateBuildGateScripts(cfg, key) {
  const gates = cfg[key];
  if (!Array.isArray(gates)) {
    configError("INVALID_HARNESS_CONFIG", `${key} must be an array.`);
  }
  for (const [index, gate] of gates.entries()) {
    if (!gate || typeof gate !== "object" || Array.isArray(gate)) {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}] must be an object.`);
    }
    const hasScript = typeof gate.script === "string" && gate.script.trim().length > 0;
    const hasCommand = typeof gate.command === "string" && gate.command.trim().length > 0;
    if (gate.script !== undefined && !hasScript) {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}].script must be a non-empty string.`);
    }
    if (gate.command !== undefined && !hasCommand) {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}].command must be a non-empty string.`);
    }
    if (!hasScript && !hasCommand) {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}] must declare a non-empty script or command.`);
    }
    if (gate.args !== undefined && (!Array.isArray(gate.args) || !gate.args.every((arg) => typeof arg === "string"))) {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}].args must be an array of strings.`);
    }
    if (gate.withSourceDir !== undefined && typeof gate.withSourceDir !== "boolean") {
      configError("INVALID_HARNESS_CONFIG", `${key}[${index}].withSourceDir must be a boolean.`);
    }
  }
}

export function normalizeBuildGateScripts(cfg) {
  const out = [];
  for (const key of ["buildGateScripts", "cmakeGateScripts"]) {
    const gates = cfg && Array.isArray(cfg[key]) ? cfg[key] : [];
    for (const gate of gates) {
      if (!gate || typeof gate !== "object" || Array.isArray(gate)) continue;
      out.push({
        script: typeof gate.script === "string" && gate.script.trim() ? gate.script : null,
        command: typeof gate.command === "string" && gate.command.trim() ? gate.command : null,
        args: Array.isArray(gate.args) ? gate.args.map((arg) => String(arg)) : [],
        withSourceDir: gate.withSourceDir === true,
        legacyAlias: key === "cmakeGateScripts",
      });
    }
  }
  return out;
}

function validatePrivacyAllowEntries(entries, label) {
  if (!Array.isArray(entries)) {
    configError("INVALID_HARNESS_CONFIG", `${label} must be an array.`);
  }
  for (const [index, entry] of entries.entries()) {
    if (typeof entry === "string") {
      const trimmed = entry.trim();
      if (!trimmed) {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}] must be a non-empty string or object.`);
      }
      if (/^(?:file|glob):/i.test(trimmed)) {
        const rawTarget = trimmed.replace(/^(?:file|glob):/i, "").trim();
        if (!rawTarget) {
          configError("INVALID_HARNESS_CONFIG", `${label}[${index}] file/glob target cannot be empty.`);
        }
      } else if (/^(?:re|regex):/i.test(trimmed)) {
        const rawRe = trimmed.replace(/^(?:re|regex):/i, "");
        if (!rawRe) configError("INVALID_HARNESS_CONFIG", `${label}[${index}] regex cannot be empty.`);
        try {
          new RegExp(rawRe, "i");
        } catch (err) {
          configError("INVALID_HARNESS_CONFIG", `${label}[${index}] has invalid regex: ${err.message}`);
        }
      } else if (!trimmed.includes("*") && !PRIVACY_FILE_LIKE_RE.test(trimmed.replace(/\\/g, "/"))) {
        try {
          new RegExp(trimmed, "i");
        } catch (err) {
          configError("INVALID_HARNESS_CONFIG", `${label}[${index}] has invalid regex: ${err.message}`);
        }
      }
    } else if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const hasFile = typeof entry.file === "string" && entry.file.trim().length > 0;
      const hasPattern = typeof entry.pattern === "string" && entry.pattern.trim().length > 0;
      if (!hasFile && !hasPattern) {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}] must specify a non-empty file and/or pattern.`);
      }
      if (entry.file !== undefined && !hasFile) {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}].file must be a non-empty string.`);
      }
      if (entry.pattern !== undefined) {
        if (!hasPattern) {
          configError("INVALID_HARNESS_CONFIG", `${label}[${index}].pattern must be a non-empty string.`);
        }
        try {
          new RegExp(entry.pattern, "i");
        } catch (err) {
          configError("INVALID_HARNESS_CONFIG", `${label}[${index}].pattern is invalid regex: ${err.message}`);
        }
      }
      if (entry.kinds !== undefined) {
        if (!Array.isArray(entry.kinds) || entry.kinds.length === 0 || !entry.kinds.every((k) => typeof k === "string" && k.trim().length > 0)) {
          configError("INVALID_HARNESS_CONFIG", `${label}[${index}].kinds must be a non-empty array of strings.`);
        }
      }
      if (entry.reason !== undefined && typeof entry.reason !== "string") {
        configError("INVALID_HARNESS_CONFIG", `${label}[${index}].reason must be a string.`);
      }
    } else {
      configError("INVALID_HARNESS_CONFIG", `${label}[${index}] must be a string or object.`);
    }
  }
}

function validateRequirementsObject(reqCfg) {
  if (!reqCfg || typeof reqCfg !== "object" || Array.isArray(reqCfg)) {
    configError("INVALID_HARNESS_CONFIG", "requirements must be a JSON object.");
  }
  for (const key of REQUIREMENT_PATH_KEYS) {
    const label = `requirements.${key}`;
    const value = reqCfg[key];
    if (typeof value !== "string" || value.trim().length === 0 || value !== value.trim()) {
      configError("INVALID_HARNESS_CONFIG", `${label} must be a non-empty repo-relative path.`);
    }
    const verdict = validateSafeRelativePath(value.replace(/\\/g, "/"));
    if (!verdict.ok) {
      configError("INVALID_HARNESS_CONFIG", `${label} must be a safe repo-relative path (${verdict.reason}).`);
    }
  }
  validateRegexStringArrayValue(reqCfg.ignorePathRegexes, "requirements.ignorePathRegexes");
}

export function resolveRequirementsConfig(config = null) {
  const defaults = structuredClone(DEFAULT_HARNESS_CONFIG.requirements);
  let merged = defaults;
  if (config && typeof config === "object" && Object.prototype.hasOwnProperty.call(config, "requirements")) {
    const raw = config.requirements;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      configError("INVALID_HARNESS_CONFIG", "requirements must be a JSON object.");
    }
    merged = { ...defaults, ...structuredClone(raw) };
  }
  validateRequirementsObject(merged);
  const normalized = { ...merged };
  for (const key of REQUIREMENT_PATH_KEYS) {
    normalized[key] = merged[key].replace(/\\/g, "/");
  }
  return normalized;
}

export function validateHarnessConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    configError("INVALID_HARNESS_CONFIG", "Harness configuration must be a JSON object.");
  }
  const cfg = config;

  requireEnum(cfg, "cockpit", COCKPITS);
  if (!cfg.t3 || typeof cfg.t3 !== "object" || Array.isArray(cfg.t3)) {
    configError("INVALID_HARNESS_CONFIG", "t3 must be a JSON object.");
  }
  requireEnum(cfg.t3, "mode", T3_MODES);

  validateCommandHookList(cfg.verifyHooks, "verifyHooks");
  validatePrivacyAllowEntries(cfg.privacyAllow, "privacyAllow");

  if (!cfg.privacy || typeof cfg.privacy !== "object" || Array.isArray(cfg.privacy)) {
    configError("INVALID_HARNESS_CONFIG", "privacy must be a JSON object.");
  }
  validatePrivacyAllowEntries(cfg.privacy.allowRules, "privacy.allowRules");
  validateRegexStringArrayValue(cfg.privacy.ignorePathRegexes, "privacy.ignorePathRegexes");

  if (!cfg.audit || typeof cfg.audit !== "object" || Array.isArray(cfg.audit)) {
    configError("INVALID_HARNESS_CONFIG", "audit must be a JSON object.");
  }
  validateCommandHookList(cfg.audit.customChecks, "audit.customChecks");
  validateAuditLivingDocs(cfg.audit);

  if (!Object.prototype.hasOwnProperty.call(cfg, "requirements")) {
    configError("INVALID_HARNESS_CONFIG", "requirements must be a JSON object.");
  }
  validateRequirementsObject(cfg.requirements);

  if (!Array.isArray(cfg.forbiddenHarnessTerms)) {
    configError("INVALID_HARNESS_CONFIG", "forbiddenHarnessTerms must be an array of non-empty strings.");
  }
  for (const [index, term] of cfg.forbiddenHarnessTerms.entries()) {
    if (typeof term !== "string" || term.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `forbiddenHarnessTerms[${index}] must be a non-empty string.`);
    }
  }

  if (!cfg.hardcodeAudit || typeof cfg.hardcodeAudit !== "object" || Array.isArray(cfg.hardcodeAudit)) {
    configError("INVALID_HARNESS_CONFIG", "hardcodeAudit must be a JSON object.");
  }
  if (typeof cfg.hardcodeAudit.enabled !== "boolean") {
    configError("INVALID_HARNESS_CONFIG", "hardcodeAudit.enabled must be a boolean.");
  }
  requireStringArray(cfg.hardcodeAudit, "include");
  requireStringArray(cfg.hardcodeAudit, "exclude");
  requireRegexArray(cfg.hardcodeAudit, "allowPatterns");
  requireBoolean(cfg, "diataxisEnforce");
  requireStringArray(cfg, "diataxisAllowedExtraDirs");

  // Legacy governance, doc, diff, and UI config validation (fail-closed).
  requireNumber(cfg, "maxOperatorWordsBytes", { integer: true, min: 1 });
  requireNumber(cfg, "archiveHysteresisBytes", { integer: true, min: 1 });
  requireNumber(cfg, "archiveWatermarkBytes", { integer: true, min: 1 });
  requireNumber(cfg, "minSystemFreeGiB", { min: 0 });
  requireNumber(cfg, "minPacketAgeSec", { min: 0 });
  if (cfg.stalePacketWarnSec !== null) requireNumber(cfg, "stalePacketWarnSec", { min: 0 });
  requireNumber(cfg, "stagingDraftWarnSec", { min: 0 });
  requireNumber(cfg, "inboxUnreadWarnSec", { min: 0 });
  requireNumber(cfg, "permissionDwellSec", { min: 0 });
  requireNumber(cfg, "tokenPressureYellow", { min: 1 });
  requireNumber(cfg, "tokenPressureRed", { min: 1 });
  requireNumber(cfg, "agentAgeWarnMin", { min: 0 });
  requireNumber(cfg, "driveSyncMaxMiB", { min: 1 });
  requireNumber(cfg, "driveSyncWaitSec", { min: 0 });
  requireNumber(cfg, "driveIndexMaxAgeHours", { min: 0 });
  if (!cfg.drive || typeof cfg.drive !== "object" || Array.isArray(cfg.drive)) {
    configError("INVALID_HARNESS_CONFIG", "drive must be a JSON object.");
  }
  if (
    typeof cfg.drive.midwaveLagWarnHours !== "number"
    || !Number.isFinite(cfg.drive.midwaveLagWarnHours)
    || cfg.drive.midwaveLagWarnHours <= 0
  ) {
    configError("INVALID_HARNESS_CONFIG", "drive.midwaveLagWarnHours must be a positive finite number.");
  }
  requireStringArray(cfg, "docScanDirs");
  requireStringArray(cfg, "extraSpecDocs");
  requireStringArray(cfg, "standingPureDocs");
  requireBoolean(cfg, "autoIncludeRequirementDocsAsStanding");
  requireStringArray(cfg, "forbiddenArtifactExts");
  requireRegexArray(cfg, "forbiddenPathRegexes");
  requireStringArray(cfg, "allowedArtifactExceptions");
  requireString(cfg, "uiTokensFile", { nullable: true });
  requireStringArray(cfg, "uiScanDirs");
  requireString(cfg, "uiCssDiffRegex", { nullable: true });
  if (cfg.uiCssDiffRegex !== null) {
    try {
      new RegExp(cfg.uiCssDiffRegex, "i");
    } catch (err) {
      configError("INVALID_HARNESS_CONFIG", `uiCssDiffRegex is an invalid regex: ${err.message}`);
    }
  }
  requireNumber(cfg, "minUiFontPx", { min: 1 });
  validateBuildGateScripts(cfg, "buildGateScripts");
  if (Object.prototype.hasOwnProperty.call(cfg, "cmakeGateScripts")) {
    validateBuildGateScripts(cfg, "cmakeGateScripts");
  }
  requireRegexArray(cfg, "extraLeakRegexes");

  requireBoolean(cfg, "t3AutoDetect");
  requireString(cfg, "t3Bin", { nullable: true });
  requireNumber(cfg, "t3CliTimeoutMs", { integer: true, min: 1 });
  requireNumber(cfg, "t3StaleThreadMin", { min: 0 });
  if (typeof cfg.t3MinVersion !== "string" || !SEMVER_RE.test(cfg.t3MinVersion)) {
    configError("INVALID_HARNESS_CONFIG", "t3MinVersion must be a Semantic Versioning string.");
  }
  requireBoolean(cfg, "t3WakeupCritical");
  requireEnum(cfg, "t3DefaultWorkspaceStrategy", T3_WORKSPACE_STRATEGIES);

  requireEnum(cfg, "openCodeTransport", OPENCODE_TRANSPORTS);
  requireNumber(cfg, "openCodeProbeTimeoutMs", { integer: true, min: 1 });
  requireNumber(cfg, "openCodeCliTimeoutMs", { integer: true, min: 1 });

  requireBoolean(cfg, "swarmEnabled");
  requireEnum(cfg, "swarmConcurrencyMode", SWARM_CONCURRENCY_MODES);
  requireNullableInteger(cfg, "swarmMinConcurrentSessions", 1);
  requireNullableInteger(cfg, "swarmMaxConcurrentSessions", 1);
  const hasMin = typeof cfg.swarmMinConcurrentSessions === "number";
  const hasMax = typeof cfg.swarmMaxConcurrentSessions === "number";
  if (hasMin && hasMax && cfg.swarmMinConcurrentSessions > cfg.swarmMaxConcurrentSessions) {
    configError(
      "SWARM_BOUNDS",
      `swarmMinConcurrentSessions (${cfg.swarmMinConcurrentSessions}) must be <= swarmMaxConcurrentSessions (${cfg.swarmMaxConcurrentSessions}).`,
    );
  }
  if (cfg.swarmConcurrencyMode === "bounded" && !hasMin && !hasMax) {
    configError(
      "SWARM_BOUNDS",
      "swarmConcurrencyMode \"bounded\" requires swarmMinConcurrentSessions and/or swarmMaxConcurrentSessions.",
    );
  }

  if (!Array.isArray(cfg.swarmRoles) || cfg.swarmRoles.length === 0) {
    configError("INVALID_HARNESS_CONFIG", "swarmRoles must be a non-empty array.");
  }
  const roleIds = new Set();
  for (const [index, role] of cfg.swarmRoles.entries()) {
    if (!role || typeof role !== "object" || Array.isArray(role)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}] must be an object.`);
    }
    if (typeof role.id !== "string" || role.id.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].id must be a non-empty string.`);
    }
    if (roleIds.has(role.id)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles contains duplicate id "${role.id}".`);
    }
    roleIds.add(role.id);
    if (!SWARM_ROLE_KINDS.has(role.kind)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].kind must be one of: ${[...SWARM_ROLE_KINDS].join(", ")}.`);
    }
    if (role.maxConcurrent !== null && (!Number.isInteger(role.maxConcurrent) || role.maxConcurrent < 1)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].maxConcurrent must be null or a positive integer.`);
    }
    if (typeof role.readOnly !== "boolean") {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}].readOnly must be a boolean.`);
    }
    const provider = roleProvider(role);
    if (provider !== null && (typeof provider !== "string" || provider.length === 0)) {
      configError("INVALID_HARNESS_CONFIG", `swarmRoles[${index}] provider must be a non-empty string when present.`);
    }
  }

  if (!Array.isArray(cfg.swarmInteractiveOnlyProviders)) {
    configError("INVALID_HARNESS_CONFIG", "swarmInteractiveOnlyProviders must be an array of provider names.");
  }
  const interactiveOnly = new Set();
  for (const [index, provider] of cfg.swarmInteractiveOnlyProviders.entries()) {
    if (typeof provider !== "string" || provider.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `swarmInteractiveOnlyProviders[${index}] must be a non-empty string.`);
    }
    interactiveOnly.add(provider.trim().toLowerCase());
  }
  requireBoolean(cfg, "swarmRequireVerifier");

  if (!cfg.sessionHealth || typeof cfg.sessionHealth !== "object" || Array.isArray(cfg.sessionHealth)) {
    configError("INVALID_HARNESS_CONFIG", "sessionHealth must be a JSON object.");
  }
  const sessionHealthCfg = { ...DEFAULT_HARNESS_CONFIG.sessionHealth, ...cfg.sessionHealth };
  for (const key of ["maxCronRuns", "maxCronItems"]) {
    if (!Number.isInteger(sessionHealthCfg[key]) || sessionHealthCfg[key] < 1) {
      configError("INVALID_HARNESS_CONFIG", `sessionHealth.${key} must be a positive integer.`);
    }
  }
  if (!Array.isArray(sessionHealthCfg.protectedCronWorktreeBranches)) {
    configError("INVALID_HARNESS_CONFIG", "sessionHealth.protectedCronWorktreeBranches must be an array of strings.");
  }
  for (const [index, pattern] of sessionHealthCfg.protectedCronWorktreeBranches.entries()) {
    if (typeof pattern !== "string" || pattern.trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `sessionHealth.protectedCronWorktreeBranches[${index}] must be a non-empty string.`);
    }
    try {
      new RegExp(pattern, "i");
    } catch (err) {
      configError("INVALID_HARNESS_CONFIG", `sessionHealth.protectedCronWorktreeBranches[${index}] is an invalid regex: ${err.message}`);
    }
  }

  if (Object.prototype.hasOwnProperty.call(cfg, "runtimeProof")) {
    validateRuntimeProofObject(cfg.runtimeProof);
  } else {
    configError("INVALID_HARNESS_CONFIG", "runtimeProof must be a JSON object.");
  }

  // v1.3.3 locked rotation / stall / research / parallelism keys.
  requireNumber(cfg, "sessionRotationMaxItems", { integer: true, min: 1 });
  requireNumber(cfg, "sessionRotationMaxRuns", { integer: true, min: 1 });
  requireNumber(cfg, "workerStallWarnMin", { integer: true, min: 1 });
  requireNumber(cfg, "researchStaleWarnMin", { integer: true, min: 1 });
  requireNumber(cfg, "minParallelWorkers", { integer: true, min: 0 });

  // v1.3.3 anti-substitution & silent-block audit policy.
  const rba = cfg.requirementBlockAudit;
  if (!rba || typeof rba !== "object" || Array.isArray(rba)) {
    configError("INVALID_HARNESS_CONFIG", "requirementBlockAudit must be a JSON object.");
  }
  requireBoolean(rba, "enabled");
  requireBoolean(rba, "failOnFindings");
  requireStringArray(rba, "scanPaths");
  requireStringArray(rba, "markers", { allowEmpty: false });
  for (const [index, marker] of rba.markers.entries()) {
    if (String(marker).trim().length === 0) {
      configError("INVALID_HARNESS_CONFIG", `requirementBlockAudit.markers[${index}] must be a non-empty status label.`);
    }
  }

  // Terms-of-service invariant: an interactive-only provider (for example an IDE
  // subscription) may drive at most one human-paced session. It must never be assigned
  // to an automated implementer/scout/verifier lane or to any lane that fans out in parallel.
  for (const role of cfg.swarmRoles) {
    const provider = roleProvider(role);
    if (!provider || !interactiveOnly.has(provider.toLowerCase())) continue;
    const automated = role.kind === "implementer" || role.kind === "scout" || role.kind === "verifier";
    if (automated || role.maxConcurrent !== 1) {
      configError(
        "SWARM_TOS_VIOLATION",
        `Swarm role "${role.id}" assigns interactive-only provider "${provider}" to an automated or parallel lane.`,
      );
    }
  }

  return cfg;
}

export function loadHarnessConfig(repoRoot) {
  const resolvedRoot = path.resolve(repoRoot);
  const cfgPath = path.join(resolvedRoot, ".agent-harness.json");
  let userCfg = {};
  let cfgStat = null;
  try {
    cfgStat = fs.lstatSync(cfgPath);
  } catch (err) {
    if (!err || err.code !== "ENOENT") {
      configError("INVALID_HARNESS_CONFIG", `Cannot read ${cfgPath}: ${err && err.message ? err.message : String(err)}`);
    }
  }
  if (cfgStat) {
    if (cfgStat.isSymbolicLink() || !cfgStat.isFile()) {
      configError("INVALID_HARNESS_CONFIG", `Config ${cfgPath} must be a regular file (symlinks and directories are refused).`);
    }
    let rootReal;
    let cfgReal;
    try {
      rootReal = fs.realpathSync(resolvedRoot);
      cfgReal = fs.realpathSync(cfgPath);
    } catch (err) {
      configError("INVALID_HARNESS_CONFIG", `Cannot resolve ${cfgPath}: ${err && err.message ? err.message : String(err)}`);
    }
    if (!isPathWithinDir(rootReal, cfgReal)) {
      configError("INVALID_HARNESS_CONFIG", `Config ${cfgPath} realpath escapes repository root.`);
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8").replace(/^\uFEFF/, ""));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        configError("INVALID_HARNESS_CONFIG", `Invalid JSON in ${cfgPath}: Root JSON value must be an object.`);
      }
      userCfg = parsed;
    } catch (err) {
      if (err && err.name === "HarnessConfigError") throw err;
      configError("INVALID_HARNESS_CONFIG", `Invalid JSON in ${cfgPath}: ${err && err.message ? err.message : String(err)}`);
    }
  }
  const defaults = structuredClone(DEFAULT_HARNESS_CONFIG);
  const hasUserT3 = Object.prototype.hasOwnProperty.call(userCfg, "t3");
  const mergedT3 = hasUserT3
    ? (userCfg.t3 && typeof userCfg.t3 === "object" && !Array.isArray(userCfg.t3)
      ? { ...defaults.t3, ...structuredClone(userCfg.t3) }
      : userCfg.t3)
    : { ...defaults.t3 };
  const hasUserHardcode = Object.prototype.hasOwnProperty.call(userCfg, "hardcodeAudit");
  const mergedHardcode = hasUserHardcode
    ? (userCfg.hardcodeAudit && typeof userCfg.hardcodeAudit === "object" && !Array.isArray(userCfg.hardcodeAudit)
      ? { ...defaults.hardcodeAudit, ...structuredClone(userCfg.hardcodeAudit) }
      : userCfg.hardcodeAudit)
    : structuredClone(defaults.hardcodeAudit);
  const hasUserRequirementBlock = Object.prototype.hasOwnProperty.call(userCfg, "requirementBlockAudit");
  const mergedRequirementBlock = hasUserRequirementBlock
    ? (userCfg.requirementBlockAudit && typeof userCfg.requirementBlockAudit === "object" && !Array.isArray(userCfg.requirementBlockAudit)
      ? { ...defaults.requirementBlockAudit, ...structuredClone(userCfg.requirementBlockAudit) }
      : userCfg.requirementBlockAudit)
    : structuredClone(defaults.requirementBlockAudit);
  const mergeNestedDefaults = (key) => {
    const hasUser = Object.prototype.hasOwnProperty.call(userCfg, key);
    if (!hasUser) return structuredClone(defaults[key]);
    const value = userCfg[key];
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return { ...structuredClone(defaults[key]), ...structuredClone(value) };
    }
    return value;
  };
  const mergedAuditBase = mergeNestedDefaults("audit");
  let mergedAudit = mergedAuditBase;
  if (mergedAuditBase && typeof mergedAuditBase === "object" && !Array.isArray(mergedAuditBase)) {
    const mergedAuditNested = { ...mergedAuditBase };
    for (const nestedKey of ["promptHygiene", "defaultOnWiring"]) {
      const rawNested = mergedAuditBase[nestedKey];
      if (rawNested && typeof rawNested === "object" && !Array.isArray(rawNested)) {
        mergedAuditNested[nestedKey] = {
          ...structuredClone(defaults.audit[nestedKey]),
          ...structuredClone(rawNested),
        };
      }
    }
    mergedAudit = mergedAuditNested;
  }
  const merged = {
    ...defaults,
    ...structuredClone(userCfg),
    t3: mergedT3,
    hardcodeAudit: mergedHardcode,
    requirementBlockAudit: mergedRequirementBlock,
    privacy: mergeNestedDefaults("privacy"),
    audit: mergedAudit,
    requirements: mergeNestedDefaults("requirements"),
    drive: mergeNestedDefaults("drive"),
    sessionHealth: mergeNestedDefaults("sessionHealth"),
    runtimeProof: mergeNestedDefaults("runtimeProof"),
  };
  const validated = validateHarnessConfig(merged);
  if (validated.autoIncludeRequirementDocsAsStanding) {
    const normalizeRel = (value) => String(value || "").replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
    const set = new Set(validated.standingPureDocs);
    const reqCfg = validated.requirements;
    for (const subRaw of [reqCfg.requirementDir, reqCfg.archiveDir]) {
      const sub = normalizeRel(subRaw);
      if (!sub) continue;
      const d = path.join(resolvedRoot, ...sub.split("/"));
      if (fs.existsSync(d)) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          if (e.isFile() && e.name.endsWith(".md")) set.add(`${sub}/${e.name}`);
        }
      }
    }
    for (const relRaw of [reqCfg.operatorWordsPath, reqCfg.goalPromptsPath]) {
      const rel = normalizeRel(relRaw);
      if (!rel || set.has(rel)) continue;
      const full = path.join(resolvedRoot, ...rel.split("/"));
      try {
        if (fs.lstatSync(full).isFile()) set.add(rel);
      } catch {}
    }
    validated.standingPureDocs = [...set];
  }
  return validated;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function detectOperatorIdentities(repoRoot) {
  const candidates = new Set();
  try {
    const u = os.userInfo().username;
    if (u) candidates.add(u.trim());
  } catch {}
  for (const envKey of ["USERNAME", "USER"]) {
    if (process.env[envKey]) candidates.add(process.env[envKey].trim());
  }
  try {
    const gitName = execFileSync("git", ["config", "user.name"], {
      cwd: repoRoot,
      env: cleanGitEnv(),
      encoding: "utf8",
      maxBuffer: DEFAULT_GIT_MAX_BUFFER,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
    if (gitName) candidates.add(gitName);
  } catch {}

  const regexes = [];
  for (const name of candidates) {
    if (!name || name.length < 4 || GENERIC_NAMES.has(name.toLowerCase())) continue;
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      regexes.push(new RegExp(parts.map(escapeRegex).join("\\s*"), "gi"));
    } else if (name.length >= 5) {
      regexes.push(new RegExp(`\\b${escapeRegex(name)}\\b`, "gi"));
    }
  }
  return regexes;
}
