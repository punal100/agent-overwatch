#!/usr/bin/env node
// Harness-agnostic pre-commit / pre-gate discipline guard:
// <15 KB operator-words.md, GFM & HTML links/anchors, dynamic path/identity leaks, UTF-8 / HTML-alt / '?' encoding corruption, diff hygiene, and optional build gates.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  isMainModule,
  loadHarnessConfig,
  detectOperatorIdentities,
  cleanGitEnv,
  DEFAULT_HARNESS_CONFIG,
  HarnessConfigError,
  stripInlineCodeSpans,
  resolveRequirementsConfig,
  normalizeBuildGateScripts,
} from "./harness-config.mjs";
import { validateSafeRelativePath } from "./fs-git-safety.mjs";
import {
  DEFAULT_SCAN_CONCURRENCY,
  scanTrackedFilesForPrivacy,
  scanTrackedFilesForPrivacyAsync,
  resolvePrivacyScanOptionsFromConfig,
  listTrackedFiles,
  walkRepoFiles,
  collectIdentityPatterns,
  isPlaceholderPath,
} from "./privacy-scan.mjs";
import { analyzePromptText } from "./record-prompt.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DIATAXIS_QUADRANTS = ["tutorials", "how-to", "reference", "explanation"];
const BINARY_PROBE_BYTES = 4096;
const SNIPPET_MAX_CHARS = 160;
const MAX_TUTORIAL_TABLE_ROWS = 25;
const DEFAULT_MAX_OPERATOR_WORDS_BYTES = 15360;
const GIT_DIFF_MAX_BUFFER = 16 * 1024 * 1024;
const BUILD_GATE_MAX_BUFFER = 16 * 1024 * 1024;
const DOC_READ_CONCURRENCY = DEFAULT_SCAN_CONCURRENCY;
const MAX_HARDCODE_FILE_BYTES = 1 * 1024 * 1024;
const DEFAULT_CUSTOM_CHECK_TIMEOUT_MS = 120000;
const DEFAULT_CUSTOM_CHECK_MAX_BUFFER = 16 * 1024 * 1024;
const CUSTOM_CHECK_OUTPUT_MAX_CHARS = 4000;
const HARDCODE_SOURCE_EXTS = new Set([".mjs", ".js", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".go", ".rs", ".sh", ".ps1"]);
const JS_LIKE_EXTS = new Set([".mjs", ".js", ".cjs", ".ts", ".tsx", ".jsx"]);
const HARDCODE_ALLOW_RE = /(?<![A-Za-z0-9_-])hardcode-allow(?![A-Za-z0-9_-])/i;
const NAMED_CONST_DECL_RE = /^\s*(?:export\s+)?(?:const|let|var|readonly|final|static)\s+[A-Z][A-Z0-9_]{2,}\b/;
const UPPER_CONST_ASSIGN_RE = /^\s*(?:export\s+)?(?:(?:const|let|var|readonly|final|static)\s+)?[A-Z][A-Z0-9_]{2,}\s*[:=]/;
const CONFIG_DEFAULT_KEY_RE = /^\s*["']?[a-z][A-Za-z0-9_]*(?:TimeoutMs|MaxBytes|Bytes|Port|Sec|Min|Hours|GiB|MiB|Px|Yellow|Red|Ms|Interval|Delay|Limit)["']?\s*:/;
const LOOPBACK_PORT_RE = /\b(?:127\.0\.0\.1|localhost|0\.0\.0\.0):\d{2,5}\b|\.(?:listen)\s*\(\s*(\d{2,5})\b|\bport\s*[:=]\s*(\d{2,5})\b/gi;
const RAW_SLEEP_TIMER_RE = /\b(?:setTimeout|setInterval)\s*\([^;\n]{1,200},\s*(\d{3,})\s*(?:,|\))|\b(?:sleep|sleepSync|Atomics\.wait)\s*\([^)\n]{0,120}\b(\d{3,})\s*\)/g;
const RAW_MAX_BUFFER_RE = /\bmaxBuffer\s*:\s*(\d{5,})\b/g;
const RAW_MAGIC_THRESHOLD_RE = /(?<!=)(?:>=|<=|>|<)\s*(\d{4,})\b/g;
const RAW_LOCAL_PATH_RE = /["'`]((?:[A-Za-z]:(?:\\|\/(?!\/))[^"'`\r\n]+|\/(?:Users|home)\/[A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+){0,2}(?:\/[^"'`\r\n]+)?))["'`]/g;
const REGEX_PREV_KEYWORDS = new Set(["return", "case", "throw", "in", "of", "typeof", "void", "delete", "new", "yield", "await", "else", "do", "default"]);

function canStartRegexLiteral(codeBeforeSlash) {
  const trimmed = codeBeforeSlash.trimEnd();
  if (!trimmed) return true;
  // Postfix update operators end an expression: `a++ / b` and `a-- / 2` divide, they never
  // open a regex literal, so `++`/`--` must veto the `+`/`-` operator heuristic below.
  if (trimmed.endsWith("++") || trimmed.endsWith("--")) return false;
  const last = trimmed[trimmed.length - 1];
  if ("([{:;,=!&|?+-*%^~<>".includes(last)) return true;
  const kwMatch = trimmed.match(/([A-Za-z_$][A-Za-z0-9_$]*)$/);
  if (!kwMatch) return false;
  // `obj.default / 2` is member access followed by division, not the `default` keyword.
  if (trimmed.slice(0, kwMatch.index).endsWith(".")) return false;
  return REGEX_PREV_KEYWORDS.has(kwMatch[1]);
}

function createSourceScanState() {
  return { inBlockComment: false, templateFrames: [] };
}

// Strip JS-style (and hash-style) comments from a single physical line while preserving code,
// string literals, regex literals, and template literal text. The returned `comments` accumulator
// is the ONLY text that may waive hardcode findings, so markers inside string literals or
// identifiers can never silence a real magic value.
//
// Template literals are tracked with a frame stack: each open template records whether the scanner
// currently sits in literal text or inside its `${ ... }` expression plus the brace depth of that
// expression. Nested templates, quotes, comments, and regexes inside `${ ... }` therefore never
// desync outer template text or leak `/*` into block-comment state.
function stripSourceCommentsFromLine(line, { ext, state = null }) {
  const hashComments = ext === ".py" || ext === ".sh" || ext === ".ps1";
  const jsLike = JS_LIKE_EXTS.has(ext);
  const templateFrames = Array.isArray(state && state.templateFrames)
    ? state.templateFrames.map((frame) => ({ inExpr: Boolean(frame.inExpr), braceDepth: Number(frame.braceDepth) || 0 }))
    : [];
  const outParts = [];
  const commentParts = [];
  let inBlock = Boolean(state && state.inBlockComment);
  let quote = null;
  const topTemplate = () => (templateFrames.length > 0 ? templateFrames[templateFrames.length - 1] : null);
  const inTemplateText = () => {
    const frame = topTemplate();
    return Boolean(frame && !frame.inExpr);
  };
  let i = 0;
  while (i < line.length) {
    if (inBlock) {
      const close = line.indexOf("*/", i);
      if (close === -1) {
        commentParts.push(line.slice(i));
        i = line.length;
      } else {
        commentParts.push(line.slice(i, close + 2));
        inBlock = false;
        i = close + 2;
      }
      continue;
    }
    if (inTemplateText()) {
      const frame = topTemplate();
      const chunkStart = i;
      while (i < line.length) {
        const ch = line[i];
        if (ch === "\\") {
          i += i + 1 < line.length ? 2 : 1;
          continue;
        }
        if (ch === "`") {
          i++;
          templateFrames.pop();
          break;
        }
        if (ch === "$" && line[i + 1] === "{") {
          i += 2;
          frame.inExpr = true;
          frame.braceDepth = 0;
          break;
        }
        i++;
      }
      if (i > chunkStart) outParts.push(line.slice(chunkStart, i));
      continue;
    }
    if (quote) {
      const chunkStart = i;
      while (i < line.length) {
        const ch = line[i];
        if (ch === "\\") {
          i += i + 1 < line.length ? 2 : 1;
          continue;
        }
        i++;
        if (ch === quote) {
          quote = null;
          break;
        }
      }
      if (i > chunkStart) outParts.push(line.slice(chunkStart, i));
      continue;
    }
    const ch = line[i];
    const next = line[i + 1];
    if (ch === "`" && jsLike) {
      templateFrames.push({ inExpr: false, braceDepth: 0 });
      outParts.push(line.slice(i, i + 1));
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      outParts.push(line.slice(i, i + 1));
      i++;
      continue;
    }
    if (!hashComments && ch === "/" && next === "*") {
      inBlock = true;
      commentParts.push("/*");
      i += 2;
      continue;
    }
    if (!hashComments && ch === "/" && next === "/") {
      commentParts.push(line.slice(i + 2));
      break;
    }
    if (jsLike && ch === "/" && next !== "/" && next !== "*" && canStartRegexLiteral(outParts.join(""))) {
      // Consume regex literal including [...] character classes so /[/*]/ never opens a block comment.
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < line.length) {
        const rc = line[j];
        if (rc === "\\" && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (rc === "[") inClass = true;
        else if (rc === "]" && inClass) inClass = false;
        else if (rc === "/" && !inClass) {
          closed = true;
          j++;
          while (j < line.length && /[a-z]/i.test(line[j])) j++;
          break;
        }
        j++;
      }
      if (closed) {
        outParts.push(line.slice(i, j));
        i = j;
        continue;
      }
    }
    if (hashComments && ch === "#") {
      commentParts.push(line.slice(i + 1));
      break;
    }
    const exprFrame = topTemplate();
    if (exprFrame && exprFrame.inExpr) {
      if (ch === "{") {
        exprFrame.braceDepth += 1;
        outParts.push(line.slice(i, i + 1));
        i++;
        continue;
      }
      if (ch === "}") {
        if (exprFrame.braceDepth === 0) exprFrame.inExpr = false;
        else exprFrame.braceDepth -= 1;
        outParts.push(line.slice(i, i + 1));
        i++;
        continue;
      }
    }
    const exprActive = Boolean(exprFrame && exprFrame.inExpr);
    const start = i;
    i++;
    while (i < line.length) {
      const c = line[i];
      if (c === '"' || c === "'" || c === "`" || c === "/" || (hashComments && c === "#") || (exprActive && (c === "{" || c === "}"))) break;
      i++;
    }
    outParts.push(line.slice(start, i));
  }
  return { code: outParts.join(""), comments: commentParts.join(""), state: { inBlockComment: inBlock, templateFrames } };
}

// Characters that legitimately precede a JSX opening tag in expression position. A bare `<ident`
// comparison (for example `if (a <b && c > 5000)`) is NOT JSX: it follows an identifier, not one of
// these expression-start tokens.
const JSX_PREV_CHARS = new Set(["(", "[", "{", ",", ";", ":", "?", "!", "&", "|", "=", ">", "+", "-", "*", "%", "^", "~"]);

function isJsxOpeningContext(line, index) {
  const before = line.slice(0, index).replace(/[ \t]+$/, "");
  if (!before) return true;
  if (before.endsWith("++") || before.endsWith("--")) return false;
  if (before.endsWith("=>")) return true;
  if (/\breturn$/.test(before)) return true;
  return JSX_PREV_CHARS.has(before[before.length - 1]);
}

// Scan one JSX opening/self-closing tag starting at `start` (the `<`). Attribute expressions in
// `{ ... }` are collected so their code (for example `<Comp limit={n > 12345} />`) survives tag
// stripping and remains visible to the hardcode audit. Comparison/logical operators outside braces
// mean the text is an expression, not a tag, so we bail out instead of erasing real code.
function scanJsxTag(line, start) {
  let j = start + 1;
  if (!/[A-Za-z]/.test(line[j] || "")) return null;
  let nameLen = 0;
  while (j + nameLen < line.length && /[A-Za-z0-9._:-]/.test(line[j + nameLen])) nameLen++;
  if (nameLen === 0) return null;
  j += nameLen;
  const afterName = line[j] || "";
  if (afterName && !/[\s/>{]/.test(afterName)) return null;
  const expressions = [];
  let braceDepth = 0;
  let exprStart = -1;
  let q = null;
  while (j < line.length) {
    const c = line[j];
    if (q) {
      if (c === "\\" && j + 1 < line.length) {
        j += 2;
        continue;
      }
      if (c === q) q = null;
      j++;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      q = c;
      j++;
      continue;
    }
    if (c === "{") {
      if (braceDepth === 0) exprStart = j + 1;
      braceDepth++;
      j++;
      continue;
    }
    if (c === "}") {
      if (braceDepth === 0) return null;
      braceDepth--;
      if (braceDepth === 0 && exprStart !== -1) {
        expressions.push(line.slice(exprStart, j));
        exprStart = -1;
      }
      j++;
      continue;
    }
    if (braceDepth === 0) {
      if (c === ">") return { end: j, expressions };
      if (c === "?") return null;
      if ((c === "&" && line[j + 1] === "&") || (c === "|" && line[j + 1] === "|")) return null;
      if (c === "," || c === ";" || c === "(" || c === ")") return null;
    }
    j++;
  }
  return null;
}

function stripJsxTags(line) {
  let out = "";
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "<") {
      if (line.startsWith("<>", i)) {
        out += " ";
        i += 2;
        continue;
      }
      if (line.startsWith("</>", i)) {
        out += " ";
        i += 3;
        continue;
      }
      if (line[i + 1] === "/") {
        // Only a well-formed closing tag `</Name>` is JSX. `a </foo/.source.length && c > 5000` is
        // regex/less-than code and must never be erased.
        const closing = /^<\/[A-Za-z][A-Za-z0-9._:-]*\s*>/.exec(line.slice(i));
        if (closing) {
          out += " ";
          i += closing[0].length;
          continue;
        }
      }
      if (isJsxOpeningContext(line, i)) {
        const tag = scanJsxTag(line, i);
        if (tag) {
          // Recurse into attribute expressions: nested JSX such as `<span>2026</span>` is stripped so
          // its text cannot masquerade as a comparison, while nested limits like `{n > 12345}` survive.
          out += ` ${tag.expressions.map(stripJsxTags).join(" ")} `;
          i = tag.end + 1;
          continue;
        }
      }
    }
    out += ch;
    i++;
  }
  return out;
}

function globToRegExp(glob) {
  const normalized = String(glob || "").replace(/\\/g, "/").replace(/^\.\//, "");
  let out = "^";
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") {
          out += "(?:.*/)?";
          i += 2;
        } else {
          out += ".*";
          i += 1;
        }
      } else {
        out += "[^/]*";
      }
    } else if (ch === "?") {
      out += "[^/]";
    } else {
      out += escapeRegex(ch);
    }
  }
  out += "$";
  return new RegExp(out, "i");
}

function compileIncludePrefixes(includes) {
  const compiled = [];
  for (const inc of includes || []) {
    const clean = String(inc || "").replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
    if (!clean) continue;
    if (clean.includes("*")) {
      compiled.push({ globRe: globToRegExp(clean), prefix: null });
    } else {
      compiled.push({ globRe: null, prefix: clean });
    }
  }
  return compiled;
}

function matchesIncludePrefix(rel, compiledIncludes) {
  const norm = rel.replace(/\\/g, "/").replace(/^\.\//, "");
  for (const spec of compiledIncludes) {
    if (spec.globRe) {
      if (spec.globRe.test(norm)) return true;
    } else if (norm === spec.prefix || norm.startsWith(`${spec.prefix}/`)) {
      return true;
    }
  }
  return false;
}

export function auditHardcodedValues(repoRoot = REPO_ROOT, { cfg = null, files = null } = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const effectiveCfg = cfg || loadHarnessConfig(root);
  const hcCfg = effectiveCfg.hardcodeAudit || { enabled: true, include: [], exclude: [], allowPatterns: [] };
  if (!hcCfg.enabled) {
    return { enabled: false, ok: true, filesScanned: 0, findings: [], durationMs: Date.now() - started };
  }
  const allFiles = Array.isArray(files) ? files : (listTrackedFiles(root) || walkRepoFiles(root));
  const includeList = Array.isArray(hcCfg.include) ? hcCfg.include : [];
  const includePrefixes = compileIncludePrefixes(includeList);
  const excludeRes = (hcCfg.exclude || []).map((g) => globToRegExp(g));
  const allowRes = (hcCfg.allowPatterns || []).map((p) => new RegExp(p, "i"));
  const findings = [];
  let filesScanned = 0;

  for (const rel of allFiles) {
    const ext = path.extname(rel).toLowerCase();
    if (!HARDCODE_SOURCE_EXTS.has(ext)) continue;
    if (includePrefixes.length > 0 && !matchesIncludePrefix(rel, includePrefixes)) continue;
    if (excludeRes.some((re) => re.test(rel))) continue;
    const full = path.join(root, rel);
    let text;
    try {
      const st = fs.lstatSync(full);
      if (!st.isFile() || st.isSymbolicLink() || st.size > MAX_HARDCODE_FILE_BYTES) continue;
      const buf = fs.readFileSync(full);
      if (buf.subarray(0, Math.min(buf.length, BINARY_PROBE_BYTES)).includes(0)) continue;
      text = buf.toString("utf8");
    } catch {
      continue;
    }
    filesScanned++;
    const lines = text.split(/\r?\n/);
    let scanState = createSourceScanState();
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const stripped = stripSourceCommentsFromLine(rawLine, { ext, state: scanState });
      scanState = stripped.state;
      const codeLine = stripped.code;
      const trimmed = codeLine.trim();
      if (!trimmed) continue;
      // Waive only on a marker written inside an actual comment on this line; a marker inside a
      // string literal or identifier (`const s = "hardcode-allow"`) must never silence a finding.
      if (HARDCODE_ALLOW_RE.test(stripped.comments)) continue;
      if (allowRes.some((re) => { re.lastIndex = 0; return re.test(rawLine); })) continue;

      const isNamedConst = NAMED_CONST_DECL_RE.test(codeLine) || UPPER_CONST_ASSIGN_RE.test(codeLine);
      const isConfigDefault = CONFIG_DEFAULT_KEY_RE.test(codeLine);

      // 1. Suspicious hardcoded local paths in governed source code.
      RAW_LOCAL_PATH_RE.lastIndex = 0;
      let m;
      while ((m = RAW_LOCAL_PATH_RE.exec(codeLine)) !== null) {
        const candidate = m[1];
        if (!candidate || isPlaceholderPath(candidate)) continue;
        // Skip regex/doc usage strings that are not real local paths.
        if (/[*?[\]{}()]/.test(candidate)) continue;
        findings.push({
          file: rel,
          line: i + 1,
          kind: "hardcoded-local-path",
          detail: `Hardcoded local path literal (${candidate.slice(0, 48)}) - move to config or environment`,
        });
      }

      if (isNamedConst) continue;

      // 1b. Raw maxBuffer >= 100000 checked before CONFIG_DEFAULT_KEY_RE so options objects cannot bypass it.
      if (codeLine.includes("maxBuffer")) {
        RAW_MAX_BUFFER_RE.lastIndex = 0;
        while ((m = RAW_MAX_BUFFER_RE.exec(codeLine)) !== null) {
          const numStr = m[1];
          findings.push({
            file: rel,
            line: i + 1,
            kind: "magic-threshold",
            detail: `Unexplained magic maxBuffer literal (${numStr}) - define a named UPPER_SNAKE_CASE constant`,
          });
        }
      }

      if (isConfigDefault) continue;

      // 2. Hardcoded loopback/ephemeral port numbers outside named constants/config defaults.
      LOOPBACK_PORT_RE.lastIndex = 0;
      while ((m = LOOPBACK_PORT_RE.exec(codeLine)) !== null) {
        const snippet = m[0];
        if (/\b(?:usage\s*:|example\s*:|http:\/\/host:port)\b/i.test(codeLine)) continue;
        // Allow clearly labeled default/config option objects like `defaultConfig = { port: 8080 }` while flagging live listen/loopback literals.
        if (
          /^port\s*[:=]/i.test(snippet) &&
          codeLine.includes("{") &&
          /(?:default|config|cfg|options|opts|schema)/i.test(codeLine)
        ) {
          continue;
        }
        findings.push({
          file: rel,
          line: i + 1,
          kind: "hardcoded-port",
          detail: `Hardcoded loopback/port literal "${snippet}" - hoist to an UPPER_SNAKE_CASE constant or config`,
        });
      }

      // 3. Raw setTimeout / setInterval / sleep magic literals >= 100ms (bounded quantifier prevents ReDoS).
      if (/\d{3}/.test(codeLine)) {
        RAW_SLEEP_TIMER_RE.lastIndex = 0;
        while ((m = RAW_SLEEP_TIMER_RE.exec(codeLine)) !== null) {
          const msVal = m[1] || m[2];
          findings.push({
            file: rel,
            line: i + 1,
            kind: "magic-timer-literal",
            detail: `Raw timer/sleep literal (${msVal}ms) - hoist to a named UPPER_SNAKE_CASE constant or config option`,
          });
        }
      }

      // 4. Unexplained large magic thresholds (>= 1000 in comparisons).
      if (/\d{4}/.test(codeLine)) {
        const thresholdCode = (ext === ".jsx" || ext === ".tsx")
          ? stripJsxTags(codeLine)
          : codeLine;
        RAW_MAGIC_THRESHOLD_RE.lastIndex = 0;
        while ((m = RAW_MAGIC_THRESHOLD_RE.exec(thresholdCode)) !== null) {
          const numStr = m[1];
          const num = Number(numStr);
          // Allow standard calendar/year/unit conversions (1000, 1024, 3600, 60000) and non-magic expressions.
          if ([1000, 1024, 2000, 2048, 3600, 4096, 60000, 86400].includes(num)) continue;
          // Skip CLI range validation bounds (parseNumericFlag / max: ...).
          if (/\b(?:parseNumericFlag|min:|max:|maxFindings|maxBytes|maxLines|timeoutMs|maxBuffer\s*>)/.test(codeLine)) continue;
          findings.push({
            file: rel,
            line: i + 1,
            kind: "magic-threshold",
            detail: `Unexplained magic threshold literal (${numStr}) - define a named UPPER_SNAKE_CASE constant`,
          });
        }
      }
    }
  }

  return {
    enabled: true,
    ok: findings.length === 0,
    filesScanned,
    findings,
    durationMs: Date.now() - started,
  };
}

// Anti-substitution & silent-block audit. Scans requirement/status prose for explicit
// requirement-status markers used in structured contexts (status fields, line-leading badges,
// bracketed badges, table status columns/exact cells, shields/HTML badges) while ignoring
// fenced code, inline code spans, negative assertions, and raw verbatim operator prose. Advisory
// by default: `ok` only fails when `failOnFindings` is on or `strict: true` is passed explicitly.
const REQUIREMENT_STATUS_LABELS = new Set([
  "status",
  "state",
  "result",
  "verdict",
  "todo",
  "phase",
  "gate",
  "requirement",
  "req",
  "req status",
  "requirement status",
  "progress",
]);
const REQUIREMENT_STATUS_KEY_ALT = "requirement[ \\t]+status|req[ \\t]+status|requirement|req|status|state|result|verdict|todo|phase|gate|progress";
const REQUIREMENT_LINE_PREFIX_SRC = "^[ \\t]*(?:(?:>[ \\t]*)|(?:[-*+][ \\t]+)|(?:#{1,6}[ \\t]+))*";
const REQUIREMENT_LINE_PREFIX_RE = new RegExp(REQUIREMENT_LINE_PREFIX_SRC);
const REQUIREMENT_STATUS_FIELD_RE = new RegExp(
  `${REQUIREMENT_LINE_PREFIX_SRC}(?:\\*\\*|__)?(?:${REQUIREMENT_STATUS_KEY_ALT})(?:\\*\\*|__)?[ \\t]*[:=](?:\\*\\*|__)?`,
  "i",
);
const REQUIREMENT_NEGATION_RE = /(?:\b(?:no|zero|none|not|never|without|anti)\b|(?<![A-Za-z0-9])0)[\s\-_/]*$/i;
// CommonMark emphasis-aware marker boundaries: `__BLOCKED__` is a bold status label while
// `my_blocked_var` is an identifier join. `__` emphasis is allowed on either side; a single `_`
// that joins an identifier stays rejected.
const REQUIREMENT_MARKER_START = "(?<![A-Za-z0-9-]|(?<!_)_)(?<![A-Za-z0-9_-]__)";
const REQUIREMENT_MARKER_END = "(?![A-Za-z0-9-]|_(?!_)|__[A-Za-z0-9_-])";
const REQUIREMENT_SHIELDS_URL_RE = /https?:\/\/(?:img\.)?shields\.io\/badge\/[^\s)\]"'<>]+/gi;
const REQUIREMENT_BRACKET_BADGE_RE = /!?\[([^\]\n]{1,80})\]/g;
const REQUIREMENT_MD_IMAGE_RE = /!\[([^\]\n]*)\]\([^)\n]*\)/g;
const REQUIREMENT_HTML_TAG_RE = /<([a-zA-Z][A-Za-z0-9-]*)\b([^<>]*?)>/g;
const REQUIREMENT_HTML_BADGE_CLASS_RE = /badge|status|pill|label|tag|chip/i;

function requirementNegated(text, hitStart) {
  let before = text.slice(Math.max(0, hitStart - 48), hitStart);
  before = before.replace(/[*_!\[(]+$/g, "");
  return REQUIREMENT_NEGATION_RE.test(before);
}

function markerMatchAt(text, index, markerRes) {
  for (const entry of markerRes) {
    entry.re.lastIndex = index;
    const m = entry.re.exec(text);
    if (m && m.index === index) return entry;
  }
  return null;
}

function isConfiguredOrUpperToken(token, marker) {
  return token === marker || token === marker.toUpperCase();
}

function normalizeExactMarkerText(text) {
  let value = String(text || "").trim();
  for (let guard = 0; guard < 4; guard++) {
    const before = value;
    if (value.startsWith("**") && value.endsWith("**") && value.length >= 4) value = value.slice(2, -2).trim();
    else if (value.startsWith("__") && value.endsWith("__") && value.length >= 4) value = value.slice(2, -2).trim();
    else if (value.startsWith("![") && value.endsWith("]") && value.length >= 3) value = value.slice(2, -1).trim();
    else if (value.startsWith("[") && value.endsWith("]") && value.length >= 2) value = value.slice(1, -1).trim();
    if (value === before) break;
  }
  return value;
}

function exactMarkerEntry(text, markerRes, { caseInsensitive = true } = {}) {
  const normalized = normalizeExactMarkerText(text);
  if (!normalized) return null;
  const lower = normalized.toLowerCase();
  for (const entry of markerRes) {
    if (caseInsensitive) {
      if (lower === entry.marker.toLowerCase()) return entry;
    } else if (isConfiguredOrUpperToken(normalized, entry.marker)) {
      return entry;
    }
  }
  return null;
}

function requirementStatusFieldHit(text, markerRes) {
  const match = REQUIREMENT_STATUS_FIELD_RE.exec(text);
  if (!match) return null;
  let pos = match[0].length;
  while (pos < text.length && (text[pos] === " " || text[pos] === "\t")) pos++;
  for (let guard = 0; guard < 4; guard++) {
    if (text.startsWith("**", pos) || text.startsWith("__", pos)) {
      pos += 2;
      continue;
    }
    if (text.startsWith("![", pos)) {
      pos += 2;
      continue;
    }
    if (text[pos] === "[") {
      pos += 1;
      continue;
    }
    if (text[pos] === "!") {
      pos += 1;
      continue;
    }
    break;
  }
  const entry = markerMatchAt(text, pos, markerRes);
  if (!entry) return null;
  if (requirementNegated(text, pos)) return null;
  return entry;
}

function requirementLineLeadingBadgeHits(line, markerRes) {
  const hits = [];
  const prefix = REQUIREMENT_LINE_PREFIX_RE.exec(line);
  const prefixLength = prefix ? prefix[0].length : 0;
  const content = line.slice(prefixLength);
  if (!content) return hits;
  if (content.startsWith("[") || content.startsWith("![")) return hits;
  if (content.startsWith("**") || content.startsWith("__")) {
    const marker = content.startsWith("**") ? "**" : "__";
    const close = content.indexOf(marker, 2);
    if (close === -1) return hits;
    let inner = content.slice(2, close).trim();
    if (inner.endsWith(":")) inner = inner.slice(0, -1).trim();
    const entry = exactMarkerEntry(inner, markerRes, { caseInsensitive: false });
    if (!entry) return hits;
    if (requirementNegated(line, prefixLength + 2)) return hits;
    hits.push(entry);
    return hits;
  }
  const entry = markerMatchAt(content, 0, markerRes);
  if (!entry) return hits;
  const token = content.slice(0, entry.marker.length);
  if (!isConfiguredOrUpperToken(token, entry.marker)) return hits;
  if (!/^[ \t]*:/.test(content.slice(token.length))) return hits;
  if (requirementNegated(line, prefixLength)) return hits;
  hits.push(entry);
  return hits;
}

function requirementBracketBadgeHits(text, markerRes) {
  const hits = [];
  REQUIREMENT_BRACKET_BADGE_RE.lastIndex = 0;
  let match;
  while ((match = REQUIREMENT_BRACKET_BADGE_RE.exec(text)) !== null) {
    const entry = exactMarkerEntry(match[1], markerRes, { caseInsensitive: false });
    if (!entry) continue;
    if (requirementNegated(text, match.index)) continue;
    hits.push(entry);
  }
  return hits;
}

function splitTableRow(rawLine) {
  const line = String(rawLine || "").replace(/^[ \t]*(?:>[ \t]*)+/, "");
  const cells = [];
  let cur = "";
  let hasPipe = false;
  let trailingPipe = false;
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "\\" && i + 1 < line.length) {
      cur += ch + line[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      let run = 0;
      while (i + run < line.length && line[i + run] === "`") run++;
      let search = i + run;
      let closeAt = -1;
      while (search < line.length) {
        if (line[search] === "`") {
          let closeRun = 0;
          while (search + closeRun < line.length && line[search + closeRun] === "`") closeRun++;
          if (closeRun === run) {
            closeAt = search;
            break;
          }
          search += closeRun;
        } else {
          search++;
        }
      }
      if (closeAt !== -1) {
        cur += line.slice(i, closeAt + run);
        i = closeAt + run;
        continue;
      }
      cur += line.slice(i, i + run);
      i += run;
      continue;
    }
    if (ch === "|") {
      hasPipe = true;
      cells.push(cur);
      cur = "";
      if (line.slice(i + 1).trim() === "") trailingPipe = true;
      i++;
      continue;
    }
    cur += ch;
    i++;
  }
  if (!hasPipe) return null;
  cells.push(cur);
  if (cells.length > 0 && cells[0].trim() === "") cells.shift();
  if (trailingPipe && cells.length > 0 && cells[cells.length - 1].trim() === "") cells.pop();
  return cells.map((cell) => cell.trim());
}

function isTableSeparatorRow(cells, expectedCount) {
  if (!Array.isArray(cells) || cells.length === 0) return false;
  if (expectedCount && cells.length !== expectedCount) return false;
  return cells.every((cell) => /^:?-+:?$/.test(String(cell).trim()));
}

function normalizeTableHeaderLabel(cell) {
  return String(cell || "")
    .replace(/`/g, "")
    .replace(/[*_]/g, "")
    .replace(/^\[|\]$/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function requirementTableFindings(records, headerIndex, headerCells, markerRes, addFinding) {
  const statusColumns = new Set();
  for (let c = 0; c < headerCells.length; c++) {
    if (REQUIREMENT_STATUS_LABELS.has(normalizeTableHeaderLabel(headerCells[c]))) statusColumns.add(c);
  }
  for (let j = headerIndex + 2; j < records.length; j++) {
    const rec = records[j];
    if (rec.skipped) break;
    const cells = splitTableRow(rec.raw);
    if (!cells || cells.length === 0) break;
    for (let c = 0; c < cells.length; c++) {
      const cellText = cells[c].includes("`") ? stripInlineCodeSpans(cells[c]) : cells[c];
      const exact = exactMarkerEntry(cellText, markerRes, { caseInsensitive: true });
      if (exact) addFinding(rec.lineNumber, exact.marker, rec.prose);
      if (!statusColumns.has(c)) continue;
      for (const entry of markerRes) {
        entry.re.lastIndex = 0;
        let match;
        while ((match = entry.re.exec(cellText)) !== null) {
          if (requirementNegated(cellText, match.index)) continue;
          addFinding(rec.lineNumber, entry.marker, rec.prose);
        }
      }
    }
  }
}

function requirementShieldsBadgeHits(text, markerRes) {
  const hits = [];
  REQUIREMENT_SHIELDS_URL_RE.lastIndex = 0;
  let match;
  while ((match = REQUIREMENT_SHIELDS_URL_RE.exec(text)) !== null) {
    if (requirementNegated(text, match.index)) continue;
    let decoded = match[0];
    try {
      decoded = decodeURIComponent(match[0]);
    } catch {
      decoded = match[0];
    }
    const badgePath = decoded.replace(/^https?:\/\/(?:img\.)?shields\.io\/badge\//i, "").split(/[?#]/)[0];
    const segments = badgePath.split(/[\s\-_+/|:,]+/).filter(Boolean).map((segment) => segment.toLowerCase());
    if (!segments.some((segment) => REQUIREMENT_STATUS_LABELS.has(segment))) continue;
    for (const entry of markerRes) {
      if (segments.includes(entry.marker.toLowerCase())) hits.push(entry);
    }
  }
  return hits;
}

function htmlAttrValue(attrs, name) {
  const re = new RegExp(`(?:^|\\s)${escapeRegex(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, "i");
  const match = re.exec(attrs);
  if (!match) return null;
  if (match[1] !== undefined) return match[1];
  if (match[2] !== undefined) return match[2];
  return match[3] !== undefined ? match[3] : "";
}

function requirementBadgeTextHits(value, markerRes, allowLowerExact) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return [];
  const fieldEntry = requirementStatusFieldHit(trimmed, markerRes);
  if (fieldEntry) return [fieldEntry];
  const exact = exactMarkerEntry(trimmed, markerRes, { caseInsensitive: allowLowerExact });
  return exact ? [exact] : [];
}

function requirementHtmlBadgeHits(text, markerRes) {
  const hits = [];
  REQUIREMENT_MD_IMAGE_RE.lastIndex = 0;
  let match;
  while ((match = REQUIREMENT_MD_IMAGE_RE.exec(text)) !== null) {
    if (requirementNegated(text, match.index)) continue;
    for (const entry of requirementBadgeTextHits(match[1], markerRes, false)) hits.push(entry);
  }
  REQUIREMENT_HTML_TAG_RE.lastIndex = 0;
  while ((match = REQUIREMENT_HTML_TAG_RE.exec(text)) !== null) {
    const tagName = match[1].toLowerCase();
    const attrs = match[2] || "";
    const innerStart = REQUIREMENT_HTML_TAG_RE.lastIndex;
    const classValue = `${htmlAttrValue(attrs, "class") || ""} ${htmlAttrValue(attrs, "className") || ""} ${htmlAttrValue(attrs, "role") || ""}`;
    const badgeClass =
      tagName === "badge" ||
      REQUIREMENT_HTML_BADGE_CLASS_RE.test(tagName) ||
      REQUIREMENT_HTML_BADGE_CLASS_RE.test(classValue);
    if (tagName === "img") {
      if (!requirementNegated(text, match.index)) {
        const alt = htmlAttrValue(attrs, "alt");
        for (const entry of requirementBadgeTextHits(alt, markerRes, badgeClass)) hits.push(entry);
      }
      continue;
    }
    if (!badgeClass) continue;
    if (!requirementNegated(text, match.index)) {
      const alt = htmlAttrValue(attrs, "alt");
      for (const entry of requirementBadgeTextHits(alt, markerRes, true)) hits.push(entry);
    }
    const closeRe = new RegExp(`</${escapeRegex(tagName)}\\s*>`, "i");
    const tail = text.slice(innerStart);
    const closeMatch = closeRe.exec(tail);
    if (!closeMatch) continue;
    const inner = tail.slice(0, closeMatch.index);
    const visible = inner.replace(/<[^>]*>/g, " ").trim();
    if (!visible || requirementNegated(text, match.index)) continue;
    for (const entry of requirementBadgeTextHits(visible, markerRes, true)) hits.push(entry);
  }
  return hits;
}

function compileRequirementIgnoreRegexes(reqCfg) {
  const compiled = [];
  for (const pattern of Array.isArray(reqCfg.ignorePathRegexes) ? reqCfg.ignorePathRegexes : []) {
    compiled.push(new RegExp(pattern, "i"));
  }
  const operatorWords = String(reqCfg.operatorWordsPath || "").replace(/\\/g, "/");
  const archiveDir = String(reqCfg.archiveDir || "").replace(/\\/g, "/");
  if (operatorWords) compiled.push(new RegExp(`^${escapeRegex(operatorWords)}$`, "i"));
  if (archiveDir) compiled.push(new RegExp(`^${escapeRegex(archiveDir)}(?:[/.]|$)`, "i"));
  return compiled;
}

function isIgnoredRequirementPath(relPath, compiledIgnore) {
  if (!compiledIgnore || compiledIgnore.length === 0) return false;
  const normalized = String(relPath || "").replace(/\\/g, "/").replace(/^\.\//, "");
  for (const re of compiledIgnore) {
    re.lastIndex = 0;
    if (re.test(normalized)) return true;
  }
  return false;
}

function repoPathFromRel(root, relPath) {
  return path.resolve(path.join(root, ...String(relPath).replace(/\\/g, "/").split("/")));
}

function collectRequirementScanFiles(root, scanPaths, compiledIgnore = []) {
  const files = [];
  const relOf = (full) => path.relative(root, full).replace(/\\/g, "/");
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (isIgnoredRequirementPath(relOf(full), compiledIgnore)) continue;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (entry.name.startsWith(".")) continue;
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        files.push(full);
      }
    }
  };
  for (const relPath of scanPaths) {
    if (typeof relPath !== "string" || relPath.trim().length === 0) continue;
    const target = path.resolve(root, relPath);
    if (target !== root && !target.startsWith(root + path.sep)) continue;
    let stat;
    try {
      stat = fs.lstatSync(target);
    } catch {
      continue;
    }
    if (stat.isSymbolicLink()) continue;
    // Skip verbatim operator prose even when a scan path names operator-words.md or
    // operator-words-archive directly (including custom configured paths).
    if (isIgnoredRequirementPath(relOf(target), compiledIgnore)) continue;
    if (stat.isDirectory()) walk(target);
    else if (stat.isFile() && target.endsWith(".md")) files.push(target);
  }
  return [...new Set(files)].sort();
}

export function auditRequirementBlocks(repoRoot = REPO_ROOT, { cfg = null, strict = false } = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const activeCfg = cfg || loadHarnessConfig(root);
  const defaults = DEFAULT_HARNESS_CONFIG.requirementBlockAudit || {};
  const rbCfg = { ...defaults, ...(activeCfg.requirementBlockAudit || {}) };
  const enabled = rbCfg.enabled !== false;
  const failOnFindings = Boolean(rbCfg.failOnFindings);
  const markers = (Array.isArray(rbCfg.markers) ? rbCfg.markers : [])
    .map((marker) => String(marker).trim())
    .filter((marker) => marker.length > 0);
  const findings = [];
  const result = { enabled, failOnFindings, ok: true, filesScanned: 0, findings, durationMs: 0 };
  if (!enabled) {
    result.durationMs = Date.now() - started;
    return result;
  }
  const reqCfg = resolveRequirementsConfig(activeCfg);
  const compiledIgnore = compileRequirementIgnoreRegexes(reqCfg);
  const files = collectRequirementScanFiles(root, Array.isArray(rbCfg.scanPaths) ? rbCfg.scanPaths : [], compiledIgnore);
  const markerRes = markers.map((marker) => ({
    marker,
    re: new RegExp(`${REQUIREMENT_MARKER_START}${escapeRegex(marker)}${REQUIREMENT_MARKER_END}`, "gi"),
  }));
  for (const full of files) {
    let text;
    try {
      const st = fs.lstatSync(full);
      if (!st.isFile() || st.isSymbolicLink()) continue;
      text = fs.readFileSync(full, "utf8");
    } catch {
      continue;
    }
    result.filesScanned++;
    const rel = path.relative(root, full).replace(/\\/g, "/");
    const lines = text.split(/\r?\n/);
    const records = [];
    let fence = null;
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const stepped = stepFenceState(raw, fence);
      fence = stepped.fence;
      const skipped = stepped.isDelimiter || Boolean(fence);
      records.push({
        lineNumber: i + 1,
        raw,
        prose: skipped ? "" : (raw.includes("`") ? stripInlineCodeSpans(raw) : raw),
        skipped,
      });
    }
    const seen = new Set();
    const addFinding = (lineNumber, marker, snippetSource) => {
      const key = `${lineNumber}\u0000${marker}`;
      if (seen.has(key)) return;
      seen.add(key);
      findings.push({
        file: rel,
        line: lineNumber,
        marker,
        snippet: String(snippetSource || "").trim().slice(0, SNIPPET_MAX_CHARS),
      });
    };
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (rec.skipped) continue;
      const prose = rec.prose;
      const fieldHit = requirementStatusFieldHit(prose, markerRes);
      if (fieldHit) addFinding(rec.lineNumber, fieldHit.marker, prose);
      for (const entry of requirementLineLeadingBadgeHits(prose, markerRes)) {
        addFinding(rec.lineNumber, entry.marker, prose);
      }
      for (const entry of requirementBracketBadgeHits(prose, markerRes)) {
        addFinding(rec.lineNumber, entry.marker, prose);
      }
      for (const entry of requirementShieldsBadgeHits(prose, markerRes)) {
        addFinding(rec.lineNumber, entry.marker, prose);
      }
      for (const entry of requirementHtmlBadgeHits(prose, markerRes)) {
        addFinding(rec.lineNumber, entry.marker, prose);
      }
      const headerCells = splitTableRow(rec.raw);
      if (headerCells && i + 1 < records.length && !records[i + 1].skipped) {
        const separatorCells = splitTableRow(records[i + 1].raw);
        if (isTableSeparatorRow(separatorCells, headerCells.length)) {
          requirementTableFindings(records, i, headerCells, markerRes, addFinding);
        }
      }
    }
  }
  result.ok = !enabled || findings.length === 0 || (!failOnFindings && !strict);
  result.durationMs = Date.now() - started;
  return result;
}

export function auditLivingDocs(repoRoot = REPO_ROOT, { cfg = null, strict = false } = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const activeCfg = cfg || loadHarnessConfig(root);
  const auditCfg = activeCfg && activeCfg.audit && typeof activeCfg.audit === "object" && !Array.isArray(activeCfg.audit)
    ? activeCfg.audit
    : {};
  const merged = { ...DEFAULT_HARNESS_CONFIG.audit, ...auditCfg };
  const maxBytes = merged.maxLivingDocBytes;
  if (maxBytes !== null && (!Number.isInteger(maxBytes) || maxBytes < 1)) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.maxLivingDocBytes must be null or a positive integer.");
  }
  const livingDocs = merged.livingDocs;
  if (!Array.isArray(livingDocs)) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.livingDocs must be an array of repo-relative path strings.");
  }
  if (maxBytes === null) {
    return { enabled: false, ok: true, maxBytes: null, filesScanned: 0, findings: [], durationMs: Date.now() - started };
  }
  let rootReal = root;
  try {
    rootReal = fs.realpathSync(root);
  } catch {}
  const findings = [];
  let filesScanned = 0;
  const seen = new Set();
  for (const [index, raw] of livingDocs.entries()) {
    const label = `audit.livingDocs[${index}]`;
    if (typeof raw !== "string" || raw.trim().length === 0 || raw !== raw.trim()) {
      throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `${label} must be a non-empty repo-relative path.`);
    }
    const rel = raw.replace(/\\/g, "/");
    if (raw.includes("\0") || /^[A-Za-z]:/.test(raw) || path.posix.isAbsolute(rel) || path.win32.isAbsolute(raw)) {
      throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `${label} must be a safe repo-relative path (absolute paths refused).`);
    }
    const verdict = validateSafeRelativePath(rel);
    if (!verdict.ok) {
      throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `${label} must be a safe repo-relative path (${verdict.reason}).`);
    }
    if (seen.has(rel)) {
      throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `audit.livingDocs contains duplicate path "${rel}".`);
    }
    seen.add(rel);
    const full = path.resolve(root, ...rel.split("/"));
    const relative = path.relative(root, full).replace(/\\/g, "/");
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) continue;
    let st;
    try {
      st = fs.lstatSync(full);
    } catch {
      continue;
    }
    if (st.isSymbolicLink() || !st.isFile()) continue;
    let realFull;
    try {
      realFull = fs.realpathSync(full);
    } catch {
      continue;
    }
    const realRelative = path.relative(rootReal, realFull);
    if (!realRelative || realRelative.startsWith("..") || path.isAbsolute(realRelative)) continue;
    filesScanned += 1;
    if (st.size > maxBytes) {
      const remediation = `node scripts/agent/overwatch.mjs archive --file ${rel} --apply`;
      const finding = { file: rel, bytes: st.size, maxBytes };
      // Keep the v1.3.8 enumerable shape ({ file, bytes, maxBytes }) for deepEqual
      // compatibility while exposing structured code/remediation properties and JSON fields.
      Object.defineProperty(finding, "code", { value: "LIVING_DOC_BLOAT", enumerable: false });
      Object.defineProperty(finding, "remediation", { value: remediation, enumerable: false });
      Object.defineProperty(finding, "message", {
        value: `LIVING_DOC_BLOAT: ${rel} (${st.size}B > ${maxBytes}B); run \`${remediation}\``,
        enumerable: false,
      });
      Object.defineProperty(finding, "toJSON", {
        enumerable: false,
        value() {
          return {
            code: "LIVING_DOC_BLOAT",
            file: this.file,
            bytes: this.bytes,
            maxBytes: this.maxBytes,
            message: this.message,
            remediation: this.remediation,
          };
        },
      });
      findings.push(finding);
    }
  }
  findings.sort((a, b) => a.file.localeCompare(b.file));
  return {
    enabled: true,
    ok: findings.length === 0 || !strict,
    maxBytes,
    filesScanned,
    findings,
    durationMs: Date.now() - started,
  };
}

const LEGACY_SKILL_DIRS = [".opencode/skills", ".gemini/skills", ".claude/skills", ".codex/skills"];
const DEFAULT_MAX_AGENTS_MD_BYTES = 6144;
const DEFAULT_MAX_SKILL_LINES = 150;
const DEFAULT_MAX_SKILL_BYTES = 6144;
const ORCHESTRATOR_MAX_SKILL_LINES = 240;
const ORCHESTRATOR_MAX_SKILL_BYTES = 12288;
const MAX_SKILL_DESCRIPTION_CHARS = 260;
const SKILL_SCAN_ROOTS = [
  { rel: ".agents/skills", orchestratorCaps: false },
  { rel: "harness/skills", orchestratorCaps: false },
  { rel: "orchestrator/skills", orchestratorCaps: true },
];
const AGENTS_MD_FOSSIL_TOPICS = [
  { name: "Thin-Coordinator", re: /thin[\s-]*coordinator/i },
  { name: "Session Rotation", re: /session\s+rotation|rotation\s+(?:rules|policy|cutoff)/i },
  { name: "Recovery", re: /\brecovery\b/i },
  { name: "Model-Tier", re: /model[\s-]*(?:tier|selection|routing)/i },
  { name: "Supervision", re: /\bsupervision\b/i },
  { name: "Hard Rules", re: /\bhard\s+rules\b/i },
  { name: "Agent Harness", re: /agent[\s-]*harness/i },
  { name: "Overwatch Managed", re: /overwatch[\s-]*managed/i },
];
const AGENTS_WATCHDOG_NEGATION_RE = /\b(?:ban(?:s|ned|ning)?|never|do\s+not|don't|dont|must\s+not|should\s+not|shouldn't|cannot|can't|avoid|deprecated|legacy|prohibited|forbid(?:s|den)?|not\s+(?:use|run|required|recommended)|instead\s+of|no\s+longer|removed|disabled)\b/i;
const STALE_ROTATION_RES = [
  /1\.5\s*[-\u2013\u2014]\s*3\s*h(?:ours?)?\b/i,
  /\b90\s*[-\u2013\u2014]\s*180\s*min(?:utes?)?\b/i,
];
const CANONICAL_ROTATION_RE = /\b150\s*min(?:utes?)?\b|\b150m\b/i;
const STALE_RECOVERY_RE = /\b(?:7|seven)[\s-]*scenarios?\b/i;
const CANONICAL_RECOVERY_RE = /\b11[\s-]*scenarios?\b/i;
const AGENTS_STALE_NEGATION_RE = /\b(?:never|avoid|do\s+not|don't|dont|deprecated|legacy|replaces?|replacing|instead\s+of|banned|forbidden|removed|no\s+longer)\b/i;
const AGENTS_POST_NEGATION_RE = /^[\s-]*(?:is|are|was|were|be)?\s*(?:deprecated|legacy|obsolete|banned|removed|forbidden|replaced)\b/i;
const POSITIONAL_MAGIC_RE = /\brun\s+[1-8]\b|\bworkflow\s+0\d\b|(?:^|[\/\s`(])0[1-8]-[a-z]|\b(?:runs?|steps?|phases?|workflows?)\s+\d+(?:\s*(?:,|and|&|\/)\s*\d+)+\b/i;
const FORBIDDEN_WEB_SKILLS_RE = /web\s+skills?/i;
const VERSION_GATE_TAG_RE = /v1\.\d+\.\d+/i;
const MARKDOWN_LINK_RE = /(!?)\[([^\]]*)\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+["'][^)]*["'])?\s*\)/g;

function isStaleReferenceNegated(line, matchIndex, matchLength) {
  const before = line.slice(0, matchIndex);
  if (AGENTS_STALE_NEGATION_RE.test(before)) return true;
  const after = line.slice(matchIndex + matchLength);
  return AGENTS_POST_NEGATION_RE.test(after);
}

function normalizeGuardOptions(repoRoot, input) {
  let cfg = null;
  let strict = false;
  if (input && typeof input === "object" && !Array.isArray(input)) {
    if (input.cfg && typeof input.cfg === "object") {
      cfg = input.cfg;
      strict = Boolean(input.strict);
    } else if (input.config && typeof input.config === "object") {
      cfg = input.config;
      strict = Boolean(input.strict);
    } else if (Object.prototype.hasOwnProperty.call(input, "audit") || Object.prototype.hasOwnProperty.call(input, "cockpit")) {
      cfg = input;
      strict = Boolean(input.strict);
    } else if (
      Object.prototype.hasOwnProperty.call(input, "maxAgentsMdBytes")
      || Object.prototype.hasOwnProperty.call(input, "maxLivingDocBytes")
      || Object.prototype.hasOwnProperty.call(input, "maxSkillLines")
      || Object.prototype.hasOwnProperty.call(input, "maxSkillBytes")
      || Object.prototype.hasOwnProperty.call(input, "livingDocs")
      || Object.prototype.hasOwnProperty.call(input, "customChecks")
      || Object.prototype.hasOwnProperty.call(input, "promptHygiene")
      || Object.prototype.hasOwnProperty.call(input, "defaultOnWiring")
    ) {
      const { strict: strictInput, ...auditInput } = input;
      cfg = { cockpit: "t3", audit: auditInput };
      strict = Boolean(strictInput);
    } else {
      strict = Boolean(input.strict);
    }
  }
  if (!cfg) cfg = loadHarnessConfig(path.resolve(repoRoot || REPO_ROOT));
  const auditCfg = cfg && cfg.audit && typeof cfg.audit === "object" && !Array.isArray(cfg.audit) ? cfg.audit : {};
  const mergedAudit = {
    ...DEFAULT_HARNESS_CONFIG.audit,
    ...auditCfg,
    promptHygiene: (() => {
      const raw = auditCfg.promptHygiene;
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        return { ...structuredClone(DEFAULT_HARNESS_CONFIG.audit.promptHygiene), ...raw };
      }
      if (raw !== undefined) return raw;
      return structuredClone(DEFAULT_HARNESS_CONFIG.audit.promptHygiene);
    })(),
    defaultOnWiring: (() => {
      const raw = auditCfg.defaultOnWiring;
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        return { ...structuredClone(DEFAULT_HARNESS_CONFIG.audit.defaultOnWiring), ...raw };
      }
      if (raw !== undefined) return raw;
      return structuredClone(DEFAULT_HARNESS_CONFIG.audit.defaultOnWiring);
    })(),
  };
  return { cfg, strict, mergedAudit };
}

function assertPositiveAuditInt(value, key, { nullable = false } = {}) {
  if (nullable && value === null) return;
  if (!Number.isInteger(value) || value < 1) {
    throw new HarnessConfigError(
      "INVALID_HARNESS_CONFIG",
      `audit.${key} must be ${nullable ? "null or " : ""}a positive integer.`,
    );
  }
}

export function auditDuplicateSkillDirs(repoRoot = REPO_ROOT, options = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const strict = Boolean(options && typeof options === "object" && options.strict);
  const findings = [];
  for (const rel of LEGACY_SKILL_DIRS) {
    const full = path.resolve(root, ...rel.split("/"));
    let st;
    try {
      st = fs.lstatSync(full);
    } catch {
      continue;
    }
    const kind = st.isSymbolicLink() ? "symlink" : st.isDirectory() ? "directory" : "non-directory";
    if (kind === "non-directory") continue;
    findings.push({
      code: "DUPLICATE_SKILL_DIRS",
      file: rel,
      dir: rel,
      kind,
      message: `DUPLICATE_SKILL_DIRS: ${rel} is a legacy/provider-specific project skill ${kind}; consolidate into canonical .agents/skills/ with zero symlinks`,
      remediation: `Move project skills into .agents/skills/ and remove ${rel} (real files only, zero symlinks).`,
    });
  }
  return {
    enabled: true,
    ok: findings.length === 0 || !strict,
    strict,
    findings,
    durationMs: Date.now() - started,
  };
}

export function auditAgentsMdHygiene(repoRoot = REPO_ROOT, configOrOptions = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const { cfg, strict, mergedAudit } = normalizeGuardOptions(root, configOrOptions);
  const maxBytes = mergedAudit.maxAgentsMdBytes;
  assertPositiveAuditInt(maxBytes, "maxAgentsMdBytes", { nullable: true });
  const cockpit = (cfg && cfg.cockpit) || "t3";
  const agentsPath = path.join(root, "AGENTS.md");
  const base = {
    enabled: true,
    strict,
    file: "AGENTS.md",
    exists: false,
    bytes: 0,
    maxBytes,
    findings: [],
  };
  let st;
  let raw = "";
  try {
    st = fs.lstatSync(agentsPath);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return { ...base, ok: true, durationMs: Date.now() - started };
    }
    throw err;
  }
  if (st.isSymbolicLink() || !st.isFile()) {
    return { ...base, ok: true, skipped: "unsafe-or-non-file", durationMs: Date.now() - started };
  }
  let rootReal = root;
  try {
    rootReal = fs.realpathSync(root);
  } catch {}
  try {
    const realAgents = fs.realpathSync(agentsPath);
    const relReal = path.relative(rootReal, realAgents);
    if (!relReal || relReal.startsWith("..") || path.isAbsolute(relReal)) {
      return { ...base, ok: true, skipped: "escapes-repo", durationMs: Date.now() - started };
    }
  } catch {
    return { ...base, ok: true, skipped: "unreadable", durationMs: Date.now() - started };
  }
  raw = fs.readFileSync(agentsPath, "utf8");
  const bytes = Buffer.byteLength(raw, "utf8");
  const lines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "").split("\n");
  const fencedLines = [];
  let agentsFence = null;
  for (const line of lines) {
    const stepped = stepFenceState(line, agentsFence);
    agentsFence = stepped.fence;
    fencedLines.push(stepped.isDelimiter || Boolean(agentsFence));
  }
  const findings = [...base.findings];
  if (maxBytes !== null && bytes > maxBytes) {
    findings.push({
      code: "AGENTS_MD_BLOAT",
      file: "AGENTS.md",
      bytes,
      maxBytes,
      message: `AGENTS_MD_BLOAT: AGENTS.md is ${bytes}B (> ${maxBytes}B cap); keep root AGENTS.md ultra-lean and move role procedures into Skills`,
      remediation: "Trim AGENTS.md to non-discoverable invariants and annotated 1-hop skill pointers.",
    });
  }
  const managedEndIndex = lines.findIndex((line, index) => !fencedLines[index] && /<!--\s*overwatch:managed:end\s*-->/.test(line));
  if (managedEndIndex !== -1) {
    for (let i = managedEndIndex + 1; i < lines.length; i++) {
      if (fencedLines[i]) continue;
      const heading = lines[i].match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
      if (!heading) continue;
      const title = heading[1].trim();
      const topic = AGENTS_MD_FOSSIL_TOPICS.find((entry) => entry.re.test(title));
      if (!topic) continue;
      findings.push({
        code: "AGENTS_MD_FOSSILIZED",
        file: "AGENTS.md",
        line: i + 1,
        heading: title,
        topic: topic.name,
        message: `AGENTS_MD_FOSSILIZED: duplicate governance heading "${title}" (${topic.name}) below <!-- overwatch:managed:end -->; prune stale legacy sections`,
        remediation: "Delete stale legacy governance sections below the managed block; keep one managed SSOT.",
      });
    }
  }
  const canonicalRotation = CANONICAL_ROTATION_RE.test(raw);
  const canonicalRecovery = CANONICAL_RECOVERY_RE.test(raw);
  for (let i = 0; i < lines.length; i++) {
    if (fencedLines[i]) continue;
    const line = lines[i];
    for (const staleRe of STALE_ROTATION_RES) {
      const match = line.match(staleRe);
      if (!match) continue;
      if (isStaleReferenceNegated(line, match.index, match[0].length)) continue;
      findings.push({
        code: "AGENTS_MD_CONFLICT",
        kind: "rotation-cutoff",
        file: "AGENTS.md",
        line: i + 1,
        token: match[0],
        snippet: line.trim().slice(0, SNIPPET_MAX_CHARS),
        message: `AGENTS_MD_CONFLICT: stale rotation cutoff "${match[0]}"${canonicalRotation ? " conflicts with canonical 150 min (2.5h)" : ""}; use 150 min (2.5h)`,
        remediation: "Replace stale rotation cutoffs with 150 min (2.5h).",
      });
    }
    const recoveryMatch = line.match(STALE_RECOVERY_RE);
    if (recoveryMatch && !isStaleReferenceNegated(line, recoveryMatch.index, recoveryMatch[0].length)) {
      findings.push({
        code: "AGENTS_MD_CONFLICT",
        kind: "recovery-matrix",
        file: "AGENTS.md",
        line: i + 1,
        token: recoveryMatch[0],
        snippet: line.trim().slice(0, SNIPPET_MAX_CHARS),
        message: `AGENTS_MD_CONFLICT: stale recovery matrix "${recoveryMatch[0]}"${canonicalRecovery ? " conflicts with canonical 11-scenario" : ""}; use 11-scenario`,
        remediation: "Replace stale 7-scenario references with 11-scenario.",
      });
    }
    if (cockpit === "t3" && /inbox-watchdog/i.test(line) && /--wait\b/i.test(line) && !AGENTS_WATCHDOG_NEGATION_RE.test(line)) {
      findings.push({
        code: "AGENTS_MD_CONFLICT",
        kind: "watchdog-wait",
        file: "AGENTS.md",
        line: i + 1,
        token: "inbox-watchdog --wait",
        snippet: line.trim().slice(0, SNIPPET_MAX_CHARS),
        message: "AGENTS_MD_CONFLICT: active inbox-watchdog --wait directive conflicts with cockpit \"t3\" (legacy --wait is banned in T3); use the Always-ON 15m Single T3-Side Supervisor",
        remediation: "Remove inbox-watchdog --wait playbooks under cockpit t3 or label them explicitly as banned legacy.",
      });
    }
  }
  return {
    ...base,
    exists: true,
    bytes,
    findings,
    ok: findings.length === 0 || !strict,
    durationMs: Date.now() - started,
  };
}

function parseSkillFrontmatter(frontmatterText) {
  const result = {};
  const lines = frontmatterText.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    let value = match[2].trim();
    if (value === "" || value === ">" || value === "|" || value === ">-" || value === "|-") {
      const folded = value === ">" || value === ">-";
      const parts = [];
      let j = i + 1;
      while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j].trim() === "")) {
        if (lines[j].trim().length > 0) parts.push(lines[j].trim());
        j += 1;
      }
      value = parts.join(folded ? " " : "\n");
      i = j - 1;
    } else if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function countSkillLines(raw) {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "");
  const parts = normalized.split("\n");
  if (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  return parts.length;
}

function extractMarkdownLinksFromLine(line) {
  const links = [];
  MARKDOWN_LINK_RE.lastIndex = 0;
  let match;
  while ((match = MARKDOWN_LINK_RE.exec(line)) !== null) {
    const rawTarget = String(match[3] || "").trim();
    const target = rawTarget.startsWith("<") && rawTarget.endsWith(">") ? rawTarget.slice(1, -1).trim() : rawTarget;
    links.push({ label: match[2], target, full: match[0] });
  }
  return links;
}

function isExternalLinkTarget(target) {
  return !target || target.startsWith("#") || /^(?:https?|mailto|tel|data):/i.test(target);
}

function stripLinkTarget(target) {
  return String(target || "").split("#")[0].split("?")[0].trim();
}

function lineHasAnnotation(line) {
  const withoutLinks = line.replace(MARKDOWN_LINK_RE, " ");
  const cleaned = withoutLinks
    .replace(/[`*_~>[\]()|:;,.!?\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned.match(/[A-Za-z0-9]/g) || []).length >= 3;
}

function collectMarkdownFilesRecursive(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const walk = (current) => {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      let st;
      try {
        st = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(full);
      else if (st.isFile() && entry.name.toLowerCase().endsWith(".md")) out.push(full);
    }
  };
  walk(dir);
  return out;
}

function collectSkillFilesUnderRoot(rootDir) {
  const out = [];
  const walk = (current) => {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      let st;
      try {
        st = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(full);
      else if (st.isFile() && entry.name === "SKILL.md") out.push(full);
    }
  };
  walk(rootDir);
  return out;
}

function isPathInsideDir(parentDir, childPath) {
  const rel = path.relative(path.resolve(parentDir), path.resolve(childPath));
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

export function auditSkillSpecs(repoRoot = REPO_ROOT, configOrOptions = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const { strict, mergedAudit } = normalizeGuardOptions(root, configOrOptions);
  const maxSkillLines = mergedAudit.maxSkillLines;
  const maxSkillBytes = mergedAudit.maxSkillBytes;
  assertPositiveAuditInt(maxSkillLines, "maxSkillLines");
  assertPositiveAuditInt(maxSkillBytes, "maxSkillBytes");
  let rootReal = root;
  try {
    rootReal = fs.realpathSync(root);
  } catch {}
  const findings = [];
  let skillsScanned = 0;
  let filesScanned = 0;
  const seenSkillFiles = new Set();

  for (const rootSpec of SKILL_SCAN_ROOTS) {
    const scanRoot = path.resolve(root, ...rootSpec.rel.split("/"));
    let rootStat;
    try {
      rootStat = fs.lstatSync(scanRoot);
    } catch {
      continue;
    }
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) continue;
    try {
      const realScanRoot = fs.realpathSync(scanRoot);
      if (!isPathInsideDir(rootReal, realScanRoot)) continue;
    } catch {
      continue;
    }
    const skillFiles = collectSkillFilesUnderRoot(scanRoot);
    for (const skillFileAbs of skillFiles) {
      const skillFileRel = path.relative(root, skillFileAbs).replace(/\\/g, "/");
      if (seenSkillFiles.has(skillFileRel)) continue;
      seenSkillFiles.add(skillFileRel);
      skillsScanned += 1;
      filesScanned += 1;
      const raw = fs.readFileSync(skillFileAbs, "utf8");
      const normalizedRaw = raw.replace(/\r\n/g, "\n").replace(/\r/g, "");
      const lines = normalizedRaw.split("\n");
      if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
      const skillDir = path.dirname(skillFileAbs);
      const skillName = path.basename(skillDir);
      const capLines = rootSpec.orchestratorCaps ? ORCHESTRATOR_MAX_SKILL_LINES : maxSkillLines;
      const capBytes = rootSpec.orchestratorCaps ? ORCHESTRATOR_MAX_SKILL_BYTES : maxSkillBytes;
      const addFinding = (rule, message, extra = {}) => {
        findings.push({
          code: "SKILL_SPEC_HYGIENE",
          rule,
          skill: skillName,
          file: skillFileRel,
          message: `SKILL_SPEC_HYGIENE: ${skillFileRel}: ${message}`,
          ...extra,
        });
      };

      // YAML frontmatter, name parity, and lean description checks.
      const fmMatch = normalizedRaw.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
      if (!fmMatch) {
        addFinding("frontmatter", "missing YAML frontmatter block");
      } else {
        const fm = parseSkillFrontmatter(fmMatch[1]);
        if (!fm.name) {
          addFinding("frontmatter-name", "frontmatter is missing a non-empty name");
        } else if (fm.name !== skillName) {
          addFinding("frontmatter-name", `frontmatter name "${fm.name}" must match directory name "${skillName}"`);
        }
        const description = typeof fm.description === "string" ? fm.description.trim() : "";
        if (!description) {
          addFinding("frontmatter-description", "frontmatter is missing a non-empty description");
        } else {
          if (description.length >= MAX_SKILL_DESCRIPTION_CHARS) {
            addFinding(
              "frontmatter-description",
              `description must be < ${MAX_SKILL_DESCRIPTION_CHARS} chars (${description.length})`,
            );
          }
          const descriptionForHygiene = description.replace(/\b(?:e\.g|i\.e)\./gi, "X");
          if (/\b(?:you|your|yours|yourself|we|our|ours|us|i|my|me|let's|lets)\b/i.test(descriptionForHygiene)) {
            addFinding("frontmatter-description", "description must be third-person (no first/second-person pronouns)");
          }
          const sentenceSource = descriptionForHygiene.replace(/\b(?:etc|vs)\./gi, "X");
          const sentences = sentenceSource.split(/[.!?]+(?:\s+|$)/).map((part) => part.trim()).filter(Boolean);
          if (sentences.length > 1) {
            addFinding("frontmatter-description", "description must be a single sentence");
          }
        }
      }

      if (lines.length > capLines) {
        addFinding("size-lines", `${lines.length} lines exceeds cap of ${capLines} lines`);
      }
      const bytes = Buffer.byteLength(raw, "utf8");
      if (bytes > capBytes) {
        addFinding("size-bytes", `${bytes} bytes exceeds cap of ${capBytes} bytes`);
      }

      // Markdown link hygiene for SKILL.md.
      const linkedReferenceRels = new Set();
      const skillLineAnnotations = new Map();
      for (let i = 0; i < lines.length; i++) {
        skillLineAnnotations.set(i, lineHasAnnotation(lines[i]));
      }
      for (let i = 0; i < lines.length; i++) {
        const links = extractMarkdownLinksFromLine(lines[i]);
        for (const link of links) {
          if (isExternalLinkTarget(link.target)) continue;
          const clean = stripLinkTarget(link.target);
          if (!clean) continue;
          if (!/\.md$/i.test(clean)) continue;
          const normalizedTarget = clean.replace(/\\/g, "/");
          const resolved = path.resolve(skillDir, ...normalizedTarget.split("/"));
          const relResolved = path.relative(root, resolved).replace(/\\/g, "/");
          if (relResolved.startsWith("..") || path.isAbsolute(relResolved)) {
            addFinding("broken-link", `relative link escapes repository: ${link.target}`, { line: i + 1 });
            continue;
          }
          if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
            addFinding("broken-link", `relative link target is missing: ${link.target}`, { line: i + 1 });
            continue;
          }
          const skillRelDir = path.relative(root, skillDir).replace(/\\/g, "/");
          const refPrefix = `${skillRelDir}/references/`;
          const normalizedRel = path.posix.normalize(normalizedTarget);
          if (normalizedRel === "references" || normalizedRel.startsWith("references/")) {
            const refRel = normalizedRel;
            linkedReferenceRels.add(path.posix.normalize(`${skillRelDir}/${refRel}`));
            if (normalizedRel.split("/").length > 2) {
              addFinding("multi-hop", `reference link must stay 1-level-deep (references/*.md): ${link.target}`, { line: i + 1 });
            }
            if (!skillLineAnnotations.get(i)) {
              addFinding(
                "blind-reference",
                `reference link is unannotated (add what it contains and when to load it): ${link.target}`,
                { line: i + 1 },
              );
            }
          } else if (relResolved.startsWith(refPrefix) && relResolved.endsWith(".md")) {
            linkedReferenceRels.add(relResolved);
          }
        }
      }

      // Orphan references + multi-hop/broken links inside reference files.
      const refsDir = path.join(skillDir, "references");
      const refFiles = collectMarkdownFilesRecursive(refsDir);
      const skillRelDir = path.relative(root, skillDir).replace(/\\/g, "/");
      for (const refAbs of refFiles) {
        const refRel = path.relative(root, refAbs).replace(/\\/g, "/");
        filesScanned += 1;
        const refSkillRel = path.relative(skillDir, refAbs).replace(/\\/g, "/");
        if (!linkedReferenceRels.has(refRel) && !linkedReferenceRels.has(refSkillRel)) {
          addFinding("orphan-reference", `orphan reference file not linked from SKILL.md: ${refSkillRel}`, { file: refRel });
        }
        const refRaw = fs.readFileSync(refAbs, "utf8");
        const refLines = refRaw.replace(/\r\n/g, "\n").replace(/\r/g, "").split("\n");
        for (let i = 0; i < refLines.length; i++) {
          const links = extractMarkdownLinksFromLine(refLines[i]);
          for (const link of links) {
            if (isExternalLinkTarget(link.target)) continue;
            const clean = stripLinkTarget(link.target);
            if (!clean) continue;
            if (!/\.md$/i.test(clean)) continue;
            const normalizedTarget = clean.replace(/\\/g, "/");
            let resolved = path.resolve(path.dirname(refAbs), ...normalizedTarget.split("/"));
            let relResolved = path.relative(root, resolved).replace(/\\/g, "/");
            let targetMissing = !fs.existsSync(resolved) || !fs.statSync(resolved).isFile();
            if (targetMissing || /(?:^|\/)references\/[^/]+\.md$/i.test(normalizedTarget)) {
              // Tolerate skill-root-relative reference links so they are reported as
              // multi-hop chains rather than merely missing files.
              const skillRelativeResolved = path.resolve(skillDir, ...normalizedTarget.split("/"));
              const skillRelativeOk = fs.existsSync(skillRelativeResolved) && fs.statSync(skillRelativeResolved).isFile();
              if (skillRelativeOk && isPathInsideDir(refsDir, skillRelativeResolved)) {
                addFinding(
                  "multi-hop",
                  `reference file links another reference/deeper file (2nd-hop chain): ${link.target}`,
                  { file: refRel, line: i + 1 },
                );
                continue;
              }
            }
            if (relResolved.startsWith("..") || path.isAbsolute(relResolved)) {
              addFinding("broken-link", `relative link escapes repository in ${refSkillRel}: ${link.target}`, { file: refRel, line: i + 1 });
              continue;
            }
            if (/(?:^|\/)references\/[^/]+\.md$/i.test(normalizedTarget)) {
              addFinding(
                "multi-hop",
                `reference file links another reference/deeper file (2nd-hop chain): ${link.target}`,
                { file: refRel, line: i + 1 },
              );
              continue;
            }
            if (targetMissing) {
              addFinding("broken-link", `relative link target is missing in ${refSkillRel}: ${link.target}`, { file: refRel, line: i + 1 });
              continue;
            }
            const insideOwnRefs = isPathInsideDir(refsDir, resolved);
            const targetIsReferenceMd = /(?:^|\/)references\/[^/]+\.md$/i.test(relResolved) || insideOwnRefs;
            if (targetIsReferenceMd) {
              addFinding(
                "multi-hop",
                `reference file links another reference/deeper file (2nd-hop chain): ${link.target}`,
                { file: refRel, line: i + 1 },
              );
            }
          }
        }
      }

      // Content smell scan across SKILL.md and references/*.md.
      const contentFiles = [{ rel: skillFileRel, abs: skillFileAbs, lines }, ...refFiles.map((abs) => {
        const rel = path.relative(root, abs).replace(/\\/g, "/");
        const lines = fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n").replace(/\r/g, "").split("\n");
        return { rel, abs, lines };
      })];
      for (const contentFile of contentFiles) {
        for (let i = 0; i < contentFile.lines.length; i++) {
          const line = contentFile.lines[i];
          if (POSITIONAL_MAGIC_RE.test(line)) {
            addFinding("positional-magic", `positional workflow magic numbers in ${contentFile.rel}`, { file: contentFile.rel, line: i + 1 });
          }
          if (FORBIDDEN_WEB_SKILLS_RE.test(line)) {
            addFinding("forbidden-term", `forbidden "Web Skills" phrasing in ${contentFile.rel}`, { file: contentFile.rel, line: i + 1 });
          }
          if (VERSION_GATE_TAG_RE.test(line)) {
            addFinding("version-gate", `hardcoded version gate tag in ${contentFile.rel}`, { file: contentFile.rel, line: i + 1 });
          }
        }
      }
    }
  }
  return {
    enabled: true,
    ok: findings.length === 0 || !strict,
    strict,
    skillsScanned,
    filesScanned,
    findings,
    durationMs: Date.now() - started,
  };
}

const PROMPT_HYGIENE_PROHIBITION_RE = /\b(?:NEVER|DO\s+NOT|DON['\u2019]T|ZERO|FORBIDDEN|MUST\s+NOT)\b/gi;
const PROMPT_HYGIENE_ALT_CONNECTOR_RE = /\b(?:instead|rather\s+than|prefer(?:s|red|ably)?|always|but|however|then)\b/i;
const PROMPT_HYGIENE_POSITIVE_SOURCE = "\\b(?:instead|rather\\s+than|prefer(?:s|red|ably)?|always|use|uses|using|used|keep|keeps|keeping|route|routes|routing|run|runs|running|write|writes|writing|read|reads|reading|load|loads|loading|verify|verifies|verified|verifying|commit|commits|committing|call|calls|calling|emit|emits|emitting|stop|stops|stopping|start|starts|starting|follow|follows|following|record|records|recording|delegate|delegates|delegating|launch|launches|launching|steer|steers|steering|send|sends|sending|inspect|inspects|inspecting|check|checks|checking|confirm|confirms|confirming|convert|converts|replace|replaces|replacing|move|moves|moving|create|creates|creating|author|authors|store|stores|storing|report|reports|reporting|classify|classifies|drain|drains|promote|promotes|clear|clears|clearing|rotate|rotates|rotating|return|returns|open|opens|opening|mark|marks|treat|treats|apply|applies|applying|execute|executes|executing|sync|syncs|syncing|refresh|refreshes|cut|cuts|generate|generates|generating|print|prints|fetch|fetches|parse|parses|scan|scans|scanning|review|reviews|reviewing|test|tests|testing|build|builds|building|install|installs|installing|add|adds|adding|remove|removes|removing|delete|deletes|deleting|archive|archives|archiving|summarize|summarizes|wait|waits|waiting|include|includes|including|limit|limits|cap|caps|show|shows|display|displays|log|logs|track|tracks|measure|measures|collect|collects|resolve|resolves|choose|select|selects|bind|binds|discover|discovers|surface|surfaces|escalate|escalates|pause|pauses|list|lists|find|finds|search|searching|identify|ensure|ensures|require|requires|spend|spends|perform|performs|provide|provides|declare|declares|exit|exits|point|points|pointer|leave|leaves|remain|remains|stay|stays)\\b";
const PROMPT_HYGIENE_POSITIVE_RE = new RegExp(PROMPT_HYGIENE_POSITIVE_SOURCE, "gi");
const PROMPT_HYGIENE_POSITIVE_TEST_RE = new RegExp(PROMPT_HYGIENE_POSITIVE_SOURCE, "i");
const PROMPT_HYGIENE_ALT_TOKEN_RE = /^(?:instead|rather\s+than|prefer|prefers|preferred|preferably|always)$/i;

function isPromptHygieneStructuralLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^#{1,6}\s/.test(trimmed)) return true;
  if (/^(`{3,}|~{3,})/.test(trimmed)) return true;
  if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return true;
  if (/^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?$/.test(trimmed)) return true;
  return false;
}

function promptLineIsBareNegative(line) {
  const negs = [...line.matchAll(PROMPT_HYGIENE_PROHIBITION_RE)];
  if (negs.length === 0) return false;
  const clauses = line.split(/[;|]|\.(?=\s|$)|[\u2014\u2013]|\s\|\s|\s-\s|\s+but\s+|\s+however\s+/i);
  for (const clause of clauses) {
    const clauseNegs = [...clause.matchAll(PROMPT_HYGIENE_PROHIBITION_RE)];
    if (clauseNegs.length === 0) {
      PROMPT_HYGIENE_POSITIVE_TEST_RE.lastIndex = 0;
      if (PROMPT_HYGIENE_POSITIVE_TEST_RE.test(clause)) return false;
      continue;
    }
    for (const pos of clause.matchAll(PROMPT_HYGIENE_POSITIVE_RE)) {
      let governingNeg = null;
      for (const neg of clauseNegs) {
        if (neg.index < pos.index) governingNeg = neg;
        else break;
      }
      if (!governingNeg) return false;
      const matched = pos[0].toLowerCase();
      const between = clause.slice(governingNeg.index + governingNeg[0].length, pos.index);
      if (PROMPT_HYGIENE_ALT_TOKEN_RE.test(matched) && between.trim().length > 0) return false;
      if (PROMPT_HYGIENE_ALT_CONNECTOR_RE.test(between)) return false;
    }
  }
  return true;
}

function buildPromptHygieneTermRegex(term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = /^[A-Za-z0-9_]/.test(term) ? "(?<![A-Za-z0-9_])" : "";
  const end = /[A-Za-z0-9_]$/.test(term) ? "(?![A-Za-z0-9_])" : "";
  return new RegExp(`${start}${escaped}${end}`, "i");
}

function collectPromptHygieneFiles(root) {
  let rootReal;
  try {
    rootReal = fs.realpathSync(root);
  } catch {
    return [];
  }
  const files = [];
  const seen = new Set();
  const addFile = (abs, rel) => {
    const relPosix = rel.replace(/\\/g, "/");
    if (seen.has(relPosix)) return;
    if (/^(?:docs\/reference\/requirements\/operator-words|docs\/releases\/)/i.test(relPosix)) return;
    if (/(?:^|\/)(?:archives?|fixtures?|__fixtures__)(?:\/|$)/i.test(relPosix)) return;
    let st;
    try {
      st = fs.lstatSync(abs);
    } catch {
      return;
    }
    if (st.isSymbolicLink() || !st.isFile()) return;
    try {
      if (!isPathInsideDir(rootReal, fs.realpathSync(abs))) return;
    } catch {
      return;
    }
    seen.add(relPosix);
    files.push({ abs, rel: relPosix });
  };
  const addDirectMarkdown = (relDir) => {
    const dir = path.resolve(root, ...relDir.split("/"));
    let st;
    try {
      st = fs.lstatSync(dir);
    } catch {
      return;
    }
    if (st.isSymbolicLink() || !st.isDirectory()) return;
    try {
      if (!isPathInsideDir(rootReal, fs.realpathSync(dir))) return;
    } catch {
      return;
    }
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.name.toLowerCase().endsWith(".md")) continue;
      addFile(path.join(dir, entry.name), `${relDir}/${entry.name}`);
    }
  };
  const addSkillFiles = (relDir) => {
    const dir = path.resolve(root, ...relDir.split("/"));
    let st;
    try {
      st = fs.lstatSync(dir);
    } catch {
      return;
    }
    if (st.isSymbolicLink() || !st.isDirectory()) return;
    try {
      if (!isPathInsideDir(rootReal, fs.realpathSync(dir))) return;
    } catch {
      return;
    }
    for (const abs of collectSkillFilesUnderRoot(dir)) {
      addFile(abs, path.relative(root, abs).replace(/\\/g, "/"));
    }
  };
  addFile(path.join(root, "AGENTS.md"), "AGENTS.md");
  addDirectMarkdown("orchestrator/workflows");
  addSkillFiles("orchestrator/skills");
  addSkillFiles("harness/skills");
  addDirectMarkdown("harness/templates");
  files.sort((a, b) => a.rel.localeCompare(b.rel));
  return files;
}

function extractFencedPromptCards(lines) {
  const cards = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!fence) {
      const open = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (open) {
        const marker = open[1];
        fence = {
          startLine: i + 1,
          closeRe: new RegExp(`^\\s{0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`),
          content: [],
        };
      }
      continue;
    }
    if (fence.closeRe.test(line)) {
      cards.push({ line: fence.startLine, chars: fence.content.join("\n").trim().length });
      fence = null;
    } else {
      fence.content.push(line);
    }
  }
  if (fence) cards.push({ line: fence.startLine, chars: fence.content.join("\n").trim().length });
  return cards;
}

export function auditPromptHygiene(repoRoot = REPO_ROOT, configOrOptions = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const { strict, mergedAudit } = normalizeGuardOptions(root, configOrOptions);
  const raw = mergedAudit.promptHygiene;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.promptHygiene must be a JSON object.");
  }
  const settings = { ...DEFAULT_HARNESS_CONFIG.audit.promptHygiene, ...raw };
  if (typeof settings.enabled !== "boolean") {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.promptHygiene.enabled must be a boolean.");
  }
  if (!Array.isArray(settings.foreignProjectTerms) || settings.foreignProjectTerms.some((term) => typeof term !== "string")) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.promptHygiene.foreignProjectTerms must be an array of strings.");
  }
  const maxRatio = settings.maxNegativeConstraintRatio;
  if (typeof maxRatio !== "number" || !Number.isFinite(maxRatio) || maxRatio <= 0 || maxRatio > 1) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.promptHygiene.maxNegativeConstraintRatio must be a finite number in (0, 1].");
  }
  for (const key of ["maxNegativeLines", "maxInlinePromptChars"]) {
    if (!Number.isInteger(settings[key]) || settings[key] < 1) {
      throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `audit.promptHygiene.${key} must be a positive integer.`);
    }
  }
  if (!settings.enabled) {
    return {
      enabled: false,
      ok: true,
      strict,
      filesScanned: 0,
      cardsScanned: 0,
      findings: [],
      durationMs: Date.now() - started,
    };
  }

  const termEntries = [];
  const seenTerms = new Set();
  for (const rawTerm of settings.foreignProjectTerms) {
    const term = rawTerm.trim();
    if (!term) continue;
    const key = term.toLowerCase();
    if (seenTerms.has(key)) continue;
    seenTerms.add(key);
    termEntries.push({ term, re: buildPromptHygieneTermRegex(term) });
  }

  const files = collectPromptHygieneFiles(root);
  const findings = [];
  let cardsScanned = 0;
  for (const file of files) {
    let text;
    try {
      text = fs.readFileSync(file.abs, "utf8").replace(/^\uFEFF/, "");
    } catch {
      continue;
    }
    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "").split("\n");
    if (termEntries.length > 0) {
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const entry of termEntries) {
          if (!entry.re.test(line)) continue;
          findings.push({
            code: "PROMPT_FOREIGN_TERM_LEAK",
            file: file.rel,
            line: i + 1,
            term: entry.term,
            message: `PROMPT_FOREIGN_TERM_LEAK: ${file.rel}:${i + 1} contains foreign project term "${entry.term}"; remove project-specific leakage from active prompt surfaces or replace with stack-agnostic wording`,
          });
        }
      }
    }

    let instructionLines = 0;
    let bareNegativeLines = 0;
    for (const line of lines) {
      if (isPromptHygieneStructuralLine(line)) continue;
      instructionLines += 1;
      if (promptLineIsBareNegative(line)) bareNegativeLines += 1;
    }
    const ratio = instructionLines > 0 ? bareNegativeLines / instructionLines : 0;
    if (
      bareNegativeLines > settings.maxNegativeLines
      || (bareNegativeLines >= 4 && ratio > maxRatio)
    ) {
      findings.push({
        code: "PROMPT_NEGATIVE_CONSTRAINT_DENSITY",
        file: file.rel,
        bareNegativeLines,
        instructionLines,
        ratio,
        message: `PROMPT_NEGATIVE_CONSTRAINT_DENSITY: ${file.rel} has ${bareNegativeLines} bare negative-constraint line(s) across ${instructionLines} instruction line(s) (ratio ${ratio.toFixed(2)}, max ${maxRatio}, maxLines ${settings.maxNegativeLines}); pair each prohibition with a positive alternative on the same line`,
      });
    }

    if (/^orchestrator\/workflows\/[^/]+\.md$/i.test(file.rel)) {
      for (const card of extractFencedPromptCards(lines)) {
        cardsScanned += 1;
        if (card.chars <= settings.maxInlinePromptChars) continue;
        findings.push({
          code: "PROMPT_OVERSIZED_INLINE_CARD",
          file: file.rel,
          line: card.line,
          chars: card.chars,
          limit: settings.maxInlinePromptChars,
          message: `PROMPT_OVERSIZED_INLINE_CARD: ${file.rel}:${card.line} fenced prompt card is ${card.chars} chars (> ${settings.maxInlinePromptChars}); replace it with a pointer-first semantic skill trigger instead of an inline prompt card`,
        });
      }
    }
  }

  findings.sort((left, right) => {
    if (left.file !== right.file) return left.file.localeCompare(right.file);
    const leftLine = Number.isInteger(left.line) ? left.line : 0;
    const rightLine = Number.isInteger(right.line) ? right.line : 0;
    if (leftLine !== rightLine) return leftLine - rightLine;
    return String(left.code).localeCompare(String(right.code));
  });

  return {
    enabled: true,
    ok: findings.length === 0 || !strict,
    strict,
    filesScanned: files.length,
    cardsScanned,
    findings,
    durationMs: Date.now() - started,
  };
}

const DEFAULT_ON_WIRING_ALLOW_RE = /(?<![A-Za-z0-9_-])default-on-allow(?![A-Za-z0-9_-])[ \t]*:[ \t]*\S/i;
const DEFAULT_ON_WIRING_UPPER_GATE_RE = /^[A-Z][A-Z0-9_]*_(?:ENABLED|ENFORCE|ON|OPT_IN|LEGACY_PATH|DUAL_PATH)$/;
const DEFAULT_ON_WIRING_CAMEL_GATE_RE = /^[A-Za-z_$][A-Za-z0-9_$]*(?:Enabled|Enforce|Gate|Wiring|On)$/;
const DEFAULT_ON_WIRING_OPT_IN_TOKEN_RE = /(?:opt[_-]?in|legacy|dual[_-]?path|feature[_-]?enabled)/i;
const DEFAULT_ON_WIRING_PROPERTY_FALSE_RE = /([A-Za-z_$][A-Za-z0-9_$]*)[ \t]*(:(?!:)|=(?!=|>))[ \t]*false\b/g;
const DEFAULT_ON_WIRING_ASSIGN_FALSE_RE = /([A-Za-z_$][A-Za-z0-9_$]*)[ \t]*=(?!=|>)[ \t]*false\b/g;
const DEFAULT_ON_WIRING_CONFIG_KEY_RE = /(?:Enforce|Enabled|Strict|DefaultOn)$/;

// Blank out string, template, and regex literal contents while preserving code structure and
// offsets so default-false rules never match prose or synthetic waiver text inside literals.
function maskSourceLiteralText(codeLine, { jsLike = false } = {}) {
  const out = [];
  let i = 0;
  while (i < codeLine.length) {
    const ch = codeLine[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out.push(" ");
      i++;
      while (i < codeLine.length) {
        const c = codeLine[i];
        if (c === "\\") {
          out.push(" ");
          if (i + 1 < codeLine.length) out.push(" ");
          i += 2;
          continue;
        }
        out.push(" ");
        i++;
        if (c === quote) break;
      }
      continue;
    }
    if (jsLike && ch === "/" && codeLine[i + 1] !== "/" && codeLine[i + 1] !== "*" && canStartRegexLiteral(out.join(""))) {
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < codeLine.length) {
        const rc = codeLine[j];
        if (rc === "\\" && j + 1 < codeLine.length) {
          j += 2;
          continue;
        }
        if (rc === "[") inClass = true;
        else if (rc === "]" && inClass) inClass = false;
        else if (rc === "/" && !inClass) {
          closed = true;
          j++;
          while (j < codeLine.length && /[a-z]/i.test(codeLine[j])) j++;
          break;
        }
        j++;
      }
      if (closed) {
        out.push(" ".repeat(j - i));
        i = j;
        continue;
      }
    }
    out.push(ch);
    i++;
  }
  return out.join("");
}

export function auditDefaultOnWiring(repoRoot = REPO_ROOT, configOrOptions = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const { strict, mergedAudit } = normalizeGuardOptions(root, configOrOptions);
  const raw = mergedAudit.defaultOnWiring;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.defaultOnWiring must be a JSON object.");
  }
  const settings = { ...structuredClone(DEFAULT_HARNESS_CONFIG.audit.defaultOnWiring), ...raw };
  if (typeof settings.enabled !== "boolean") {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "audit.defaultOnWiring.enabled must be a boolean.");
  }
  for (const key of ["include", "exclude", "allowPatterns"]) {
    if (!Array.isArray(settings[key])) {
      throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `audit.defaultOnWiring.${key} must be an array of strings.`);
    }
    for (const [index, value] of settings[key].entries()) {
      if (typeof value !== "string" || value.trim().length === 0) {
        throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `audit.defaultOnWiring.${key}[${index}] must be a non-empty string.`);
      }
    }
  }
  let allowRes;
  try {
    allowRes = settings.allowPatterns.map((pattern) => new RegExp(pattern, "i"));
  } catch (err) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `audit.defaultOnWiring.allowPatterns has an invalid regex: ${err.message}`);
  }
  if (!settings.enabled) {
    return {
      enabled: false,
      ok: true,
      strict,
      filesScanned: 0,
      findings: [],
      durationMs: Date.now() - started,
    };
  }

  let rootReal = root;
  try {
    rootReal = fs.realpathSync(root);
  } catch {}
  const findings = [];
  const seen = new Set();
  const remediation = "Default verified production wiring to ON; remove the false default or annotate the deliberate opt-in line with \"// default-on-allow: <reason>\" (or add an audit.defaultOnWiring.allowPatterns entry).";
  const addFinding = ({ file, line, kind, token, message, customRemediation = remediation }) => {
    const key = `${file}\u0000${line}\u0000${token}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({
      code: "DEFAULT_ON_WIRING_VIOLATION",
      file,
      line,
      kind,
      token,
      message: `DEFAULT_ON_WIRING_VIOLATION: ${file}:${line} ${message}`,
      remediation: customRemediation,
    });
  };

  const includePrefixes = compileIncludePrefixes(settings.include);
  const excludeRes = settings.exclude.map((glob) => globToRegExp(glob));
  const allFiles = listTrackedFiles(root) || walkRepoFiles(root);
  let filesScanned = 0;

  for (const relRaw of allFiles) {
    const rel = String(relRaw).replace(/\\/g, "/");
    const ext = path.extname(rel).toLowerCase();
    if (!HARDCODE_SOURCE_EXTS.has(ext)) continue;
    if (includePrefixes.length > 0 && !matchesIncludePrefix(rel, includePrefixes)) continue;
    if (excludeRes.some((re) => re.test(rel))) continue;
    const full = path.join(root, ...rel.split("/"));
    let buf;
    try {
      const st = fs.lstatSync(full);
      if (!st.isFile() || st.isSymbolicLink() || st.size > MAX_HARDCODE_FILE_BYTES) continue;
      const real = fs.realpathSync(full);
      if (!isPathInsideDir(rootReal, real)) continue;
      buf = fs.readFileSync(full);
    } catch {
      continue;
    }
    if (buf.subarray(0, Math.min(buf.length, BINARY_PROBE_BYTES)).includes(0)) continue;
    filesScanned += 1;
    const text = buf.toString("utf8");
    const lines = text.split(/\r?\n/);
    let scanState = createSourceScanState();
    const jsLike = JS_LIKE_EXTS.has(ext);
    let braceDepth = 0;
    let returnObjectDepths = [];
    let carryReturnNextLine = false;
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const stripped = stripSourceCommentsFromLine(rawLine, { ext, state: scanState });
      scanState = stripped.state;
      if (!stripped.code.trim()) continue;
      const waiveLine = DEFAULT_ON_WIRING_ALLOW_RE.test(stripped.comments)
        || allowRes.some((re) => { re.lastIndex = 0; return re.test(rawLine); });
      const codeLine = maskSourceLiteralText(stripped.code, { jsLike });

      // R1: default-false feature gates and UPPER_SNAKE feature switches. Bare
      // `enabled: false` counts only in config/default declarations, never inside
      // audit result return objects (`return { enabled: false, ... }`).
      const r1Matches = [];
      const returnBracePositions = new Set();
      if (carryReturnNextLine) {
        let j = 0;
        while (j < codeLine.length && (codeLine[j] === " " || codeLine[j] === "\t")) j++;
        if (codeLine[j] === "{") returnBracePositions.add(j);
        carryReturnNextLine = false;
      }
      DEFAULT_ON_WIRING_PROPERTY_FALSE_RE.lastIndex = 0;
      let match;
      while ((match = DEFAULT_ON_WIRING_PROPERTY_FALSE_RE.exec(codeLine)) !== null) {
        r1Matches.push({ index: match.index, token: match[1], separator: match[2] });
      }
      const returnWordRe = /\breturn\b/g;
      let returnWord;
      while ((returnWord = returnWordRe.exec(codeLine)) !== null) {
        let j = returnWord.index + returnWord[0].length;
        while (j < codeLine.length && (codeLine[j] === " " || codeLine[j] === "\t")) j++;
        if (codeLine[j] === "{") returnBracePositions.add(j);
        else if (j >= codeLine.length) carryReturnNextLine = true;
      }
      const r1ByIndex = new Map(r1Matches.map((entry) => [entry.index, entry]));
      const eventPositions = new Set(r1ByIndex.keys());
      for (let pos = 0; pos < codeLine.length; pos++) {
        const ch = codeLine[pos];
        if (ch === "{" || ch === "}") eventPositions.add(pos);
      }
      for (const pos of [...eventPositions].sort((a, b) => a - b)) {
        const ch = codeLine[pos];
        if (ch === "{") {
          braceDepth += 1;
          if (returnBracePositions.has(pos)) returnObjectDepths.push(braceDepth);
          continue;
        }
        if (ch === "}") {
          braceDepth -= 1;
          while (returnObjectDepths.length > 0 && braceDepth < returnObjectDepths[returnObjectDepths.length - 1]) {
            returnObjectDepths.pop();
          }
          continue;
        }
        const entry = r1ByIndex.get(pos);
        if (!entry) continue;
        if (waiveLine) continue;
        const token = entry.token;
        const isUpperGate = DEFAULT_ON_WIRING_UPPER_GATE_RE.test(token);
        const isCamelGate = DEFAULT_ON_WIRING_CAMEL_GATE_RE.test(token);
        const isBareEnabledGate = token === "enabled" && entry.separator === ":" && returnObjectDepths.length === 0;
        if (!isUpperGate && !isCamelGate && !isBareEnabledGate) continue;
        addFinding({
          file: rel,
          line: i + 1,
          kind: "default-false-gate",
          token,
          message: `feature gate "${token}" is defaulted false; operator-mandated production features must default ON once verified`,
        });
      }

      // R2: destructured/parameter/const opt-in, legacy, dual-path, and feature defaults.
      if (waiveLine) continue;
      DEFAULT_ON_WIRING_ASSIGN_FALSE_RE.lastIndex = 0;
      while ((match = DEFAULT_ON_WIRING_ASSIGN_FALSE_RE.exec(codeLine)) !== null) {
        const token = match[1];
        if (!DEFAULT_ON_WIRING_OPT_IN_TOKEN_RE.test(token)) continue;
        addFinding({
          file: rel,
          line: i + 1,
          kind: "default-false-parameter",
          token,
          message: `opt-in/legacy/dual-path default "${token}" is false; verified production behavior must stay on the default path`,
        });
      }
    }
  }

  // R3: tracked root .agent-harness.json booleans that disable enforcement/default-ON wiring.
  // The example template is intentionally never scanned (only the root config is inspected).
  const configRel = ".agent-harness.json";
  const configAbs = path.join(root, configRel);
  let configText = null;
  try {
    const st = fs.lstatSync(configAbs);
    if (st.isFile() && !st.isSymbolicLink() && st.size <= MAX_HARDCODE_FILE_BYTES) {
      const real = fs.realpathSync(configAbs);
      if (isPathInsideDir(rootReal, real)) {
        const buf = fs.readFileSync(configAbs);
        if (!buf.subarray(0, Math.min(buf.length, BINARY_PROBE_BYTES)).includes(0)) {
          configText = buf.toString("utf8").replace(/^\uFEFF/, "");
        }
      }
    }
  } catch {}
  if (configText !== null) {
    filesScanned += 1;
    const normalizedConfig = configText.replace(/\r\n/g, "\n").replace(/\r/g, "");
    const configLines = normalizedConfig.split("\n");
    let parsed = null;
    try {
      parsed = JSON.parse(normalizedConfig);
    } catch {
      parsed = null;
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const visit = (value, keyPath) => {
        if (!value || typeof value !== "object") return;
        if (Array.isArray(value)) {
          for (let index = 0; index < value.length; index++) visit(value[index], `${keyPath}[${index}]`);
          return;
        }
        for (const [key, child] of Object.entries(value)) {
          const childPath = keyPath ? `${keyPath}.${key}` : key;
          if (typeof child === "boolean") {
            if (child === false && DEFAULT_ON_WIRING_CONFIG_KEY_RE.test(key)) {
              const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const keyRe = new RegExp(`"${escapedKey}"[ \\t]*:[ \\t]*false\\b`);
              let lineNo = 0;
              let rawLine = "";
              for (let index = 0; index < configLines.length; index++) {
                if (keyRe.test(configLines[index])) {
                  lineNo = index + 1;
                  rawLine = configLines[index];
                  break;
                }
              }
              if (allowRes.some((re) => { re.lastIndex = 0; return re.test(rawLine); })) continue;
              addFinding({
                file: configRel,
                line: lineNo,
                kind: "config-default-false",
                token: key,
                message: `tracked config key "${childPath}" is false; verified production enforcement must default ON`,
                customRemediation: `Set "${childPath}" to true, or add an audit.defaultOnWiring.allowPatterns regex matching its JSON line if the false value is a deliberate opt-in.`,
              });
            }
          } else if (child && typeof child === "object") {
            visit(child, childPath);
          }
        }
      };
      visit(parsed, "");
    }
  }

  findings.sort((left, right) => {
    if (left.file !== right.file) return left.file < right.file ? -1 : 1;
    const leftLine = Number.isInteger(left.line) ? left.line : 0;
    const rightLine = Number.isInteger(right.line) ? right.line : 0;
    if (leftLine !== rightLine) return leftLine - rightLine;
    if (left.code !== right.code) return left.code < right.code ? -1 : 1;
    const leftToken = String(left.token || "");
    const rightToken = String(right.token || "");
    if (leftToken !== rightToken) return leftToken < rightToken ? -1 : 1;
    return String(left.kind || "") < String(right.kind || "") ? -1 : (String(left.kind || "") > String(right.kind || "") ? 1 : 0);
  });

  return {
    enabled: true,
    ok: findings.length === 0 || !strict,
    strict,
    filesScanned,
    findings,
    durationMs: Date.now() - started,
  };
}

function docCacheKey(targetPath) {
  const resolved = path.resolve(targetPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function auditDiataxis(repoRoot = REPO_ROOT, opts = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const cfg = opts && opts.cfg ? opts.cfg : null;
  const effectiveCfg = cfg || loadHarnessConfig(root);
  const docFileCache = opts && opts.docFileCache instanceof Map ? opts.docFileCache : new Map();
  const missingDocFiles = new Set();
  const readDocText = (absPath) => {
    const resolved = path.resolve(absPath);
    const key = docCacheKey(resolved);
    if (docFileCache.has(key)) {
      const value = docFileCache.get(key);
      return typeof value === "string" ? value : null;
    }
    if (missingDocFiles.has(key)) return null;
    try {
      if (fs.statSync(resolved).isFile()) {
        const text = fs.readFileSync(resolved, "utf8");
        docFileCache.set(key, text);
        return text;
      }
    } catch {}
    missingDocFiles.add(key);
    return null;
  };
  const docsDir = path.join(root, "docs");
  const errors = [];
  const warnings = [];
  const quadrants = {};
  for (const q of DIATAXIS_QUADRANTS) quadrants[q] = [];
  const reqConfig = resolveRequirementsConfig(effectiveCfg);
  const requirementDirRel = reqConfig.requirementDir;
  const requirementDocPrefix = requirementDirRel.startsWith("docs/")
    ? `${requirementDirRel.slice("docs/".length).replace(/\/+$/, "")}/`
    : null;
  const isRequirementDoc = (relDoc) => Boolean(requirementDocPrefix && relDoc.startsWith(requirementDocPrefix));

  if (!fs.existsSync(docsDir) || !fs.statSync(docsDir).isDirectory()) {
    errors.push("Missing docs/ directory required for Diataxis documentation structure.");
    return { ok: false, enforced: Boolean(effectiveCfg.diataxisEnforce), quadrants, indexedCount: 0, errors, warnings, durationMs: Date.now() - started };
  }

  const allowedExtra = new Set((effectiveCfg.diataxisAllowedExtraDirs || ["releases", "progress"]).map((d) => d.trim().toLowerCase()));
  const allowedTopDirs = new Set([...DIATAXIS_QUADRANTS, ...allowedExtra]);

  // 1. Validate top-level entries under docs/.
  for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    if (entry.isDirectory()) {
      const lower = entry.name.toLowerCase();
      if (!allowedTopDirs.has(lower)) {
        errors.push(`docs/${entry.name}/ is outside the four Diataxis quadrants (${DIATAXIS_QUADRANTS.join(", ")}) and allowed extra dirs (${[...allowedExtra].join(", ")}).`);
      }
    } else if (entry.isFile() && entry.name.endsWith(".md") && entry.name !== "README.md") {
      errors.push(`Stray root doc docs/${entry.name} must be placed in one of the four Diataxis quadrants (${DIATAXIS_QUADRANTS.join(", ")}).`);
    }
  }

  // 2. Collect quadrant markdown files and reject empty quadrant dirs.
  function collectMd(dir, relBase) {
    const out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".") || e.name === "archive") continue;
      const full = path.join(dir, e.name);
      const rel = `${relBase}/${e.name}`;
      if (e.isDirectory()) out.push(...collectMd(full, rel));
      else if (e.isFile() && e.name.endsWith(".md")) out.push(rel);
    }
    out.sort();
    return out;
  }

  for (const q of DIATAXIS_QUADRANTS) {
    const qDir = path.join(docsDir, q);
    if (!fs.existsSync(qDir) || !fs.statSync(qDir).isDirectory()) {
      errors.push(`Missing required Diataxis quadrant directory: docs/${q}/.`);
      continue;
    }
    const mdList = collectMd(qDir, q);
    quadrants[q] = mdList;
    const substantiveDocs = q === "reference"
      ? mdList.filter((relDoc) => !isRequirementDoc(relDoc))
      : mdList;
    if (substantiveDocs.length === 0) {
      const reqNote = q === "reference" ? ` outside ${requirementDocPrefix || "reference/requirements/"}` : "";
      errors.push(`Empty placeholder Diataxis quadrant directory: docs/${q}/ must contain at least one Markdown document${reqNote}.`);
    }
  }

  const stripFencedCode = (mdText) => {
    const outLines = [];
    let fence = null;
    for (const line of String(mdText || "").split(/\r?\n/)) {
      const stepped = stepFenceState(line, fence);
      fence = stepped.fence;
      if (stepped.isDelimiter || fence) continue;
      outLines.push(line);
    }
    return outLines;
  };

  // 3. Validate docs/README.md exists and indexes every quadrant doc with valid links.
  const indexPath = path.join(docsDir, "README.md");
  let indexedLinks = new Set();
  let indexIsFile = false;
  try {
    indexIsFile = fs.lstatSync(indexPath).isFile();
  } catch {}
  if (!indexIsFile) {
    errors.push("Missing docs/README.md regular file index mapping all four Diataxis quadrants.");
  } else {
    const indexLines = stripFencedCode(readDocText(indexPath) || "");
    const linkRe = /\[[^\]]*\]\(([^)]+)\)/g;
    for (const rawLine of indexLines) {
      const cleanLine = rawLine.includes("`") ? stripInlineCodeSpans(rawLine) : rawLine;
      linkRe.lastIndex = 0;
      let lm;
      while ((lm = linkRe.exec(cleanLine)) !== null) {
        const rawTarget = lm[1].trim().split(/\s+/)[0];
        const target = rawTarget.split("#")[0].split("?")[0].replace(/^\.\//, "");
        if (!target || /^(?:https?:|mailto:|data:|javascript:)/i.test(target)) continue;
        const resolved = path.resolve(docsDir, target);
        if (typeof docFileCache.get(docCacheKey(resolved)) === "string" || fs.existsSync(resolved)) {
          const relFromDocs = path.relative(docsDir, resolved).replace(/\\/g, "/");
          indexedLinks.add(relFromDocs);
        } else {
          errors.push(`docs/README.md contains broken link "${rawTarget}".`);
        }
      }
    }
    for (const q of DIATAXIS_QUADRANTS) {
      for (const relDoc of quadrants[q]) {
        // Ignore nested requirements/ archive shards if auto-scaffolded; index all direct quadrant docs.
        if (isRequirementDoc(relDoc)) continue;
        if (!indexedLinks.has(relDoc)) {
          errors.push(`Unindexed Diataxis document docs/${relDoc} is not linked from docs/README.md.`);
        }
      }
    }
  }

  // 4. Quadrant-purity lint checks (outside fenced code blocks).
  for (const q of DIATAXIS_QUADRANTS) {
    for (const relDoc of quadrants[q]) {
      if (isRequirementDoc(relDoc)) continue;
      const full = path.join(docsDir, relDoc);
      const nonCodeLines = stripFencedCode(readDocText(full) || "");
      const nonCodeText = nonCodeLines.join("\n");
      const proseOnlyText = nonCodeLines
        .map((l) => (l.includes("`") ? stripInlineCodeSpans(l) : l))
        .join("\n");
      const hasHeading = /^#\s+\S/m.test(nonCodeText);
      if (!hasHeading) {
        errors.push(`docs/${relDoc} is missing a top-level '# ' Markdown title.`);
      }
      if (q === "tutorials") {
        const hasSteps = /^\s*(?:1\.|#{2,3}\s+(?:Step\b|\d+\.))/m.test(nonCodeText);
        if (!hasSteps) {
          errors.push(`docs/${relDoc} (tutorial) must contain numbered walkthrough steps or 'Step' sections.`);
        }
        const tableRows = (nonCodeText.match(/^\|[^|\n]+\|[^|\n]+\|/gm) || []).length;
        if (tableRows > MAX_TUTORIAL_TABLE_ROWS) {
          warnings.push(`docs/${relDoc} (tutorial) has ${tableRows} table rows; move exhaustive schemas to docs/reference/.`);
        }
      } else if (q === "how-to") {
        const hasStepsOrBullets = /^\s*(?:1\.|- |\* )/m.test(nonCodeText);
        if (!hasStepsOrBullets) {
          errors.push(`docs/${relDoc} (how-to) must contain actionable task steps or procedure bullets.`);
        }
      } else if (q === "reference") {
        if (/\bin this tutorial\b|\byou will learn\b/i.test(proseOnlyText)) {
          errors.push(`docs/${relDoc} (reference) mixes tutorial prose ("in this tutorial" / "you will learn") into technical reference.`);
        }
      } else if (q === "explanation") {
        const proseLines = nonCodeLines.filter((l) => {
          const t = l.trim();
          return t.length >= 40 && !t.startsWith("#") && !t.startsWith("|") && !t.startsWith("node ");
        });
        if (proseLines.length < 3) {
          errors.push(`docs/${relDoc} (explanation) must provide conceptual prose explaining design rationale and trade-offs.`);
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    enforced: Boolean(effectiveCfg.diataxisEnforce),
    quadrants,
    indexedCount: indexedLinks.size,
    errors,
    warnings,
    durationMs: Date.now() - started,
  };
}

function gfmSlug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[`*~]/g, "")
    .replace(/[^\p{L}\p{N}_\s-]/gu, "")
    .replace(/\s/g, "-");
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildForbiddenTermRegex(term) {
  const trimmed = String(term || "").trim();
  const body = escapeRegex(trimmed);
  const startBoundary = /^[A-Za-z0-9]/.test(trimmed) ? "(?<![A-Za-z0-9])" : "";
  const endBoundary = /[A-Za-z0-9]$/.test(trimmed) ? "(?![A-Za-z0-9])" : "";
  return new RegExp(`${startBoundary}${body}${endBoundary}`, "i");
}

function stepFenceState(line, currentFence) {
  if (!currentFence) {
    const openMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (!openMatch) return { fence: null, isDelimiter: false };
    const ch = openMatch[1][0];
    const info = openMatch[2] || "";
    // CommonMark: backtick fence info strings cannot contain backticks (prevents inline ```code``` false positives).
    if (ch === "`" && info.includes("`")) return { fence: null, isDelimiter: false };
    return { fence: { ch, len: openMatch[1].length }, isDelimiter: true };
  }
  const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
  if (closeMatch && closeMatch[1][0] === currentFence.ch && closeMatch[1].length >= currentFence.len) {
    return { fence: null, isDelimiter: true };
  }
  return { fence: currentFence, isDelimiter: false };
}

function detectPublicRepoSlug(repoRoot) {
  const pkgPath = path.join(repoRoot, "package.json");
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8").replace(/^\uFEFF/, ""));
    const rawUrl = (pkg.repository && (pkg.repository.url || pkg.repository)) || pkg.homepage || "";
    const m = String(rawUrl).match(/github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git|#|$|\/)/i);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function collectMarkdownSlugsFromLines(lines) {
  const slugs = new Set();
  const counts = new Map();
  let fence = null;
  for (const line of lines) {
    const stepped = stepFenceState(line, fence);
    fence = stepped.fence;
    if (stepped.isDelimiter || fence) continue;
    const m = line.match(/^#{1,6}\s+(.*)$/);
    if (!m) continue;
    const clean = m[1].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
    const base = gfmSlug(clean);
    const c = counts.get(base) || 0;
    slugs.add(c === 0 ? base : `${base}-${c}`);
    counts.set(base, c + 1);
  }
  return slugs;
}

const MD_LINK_RE = /\[([^\]]*)\]\(([^)]+)\)/g;
const HTML_HREF_RE = /<a\b[^>]*\bhref="([^"]+)"/gi;

export function detectLineEncodingCorruption(line, { inCode = false } = {}) {
  if (line.includes("\uFFFD")) return "U+FFFD replacement character";
  if (/\u00c3\u00a2\u20ac|\u00e2\u20ac[\u201c\u201d\u2013\u2014\u00a2]/.test(line)) return "UTF-8 mojibake sequence";
  if (/\?{4,}/.test(line)) return "repeated '?' ASCII-pipe box/symbol corruption";
  if (!inCode) {
    if (/alt="[^"]*[<>][^"]*"/i.test(line)) return "raw '<' or '>' inside HTML alt attribute (breaks GitHub HTML rendering)";
    const stripped = stripInlineCodeSpans(line).replace(/https?:\/\/\S+/g, "");
    if (/\b\d+(?:\.\d+)?\?\d+/.test(stripped)) return "numeric range '?' corruption (mangled en-dash)";
    if (/[A-Za-z0-9)\]] \? [A-Za-z0-9(\[]/.test(stripped)) return "space-flanked ' ? ' corruption (mangled em-dash/arrow)";
  }
  return null;
}

function collectAuditMarkdownFiles(repoRoot, cfg) {
  const mdSet = new Set();
  for (const rootDoc of ["AGENTS.md", "CLAUDE.md", "GEMINI.md", "README.md", "ARCHITECTURE.md", "CHANGELOG.md", "CONTRIBUTING.md", "SECURITY.md"]) {
    const p = path.join(repoRoot, rootDoc);
    try {
      if (fs.statSync(p).isFile()) mdSet.add(path.resolve(p));
    } catch {}
  }
  function walkDocs(dir) {
    try {
      if (!fs.statSync(dir).isDirectory()) return;
    } catch {
      return;
    }
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "archive" || e.name === "node_modules" || e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walkDocs(full);
      else if (e.isFile() && e.name.endsWith(".md")) mdSet.add(path.resolve(full));
    }
  }
  for (const relDir of cfg.docScanDirs || ["docs"]) walkDocs(path.join(repoRoot, relDir));
  return [...mdSet];
}

function collectOperatorWordPaths(repoRoot, reqCfg = resolveRequirementsConfig(null)) {
  const paths = [repoPathFromRel(repoRoot, reqCfg.operatorWordsPath)];
  const archiveDir = repoPathFromRel(repoRoot, reqCfg.archiveDir);
  try {
    for (const entry of fs.readdirSync(archiveDir, { withFileTypes: true })) {
      if (entry.isFile() && !entry.isSymbolicLink() && entry.name.endsWith(".md")) {
        paths.push(path.resolve(path.join(archiveDir, entry.name)));
      }
    }
  } catch {}
  return paths;
}

export function auditDocs(repoRoot = REPO_ROOT, opts = {}) {
  const started = Date.now();
  const cfg = opts.cfg || loadHarnessConfig(repoRoot);
  const reqCfg = resolveRequirementsConfig(cfg);
  const mdFiles = collectAuditMarkdownFiles(repoRoot, cfg);
  const docFileCache = opts.docFileCache instanceof Map ? opts.docFileCache : new Map();
  const missingDocFiles = new Set();
  const readDocTextCached = (resolvedPath) => {
    const resolved = path.resolve(resolvedPath);
    const key = docCacheKey(resolved);
    if (docFileCache.has(key)) {
      const value = docFileCache.get(key);
      return typeof value === "string" ? value : null;
    }
    if (missingDocFiles.has(key)) return null;
    try {
      if (fs.statSync(resolved).isFile()) {
        const text = fs.readFileSync(resolved, "utf8");
        docFileCache.set(key, text);
        return text;
      }
    } catch {}
    missingDocFiles.add(key);
    return null;
  };
  const linesCache = new Map();
  const readLinesCached = (resolvedPath) => {
    const resolved = path.resolve(resolvedPath);
    const key = docCacheKey(resolved);
    let cached = linesCache.get(key);
    if (!cached) {
      const text = readDocTextCached(resolved);
      cached = text === null ? [] : text.split(/\r?\n/);
      linesCache.set(key, cached);
    }
    return cached;
  };
  const existsCache = new Map();
  const existsCached = (target) => {
    const resolved = path.resolve(target);
    const key = docCacheKey(resolved);
    if (!existsCache.has(key)) existsCache.set(key, fs.existsSync(resolved));
    return existsCache.get(key);
  };
  const anchors = new Map();
  const getSlugsForFile = (resolvedPath) => {
    const resolved = path.resolve(resolvedPath);
    const key = docCacheKey(resolved);
    if (!anchors.has(key) && existsCached(resolved) && fs.statSync(resolved).isFile() && resolved.endsWith(".md")) {
      anchors.set(key, collectMarkdownSlugsFromLines(readLinesCached(resolved)));
    }
    return anchors.get(key);
  };
  for (const md of mdFiles) getSlugsForFile(md);

  const brokenLinks = [];
  const leaks = [];
  const encodingIssues = [];
  const forbiddenTerms = [];
  const forbiddenTermRules = (cfg.forbiddenHarnessTerms || []).map((term) => ({
    term: String(term).trim(),
    re: buildForbiddenTermRegex(term),
  }));
  const sharedIdentities = Array.isArray(opts.identities) ? opts.identities : collectIdentityPatterns(repoRoot);
  const identityRegexes = sharedIdentities.length > 0
    ? sharedIdentities.map((p) => p.re)
    : detectOperatorIdentities(repoRoot);
  const publicSlug = detectPublicRepoSlug(repoRoot);
  const publicUrlStripRe = publicSlug
    ? new RegExp(`https?://(?:github\\.com|img\\.shields\\.io)/[^\\s)"'<>]*${escapeRegex(publicSlug)}[^\\s)"'<>]*`, "gi")
    : null;
  const standingPathRe = /(?:[a-zA-Z]:\\|\\Users\\|\/home\/[A-Za-z0-9._-]+\/|\/Users\/[A-Za-z0-9._-]+\/)/i;
  const extraLeakRegexes = (cfg.extraLeakRegexes || []).map((pat) => new RegExp(pat, "i"));
  const standingPureDocs = new Set(cfg.standingPureDocs || []);

  const verifyLocalTarget = (md, rel, lineNo, rawTarget) => {
    const target = rawTarget.trim().split(/\s+/)[0];
    if (!target || /^(?:https?:|mailto:|data:|javascript:|slashCommand;)/i.test(target)) return;
    const [pathAndQuery, hashPart] = target.split("#");
    const relPart = pathAndQuery.split("?")[0];
    const resolved = relPart ? path.resolve(path.dirname(md), relPart) : path.resolve(md);
    if (!existsCached(resolved)) {
      brokenLinks.push(`${rel}:${lineNo} -> ${target} (missing file)`);
      return;
    }
    if (hashPart) {
      const slugSet = getSlugsForFile(resolved);
      let decodedHash = hashPart;
      try {
        decodedHash = decodeURIComponent(hashPart);
      } catch {
        decodedHash = hashPart;
      }
      if (slugSet && !slugSet.has(decodedHash.toLowerCase())) {
        brokenLinks.push(`${rel}:${lineNo} -> ${target} (missing #${hashPart})`);
      }
    }
  };

  for (const md of mdFiles) {
    const rel = path.relative(repoRoot, md).replace(/\\/g, "/");
    const lines = readLinesCached(md);
    const isStanding = standingPureDocs.has(rel);
    let fence = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const stepped = stepFenceState(line, fence);
      fence = stepped.fence;
      const inFence = stepped.isDelimiter || Boolean(fence);
      const encErr = detectLineEncodingCorruption(line, { inCode: inFence });
      if (encErr) encodingIssues.push(`${rel}:${i + 1}: ${encErr}`);
      if (identityRegexes.length > 0) {
        let rawHit = false;
        for (const re of identityRegexes) {
          re.lastIndex = 0;
          if (re.test(line)) { rawHit = true; break; }
        }
        if (rawHit) {
          const lineForIdentity = publicUrlStripRe ? line.replace(publicUrlStripRe, "<public-repo-url>") : line;
          if (identityRegexes.some((re) => { re.lastIndex = 0; return re.test(lineForIdentity); })) {
            leaks.push(`${rel}:${i + 1}: personal-identity leak`);
          }
        }
      }
      if (isStanding) {
        if (standingPathRe.test(line)) leaks.push(`${rel}:${i + 1}: machine-local path leak`);
        if (extraLeakRegexes.some((re) => re.test(line))) leaks.push(`${rel}:${i + 1}: machine/project-specific leak`);
      }
      for (const rule of forbiddenTermRules) {
        if (rule.re.test(line)) {
          forbiddenTerms.push(`${rel}:${i + 1}: forbidden harness term "${rule.term}"`);
        }
      }
      if (inFence) continue;
      const hasMdLink = line.includes("](");
      const hasHtmlHref = line.includes("<a") || line.includes("<A");
      if (!hasMdLink && !hasHtmlHref) continue;
      const lineWithoutInlineCode = line.includes("`") ? stripInlineCodeSpans(line) : line;
      let m;
      if (hasMdLink) {
        MD_LINK_RE.lastIndex = 0;
        while ((m = MD_LINK_RE.exec(lineWithoutInlineCode)) !== null) verifyLocalTarget(md, rel, i + 1, m[2]);
      }
      if (hasHtmlHref) {
        HTML_HREF_RE.lastIndex = 0;
        while ((m = HTML_HREF_RE.exec(lineWithoutInlineCode)) !== null) verifyLocalTarget(md, rel, i + 1, m[1]);
      }
    }
  }

  const owPath = repoPathFromRel(repoRoot, reqCfg.operatorWordsPath);
  let owExists = false;
  let owSize = 0;
  try {
    const owStat = fs.statSync(owPath);
    if (owStat.isFile()) {
      owExists = true;
      owSize = owStat.size;
    }
  } catch {}
  const maxBytes = cfg.maxOperatorWordsBytes ?? DEFAULT_MAX_OPERATOR_WORDS_BYTES;

  const trackedFiles = Array.isArray(opts.trackedFiles)
    ? opts.trackedFiles
    : (listTrackedFiles(repoRoot) || walkRepoFiles(repoRoot));
  const precomputedPrivacy = opts.privacy || opts.privacyResult || null;
  const privacyOptions = resolvePrivacyScanOptionsFromConfig(cfg);
  const privacy = precomputedPrivacy || scanTrackedFilesForPrivacy(repoRoot, {
    trackedOnly: true,
    ...privacyOptions,
    trackedFiles,
    identities: sharedIdentities,
  });
  for (const finding of privacy.findings) {
    leaks.push(`${finding.file}:${finding.line}: privacy ${finding.kind} (${finding.detail})`);
  }

  const aiPackets = [];
  const archiveDir = repoPathFromRel(repoRoot, reqCfg.archiveDir);
  const scanTargets = [owPath];
  try {
    for (const entry of fs.readdirSync(archiveDir)) {
      if (entry.endsWith(".md")) scanTargets.push(path.resolve(path.join(archiveDir, entry)));
    }
  } catch {}
  for (const target of scanTargets) {
    const targetText = readDocTextCached(target);
    if (targetText === null) continue;
    const rel = path.relative(repoRoot, target).replace(/\\/g, "/");
    const blocks = targetText.split(/^(?=###\s)/m);
    for (const block of blocks) {
      const heading = (block.match(/^###\s+([^\n]+)/) || [])[1] || "(preamble)";
      const verdict = analyzePromptText(block);
      if (verdict.aiPacket) aiPackets.push({ file: rel, entry: heading.slice(0, 80), signals: verdict.signals });
    }
  }

  if (forbiddenTermRules.length > 0) {
    for (const rel of trackedFiles) {
      if (rel === ".agent-harness.json" || rel === ".agent-harness.manifest.json") continue;
      for (const rule of forbiddenTermRules) {
        if (rule.re.test(rel)) {
          forbiddenTerms.push(`${rel}:0: forbidden harness path matching "${rule.term}"`);
        }
      }
    }
  }

  const runDiataxis = opts.checkDiataxis === false
    ? false
    : (opts.checkDiataxis === true || Boolean(cfg.diataxisEnforce));
  const diataxis = runDiataxis ? auditDiataxis(repoRoot, { cfg, docFileCache }) : null;

  return {
    docsCount: mdFiles.length,
    owExists,
    owSize,
    owUnder15KB: !owExists || (owSize > 0 && owSize <= maxBytes),
    brokenLinks,
    leaks,
    encodingIssues,
    forbiddenTerms,
    privacy,
    aiPackets,
    diataxis,
    durationMs: Date.now() - started,
  };
}

async function preloadDocTextsAsync(paths, docFileCache, concurrency) {
  const uniqueByKey = new Map();
  for (const p of paths) {
    const resolved = path.resolve(p);
    const key = docCacheKey(resolved);
    if (!uniqueByKey.has(key)) uniqueByKey.set(key, resolved);
  }
  const unique = [...uniqueByKey.entries()];
  if (unique.length === 0) return;
  const workerCount = Math.max(1, Math.min(concurrency, unique.length));
  let cursor = 0;
  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= unique.length) return;
      const [key, full] = unique[idx];
      if (docFileCache.has(key)) continue;
      try {
        const st = await fs.promises.lstat(full);
        if (!st.isFile() || st.isSymbolicLink()) continue;
        const text = await fs.promises.readFile(full, "utf8");
        docFileCache.set(key, text);
      } catch {}
    }
  });
  await Promise.all(workers);
}

export async function auditDocsAsync(repoRoot = REPO_ROOT, opts = {}) {
  const started = Date.now();
  const cfg = opts.cfg || loadHarnessConfig(repoRoot);
  const docFileCache = opts.docFileCache instanceof Map ? opts.docFileCache : new Map();
  const mdFiles = collectAuditMarkdownFiles(repoRoot, cfg);
  const reqCfg = resolveRequirementsConfig(cfg);
  const preloadPaths = [...mdFiles, ...collectOperatorWordPaths(repoRoot, reqCfg)];
  const trackedFiles = Array.isArray(opts.trackedFiles)
    ? opts.trackedFiles
    : (listTrackedFiles(repoRoot) || walkRepoFiles(repoRoot));
  const sharedIdentities = Array.isArray(opts.identities) ? opts.identities : collectIdentityPatterns(repoRoot);
  let privacy = opts.privacy || opts.privacyResult || null;
  const pending = [preloadDocTextsAsync(preloadPaths, docFileCache, DOC_READ_CONCURRENCY)];
  if (!privacy) {
    pending.push(
      scanTrackedFilesForPrivacyAsync(repoRoot, {
        trackedOnly: true,
        ...resolvePrivacyScanOptionsFromConfig(cfg),
        trackedFiles,
        identities: sharedIdentities,
      }).then((result) => {
        privacy = result;
      }),
    );
  }
  await Promise.all(pending);
  const result = auditDocs(repoRoot, {
    ...opts,
    cfg,
    trackedFiles,
    identities: sharedIdentities,
    privacy,
    privacyResult: privacy,
    docFileCache,
  });
  return {
    ...result,
    durationMs: Date.now() - started,
  };
}

export function auditDiff({ repoRoot = REPO_ROOT, staged = false } = {}) {
  const cfg = loadHarnessConfig(repoRoot);
  const gitEnv = cleanGitEnv();
  let rawDiff = "";
  try {
    const diffArgs = staged
      ? ["-c", "core.quotepath=false", "diff", "--cached", "-U0"]
      : ["-c", "core.quotepath=false", "diff", "-U0"];
    rawDiff = execFileSync("git", diffArgs, {
      cwd: repoRoot,
      env: gitEnv,
      encoding: "utf8",
      maxBuffer: GIT_DIFF_MAX_BUFFER,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
  } catch (err) {
    let insideRepo = false;
    try {
      const insideOut = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
        cwd: repoRoot,
        env: gitEnv,
        encoding: "utf8",
        maxBuffer: GIT_DIFF_MAX_BUFFER,
        stdio: ["ignore", "pipe", "ignore"],
        windowsHide: true,
      }).trim();
      insideRepo = insideOut === "true";
    } catch {
      insideRepo = false;
    }
    if (!insideRepo) {
      return { files: 0, forbiddenArtifacts: [], uiTokenViolations: [], error: null };
    }
    const msg = (err && err.stderr ? String(err.stderr).trim() : "") || (err && err.message ? err.message : "git diff failed");
    return { files: 0, forbiddenArtifacts: [], uiTokenViolations: [], error: msg };
  }

  const forbiddenExts = new Set((cfg.forbiddenArtifactExts || []).map((e) => e.toLowerCase()));
  const forbiddenPathRes = (cfg.forbiddenPathRegexes || []).map((p) => new RegExp(p, "i"));
  const allowedExceptions = new Set(cfg.allowedArtifactExceptions || []);
  const uiCssRe = cfg.uiCssDiffRegex ? new RegExp(cfg.uiCssDiffRegex, "i") : null;
  const minPx = cfg.minUiFontPx ?? 12;

  const forbiddenArtifacts = [];
  const uiTokenViolations = [];
  let curFile = "";
  let curLine = 0;
  const touchedFiles = new Set();

  for (const line of rawDiff.split(/\r?\n/)) {
    if (line.startsWith("+++ b/")) {
      curFile = line.slice(6).trim();
      touchedFiles.add(curFile);
      const ext = path.extname(curFile).toLowerCase();
      if (!allowedExceptions.has(curFile) && !curFile.startsWith("docs/archive/")) {
        if (forbiddenExts.has(ext) || forbiddenPathRes.some((re) => re.test(curFile))) forbiddenArtifacts.push(curFile);
      }
      continue;
    }
    const hm = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hm) { curLine = Number.parseInt(hm[1], 10) - 1; continue; }
    if (line.startsWith("+") && !line.startsWith("+++")) {
      curLine++;
      const added = line.slice(1);
      if (uiCssRe && uiCssRe.test(curFile)) {
        const clean = added.replace(/\/\*[\s\S]*?\*\//g, "");
        const hexes = clean.match(/#[0-9a-fA-F]{3,8}\b/g);
        if (hexes) uiTokenViolations.push(`${curFile}:${curLine} raw hex [${hexes.join(",")}]: ${added.trim()}`);
        const fm = clean.match(/font-size\s*:\s*(\d+(?:\.\d+)?)px\b/i);
        if (fm && Number.parseFloat(fm[1]) < minPx) uiTokenViolations.push(`${curFile}:${curLine} font-size < ${minPx}px [${fm[1]}px]: ${added.trim()}`);
      }
    }
  }
  return { files: touchedFiles.size, forbiddenArtifacts, uiTokenViolations, error: null };
}

export function runBuildGates(repoRoot = REPO_ROOT) {
  const cfg = loadHarnessConfig(repoRoot);
  const passed = [];
  for (const entry of normalizeBuildGateScripts(cfg)) {
    if (entry.command) {
      execFileSync(entry.command, entry.args, {
        cwd: repoRoot,
        encoding: "utf8",
        maxBuffer: BUILD_GATE_MAX_BUFFER,
        stdio: "pipe",
        shell: false,
        windowsHide: true,
      });
      passed.push(entry.args.length > 0 ? `${entry.command} ${entry.args.join(" ")}` : entry.command);
    } else if (entry.script) {
      const args = entry.withSourceDir ? [`-DSOURCE_DIR=${repoRoot}`, "-P", entry.script] : ["-P", entry.script];
      execFileSync("cmake", args, {
        cwd: repoRoot,
        encoding: "utf8",
        maxBuffer: BUILD_GATE_MAX_BUFFER,
        stdio: "pipe",
        windowsHide: true,
      });
      passed.push(entry.script);
    }
  }
  return passed;
}

// Backward-compatible alias for callers of the former CMake-only gate runner.
export const runCmakeGates = runBuildGates;

function cleanCustomAuditCheckEnv(baseEnv = process.env) {
  const env = {};
  for (const [key, value] of Object.entries(baseEnv || {})) {
    const upper = key.toUpperCase();
    if (upper === "NODE_TEST_CONTEXT" || upper.startsWith("NODE_TEST_")) continue;
    env[key] = value;
  }
  return env;
}

function resolveCustomAuditCheckInvocation(command, args = [], { env = process.env, platform = process.platform } = {}) {
  const cmd = String(command || "").trim();
  const rawArgs = Array.isArray(args) ? args : [];
  if (cmd === "node") {
    return { bin: process.execPath, argv: rawArgs };
  }
  if ((cmd === "npm" || cmd === "npx") && platform === "win32") {
    const targetCli = cmd === "npm" ? "npm-cli.js" : "npx-cli.js";
    const candidates = [];
    if (typeof env.npm_execpath === "string" && env.npm_execpath.trim()) {
      const execPath = env.npm_execpath.trim();
      const base = path.basename(execPath).toLowerCase();
      if (base === targetCli) {
        candidates.push(execPath);
      } else if (cmd === "npx" && base === "npm-cli.js") {
        candidates.push(path.join(path.dirname(execPath), "npx-cli.js"));
      } else if (cmd === "npm" && base === "npx-cli.js") {
        candidates.push(path.join(path.dirname(execPath), "npm-cli.js"));
      }
    }
    candidates.push(path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", targetCli));
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return { bin: process.execPath, argv: [candidate, ...rawArgs] };
      }
    }
  }
  return { bin: cmd, argv: rawArgs };
}

function isCustomCheckRealpathInside(parentReal, childReal) {
  const normParent = process.platform === "win32" ? parentReal.toLowerCase() : parentReal;
  const normChild = process.platform === "win32" ? childReal.toLowerCase() : childReal;
  const rel = path.relative(normParent, normChild);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function combineCustomCheckOutput(stdout, stderr) {
  return [stdout, stderr]
    .filter((part) => typeof part === "string" && part.length > 0)
    .join("\n")
    .trim();
}

function redactCustomCheckOutput(text, repoRoot, redactPaths) {
  let output = String(text || "");
  if (redactPaths) {
    const entries = [
      { value: repoRoot, replacement: "<repo>" },
      { value: os.homedir(), replacement: "<home>" },
      { value: os.tmpdir(), replacement: "<tmp>" },
    ].filter((entry) => typeof entry.value === "string" && entry.value.length > 0);
    entries.sort((left, right) => right.value.length - left.value.length);
    for (const entry of entries) {
      if (process.platform === "win32") {
        output = output.replace(new RegExp(escapeRegex(entry.value), "gi"), entry.replacement);
        output = output.replace(new RegExp(escapeRegex(entry.value.replace(/\\/g, "/")), "gi"), entry.replacement);
      } else {
        output = output.split(entry.value).join(entry.replacement);
      }
    }
  }
  if (output.length > CUSTOM_CHECK_OUTPUT_MAX_CHARS) {
    return `${output.slice(0, CUSTOM_CHECK_OUTPUT_MAX_CHARS)}\n...[truncated]`;
  }
  return output;
}

function describeCustomCheckFailure(res, timedOut) {
  if (timedOut) return "timeout";
  if (res.error && res.error.code === "ENOBUFS") return "output exceeded maxBuffer";
  if (res.error) return res.error.code ? `spawn ${res.error.code}` : "spawn failed";
  if (res.signal) return `signal ${res.signal}`;
  return `exit ${typeof res.status === "number" ? res.status : "unknown"}`;
}

// Executes declarative audit.customChecks[] hooks argv-only (shell:false), confined
// to realpath-verified repo-relative cwd directories with bounded timeout/maxBuffer.
// Optional failures are WARN-advisory unless strict:true promotes them to FAIL.
export function runCustomAuditChecks(repoRoot = REPO_ROOT, { cfg = null, strict = false, redactPaths = false } = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const effectiveCfg = cfg || loadHarnessConfig(root);
  const rawChecks = effectiveCfg && effectiveCfg.audit && Array.isArray(effectiveCfg.audit.customChecks)
    ? effectiveCfg.audit.customChecks
    : [];
  const strictMode = Boolean(strict);
  let rootReal = null;
  try {
    rootReal = fs.realpathSync(root);
  } catch {}
  const checks = [];
  const findings = [];
  for (let index = 0; index < rawChecks.length; index++) {
    const checkCfg = rawChecks[index] && typeof rawChecks[index] === "object" && !Array.isArray(rawChecks[index])
      ? rawChecks[index]
      : null;
    const name = checkCfg && typeof checkCfg.name === "string" && checkCfg.name.trim().length > 0
      ? checkCfg.name.trim()
      : `check-${index}`;
    const required = !checkCfg || checkCfg.required !== false;
    const enabled = Boolean(checkCfg) && checkCfg.enabled !== false;
    const command = checkCfg && typeof checkCfg.command === "string" ? checkCfg.command.trim() : "";
    const args = checkCfg && Array.isArray(checkCfg.args) ? checkCfg.args.map((item) => String(item)) : [];
    const requestedCwd = checkCfg && typeof checkCfg.cwd === "string" ? checkCfg.cwd.trim() : ".";
    const timeoutMs = checkCfg && Number.isInteger(checkCfg.timeoutMs) && checkCfg.timeoutMs > 0
      ? checkCfg.timeoutMs
      : DEFAULT_CUSTOM_CHECK_TIMEOUT_MS;
    const maxBuffer = checkCfg && Number.isInteger(checkCfg.maxBuffer) && checkCfg.maxBuffer > 0
      ? checkCfg.maxBuffer
      : DEFAULT_CUSTOM_CHECK_MAX_BUFFER;
    const checkStart = Date.now();
    const base = { name, kind: "auditCustomCheck", enabled, required, command, args, cwd: requestedCwd, timeoutMs, maxBuffer };
    const pushResult = (status, fields = {}, finding = null) => {
      const entry = {
        ...base,
        status,
        exitCode: null,
        errorCode: null,
        signal: null,
        timedOut: false,
        durationMs: Date.now() - checkStart,
        output: "",
        finding,
        ...fields,
      };
      checks.push(entry);
      if (finding) findings.push(finding);
    };
    if (!checkCfg) {
      const status = required || strictMode ? "FAIL" : "WARN";
      pushResult(status, { errorCode: "INVALID_CHECK", durationMs: 0 }, `audit-custom-check: ${name} failed (INVALID_CHECK)`);
      continue;
    }
    if (!enabled) {
      pushResult("SKIP", { durationMs: 0 });
      continue;
    }
    const failureStatus = required || strictMode ? "FAIL" : "WARN";
    const fail = (reason, fields = {}) => {
      pushResult(failureStatus, fields, `audit-custom-check: ${name} failed (${reason})`);
    };
    if (!command) {
      fail("missing command", { errorCode: "INVALID_COMMAND" });
      continue;
    }
    if (!rootReal) {
      fail("repository root unavailable", { errorCode: "REPO_ROOT_UNAVAILABLE" });
      continue;
    }
    if (
      !requestedCwd ||
      requestedCwd.includes("\0") ||
      /^[A-Za-z]:/.test(requestedCwd) ||
      path.isAbsolute(requestedCwd) ||
      path.win32.isAbsolute(requestedCwd)
    ) {
      fail("cwd must be a repo-relative path", { errorCode: "UNSAFE_CWD" });
      continue;
    }
    const cwdAbs = path.resolve(root, requestedCwd);
    const relCwd = path.relative(root, cwdAbs);
    if (relCwd === ".." || relCwd.startsWith(`..${path.sep}`) || relCwd.startsWith("../") || path.isAbsolute(relCwd)) {
      fail("cwd escapes repository root", { errorCode: "CWD_ESCAPE" });
      continue;
    }
    let cwdReal = null;
    try {
      const cwdStat = fs.statSync(cwdAbs);
      if (!cwdStat.isDirectory()) {
        fail("cwd is not a directory", { errorCode: "CWD_NOT_DIRECTORY" });
        continue;
      }
      cwdReal = fs.realpathSync(cwdAbs);
    } catch (err) {
      const code = err && err.code ? err.code : "CWD_UNAVAILABLE";
      fail(`cwd unavailable (${code})`, { errorCode: code });
      continue;
    }
    if (!isCustomCheckRealpathInside(rootReal, cwdReal)) {
      fail("cwd escapes repository root via symbolic link", { errorCode: "CWD_SYMLINK_ESCAPE" });
      continue;
    }
    const { bin, argv } = resolveCustomAuditCheckInvocation(command, args);
    let res;
    try {
      res = spawnSync(bin, argv, {
        cwd: cwdReal,
        env: cleanCustomAuditCheckEnv(),
        encoding: "utf8",
        timeout: timeoutMs,
        maxBuffer,
        shell: false,
        windowsHide: true,
      });
    } catch (err) {
      const code = err && err.code ? err.code : "SPAWN_ERROR";
      fail(`spawn ${code}`, { errorCode: code });
      continue;
    }
    const timedOut = Boolean(res.error && res.error.code === "ETIMEDOUT");
    const output = redactCustomCheckOutput(combineCustomCheckOutput(res.stdout, res.stderr), root, Boolean(redactPaths));
    if (!res.error && res.status === 0) {
      pushResult("PASS", { exitCode: 0, output });
    } else {
      const reason = describeCustomCheckFailure(res, timedOut);
      fail(reason, {
        exitCode: typeof res.status === "number" ? res.status : null,
        errorCode: res.error ? res.error.code || "SPAWN_ERROR" : null,
        signal: res.signal || null,
        timedOut,
        output,
      });
    }
  }
  return {
    enabled: rawChecks.length > 0,
    strict: strictMode,
    ok: !checks.some((check) => check.status === "FAIL"),
    checks,
    findings,
    durationMs: Date.now() - started,
  };
}

if (isMainModule(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    let staged = false;
    let strict = false;
    let withBuildGates = false;
    let checkDiataxis = undefined;
    let asJson = false;
    let repoRoot = REPO_ROOT;

    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "--staged") staged = true;
      else if (a === "--strict-diff") strict = true;
      else if (a === "--build-gates" || a === "--cmake") withBuildGates = true;
      else if (a === "--diataxis") checkDiataxis = true;
      else if (a === "--no-diataxis") checkDiataxis = false;
      else if (a === "--json") asJson = true;
      else if (a === "--repo") {
        const raw = args[++i];
        if (!raw || raw.startsWith("-")) throw new Error("Missing value for --repo.");
        repoRoot = path.resolve(raw);
      } else if (a === "-h" || a === "--help") {
        console.log("Usage: node scripts/agent/audit-guard.mjs [--repo <dir>] [--staged] [--strict-diff] [--diataxis|--no-diataxis] [--build-gates|--cmake] [--json]");
        process.exit(0);
      } else {
        throw new Error(`Unknown option "${a}". Run with --help for usage.`);
      }
    }

    const docRes = auditDocs(repoRoot, { checkDiataxis });
    const diffRes = auditDiff({ repoRoot, staged });
    let buildGatesPassed = [];
    if (withBuildGates) {
      buildGatesPassed = runBuildGates(repoRoot);
    }
    let failed =
      !docRes.owUnder15KB ||
      docRes.brokenLinks.length > 0 ||
      docRes.leaks.length > 0 ||
      docRes.encodingIssues.length > 0 ||
      docRes.forbiddenTerms.length > 0 ||
      docRes.aiPackets.length > 0 ||
      (docRes.diataxis && !docRes.diataxis.ok) ||
      Boolean(diffRes.error) ||
      diffRes.forbiddenArtifacts.length > 0;
    if (strict && diffRes.uiTokenViolations.length > 0) failed = true;
    if (asJson) {
      console.log(JSON.stringify({ ok: !failed, docs: docRes, diff: diffRes, buildGatesPassed, cmakePassed: buildGatesPassed }, null, 2));
    } else {
      console.log(
        `Docs audit: files=${docRes.docsCount}, operator-words.md=${docRes.owSize} B (<15KB=${docRes.owUnder15KB}), broken=${docRes.brokenLinks.length}, leaks=${docRes.leaks.length}, encoding=${docRes.encodingIssues.length}, forbiddenTerms=${docRes.forbiddenTerms.length}, privacyFiles=${docRes.privacy.filesScanned}, aiPackets=${docRes.aiPackets.length}${docRes.diataxis ? `, diataxisErrors=${docRes.diataxis.errors.length}` : ""}`,
      );
      for (const b of docRes.brokenLinks) console.log(`  BROKEN_LINK: ${b}`);
      for (const l of docRes.leaks) console.log(`  LEAK: ${l}`);
      for (const e of docRes.encodingIssues) console.log(`  ENCODING_CORRUPTION: ${e}`);
      for (const ft of docRes.forbiddenTerms) console.log(`  FORBIDDEN_HARNESS_TERM: ${ft}`);
      for (const ap of docRes.aiPackets) console.log(`  AI_PACKET: ${ap.file} (${ap.entry}): ${(ap.signals || []).join(", ")}`);
      if (docRes.diataxis) {
        for (const de of docRes.diataxis.errors) console.log(`  DIATAXIS_ERROR: ${de}`);
        for (const dw of docRes.diataxis.warnings) console.log(`  DIATAXIS_WARN: ${dw}`);
      }
      console.log(`Diff audit (${staged ? "staged" : "working-tree"}): files=${diffRes.files}, forbidden=${diffRes.forbiddenArtifacts.length}, uiTokens=${diffRes.uiTokenViolations.length}${diffRes.error ? `, error=${diffRes.error}` : ""}`);
      if (diffRes.error) console.log(`  DIFF_ERROR: ${diffRes.error}`);
      for (const f of diffRes.forbiddenArtifacts) console.log(`  FORBIDDEN_ARTIFACT: ${f}`);
      for (const u of diffRes.uiTokenViolations) console.log(`  UI_TOKEN_VIOLATION: ${u}`);
      if (withBuildGates) {
        console.log(`Build gates passed (${buildGatesPassed.length}): ${buildGatesPassed.join(", ")}`);
      }
    }
    process.exit(failed ? 1 : 0);
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
