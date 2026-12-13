#!/usr/bin/env node
// Tracked-tree privacy scanner (zero dependencies): personal paths, operator identities,
// machine hostnames, credential material, and real cloud folder IDs.
//
// The scanner is intentionally conservative with placeholders: documentation may show
// `C:\path\to\repo`, `/home/user/project`, `<DRIVE_FOLDER_ID>`, or `JaneDoe` fixtures,
// but any real workstation path, account name, hostname, or token is a hard failure.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isMainModule, loadHarnessConfig, cleanGitEnv } from "./harness-config.mjs";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

const PLACEHOLDER_NAMES = new Set([
  "user", "username", "users", "you", "yourname", "yournamehere", "your-name", "your_name",
  "name", "me", "someone", "somebody", "example", "sample", "demo", "test", "tester",
  "alice", "bob", "carol", "dave", "jane", "john", "janedoe", "johndoe", "doe",
  "runner", "ubuntu", "root", "admin", "administrator", "dev", "developer", "git", "ci",
  "nobody", "guest", "owner", "operator", "account", "profile", "path", "repo", "project",
  "placeholder", "redacted", "changeme", "change-me", "youruser", "your-user", "your_user",
]);

const GENERIC_PATH_SEGMENTS = new Set([
  "path", "paths", "to", "your", "your-repo", "yourrepo", "your_repo", "repo", "repos",
  "project", "projects", "example", "examples", "sample", "demo", "sandbox", "workspace",
  "workspaces", "src", "app", "apps", "code", "work", "tmp", "temp", "home", "user",
  "users", "username", "you", "name", "placeholder", "redacted", "drive", "folder", "dir",
  "directory", "checkout", "clone", "local", "my-repo", "myrepo", "my-project", "myproject", "proj",
  "foo", "bar", "baz", "qux", "quux", "fixture", "fixtures", "dummy", "fake", "mock", "stub",
  "synthetic", "verbatim", "longpath", "file", "files", "sub", "subdir", "nested", "tests",
  "test-repo", "test_repo", "unit", "spec", "input", "output", "out", "in", "data", "docs",
  "lib", "bin", "build", "dist", "cache", "root", "parent", "child", "item", "target", "source",
  "dest", "expected", "actual", "prefix", "suffix", "a", "b", "c", "d", "x", "y", "z",
]);

const SYNTHETIC_NUMBERED_SEGMENT_RE = /^(?:file|dir|sub|subdir|folder|test|fixture|item|part|pkg|mod|tmp|temp|case|sample|demo|doc|node|entry|path|repo|proj|project)\d+$/;

const GENERIC_UNC_SEGMENTS = new Set([
  "server", "host", "hostname", "share", "sharename", "localhost", "example", "sample",
  "dummy", "mock", "fake", "test", "fixture", "unc", "pipe", "foo", "bar", "baz",
]);

const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz", ".pdf", ".zip", ".gz",
  ".tgz", ".bz2", ".xz", ".7z", ".rar", ".jar", ".exe", ".dll", ".so", ".dylib", ".bin",
  ".dat", ".db", ".sqlite", ".sqlite3", ".woff", ".woff2", ".ttf", ".otf", ".eot", ".mp3",
  ".mp4", ".mkv", ".mov", ".avi", ".webm", ".wav", ".flac", ".onnx", ".pt", ".safetensors",
]);

const SECRET_RULES = [
  { kind: "google-api-key", hint: "AIza", re: /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{35}(?![A-Za-z0-9_-])/g },
  { kind: "github-token", hint: "gh", re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { kind: "github-fine-grained-token", hint: "github_pat_", re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { kind: "openai-style-key", hint: "sk-", re: /(?<![A-Za-z0-9_-])sk-(?:ant-)?[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])/g },
  { kind: "slack-token", hint: "xox", re: /(?<![A-Za-z0-9_-])xox[abprs]-[A-Za-z0-9-]{10,}(?![A-Za-z0-9_-])/g },
  { kind: "aws-access-key", hint: "AKIA", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { kind: "private-key-block", hint: "PRIVATE KEY", re: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g },
  { kind: "jwt", hint: "eyJ", re: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?![A-Za-z0-9_-])/g },
  { kind: "google-oauth-client", hintLower: "googleusercontent.com", re: /\b[0-9]{6,}-[a-z0-9]{16,}\.apps\.googleusercontent\.com\b/gi },
  {
    kind: "assigned-secret",
    hintChar: /[:=]/,
    re: /(?<![A-Za-z0-9_-])([A-Za-z0-9_-]{0,48}?(?:client[_-]?secret|refresh[_-]?token|access[_-]?token|api[_-]?key|password|passwd|secret))(?![A-Za-z0-9_])[ \t]*([:=])[ \t]*(?:(["'])([A-Za-z0-9._/+=-]{10,})\3|([A-Za-z0-9._/+=-]{10,}))/gi,
  },
];

const NETWORK_RULES = [
  { kind: "rfc1918-address", hint: ".", re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g },
  { kind: "cgnat-address", hint: ".", re: /\b(?:169\.254\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})\b/g },
  { kind: "private-hostname", hint: ".", re: /\b[A-Za-z0-9][A-Za-z0-9-]{1,62}\.(?:local|lan|internal|home\.arpa|home|corp)\b/g },
  { kind: "workstation-hostname", hint: "-", re: /\b(?:DESKTOP|LAPTOP|MACBOOK|THINKPAD|SURFACE|WIN)-[A-Za-z0-9]{4,}\b/gi },
  { kind: "t3-connect-url", hintLower: "t3.codes", re: /(?:https?:\/\/|wss?:\/\/)?(?:[A-Za-z0-9-]+\.)+t3\.codes(?::\d+)?(?:\/[^\s"'`<>)]*)?/gi },
  {
    kind: "unc-share",
    hintAny: ["\\\\", "//"],
    re: /(?:(?<![A-Za-z0-9_:\\/])(?:\\{2,4}(?:\?|\.)\\{1,2}UNC\\{1,2}|\/\/(?:\?|\.)\/UNC\/)|file:\/{2,4}(?:\?|\.)\/UNC\/)[A-Za-z0-9._$-]+(?:(?:\\{1,2}|\/)[^\s"'`<>|,;)]+(?:(?: [A-Za-z0-9._-]+){1,2}(?=[\\/]|["'\r]|$)[^\s"'`<>|,;)]*)*)+|(?<![A-Za-z0-9_:\\/])\\{2,4}(?:[A-Za-z0-9][A-Za-z0-9._$-]+\\{1,2}[A-Za-z0-9$._-]+|[A-Za-z0-9]\\{1,2}[A-Za-z0-9$._-]{2,})(?:\\{1,2}[^\s"'`<>|,;)]+(?:(?: [A-Za-z0-9._-]+){1,2}(?=\\|["'\r]|$)[^\s"'`<>|,;)]*)*)*/gim,
  },
  { kind: "wsl-user-path", hintLower: "/mnt/", re: /\/mnt\/[A-Za-z]\/Users\/[A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+){0,2}(?:\/[^\s"'`<>|,;)]*)?/gi },
  { kind: "external-volume-path", hint: "/Volumes/", re: /\/Volumes\/[A-Za-z0-9 ._-]{2,}\//g },
  { kind: "mac-address", hintAny: [":", "-"], re: /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g },
  { kind: "email-address", hint: "@", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { kind: "private-model-flag", hintAny: ["-m", "--model"], re: /(?:^|[\s"'`([,])(?:-m|--model)(?:\s+|=)['"]?[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+(?:#[A-Za-z0-9._-]+)?['"]?/gm },
];

const WINDOWS_PATH_RE = /(?:^|[\s("'`=:[{,;>]|[Ff][Ii][Ll][Ee]:\/\/(?:[Ll][Oo][Cc][Aa][Ll][Hh][Oo][Ss][Tt])?\/?)(?:(?:\\{1,4}\?\\{1,2}|\\{1,4}\.\\{1,2}|\/{1,2}\?\/|\/{1,2}\.\/))?[A-Za-z]:(?:\\[^\s"'`<>|,;)]+(?:(?: [A-Za-z0-9._-]+){1,2}(?=\\|["'])[^\s"'`<>|,;)]*| [A-Z][A-Za-z0-9._-]+(?=$|[\s.,;!?)\]"'<]))*|\/(?!\/)[^\s"'`<>|,;)]+(?:(?: [A-Za-z0-9._-]+){1,2}(?=\/|["'])[^\s"'`<>|,;)]*| [A-Z][A-Za-z0-9._-]+(?=$|[\s.,;!?)\]"'<]))*)/gm;
const POSIX_HOME_RE = /(?:^|[\s("'`=:[{,;>]|[Ff][Ii][Ll][Ee]:\/\/(?:[Ll][Oo][Cc][Aa][Ll][Hh][Oo][Ss][Tt])?)\/(?:Users|home)\/([^/\s"'`<>|,;)]+(?:(?: [A-Za-z0-9._-]+){1,2}(?=\/|["'])| [A-Z][A-Za-z0-9._-]+(?=$|[\s.,;!?)\]"'<]))?)(?:\/[^\s"'`<>|,;)]*)?/gm;
const GENERIC_MODEL_SEGMENTS = new Set(["provider", "providerid", "model", "modelid", "your-provider", "your-model", "vendor", "name"]);

function ruleCouldMatch(line, lineLower, rule) {
  if (rule.hint && !line.includes(rule.hint)) return false;
  if (rule.hintLower && !lineLower.includes(rule.hintLower)) return false;
  if (rule.hintAny && !rule.hintAny.some((h) => line.includes(h))) return false;
  if (rule.hintChar && !rule.hintChar.test(line)) return false;
  return true;
}

// Hard zero-tolerance categories that inline privacy-allow and declarative privacyAllow rules can never waive.
export const HARD_ZERO_TOLERANCE_KINDS = new Set([
  ...SECRET_RULES.map((rule) => rule.kind),
  "operator-identity",
  "workstation-hostname",
  "t3-connect-url",
  "private-model-flag",
  "real-cloud-folder-url",
  "real-cloud-folder-id",
]);

const RAW_MATCH = Symbol("privacyRawMatch");

const EMAIL_ALLOWLIST = new Set([
  "github.com", "users.noreply.github.com", "example.com", "example.org", "example.net",
  "localhost", "invalid", "test", "email.com",
]);

const DRIVE_URL_RE = /https?:\/\/drive\.google\.com\/[^\s)"'<>]*/gi;
const DRIVE_DOCS_RE = /https?:\/\/docs\.google\.com\/[^\s)"'<>]*\/(?:d|folders)\/[^\s)"'<>]*/gi;
const DRIVE_BARE_ID_RE = /(?<![A-Za-z0-9_-])(?:0[A-Za-z0-9_-]{27,32}|1[A-Za-z0-9_-]{32}|1[A-Za-z0-9_-]{42})(?![A-Za-z0-9_-])/g;
const PRIVACY_ALLOW_COMMENT_RE = /^\s*privacy-allow(?!-)(?::|\s|$)(.*)$/i;

function extractInlinePrivacyAllow(line) {
  const text = String(line || "");
  if (!/privacy-allow/i.test(text)) return { matched: false, body: "" };
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "/" && text[i + 1] === "/") {
      const m = text.slice(i + 2).match(PRIVACY_ALLOW_COMMENT_RE);
      if (m) return { matched: true, body: (m[1] || "").trim() };
      return { matched: false, body: "" };
    }
    if (ch === "<" && text.startsWith("<!--", i)) {
      const end = text.indexOf("-->", i + 4);
      const commentBody = end === -1 ? text.slice(i + 4) : text.slice(i + 4, end);
      const m = commentBody.match(PRIVACY_ALLOW_COMMENT_RE);
      if (m) return { matched: true, body: (m[1] || "").trim() };
      if (end !== -1) i = end + 2;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(text[i - 1]))) {
      const m = text.slice(i + 1).match(PRIVACY_ALLOW_COMMENT_RE);
      if (m) return { matched: true, body: (m[1] || "").trim() };
      return { matched: false, body: "" };
    }
  }
  return { matched: false, body: "" };
}

function normalizeName(raw) {
  return String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function isPlaceholderName(raw) {
  const text = String(raw || "").trim();
  if (!text) return true;
  if (text.includes("$") || text.includes("%") || text.startsWith(".")) return false;
  const compact = normalizeName(text);
  if (!compact) return false;
  if (PLACEHOLDER_NAMES.has(compact)) return true;
  if (/^(your|some|any|example|sample|placeholder|redacted|changeme)/.test(compact)) return true;
  return false;
}

const ANGLE_PLACEHOLDER_RE = /^<[^<>]+>$/;
const ENV_VAR_SEGMENT_RE = /^(?:%[A-Za-z_][A-Za-z0-9_]*%|\$\{(?:env:)?[A-Za-z_][A-Za-z0-9_.:-]*\}|\$env:[A-Za-z_][A-Za-z0-9_]*|\$\([A-Za-z_][A-Za-z0-9_.]*\)|\$[A-Z][A-Z0-9_]{1,})$/i;
const STRICT_POSIX_ENV_RE = /^\$[A-Z][A-Z0-9_]{1,}$/;

function isTemplateTokenSegment(segment) {
  const seg = String(segment || "").trim();
  if (!seg) return false;
  if (ANGLE_PLACEHOLDER_RE.test(seg)) return true;
  if (seg.startsWith("$") && !seg.startsWith("${") && !seg.startsWith("$(") && !/^\$env:/i.test(seg)) {
    return STRICT_POSIX_ENV_RE.test(seg);
  }
  return ENV_VAR_SEGMENT_RE.test(seg);
}

function isGenericSegment(segment) {
  const raw = String(segment || "").trim();
  if (!raw) return true;
  if (isTemplateTokenSegment(raw)) return true;
  if (/[<>%$]/.test(raw) || raw.startsWith(".")) return false;
  const seg = raw.toLowerCase();
  if (isPlaceholderName(seg)) return true;
  if (SYNTHETIC_NUMBERED_SEGMENT_RE.test(seg)) return true;
  return GENERIC_PATH_SEGMENTS.has(seg);
}

function areSegmentsSynthetic(segments) {
  const meaningful = segments.filter((s) => s && s !== "." && s !== "..");
  if (meaningful.length === 0) return true;
  return meaningful.every((segment, idx) => {
    const isUserDirName = idx > 0 && /^(?:users|home)$/i.test(meaningful[idx - 1]);
    const dotIdx = segment.lastIndexOf(".");
    const candidate = idx === meaningful.length - 1 && !isUserDirName && dotIdx > 0
      ? segment.slice(0, dotIdx)
      : segment;
    return isGenericSegment(candidate);
  });
}

function isSyntheticUncShare(rawUnc) {
  const normalized = String(rawUnc || "")
    .replace(/^file:\/+/i, "")
    .replace(/\\+/g, "/")
    .replace(/^\/+/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length < 2) return false;
  let uncParts = parts;
  if (parts[0] === "?" || parts[0] === ".") {
    const rest = parts.slice(1);
    if (rest.length === 0) return false;
    if (rest[0].toLowerCase() === "unc") {
      uncParts = rest.slice(1);
    } else {
      return isPlaceholderPath(rest.join("/"));
    }
  }
  if (uncParts.length < 2) return false;
  const [server, share, ...trailing] = uncParts;
  const serverGeneric = GENERIC_UNC_SEGMENTS.has(server.toLowerCase()) || isTemplateTokenSegment(server);
  const shareGeneric = GENERIC_UNC_SEGMENTS.has(share.toLowerCase()) || isTemplateTokenSegment(share);
  if (!serverGeneric || !shareGeneric) return false;
  if (trailing.length === 0) return true;
  return areSegmentsSynthetic(trailing);
}

export function isPlaceholderPath(rawPath) {
  let value = String(rawPath || "").trim();
  if (!value) return true;
  value = value.replace(/^file:\/\/(?:localhost)?/i, "");
  value = value.replace(/\\+/g, "/");
  // Strip Windows verbatim / device path prefixes (\\?\, \\.\, \\?\UNC\, //?/, /?/) before inspecting segments.
  value = value.replace(/^\/+(?:\?|\.)\/(?:UNC\/)?/i, "");
  value = value.replace(/^\/+(?=[A-Za-z]:)/, "");
  if (/^[A-Za-z]:\/?$/.test(value)) return true;
  const parts = value.split("/").filter(Boolean);
  if (parts.length <= 1) return true;
  const segments = /^[A-Za-z]:$/.test(parts[0]) ? parts.slice(1) : parts;
  return areSegmentsSynthetic(segments);
}

function redact(value) {
  const text = String(value || "");
  return `[redacted ${text.length} chars]`;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

const RELATIVE_FILE_LIKE_RE = /^(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+$|^[A-Za-z0-9_.-]+\.(?:mjs|cjs|js|ts|tsx|jsx|json|md|txt|py|rs|go|ps1|sh|yml|yaml|toml|css|html)$/i;

export function compilePrivacyAllow(entries = []) {
  const compiled = [];
  if (!Array.isArray(entries)) return compiled;
  for (const entry of entries) {
    if (typeof entry === "string") {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      if (/^(?:file|glob):/i.test(trimmed)) {
        const raw = trimmed.replace(/^(?:file|glob):/i, "").trim();
        if (raw) compiled.push({ fileRe: globToRegExp(raw), patternRe: null, kinds: null });
      } else if (/^(?:re|regex):/i.test(trimmed)) {
        const raw = trimmed.replace(/^(?:re|regex):/i, "");
        if (raw) compiled.push({ fileRe: null, patternRe: new RegExp(raw, "i"), kinds: null });
      } else if (trimmed.includes("*") || RELATIVE_FILE_LIKE_RE.test(trimmed.replace(/\\/g, "/"))) {
        compiled.push({ fileRe: globToRegExp(trimmed), patternRe: null, kinds: null });
      } else {
        let patternRe;
        try {
          patternRe = new RegExp(trimmed, "i");
        } catch {
          patternRe = new RegExp(escapeRegex(trimmed), "i");
        }
        compiled.push({ fileRe: null, patternRe, kinds: null });
      }
    } else if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const fileRe = typeof entry.file === "string" && entry.file.trim()
        ? globToRegExp(entry.file.trim())
        : null;
      const patternRe = typeof entry.pattern === "string" && entry.pattern.trim()
        ? new RegExp(entry.pattern, "i")
        : null;
      const kinds = Array.isArray(entry.kinds) && entry.kinds.length > 0
        ? new Set(entry.kinds.map((k) => String(k).trim()).filter(Boolean))
        : null;
      if (fileRe || patternRe) compiled.push({ fileRe, patternRe, kinds });
    }
  }
  return compiled;
}

export function isFindingAllowedByConfig({ file = "", hit, compiledAllow = [] }) {
  if (!hit || HARD_ZERO_TOLERANCE_KINDS.has(hit.kind)) return false;
  if (!Array.isArray(compiledAllow) || compiledAllow.length === 0) return false;
  const rel = String(file || "").replace(/\\/g, "/");
  const isConfigSelf = rel === ".agent-harness.json";
  const matchedToken = typeof hit[RAW_MATCH] === "string" ? hit[RAW_MATCH] : String(hit.detail || "");
  const tokenVariants = [matchedToken];
  if (isConfigSelf && matchedToken.includes("\\")) {
    const once = matchedToken.replace(/\\\\/g, "\\");
    const collapsed = matchedToken.replace(/\\+/g, "\\");
    if (once !== matchedToken) tokenVariants.push(once);
    if (collapsed !== matchedToken && collapsed !== once) tokenVariants.push(collapsed);
  }
  const testToken = (re) => {
    for (const candidate of tokenVariants) {
      re.lastIndex = 0;
      if (re.test(candidate)) return true;
    }
    return false;
  };
  for (const rule of compiledAllow) {
    if (rule.kinds && !rule.kinds.has(hit.kind)) continue;
    if (isConfigSelf && rule.patternRe) {
      if (testToken(rule.patternRe)) return true;
    }
    if (rule.fileRe && !rule.fileRe.test(rel)) continue;
    if (rule.patternRe && !testToken(rule.patternRe)) continue;
    return true;
  }
  return false;
}

function isLikelyAssignedSecret(line, match, endIndex) {
  const key = match[1] || "";
  const op = match[2] || "=";
  const quote = match[3] || "";
  const value = quote ? (match[4] || "") : (match[5] || "");
  if (!key || !value) return false;
  const nounMatch = key.match(/(client[_-]?secret|refresh[_-]?token|access[_-]?token|api[_-]?key|password|passwd|secret)$/i);
  if (!nounMatch) return false;
  const prefix = key.slice(0, key.length - nounMatch[0].length);
  if (prefix) {
    const separated = /[_-]$/.test(prefix);
    const camelBoundary = /[a-z0-9]$/.test(prefix) && /^[A-Z]/.test(nounMatch[0]);
    if (!separated && !camelBoundary) return false;
  }
  if (/^(?:<|\.\.\.|x{4}|\*{3}|your|redacted|changeme|choose|placeholder|example|demo|test|dummy|fake|sample)/i.test(value)) {
    return false;
  }
  if (quote) return true;
  const after = line.slice(endIndex);
  if (/^\s*(?:\(|\.|\[|\?\.)/.test(after)) return false;
  if (/^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)+$/.test(value)) return false;
  const before = line.slice(0, match.index);
  if (/^\s*(?:export\s+)?(?:const|let|var|return)\b/.test(before) && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value)) {
    return false;
  }
  if (op === ":" && /^[a-z_$][A-Za-z0-9_$]*$/.test(value) && /^\s*[,}\])]/.test(after)) {
    return false;
  }
  if (/^[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/.test(value) && /^\s*[;,}\])]/.test(after)) {
    return false;
  }
  return true;
}

export function collectIdentityPatterns(repoRoot) {
  const candidates = new Set();
  try {
    const user = os.userInfo().username;
    if (user) candidates.add(user.trim());
  } catch {}
  for (const key of ["USERNAME", "USER", "LOGNAME"]) {
    const value = process.env[key];
    if (value && value.trim()) candidates.add(value.trim());
  }
  try {
    const host = os.hostname();
    if (host && host.trim()) candidates.add(host.trim());
  } catch {}
  try {
    const gitName = execFileSync("git", ["config", "user.name"], {
      cwd: repoRoot,
      env: cleanGitEnv(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
    if (gitName) candidates.add(gitName);
  } catch {}

  const patterns = [];
  for (const name of candidates) {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length < 4 || isPlaceholderName(trimmed)) continue;
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      patterns.push({ label: "operator-identity", re: new RegExp(parts.map(escapeRegex).join("\\s*"), "gi") });
    } else if (trimmed.length >= 5) {
      patterns.push({ label: "operator-identity", re: new RegExp(`\\b${escapeRegex(trimmed)}\\b`, "gi") });
    }
  }
  return patterns;
}

export function collectPublicAllowTokens(repoRoot) {
  const tokens = new Set(["agent-overwatch"]);
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8").replace(/^\uFEFF/, ""));
    const rawUrl = String((pkg.repository && (pkg.repository.url || pkg.repository)) || pkg.homepage || "");
    const m = rawUrl.match(/github\.com[:/]([A-Za-z0-9_.-]+)\/[A-Za-z0-9_.-]+/i);
    if (m && m[1]) tokens.add(m[1]);
    if (pkg.author && typeof pkg.author === "string") tokens.add(pkg.author.trim());
  } catch {}
  return [...tokens].filter((t) => t.length >= 3);
}

function compileAllowTokenRegexes(tokens) {
  return (tokens || []).map((token) => new RegExp(escapeRegex(token), "gi"));
}

function stripPublicAllowTokens(line, tokens, compiledRes = null) {
  if (compiledRes && compiledRes.length > 0) {
    let next = line;
    for (const re of compiledRes) {
      re.lastIndex = 0;
      next = next.replace(re, "<public>");
    }
    return next;
  }
  let next = line;
  for (const token of tokens) {
    next = next.replace(new RegExp(escapeRegex(token), "gi"), "<public>");
  }
  return next;
}

export function scanTextForPrivacy(text, context = {}) {
  const findings = [];
  const line = String(text || "");
  if (!line) return findings;
  const lineLower = line.toLowerCase();
  const allowTokens = context.allowTokens || [];
  const identities = context.identities || [];
  const inlineAllow = lineLower.includes("privacy-allow") ? extractInlinePrivacyAllow(line) : { matched: false, body: "" };
  const add = (kind, detail, rawMatch = detail) => {
    const entry = { kind, detail };
    Object.defineProperty(entry, RAW_MATCH, { value: String(rawMatch || ""), enumerable: false });
    findings.push(entry);
  };

  let m;
  if (line.includes(":")) {
    WINDOWS_PATH_RE.lastIndex = 0;
    while ((m = WINDOWS_PATH_RE.exec(line)) !== null) {
      const raw = m[0]
        .replace(/^[\s("'`=:[{,;>]+/, "")
        .replace(/^file:\/\/(?:localhost)?/i, "")
        .replace(/^\/+(?=[A-Za-z]:)/, "")
        .replace(/[.,;:]+$/, "");
      if (!raw || isPlaceholderPath(raw)) continue;
      add("personal-windows-path", raw, raw);
    }
  }

  if (line.includes("/Users/") || line.includes("/home/")) {
    POSIX_HOME_RE.lastIndex = 0;
    while ((m = POSIX_HOME_RE.exec(line)) !== null) {
      const raw = m[0]
        .replace(/^[\s("'`=:[{,;>]+/, "")
        .replace(/^file:\/\/(?:localhost)?/i, "")
        .replace(/[.,;:]+$/, "");
      if (!raw) continue;
      const segments = raw.split("/").filter(Boolean);
      const username = segments[1] || "";
      if (!username || isPlaceholderName(username) || isTemplateTokenSegment(username)) {
        // Even when the username is a placeholder, catch explicit non-generic trailing literal-$ segments
        if (segments.length <= 2) continue;
        const trailing = segments.slice(2);
        const hasLiteralDollarSegment = trailing.some((s) => s.includes("$") && !isTemplateTokenSegment(s));
        if (!hasLiteralDollarSegment) continue;
      }
      add("personal-home-path", raw, raw);
    }
  }

  for (const rule of SECRET_RULES) {
    if (!ruleCouldMatch(line, lineLower, rule)) continue;
    rule.re.lastIndex = 0;
    let sm;
    while ((sm = rule.re.exec(line)) !== null) {
      if (rule.kind === "assigned-secret" && !isLikelyAssignedSecret(line, sm, rule.re.lastIndex)) continue;
      add(rule.kind, redact(sm[0]), sm[0]);
    }
  }

  for (const rule of NETWORK_RULES) {
    if (!ruleCouldMatch(line, lineLower, rule)) continue;
    const { kind, re } = rule;
    re.lastIndex = 0;
    let nm;
    while ((nm = re.exec(line)) !== null) {
      const hit = nm[0].trim();
      if (kind === "email-address") {
        const domain = hit.split("@")[1] ? hit.split("@")[1].toLowerCase() : "";
        if (EMAIL_ALLOWLIST.has(domain)) continue;
        if (domain.endsWith(".github.com") || domain.endsWith(".example.com") || domain.endsWith(".example.org")) continue;
      }
      if (kind === "private-model-flag") {
        const cleanHit = hit.replace(/^[\s"'`([,]+/, "");
        const pair = (cleanHit.match(/(?:-m|--model)(?:\s+|=)['"]?([^\s'"]+)/) || [])[1] || "";
        if (/[<>]/.test(pair)) continue;
        const segments = pair.split("/").map((s) => s.split("#")[0].toLowerCase());
        if (segments.every((s) => GENERIC_MODEL_SEGMENTS.has(s) || isPlaceholderName(s))) continue;
        add(kind, redact(cleanHit), cleanHit);
        continue;
      }
      if (kind === "private-hostname") {
        const base = hit.split(".")[0].toLowerCase();
        if (["env", "config", "settings"].includes(base) || hit.toLowerCase() === "app.config.local") continue;
      }
      if (kind === "unc-share" && isSyntheticUncShare(hit)) continue;
      if (kind === "wsl-user-path") {
        const parts = hit.split("/").filter(Boolean); // ["mnt", drive, "Users", username, ...rest]
        const userSeg = parts[3] || "";
        const rest = parts.slice(4);
        if ((isPlaceholderName(userSeg) || isTemplateTokenSegment(userSeg)) && (rest.length === 0 || areSegmentsSynthetic(rest))) {
          continue;
        }
      }
      add(kind, kind === "email-address" ? hit : redact(hit), hit);
    }
  }

  if (lineLower.includes("google.com")) {
    for (const re of [DRIVE_URL_RE, DRIVE_DOCS_RE]) {
      re.lastIndex = 0;
      let dm;
      while ((dm = re.exec(line)) !== null) {
        const url = dm[0];
        const idMatch = url.match(/[A-Za-z0-9_-]{20,}/);
        if (idMatch) add("real-cloud-folder-url", redact(url), url);
      }
    }
  }
  if (line.length >= 28 && (line.includes("0") || line.includes("1"))) {
    DRIVE_BARE_ID_RE.lastIndex = 0;
    while ((m = DRIVE_BARE_ID_RE.exec(line)) !== null) {
      const candidate = m[0];
      if (/^[0-9a-f]+$/.test(candidate) || /^[0-9A-F]+$/.test(candidate)) continue;
      add("real-cloud-folder-id", redact(candidate), candidate);
    }
  }

  if (identities.length > 0) {
    // Fast-path: only strip public allow tokens when an identity regex actually hits the raw line.
    let rawHit = false;
    for (const pattern of identities) {
      pattern.re.lastIndex = 0;
      if (pattern.re.test(line)) {
        rawHit = true;
        break;
      }
    }
    if (rawHit) {
      const identityLine = stripPublicAllowTokens(line, allowTokens, context.allowTokenRes || null);
      for (const pattern of identities) {
        pattern.re.lastIndex = 0;
        const im = pattern.re.exec(identityLine);
        if (im) add(pattern.label, "operator identity from this machine", im[0]);
      }
    }
  }

  if (inlineAllow.matched) {
    const softHits = findings.filter((item) => !HARD_ZERO_TOLERANCE_KINDS.has(item.kind));
    if (softHits.length <= 1) {
      return findings.filter((item) => HARD_ZERO_TOLERANCE_KINDS.has(item.kind));
    }
    const allowBody = inlineAllow.body;
    const allowBodyLower = allowBody.toLowerCase();
    return findings.filter((item) => {
      if (HARD_ZERO_TOLERANCE_KINDS.has(item.kind)) return true;
      const rawToken = typeof item[RAW_MATCH] === "string" ? item[RAW_MATCH] : String(item.detail || "");
      if (!rawToken || !allowBody) return true;
      const slashToken = rawToken.replace(/\\+/g, "/").toLowerCase();
      const rawLower = rawToken.toLowerCase();
      return !(allowBodyLower.includes(rawLower) || allowBodyLower.includes(slashToken));
    });
  }
  return findings;
}

export function listTrackedFiles(repoRoot) {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], {
      cwd: repoRoot,
      env: cleanGitEnv(),
      encoding: "buffer",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    return out.toString("utf8").split("\u0000").filter(Boolean).map((f) => f.replace(/\\/g, "/"));
  } catch {
    return null;
  }
}

export function walkRepoFiles(repoRoot) {
  const files = [];
  const skipDirs = new Set([".git", "node_modules", ".temp", ".cache", "dist", "build", "target"]);
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skipDirs.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) files.push(path.relative(repoRoot, full).replace(/\\/g, "/"));
    }
  }
  walk(repoRoot);
  return files;
}

function looksBinary(filePath, buffer) {
  if (BINARY_EXTS.has(path.extname(filePath).toLowerCase())) return true;
  const probe = buffer.subarray(0, Math.min(buffer.length, 4096));
  return probe.includes(0);
}

function buildLineStarts(text) {
  const starts = [0];
  let idx = text.indexOf("\n");
  while (idx !== -1) {
    starts.push(idx + 1);
    idx = text.indexOf("\n", idx + 1);
  }
  return starts;
}

function lineIndexForOffset(lineStarts, offset) {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function findCandidateLineIndices(fileText, identities) {
  const textLower = fileText.toLowerCase();
  const candidates = new Set();
  let lineStarts = null;
  const markSpan = (startOffset, length) => {
    if (!lineStarts) lineStarts = buildLineStarts(fileText);
    const first = lineIndexForOffset(lineStarts, startOffset);
    candidates.add(first);
    if (length > 1) {
      const last = lineIndexForOffset(lineStarts, startOffset + length - 1);
      for (let li = first + 1; li <= last; li++) candidates.add(li);
    }
  };
  const scanRe = (rawRe) => {
    // Strip sticky (/y) and ensure multiline (/m) + global (/g) so anchored (^/$) and sticky regexes match across whole-file text.
    const flags = rawRe.flags.replace(/y/g, "") + (rawRe.multiline ? "" : "m") + (rawRe.global ? "" : "g");
    const re = flags === rawRe.flags ? rawRe : new RegExp(rawRe.source, flags);
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(fileText)) !== null) {
      markSpan(m.index, m[0].length);
      if (m[0].length === 0) re.lastIndex++;
    }
  };

  if (fileText.includes(":")) scanRe(WINDOWS_PATH_RE);
  if (fileText.includes("/Users/") || fileText.includes("/home/")) scanRe(POSIX_HOME_RE);
  for (const rule of SECRET_RULES) {
    if (ruleCouldMatch(fileText, textLower, rule)) scanRe(rule.re);
  }
  for (const rule of NETWORK_RULES) {
    if (ruleCouldMatch(fileText, textLower, rule)) scanRe(rule.re);
  }
  if (textLower.includes("google.com")) {
    scanRe(DRIVE_URL_RE);
    scanRe(DRIVE_DOCS_RE);
  }
  if (fileText.length >= 28 && (fileText.includes("0") || fileText.includes("1"))) {
    scanRe(DRIVE_BARE_ID_RE);
  }
  for (const pattern of identities) {
    scanRe(pattern.re);
  }
  if (candidates.size === 0) return [];
  return [...candidates].sort((a, b) => a - b);
}

export function scanFileTextForPrivacy(fileText, scanCtx = {}) {
  const ctx = scanCtx || {};
  const text = String(fileText || "");
  if (!text) return [];
  const candidateLines = findCandidateLineIndices(text, ctx.identities || []);
  if (candidateLines.length === 0) return [];
  const lines = text.split(/\r?\n/);
  const out = [];
  for (const idx of candidateLines) {
    const hits = scanTextForPrivacy(lines[idx], ctx);
    for (const hit of hits) out.push({ line: idx + 1, hit });
  }
  return out;
}

export function scanTrackedFilesForPrivacy(
  repoRoot,
  { trackedOnly = true, maxFindings = 400, privacyAllow = null, trackedFiles = null, identities = null, allowTokens = null } = {},
) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const allowEntries = Array.isArray(privacyAllow)
    ? privacyAllow
    : (fs.existsSync(path.join(root, ".agent-harness.json")) ? (loadHarnessConfig(root).privacyAllow || []) : []);
  const compiledAllow = compilePrivacyAllow(allowEntries);
  const files = Array.isArray(trackedFiles)
    ? trackedFiles
    : ((trackedOnly ? listTrackedFiles(root) : null) || walkRepoFiles(root));
  const resolvedIdentities = Array.isArray(identities) ? identities : collectIdentityPatterns(root);
  const resolvedAllowTokens = Array.isArray(allowTokens) ? allowTokens : collectPublicAllowTokens(root);
  const allowTokenRes = compileAllowTokenRegexes(resolvedAllowTokens);
  const scanCtx = { identities: resolvedIdentities, allowTokens: resolvedAllowTokens, allowTokenRes };
  const findings = [];
  let filesScanned = 0;
  let filesSkipped = 0;
  let allowedCount = 0;

  for (const rel of files) {
    if (findings.length >= maxFindings) break;
    const full = path.join(root, rel);
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_FILE_BYTES) {
      filesSkipped++;
      continue;
    }
    let buffer;
    try {
      buffer = fs.readFileSync(full);
    } catch {
      filesSkipped++;
      continue;
    }
    if (looksBinary(rel, buffer)) {
      filesSkipped++;
      continue;
    }
    filesScanned++;
    const fileHits = scanFileTextForPrivacy(buffer.toString("utf8"), scanCtx);
    for (const { line, hit } of fileHits) {
      if (isFindingAllowedByConfig({ file: rel, hit, compiledAllow })) {
        allowedCount++;
        continue;
      }
      findings.push({ file: rel, line, kind: hit.kind, detail: hit.detail });
      if (findings.length >= maxFindings) break;
    }
  }
  return {
    filesScanned,
    filesSkipped,
    allowedCount,
    findings,
    truncated: findings.length >= maxFindings,
    durationMs: Date.now() - started,
  };
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  let repoRoot = process.cwd();
  let json = false;
  let trackedOnly = true;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--repo") {
      const raw = args[++i];
      if (!raw || raw.startsWith("-")) {
        console.error("Error: Missing value for --repo.");
        process.exit(1);
      }
      repoRoot = path.resolve(raw);
    } else if (a === "--json") json = true;
    else if (a === "--all-files") trackedOnly = false;
    else if (a === "-h" || a === "--help") {
      console.log("Usage: node scripts/agent/privacy-scan.mjs [--repo <dir>] [--json] [--all-files]");
      process.exit(0);
    } else {
      console.error(`Error: Unknown option "${a}". Run with --help for usage.`);
      process.exit(1);
    }
  }
  const res = scanTrackedFilesForPrivacy(repoRoot, { trackedOnly });
  if (json) {
    console.log(JSON.stringify({ status: res.findings.length === 0 ? "clean" : "findings", ...res }));
  } else {
    console.log(`Privacy scan: files=${res.filesScanned}, skipped=${res.filesSkipped}, allowed=${res.allowedCount}, findings=${res.findings.length}`);
    for (const f of res.findings) console.log(`  ${f.kind}: ${f.file}:${f.line} (${f.detail})`);
  }
  process.exit(res.findings.length === 0 ? 0 : 1);
}
