#!/usr/bin/env node
// Harness-agnostic pre-commit / pre-gate discipline guard:
// <15 KB operator-words.md, GFM & HTML links/anchors, dynamic path/identity leaks, UTF-8 / HTML-alt / '?' encoding corruption, diff hygiene, and optional CMake gates.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isMainModule, loadHarnessConfig, detectOperatorIdentities, cleanGitEnv } from "./harness-config.mjs";
import { scanTrackedFilesForPrivacy, listTrackedFiles, walkRepoFiles } from "./privacy-scan.mjs";
import { analyzePromptText } from "./record-prompt.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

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
    const openMatch = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (!openMatch) return { fence: null, isDelimiter: false };
    const ch = openMatch[1][0];
    const info = openMatch[2] || "";
    // CommonMark: backtick fence info strings cannot contain backticks (prevents inline ```code``` false positives).
    if (ch === "`" && info.includes("`")) return { fence: null, isDelimiter: false };
    return { fence: { ch, len: openMatch[1].length }, isDelimiter: true };
  }
  const closeMatch = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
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

function collectMarkdownSlugs(mdPath) {
  const slugs = new Set();
  const counts = new Map();
  let fence = null;
  for (const line of fs.readFileSync(mdPath, "utf8").split(/\r?\n/)) {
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

export function detectLineEncodingCorruption(line, { inCode = false } = {}) {
  if (line.includes("\uFFFD")) return "U+FFFD replacement character";
  if (/\u00c3\u00a2\u20ac|\u00e2\u20ac[\u201c\u201d\u2013\u2014\u00a2]/.test(line)) return "UTF-8 mojibake sequence";
  if (/\?{4,}/.test(line)) return "repeated '?' ASCII-pipe box/symbol corruption";
  if (!inCode) {
    if (/alt="[^"]*[<>][^"]*"/i.test(line)) return "raw '<' or '>' inside HTML alt attribute (breaks GitHub HTML rendering)";
    const stripped = line.replace(/`[^`]*`/g, "").replace(/https?:\/\/\S+/g, "");
    if (/\b\d+(?:\.\d+)?\?\d+/.test(stripped)) return "numeric range '?' corruption (mangled en-dash)";
    if (/[A-Za-z0-9)\]] \? [A-Za-z0-9(\[]/.test(stripped)) return "space-flanked ' ? ' corruption (mangled em-dash/arrow)";
  }
  return null;
}

export function auditDocs(repoRoot = REPO_ROOT) {
  const cfg = loadHarnessConfig(repoRoot);
  const mdSet = new Set();
  for (const rootDoc of ["AGENTS.md", "CLAUDE.md", "GEMINI.md", "README.md", "ARCHITECTURE.md", "CHANGELOG.md", "CONTRIBUTING.md", "SECURITY.md"]) {
    const p = path.join(repoRoot, rootDoc);
    if (fs.existsSync(p)) mdSet.add(path.resolve(p));
  }
  function walkDocs(dir) {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "archive" || e.name === "node_modules" || e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walkDocs(full);
      else if (e.isFile() && e.name.endsWith(".md")) mdSet.add(path.resolve(full));
    }
  }
  for (const relDir of cfg.docScanDirs || ["docs"]) walkDocs(path.join(repoRoot, relDir));
  const mdFiles = [...mdSet];

  const anchors = new Map();
  const getSlugsForFile = (resolvedPath) => {
    if (!anchors.has(resolvedPath) && fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile() && resolvedPath.endsWith(".md")) {
      anchors.set(resolvedPath, collectMarkdownSlugs(resolvedPath));
    }
    return anchors.get(resolvedPath);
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
  const identityRegexes = detectOperatorIdentities(repoRoot);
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
    if (!fs.existsSync(resolved)) {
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
    const lines = fs.readFileSync(md, "utf8").split(/\r?\n/);
    let fence = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const stepped = stepFenceState(line, fence);
      fence = stepped.fence;
      const inFence = stepped.isDelimiter || Boolean(fence);
      const encErr = detectLineEncodingCorruption(line, { inCode: inFence });
      if (encErr) encodingIssues.push(`${rel}:${i + 1}: ${encErr}`);
      const lineForIdentity = publicUrlStripRe ? line.replace(publicUrlStripRe, "<public-repo-url>") : line;
      if (identityRegexes.some((re) => { re.lastIndex = 0; return re.test(lineForIdentity); })) {
        leaks.push(`${rel}:${i + 1}: personal-identity leak`);
      }
      if (standingPureDocs.has(rel)) {
        if (standingPathRe.test(line)) leaks.push(`${rel}:${i + 1}: machine-local path leak`);
        if (extraLeakRegexes.some((re) => re.test(line))) leaks.push(`${rel}:${i + 1}: machine/project-specific leak`);
      }
      for (const rule of forbiddenTermRules) {
        if (rule.re.test(line)) {
          forbiddenTerms.push(`${rel}:${i + 1}: forbidden harness term "${rule.term}"`);
        }
      }
      if (inFence) continue;
      const lineWithoutInlineCode = line.replace(/(`+)[^`]*?\1/g, "");
      const mdLinkRe = /\[([^\]]*)\]\(([^)]+)\)/g;
      let m;
      while ((m = mdLinkRe.exec(lineWithoutInlineCode)) !== null) verifyLocalTarget(md, rel, i + 1, m[2]);
      const htmlHrefRe = /<a\b[^>]*\bhref="([^"]+)"/gi;
      while ((m = htmlHrefRe.exec(lineWithoutInlineCode)) !== null) verifyLocalTarget(md, rel, i + 1, m[1]);
    }
  }

  const owPath = path.join(repoRoot, "docs/reference/requirements/operator-words.md");
  const owExists = fs.existsSync(owPath);
  const owSize = owExists ? fs.statSync(owPath).size : 0;
  const maxBytes = cfg.maxOperatorWordsBytes ?? 15360;

  const privacy = scanTrackedFilesForPrivacy(repoRoot, { trackedOnly: true });
  for (const finding of privacy.findings) {
    leaks.push(`${finding.file}:${finding.line}: privacy ${finding.kind} (${finding.detail})`);
  }

  const aiPackets = [];
  const archiveDir = path.join(repoRoot, "docs/reference/requirements/operator-words-archive");
  const scanTargets = [owPath];
  try {
    for (const entry of fs.readdirSync(archiveDir)) {
      if (entry.endsWith(".md")) scanTargets.push(path.join(archiveDir, entry));
    }
  } catch {}
  for (const target of scanTargets) {
    if (!fs.existsSync(target)) continue;
    const rel = path.relative(repoRoot, target).replace(/\\/g, "/");
    const blocks = fs.readFileSync(target, "utf8").split(/^(?=###\s)/m);
    for (const block of blocks) {
      const heading = (block.match(/^###\s+([^\n]+)/) || [])[1] || "(preamble)";
      const verdict = analyzePromptText(block);
      if (verdict.aiPacket) aiPackets.push({ file: rel, entry: heading.slice(0, 80), signals: verdict.signals });
    }
  }

  if (forbiddenTermRules.length > 0) {
    const tracked = listTrackedFiles(repoRoot) || walkRepoFiles(repoRoot);
    for (const rel of tracked) {
      if (rel === ".agent-harness.json" || rel === ".agent-harness.manifest.json") continue;
      for (const rule of forbiddenTermRules) {
        if (rule.re.test(rel)) {
          forbiddenTerms.push(`${rel}:0: forbidden harness path matching "${rule.term}"`);
        }
      }
    }
  }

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
  };
}

export function auditDiff({ repoRoot = REPO_ROOT, staged = false } = {}) {
  const cfg = loadHarnessConfig(repoRoot);
  let rawDiff = "";
  try {
    rawDiff = execFileSync("git", staged ? ["diff", "--cached", "-U0"] : ["diff", "-U0"], {
      cwd: repoRoot,
      env: cleanGitEnv(),
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
  } catch {
    return { files: 0, forbiddenArtifacts: [], uiTokenViolations: [] };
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
  return { files: touchedFiles.size, forbiddenArtifacts, uiTokenViolations };
}

export function runCmakeGates(repoRoot = REPO_ROOT) {
  const cfg = loadHarnessConfig(repoRoot);
  const passed = [];
  for (const entry of cfg.cmakeGateScripts || []) {
    const args = entry.withSourceDir ? [`-DSOURCE_DIR=${repoRoot}`, "-P", entry.script] : ["-P", entry.script];
    execFileSync("cmake", args, { cwd: repoRoot, encoding: "utf8", stdio: "pipe" });
    passed.push(entry.script);
  }
  return passed;
}

if (isMainModule(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    let staged = false;
    let strict = false;
    let withCmake = false;
    let repoRoot = REPO_ROOT;

    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "--staged") staged = true;
      else if (a === "--strict-diff") strict = true;
      else if (a === "--cmake") withCmake = true;
      else if (a === "--repo") {
        const raw = args[++i];
        if (!raw || raw.startsWith("-")) throw new Error("Missing value for --repo.");
        repoRoot = path.resolve(raw);
      } else if (a === "-h" || a === "--help") {
        console.log("Usage: node scripts/agent/audit-guard.mjs [--repo <dir>] [--staged] [--strict-diff] [--cmake]");
        process.exit(0);
      } else {
        throw new Error(`Unknown option "${a}". Run with --help for usage.`);
      }
    }

    const docRes = auditDocs(repoRoot);
    const diffRes = auditDiff({ repoRoot, staged });
    console.log(
      `Docs audit: files=${docRes.docsCount}, operator-words.md=${docRes.owSize} B (<15KB=${docRes.owUnder15KB}), broken=${docRes.brokenLinks.length}, leaks=${docRes.leaks.length}, encoding=${docRes.encodingIssues.length}, forbiddenTerms=${docRes.forbiddenTerms.length}, privacyFiles=${docRes.privacy.filesScanned}, aiPackets=${docRes.aiPackets.length}`,
    );
    for (const b of docRes.brokenLinks) console.log(`  BROKEN_LINK: ${b}`);
    for (const l of docRes.leaks) console.log(`  LEAK: ${l}`);
    for (const e of docRes.encodingIssues) console.log(`  ENCODING_CORRUPTION: ${e}`);
    for (const ft of docRes.forbiddenTerms) console.log(`  FORBIDDEN_HARNESS_TERM: ${ft}`);
    for (const ap of docRes.aiPackets) console.log(`  AI_PACKET: ${ap.file} (${ap.entry}): ${(ap.signals || []).join(", ")}`);
    console.log(`Diff audit (${staged ? "staged" : "working-tree"}): files=${diffRes.files}, forbidden=${diffRes.forbiddenArtifacts.length}, uiTokens=${diffRes.uiTokenViolations.length}`);
    for (const f of diffRes.forbiddenArtifacts) console.log(`  FORBIDDEN_ARTIFACT: ${f}`);
    for (const u of diffRes.uiTokenViolations) console.log(`  UI_TOKEN_VIOLATION: ${u}`);
    if (withCmake) {
      const cmakePassed = runCmakeGates(repoRoot);
      console.log(`CMake script gates passed (${cmakePassed.length}): ${cmakePassed.join(", ")}`);
    }
    let failed =
      !docRes.owUnder15KB ||
      docRes.brokenLinks.length > 0 ||
      docRes.leaks.length > 0 ||
      docRes.encodingIssues.length > 0 ||
      docRes.forbiddenTerms.length > 0 ||
      docRes.aiPackets.length > 0 ||
      diffRes.forbiddenArtifacts.length > 0;
    if (strict && diffRes.uiTokenViolations.length > 0) failed = true;
    process.exit(failed ? 1 : 0);
  } catch (err) {
    console.error(`Error: ${err && err.message ? err.message : String(err)}`);
    process.exit(1);
  }
}
