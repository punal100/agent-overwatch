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
const BINARY_PROBE_BYTES = 4096;
const DEFAULT_MAX_FINDINGS = 400;
const GIT_MAX_BUFFER = 64 * 1024 * 1024;
const GIT_CONFIG_MAX_BUFFER = 4 * 1024 * 1024;
export const DEFAULT_SCAN_CONCURRENCY = Math.max(2, Math.min(8, typeof os.availableParallelism === "function" ? os.availableParallelism() : 4));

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

// Every dotted IPv4 octet must be 0..255 and the address must not be a dotted
// software/package/TensorRT/OID version (extra dot segments or `-rc1` / `-1+cuda`
// style suffixes). Genuine RFC 1918 hosts (`10.0.0.x`, `10.3.0.x:8080`,
// `http://192.168.1.x/api`, `"10.20.30.x"`) still match.
const IPV4_OCTET = "(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])";
const IPV4_PREFIX = "(?<![0-9A-Za-z_])(?<![0-9]\\.)";
// Only genuine package/semver suffixes are versions. `-host`, `-prod`, `--internal`,
// and `-50` (an IP range) must stay detectable as real private addresses.
const IP_VERSION_SUFFIX = "-(?:\\d+[.+~][A-Za-z0-9.+~-]+|(?:rc|alpha|beta|dev|pre|post|nightly|snapshot|canary|debian|ubuntu|cuda|cu)[0-9.+-]*)(?![A-Za-z0-9_-])";
const IP_VERSION_TAIL = `(?![0-9A-Za-z_])(?!\\.\\d)(?!${IP_VERSION_SUFFIX})`;

const NETWORK_RULES = [
  {
    kind: "rfc1918-address",
    hint: ".",
    re: new RegExp(
      `${IPV4_PREFIX}(?:10\\.${IPV4_OCTET}\\.${IPV4_OCTET}\\.${IPV4_OCTET}|192\\.168\\.${IPV4_OCTET}\\.${IPV4_OCTET}|172\\.(?:1[6-9]|2[0-9]|3[01])\\.${IPV4_OCTET}\\.${IPV4_OCTET})${IP_VERSION_TAIL}`,
      "g",
    ),
  },
  {
    kind: "cgnat-address",
    hint: ".",
    re: new RegExp(
      `${IPV4_PREFIX}(?:169\\.254\\.${IPV4_OCTET}\\.${IPV4_OCTET}|100\\.(?:6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\\.${IPV4_OCTET}\\.${IPV4_OCTET})${IP_VERSION_TAIL}`,
      "g",
    ),
  },
  { kind: "private-hostname", hint: ".", re: /\b[A-Za-z0-9][A-Za-z0-9-]{1,62}\.(?:local|lan|internal|home\.arpa|home|corp)\b/g },
  { kind: "workstation-hostname", hint: "-", re: /\b(?:DESKTOP|LAPTOP|MACBOOK|THINKPAD|SURFACE|WIN)-[A-Za-z0-9]{4,}\b/gi },
  { kind: "t3-connect-url", hintLower: "t3.codes", re: /(?:https?:\/\/|wss?:\/\/)?(?:[A-Za-z0-9-]+\.)+t3\.codes(?::\d+)?(?:\/[^\s"'`<>)]*)?/gi },
  {
    kind: "unc-share",
    hintAny: ["\\\\", "//"],
    re: /(?:(?<![A-Za-z0-9_:\\/])(?:\\{2,4}(?:\?|\.)\\{1,2}UNC\\{1,2}|\/\/(?:\?|\.)\/UNC\/)|file:\/{2,4}(?:\?|\.)\/UNC\/)[A-Za-z0-9._$-]+(?:\\{1,2}|\/)[^\s"'`<>|,;)]+(?: [A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+)?(?=[\\/]|["'\r]|$)[^\s"'`<>|,;)]*)*|(?<![A-Za-z0-9_:\\/])\\{2,4}(?:[A-Za-z0-9][A-Za-z0-9._$-]+\\{1,2}[A-Za-z0-9$._-]+|[A-Za-z0-9]\\{1,2}[A-Za-z0-9$._-]{2,})(?:\\{1,2}[^\s"'`<>|,;)]+(?: [A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+)?(?=\\|["'\r]|$)[^\s"'`<>|,;)]*)*)?/gim,
  },
  { kind: "wsl-user-path", hintLower: "/mnt/", re: /\/mnt\/[A-Za-z]\/Users\/[A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+){0,2}(?:\/[^\s"'`<>|,;)]*)?/gi },
  { kind: "external-volume-path", hint: "/Volumes/", re: /\/Volumes\/[A-Za-z0-9 ._-]{2,}\//g },
  { kind: "mac-address", hintAny: [":", "-"], re: /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g },
  { kind: "email-address", hint: "@", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { kind: "private-model-flag", hintAny: ["-m", "--model"], re: /(?:^|[\s"'`([,])(?:-m|--model)(?:\s+|=)['"]?[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+(?:#[A-Za-z0-9._-]+)?['"]?/gm },
];

const WINDOWS_PATH_RE = /(?:^|[\s("'`=:[{,;>]|[Ff][Ii][Ll][Ee]:\/\/(?:[Ll][Oo][Cc][Aa][Ll][Hh][Oo][Ss][Tt])?\/?)(?:(?:\\{1,4}\?\\{1,2}|\\{1,4}\.\\{1,2}|\/{1,2}\?\/|\/{1,2}\.\/))?[A-Za-z]:(?:\\[^\s"'`<>|,;)]+(?: [A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+)?(?=\\|["'])[^\s"'`<>|,;)]*| [A-Z][A-Za-z0-9._-]+(?=$|[\s.,;!?)\]"'<]))*|\/(?!\/)[^\s"'`<>|,;)]+(?: [A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+)?(?=\/|["'])[^\s"'`<>|,;)]*| [A-Z][A-Za-z0-9._-]+(?=$|[\s.,;!?)\]"'<]))*)/gm;
const POSIX_HOME_RE = /(?:^|[\s("'`=:[{,;>]|[Ff][Ii][Ll][Ee]:\/\/(?:[Ll][Oo][Cc][Aa][Ll][Hh][Oo][Ss][Tt])?)\/(?:Users|home)\/[^/\s"'`<>|,;)]+(?: (?:[A-Za-z0-9._-]+(?: [A-Za-z0-9._-]+)?(?=\/|["'])|[A-Z][A-Za-z0-9._-]+(?=$|[\s.,;!?)\]"'<])))?(?:\/[^\s"'`<>|,;)]*)?/gm;
const WINDOWS_DRIVE_PREFILTER_RE = /[A-Za-z]:[\\/]/;
const GOOGLE_COM_RE = /google\.com/i;
const SHA_PREFIX_RE = /sha(?:256|384|512)-/i;
const PRIVACY_ALLOW_HINT_RE = /privacy-allow/i;
const DRIVE_BARE_ID_PREFILTER_RE = /[01][A-Za-z0-9_-]{27,}/;
const UNC_PREFIX_PREFILTER_RE = /\\|\/\/(?:\?|\.)\/UNC\/|file:\/{2,4}(?:\?|\.)\/UNC\//i;
const RFC1918_PREFILTER_RE = /10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\./;
const CGNAT_PREFILTER_RE = /169\.254\.|100\.(?:6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\./;
const PRIVATE_HOSTNAME_PREFILTER_RE = /\.(?:local|lan|internal|home\.arpa|home|corp)\b/;
const LOCAL_CONFIG_HOSTNAME_HIT = "agent-" + "harness" + ".local";
const ASSIGNED_SECRET_PREFILTER_RE = /(?:client[_-]?secret|refresh[_-]?token|access[_-]?token|api[_-]?key|password|passwd|secret)/i;
const GENERIC_MODEL_SEGMENTS = new Set(["provider", "providerid", "model", "modelid", "your-provider", "your-model", "vendor", "name"]);

// Local detector/weight/config artifacts are files, not private provider:model slugs.
const MODEL_FILE_EXTS = new Set([
  ".onnx", ".pt", ".pth", ".bin", ".gguf", ".safetensors", ".tflite", ".pb", ".h5", ".keras",
  ".engine", ".trt", ".plan", ".ckpt", ".mlmodel", ".xml", ".json", ".yaml", ".yml", ".weights",
  ".pkl", ".joblib", ".ort",
]);

function isLocalModelPath(pair) {
  if (!pair) return false;
  // A `#variant` suffix denotes a hosted router/model variant, never a plain local file.
  if (pair.includes("#")) return false;
  if (/^\.\.?[\\/]/.test(pair)) return true;
  const base = pair.replace(/[.,;:)\]}`]+$/, "").split(/[\\/]/).pop() || "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return false;
  return MODEL_FILE_EXTS.has(base.slice(dot).toLowerCase());
}

function ruleCouldMatch(line, rule) {
  if (rule.hint && !line.includes(rule.hint)) return false;
  if (rule.hintLower && !rule.hintLowerRe.test(line)) return false;
  if (rule.hintAny && !rule.hintAny.some((h) => line.includes(h))) return false;
  if (rule.hintChar && !rule.hintChar.test(line)) return false;
  if (rule.prefilter && !rule.prefilter(line)) return false;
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
const RAW_INDEX = Symbol("privacyRawIndex");
const RAW_LENGTH = Symbol("privacyRawLength");

const EMAIL_ALLOWLIST = new Set([
  "github.com", "users.noreply.github.com", "example.com", "example.org", "example.net",
  "localhost", "invalid", "test", "email.com",
]);

// RFC 2606 / RFC 6761 reserved names never identify a real person.
const EMAIL_RESERVED_SUFFIXES = [
  ".invalid", ".example", ".example.com", ".example.org", ".example.net", ".test", ".localhost", ".github.com",
];

// `icon@2x.png`, `logo@3x.svg`, `sprite@2x.webp` are retina/image asset names, not mailboxes.
const EMAIL_ASSET_DOMAIN_RE = /^\d+x\.(?:png|jpe?g|gif|svgz?|webp|avif|ico|bmp|tiff?|woff2?|ttf|otf|eot)$/i;

function isAllowlistedEmailDomain(domain) {
  const lower = String(domain || "").toLowerCase();
  if (!lower) return false;
  if (EMAIL_ALLOWLIST.has(lower)) return true;
  if (EMAIL_ASSET_DOMAIN_RE.test(lower)) return true;
  return EMAIL_RESERVED_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

// Subresource Integrity / CSP hashes (`sha256-`, `sha384-`, `sha512-`) are build
// metadata. Only *exact* RFC 4648 / W3C SRI digest lengths with trailing padding are
// recognized, and only `real-cloud-folder-id` findings fully contained inside such a
// digest are suppressed. Secrets, paths, and any other rule never hide behind SRI.
const SRI_HASH_SPAN_RE = /(?<![A-Za-z0-9_])(?:sha256-[A-Za-z0-9+/]{43}=?|sha384-[A-Za-z0-9+/]{64}|sha512-[A-Za-z0-9+/]{86}(?:==)?)(?![A-Za-z0-9+/=])/gi;

function collectSriHashSpans(line) {
  const spans = [];
  if (!/\bsha(?:256|384|512)-/i.test(line)) return spans;
  SRI_HASH_SPAN_RE.lastIndex = 0;
  let m;
  while ((m = SRI_HASH_SPAN_RE.exec(line)) !== null) {
    spans.push([m.index, m.index + m[0].length]);
    if (m[0].length === 0) SRI_HASH_SPAN_RE.lastIndex += 1;
  }
  return spans;
}

const DRIVE_URL_RE = /https?:\/\/drive\.google\.com\/[^\s)"'<>]*/gi;
const DRIVE_DOCS_RE = /https?:\/\/docs\.google\.com\/[^\s)"'<>]*\/(?:d|folders)\/[^\s)"'<>]*/gi;
const DRIVE_BARE_ID_PATTERN = "(?:0[A-Za-z0-9_-]{27,32}|1[A-Za-z0-9_-]{32}|1[A-Za-z0-9_-]{42})";
const DRIVE_BARE_ID_RE = new RegExp(`(?<![A-Za-z0-9_-])${DRIVE_BARE_ID_PATTERN}(?![A-Za-z0-9_-])`, "g");
// A Drive-like run directly after `shaNNN-` is normally hidden by the ID lookbehind.
// It is reported unless it is contained in a valid-length SRI digest (suppressed later).
const SRI_DRIVE_ID_RE = new RegExp(`(?<![A-Za-z0-9_])(?:sha256|sha384|sha512)-(${DRIVE_BARE_ID_PATTERN})(?![A-Za-z0-9_-])`, "gi");

function toCandidateRegex(rawRe) {
  // Strip sticky (/y) and ensure multiline (/m) + global (/g) so anchored (^/$) and sticky regexes match across whole-file text.
  const flags = rawRe.flags.replace(/y/g, "") + (rawRe.multiline ? "" : "m") + (rawRe.global ? "" : "g");
  return flags === rawRe.flags ? rawRe : new RegExp(rawRe.source, flags);
}

const candidateRegexCache = new WeakMap();

function getCandidateRegex(rawRe) {
  if (!(rawRe instanceof RegExp)) return toCandidateRegex(rawRe);
  let cached = candidateRegexCache.get(rawRe);
  if (!cached) {
    cached = toCandidateRegex(rawRe);
    candidateRegexCache.set(rawRe, cached);
  }
  return cached;
}

const RULE_PREFILTERS = new Map([
  ["assigned-secret", (text) => ASSIGNED_SECRET_PREFILTER_RE.test(text)],
  ["rfc1918-address", (text) => RFC1918_PREFILTER_RE.test(text)],
  ["cgnat-address", (text) => CGNAT_PREFILTER_RE.test(text)],
  ["private-hostname", (text) => PRIVATE_HOSTNAME_PREFILTER_RE.test(text)],
  ["unc-share", (text) => UNC_PREFIX_PREFILTER_RE.test(text)],
]);

const WINDOWS_PATH_CANDIDATE_RE = getCandidateRegex(WINDOWS_PATH_RE);
const POSIX_HOME_CANDIDATE_RE = getCandidateRegex(POSIX_HOME_RE);
const DRIVE_URL_CANDIDATE_RE = getCandidateRegex(DRIVE_URL_RE);
const DRIVE_DOCS_CANDIDATE_RE = getCandidateRegex(DRIVE_DOCS_RE);
const DRIVE_BARE_ID_CANDIDATE_RE = getCandidateRegex(DRIVE_BARE_ID_RE);
const SRI_DRIVE_ID_CANDIDATE_RE = getCandidateRegex(SRI_DRIVE_ID_RE);

for (const rule of [...SECRET_RULES, ...NETWORK_RULES]) {
  rule.candidateRe = getCandidateRegex(rule.re);
  if (rule.hintLower) rule.hintLowerRe = new RegExp(escapeRegex(rule.hintLower), "i");
  if (RULE_PREFILTERS.has(rule.kind)) rule.prefilter = RULE_PREFILTERS.get(rule.kind);
}
const PRIVACY_ALLOW_COMMENT_RE = /^\s*privacy-allow(?!-)(?::|\s|$)(.*)$/i;
const COMMENT_HASH_PREFIX_RE = /[\s;{}()[\],]/;
const ALLOW_TOKEN_HINT_RE = /[./\\:@#=]/;
const EXPLICIT_MAC_TOKEN_RE = /^(?:[0-9a-f]{2}-){5}[0-9a-f]{2}$/i;

function normalizeAllowComparable(value) {
  // Preserve any Windows drive letter (`C:` vs `D:`); only slash style is normalized.
  return String(value || "").replace(/\\+/g, "/").trim().toLowerCase();
}

function stripAllowTokenWrappers(token) {
  return String(token || "")
    .replace(/^[("'`\[{<]+/, "")
    .replace(/[)"'`\]}>,.;:]+$/, "");
}

function splitAllowTokens(body) {
  return String(body || "")
    .split(/[\s,;]+/)
    .map(stripAllowTokenWrappers)
    .filter(Boolean);
}

function isExplicitAllowToken(token) {
  if (!token) return false;
  if (ALLOW_TOKEN_HINT_RE.test(token)) return true;
  return EXPLICIT_MAC_TOKEN_RE.test(token);
}

function collectExplicitAllowTokens(body) {
  const raw = String(body || "").trim();
  const tokens = new Set();
  const push = (value) => {
    const stripped = stripAllowTokenWrappers(value);
    const normalized = normalizeAllowComparable(stripped);
    if (normalized && isExplicitAllowToken(normalized)) tokens.add(normalized);
  };
  // The full body is compared too, so an allow for a spaced path matches exactly.
  push(raw);
  for (const token of splitAllowTokens(raw)) push(token);
  return tokens;
}

function allowTokenMatches(allowToken, rawToken) {
  const needle = normalizeAllowComparable(stripAllowTokenWrappers(allowToken));
  const haystack = normalizeAllowComparable(stripAllowTokenWrappers(rawToken));
  return Boolean(needle) && needle === haystack;
}

function findStringClose(text, from, quote) {
  for (let i = from; i < text.length; i++) {
    if (text[i] === "\\") {
      i++;
      continue;
    }
    if (text[i] === quote) return i;
  }
  return -1;
}

// Only treat a quote as a string delimiter when it has a closing partner and, for
// apostrophes, when it is not the possessive/contraction apostrophe in English prose
// ("Don't", "it's", "user's"). Python string prefixes (`f'...'`, `rb'...'`) count as
// openers even though the quote follows an identifier character.
function pythonStringPrefixLength(text, index) {
  for (const length of [2, 1]) {
    if (index < length) continue;
    const prefix = text.slice(index - length, index);
    if (!/^[rRbBuUfF]{1,2}$/.test(prefix)) continue;
    const before = index - length - 1 >= 0 ? text[index - length - 1] : "";
    if (before && /[A-Za-z0-9_$]/.test(before)) continue;
    return length;
  }
  return 0;
}

function isStringOpener(text, index) {
  const quote = text[index];
  const prev = index > 0 ? text[index - 1] : "";
  if (quote === "'" && /[A-Za-z0-9]/.test(prev) && pythonStringPrefixLength(text, index) === 0) return false;
  return findStringClose(text, index + 1, quote) !== -1;
}

const REGEX_KEYWORDS = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "case", "do", "else", "yield", "await",
]);

// `/` starts a JS regex literal only where an expression may begin. This prevents
// `//` and `/*` sequences inside `/'/` or `/[/* ... *\/]/` from being read as comments.
function isRegexLiteralStart(text, index) {
  let j = index - 1;
  while (j >= 0 && (text[j] === " " || text[j] === "\t")) j--;
  if (j < 0) return true;
  const prev = text[j];
  if (prev === "/" || prev === "<") return false;
  if (/[A-Za-z0-9_$]/.test(prev)) {
    let k = j;
    while (k >= 0 && /[A-Za-z0-9_$]/.test(text[k])) k--;
    return REGEX_KEYWORDS.has(text.slice(k + 1, j + 1));
  }
  if (/[)\]}"'`]/.test(prev)) return false;
  return true;
}

function findRegexLiteralEnd(text, start) {
  let inClass = false;
  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    else if (ch === "/" && !inClass) return i;
    else if (ch === "\n") return -1;
  }
  return -1;
}

function readCommentAt(text, start) {
  if (text.startsWith("<!--", start)) {
    const close = text.indexOf("-->", start + 4);
    return {
      opener: "<!--",
      end: close === -1 ? text.length : close + 3,
      body: text.slice(start + 4, close === -1 ? text.length : close),
    };
  }
  if (text.startsWith("/*", start)) {
    const close = text.indexOf("*/", start + 2);
    return {
      opener: "/*",
      end: close === -1 ? text.length : close + 2,
      body: text.slice(start + 2, close === -1 ? text.length : close),
    };
  }
  if (text.startsWith("//", start)) {
    return { opener: "//", end: text.length, body: text.slice(start + 2) };
  }
  return { opener: "#", end: text.length, body: text.slice(start + 1) };
}

function analyzeInlinePrivacyAllow(line) {
  const text = String(line || "");
  const none = { matched: false, body: "", commentStart: -1, commentEnd: -1 };
  if (!/privacy-allow/i.test(text)) return none;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      if (isStringOpener(text, i)) {
        i = findStringClose(text, i + 1, ch) + 1;
      } else {
        i++;
      }
      continue;
    }
    let comment = null;
    if (ch === "/" && text[i + 1] === "*") {
      comment = readCommentAt(text, i);
    } else if (ch === "/" && text[i + 1] === "/") {
      const prev = i > 0 ? text[i - 1] : "";
      // `https://...` and JS regex escapes (`\\/`) are not line comments.
      if (prev !== ":" && prev !== "\\") comment = readCommentAt(text, i);
    } else if (ch === "<" && text.startsWith("<!--", i)) {
      comment = readCommentAt(text, i);
    } else if (ch === "#") {
      const prev = i > 0 ? text[i - 1] : "";
      if (i === 0 || COMMENT_HASH_PREFIX_RE.test(prev)) comment = readCommentAt(text, i);
    }
    if (!comment) {
      // Skip JS regex literals so `//`, `/*`, `#`, or `<!--` inside them are not
      // mistaken for a real privacy-allow comment.
      if (ch === "/" && isRegexLiteralStart(text, i)) {
        const regexEnd = findRegexLiteralEnd(text, i);
        if (regexEnd !== -1) {
          i = regexEnd + 1;
          continue;
        }
      }
      i++;
      continue;
    }
    const m = comment.body.match(PRIVACY_ALLOW_COMMENT_RE);
    if (m) {
      return { matched: true, body: (m[1] || "").trim(), commentStart: i, commentEnd: comment.end };
    }
    // A non-matching `#` (Markdown heading, CSS hex color) or `/* ... */` must not
    // abort the line: keep scanning for a later real `privacy-allow` comment.
    i = comment.opener === "#" ? i + 1 : Math.max(comment.end, i + 1);
  }
  return none;
}

export function extractInlinePrivacyAllow(line) {
  const analysis = analyzeInlinePrivacyAllow(line);
  if (!analysis.matched) return { matched: false, body: "", commentStart: -1 };
  return { matched: true, body: analysis.body, commentStart: analysis.commentStart };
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

export function compileIgnorePathRegexes(patterns = []) {
  if (patterns === null || patterns === undefined) return [];
  if (!Array.isArray(patterns)) {
    throw new TypeError("ignorePathRegexes must be an array of regex strings or RegExp objects.");
  }
  const compiled = [];
  for (const entry of patterns) {
    if (entry instanceof RegExp) {
      let flags = entry.flags.replace(/[gy]/g, "");
      if (!flags.includes("i")) flags += "i";
      compiled.push(new RegExp(entry.source, flags));
    } else if (typeof entry === "string") {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      compiled.push(new RegExp(trimmed, "i"));
    } else {
      throw new TypeError("ignorePathRegexes entries must be regex strings or RegExp objects.");
    }
  }
  return compiled;
}

export function resolvePrivacyScanOptionsFromConfig(cfg = null) {
  const options = {};
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return options;
  const hasLegacy = Object.prototype.hasOwnProperty.call(cfg, "privacyAllow");
  const hasPrivacy = Boolean(cfg.privacy && typeof cfg.privacy === "object" && !Array.isArray(cfg.privacy));
  if (hasLegacy || hasPrivacy) {
    const legacy = hasLegacy && Array.isArray(cfg.privacyAllow) ? cfg.privacyAllow : [];
    const declarative = hasPrivacy && Array.isArray(cfg.privacy.allowRules) ? cfg.privacy.allowRules : [];
    options.privacyAllow = [...legacy, ...declarative];
  }
  if (hasPrivacy) {
    options.ignorePathRegexes = Array.isArray(cfg.privacy.ignorePathRegexes) ? cfg.privacy.ignorePathRegexes : [];
  }
  return options;
}

function isIgnoredPrivacyPath(relPath, compiledIgnore) {
  if (!compiledIgnore || compiledIgnore.length === 0) return false;
  const normalized = String(relPath || "").replace(/\\/g, "/");
  for (const re of compiledIgnore) {
    re.lastIndex = 0;
    if (re.test(normalized)) return true;
  }
  return false;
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
      maxBuffer: GIT_CONFIG_MAX_BUFFER,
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
  let findings = [];
  const line = String(text || "");
  if (!line) return findings;
  const allowTokens = context.allowTokens || [];
  const identities = context.identities || [];
  const inlineAllow = PRIVACY_ALLOW_HINT_RE.test(line)
    ? analyzeInlinePrivacyAllow(line)
    : { matched: false, body: "", commentStart: -1, commentEnd: -1 };
  const add = (kind, detail, rawMatch = detail, index = -1, length = 0) => {
    const entry = { kind, detail };
    Object.defineProperty(entry, RAW_MATCH, { value: String(rawMatch || ""), enumerable: false });
    Object.defineProperty(entry, RAW_INDEX, { value: typeof index === "number" ? index : -1, enumerable: false });
    Object.defineProperty(entry, RAW_LENGTH, { value: typeof length === "number" ? length : 0, enumerable: false });
    findings.push(entry);
  };

  let m;
  if (line.includes(":") && WINDOWS_DRIVE_PREFILTER_RE.test(line)) {
    WINDOWS_PATH_RE.lastIndex = 0;
    while ((m = WINDOWS_PATH_RE.exec(line)) !== null) {
      const raw = m[0]
        .replace(/^[\s("'`=:[{,;>]+/, "")
        .replace(/^file:\/\/(?:localhost)?/i, "")
        .replace(/^\/+(?=[A-Za-z]:)/, "")
        .replace(/[.,;:]+$/, "");
      if (!raw || isPlaceholderPath(raw)) continue;
      // Store the exact offset of `raw` (excluding leading delimiter characters such
      // as the `>` of `-->`), so allow-comment boundaries cannot swallow the path.
      const rawOffset = m[0].indexOf(raw);
      const rawStart = m.index + (rawOffset >= 0 ? rawOffset : 0);
      add("personal-windows-path", raw, raw, rawStart, raw.length);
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
      const rawOffset = m[0].indexOf(raw);
      const rawStart = m.index + (rawOffset >= 0 ? rawOffset : 0);
      add("personal-home-path", raw, raw, rawStart, raw.length);
    }
  }

  for (const rule of SECRET_RULES) {
    if (!ruleCouldMatch(line, rule)) continue;
    rule.re.lastIndex = 0;
    let sm;
    while ((sm = rule.re.exec(line)) !== null) {
      if (rule.kind === "assigned-secret" && !isLikelyAssignedSecret(line, sm, rule.re.lastIndex)) continue;
      add(rule.kind, redact(sm[0]), sm[0], sm.index, sm[0].length);
    }
  }

  for (const rule of NETWORK_RULES) {
    if (!ruleCouldMatch(line, rule)) continue;
    const { kind, re } = rule;
    re.lastIndex = 0;
    let nm;
    while ((nm = re.exec(line)) !== null) {
      const hit = nm[0].trim();
      if (kind === "email-address") {
        const domain = hit.split("@")[1] ? hit.split("@")[1].toLowerCase() : "";
        if (isAllowlistedEmailDomain(domain)) continue;
      }
      if (kind === "private-model-flag") {
        const cleanHit = hit.replace(/^[\s"'`([,]+/, "");
        const pair = (line.slice(nm.index).match(/(?:-m|--model)(?:\s+|=)['"]?([^\s'"`\[\]<>]+)/) || [])[1] || "";
        if (/[<>]/.test(pair)) continue;
        if (isLocalModelPath(pair)) continue;
        const segments = pair.split("/").map((s) => s.split("#")[0].toLowerCase());
        if (segments.every((s) => GENERIC_MODEL_SEGMENTS.has(s) || isPlaceholderName(s))) continue;
        add(kind, redact(cleanHit), cleanHit, nm.index, nm[0].length);
        continue;
      }
      if (kind === "private-hostname") {
        const lowerHit = hit.toLowerCase();
        if (lowerHit === LOCAL_CONFIG_HOSTNAME_HIT) {
          const after = line.slice(nm.index + hit.length, nm.index + hit.length + 5).toLowerCase();
          if (after === ".json") continue;
        }
        const base = hit.split(".")[0].toLowerCase();
        if (["env", "config", "settings"].includes(base) || lowerHit === "app.config.local") continue;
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
      add(kind, kind === "email-address" ? hit : redact(hit), hit, nm.index, nm[0].length);
    }
  }

  if (GOOGLE_COM_RE.test(line)) {
    for (const re of [DRIVE_URL_RE, DRIVE_DOCS_RE]) {
      re.lastIndex = 0;
      let dm;
      while ((dm = re.exec(line)) !== null) {
        const url = dm[0];
        const idMatch = url.match(/[A-Za-z0-9_-]{20,}/);
        if (idMatch) add("real-cloud-folder-url", redact(url), url, dm.index, dm[0].length);
      }
    }
  }
  if (line.length >= 28 && (line.includes("0") || line.includes("1")) && DRIVE_BARE_ID_PREFILTER_RE.test(line)) {
    DRIVE_BARE_ID_RE.lastIndex = 0;
    while ((m = DRIVE_BARE_ID_RE.exec(line)) !== null) {
      const candidate = m[0];
      if (/^[0-9a-f]+$/.test(candidate) || /^[0-9A-F]+$/.test(candidate)) continue;
      add("real-cloud-folder-id", redact(candidate), candidate, m.index, m[0].length);
    }
    if (SHA_PREFIX_RE.test(line)) {
      SRI_DRIVE_ID_RE.lastIndex = 0;
      let si;
      while ((si = SRI_DRIVE_ID_RE.exec(line)) !== null) {
        const candidate = si[1];
        if (/^[0-9a-f]+$/.test(candidate) || /^[0-9A-F]+$/.test(candidate)) continue;
        const offset = si[0].lastIndexOf(candidate);
        add("real-cloud-folder-id", redact(candidate), candidate, si.index + offset, candidate.length);
      }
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

  // Integrity hashes are build metadata; only a Drive-ID-like run fully contained
  // inside a valid SRI digest is suppressed. Never drop secrets, paths, or other rules.
  const sriSpans = collectSriHashSpans(line);
  if (sriSpans.length > 0) {
    findings = findings.filter((item) => {
      if (item.kind !== "real-cloud-folder-id") return true;
      const start = item[RAW_INDEX];
      const length = item[RAW_LENGTH];
      if (typeof start !== "number" || start < 0 || !length) return true;
      const end = start + length;
      return !sriSpans.some(([spanStart, spanEnd]) => start >= spanStart && end <= spanEnd);
    });
  }

  if (inlineAllow.matched) return applyInlinePrivacyAllow(findings, inlineAllow);
  return findings;
}

// `privacy-allow` only waives soft findings that precede the trailing comment. The
// comment body itself is never re-scanned (no duplicate hits), tokens after a
// `<!-- privacy-allow -->` block stay reported, and explicit allow tokens must match
// on exact boundaries (so `10.1.2.x` never waives a shorter prefix of it).
function applyInlinePrivacyAllow(findings, inlineAllow) {
  const commentStart = inlineAllow.commentStart;
  const commentEnd = inlineAllow.commentEnd;
  const explicitTokens = collectExplicitAllowTokens(inlineAllow.body);
  const kept = [];
  const waivable = [];
  for (const item of findings) {
    if (HARD_ZERO_TOLERANCE_KINDS.has(item.kind)) {
      kept.push(item);
      continue;
    }
    const start = typeof item[RAW_INDEX] === "number" && item[RAW_INDEX] >= 0 ? item[RAW_INDEX] : 0;
    const end = start + (item[RAW_LENGTH] || 0);
    // Only a finding fully inside the allow comment is a duplicate to drop. Anything
    // that starts inside or overflows past the comment boundary is a real leak.
    if (start >= commentStart && end <= commentEnd) continue;
    if (start >= commentStart || end > commentEnd) {
      kept.push(item);
      continue;
    }
    waivable.push(item);
  }
  if (waivable.length === 0) return kept;
  let waived;
  if (explicitTokens.size > 0) {
    const explicitList = [...explicitTokens];
    waived = new Set(
      waivable.filter((item) => {
        const rawToken = typeof item[RAW_MATCH] === "string" ? item[RAW_MATCH] : String(item.detail || "");
        return explicitList.some((token) => allowTokenMatches(token, rawToken));
      }),
    );
  } else if (waivable.length <= 1) {
    waived = new Set(waivable);
  } else {
    waived = new Set();
  }
  return kept.concat(waivable.filter((item) => !waived.has(item)));
}

export function listTrackedFiles(repoRoot) {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], {
      cwd: repoRoot,
      env: cleanGitEnv(),
      encoding: "buffer",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: GIT_MAX_BUFFER,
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
  const probe = buffer.subarray(0, Math.min(buffer.length, BINARY_PROBE_BYTES));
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
  const scanRe = (re) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(fileText)) !== null) {
      markSpan(m.index, m[0].length);
      if (m[0].length === 0) re.lastIndex++;
    }
  };

  if (fileText.includes(":") && WINDOWS_DRIVE_PREFILTER_RE.test(fileText)) scanRe(WINDOWS_PATH_CANDIDATE_RE);
  if (fileText.includes("/Users/") || fileText.includes("/home/")) scanRe(POSIX_HOME_CANDIDATE_RE);
  for (const rule of SECRET_RULES) {
    if (ruleCouldMatch(fileText, rule)) scanRe(rule.candidateRe);
  }
  for (const rule of NETWORK_RULES) {
    if (ruleCouldMatch(fileText, rule)) scanRe(rule.candidateRe);
  }
  if (GOOGLE_COM_RE.test(fileText)) {
    scanRe(DRIVE_URL_CANDIDATE_RE);
    scanRe(DRIVE_DOCS_CANDIDATE_RE);
  }
  if (fileText.length >= 28 && (fileText.includes("0") || fileText.includes("1")) && DRIVE_BARE_ID_PREFILTER_RE.test(fileText)) {
    scanRe(DRIVE_BARE_ID_CANDIDATE_RE);
    if (SHA_PREFIX_RE.test(fileText)) {
      scanRe(SRI_DRIVE_ID_CANDIDATE_RE);
    }
  }
  for (const pattern of identities) {
    scanRe(getCandidateRegex(pattern.re));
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

function prepareScanContext(repoRoot, { trackedOnly = true, privacyAllow = null, ignorePathRegexes = null, trackedFiles = null, identities = null, allowTokens = null } = {}) {
  const started = Date.now();
  const root = path.resolve(repoRoot);
  const needsConfig = !Array.isArray(privacyAllow) || ignorePathRegexes === null;
  const cfgPath = path.join(root, ".agent-harness.json");
  const loadedCfg = needsConfig && fs.existsSync(cfgPath) ? loadHarnessConfig(root) : null;
  const allowEntries = Array.isArray(privacyAllow)
    ? privacyAllow
    : (loadedCfg
      ? [
        ...(Array.isArray(loadedCfg.privacyAllow) ? loadedCfg.privacyAllow : []),
        ...(loadedCfg.privacy && Array.isArray(loadedCfg.privacy.allowRules) ? loadedCfg.privacy.allowRules : []),
      ]
      : []);
  const ignoreEntries = ignorePathRegexes === null
    ? (loadedCfg && loadedCfg.privacy && Array.isArray(loadedCfg.privacy.ignorePathRegexes) ? loadedCfg.privacy.ignorePathRegexes : [])
    : ignorePathRegexes;
  const compiledAllow = compilePrivacyAllow(allowEntries);
  const compiledIgnore = compileIgnorePathRegexes(ignoreEntries);
  const files = Array.isArray(trackedFiles)
    ? trackedFiles
    : ((trackedOnly ? listTrackedFiles(root) : null) || walkRepoFiles(root));
  const resolvedIdentities = Array.isArray(identities) ? identities : collectIdentityPatterns(root);
  const resolvedAllowTokens = Array.isArray(allowTokens) ? allowTokens : collectPublicAllowTokens(root);
  const allowTokenRes = compileAllowTokenRegexes(resolvedAllowTokens);
  const scanCtx = { identities: resolvedIdentities, allowTokens: resolvedAllowTokens, allowTokenRes };
  return { started, root, compiledAllow, compiledIgnore, files, scanCtx };
}

export function scanTrackedFilesForPrivacy(
  repoRoot,
  { trackedOnly = true, maxFindings = DEFAULT_MAX_FINDINGS, privacyAllow = null, ignorePathRegexes = null, trackedFiles = null, identities = null, allowTokens = null } = {},
) {
  const { started, root, compiledAllow, compiledIgnore, files, scanCtx } = prepareScanContext(repoRoot, {
    trackedOnly,
    privacyAllow,
    ignorePathRegexes,
    trackedFiles,
    identities,
    allowTokens,
  });
  const findings = [];
  let filesScanned = 0;
  let filesSkipped = 0;
  let filesIgnored = 0;
  let allowedCount = 0;

  for (const rel of files) {
    if (findings.length >= maxFindings) break;
    if (isIgnoredPrivacyPath(rel, compiledIgnore)) {
      filesIgnored++;
      continue;
    }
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
    filesIgnored,
    allowedCount,
    findings,
    truncated: findings.length >= maxFindings,
    durationMs: Date.now() - started,
  };
}

function resolveScanConcurrency(value) {
  if (value === undefined || value === null) return DEFAULT_SCAN_CONCURRENCY;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_SCAN_CONCURRENCY;
  return Math.min(Math.floor(parsed), DEFAULT_SCAN_CONCURRENCY);
}

async function scanOneFileForPrivacyAsync(root, rel, scanCtx) {
  const full = path.join(root, rel);
  let stat;
  try {
    stat = await fs.promises.lstat(full);
  } catch {
    return { status: "error" };
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_FILE_BYTES) {
    return { status: "skipped" };
  }
  let buffer;
  try {
    buffer = await fs.promises.readFile(full);
  } catch {
    return { status: "skipped" };
  }
  if (looksBinary(rel, buffer)) {
    return { status: "skipped" };
  }
  const fileHits = scanFileTextForPrivacy(buffer.toString("utf8"), scanCtx);
  return { status: "scanned", fileHits };
}

export async function scanTrackedFilesForPrivacyAsync(
  repoRoot,
  { trackedOnly = true, maxFindings = DEFAULT_MAX_FINDINGS, privacyAllow = null, ignorePathRegexes = null, trackedFiles = null, identities = null, allowTokens = null, concurrency = DEFAULT_SCAN_CONCURRENCY } = {},
) {
  const { started, root, compiledAllow, compiledIgnore, files, scanCtx } = prepareScanContext(repoRoot, {
    trackedOnly,
    privacyAllow,
    ignorePathRegexes,
    trackedFiles,
    identities,
    allowTokens,
  });
  const workerCount = resolveScanConcurrency(concurrency);
  const outcomes = new Array(files.length);
  if (maxFindings > 0 && files.length > 0) {
    let nextIndex = 0;
    const workers = Array.from({ length: Math.min(workerCount, files.length) }, async () => {
      while (true) {
        const idx = nextIndex++;
        if (idx >= files.length) return;
        const rel = files[idx];
        if (isIgnoredPrivacyPath(rel, compiledIgnore)) {
          outcomes[idx] = { status: "ignored" };
          continue;
        }
        outcomes[idx] = await scanOneFileForPrivacyAsync(root, rel, scanCtx);
      }
    });
    await Promise.all(workers);
  }

  const findings = [];
  let filesScanned = 0;
  let filesSkipped = 0;
  let filesIgnored = 0;
  let allowedCount = 0;
  for (let i = 0; i < files.length; i++) {
    if (findings.length >= maxFindings) break;
    const rel = files[i];
    const outcome = outcomes[i];
    if (!outcome || outcome.status === "error") continue;
    if (outcome.status === "ignored") {
      filesIgnored++;
      continue;
    }
    if (outcome.status === "skipped") {
      filesSkipped++;
      continue;
    }
    filesScanned++;
    for (const { line, hit } of outcome.fileHits) {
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
    filesIgnored,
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
    console.log(`Privacy scan: files=${res.filesScanned}, skipped=${res.filesSkipped}, ignored=${res.filesIgnored}, allowed=${res.allowedCount}, findings=${res.findings.length}`);
    for (const f of res.findings) console.log(`  ${f.kind}: ${f.file}:${f.line} (${f.detail})`);
  }
  process.exit(res.findings.length === 0 ? 0 : 1);
}
