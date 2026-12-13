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
import { isMainModule, loadHarnessConfig } from "./harness-config.mjs";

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
  { kind: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: "github-token", re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { kind: "github-fine-grained-token", re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { kind: "openai-style-key", re: /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}\b/g },
  { kind: "slack-token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g },
  { kind: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { kind: "private-key-block", re: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g },
  { kind: "jwt", re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g },
  { kind: "google-oauth-client", re: /\b[0-9]{6,}-[a-z0-9]{16,}\.apps\.googleusercontent\.com\b/gi },
  { kind: "assigned-secret", re: /\b(?:client_secret|refresh_token|access_token|api[_-]?key|password|passwd|secret)\s*[:=]\s*["']?(?!<|\.\.\.|x{4}|\*{3}|your|redacted|changeme|choose|placeholder|example|demo|test|dummy|fake|sample|(?:process|os|path|fs|cfg|opts|out|existing|request|this|globalThis|env)\.)[A-Za-z0-9._/+=-]{12,}/gi },
];

const NETWORK_RULES = [
  { kind: "rfc1918-address", re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g },
  { kind: "cgnat-address", re: /\b(?:169\.254\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})\b/g },
  { kind: "private-hostname", re: /\b[A-Za-z0-9][A-Za-z0-9-]{1,62}\.(?:local|lan|internal|home\.arpa|home|corp)\b/g },
  { kind: "workstation-hostname", re: /\b(?:DESKTOP|LAPTOP|MACBOOK|THINKPAD|SURFACE|WIN)-[A-Za-z0-9]{4,}\b/g },
  { kind: "t3-connect-url", re: /(?:https?:\/\/|wss?:\/\/)?(?:[A-Za-z0-9-]+\.)+t3\.codes(?::\d+)?(?:\/[^\s"'`<>)]*)?/gi },
  { kind: "unc-share", re: /\\\\[A-Za-z0-9._$-]{2,}\\[A-Za-z0-9$._-]{2,}/g },
  { kind: "wsl-user-path", re: /\/mnt\/[a-z]\/Users\/[A-Za-z0-9._-]+/g },
  { kind: "external-volume-path", re: /\/Volumes\/[A-Za-z0-9 ._-]{2,}\//g },
  { kind: "mac-address", re: /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g },
  { kind: "email-address", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { kind: "private-model-flag", re: /(?:^|[\s"'`([,])(?:-m|--model)\s+['"]?[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+(?:#[A-Za-z0-9._-]+)?['"]?/g },
];

// Hard zero-tolerance categories that declarative privacyAllow rules can never waive.
export const HARD_ZERO_TOLERANCE_KINDS = new Set([
  ...SECRET_RULES.map((rule) => rule.kind),
  "operator-identity",
  "workstation-hostname",
  "t3-connect-url",
  "private-model-flag",
]);

const EMAIL_ALLOWLIST = new Set([
  "github.com", "users.noreply.github.com", "example.com", "example.org", "example.net",
  "localhost", "invalid", "test", "email.com",
]);

const DRIVE_URL_RE = /https?:\/\/drive\.google\.com\/[^\s)"'<>]*/gi;
const DRIVE_DOCS_RE = /https?:\/\/docs\.google\.com\/[^\s)"'<>]*\/(?:d|folders)\/[^\s)"'<>]*/gi;
const DRIVE_BARE_ID_RE = /\b0[A-Za-z0-9_-]{27,32}\b|\b1[A-Za-z0-9_-]{32}\b|\b1[A-Za-z0-9_-]{42}\b/g;
const PRIVACY_ALLOW_RE = /privacy-allow\b/i;

function normalizeName(raw) {
  return String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function isPlaceholderName(raw) {
  const compact = normalizeName(raw);
  if (!compact) return true;
  if (PLACEHOLDER_NAMES.has(compact)) return true;
  if (/^(your|some|any|example|sample|placeholder|redacted|changeme)/.test(compact)) return true;
  return false;
}

function isGenericSegment(segment) {
  const seg = String(segment || "").toLowerCase();
  if (!seg) return true;
  if (seg.includes("<") || seg.includes(">") || seg.includes("%")) return true;
  if (isPlaceholderName(seg)) return true;
  if (SYNTHETIC_NUMBERED_SEGMENT_RE.test(seg)) return true;
  return GENERIC_PATH_SEGMENTS.has(seg);
}

function isSyntheticUncShare(rawUnc) {
  const normalized = String(rawUnc || "").replace(/\\+/g, "/").replace(/^\/+/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length < 2) return true;
  if (parts[0] === "?" || parts[0] === ".") {
    const rest = parts.slice(1);
    if (rest.length === 0) return true;
    if (rest[0].toLowerCase() === "unc") {
      const uncParts = rest.slice(1);
      return uncParts.length >= 2 && uncParts.slice(0, 2).every((s) => GENERIC_UNC_SEGMENTS.has(s.toLowerCase()));
    }
    return isPlaceholderPath(rest.join("/"));
  }
  return parts.slice(0, 2).every((s) => GENERIC_UNC_SEGMENTS.has(s.toLowerCase()));
}

export function isPlaceholderPath(rawPath) {
  let value = String(rawPath || "").trim();
  if (!value) return true;
  if (/[<>%]/.test(value) || value.includes("$")) return true;
  value = value.replace(/\\+/g, "/");
  // Strip Windows verbatim / device path prefixes (\\?\, \\.\, \\?\UNC\) before inspecting segments.
  value = value.replace(/^\/+(?:\?|\.)\/(?:UNC\/)?/i, "");
  if (/^[A-Za-z]:\/?$/.test(value)) return true;
  const parts = value.split("/").filter(Boolean);
  if (parts.length <= 1) return true;
  const segments = /^[A-Za-z]:$/.test(parts[0]) ? parts.slice(1) : parts;
  const meaningful = segments.filter((s) => s && s !== "." && s !== "..");
  if (meaningful.length === 0) return true;
  return meaningful.every((segment) => isGenericSegment(segment.replace(/\.[A-Za-z0-9]+$/, "")));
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

export function isFindingAllowedByConfig({ file = "", lineText = "", hit, compiledAllow = [] }) {
  if (!hit || HARD_ZERO_TOLERANCE_KINDS.has(hit.kind)) return false;
  if (!Array.isArray(compiledAllow) || compiledAllow.length === 0) return false;
  const rel = String(file || "").replace(/\\/g, "/");
  const isConfigSelf = rel === ".agent-harness.json";
  for (const rule of compiledAllow) {
    if (rule.kinds && !rule.kinds.has(hit.kind)) continue;
    if (isConfigSelf && rule.patternRe) {
      rule.patternRe.lastIndex = 0;
      const matchesDetail = rule.patternRe.test(String(hit.detail || ""));
      rule.patternRe.lastIndex = 0;
      const matchesLine = rule.patternRe.test(String(lineText || ""));
      if (matchesDetail || matchesLine) return true;
    }
    if (rule.fileRe && !rule.fileRe.test(rel)) continue;
    if (rule.patternRe) {
      rule.patternRe.lastIndex = 0;
      const matchesDetail = rule.patternRe.test(String(hit.detail || ""));
      rule.patternRe.lastIndex = 0;
      const matchesLine = rule.patternRe.test(String(lineText || ""));
      if (!matchesDetail && !matchesLine) continue;
    }
    return true;
  }
  return false;
}

function collectIdentityPatterns(repoRoot) {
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
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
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

function collectPublicAllowTokens(repoRoot) {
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

function stripPublicAllowTokens(line, tokens) {
  let next = line;
  for (const token of tokens) {
    next = next.replace(new RegExp(escapeRegex(token), "gi"), "<public>");
  }
  return next;
}

export function scanTextForPrivacy(text, context = {}) {
  const findings = [];
  const line = String(text || "");
  const allowTokens = context.allowTokens || [];
  const identities = context.identities || [];
  const add = (kind, detail) => findings.push({ kind, detail });
  if (PRIVACY_ALLOW_RE.test(line)) return findings;

  const windowsPathRe = /(?:^|[\s("'`=:[{,;])(?:(?:\\{1,4}\?\\{1,2}|\\{1,4}\.\\{1,2}|\/\/\?\/|\/\/\.\/))?[A-Za-z]:[\\/][^\s"'`<>|,;)]*/g;
  let m;
  while ((m = windowsPathRe.exec(line)) !== null) {
    const raw = m[0].replace(/^[\s("'`=:[{,;]+/, "").replace(/[.,;:]+$/, "");
    if (!raw || isPlaceholderPath(raw)) continue;
    add("personal-windows-path", raw);
  }

  const posixHomeRe = /(?:^|[\s("'`=:[{,;])\/(?:Users|home)\/([^/\s"'`<>|,;)]+)[^\s"'`<>|,;)]*/g;
  while ((m = posixHomeRe.exec(line)) !== null) {
    const raw = m[0].replace(/^[\s("'`=:[{,;]+/, "");
    if (!raw) continue;
    if (/[<>%$]/.test(raw)) continue;
    const segments = raw.split("/").filter(Boolean);
    if (!segments[1] || isPlaceholderName(segments[1])) continue;
    add("personal-home-path", raw);
  }

  for (const { kind, re } of SECRET_RULES) {
    re.lastIndex = 0;
    let sm;
    while ((sm = re.exec(line)) !== null) add(kind, redact(sm[0]));
  }

  for (const { kind, re } of NETWORK_RULES) {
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
        const pair = (cleanHit.match(/(?:-m|--model)\s+['"]?([^\s'"]+)/) || [])[1] || "";
        if (/[<>]/.test(pair)) continue;
        const segments = pair.split("/").map((s) => s.split("#")[0].toLowerCase());
        const generic = new Set(["provider", "providerid", "model", "modelid", "your-provider", "your-model", "vendor", "name"]);
        if (segments.every((s) => generic.has(s) || isPlaceholderName(s))) continue;
        add(kind, cleanHit);
        continue;
      }
      if (kind === "private-hostname") {
        const base = hit.split(".")[0].toLowerCase();
        if (["env", "config", "settings", "app.config"].includes(base)) continue;
      }
      if (kind === "unc-share" && isSyntheticUncShare(hit)) continue;
      add(kind, kind === "private-model-flag" ? hit : (kind === "email-address" ? hit : redact(hit)));
    }
  }

  for (const re of [DRIVE_URL_RE, DRIVE_DOCS_RE]) {
    re.lastIndex = 0;
    let dm;
    while ((dm = re.exec(line)) !== null) {
      const url = dm[0];
      const idMatch = url.match(/[A-Za-z0-9_-]{20,}/);
      if (idMatch) add("real-cloud-folder-url", redact(url));
    }
  }
  DRIVE_BARE_ID_RE.lastIndex = 0;
  while ((m = DRIVE_BARE_ID_RE.exec(line)) !== null) add("real-cloud-folder-id", redact(m[0]));

  const identityLine = stripPublicAllowTokens(line, allowTokens);
  for (const pattern of identities) {
    pattern.re.lastIndex = 0;
    if (pattern.re.test(identityLine)) add(pattern.label, "operator identity from this machine");
  }
  return findings;
}

export function listTrackedFiles(repoRoot) {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], {
      cwd: repoRoot,
      encoding: "buffer",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
    });
    return out.toString("utf8").split("\u0000").filter(Boolean).map((f) => f.replace(/\\/g, "/"));
  } catch {
    return null;
  }
}

function walkAllFiles(repoRoot) {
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

export function scanTrackedFilesForPrivacy(repoRoot, { trackedOnly = true, maxFindings = 400, privacyAllow = null } = {}) {
  const root = path.resolve(repoRoot);
  const allowEntries = Array.isArray(privacyAllow)
    ? privacyAllow
    : (fs.existsSync(path.join(root, ".agent-harness.json")) ? (loadHarnessConfig(root).privacyAllow || []) : []);
  const compiledAllow = compilePrivacyAllow(allowEntries);
  const files = (trackedOnly ? listTrackedFiles(root) : null) || walkAllFiles(root);
  const identities = collectIdentityPatterns(root);
  const allowTokens = collectPublicAllowTokens(root);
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
    const lines = buffer.toString("utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const hits = scanTextForPrivacy(lines[i], { identities, allowTokens });
      for (const hit of hits) {
        if (isFindingAllowedByConfig({ file: rel, lineText: lines[i], hit, compiledAllow })) {
          allowedCount++;
          continue;
        }
        findings.push({ file: rel, line: i + 1, kind: hit.kind, detail: hit.detail });
        if (findings.length >= maxFindings) break;
      }
      if (findings.length >= maxFindings) break;
    }
  }
  return { filesScanned, filesSkipped, allowedCount, findings, truncated: findings.length >= maxFindings };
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
