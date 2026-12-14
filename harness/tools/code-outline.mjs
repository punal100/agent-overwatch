#!/usr/bin/env node
// Harness-agnostic bounded symbol & line-range outliner (TS/JS, CSS, C/C++/CUDA, Go, Rust, Python, CMake) + configurable UI token audit.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig } from "./harness-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Default minimum UI font size in pixels when .agent-harness.json omits minUiFontPx.
const DEFAULT_MIN_UI_FONT_PX = 12;
// Maximum number of UI token findings printed by the CLI before truncating output.
const MAX_CLI_TOKEN_FINDINGS = 15;
// Line-number column width used by CLI outline output.
const LINE_NUMBER_COLUMN_WIDTH = 4;
// CSS declaration patterns reused by token definitions, hex colors, and font-size checks.
const CSS_TOKEN_DECLARATION_RE = /^\s*(--[A-Za-z0-9_-]+)\s*:/;
const CSS_HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/g;
const CSS_FONT_SIZE_RE = /font-size\s*:\s*(\d+(?:\.\d+)?)px\b/i;

const PATTERNS = {
  ts: [
    { kind: "component/fn", re: /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/ },
    { kind: "const/hook", re: /^\s*(?:export\s+)?const\s+([A-Za-z0-9_]+)\s*=\s*(?:React\.(?:memo|forwardRef)|async|\([^)]*\)\s*=>|function)/ },
    { kind: "type/iface", re: /^\s*(?:export\s+)?(?:interface|type|enum|class)\s+([A-Za-z0-9_]+)/ },
  ],
  css: [
    { kind: "token", re: /^\s*(--[A-Za-z0-9_-]+)\s*:/ },
    { kind: "selector", re: /^\s*(\.[A-Za-z0-9_-]+|@media[^{]+)\s*\{/ },
  ],
  cpp: [
    { kind: "namespace", re: /^\s*namespace\s+([A-Za-z0-9_:]+)/ },
    { kind: "type", re: /^\s*(?:template\s*<[^>]+>\s*)?(?:class|struct|enum(?:\s+class)?)\s+([A-Za-z0-9_]+)/ },
    { kind: "fn", re: /^(?:[\w:<>,~*&]+\s+)+([A-Za-z0-9_:~]+)\s*\([^;]*$/ },
  ],
  go: [
    { kind: "type", re: /^\s*type\s+([A-Za-z0-9_]+)\s+(?:struct|interface)\b/ },
    { kind: "func", re: /^\s*func\s+(?:\([^)]+\)\s*)?([A-Za-z0-9_]+)\s*\(/ },
  ],
  rs: [
    { kind: "type/trait", re: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:struct|enum|trait|mod)\s+([A-Za-z0-9_]+)/ },
    { kind: "fn", re: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z0-9_]+)/ },
  ],
  py: [
    { kind: "class", re: /^\s*class\s+([A-Za-z0-9_]+)/ },
    { kind: "def", re: /^\s*(?:async\s+)?def\s+([A-Za-z0-9_]+)/ },
    { kind: "route", re: /^\s*@(?:app|router)\.(?:get|post|put|delete|patch|websocket)\(\s*["']([^"']+)["']/ },
  ],
  cmake: [
    { kind: "fn/macro", re: /^\s*(?:function|macro)\(\s*([A-Za-z0-9_]+)/i },
    { kind: "target/test", re: /^\s*(?:add_executable|add_library|add_test)\(\s*([A-Za-z0-9_.-]+)/i },
  ],
};

function detectLang(ext, base) {
  if ([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"].includes(ext)) return "ts";
  if (ext === ".css") return "css";
  if ([".hpp", ".h", ".c", ".cpp", ".cc", ".cxx", ".cu", ".cuh"].includes(ext)) return "cpp";
  if (ext === ".go") return "go";
  if (ext === ".rs") return "rs";
  if (ext === ".py") return "py";
  if (ext === ".cmake" || base === "CMakeLists.txt") return "cmake";
  return null;
}

function comparablePath(p) {
  const abs = path.resolve(p);
  return process.platform === "win32" ? abs.toLowerCase() : abs;
}

// Removes `/* ... */` block comments (including cross-line state) and, for JS/TS/SCSS
// sources only, `//` line comments. CSS is left untouched for `//` so protocol URLs in
// `url(https://...)` are never clobbered. Quoted strings are tracked so `/*` inside a
// string (`accept="image/*"`, `content: "/*"`) never opens a permanent block comment.
function stripCodeComments(line, inBlockComment, allowSlashComments) {
  const text = String(line || "");
  let out = "";
  let inBlock = Boolean(inBlockComment);
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inBlock) {
      const close = text.indexOf("*/", i);
      if (close === -1) return { text: out, inBlockComment: true };
      i = close + 1;
      inBlock = false;
      continue;
    }
    if (quote) {
      out += ch;
      if (ch === "\\") {
        if (i + 1 < text.length) {
          out += text[i + 1];
          i++;
        }
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    const prev = i > 0 ? text[i - 1] : "";
    if (ch === '"' || (ch === "'" && !/[A-Za-z0-9]/.test(prev)) || (allowSlashComments && ch === "`")) {
      quote = ch;
      out += ch;
      continue;
    }
    if (text[i] === "/" && text[i + 1] === "*") {
      inBlock = true;
      i++;
      continue;
    }
    if (allowSlashComments && text[i] === "/" && text[i + 1] === "/") {
      if (prev !== ":" && prev !== "\\") break;
    }
    out += text[i];
  }
  return { text: out, inBlockComment: inBlock };
}

export function outlineFile(relOrAbsPath, repoRoot = REPO_ROOT) {
  const full = path.isAbsolute(relOrAbsPath) ? relOrAbsPath : path.join(repoRoot, relOrAbsPath);
  const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
  const lang = detectLang(path.extname(full).toLowerCase(), path.basename(full));
  const rules = (lang && PATTERNS[lang]) || [];
  const symbols = [];
  for (let i = 0; i < lines.length; i++) {
    for (const r of rules) {
      const m = lines[i].match(r.re);
      if (m) {
        symbols.push({ kind: r.kind, name: m[1].trim(), startLine: i + 1, endLine: lines.length });
        break;
      }
    }
  }
  for (let i = 0; i < symbols.length - 1; i++) {
    symbols[i].endLine = Math.max(symbols[i].startLine, symbols[i + 1].startLine - 1);
  }
  return { file: path.relative(repoRoot, full).replace(/\\/g, "/"), totalLines: lines.length, symbols };
}

export function checkUiTokenHygiene(repoRoot = REPO_ROOT) {
  const cfg = loadHarnessConfig(repoRoot);
  const definedTokens = [];
  const tokensFile = cfg.uiTokensFile ? path.resolve(repoRoot, cfg.uiTokensFile) : null;
  const tokensPath = tokensFile ? comparablePath(tokensFile) : null;
  if (tokensFile && fs.existsSync(tokensFile)) {
    for (const line of fs.readFileSync(tokensFile, "utf8").split(/\r?\n/)) {
      const m = line.match(CSS_TOKEN_DECLARATION_RE);
      if (m) definedTokens.push(m[1]);
    }
  }
  const minPx = cfg.minUiFontPx ?? DEFAULT_MIN_UI_FONT_PX;
  const rawHex = [];
  const smallFonts = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(full);
        continue;
      }
      if (!e.isFile() || !/\.(css|ts|tsx|jsx)$/.test(e.name) || /\.(test|spec)\./.test(e.name)) continue;
      // Never flag the design-token source file when it lives inside a scan dir.
      if (tokensPath && comparablePath(full) === tokensPath) continue;
      const rel = path.relative(repoRoot, full).replace(/\\/g, "/");
      const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
      const allowSlashComments = !e.name.toLowerCase().endsWith(".css");
      let inBlockComment = false;
      for (let i = 0; i < lines.length; i++) {
        const stripped = stripCodeComments(lines[i], inBlockComment, allowSlashComments);
        inBlockComment = stripped.inBlockComment;
        const ln = stripped.text;
        const hexes = ln.match(CSS_HEX_COLOR_RE);
        if (hexes && e.name.endsWith(".css")) rawHex.push({ file: rel, line: i + 1, values: hexes, text: lines[i].trim() });
        const fm = ln.match(CSS_FONT_SIZE_RE);
        if (fm && Number.parseFloat(fm[1]) < minPx) smallFonts.push({ file: rel, line: i + 1, px: Number.parseFloat(fm[1]), text: lines[i].trim() });
      }
    }
  }
  for (const relDir of cfg.uiScanDirs || []) walk(path.join(repoRoot, relDir));
  return { tokenCount: definedTokens.length, definedTokens, rawHex, smallFonts, minPx };
}

if (isMainModule(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    let strict = false;
    let tokensCheck = false;
    let repoRoot = REPO_ROOT;
    let targetFile = null;

    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "--strict") strict = true;
      else if (a === "--tokens-check") tokensCheck = true;
      else if (a === "--repo") {
        const raw = args[++i];
        if (!raw || raw.startsWith("-")) throw new Error("Missing value for --repo.");
        repoRoot = path.resolve(raw);
      } else if (a === "-h" || a === "--help") {
        console.log("Usage: node scripts/agent/code-outline.mjs [--repo <dir>] (<file> | --tokens-check [--strict])");
        process.exit(0);
      } else if (a.startsWith("-")) {
        throw new Error(`Unknown option "${a}". Run with --help for usage.`);
      } else if (!targetFile) {
        targetFile = a;
      } else {
        throw new Error(`Unexpected extra argument "${a}".`);
      }
    }

    if (!tokensCheck && !targetFile) {
      console.log("Usage: node scripts/agent/code-outline.mjs [--repo <dir>] (<file> | --tokens-check [--strict])");
      process.exit(0);
    }

    if (tokensCheck) {
      const res = checkUiTokenHygiene(repoRoot);
      console.log(`tokens variables=${res.tokenCount}, CSS rawHex=${res.rawHex.length}, font<${res.minPx}px=${res.smallFonts.length}`);
      for (const h of res.rawHex.slice(0, MAX_CLI_TOKEN_FINDINGS)) console.log(`  RAW_HEX ${h.file}:${h.line} [${h.values.join(",")}]: ${h.text}`);
      for (const f of res.smallFonts.slice(0, MAX_CLI_TOKEN_FINDINGS)) console.log(`  SMALL_FONT ${f.file}:${f.line} [${f.px}px]: ${f.text}`);
      process.exit(strict && (res.rawHex.length > 0 || res.smallFonts.length > 0) ? 1 : 0);
    }

    const res = outlineFile(targetFile, repoRoot);
    console.log(`${res.file} (${res.totalLines} lines, ${res.symbols.length} symbols)`);
    for (const s of res.symbols) console.log(`  ${String(s.startLine).padStart(LINE_NUMBER_COLUMN_WIDTH)}..${String(s.endLine).padStart(LINE_NUMBER_COLUMN_WIDTH)}  [${s.kind}] ${s.name}`);
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
