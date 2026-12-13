import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auditDocs } from "../harness/tools/audit-guard.mjs";
import { collectHealth } from "../harness/tools/inbox-watchdog.mjs";
import {
  TOOL_FILES,
  T3_CORE_TOOL_FILES,
  COCKPITS,
  MANIFEST_FILENAME,
  MANIFEST_SCHEMA_VERSION,
  resolveToolFilesForCockpit,
  loadHarnessConfig,
  normalizeLf,
  sha256Text,
  sha256File,
  extractManagedBlock,
  reconcileManagedBlock,
  readToolManifest,
  HarnessConfigError,
} from "../harness/tools/harness-config.mjs";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./version.mjs";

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

function sleepSync(ms) {
  const sab = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(sab), 0, 0, Math.max(1, ms));
}

function renameSyncWithRetry(src, dst, retries = 5) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      fs.renameSync(src, dst);
      return;
    } catch (err) {
      const retryable = err && (err.code === "EPERM" || err.code === "EBUSY" || err.code === "EACCES");
      if (!retryable || attempt === retries) throw err;
      sleepSync(attempt * 60);
    }
  }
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

function assertNoSymlinkAncestors(targetRoot, fullPath) {
  const root = path.resolve(targetRoot);
  const resolved = path.resolve(fullPath);
  const rel = path.relative(root, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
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

function writeTextAtomic(targetRoot, dst, content) {
  assertNoSymlinkAncestors(targetRoot, dst);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const normalized = normalizeLf(content);
  const finalText = normalized.length === 0 ? "" : (normalized.endsWith("\n") ? normalized : `${normalized}\n`);
  const tmpPath = path.join(path.dirname(dst), `.${path.basename(dst)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, finalText, "utf8");
  renameSyncWithRetry(tmpPath, dst);
}

function backupFile(targetRoot, dst, backupRoot, backedUp) {
  if (!backupRoot || !fs.existsSync(dst)) return;
  const rel = path.relative(targetRoot, dst);
  const bDst = path.join(backupRoot, rel);
  fs.mkdirSync(path.dirname(bDst), { recursive: true });
  fs.copyFileSync(dst, bDst);
  backedUp.push(toPosixRel(targetRoot, bDst));
}

function runGitSafe(args, cwd) {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
  } catch {
    return null;
  }
}

function unquoteGitPath(raw) {
  const trimmed = String(raw || "").trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
  return trimmed;
}

function resolveGitLockCandidates(targetRoot) {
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
  const gitDir = runGitSafe(["rev-parse", "--git-dir"], targetRoot);
  if (gitDir && gitDir.trim()) {
    candidates.add(path.resolve(targetRoot, gitDir.trim(), "index.lock"));
  }
  const commonDir = runGitSafe(["rev-parse", "--git-common-dir"], targetRoot);
  if (commonDir && commonDir.trim()) {
    candidates.add(path.resolve(targetRoot, commonDir.trim(), "index.lock"));
  }
  return [...candidates];
}

export function checkGitSafety(targetDir, plannedWritePaths = [], { force = false } = {}) {
  const targetRoot = path.resolve(targetDir);
  let indexLock = null;
  for (const candidate of resolveGitLockCandidates(targetRoot)) {
    try {
      if (fs.existsSync(candidate)) {
        indexLock = candidate;
        break;
      }
    } catch {}
  }

  const branchOut = runGitSafe(["rev-parse", "--is-inside-work-tree"], targetRoot);
  const isGitRepo = Boolean(branchOut && branchOut.trim() === "true");
  const dirtyKeys = new Map();
  if (isGitRepo) {
    const statusOut = runGitSafe(["status", "--porcelain", "--untracked-files=all"], targetRoot) || "";
    for (const rawLine of statusOut.split(/\r?\n/)) {
      if (!rawLine || rawLine.length < 4) continue;
      const body = rawLine.slice(3);
      const parts = body.includes(" -> ") ? body.split(" -> ") : [body];
      for (const part of parts) {
        const clean = normRel(unquoteGitPath(part));
        if (clean) dirtyKeys.set(pathKey(clean), clean);
      }
    }
  }

  const overlappingDirtyFiles = [];
  const seenOverlap = new Set();
  for (const planned of plannedWritePaths || []) {
    const clean = normRel(planned);
    const key = pathKey(clean);
    if (dirtyKeys.has(key) && !seenOverlap.has(key)) {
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
  if (overlappingDirtyFiles.length > 0) {
    reasons.push(
      `Uncommitted changes overlap ${overlappingDirtyFiles.length} target file(s): ${overlappingDirtyFiles.join(", ")}. Commit or stash them first, or pass --force to override.`,
    );
  }

  const ok = !indexLock && overlappingDirtyFiles.length === 0;
  return {
    isGitRepo,
    ok,
    indexLock,
    overlappingDirtyFiles,
    bypassedWithForce: Boolean(force && !ok),
    reasons,
  };
}

export function assertGitSafety(targetDir, plannedWritePaths = [], { force = false } = {}) {
  const safety = checkGitSafety(targetDir, plannedWritePaths, { force });
  if (!safety.ok && !force) {
    const code = safety.indexLock ? "GIT_INDEX_LOCK" : "GIT_DIRTY_OVERLAP";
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

function readTemplateText(relFromTemplates) {
  return normalizeLf(fs.readFileSync(path.join(HARNESS_ROOT, "templates", relFromTemplates), "utf8"));
}

function renderAgentsTemplate(cockpit) {
  const fileName = cockpit === "t3" ? "AGENTS.t3.md" : "AGENTS.md";
  return readTemplateText(fileName).replace(
    /<!--\s*overwatch:managed:start(?:\s+version="[^"]*")?\s*-->/,
    `<!-- overwatch:managed:start version="${PACKAGE_VERSION}" -->`,
  );
}

function buildConfigObject({ cockpit }) {
  const base = JSON.parse(readTemplateText(".agent-harness.example.json"));
  base.cockpit = cockpit;
  if (cockpit === "t3") {
    base.t3 = { mode: "mcp" };
  } else if (cockpit === "all") {
    base.t3 = { mode: "auto" };
  } else {
    base.t3 = { mode: "disabled" };
  }
  return base;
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
    next.t3 = { mode: next.cockpit === "t3" ? "mcp" : (next.cockpit === "all" ? "auto" : "disabled") };
    changed = true;
  } else if (next.t3 && typeof next.t3 === "object" && !Array.isArray(next.t3) && !Object.prototype.hasOwnProperty.call(next.t3, "mode")) {
    next.t3 = { ...next.t3, mode: next.cockpit === "t3" ? "mcp" : "auto" };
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
  return { changed, content: `${JSON.stringify(next, null, 2)}\n`, config: next };
}

function computeGitignoreContent(existing, { includeInbox = false } = {}) {
  const text = normalizeLf(existing || "");
  const additions = [];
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

function adapterCopiesForCockpit(cockpit) {
  const adpRoot = path.join(HARNESS_ROOT, "adapters");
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
    const block = extractManagedBlockInfo(raw);
    return block;
  } catch {
    return null;
  }
}

function extractManagedBlockInfo(raw) {
  const text = normalizeLf(raw);
  const startMatches = [...text.matchAll(/<!--\s*overwatch:managed:start(?:\s+version="([^"]*)")?\s*-->/g)];
  const endMatches = [...text.matchAll(/<!--\s*overwatch:managed:end\s*-->/g)];
  if (startMatches.length === 0 && endMatches.length === 0) {
    return { hasStart: false, hasEnd: false, malformed: false, version: null };
  }
  if (startMatches.length !== 1 || endMatches.length !== 1 || endMatches[0].index <= startMatches[0].index) {
    return { hasStart: startMatches.length > 0, hasEnd: endMatches.length > 0, malformed: true, version: null };
  }
  return { hasStart: true, hasEnd: true, malformed: false, version: startMatches[0][1] || null };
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
  includeLegacy = false,
  dryRun = false,
  force = false,
}) {
  const targetRoot = path.resolve(targetDir);
  if (fs.existsSync(targetRoot)) assertNoSymlinkTarget(targetRoot);

  const manifestState = fs.existsSync(targetRoot) ? readToolManifest(targetRoot) : { present: false, valid: true, manifest: null };
  if (manifestState.present && !manifestState.valid && !force) {
    throw new HarnessConfigError("INVALID_MANIFEST", `Invalid ${MANIFEST_FILENAME}: ${manifestState.error}`);
  }
  const existingManifest = manifestState.manifest;

  let existingRawCfg = null;
  let existingParsedCfg = null;
  const cfgPath = path.join(targetRoot, ".agent-harness.json");
  if (fs.existsSync(cfgPath)) {
    existingRawCfg = fs.readFileSync(cfgPath, "utf8");
    try {
      existingParsedCfg = JSON.parse(existingRawCfg.replace(/^\uFEFF/, ""));
    } catch (err) {
      if (!force) {
        throw new HarnessConfigError("INVALID_HARNESS_CONFIG", `Invalid JSON in ${cfgPath}: ${err.message}`);
      }
    }
  }

  const explicitCockpit = cockpit !== null && cockpit !== undefined || harness !== null && harness !== undefined;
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
  const toolsSrc = path.join(HARNESS_ROOT, "tools");
  for (const name of coreToolFiles) {
    const rel = `scripts/agent/${name}`;
    const src = path.join(toolsSrc, name);
    const dst = path.join(targetRoot, "scripts", "agent", name);
    const srcContent = normalizeLf(fs.readFileSync(src, "utf8"));
    const srcHash = sha256Text(srcContent);
    const exists = assertNoSymlinkTarget(dst);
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
    const isCleanManifestMatch = Boolean(recordedHash && curHash === recordedHash);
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
  const fullAgentsTemplate = renderAgentsTemplate(effectiveCockpit);
  const managedBlock = extractManagedBlock(fullAgentsTemplate).block;
  if (!assertNoSymlinkTarget(agentsDst)) {
    writes.push({ rel: agentsRel, dst: agentsDst, content: fullAgentsTemplate, backup: false, kind: "create" });
    recordAction(agentsRel, "create", `managed block v${PACKAGE_VERSION} + project placeholder`);
  } else {
    const existingAgents = fs.readFileSync(agentsDst, "utf8");
    const injectIfMissing = mode === "adopt" || (mode === "upgrade" && force);
    const reconciled = reconcileManagedBlock(existingAgents, managedBlock, { injectIfMissing });
    if (reconciled.status === "unchanged") {
      recordAction(agentsRel, "unchanged", `managed block already at v${PACKAGE_VERSION}`);
    } else if (reconciled.status === "updated") {
      writes.push({ rel: agentsRel, dst: agentsDst, content: reconciled.content, backup: false, kind: "update" });
      recordAction(agentsRel, "update-managed-block", `v${reconciled.previousVersion || "?"} -> v${PACKAGE_VERSION} (project sections preserved)`);
    } else if (reconciled.status === "injected") {
      writes.push({ rel: agentsRel, dst: agentsDst, content: reconciled.content, backup: mode === "upgrade" && force, kind: "inject" });
      recordAction(agentsRel, "inject-managed-block", `injected v${PACKAGE_VERSION} block (existing project rules preserved)`);
    } else if (mode === "init" && !force) {
      recordAction(agentsRel, "skip", "existing AGENTS.md preserved (use adopt --apply to inject managed block)");
    } else if (mode === "init" && force) {
      const injected = reconcileManagedBlock(existingAgents, managedBlock, { injectIfMissing: true });
      writes.push({ rel: agentsRel, dst: agentsDst, content: injected.content, backup: true, kind: "inject" });
      recordAction(agentsRel, "inject-managed-block", `forced inject v${PACKAGE_VERSION} (backup created, existing rules preserved)`);
    } else {
      conflicts.push({
        path: agentsRel,
        reason: "agents-md-unmarked",
        detail: "AGENTS.md has no overwatch managed block markers. Run `overwatch adopt --apply` to inject markers non-destructively or re-run with --force.",
      });
      recordAction(agentsRel, "conflict", "agents-md-unmarked");
    }
  }

  // 3. Plan .agent-harness.json.
  const cfgRel = ".agent-harness.json";
  if (!assertNoSymlinkTarget(cfgPath)) {
    const freshCfg = `${JSON.stringify(buildConfigObject({ cockpit: effectiveCockpit }), null, 2)}\n`;
    writes.push({ rel: cfgRel, dst: cfgPath, content: freshCfg, backup: false, kind: "create" });
    recordAction(cfgRel, "create", `cockpit=${effectiveCockpit}`);
  } else if (mode === "init" && !force) {
    recordAction(cfgRel, "skip", "existing .agent-harness.json preserved");
  } else {
    const merged = mergeConfigNonDestructively(existingRawCfg, { cockpit: effectiveCockpit, explicitCockpit });
    if (merged.changed) {
      writes.push({ rel: cfgRel, dst: cfgPath, content: merged.content, backup: force, kind: "update" });
      recordAction(cfgRel, "update", "non-destructive config merge (existing keys preserved)");
    } else {
      recordAction(cfgRel, "unchanged", "all v1.3.1 config keys present");
    }
  }

  // 4. Plan docs scaffold (create only missing files; never overwrite existing docs).
  if (withDocs && (mode === "init" || mode === "adopt")) {
    const ds = path.join(HARNESS_ROOT, "templates", "docs-scaffold");
    const docsEntries = [
      [path.join(ds, "GOAL.md"), "docs/progress/GOAL.md"],
      [path.join(ds, "TODO.md"), "docs/progress/TODO.md"],
      [path.join(ds, "operator-words.md"), "docs/reference/requirements/operator-words.md"],
      [path.join(ds, "requirements-README.md"), "docs/reference/requirements/README.md"],
    ];
    for (const [src, rel] of docsEntries) {
      const dst = path.join(targetRoot, rel);
      if (fs.existsSync(dst)) {
        recordAction(rel, "skip", "existing doc preserved");
      } else {
        writes.push({ rel, dst, content: normalizeLf(fs.readFileSync(src, "utf8")), backup: false, kind: "create" });
        recordAction(rel, "create", "docs scaffold");
      }
    }
  }

  // 5. Plan tests/agentScripts.test.mjs (create only if missing).
  if (withTests && (mode === "init" || mode === "adopt")) {
    const testRel = "tests/agentScripts.test.mjs";
    const testDst = path.join(targetRoot, testRel);
    if (fs.existsSync(testDst)) {
      recordAction(testRel, "skip", "existing agentScripts.test.mjs preserved");
    } else {
      const testContent = readTemplateText("agentScripts.test.mjs");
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
    if (!fs.existsSync(dst)) {
      writes.push({ rel, dst, content: "", backup: false, kind: "create" });
      recordAction(rel, "create", "handoff directory marker");
    }
  }
  const giRel = ".gitignore";
  const giDst = path.join(targetRoot, giRel);
  const existingGi = fs.existsSync(giDst) ? fs.readFileSync(giDst, "utf8") : "";
  const nextGi = computeGitignoreContent(existingGi, { includeInbox });
  if (nextGi.changed) {
    writes.push({ rel: giRel, dst: giDst, content: nextGi.content, backup: false, kind: fs.existsSync(giDst) ? "update" : "create" });
    recordAction(giRel, fs.existsSync(giDst) ? "update" : "create", "runtime ignore block");
  }

  // 7. Plan non-T3 runtime adapters ONLY when explicitly selected via non-t3 cockpit/harness.
  for (const [src, rel] of adapterCopiesForCockpit(effectiveCockpit)) {
    const dst = path.join(targetRoot, rel);
    if (fs.existsSync(dst) && !force) {
      recordAction(rel, "skip", "existing adapter preserved");
    } else {
      writes.push({ rel, dst, content: normalizeLf(fs.readFileSync(src, "utf8")), backup: fs.existsSync(dst) && force, kind: fs.existsSync(dst) ? "overwrite" : "create" });
      recordAction(rel, fs.existsSync(dst) ? "overwrite" : "create", `${effectiveCockpit} adapter`);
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
  const manifestUnchanged = fs.existsSync(manifestDst) && normalizeLf(fs.readFileSync(manifestDst, "utf8")) === manifestContent;
  if (!manifestUnchanged) {
    writes.push({ rel: MANIFEST_FILENAME, dst: manifestDst, content: manifestContent, backup: false, kind: fs.existsSync(manifestDst) ? "update" : "create" });
    recordAction(MANIFEST_FILENAME, fs.existsSync(manifestDst) ? "update" : "create", `${Object.keys(manifestObj.files).length} core tool hashes`);
  } else {
    recordAction(MANIFEST_FILENAME, "unchanged", "manifest up to date");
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
    if (needsBackup) backupRoot = createBackupDir(targetRoot);
    for (const item of writes) {
      if (item.backup && fs.existsSync(item.dst)) {
        backupFile(targetRoot, item.dst, backupRoot, backedUp);
      }
      writeTextAtomic(targetRoot, item.dst, item.content);
    }
  }

  const created = actions.filter((a) => a.action === "create").map((a) => a.path);
  const updated = actions.filter((a) => ["update", "update-managed-block", "overwrite"].includes(a.action)).map((a) => a.path);
  const injected = actions.filter((a) => a.action === "inject-managed-block").map((a) => a.path);
  const skipped = actions.filter((a) => a.action === "skip").map((a) => a.path);
  const unchanged = actions.filter((a) => a.action === "unchanged").map((a) => a.path);

  const status = dryRun
    ? (conflicts.length > 0 || !gitSafety.ok ? "dry-run-warnings" : "dry-run")
    : (conflicts.length > 0 ? "applied-with-conflicts" : "applied");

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
    conflicts,
    backedUp,
  };
}

export function initRepo({
  targetDir = process.cwd(),
  cockpit = "t3",
  harness = null,
  withDocs = true,
  withTests = true,
  includeLegacy = false,
  dryRun = false,
  force = false,
} = {}) {
  return executeLifecyclePlan({
    mode: "init",
    targetDir,
    cockpit: harness ? null : cockpit,
    harness,
    withDocs,
    withTests,
    includeLegacy,
    dryRun,
    force,
  });
}

export function adoptRepo({
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  withDocs = true,
  withTests = true,
  includeLegacy = false,
  apply = false,
  dryRun = undefined,
  force = false,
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
  });
}

export function upgradeRepo({
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  includeLegacy = false,
  apply = false,
  dryRun = undefined,
  force = false,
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
  });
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
  if (result.dryRun) {
    lines.push("Preview only - no files were modified. Re-run with --apply to write changes.");
  } else {
    lines.push(
      `Summary: created=${result.created.length} updated=${result.updated.length} injected=${result.injected.length} unchanged=${result.unchanged.length} skipped=${result.skipped.length} conflicts=${result.conflicts.length}`,
    );
  }
  return lines.join("\n");
}

function copyManagedFileLegacy(src, dst, { targetRoot, force = false, alwaysUpdate = false, backupRoot = null, copied = [], skipped = [], backedUp = [] }) {
  assertNoSymlinkAncestors(targetRoot, dst);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const exists = assertNoSymlinkTarget(dst);
  if (exists) {
    if (!force && !alwaysUpdate) {
      skipped.push(dst);
      return false;
    }
    if (!alwaysUpdate && backupRoot) {
      const rel = path.relative(targetRoot, dst);
      const bDst = path.join(backupRoot, rel);
      fs.mkdirSync(path.dirname(bDst), { recursive: true });
      fs.copyFileSync(dst, bDst);
      backedUp.push(bDst);
    }
  }
  fs.copyFileSync(src, dst);
  copied.push(dst);
  return true;
}

export function installOverwatch({
  targetDir = process.cwd(),
  cockpit = null,
  harness = null,
  withDocs = false,
  withTests = false,
  includeLegacy = false,
  dryRun = false,
  force = false,
} = {}) {
  const effectiveCockpit = resolveCockpit(cockpit, harness);
  if (dryRun) {
    const preview = initRepo({ targetDir, cockpit: effectiveCockpit, withDocs, withTests, includeLegacy, dryRun: true, force });
    return {
      ...preview,
      harness: effectiveCockpit,
      copied: [...preview.created, ...preview.updated, ...preview.injected],
    };
  }
  const targetRoot = path.resolve(targetDir);
  assertNoSymlinkTarget(targetRoot);
  const toolsToInstall = resolveToolFilesForCockpit(effectiveCockpit, { includeLegacy });
  const plannedCheck = [
    ...toolsToInstall.map((fn) => `scripts/agent/${fn}`),
    "AGENTS.md",
    ".agent-harness.json",
    MANIFEST_FILENAME,
  ].filter((rel) => force || !fs.existsSync(path.join(targetRoot, rel)) || rel.startsWith("scripts/agent/") || rel === MANIFEST_FILENAME);
  assertGitSafety(targetRoot, plannedCheck, { force });
  fs.mkdirSync(targetRoot, { recursive: true });

  const backupRoot = force ? createBackupDir(targetRoot) : null;
  const copied = [];
  const skipped = [];
  const backedUp = [];
  const ctx = { targetRoot, force, backupRoot, copied, skipped, backedUp };
  const toolsSrc = path.join(HARNESS_ROOT, "tools");
  const toolsDst = path.join(targetRoot, "scripts", "agent");
  const stagedHashes = new Map();
  for (const fn of toolsToInstall) {
    const src = path.join(toolsSrc, fn);
    const dst = path.join(toolsDst, fn);
    copyManagedFileLegacy(src, dst, { ...ctx, alwaysUpdate: true });
    stagedHashes.set(`scripts/agent/${fn}`, sha256File(dst));
  }

  const includeInbox = effectiveCockpit !== "t3" || includeLegacy;
  const gitkeepDirs = includeInbox
    ? ["inbox", path.join("inbox", "_staging"), "archive"]
    : [""];
  for (const sub of gitkeepDirs) {
    const kp = sub ? path.join(targetRoot, "_handoff", sub, ".gitkeep") : path.join(targetRoot, "_handoff", ".gitkeep");
    fs.mkdirSync(path.dirname(kp), { recursive: true });
    assertNoSymlinkTarget(kp);
    if (!fs.existsSync(kp)) fs.writeFileSync(kp, "", "utf8");
  }
  const giPath = path.join(targetRoot, ".gitignore");
  assertNoSymlinkTarget(giPath);
  const existingGi = fs.existsSync(giPath) ? fs.readFileSync(giPath, "utf8") : "";
  const nextGi = computeGitignoreContent(existingGi, { includeInbox });
  if (nextGi.changed) fs.writeFileSync(giPath, nextGi.content, "utf8");

  const tplRoot = path.join(HARNESS_ROOT, "templates");
  const agentsTpl = path.join(tplRoot, effectiveCockpit === "t3" ? "AGENTS.t3.md" : "AGENTS.md");
  copyManagedFileLegacy(agentsTpl, path.join(targetRoot, "AGENTS.md"), ctx);

  const cfgDst = path.join(targetRoot, ".agent-harness.json");
  assertNoSymlinkTarget(cfgDst);
  if (!fs.existsSync(cfgDst) || force) {
    if (fs.existsSync(cfgDst) && force && backupRoot) {
      const bDst = path.join(backupRoot, ".agent-harness.json");
      fs.mkdirSync(path.dirname(bDst), { recursive: true });
      fs.copyFileSync(cfgDst, bDst);
      backedUp.push(bDst);
    }
    const cfgObj = buildConfigObject({ cockpit: effectiveCockpit });
    fs.writeFileSync(cfgDst, `${JSON.stringify(cfgObj, null, 2)}\n`, "utf8");
    copied.push(cfgDst);
  } else {
    skipped.push(cfgDst);
  }

  if (withDocs) {
    const ds = path.join(tplRoot, "docs-scaffold");
    copyManagedFileLegacy(path.join(ds, "GOAL.md"), path.join(targetRoot, "docs", "progress", "GOAL.md"), ctx);
    copyManagedFileLegacy(path.join(ds, "TODO.md"), path.join(targetRoot, "docs", "progress", "TODO.md"), ctx);
    copyManagedFileLegacy(path.join(ds, "operator-words.md"), path.join(targetRoot, "docs", "reference", "requirements", "operator-words.md"), ctx);
    copyManagedFileLegacy(path.join(ds, "requirements-README.md"), path.join(targetRoot, "docs", "reference", "requirements", "README.md"), ctx);
  }
  if (withTests) {
    copyManagedFileLegacy(path.join(tplRoot, "agentScripts.test.mjs"), path.join(targetRoot, "tests", "agentScripts.test.mjs"), ctx);
  }

  for (const [src, relDst] of adapterCopiesForCockpit(effectiveCockpit)) {
    copyManagedFileLegacy(src, path.join(targetRoot, relDst), ctx);
  }

  const manifestObj = buildManifestPayload({
    cockpit: effectiveCockpit,
    toolFiles: toolsToInstall,
    targetRoot,
    existingManifest: null,
    protectedSet: new Set(),
    stagedToolHashes: stagedHashes,
  });
  const manifestPath = path.join(targetRoot, MANIFEST_FILENAME);
  writeTextAtomic(targetRoot, manifestPath, `${JSON.stringify(manifestObj, null, 2)}\n`);
  copied.push(manifestPath);

  const rel = (p) => path.relative(targetRoot, p).replace(/\\/g, "/");
  return {
    version: PACKAGE_VERSION,
    targetRoot,
    cockpit: effectiveCockpit,
    harness: effectiveCockpit,
    manifestPath: MANIFEST_FILENAME,
    backupDir: backedUp.length > 0 && backupRoot ? rel(backupRoot) : null,
    copied: copied.map(rel),
    skipped: skipped.map(rel),
    backedUp: backedUp.map(rel),
  };
}

export function doctorOverwatch({ targetDir = process.cwd(), minSystemFreeGiB } = {}) {
  const targetRoot = path.resolve(targetDir);
  const cfg = loadHarnessConfig(targetRoot);
  const cockpit = cfg.cockpit || "t3";
  const expectedTools = resolveToolFilesForCockpit(cockpit);
  const missingTools = expectedTools.filter((fn) => !fs.existsSync(path.join(targetRoot, "scripts", "agent", fn)));
  const hasInbox = fs.existsSync(path.join(targetRoot, "_handoff", "inbox"));
  const hasStaging = fs.existsSync(path.join(targetRoot, "_handoff", "inbox", "_staging"));
  const hasAgentsMd = fs.existsSync(path.join(targetRoot, "AGENTS.md"));
  const hasSelfRotate = fs.existsSync(path.join(targetRoot, ".agents", "antigravity-self-rotate.ps1"));
  const manifestState = readToolManifest(targetRoot);
  const health = collectHealth(targetRoot, { minSystemFreeGiB });
  const docs = auditDocs(targetRoot);
  const inboxOk = cockpit === "t3" ? true : hasInbox;
  const healthy =
    missingTools.length === 0 &&
    inboxOk &&
    hasAgentsMd &&
    manifestState.valid &&
    !health.diskLow &&
    docs.owUnder15KB &&
    docs.brokenLinks.length === 0 &&
    docs.leaks.length === 0 &&
    docs.encodingIssues.length === 0 &&
    (!docs.forbiddenTerms || docs.forbiddenTerms.length === 0) &&
    (docs.aiPackets ? docs.aiPackets.length === 0 : true);
  return {
    version: PACKAGE_VERSION,
    cockpit,
    healthy,
    targetRoot,
    missingTools,
    hasInbox,
    hasStaging,
    hasAgentsMd,
    hasSelfRotate,
    manifest: {
      present: manifestState.present,
      valid: manifestState.valid,
      error: manifestState.error,
    },
    health,
    docs,
  };
}
