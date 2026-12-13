import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditDocs } from "../harness/tools/audit-guard.mjs";
import { collectHealth } from "../harness/tools/inbox-watchdog.mjs";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./version.mjs";

export { PACKAGE_NAME, PACKAGE_VERSION };
export const BACKUP_RELATIVE = ".temp/agent-overwatch-backups";
export const VALID_HARNESSES = new Set(["opencode", "antigravity", "claude-code", "kilo", "codex", "generic", "all"]);

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HARNESS_ROOT = path.join(PKG_ROOT, "harness");
export const TOOL_FILES = [
  "harness-config.mjs",
  "privacy-scan.mjs",
  "inbox-watchdog.mjs",
  "query-reqs.mjs",
  "code-outline.mjs",
  "record-prompt.mjs",
  "audit-guard.mjs",
  "opencode-ctl.mjs",
  "t3-ctl.mjs",
  "swarm-plan.mjs",
  "drive-code-sync.mjs",
  "overwatch.mjs",
];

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

function copyManagedFile(src, dst, { targetRoot, force = false, alwaysUpdate = false, backupRoot = null, copied = [], skipped = [], backedUp = [] }) {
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

function ensureGitignoreBlock(targetRoot) {
  const giPath = path.join(targetRoot, ".gitignore");
  assertNoSymlinkTarget(giPath);
  const existing = fs.existsSync(giPath) ? fs.readFileSync(giPath, "utf8") : "";
  const additions = [];
  if (!existing.includes(".cache/")) additions.push(".cache/");
  if (!existing.includes(".temp/")) additions.push(".temp/");
  if (!existing.includes("/_handoff/*")) {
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
  if (additions.length > 0) {
    const next = `${existing.trimEnd()}${existing.trim() ? "\n\n" : ""}# Agent Overwatch runtime & handoff state\n${additions.join("\n")}\n`;
    fs.writeFileSync(giPath, next, "utf8");
  }
}

export function installOverwatch({
  targetDir = process.cwd(),
  harness = "generic",
  withDocs = false,
  force = false,
} = {}) {
  if (!VALID_HARNESSES.has(harness)) {
    throw new Error(`Unsupported --harness "${harness}". Expected one of: ${[...VALID_HARNESSES].join(", ")}`);
  }
  const targetRoot = path.resolve(targetDir);
  assertNoSymlinkTarget(targetRoot);
  fs.mkdirSync(targetRoot, { recursive: true });

  const backupRoot = force ? createBackupDir(targetRoot) : null;
  const copied = [];
  const skipped = [];
  const backedUp = [];
  const ctx = { targetRoot, force, backupRoot, copied, skipped, backedUp };

  const toolsSrc = path.join(HARNESS_ROOT, "tools");
  const toolsDst = path.join(targetRoot, "scripts", "agent");
  for (const fn of TOOL_FILES) {
    copyManagedFile(path.join(toolsSrc, fn), path.join(toolsDst, fn), { ...ctx, alwaysUpdate: true });
  }

  for (const sub of ["inbox", path.join("inbox", "_staging"), "archive"]) {
    const kp = path.join(targetRoot, "_handoff", sub, ".gitkeep");
    fs.mkdirSync(path.dirname(kp), { recursive: true });
    assertNoSymlinkTarget(kp);
    if (!fs.existsSync(kp)) fs.writeFileSync(kp, "", "utf8");
  }
  ensureGitignoreBlock(targetRoot);

  const tplRoot = path.join(HARNESS_ROOT, "templates");
  copyManagedFile(path.join(tplRoot, "AGENTS.md"), path.join(targetRoot, "AGENTS.md"), ctx);
  copyManagedFile(path.join(tplRoot, ".agent-harness.example.json"), path.join(targetRoot, ".agent-harness.json"), ctx);

  if (withDocs) {
    const ds = path.join(tplRoot, "docs-scaffold");
    copyManagedFile(path.join(ds, "GOAL.md"), path.join(targetRoot, "docs", "progress", "GOAL.md"), ctx);
    copyManagedFile(path.join(ds, "TODO.md"), path.join(targetRoot, "docs", "progress", "TODO.md"), ctx);
    copyManagedFile(path.join(ds, "operator-words.md"), path.join(targetRoot, "docs", "reference", "requirements", "operator-words.md"), ctx);
    copyManagedFile(path.join(ds, "requirements-README.md"), path.join(targetRoot, "docs", "reference", "requirements", "README.md"), ctx);
  }

  const adpRoot = path.join(HARNESS_ROOT, "adapters");
  if (harness === "opencode" || harness === "all") {
    copyManagedFile(path.join(adpRoot, "opencode", "opencode.json"), path.join(targetRoot, ".opencode", "opencode.json"), ctx);
    copyManagedFile(path.join(adpRoot, "opencode", "agents", "explorer.md"), path.join(targetRoot, ".opencode", "agents", "explorer.md"), ctx);
    copyManagedFile(path.join(adpRoot, "opencode", "agents", "implementer.md"), path.join(targetRoot, ".opencode", "agents", "implementer.md"), ctx);
    copyManagedFile(path.join(adpRoot, "opencode", "agents", "verifier.md"), path.join(targetRoot, ".opencode", "agents", "verifier.md"), ctx);
  }
  if (harness === "antigravity" || harness === "all") {
    copyManagedFile(path.join(adpRoot, "antigravity", "antigravity-goal-bootstrap.md"), path.join(targetRoot, ".agents", "antigravity-goal-bootstrap.md"), ctx);
    copyManagedFile(path.join(adpRoot, "antigravity", "antigravity-self-rotate.ps1"), path.join(targetRoot, ".agents", "antigravity-self-rotate.ps1"), ctx);
    copyManagedFile(path.join(adpRoot, "antigravity", "antigravity-self-rotate.sh"), path.join(targetRoot, ".agents", "antigravity-self-rotate.sh"), ctx);
  }
  if (harness === "claude-code" || harness === "all") {
    copyManagedFile(path.join(adpRoot, "claude-code", "CLAUDE.md"), path.join(targetRoot, "CLAUDE.md"), ctx);
    copyManagedFile(path.join(adpRoot, "claude-code", "agents", "explorer.md"), path.join(targetRoot, ".claude", "agents", "explorer.md"), ctx);
    copyManagedFile(path.join(adpRoot, "claude-code", "agents", "implementer.md"), path.join(targetRoot, ".claude", "agents", "implementer.md"), ctx);
    copyManagedFile(path.join(adpRoot, "claude-code", "agents", "verifier.md"), path.join(targetRoot, ".claude", "agents", "verifier.md"), ctx);
  }
  if (harness === "kilo" || harness === "all") {
    copyManagedFile(path.join(adpRoot, "kilo", "agent", "explorer.md"), path.join(targetRoot, ".kilo", "agent", "explorer.md"), ctx);
    copyManagedFile(path.join(adpRoot, "kilo", "agent", "implementer.md"), path.join(targetRoot, ".kilo", "agent", "implementer.md"), ctx);
    copyManagedFile(path.join(adpRoot, "kilo", "agent", "verifier.md"), path.join(targetRoot, ".kilo", "agent", "verifier.md"), ctx);
  }

  const rel = (p) => path.relative(targetRoot, p).replace(/\\/g, "/");
  return {
    version: PACKAGE_VERSION,
    targetRoot,
    harness,
    backupDir: backedUp.length > 0 && backupRoot ? rel(backupRoot) : null,
    copied: copied.map(rel),
    skipped: skipped.map(rel),
    backedUp: backedUp.map(rel),
  };
}

export function doctorOverwatch({ targetDir = process.cwd(), minSystemFreeGiB } = {}) {
  const targetRoot = path.resolve(targetDir);
  const missingTools = TOOL_FILES.filter((fn) => !fs.existsSync(path.join(targetRoot, "scripts", "agent", fn)));
  const hasInbox = fs.existsSync(path.join(targetRoot, "_handoff", "inbox"));
  const hasStaging = fs.existsSync(path.join(targetRoot, "_handoff", "inbox", "_staging"));
  const hasAgentsMd = fs.existsSync(path.join(targetRoot, "AGENTS.md"));
  const hasSelfRotate = fs.existsSync(path.join(targetRoot, ".agents", "antigravity-self-rotate.ps1"));
  const health = collectHealth(targetRoot, { minSystemFreeGiB });
  const docs = auditDocs(targetRoot);
  const healthy =
    missingTools.length === 0 &&
    hasInbox &&
    hasAgentsMd &&
    !health.diskLow &&
    docs.owUnder15KB &&
    docs.brokenLinks.length === 0 &&
    docs.leaks.length === 0 &&
    docs.encodingIssues.length === 0 &&
    (docs.aiPackets ? docs.aiPackets.length === 0 : true);
  return {
    version: PACKAGE_VERSION,
    healthy,
    targetRoot,
    missingTools,
    hasInbox,
    hasStaging,
    hasAgentsMd,
    hasSelfRotate,
    health,
    docs,
  };
}
