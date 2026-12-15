#!/usr/bin/env node
// Opt-in global T3 Skills sync CLI (zero dependencies, real files only, dry-run by default).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { writeFileAtomicSync } from "./fs-git-safety.mjs";

export const GLOBAL_SKILL_NAMES = Object.freeze([
  "overwatch-orchestrator",
  "overwatch-worker",
  "overwatch-verifier",
  "overwatch-cron-sweep",
  "overwatch-drive-ship",
]);

export const DEFAULT_GLOBAL_SKILLS_REL = ".agents/skills";
export const SKILL_SYNC_MANIFEST = ".overwatch-skills-manifest.json";
export const SKILL_SYNC_MANIFEST_SCHEMA_VERSION = 1;

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;

export const SKILLS_HELP = [
  "Usage: agent-overwatch skills sync [--dry-run] [--apply] [--dir <path>] [--source <path>] [--force] [--redact-paths] [--json]",
  "       agent-overwatch skills list [--source <path>] [--json]",
  "",
  "Opt-in sync for the five canonical global overwatch-* T3 role skills into ~/.agents/skills/ (real files only, zero symlinks).",
  "",
  "Sync flags:",
  "  --dry-run           Preview planned changes without writing (default)",
  "  --apply             Write skill files and update .overwatch-skills-manifest.json",
  "  --dir <path>        Target skills directory (default: ~/.agents/skills or OVERWATCH_SKILLS_DIR)",
  "  --source <path>     Bundled skills source directory (default: package harness/skills)",
  "  --force             Overwrite locally modified managed files (default: preserve them)",
  "  --redact-paths      Replace source, target, and home paths with placeholders in output",
  "  --json              Emit machine-readable JSON",
  "",
  "List flags:",
  "  --source <path>     Bundled skills source directory (default: package harness/skills)",
  "  --json              Emit machine-readable JSON",
  "",
  "Policy:",
  "  - Only the five overwatch-* skill directories are created or updated; unrelated user skills are never touched.",
  "  - Files identical to bundled content are unchanged; missing files are created; manifest-matching files are updated.",
  "  - Locally modified files are preserved with a warning unless --force is passed.",
  "  - Manifest .overwatch-skills-manifest.json records installed SHA-256 hashes inside the target directory.",
  "",
  "Exit codes:",
  "  0  Sync plan, apply, or list succeeded.",
  "  1  Invalid arguments, missing source, invalid manifest, or symlink/path refusal.",
  "",
  "Examples:",
  "  agent-overwatch skills sync --dir <tmp>/skills --json",
  "  agent-overwatch skills sync --apply --json",
  "  agent-overwatch skills list --json",
].join("\n");

function skillsError(code, message) {
  const err = new Error(message);
  err.name = "SkillsSyncError";
  err.code = code;
  return err;
}

function lstatOrNull(targetPath) {
  try {
    return fs.lstatSync(targetPath);
  } catch (err) {
    if (err && err.code === "ENOENT") return null;
    throw err;
  }
}

function sha256Buffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function isPathInsideOrEqual(parentDir, childPath) {
  const rel = path.relative(path.resolve(parentDir), path.resolve(childPath));
  if (rel === "") return true;
  if (path.isAbsolute(rel)) return false;
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !rel.startsWith("../");
}

function assertInside(parentDir, childPath) {
  if (!isPathInsideOrEqual(parentDir, childPath)) {
    throw skillsError("SKILLS_PATH_TRAVERSAL", `Refusing path outside managed skills directory: ${childPath}`);
  }
}

function splitSafeManagedRel(relPath) {
  const text = String(relPath ?? "");
  if (!text || text.includes("\\") || text.includes("\0")) {
    throw skillsError("SKILLS_PATH_TRAVERSAL", `Invalid managed skill path: ${text}`);
  }
  const parts = text.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." || /^[A-Za-z]:/.test(part))) {
    throw skillsError("SKILLS_PATH_TRAVERSAL", `Invalid managed skill path: ${text}`);
  }
  return parts;
}

function defaultSourceCandidates() {
  return [
    path.resolve(MODULE_DIR, "..", "skills"),
    path.resolve(MODULE_DIR, "..", "..", "harness", "skills"),
  ];
}

export function resolveDefaultSkillsDir(env = process.env, homedir = os.homedir()) {
  const envObj = env && typeof env === "object" ? env : {};
  const override = typeof envObj.OVERWATCH_SKILLS_DIR === "string" ? envObj.OVERWATCH_SKILLS_DIR.trim() : "";
  if (override) return path.resolve(override);
  const home = typeof homedir === "string" && homedir.trim() ? homedir.trim() : os.homedir();
  return path.resolve(home, DEFAULT_GLOBAL_SKILLS_REL);
}

export function resolveBundledSkillsSource(overrideDir) {
  if (overrideDir !== undefined && overrideDir !== null && String(overrideDir).trim() !== "") {
    return path.resolve(String(overrideDir).trim());
  }
  for (const candidate of defaultSourceCandidates()) {
    try {
      const stat = fs.statSync(candidate);
      if (stat.isDirectory()) return candidate;
    } catch {}
  }
  return defaultSourceCandidates()[0];
}

function assertSourceDirectory(sourceDir) {
  const stat = lstatOrNull(sourceDir);
  if (!stat) throw skillsError("SKILLS_SOURCE_MISSING", `Bundled skills source not found: ${sourceDir}`);
  if (stat.isSymbolicLink()) throw skillsError("SKILLS_SYMLINK_REFUSED", `Bundled skills source must not be a symbolic link: ${sourceDir}`);
  if (!stat.isDirectory()) throw skillsError("SKILLS_SOURCE_INVALID", `Bundled skills source must be a directory: ${sourceDir}`);
}

function collectSkillFiles(sourceDir, skillName) {
  const skillDir = path.join(sourceDir, skillName);
  const stat = lstatOrNull(skillDir);
  if (!stat) return null;
  if (stat.isSymbolicLink()) throw skillsError("SKILLS_SYMLINK_REFUSED", `Skill directory must not be a symbolic link: ${skillName}`);
  if (!stat.isDirectory()) throw skillsError("SKILLS_SOURCE_INVALID", `Skill path must be a directory: ${skillName}`);
  const files = [];
  const walk = (absDir, relPrefix) => {
    const names = fs.readdirSync(absDir, { withFileTypes: true })
      .map((entry) => entry.name)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const name of names) {
      const absPath = path.join(absDir, name);
      const entryStat = fs.lstatSync(absPath);
      const rel = `${relPrefix}${name}`;
      if (entryStat.isSymbolicLink()) {
        throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link in bundled skill "${skillName}/${rel}".`);
      }
      if (entryStat.isDirectory()) {
        walk(absPath, `${rel}/`);
        continue;
      }
      if (!entryStat.isFile()) {
        throw skillsError("SKILLS_SOURCE_INVALID", `Unsupported entry in bundled skill "${skillName}/${rel}".`);
      }
      files.push(rel);
    }
  };
  walk(skillDir, "");
  if (!files.includes("SKILL.md")) {
    throw skillsError("SKILLS_SKILL_INVALID", `Bundled skill "${skillName}" is missing SKILL.md.`);
  }
  files.sort();
  return files;
}

function parseFrontmatterDescription(text) {
  const match = String(text || "").match(/^description:\s*(.+)$/m);
  if (!match) return null;
  const raw = match[1].trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1);
  }
  return raw;
}

export function listBundledSkills({ sourceDir = null } = {}) {
  const resolved = resolveBundledSkillsSource(sourceDir);
  assertSourceDirectory(resolved);
  const skills = [];
  for (const name of GLOBAL_SKILL_NAMES) {
    const files = collectSkillFiles(resolved, name);
    if (!files) continue;
    let bundleBytes = 0;
    for (const file of files) {
      bundleBytes += fs.lstatSync(path.join(resolved, name, ...file.split("/"))).size;
    }
    const skillBuffer = fs.readFileSync(path.join(resolved, name, "SKILL.md"));
    const skillText = skillBuffer.toString("utf8");
    const lines = skillText.replace(/\r\n/g, "\n").split("\n").length - 1;
    skills.push({
      name,
      description: parseFrontmatterDescription(skillText),
      files,
      fileCount: files.length,
      lines,
      bytes: skillBuffer.length,
      bundleBytes,
    });
  }
  return skills;
}

function inspectTargetRoot(targetDir) {
  const stat = lstatOrNull(targetDir);
  if (!stat) return { exists: false };
  if (stat.isSymbolicLink()) {
    throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link skills target directory: ${targetDir}`);
  }
  if (!stat.isDirectory()) {
    throw skillsError("SKILLS_TARGET_INVALID", `Skills target must be a directory: ${targetDir}`);
  }
  return { exists: true };
}

function inspectTargetFile(targetDir, relPath) {
  const parts = splitSafeManagedRel(relPath);
  let current = targetDir;
  for (let index = 0; index < parts.length - 1; index++) {
    current = path.join(current, parts[index]);
    const stat = lstatOrNull(current);
    if (!stat) return { exists: false };
    if (stat.isSymbolicLink()) {
      throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link inside skills target: ${current}`);
    }
    if (!stat.isDirectory()) {
      throw skillsError("SKILLS_TARGET_INVALID", `Expected directory inside skills target: ${current}`);
    }
  }
  const fullPath = path.join(targetDir, ...parts);
  assertInside(targetDir, fullPath);
  const stat = lstatOrNull(fullPath);
  if (!stat) return { exists: false };
  if (stat.isSymbolicLink()) {
    throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link target file: ${fullPath}`);
  }
  if (!stat.isFile()) {
    throw skillsError("SKILLS_TARGET_INVALID", `Target skill path must be a regular file: ${fullPath}`);
  }
  return { exists: true, path: fullPath };
}

function readManifestState(targetDir) {
  const manifestPath = path.join(targetDir, SKILL_SYNC_MANIFEST);
  const stat = lstatOrNull(manifestPath);
  if (!stat) return { present: false, raw: null, files: {}, manifestPath };
  if (stat.isSymbolicLink()) {
    throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link skills manifest: ${manifestPath}`);
  }
  if (!stat.isFile()) {
    throw skillsError("SKILLS_MANIFEST_INVALID", `Skills manifest must be a regular file: ${manifestPath}`);
  }
  const raw = fs.readFileSync(manifestPath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (err) {
    throw skillsError("SKILLS_MANIFEST_INVALID", `Malformed skills manifest (${manifestPath}): ${err && err.message ? err.message : String(err)}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw skillsError("SKILLS_MANIFEST_INVALID", `Skills manifest root must be a JSON object: ${manifestPath}`);
  }
  if (!parsed.files || typeof parsed.files !== "object" || Array.isArray(parsed.files)) {
    throw skillsError("SKILLS_MANIFEST_INVALID", `Skills manifest must contain a files object: ${manifestPath}`);
  }
  const files = {};
  for (const [relPath, hash] of Object.entries(parsed.files)) {
    splitSafeManagedRel(relPath);
    if (typeof hash !== "string" || !SHA256_HEX_RE.test(hash)) {
      throw skillsError("SKILLS_MANIFEST_INVALID", `Invalid SHA-256 for "${relPath}" in skills manifest: ${manifestPath}`);
    }
    files[relPath] = hash.toLowerCase();
  }
  return { present: true, raw, files, manifestPath };
}

function buildManifestFiles(operations) {
  const files = {};
  for (const op of operations) {
    if (op.action === "preserve") {
      if (op.manifestSha256) files[op.rel] = op.manifestSha256;
      continue;
    }
    files[op.rel] = op.bundledSha256;
  }
  const sorted = {};
  for (const key of Object.keys(files).sort()) sorted[key] = files[key];
  return sorted;
}

function buildManifestContent(skills, operations) {
  const payload = {
    schemaVersion: SKILL_SYNC_MANIFEST_SCHEMA_VERSION,
    generator: "agent-overwatch skills sync",
    skills: [...skills],
    files: buildManifestFiles(operations),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function planSkillsSync({
  sourceDir = null,
  targetDir = null,
  force = false,
  env = process.env,
  homedir = os.homedir(),
} = {}) {
  const resolvedSource = resolveBundledSkillsSource(sourceDir);
  const resolvedTarget = targetDir !== null && targetDir !== undefined && String(targetDir).trim() !== ""
    ? path.resolve(String(targetDir).trim())
    : resolveDefaultSkillsDir(env, homedir);
  assertSourceDirectory(resolvedSource);
  const targetRootState = inspectTargetRoot(resolvedTarget);
  const manifestState = targetRootState.exists
    ? readManifestState(resolvedTarget)
    : { present: false, raw: null, files: {}, manifestPath: path.join(resolvedTarget, SKILL_SYNC_MANIFEST) };

  const skills = [];
  const operations = [];
  const warnings = [];
  for (const skillName of GLOBAL_SKILL_NAMES) {
    const files = collectSkillFiles(resolvedSource, skillName);
    if (!files) continue;
    skills.push(skillName);
    for (const file of files) {
      const rel = `${skillName}/${file}`;
      splitSafeManagedRel(rel);
      const sourcePath = path.join(resolvedSource, skillName, ...file.split("/"));
      const targetPath = path.join(resolvedTarget, skillName, ...file.split("/"));
      assertInside(resolvedTarget, targetPath);
      const sourceStat = lstatOrNull(sourcePath);
      if (!sourceStat || sourceStat.isSymbolicLink() || !sourceStat.isFile()) {
        throw skillsError("SKILLS_SOURCE_INVALID", `Bundled skill file must be a regular file: ${rel}`);
      }
      const bundledSha256 = sha256Buffer(fs.readFileSync(sourcePath));
      const manifestSha256 = Object.prototype.hasOwnProperty.call(manifestState.files, rel) ? manifestState.files[rel] : null;
      const targetFile = inspectTargetFile(resolvedTarget, rel);
      let installedSha256 = null;
      let action;
      let reason;
      if (!targetFile.exists) {
        action = "create";
        reason = "missing";
      } else {
        installedSha256 = sha256Buffer(fs.readFileSync(targetFile.path));
        if (installedSha256 === bundledSha256) {
          action = "unchanged";
          reason = "identical to bundled skill file";
        } else if (manifestSha256 && installedSha256 === manifestSha256) {
          action = "update";
          reason = "matches previous manifest hash; bundled content changed";
        } else if (force) {
          action = "overwrite";
          reason = "locally modified; forced overwrite";
        } else {
          action = "preserve";
          reason = manifestSha256
            ? "locally modified; differs from bundled content and manifest hash"
            : "existing file differs from bundled content with no manifest record";
        }
      }
      operations.push({
        skill: skillName,
        file,
        rel,
        action,
        reason,
        bundledSha256,
        installedSha256,
        manifestSha256,
        forced: action === "overwrite",
        sourcePath,
        targetPath,
      });
      if (action === "preserve") {
        warnings.push(`${rel}: ${reason}; preserved (use --force to overwrite).`);
      }
    }
  }
  if (skills.length === 0) {
    throw skillsError("SKILLS_SOURCE_EMPTY", `No canonical overwatch-* skills found in bundled source: ${resolvedSource}`);
  }

  const counts = { create: 0, update: 0, unchanged: 0, preserve: 0, overwrite: 0, total: operations.length };
  for (const op of operations) counts[op.action] += 1;
  const manifestContent = buildManifestContent(skills, operations);
  const manifestAction = !manifestState.present
    ? "create"
    : (manifestState.raw === manifestContent ? "unchanged" : "update");
  const conflicts = operations.filter((op) => op.action === "preserve").map((op) => op.rel);

  return {
    ok: true,
    force: Boolean(force),
    sourceDir: resolvedSource,
    targetDir: resolvedTarget,
    manifestPath: manifestState.manifestPath,
    skills,
    operations,
    counts,
    conflicts,
    warnings,
    manifest: {
      rel: SKILL_SYNC_MANIFEST,
      path: manifestState.manifestPath,
      action: manifestAction,
      fileCount: Object.keys(buildManifestFiles(operations)).length,
    },
  };
}

function ensureTargetRootForWrite(targetDir) {
  const stat = lstatOrNull(targetDir);
  if (!stat) {
    fs.mkdirSync(targetDir, { recursive: true });
  } else if (stat.isSymbolicLink()) {
    throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link skills target directory: ${targetDir}`);
  } else if (!stat.isDirectory()) {
    throw skillsError("SKILLS_TARGET_INVALID", `Skills target must be a directory: ${targetDir}`);
  }
}

function ensureDirectoriesInsideTarget(targetDir, parts) {
  let current = targetDir;
  for (const part of parts) {
    current = path.join(current, part);
    assertInside(targetDir, current);
    const stat = lstatOrNull(current);
    if (!stat) {
      fs.mkdirSync(current);
    } else if (stat.isSymbolicLink()) {
      throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link inside skills target: ${current}`);
    } else if (!stat.isDirectory()) {
      throw skillsError("SKILLS_TARGET_INVALID", `Expected directory inside skills target: ${current}`);
    }
  }
}

function redactString(value, pairs) {
  let output = String(value);
  for (const [needle, replacement] of pairs) {
    if (!needle) continue;
    output = output.split(needle).join(replacement);
    const posix = needle.replace(/\\/g, "/");
    if (posix !== needle) output = output.split(posix).join(replacement);
  }
  return output;
}

function redactDeep(value, pairs) {
  if (typeof value === "string") return redactString(value, pairs);
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, pairs));
  if (value && typeof value === "object") {
    const output = {};
    for (const [key, entry] of Object.entries(value)) output[key] = redactDeep(entry, pairs);
    return output;
  }
  return value;
}

function redactSyncResult(result, { sourceDir, targetDir, homedir }) {
  const pairs = [
    [path.join(targetDir, SKILL_SYNC_MANIFEST), "<skills-dir>/.overwatch-skills-manifest.json"],
    [targetDir, "<skills-dir>"],
    [sourceDir, "<skills-source>"],
  ];
  if (homedir && String(homedir).trim()) pairs.push([path.resolve(String(homedir).trim()), "<home>"]);
  pairs.sort((a, b) => b[0].length - a[0].length);
  return redactDeep(result, pairs);
}

export function syncGlobalSkills({
  sourceDir = null,
  targetDir = null,
  apply = false,
  force = false,
  redactPaths = false,
  env = process.env,
  homedir = os.homedir(),
} = {}) {
  const shouldApply = Boolean(apply);
  const plan = planSkillsSync({ sourceDir, targetDir, force, env, homedir });
  const result = {
    ...plan,
    applied: shouldApply,
    dryRun: !shouldApply,
  };
  if (shouldApply) {
    const targetRoot = plan.targetDir;
    ensureTargetRootForWrite(targetRoot);
    for (const op of plan.operations) {
      if (op.action !== "create" && op.action !== "update" && op.action !== "overwrite") continue;
      const parts = splitSafeManagedRel(op.rel);
      const destination = path.join(targetRoot, ...parts);
      assertInside(targetRoot, destination);
      ensureDirectoriesInsideTarget(targetRoot, parts.slice(0, -1));
      const existingStat = lstatOrNull(destination);
      if (existingStat && existingStat.isSymbolicLink()) {
        throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link target file: ${destination}`);
      }
      if (existingStat && !existingStat.isFile()) {
        throw skillsError("SKILLS_TARGET_INVALID", `Target skill path must be a regular file: ${destination}`);
      }
      const sourceStat = lstatOrNull(op.sourcePath);
      if (!sourceStat || sourceStat.isSymbolicLink() || !sourceStat.isFile()) {
        throw skillsError("SKILLS_SOURCE_INVALID", `Bundled skill file must remain a regular file: ${op.rel}`);
      }
      writeFileAtomicSync(destination, fs.readFileSync(op.sourcePath));
    }
    const manifestState = readManifestState(targetRoot);
    const manifestContent = buildManifestContent(plan.skills, plan.operations);
    if (!manifestState.present || manifestState.raw !== manifestContent) {
      const manifestPath = path.join(targetRoot, SKILL_SYNC_MANIFEST);
      const manifestStat = lstatOrNull(manifestPath);
      if (manifestStat && manifestStat.isSymbolicLink()) {
        throw skillsError("SKILLS_SYMLINK_REFUSED", `Refusing symbolic link skills manifest: ${manifestPath}`);
      }
      if (manifestStat && !manifestStat.isFile()) {
        throw skillsError("SKILLS_MANIFEST_INVALID", `Skills manifest must be a regular file: ${manifestPath}`);
      }
      writeFileAtomicSync(manifestPath, manifestContent, { encoding: "utf8" });
    }
  }
  return redactPaths
    ? redactSyncResult(result, { sourceDir: plan.sourceDir, targetDir: plan.targetDir, homedir })
    : result;
}

function requireSkillsFlagValue(args, index, flag) {
  const value = args[index + 1];
  if (value === undefined || value === "" || value.startsWith("-")) {
    throw skillsError("SKILLS_INVALID_ARGS", `Missing value for ${flag}. Run "agent-overwatch skills --help" for usage.`);
  }
  return value;
}

function parseSkillsCliArgs(argv) {
  const args = Array.isArray(argv) ? argv.map((item) => String(item)) : [];
  const dashIndex = args.indexOf("--");
  const beforeDash = dashIndex === -1 ? args : args.slice(0, dashIndex);
  if (beforeDash.includes("-h") || beforeDash.includes("--help")) return { help: true };
  if (args.length === 0) {
    throw skillsError("SKILLS_INVALID_ARGS", 'Missing skills subcommand. Use "skills sync" or "skills list".');
  }
  const sub = args[0];
  if (sub !== "sync" && sub !== "list") {
    throw skillsError("SKILLS_INVALID_ARGS", `Unknown skills subcommand "${sub}". Expected "sync" or "list".`);
  }
  const opts = {
    sub,
    json: false,
    apply: false,
    dryRun: false,
    force: false,
    redactPaths: false,
    dir: null,
    source: null,
  };
  for (let index = 1; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--") {
      const trailing = args.slice(index + 1);
      if (trailing.length > 0) throw skillsError("SKILLS_INVALID_ARGS", `Unexpected positional argument "${trailing[0]}".`);
      break;
    }
    if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--source") {
      opts.source = requireSkillsFlagValue(args, index++, arg);
    } else if (arg === "--dir" && sub === "sync") {
      opts.dir = requireSkillsFlagValue(args, index++, arg);
    } else if (sub === "sync" && (arg === "--apply" || arg === "--dry-run" || arg === "--force" || arg === "--redact-paths")) {
      if (arg === "--apply") opts.apply = true;
      else if (arg === "--dry-run") opts.dryRun = true;
      else if (arg === "--force") opts.force = true;
      else opts.redactPaths = true;
    } else {
      throw skillsError("SKILLS_INVALID_ARGS", `Unknown or unsupported option "${arg}" for "skills ${sub}".`);
    }
  }
  if (sub === "sync" && opts.apply && opts.dryRun) {
    throw skillsError("SKILLS_INVALID_ARGS", "Cannot combine --apply and --dry-run.");
  }
  if (sub === "sync") opts.apply = opts.apply && !opts.dryRun;
  return opts;
}

function formatSkillsSyncResult(result) {
  const lines = [];
  lines.push(`Agent Overwatch skills sync (${result.dryRun ? "DRY RUN" : "APPLIED"}) - ${result.targetDir}`);
  lines.push(`Source: ${result.sourceDir}`);
  for (const op of result.operations) {
    lines.push(`  [${op.action.toUpperCase()}] ${op.rel}${op.reason ? ` - ${op.reason}` : ""}`);
  }
  const hashLabel = result.manifest.fileCount === 1 ? "file hash" : "file hashes";
  lines.push(`Manifest: ${result.manifest.rel} (${result.manifest.action}, ${result.manifest.fileCount} ${hashLabel})`);
  lines.push(
    `Summary: create=${result.counts.create} update=${result.counts.update} unchanged=${result.counts.unchanged} preserve=${result.counts.preserve} overwrite=${result.counts.overwrite} total=${result.counts.total}`,
  );
  for (const warning of result.warnings || []) lines.push(`  WARNING: ${warning}`);
  if (result.dryRun) lines.push("Dry-run only - no files were written. Re-run with --apply to write changes.");
  return lines.join("\n");
}

function formatSkillsListResult(result) {
  const lines = [`Bundled global skills (${result.count}) - ${result.sourceDir}`];
  for (const skill of result.skills) {
    lines.push(`  - ${skill.name} (${skill.lines} lines, ${skill.bytes} bytes, ${skill.fileCount} files)`);
    if (skill.description) lines.push(`      ${skill.description}`);
  }
  if (result.skills.length === 0) lines.push("  (none found)");
  return lines.join("\n");
}

export function runSkillsCli(argv = [], io = {}) {
  const out = io.out || io.log || console.log;
  const errOut = io.err || console.error;
  const args = Array.isArray(argv) ? argv.map((item) => String(item)) : [];
  const dashIndex = args.indexOf("--");
  const beforeDash = dashIndex === -1 ? args : args.slice(0, dashIndex);
  const wantsJson = beforeDash.includes("--json");
  try {
    const opts = parseSkillsCliArgs(args);
    if (opts.help) {
      out(SKILLS_HELP);
      return 0;
    }
    if (opts.sub === "sync") {
      const result = syncGlobalSkills({
        sourceDir: opts.source,
        targetDir: opts.dir,
        apply: opts.apply,
        force: opts.force,
        redactPaths: opts.redactPaths,
      });
      if (opts.json) out(JSON.stringify(result, null, 2));
      else out(formatSkillsSyncResult(result));
      return 0;
    }
    const sourceDir = resolveBundledSkillsSource(opts.source);
    const skills = listBundledSkills({ sourceDir });
    const result = { ok: true, command: "list", sourceDir, count: skills.length, skills };
    if (opts.json) out(JSON.stringify(result, null, 2));
    else out(formatSkillsListResult(result));
    return 0;
  } catch (err) {
    const code = err && err.code ? String(err.code) : "SKILLS_SYNC_ERROR";
    let message = err && err.message ? err.message : String(err);
    if (beforeDash.includes("--redact-paths")) {
      message = redactCliErrorPaths(message, args);
    }
    if (wantsJson) errOut(JSON.stringify({ status: "error", ok: false, code, message }, null, 2));
    else errOut(`Error [${code}]: ${message}`);
    return 1;
  }
}

function redactCliErrorPaths(message, args) {
  const pairs = [];
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--dir") pairs.push([args[index + 1], "<skills-dir>"]);
    if (args[index] === "--source") pairs.push([args[index + 1], "<skills-source>"]);
  }
  const home = os.homedir();
  if (home) pairs.push([home, "<home>"]);
  const valid = pairs
    .filter(([needle]) => typeof needle === "string" && needle.length > 0)
    .map(([needle, replacement]) => [path.resolve(needle), replacement])
    .sort((a, b) => b[0].length - a[0].length);
  return redactString(message, valid);
}
