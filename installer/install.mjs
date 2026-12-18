import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auditDocs } from "../harness/tools/audit-guard.mjs";
import { collectHealth } from "../harness/tools/inbox-watchdog.mjs";
import { redactValue } from "../harness/tools/overwatch.mjs";
import {
  TOOL_FILES,
  T3_CORE_TOOL_FILES,
  COCKPITS,
  MANIFEST_FILENAME,
  MANIFEST_SCHEMA_VERSION,
  resolveToolFilesForCockpit,
  loadHarnessConfig,
  validateHarnessConfig,
  cleanGitEnv,
  DEFAULT_HARNESS_CONFIG,
  normalizeLf,
  sha256Text,
  sha256File,
  inspectManagedBlock,
  extractManagedBlock,
  reconcileManagedBlock,
  readToolManifest,
  verifyManifestFiles,
  HarnessConfigError,
} from "../harness/tools/harness-config.mjs";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./version.mjs";
import { writeFileAtomicSync, detectGitLockFiles, validateSafeRelativePath } from "../harness/tools/fs-git-safety.mjs";

export {
  PACKAGE_NAME,
  PACKAGE_VERSION,
  TOOL_FILES,
  T3_CORE_TOOL_FILES,
  COCKPITS,
  MANIFEST_FILENAME,
};
export const BACKUP_RELATIVE = ".temp/agent-overwatch-backups";
export const VALID_HARNESSES = new Set(["t3", "opencode", "antigravity", "claude-code", "kilo", "codex", "generic", "all"]);

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HARNESS_ROOT = path.join(PKG_ROOT, "harness");

export class GitSafetyError extends Error {
  constructor(code, message, { safety = null, exitCode = 2 } = {}) {
    super(message);
    this.name = "GitSafetyError";
    this.code = code;
    this.safety = safety;
    this.exitCode = exitCode;
  }
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function createBackupDir(targetRoot) {
  const parent = path.join(targetRoot, BACKUP_RELATIVE);
  const base = stamp();
  let candidate = path.join(parent, base);
  let idx = 2;
  while (fs.existsSync(candidate)) candidate = path.join(parent, `${base}-${idx++}`);
  return candidate;
}

function toPosixRel(targetRoot, fullPath) {
  return path.relative(targetRoot, fullPath).replace(/\\/g, "/");
}

function normRel(relPath) {
  return String(relPath || "").replace(/\\/g, "/").replace(/^\.\//, "");
}

function pathKey(relPath) {
  const norm = normRel(relPath);
  return process.platform === "win32" ? norm.toLowerCase() : norm;
}

function assertNoSymlinkTarget(targetPath) {
  try {
    const st = fs.lstatSync(targetPath);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing to overwrite symbolic link destination: ${targetPath}`);
    }
    return true;
  } catch (err) {
    if (err && err.code === "ENOENT") return false;
    throw err;
  }
}

function isRelativeEscape(rel) {
  return rel === ".." || rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || path.isAbsolute(rel);
}

function assertNoSymlinkAncestors(targetRoot, fullPath) {
  const root = path.resolve(targetRoot);
  const resolved = path.resolve(fullPath);
  const rel = path.relative(root, resolved);
  if (isRelativeEscape(rel)) {
    throw new Error(`Refusing to write outside target repository: ${fullPath}`);
  }
  assertNoSymlinkTarget(root);
  if (!rel) return;
  const parts = rel.split(path.sep).filter(Boolean);
  let cur = root;
  for (const part of parts) {
    cur = path.join(cur, part);
    assertNoSymlinkTarget(cur);
  }
}

function assertNoSymlinkRegularFile(targetRoot, dst) {
  assertNoSymlinkAncestors(targetRoot, dst);
  try {
    const st = fs.lstatSync(dst);
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing to overwrite symbolic link destination: ${dst}`);
    }
    if (!st.isFile()) {
      throw new HarnessConfigError(
        "INVALID_TARGET_FILE",
        `Expected a regular file at "${toPosixRel(targetRoot, dst)}", found a non-file entry (directory or special file).`,
      );
    }
    return true;
  } catch (err) {
    if (err && err.code === "ENOENT") return false;
    throw err;
  }
}

function isRegularRepoFile(repoRoot, fullPath) {
  try {
    const st = fs.lstatSync(fullPath);
    if (st.isSymbolicLink() || !st.isFile()) return false;
    const rootReal = fs.realpathSync(repoRoot);
    const fullReal = fs.realpathSync(fullPath);
    const normRoot = process.platform === "win32" ? rootReal.toLowerCase() : rootReal;
    const normFull = process.platform === "win32" ? fullReal.toLowerCase() : fullReal;
    const rel = path.relative(normRoot, normFull);
    return rel !== "" && !isRelativeEscape(rel);
  } catch {
    return false;
  }
}

function isOverwatchPackageRepo(repoRoot) {
  try {
    const pkgPath = path.join(repoRoot, "package.json");
    if (!fs.existsSync(pkgPath)) return false;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8").replace(/^\uFEFF/, ""));
    return pkg && pkg.name === "agent-overwatch" && fs.existsSync(path.join(repoRoot, "harness", "tools", "overwatch.mjs"));
  } catch {
    return false;
  }
}

function writeTextAtomic(targetRoot, dst, content, { preserveEol = false } = {}) {
  assertNoSymlinkAncestors(targetRoot, dst);
  const relToRoot = path.relative(path.resolve(targetRoot), path.resolve(dst)).replace(/\\/g, "/");
  if (relToRoot && relToRoot !== ".") {
    const verdict = validateSafeRelativePath(relToRoot);
    if (!verdict.ok) {
      throw new HarnessConfigError("UNSAFE_PATH", `Refusing to write unsafe repository path "${relToRoot}" (${verdict.reason}).`);
    }
  }
  let finalText;
  if (preserveEol) {
    finalText = String(content || "");
  } else {
    const normalized = normalizeLf(content);
    finalText = normalized.length === 0 ? "" : (normalized.endsWith("\n") ? normalized : `${normalized}\n`);
  }
  writeFileAtomicSync(dst, finalText, { encoding: "utf8" });
}

function backupFile(targetRoot, dst, backupRoot, backedUp) {
  if (!backupRoot || !fs.existsSync(dst)) return;
  const rel = path.relative(targetRoot, dst);
  const bDst = path.join(backupRoot, rel);
  assertNoSymlinkAncestors(targetRoot, bDst);
  fs.mkdirSync(path.dirname(bDst), { recursive: true });
  fs.copyFileSync(dst, bDst);
  backedUp.push(toPosixRel(targetRoot, bDst));
}

const GIT_STATUS_MAX_BUFFER = 32 * 1024 * 1024;

function runGitDetailed(args, cwd, { encoding = "utf8", maxBuffer = GIT_STATUS_MAX_BUFFER } = {}) {
  try {
    const stdout = execFileSync("git", args, {
      cwd,
      env: cleanGitEnv(),
      encoding,
      maxBuffer,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    return { ok: true, stdout, error: null };
  } catch (err) {
    return { ok: false, stdout: null, error: err };
  }
}

function runGitSafe(args, cwd) {
  const res = runGitDetailed(args, cwd);
  return res.ok ? res.stdout : null;
}

function findNearestExistingDir(targetRoot) {
  let cur = path.resolve(targetRoot);
  while (true) {
    try {
      const st = fs.statSync(cur);
      if (st.isDirectory()) return cur;
    } catch {}
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

function resolveGitLockCandidates(targetRoot, probeDir) {
  const candidates = new Set();
  const dotGit = path.join(targetRoot, ".git");
  candidates.add(path.join(dotGit, "index.lock"));
  try {
    const st = fs.lstatSync(dotGit);
    if (st.isFile()) {
      const content = fs.readFileSync(dotGit, "utf8");
      const m = content.match(/^gitdir:\s*(.+)$/im);
      if (m && m[1]) {
        candidates.add(path.resolve(targetRoot, m[1].trim(), "index.lock"));
      }
    }
  } catch {}
  if (probeDir) {
    const gitDir = runGitSafe(["rev-parse", "--git-dir"], probeDir);
    if (gitDir && gitDir.trim()) {
      const resolvedGitDir = path.resolve(probeDir, gitDir.trim());
      candidates.add(path.join(resolvedGitDir, "index.lock"));
      candidates.add(path.join(resolvedGitDir, "config.lock"));
    }
    const commonDir = runGitSafe(["rev-parse", "--git-common-dir"], probeDir);
    if (commonDir && commonDir.trim()) {
      const resolvedCommonDir = path.resolve(probeDir, commonDir.trim());
      candidates.add(path.join(resolvedCommonDir, "index.lock"));
      candidates.add(path.join(resolvedCommonDir, "config.lock"));
    }
    const lockScan = detectGitLockFiles(probeDir, { _isGitProcessRunning: () => false });
    if (lockScan.ok) {
      for (const lockEntry of lockScan.locks) {
        if (lockEntry && lockEntry.path) candidates.add(lockEntry.path);
      }
    }
  }
  return [...candidates];
}

function translateGitTopLevelPath(gitRelPath, targetPrefix, topLevelDir, dirtyFiles, dirtyDirPrefixes) {
  const cleanTop = String(gitRelPath || "").replace(/\\/g, "/").replace(/^\.\//, "");
  if (!cleanTop) return;
  const endsWithSlash = cleanTop.endsWith("/");
  const cleanNoSlash = endsWithSlash ? cleanTop.replace(/\/+$/, "") : cleanTop;
  let isDirEntry = endsWithSlash;
  if (!isDirEntry && topLevelDir) {
    try {
      const fullOnDisk = path.join(topLevelDir, cleanNoSlash);
      const st = fs.lstatSync(fullOnDisk);
      if (st.isDirectory()) isDirEntry = true;
    } catch {}
  }

  let relToTarget = null;
  if (!targetPrefix) {
    relToTarget = cleanNoSlash;
  } else {
    const topKey = pathKey(cleanNoSlash);
    const prefNoSlash = targetPrefix.replace(/\/+$/, "");
    const prefKey = pathKey(prefNoSlash);
    const prefSlashKey = `${prefKey}/`;
    if (isDirEntry && (prefKey === topKey || prefSlashKey.startsWith(`${topKey}/`))) {
      // An untracked/dirty directory ancestor covers the entire targetRoot subtree.
      dirtyDirPrefixes.add("");
      return;
    }
    if (topKey === prefKey) {
      if (isDirEntry) dirtyDirPrefixes.add("");
      return;
    }
    if (!topKey.startsWith(prefSlashKey)) return;
    relToTarget = cleanNoSlash.slice(prefNoSlash.length + 1);
  }
  if (!relToTarget) return;
  if (isDirEntry) {
    dirtyDirPrefixes.add(pathKey(relToTarget));
  } else {
    dirtyFiles.set(pathKey(relToTarget), relToTarget);
  }
}

export function checkGitSafety(targetDir, plannedWritePaths = [], { force = false } = {}) {
  const targetRoot = path.resolve(targetDir);
  const probeDir = findNearestExistingDir(targetRoot);
  let indexLock = null;
  for (const candidate of resolveGitLockCandidates(targetRoot, probeDir)) {
    try {
      if (fs.existsSync(candidate)) {
        indexLock = candidate;
        break;
      }
    } catch {}
  }

  const branchOut = probeDir ? runGitSafe(["rev-parse", "--is-inside-work-tree"], probeDir) : null;
  const isGitRepo = Boolean(branchOut && branchOut.trim() === "true");
  const dirtyFiles = new Map();
  const dirtyDirPrefixes = new Set();
  let gitStatusError = null;

  if (isGitRepo && probeDir) {
    const topLevelRaw = runGitSafe(["rev-parse", "--show-toplevel"], probeDir);
    const topLevelDir = topLevelRaw ? path.resolve(topLevelRaw.trim()) : null;
    let targetPrefix = "";
    const prefixRaw = runGitSafe(["rev-parse", "--show-prefix"], probeDir);
    if (typeof prefixRaw === "string") {
      targetPrefix = prefixRaw.replace(/\r?\n/g, "").replace(/\\/g, "/");
    }
    if (probeDir !== targetRoot) {
      const extraRel = path.relative(probeDir, targetRoot).replace(/\\/g, "/");
      if (extraRel && !isRelativeEscape(extraRel)) {
        targetPrefix = `${targetPrefix}${extraRel.replace(/^\/+|\/+$/g, "")}/`;
      }
    }

    const statusRes = runGitDetailed(["status", "--porcelain=v1", "-z", "--untracked-files=all"], probeDir, {
      encoding: "buffer",
      maxBuffer: GIT_STATUS_MAX_BUFFER,
    });
    if (!statusRes.ok) {
      gitStatusError = statusRes.error && statusRes.error.message
        ? statusRes.error.message
        : "git status failed";
    } else {
      const tokens = statusRes.stdout.toString("utf8").split("\u0000");
      for (let i = 0; i < tokens.length; i++) {
        const rec = tokens[i];
        if (!rec || rec.length < 4) continue;
        const x = rec[0];
        const y = rec[1];
        const firstPath = rec.slice(3);
        translateGitTopLevelPath(firstPath, targetPrefix, topLevelDir, dirtyFiles, dirtyDirPrefixes);
        if (x === "R" || x === "C" || y === "R" || y === "C") {
          const origPath = tokens[++i];
          if (origPath) {
            translateGitTopLevelPath(origPath, targetPrefix, topLevelDir, dirtyFiles, dirtyDirPrefixes);
          }
        }
      }
    }
  }

  const overlappingDirtyFiles = [];
  const seenOverlap = new Set();
  for (const planned of plannedWritePaths || []) {
    const clean = normRel(planned);
    const key = pathKey(clean);
    let overlaps = dirtyFiles.has(key);
    if (!overlaps && dirtyDirPrefixes.size > 0) {
      for (const dirKey of dirtyDirPrefixes) {
        if (dirKey === "" || key === dirKey || key.startsWith(`${dirKey}/`)) {
          overlaps = true;
          break;
        }
      }
    }
    if (overlaps && !seenOverlap.has(key)) {
      seenOverlap.add(key);
      overlappingDirtyFiles.push(clean);
    }
  }
  overlappingDirtyFiles.sort();

  const reasons = [];
  if (indexLock) {
    reasons.push(
      `Active or stale git lock detected at "${indexLock}". Wait for any running git process to finish (or verify no git process is active before removing it), or pass --force to override.`,
    );
  }
  if (gitStatusError) {
    reasons.push(
      `Failed to inspect git working tree status (${gitStatusError}). Resolve the git repository error or pass --force to override.`,
    );
  }
  if (overlappingDirtyFiles.length > 0) {
    reasons.push(
      `Uncommitted changes overlap ${overlappingDirtyFiles.length} target file(s): ${overlappingDirtyFiles.join(", ")}. Commit or stash them first, or pass --force to override.`,
    );
  }

  const ok = !indexLock && !gitStatusError && overlappingDirtyFiles.length === 0;
  return {
    isGitRepo,
    ok,
    indexLock,
    gitStatusError,
    overlappingDirtyFiles,
    bypassedWithForce: Boolean(force && !ok),
    reasons,
  };
}

export function assertGitSafety(targetDir, plannedWritePaths = [], { force = false } = {}) {
  const safety = checkGitSafety(targetDir, plannedWritePaths, { force });
  if (!safety.ok && !force) {
    const code = safety.indexLock
      ? "GIT_INDEX_LOCK"
      : (safety.gitStatusError ? "GIT_STATUS_ERROR" : "GIT_DIRTY_OVERLAP");
    throw new GitSafetyError(code, safety.reasons.join(" "), { safety, exitCode: 2 });
  }
  return safety;
}

function resolveCockpit(cockpit, harness, existingCfg = null, existingManifest = null) {
  if (cockpit !== undefined && cockpit !== null) {
    if (!COCKPITS.has(cockpit)) {
      throw new Error(`Unsupported --cockpit "${cockpit}". Expected one of: ${[...COCKPITS].join(", ")}`);
    }
    return cockpit;
  }
  if (harness !== undefined && harness !== null) {
    if (!VALID_HARNESSES.has(harness)) {
      throw new Error(`Unsupported --harness "${harness}". Expected one of: ${[...VALID_HARNESSES].join(", ")}`);
    }
    return harness;
  }
  if (existingCfg && typeof existingCfg.cockpit === "string" && COCKPITS.has(existingCfg.cockpit)) {
    return existingCfg.cockpit;
  }
  if (existingManifest && typeof existingManifest.cockpit === "string" && COCKPITS.has(existingManifest.cockpit)) {
    return existingManifest.cockpit;
  }
  return "t3";
}

function resolveHarnessRoot(sourceDir = null) {
  if (!sourceDir) return HARNESS_ROOT;
  const candidate = path.join(path.resolve(sourceDir), "harness");
  if (!fs.existsSync(candidate)) {
    throw new Error(`Invalid --source "${sourceDir}": missing harness/ directory.`);
  }
  return candidate;
}

function readTemplateText(relFromTemplates, harnessRoot = HARNESS_ROOT) {
  return normalizeLf(fs.readFileSync(path.join(harnessRoot, "templates", relFromTemplates), "utf8"));
}

function renderAgentsTemplate(cockpit, harnessRoot = HARNESS_ROOT) {
  const fileName = cockpit === "t3" ? "AGENTS.t3.md" : "AGENTS.md";
  return readTemplateText(fileName, harnessRoot).replace(
    /<!--\s*overwatch:managed:start(?:\s+version="[^"]*")?\s*-->/,
    `<!-- overwatch:managed:start version="${PACKAGE_VERSION}" -->`,
  );
}

function buildConfigObject({ cockpit, harnessRoot = HARNESS_ROOT }) {
  const base = JSON.parse(readTemplateText(".agent-harness.example.json", harnessRoot));
  base.cockpit = cockpit;
  // Deliberate opt-in/default-false switch values stay implicit defaults in fresh scaffolds so
  // auditDefaultOnWiring() flags only parked explicit false keys, never generated scaffolds.
  delete base.diataxisEnforce;
  delete base.swarmEnabled;
  if (cockpit === "t3") {
    base.t3 = { mode: "mcp" };
  } else if (cockpit === "all") {
    base.t3 = { mode: "auto" };
  } else {
    base.t3 = { mode: "disabled" };
  }
  return base;
}

function defaultT3ModeForCockpit(cockpit) {
  if (cockpit === "t3") return "mcp";
  if (cockpit === "all") return "auto";
  return "disabled";
}

function mergeConfigSectionForValidation(parsed, defaults, key) {
  const has = Object.prototype.hasOwnProperty.call(parsed, key);
  if (!has) return structuredClone(defaults[key]);
  const value = parsed[key];
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...structuredClone(defaults[key]), ...structuredClone(value) };
  }
  return value;
}

function buildMergedConfigForValidation(parsed, defaults) {
  return {
    ...structuredClone(defaults),
    ...structuredClone(parsed),
    t3: mergeConfigSectionForValidation(parsed, defaults, "t3"),
    hardcodeAudit: mergeConfigSectionForValidation(parsed, defaults, "hardcodeAudit"),
    requirementBlockAudit: mergeConfigSectionForValidation(parsed, defaults, "requirementBlockAudit"),
    privacy: mergeConfigSectionForValidation(parsed, defaults, "privacy"),
    audit: mergeConfigSectionForValidation(parsed, defaults, "audit"),
    requirements: mergeConfigSectionForValidation(parsed, defaults, "requirements"),
    drive: mergeConfigSectionForValidation(parsed, defaults, "drive"),
    runtimeProof: mergeConfigSectionForValidation(parsed, defaults, "runtimeProof"),
  };
}

function mergeConfigNonDestructively(existingRaw, { cockpit, explicitCockpit = false }) {
  let parsed;
  try {
    parsed = JSON.parse(String(existingRaw || "").replace(/^\uFEFF/, ""));
  } catch (err) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `Existing .agent-harness.json is invalid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new HarnessConfigError("INVALID_HARNESS_CONFIG", "Existing .agent-harness.json must be a JSON object.");
  }
  const next = { ...parsed };
  let changed = false;
  if (explicitCockpit && next.cockpit !== cockpit) {
    next.cockpit = cockpit;
    changed = true;
  } else if (!Object.prototype.hasOwnProperty.call(next, "cockpit")) {
    next.cockpit = cockpit;
    changed = true;
  }
  if (!Object.prototype.hasOwnProperty.call(next, "t3")) {
    next.t3 = { mode: defaultT3ModeForCockpit(next.cockpit) };
    changed = true;
  } else if (next.t3 && typeof next.t3 === "object" && !Array.isArray(next.t3) && !Object.prototype.hasOwnProperty.call(next.t3, "mode")) {
    next.t3 = { ...next.t3, mode: defaultT3ModeForCockpit(next.cockpit) };
    changed = true;
  }
  if (!Object.prototype.hasOwnProperty.call(next, "verifyHooks")) {
    next.verifyHooks = [];
    changed = true;
  }
  if (!Object.prototype.hasOwnProperty.call(next, "privacyAllow")) {
    next.privacyAllow = [];
    changed = true;
  }
  if (!Object.prototype.hasOwnProperty.call(next, "forbiddenHarnessTerms")) {
    next.forbiddenHarnessTerms = [];
    changed = true;
  }
  // Fail closed if merged config violates schema invariants (deep-merging nested objects just like loadHarnessConfig).
  const defaults = structuredClone(DEFAULT_HARNESS_CONFIG);
  validateHarnessConfig(buildMergedConfigForValidation(next, defaults));
  return { changed, content: `${JSON.stringify(next, null, 2)}\n`, config: next };
}

function computeGitignoreContent(existing, { includeInbox = false } = {}) {
  const text = normalizeLf(existing || "");
  const additions = [];
  if (!text.includes(".agent-harness.local.json")) additions.push(".agent-harness.local.json");
  if (!text.includes(".cache/")) additions.push(".cache/");
  if (!text.includes(".temp/")) additions.push(".temp/");
  if (includeInbox) {
    if (!text.includes("/_handoff/*")) {
      additions.push(
        "/_handoff/*",
        "!/_handoff/inbox/",
        "/_handoff/inbox/*",
        "!/_handoff/inbox/.gitkeep",
        "!/_handoff/inbox/_staging/",
        "/_handoff/inbox/_staging/*",
        "!/_handoff/inbox/_staging/.gitkeep",
        "!/_handoff/archive/",
        "/_handoff/archive/*",
        "!/_handoff/archive/.gitkeep",
      );
    }
  } else if (!text.includes("/_handoff/*") && !text.includes("_handoff/")) {
    additions.push(
      "/_handoff/*",
      "!/_handoff/.gitkeep",
    );
  }
  if (additions.length === 0) return { changed: false, content: text };
  const trimmed = text.trimEnd();
  const next = `${trimmed}${trimmed ? "\n\n" : ""}# Agent Overwatch runtime & handoff state\n${additions.join("\n")}\n`;
  return { changed: true, content: next };
}

function adapterCopiesForCockpit(cockpit, harnessRoot = HARNESS_ROOT) {
  const adpRoot = path.join(harnessRoot, "adapters");
  const list = [];
  if (cockpit === "opencode" || cockpit === "all") {
    list.push(
      [path.join(adpRoot, "opencode", "opencode.json"), ".opencode/opencode.json"],
      [path.join(adpRoot, "opencode", "agents", "explorer.md"), ".opencode/agents/explorer.md"],
      [path.join(adpRoot, "opencode", "agents", "implementer.md"), ".opencode/agents/implementer.md"],
      [path.join(adpRoot, "opencode", "agents", "verifier.md"), ".opencode/agents/verifier.md"],
    );
  }
  if (cockpit === "antigravity" || cockpit === "all") {
    list.push(
      [path.join(adpRoot, "antigravity", "antigravity-goal-bootstrap.md"), ".agents/antigravity-goal-bootstrap.md"],
      [path.join(adpRoot, "antigravity", "antigravity-self-rotate.ps1"), ".agents/antigravity-self-rotate.ps1"],
      [path.join(adpRoot, "antigravity", "antigravity-self-rotate.sh"), ".agents/antigravity-self-rotate.sh"],
    );
  }
  if (cockpit === "claude-code" || cockpit === "all") {
    list.push(
      [path.join(adpRoot, "claude-code", "CLAUDE.md"), "CLAUDE.md"],
      [path.join(adpRoot, "claude-code", "agents", "explorer.md"), ".claude/agents/explorer.md"],
      [path.join(adpRoot, "claude-code", "agents", "implementer.md"), ".claude/agents/implementer.md"],
      [path.join(adpRoot, "claude-code", "agents", "verifier.md"), ".claude/agents/verifier.md"],
    );
  }
  if (cockpit === "kilo" || cockpit === "all") {
    list.push(
      [path.join(adpRoot, "kilo", "agent", "explorer.md"), ".kilo/agent/explorer.md"],
      [path.join(adpRoot, "kilo", "agent", "implementer.md"), ".kilo/agent/implementer.md"],
      [path.join(adpRoot, "kilo", "agent", "verifier.md"), ".kilo/agent/verifier.md"],
    );
  }
  return list;
}

function listCustomAgentScripts(targetRoot, coreToolSet) {
  const dir = path.join(targetRoot, "scripts", "agent");
  if (!fs.existsSync(dir)) return [];
  const custom = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (!coreToolSet.has(entry.name)) {
      custom.push(`scripts/agent/${entry.name}`);
    }
  }
  custom.sort();
  return custom;
}

function detectBrownfieldAssets(targetRoot, coreToolSet) {
  const agentsPath = path.join(targetRoot, "AGENTS.md");
  const agentsPresent = fs.existsSync(agentsPath);
  const agentsBlock = agentsPresent ? inspectManagedBlockSafe(agentsPath) : null;
  const cfgPath = path.join(targetRoot, ".agent-harness.json");
  const docsDir = path.join(targetRoot, "docs");
  const existingDocs = [
    "docs/progress/GOAL.md",
    "docs/progress/TODO.md",
    "docs/reference/requirements/operator-words.md",
    "docs/reference/requirements/README.md",
  ].filter((rel) => fs.existsSync(path.join(targetRoot, rel)));
  const agentDir = path.join(targetRoot, "scripts", "agent");
  const existingCoreScripts = [];
  if (fs.existsSync(agentDir)) {
    for (const entry of fs.readdirSync(agentDir, { withFileTypes: true })) {
      if (entry.isFile() && coreToolSet.has(entry.name)) {
        existingCoreScripts.push(`scripts/agent/${entry.name}`);
      }
    }
  }
  existingCoreScripts.sort();
  const customScripts = listCustomAgentScripts(targetRoot, coreToolSet);
  return {
    agentsMd: {
      present: agentsPresent,
      hasManagedBlock: Boolean(agentsBlock && agentsBlock.hasStart && agentsBlock.hasEnd && !agentsBlock.malformed),
      version: agentsBlock ? agentsBlock.version : null,
      malformed: Boolean(agentsBlock && agentsBlock.malformed),
    },
    configPresent: fs.existsSync(cfgPath),
    manifestPresent: fs.existsSync(path.join(targetRoot, MANIFEST_FILENAME)),
    docsDirPresent: fs.existsSync(docsDir),
    existingDocs,
    existingCoreScripts,
    customScripts,
    agentScriptsTestPresent: fs.existsSync(path.join(targetRoot, "tests", "agentScripts.test.mjs")),
  };
}

function inspectManagedBlockSafe(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return inspectManagedBlock(raw);
  } catch {
    return null;
  }
}

function buildManifestPayload({ cockpit, toolFiles, targetRoot, existingManifest, protectedSet, stagedToolHashes }) {
  const files = {};
  const sortedTools = [...toolFiles].sort();
  for (const name of sortedTools) {
    const rel = `scripts/agent/${name}`;
    if (protectedSet.has(rel)) {
      const prev = existingManifest && existingManifest.files && existingManifest.files[rel];
      if (prev && typeof prev.sha256 === "string") {
        files[rel] = { sha256: prev.sha256, role: prev.role || "core-tool" };
      }
      continue;
    }
    const sha256 = stagedToolHashes.get(rel) || sha256File(path.join(targetRoot, rel));
    files[rel] = { sha256, role: "core-tool" };
  }
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    package: PACKAGE_NAME,
    version: PACKAGE_VERSION,
    cockpit,
    algorithm: "sha256",
    hashNormalization: "lf",
    managedAgentsVersion: PACKAGE_VERSION,
    files,
  };
}

function executeLifecyclePlan({
  mode,
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  withDocs = true,
  withTests = true,
  includeLegacy = false, // default-on-allow: legacy non-T3 tools require explicit --include-legacy opt-in
  dryRun = false,
  force = false,
  sourceDir = null,
}) {
  const harnessRoot = resolveHarnessRoot(sourceDir);
  const targetRoot = path.resolve(targetDir);
  assertNoSymlinkTarget(targetRoot);

  const manifestState = fs.existsSync(targetRoot) ? readToolManifest(targetRoot) : { present: false, valid: true, manifest: null };
  if (manifestState.present && !manifestState.valid && !force) {
    throw new HarnessConfigError("INVALID_MANIFEST", `Invalid ${MANIFEST_FILENAME}: ${manifestState.error}`);
  }
  const existingManifest = manifestState.manifest;

  let existingRawCfg = null;
  let existingParsedCfg = null;
  let existingCfgCorrupt = false;
  const cfgPath = path.join(targetRoot, ".agent-harness.json");
  if (assertNoSymlinkRegularFile(targetRoot, cfgPath)) {
    existingRawCfg = fs.readFileSync(cfgPath, "utf8");
    try {
      const parsed = JSON.parse(existingRawCfg.replace(/^\uFEFF/, ""));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Root JSON value must be an object.");
      }
      const defaults = structuredClone(DEFAULT_HARNESS_CONFIG);
      validateHarnessConfig(buildMergedConfigForValidation(parsed, defaults));
      existingParsedCfg = parsed;
    } catch (err) {
      if (!force) {
        if (err && err.name === "HarnessConfigError") throw err;
        throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `Invalid JSON in ${cfgPath}: ${err.message}`);
      }
      existingCfgCorrupt = true;
      existingParsedCfg = null;
    }
  }

  const explicitCockpit = (cockpit !== null && cockpit !== undefined) || (harness !== null && harness !== undefined);
  const effectiveCockpit = resolveCockpit(cockpit, harness, existingParsedCfg, existingManifest);
  const coreToolFiles = resolveToolFilesForCockpit(effectiveCockpit, { includeLegacy });
  const coreToolSet = new Set(coreToolFiles);
  const detected = fs.existsSync(targetRoot) ? detectBrownfieldAssets(targetRoot, coreToolSet) : {
    agentsMd: { present: false, hasManagedBlock: false, version: null, malformed: false },
    configPresent: false,
    manifestPresent: false,
    docsDirPresent: false,
    existingDocs: [],
    existingCoreScripts: [],
    customScripts: [],
    agentScriptsTestPresent: false,
  };

  const actions = [];
  const conflicts = [];
  const writes = [];
  const stagedToolHashes = new Map();
  const protectedSet = new Set();

  const recordAction = (rel, action, detail = "") => {
    actions.push({ path: rel, action, detail });
  };

  // 1. Plan core scripts/agent/*.mjs with SHA-256 manifest protection.
  const toolsSrc = path.join(harnessRoot, "tools");
  for (const name of coreToolFiles) {
    const rel = `scripts/agent/${name}`;
    const src = path.join(toolsSrc, name);
    const dst = path.join(targetRoot, "scripts", "agent", name);
    const srcContent = normalizeLf(fs.readFileSync(src, "utf8"));
    const srcHash = sha256Text(srcContent);
    const exists = assertNoSymlinkRegularFile(targetRoot, dst);
    if (!exists) {
      writes.push({ rel, dst, content: srcContent, backup: false, kind: "create" });
      stagedToolHashes.set(rel, srcHash);
      recordAction(rel, "create", "core tool");
      continue;
    }
    const curHash = sha256File(dst);
    if (curHash === srcHash) {
      stagedToolHashes.set(rel, curHash);
      recordAction(rel, "unchanged", "matches current version");
      continue;
    }
    const recordedEntry = existingManifest && existingManifest.files && existingManifest.files[rel];
    const recordedHash = recordedEntry && typeof recordedEntry.sha256 === "string" ? recordedEntry.sha256 : null;
    const isCleanManifestMatch = Boolean(recordedHash && curHash.toLowerCase() === recordedHash.toLowerCase());
    if (isCleanManifestMatch) {
      writes.push({ rel, dst, content: srcContent, backup: false, kind: "update" });
      stagedToolHashes.set(rel, srcHash);
      recordAction(rel, "update", "unmodified core tool");
    } else if (force) {
      writes.push({ rel, dst, content: srcContent, backup: true, kind: "overwrite" });
      stagedToolHashes.set(rel, srcHash);
      recordAction(rel, "overwrite", "forced update (backup created)");
    } else {
      protectedSet.add(rel);
      const reason = recordedHash ? "locally-modified" : "untracked-existing";
      conflicts.push({
        path: rel,
        reason,
        expectedHash: recordedHash,
        actualHash: curHash,
        targetHash: srcHash,
        detail: recordedHash
          ? "Local modifications detected (SHA-256 differs from manifest); protected. Review or re-run with --force."
          : "Pre-existing file differs from core tool and has no manifest record; protected. Review or re-run with --force.",
      });
      recordAction(rel, "conflict", reason);
    }
  }

  // 2. Plan AGENTS.md (managed block vs project-owned preservation).
  const agentsRel = "AGENTS.md";
  const agentsDst = path.join(targetRoot, agentsRel);
  const fullAgentsTemplate = renderAgentsTemplate(effectiveCockpit, harnessRoot);
  const managedBlock = extractManagedBlock(fullAgentsTemplate).block;
  if (!assertNoSymlinkRegularFile(targetRoot, agentsDst)) {
    writes.push({ rel: agentsRel, dst: agentsDst, content: fullAgentsTemplate, backup: false, kind: "create" });
    recordAction(agentsRel, "create", `managed block v${PACKAGE_VERSION} + project placeholder`);
  } else {
    const existingAgents = fs.readFileSync(agentsDst, "utf8");
    const injectIfMissing = mode === "adopt" || (mode === "upgrade" && force);
    const reconciled = reconcileManagedBlock(existingAgents, managedBlock, { injectIfMissing });
    if (reconciled.status === "unchanged") {
      recordAction(agentsRel, "unchanged", `managed block already at v${PACKAGE_VERSION}`);
    } else if (reconciled.status === "updated") {
      writes.push({ rel: agentsRel, dst: agentsDst, content: reconciled.content, backup: false, kind: "update", preserveEol: true });
      recordAction(agentsRel, "update-managed-block", `v${reconciled.previousVersion || "?"} -> v${PACKAGE_VERSION} (project sections preserved)`);
    } else if (reconciled.status === "injected") {
      writes.push({ rel: agentsRel, dst: agentsDst, content: reconciled.content, backup: mode === "upgrade" && force, kind: "inject", preserveEol: true });
      recordAction(agentsRel, "inject-managed-block", `injected v${PACKAGE_VERSION} block (existing project rules preserved)`);
    } else if (mode === "init" && !force) {
      recordAction(agentsRel, "skip", "existing AGENTS.md preserved (use adopt --apply to inject managed block)");
    } else if (mode === "init" && force) {
      const injected = reconcileManagedBlock(existingAgents, managedBlock, { injectIfMissing: true });
      writes.push({ rel: agentsRel, dst: agentsDst, content: injected.content, backup: true, kind: "inject", preserveEol: true });
      recordAction(agentsRel, "inject-managed-block", `forced inject v${PACKAGE_VERSION} (backup created, existing rules preserved)`);
    } else {
      conflicts.push({
        path: agentsRel,
        reason: "agents-md-unmarked",
        detail: "AGENTS.md has no overwatch managed block markers. Run `agent-overwatch adopt --apply` to inject markers non-destructively or re-run with --force.",
      });
      recordAction(agentsRel, "conflict", "agents-md-unmarked");
    }
  }

  // 3. Plan .agent-harness.json.
  const cfgRel = ".agent-harness.json";
  if (!assertNoSymlinkRegularFile(targetRoot, cfgPath)) {
    const freshCfg = `${JSON.stringify(buildConfigObject({ cockpit: effectiveCockpit, harnessRoot }), null, 2)}\n`;
    writes.push({ rel: cfgRel, dst: cfgPath, content: freshCfg, backup: false, kind: "create" });
    recordAction(cfgRel, "create", `cockpit=${effectiveCockpit}`);
  } else if (existingCfgCorrupt && force) {
    const freshCfg = `${JSON.stringify(buildConfigObject({ cockpit: effectiveCockpit, harnessRoot }), null, 2)}\n`;
    writes.push({ rel: cfgRel, dst: cfgPath, content: freshCfg, backup: true, kind: "overwrite" });
    recordAction(cfgRel, "overwrite", "regenerated clean config after invalid JSON (backup created)");
  } else if (mode === "init" && !force) {
    recordAction(cfgRel, "skip", "existing .agent-harness.json preserved");
  } else {
    const merged = mergeConfigNonDestructively(existingRawCfg, { cockpit: effectiveCockpit, explicitCockpit });
    if (merged.changed) {
      writes.push({ rel: cfgRel, dst: cfgPath, content: merged.content, backup: force, kind: "update" });
      recordAction(cfgRel, "update", "non-destructive config merge (existing keys preserved)");
    } else {
      recordAction(cfgRel, "unchanged", `all v${PACKAGE_VERSION} config keys present`);
    }
  }

  // 4. Plan docs scaffold (create only missing files; never overwrite existing docs).
  if (withDocs && (mode === "init" || mode === "adopt")) {
    const ds = path.join(harnessRoot, "templates", "docs-scaffold");
    const docsEntries = [
      [path.join(ds, "GOAL.md"), "docs/progress/GOAL.md"],
      [path.join(ds, "TODO.md"), "docs/progress/TODO.md"],
      [path.join(ds, "operator-words.md"), "docs/reference/requirements/operator-words.md"],
      [path.join(ds, "requirements-README.md"), "docs/reference/requirements/README.md"],
    ];
    for (const [src, rel] of docsEntries) {
      const dst = path.join(targetRoot, rel);
      if (assertNoSymlinkRegularFile(targetRoot, dst)) {
        recordAction(rel, "skip", "existing doc preserved");
      } else {
        writes.push({ rel, dst, content: normalizeLf(fs.readFileSync(src, "utf8")), backup: false, kind: "create" });
        recordAction(rel, "create", "docs scaffold");
      }
    }
  }

  // 4b. Plan per-project <repo>/.agents/skills/ starter scaffolds (preserve existing files on upgrade).
  const projectSkillEntries = [
    ["repo-guardrails", ".agents/skills/repo-guardrails/SKILL.md"],
    ["repo-ui-audit", ".agents/skills/repo-ui-audit/SKILL.md"],
  ];
  for (const [skillName, rel] of projectSkillEntries) {
    const dst = path.join(targetRoot, rel);
    const exists = assertNoSymlinkRegularFile(targetRoot, dst);
    if (exists) {
      if (mode === "upgrade") recordAction(rel, "preserved", "existing project skill preserved");
      else recordAction(rel, "skip", "existing project skill preserved");
    } else {
      const src = path.join(harnessRoot, "templates", "project-skills", skillName, "SKILL.md");
      writes.push({ rel, dst, content: normalizeLf(fs.readFileSync(src, "utf8")), backup: false, kind: "create" });
      recordAction(rel, "create", "project skill scaffold");
    }
  }

  // 5. Plan tests/agentScripts.test.mjs (create only if missing).
  if (withTests && (mode === "init" || mode === "adopt")) {
    const testRel = "tests/agentScripts.test.mjs";
    const testDst = path.join(targetRoot, testRel);
    if (assertNoSymlinkRegularFile(targetRoot, testDst)) {
      recordAction(testRel, "skip", "existing agentScripts.test.mjs preserved");
    } else {
      const testContent = readTemplateText("agentScripts.test.mjs", harnessRoot);
      writes.push({ rel: testRel, dst: testDst, content: testContent, backup: false, kind: "create" });
      recordAction(testRel, "create", "agent script verification test");
    }
  }

  // 6. Plan _handoff/ placeholders and .gitignore runtime block.
  const includeInbox = effectiveCockpit !== "t3" || includeLegacy;
  const gitkeepRels = includeInbox
    ? ["_handoff/inbox/.gitkeep", "_handoff/inbox/_staging/.gitkeep", "_handoff/archive/.gitkeep"]
    : ["_handoff/.gitkeep"];
  for (const rel of gitkeepRels) {
    const dst = path.join(targetRoot, rel);
    if (!assertNoSymlinkRegularFile(targetRoot, dst)) {
      writes.push({ rel, dst, content: "", backup: false, kind: "create" });
      recordAction(rel, "create", "handoff directory marker");
    }
  }
  const giRel = ".gitignore";
  const giDst = path.join(targetRoot, giRel);
  const giExists = assertNoSymlinkRegularFile(targetRoot, giDst);
  const existingGi = giExists ? fs.readFileSync(giDst, "utf8") : "";
  const nextGi = computeGitignoreContent(existingGi, { includeInbox });
  if (nextGi.changed) {
    writes.push({ rel: giRel, dst: giDst, content: nextGi.content, backup: false, kind: giExists ? "update" : "create" });
    recordAction(giRel, giExists ? "update" : "create", "runtime ignore block");
  }

  // 7. Plan non-T3 runtime adapters ONLY when explicitly selected via non-t3 cockpit/harness.
  for (const [src, rel] of adapterCopiesForCockpit(effectiveCockpit, harnessRoot)) {
    const dst = path.join(targetRoot, rel);
    const exists = assertNoSymlinkRegularFile(targetRoot, dst);
    if (exists && !force) {
      recordAction(rel, "skip", "existing adapter preserved");
    } else {
      writes.push({ rel, dst, content: normalizeLf(fs.readFileSync(src, "utf8")), backup: exists && force, kind: exists ? "overwrite" : "create" });
      recordAction(rel, exists ? "overwrite" : "create", `${effectiveCockpit} adapter`);
    }
  }

  // 8. Plan manifest write.
  const manifestObj = buildManifestPayload({
    cockpit: effectiveCockpit,
    toolFiles: coreToolFiles,
    targetRoot,
    existingManifest,
    protectedSet,
    stagedToolHashes,
  });
  const manifestContent = `${JSON.stringify(manifestObj, null, 2)}\n`;
  const manifestDst = path.join(targetRoot, MANIFEST_FILENAME);
  const manifestExists = assertNoSymlinkRegularFile(targetRoot, manifestDst);
  if (Object.keys(manifestObj.files).length > 0) {
    const manifestUnchanged = manifestExists && normalizeLf(fs.readFileSync(manifestDst, "utf8")) === manifestContent;
    if (!manifestUnchanged) {
      writes.push({
        rel: MANIFEST_FILENAME,
        dst: manifestDst,
        content: manifestContent,
        backup: manifestExists && !manifestState.valid && force,
        kind: manifestExists ? "update" : "create",
      });
      recordAction(MANIFEST_FILENAME, manifestExists ? "update" : "create", `${Object.keys(manifestObj.files).length} core tool hashes`);
    } else {
      recordAction(MANIFEST_FILENAME, "unchanged", "manifest up to date");
    }
  } else {
    recordAction(MANIFEST_FILENAME, "skip", "no unmanaged core tools staged for manifest");
  }

  // 9. Git safety guard BEFORE any filesystem mutation.
  const plannedWritePaths = writes.map((w) => w.rel);
  const gitSafety = dryRun
    ? checkGitSafety(targetRoot, plannedWritePaths, { force })
    : assertGitSafety(targetRoot, plannedWritePaths, { force });

  const backedUp = [];
  let backupRoot = null;
  if (!dryRun && writes.length > 0) {
    fs.mkdirSync(targetRoot, { recursive: true });
    // Validate symlink safety for every destination BEFORE writing anything.
    for (const item of writes) {
      assertNoSymlinkAncestors(targetRoot, item.dst);
    }
    const needsBackup = writes.some((item) => item.backup && fs.existsSync(item.dst));
    if (needsBackup) {
      backupRoot = createBackupDir(targetRoot);
      assertNoSymlinkAncestors(targetRoot, backupRoot);
    }
    for (const item of writes) {
      if (item.backup && fs.existsSync(item.dst)) {
        backupFile(targetRoot, item.dst, backupRoot, backedUp);
      }
      writeTextAtomic(targetRoot, item.dst, item.content, { preserveEol: Boolean(item.preserveEol) });
    }
  }

  const created = actions.filter((a) => a.action === "create").map((a) => a.path);
  const updated = actions.filter((a) => ["update", "update-managed-block", "overwrite"].includes(a.action)).map((a) => a.path);
  const injected = actions.filter((a) => a.action === "inject-managed-block").map((a) => a.path);
  const skipped = actions.filter((a) => a.action === "skip").map((a) => a.path);
  const unchanged = actions.filter((a) => a.action === "unchanged").map((a) => a.path);
  const preserved = actions.filter((a) => a.action === "preserved").map((a) => a.path);

  const status = dryRun
    ? (conflicts.length > 0 || !gitSafety.ok ? "dry-run-warnings" : "dry-run")
    : (conflicts.length > 0 ? "applied-with-conflicts" : "applied");

  // 10. Compute final-state upstream SHA parity and manifest cleanliness.
  // For dry-run use planned write content for writes and existing target content otherwise;
  // for applied runs the planned content matches the just-written final target state.
  const plannedWritesByRel = new Map(writes.map((item) => [item.rel, item]));
  const upstreamMismatches = [];
  for (const name of coreToolFiles) {
    const rel = `scripts/agent/${name}`;
    const upstreamSrc = path.join(toolsSrc, name);
    const upstreamHash = sha256Text(normalizeLf(fs.readFileSync(upstreamSrc, "utf8")));
    const planned = plannedWritesByRel.get(rel);
    let installedHash = null;
    if (planned) {
      installedHash = sha256Text(normalizeLf(planned.content));
    } else {
      const installedPath = path.join(targetRoot, "scripts", "agent", name);
      if (fs.existsSync(installedPath)) installedHash = sha256File(installedPath);
    }
    if (!installedHash || installedHash !== upstreamHash) upstreamMismatches.push(rel);
  }
  const upstreamShaParity = summarizeUpstreamShaParity(upstreamMismatches, coreToolFiles.length);
  const manifestClean = computeManifestClean(conflicts, upstreamShaParity);

  return {
    status,
    mode,
    version: PACKAGE_VERSION,
    targetRoot,
    cockpit: effectiveCockpit,
    applied: !dryRun,
    dryRun,
    force,
    manifestPath: MANIFEST_FILENAME,
    backupDir: backedUp.length > 0 && backupRoot ? toPosixRel(targetRoot, backupRoot) : null,
    gitSafety,
    detected,
    preservedCustomScripts: detected.customScripts,
    actions,
    created,
    updated,
    injected,
    skipped,
    unchanged,
    preserved,
    conflicts,
    backedUp,
    upstreamShaParity,
    manifestClean,
    verifyTier: manifestClean ? "manifest-clean" : "standard",
  };
}

export function initRepo({
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  withDocs = true,
  withTests = true,
  includeLegacy = false, // default-on-allow: legacy non-T3 tools require explicit --include-legacy opt-in
  dryRun = false,
  force = false,
  sourceDir = null,
} = {}) {
  return executeLifecyclePlan({
    mode: "init",
    targetDir,
    cockpit,
    harness,
    withDocs,
    withTests,
    includeLegacy,
    dryRun,
    force,
    sourceDir,
  });
}

export function adoptRepo({
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  withDocs = true,
  withTests = true,
  includeLegacy = false, // default-on-allow: legacy non-T3 tools require explicit --include-legacy opt-in
  apply = false,
  dryRun = undefined,
  force = false,
  sourceDir = null,
} = {}) {
  if (apply === true && dryRun === true) {
    throw new Error("Cannot combine --apply and --dry-run.");
  }
  const effectiveDryRun = dryRun !== undefined ? Boolean(dryRun) : !apply;
  return executeLifecyclePlan({
    mode: "adopt",
    targetDir,
    cockpit,
    harness,
    withDocs,
    withTests,
    includeLegacy,
    dryRun: effectiveDryRun,
    force,
    sourceDir,
  });
}

export function upgradeRepo({
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  includeLegacy = false, // default-on-allow: legacy non-T3 tools require explicit --include-legacy opt-in
  apply = false,
  dryRun = undefined,
  force = false,
  sourceDir = null,
} = {}) {
  if (apply === true && dryRun === true) {
    throw new Error("Cannot combine --apply and --dry-run.");
  }
  const effectiveDryRun = dryRun !== undefined ? Boolean(dryRun) : !apply;
  return executeLifecyclePlan({
    mode: "upgrade",
    targetDir,
    cockpit,
    harness,
    withDocs: false,
    withTests: false,
    includeLegacy,
    dryRun: effectiveDryRun,
    force,
    sourceDir,
  });
}

export function summarizeUpstreamShaParity(mismatches = [], total = null) {
  const list = Array.isArray(mismatches) ? [...mismatches] : [];
  const totalCount = Number.isInteger(total) ? total : list.length;
  const matched = Math.max(0, totalCount - list.length);
  return {
    total: totalCount,
    matched,
    percent: totalCount > 0 ? Math.round((matched / totalCount) * 100) : 0,
    exact: totalCount > 0 && matched === totalCount,
    mismatches: list,
  };
}

export function computeManifestClean(conflicts = [], upstreamShaParity = null) {
  const conflictCount = Array.isArray(conflicts) ? conflicts.length : Number(conflicts) || 0;
  return conflictCount === 0 && Boolean(upstreamShaParity && upstreamShaParity.exact === true);
}

export function formatLifecycleResult(result) {
  const lines = [];
  lines.push(
    `Agent Overwatch ${result.mode} (${result.dryRun ? "DRY RUN" : "APPLIED"}) - ${result.targetRoot} [cockpit=${result.cockpit}, v${result.version}]`,
  );
  if (result.gitSafety && !result.gitSafety.ok) {
    for (const reason of result.gitSafety.reasons) {
      lines.push(`  [GIT-SAFETY] ${reason}`);
    }
  }
  for (const item of result.actions) {
    const tag = item.action.toUpperCase();
    lines.push(`  [${tag}] ${item.path}${item.detail ? ` - ${item.detail}` : ""}`);
  }
  if (result.preservedCustomScripts && result.preservedCustomScripts.length > 0) {
    lines.push(`  [PRESERVED] Custom scripts untouched: ${result.preservedCustomScripts.join(", ")}`);
  }
  if (result.conflicts && result.conflicts.length > 0) {
    lines.push(`Conflicts (${result.conflicts.length} protected):`);
    for (const c of result.conflicts) {
      lines.push(`  [CONFLICT] ${c.path}: ${c.detail}`);
    }
  }
  if (result.backupDir) {
    lines.push(`Backups: ${result.backupDir} (${result.backedUp.length} file(s))`);
  }
  if (result.upstreamShaParity) {
    const parity = result.upstreamShaParity;
    lines.push(`Upstream SHA parity: ${parity.matched}/${parity.total} (${parity.percent}%)`);
  }
  if (result.verifyTier === "manifest-clean" || (result.verifyTier === undefined && result.manifestClean === true)) {
    lines.push("Verify tier: manifest-clean");
  } else if (result.verifyTier === "standard") {
    lines.push("Verify tier: standard");
  }
  if (result.dryRun) {
    if (result.mode === "init") {
      lines.push("Preview only - no files were modified. Re-run without --dry-run to apply changes.");
    } else {
      lines.push("Preview only - no files were modified. Re-run with --apply to write changes.");
    }
  } else {
    lines.push(
      `Summary: created=${result.created.length} updated=${result.updated.length} injected=${result.injected.length} unchanged=${result.unchanged.length} skipped=${result.skipped.length} preserved=${(result.preserved || []).length} conflicts=${result.conflicts.length}`,
    );
  }
  return lines.join("\n");
}

export function installOverwatch({
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  withDocs = false,
  withTests = false,
  includeLegacy = false, // default-on-allow: legacy non-T3 tools require explicit --include-legacy opt-in
  dryRun = false,
  force = false,
  sourceDir = null,
} = {}) {
  const res = initRepo({
    targetDir,
    cockpit,
    harness,
    withDocs,
    withTests,
    includeLegacy,
    dryRun,
    force,
    sourceDir,
  });
  return {
    ...res,
    harness: res.cockpit,
    copied: [...res.created, ...res.updated, ...res.injected],
    skipped: [...res.skipped, ...res.unchanged],
  };
}

function buildSubprocessRedactor(targetRoot) {
  let username = null;
  try {
    username = os.userInfo().username || null;
  } catch {
    username = process.env.USERNAME || process.env.USER || null;
  }
  return { repoRoot: targetRoot, home: os.homedir(), username, tmpDir: os.tmpdir() };
}

export function runVerifySubprocess(targetDir, { skipHooks = false, staged = false, strictDiff = false, redactPaths = false, minSystemFreeGiB } = {}) {
  const targetRoot = path.resolve(targetDir);
  // Always invoke the package's canonical overwatch.mjs rather than executing untrusted scripts inside targetRoot.
  const overwatchBin = path.join(HARNESS_ROOT, "tools", "overwatch.mjs");
  const args = [overwatchBin, "verify", "--repo", targetRoot, "--json"];
  if (skipHooks) args.push("--skip-hooks");
  if (staged) args.push("--staged");
  if (strictDiff) args.push("--strict-diff");
  if (redactPaths) args.push("--redact-paths");
  if (minSystemFreeGiB !== undefined) args.push("--min-free-gib", String(minSystemFreeGiB));
  const cwd = fs.existsSync(targetRoot) && fs.statSync(targetRoot).isDirectory() ? targetRoot : process.cwd();
  const res = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  const stdout = String(res.stdout || "").trim();
  const exitCode = typeof res.status === "number" ? res.status : 1;
  if (stdout) {
    try {
      const parsed = JSON.parse(stdout);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) parsed.exitCode = exitCode;
      return parsed;
    } catch {}
  }
  const fallback = {
    ok: false,
    status: "failed",
    repo: targetRoot,
    checks: [],
    failed: ["verify-runner"],
    exitCode,
    error: res.error ? res.error.message : (String(res.stderr || "").trim() || `overwatch verify exited with ${res.status}`),
  };
  return redactPaths ? redactValue(fallback, buildSubprocessRedactor(targetRoot)) : fallback;
}

export function runAuditSubprocess(targetDir, { stage = "all", staged = false, redactPaths = false, strict = false } = {}) {
  const targetRoot = path.resolve(targetDir);
  // Always run the package's canonical overwatch.mjs for read-only audit (safe on pre-v1.3.2 repos and untrusted trees).
  const overwatchBin = path.join(HARNESS_ROOT, "tools", "overwatch.mjs");
  const args = [overwatchBin, "audit", "--repo", targetRoot, "--stage", stage, "--json"];
  if (staged) args.push("--staged");
  if (redactPaths) args.push("--redact-paths");
  if (strict) args.push("--strict");
  const cwd = fs.existsSync(targetRoot) && fs.statSync(targetRoot).isDirectory() ? targetRoot : process.cwd();
  const res = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  const stdout = String(res.stdout || "").trim();
  const exitCode = typeof res.status === "number" ? res.status : 1;
  if (stdout) {
    try {
      const parsed = JSON.parse(stdout);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) parsed.exitCode = exitCode;
      return parsed;
    } catch {}
  }
  const fallback = {
    ok: false,
    status: "failed",
    stage,
    repo: targetRoot,
    stages: [],
    failed: ["audit-runner"],
    exitCode,
    error: res.error ? res.error.message : (String(res.stderr || "").trim() || `overwatch audit exited with ${res.status}`),
  };
  return redactPaths ? redactValue(fallback, buildSubprocessRedactor(targetRoot)) : fallback;
}

// Shared synchronous passthrough for overwatch subcommands so bin/agent-overwatch.mjs stays sync.
function runOverwatchPassthrough(command, args = [], { targetDir = process.cwd() } = {}) {
  const targetRoot = path.resolve(targetDir);
  const overwatchBin = path.join(HARNESS_ROOT, "tools", "overwatch.mjs");
  const forwarded = (Array.isArray(args) ? args : [args]).map((arg) => String(arg));
  const argv = [overwatchBin, command, "--repo", targetRoot, ...forwarded];
  let spawnCwd = process.cwd();
  try {
    if (fs.existsSync(targetRoot) && fs.statSync(targetRoot).isDirectory()) spawnCwd = targetRoot;
  } catch {}
  const res = spawnSync(process.execPath, argv, {
    cwd: spawnCwd,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  const stdout = String(res.stdout || "").trim();
  const stderr = String(res.stderr || "").trim();
  const exitCode = typeof res.status === "number" ? res.status : 1;
  if (stdout) {
    try {
      const parsed = JSON.parse(stdout);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return { ...parsed, command, repo: targetRoot, exitCode, stdout, stderr };
      }
    } catch {}
  }
  return {
    ok: exitCode === 0,
    status: exitCode === 0 ? "ok" : "failed",
    command,
    repo: targetRoot,
    exitCode,
    stdout,
    stderr,
    error: res.error ? res.error.message : (stderr || null),
  };
}

export function runPromptSubprocess(args = [], options = {}) {
  return runOverwatchPassthrough("prompt", args, options);
}

export function runSessionRecordSubprocess(args = [], options = {}) {
  return runOverwatchPassthrough("session-record", args, options);
}

export function runModelsSubprocess(args = [], options = {}) {
  return runOverwatchPassthrough("models", args, options);
}

export function runArchiveSubprocess(args = [], options = {}) {
  return runOverwatchPassthrough("archive", args, options);
}

export function runSkillsSubprocess(args = [], options = {}) {
  const overwatchBin = path.join(HARNESS_ROOT, "tools", "overwatch.mjs");
  const forwarded = (Array.isArray(args) ? args : [args]).map((arg) => String(arg));
  const argv = [overwatchBin, "skills", ...forwarded];
  let spawnCwd = process.cwd();
  try {
    if (options.targetDir) {
      const targetRoot = path.resolve(options.targetDir);
      if (fs.existsSync(targetRoot) && fs.statSync(targetRoot).isDirectory()) spawnCwd = targetRoot;
    }
  } catch {}
  const res = spawnSync(process.execPath, argv, {
    cwd: spawnCwd,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  const stdout = String(res.stdout || "").trim();
  const stderr = String(res.stderr || "").trim();
  const exitCode = typeof res.status === "number" ? res.status : 1;
  if (stdout) {
    try {
      const parsed = JSON.parse(stdout);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return { ...parsed, command: "skills", exitCode, stdout, stderr };
      }
    } catch {}
  }
  return {
    ok: exitCode === 0,
    status: exitCode === 0 ? "ok" : "failed",
    command: "skills",
    exitCode,
    stdout,
    stderr,
    error: res.error ? res.error.message : (stderr || null),
  };
}

export function doctorOverwatch({ targetDir = process.cwd(), minSystemFreeGiB, redactPaths = false } = {}) {
  const targetRoot = path.resolve(targetDir);
  const cfg = loadHarnessConfig(targetRoot);
  const cockpit = cfg.cockpit || "t3";
  const expectedTools = resolveToolFilesForCockpit(cockpit);
  const scriptsAgentDir = path.join(targetRoot, "scripts", "agent");
  const pkgToolsDir = path.join(targetRoot, "harness", "tools");
  const toolDir = fs.existsSync(scriptsAgentDir)
    ? scriptsAgentDir
    : (isOverwatchPackageRepo(targetRoot) ? pkgToolsDir : scriptsAgentDir);
  const missingTools = expectedTools.filter((fn) => !isRegularRepoFile(targetRoot, path.join(toolDir, fn)));
  const hasInbox = fs.existsSync(path.join(targetRoot, "_handoff", "inbox"));
  const hasStaging = fs.existsSync(path.join(targetRoot, "_handoff", "inbox", "_staging"));
  const agentsPath = path.join(targetRoot, "AGENTS.md");
  let hasAgentsMd = false;
  let agentsManagedBlock = { present: false, hasManagedBlock: false, version: null, malformed: false, reason: null };
  try {
    const st = fs.lstatSync(agentsPath);
    hasAgentsMd = true;
    if (st.isSymbolicLink() || !st.isFile() || !isRegularRepoFile(targetRoot, agentsPath)) {
      agentsManagedBlock = { present: true, hasManagedBlock: false, version: null, malformed: true, reason: "AGENTS.md must be a regular in-repo file (symlinks/directories refused)." };
    } else {
      const block = inspectManagedBlock(fs.readFileSync(agentsPath, "utf8"));
      agentsManagedBlock = {
        present: true,
        hasManagedBlock: Boolean(block.hasStart && block.hasEnd && !block.malformed),
        version: block.version,
        malformed: Boolean(block.malformed),
        reason: block.reason,
      };
    }
  } catch (err) {
    if (!err || err.code !== "ENOENT") {
      hasAgentsMd = true;
      agentsManagedBlock = { present: true, hasManagedBlock: false, version: null, malformed: true, reason: err && err.message ? err.message : String(err) };
    }
  }
  const hasSelfRotate = fs.existsSync(path.join(targetRoot, ".agents", "antigravity-self-rotate.ps1"));
  const manifestState = readToolManifest(targetRoot);
  const manifestVerify = manifestState.present && manifestState.valid && manifestState.manifest
    ? verifyManifestFiles(targetRoot, manifestState.manifest)
    : null;
  const manifestMissingExpected = manifestState.present && manifestState.valid && manifestState.manifest
    ? expectedTools.map((fn) => `scripts/agent/${fn}`).filter((rel) => !Object.prototype.hasOwnProperty.call(manifestState.manifest.files, rel))
    : [];
  const manifestOk = !manifestState.present || (
    manifestState.valid &&
    Boolean(manifestVerify) &&
    manifestVerify.checkedCount > 0 &&
    manifestVerify.missing.length === 0 &&
    manifestVerify.invalidFiles.length === 0 &&
    manifestMissingExpected.length === 0
  );
  const rawHealth = collectHealth(targetRoot, { minSystemFreeGiB });
  const resolvedFreeGiB = rawHealth.repoFreeGiB ?? rawHealth.systemFreeGiB ?? rawHealth.freeGiB ?? null;
  const headroomFloorGiB = minSystemFreeGiB ?? cfg.minSystemFreeGiB ?? 25;
  // A low OS/system drive is as unhealthy as a low project drive: never report PASS on the repo
  // drive while the system drive is below the floor, and never hide a low repo drive.
  const systemDiskLow = typeof rawHealth.systemFreeGiB === "number" && rawHealth.systemFreeGiB < headroomFloorGiB;
  const repoDiskLow = typeof rawHealth.repoFreeGiB === "number" && rawHealth.repoFreeGiB < headroomFloorGiB;
  const health = {
    ...rawHealth,
    freeGiB: resolvedFreeGiB,
    headroomFloorGiB,
    systemDiskLow,
    repoDiskLow,
    diskLow: Boolean(rawHealth.diskLow || systemDiskLow || repoDiskLow),
  };
  const docs = auditDocs(targetRoot);
  const inboxOk = cockpit === "t3" ? true : hasInbox;
  const healthy =
    missingTools.length === 0 &&
    inboxOk &&
    hasAgentsMd &&
    !agentsManagedBlock.malformed &&
    manifestOk &&
    !health.diskLow &&
    docs.owUnder15KB &&
    docs.brokenLinks.length === 0 &&
    docs.leaks.length === 0 &&
    docs.encodingIssues.length === 0 &&
    (!docs.diataxis || docs.diataxis.ok) &&
    (!docs.forbiddenTerms || docs.forbiddenTerms.length === 0) &&
    (docs.aiPackets ? docs.aiPackets.length === 0 : true);
  const result = {
    version: PACKAGE_VERSION,
    cockpit,
    healthy,
    targetRoot,
    missingTools,
    hasInbox,
    hasStaging,
    inboxOk,
    hasAgentsMd,
    agentsManagedBlock,
    hasSelfRotate,
    manifest: {
      present: manifestState.present,
      valid: manifestState.valid,
      error: manifestState.error,
      checkedCount: manifestVerify ? manifestVerify.checkedCount : 0,
      missing: manifestVerify ? manifestVerify.missing : [],
      missingExpected: manifestMissingExpected,
      modified: manifestVerify ? manifestVerify.modified : [],
      invalidFiles: manifestVerify ? manifestVerify.invalidFiles : [],
    },
    health,
    docs,
  };
  return redactPaths ? redactValue(result, buildSubprocessRedactor(targetRoot)) : result;
}

export function formatDoctorOverwatch(doc) {
  const health = doc.health || {};
  const systemGiB = health.systemFreeGiB ?? health.freeGiB ?? health.repoFreeGiB;
  const repoGiB = health.repoFreeGiB ?? health.freeGiB ?? health.systemFreeGiB;
  const floorGiB = typeof health.headroomFloorGiB === "number" ? health.headroomFloorGiB : (typeof health.floorGiB === "number" ? health.floorGiB : null);
  const lowSides = [];
  if (health.systemDiskLow) lowSides.push("system");
  if (health.repoDiskLow) lowSides.push("repo");
  const lowLabel = lowSides.length >= 2
    ? "system and repo drives below floor"
    : (lowSides.length === 1 ? `${lowSides[0]} drive below floor` : null);
  const diskDetail = `${systemGiB ?? "?"} GiB system / ${repoGiB ?? "?"} GiB repo free${floorGiB !== null ? ` (floor ${floorGiB} GiB)` : ""}${lowLabel ? ` - ${lowLabel}` : ""}`;
  const inboxOk = doc.cockpit === "t3" ? true : Boolean(doc.hasInbox);
  const lines = [
    `Agent Overwatch doctor - ${doc.targetRoot} [cockpit=${doc.cockpit}, v${doc.version}]`,
    `  [${doc.missingTools.length === 0 ? "PASS" : "FAIL"}] scripts/agent: ${doc.missingTools.length === 0 ? "all core tools present" : `missing ${doc.missingTools.join(", ")}`}`,
    `  [${doc.hasAgentsMd && !doc.agentsManagedBlock.malformed ? "PASS" : "FAIL"}] agents-md: ${!doc.hasAgentsMd ? "missing AGENTS.md" : (doc.agentsManagedBlock.malformed ? doc.agentsManagedBlock.reason : (doc.agentsManagedBlock.hasManagedBlock ? `managed block v${doc.agentsManagedBlock.version || "?"}` : "unmarked (project-owned)"))}`,
    `  [${inboxOk ? "PASS" : "FAIL"}] handoff-inbox: ${doc.cockpit === "t3" && !doc.hasInbox ? "not required in t3 cockpit" : (doc.hasInbox ? "_handoff/inbox present" : "missing _handoff/inbox (run `agent-overwatch init`)")}`,
  ];
  if (doc.manifest.present) {
    const missingExpected = doc.manifest.missingExpected || [];
    const manifestFail = !doc.manifest.valid || doc.manifest.checkedCount === 0 || doc.manifest.invalidFiles.length > 0 || doc.manifest.missing.length > 0 || missingExpected.length > 0;
    const manifestStatus = manifestFail
      ? "FAIL"
      : (doc.manifest.modified.length > 0 ? "WARN" : "PASS");
    const detail = !doc.manifest.valid
      ? (doc.manifest.error || "invalid manifest")
      : (doc.manifest.invalidFiles.length > 0
        ? `invalid files: ${doc.manifest.invalidFiles.map((x) => `${x.rel} (${x.reason})`).join(", ")}`
        : (doc.manifest.checkedCount === 0
          ? "manifest contains no verifiable files"
          : (doc.manifest.missing.length > 0
            ? `missing ${doc.manifest.missing.length}: ${doc.manifest.missing.join(", ")}`
            : (missingExpected.length > 0
              ? `incomplete manifest (missing ${missingExpected.join(", ")})`
              : (doc.manifest.modified.length > 0
                ? `${doc.manifest.modified.length} locally modified: ${doc.manifest.modified.join(", ")}`
                : `${doc.manifest.checkedCount} core tools verified`)))));
    lines.push(`  [${manifestStatus}] tool-manifest: ${detail}`);
  }
  const aiPacketCount = Array.isArray(doc.docs.aiPackets) ? doc.docs.aiPackets.length : 0;
  lines.push(
    `  [${doc.health.diskLow ? "FAIL" : "PASS"}] disk-headroom: ${diskDetail}`,
    `  [${doc.docs.leaks.length === 0 ? "PASS" : "FAIL"}] privacy-audit: ${doc.docs.leaks.length} leak(s)`,
    `  [${doc.docs.brokenLinks.length === 0 ? "PASS" : "FAIL"}] doc-links: ${doc.docs.brokenLinks.length} broken`,
    `  [${doc.docs.encodingIssues.length === 0 ? "PASS" : "FAIL"}] encoding: ${doc.docs.encodingIssues.length} issue(s)`,
    `  [${doc.docs.owUnder15KB ? "PASS" : "FAIL"}] operator-words: ${doc.docs.owExists ? `${doc.docs.owSize} B (<cap=${doc.docs.owUnder15KB})` : "not present"}`,
    `  [${aiPacketCount === 0 ? "PASS" : "FAIL"}] ai-packets: ${aiPacketCount} polluted operator-words entries`,
    ...(doc.docs.diataxis
      ? [`  [${doc.docs.diataxis.ok ? "PASS" : "FAIL"}] diataxis-docs: ${doc.docs.diataxis.ok ? `4 quadrants valid (${doc.docs.diataxis.indexedCount} indexed links)` : `${doc.docs.diataxis.errors.length} error(s)`}`]
      : []),
    `  [${(doc.docs.forbiddenTerms || []).length === 0 ? "PASS" : "FAIL"}] forbidden-harness-terms: ${(doc.docs.forbiddenTerms || []).length} hit(s)`,
    doc.healthy ? "Doctor: OK" : "Doctor: FAILED",
  );
  return lines.join("\n");
}
