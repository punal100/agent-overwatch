#!/usr/bin/env node
// Shared harness-agnostic configuration & runtime identity helpers (zero dependencies).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const GENERIC_NAMES = new Set(["user", "admin", "administrator", "root", "runner", "ubuntu", "git", "dev", "test"]);

export function isMainModule(importMetaUrl) {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(path.resolve(process.argv[1]));
    const b = fs.realpathSync(path.resolve(fileURLToPath(importMetaUrl)));
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    const a = path.resolve(process.argv[1]);
    const b = path.resolve(fileURLToPath(importMetaUrl));
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
}

export const DEFAULT_HARNESS_CONFIG = {
  maxOperatorWordsBytes: 15360,
  archiveHysteresisBytes: 15360,
  archiveWatermarkBytes: 10752,
  minSystemFreeGiB: 25.0,
  minPacketAgeSec: 30,
  stalePacketWarnSec: 300,
  stagingDraftWarnSec: 900,
  inboxUnreadWarnSec: 300,
  permissionDwellSec: 20,
  tokenPressureYellow: 180000,
  tokenPressureRed: 220000,
  agentAgeWarnMin: 150,
  driveSyncMaxMiB: 250,
  driveSyncWaitSec: 0,
  driveIndexMaxAgeHours: 24,
  docScanDirs: ["docs"],
  extraSpecDocs: [],
  standingPureDocs: [
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
    "docs/reference/requirements/operator-words.md",
    "docs/reference/requirements/README.md",
  ],
  autoIncludeRequirementDocsAsStanding: true,
  forbiddenArtifactExts: [".onnx", ".pt", ".safetensors", ".db", ".sqlite", ".log", ".mp4", ".mkv", ".avi"],
  forbiddenPathRegexes: [],
  allowedArtifactExceptions: [],
  uiTokensFile: null,
  uiScanDirs: [],
  uiCssDiffRegex: null,
  minUiFontPx: 12,
  cmakeGateScripts: [],
  extraLeakRegexes: [],
};

export function loadHarnessConfig(repoRoot) {
  const cfgPath = path.join(repoRoot, ".agent-harness.json");
  let userCfg = {};
  if (fs.existsSync(cfgPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8").replace(/^\uFEFF/, ""));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Root JSON value must be an object.");
      }
      userCfg = parsed;
    } catch (err) {
      throw new Error(`Invalid JSON in ${cfgPath}: ${err && err.message ? err.message : String(err)}`);
    }
  }
  const merged = { ...DEFAULT_HARNESS_CONFIG, ...userCfg };
  if (merged.autoIncludeRequirementDocsAsStanding) {
    const set = new Set(merged.standingPureDocs);
    for (const sub of ["docs/reference/requirements", "docs/reference/requirements/operator-words-archive"]) {
      const d = path.join(repoRoot, sub);
      if (fs.existsSync(d)) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          if (e.isFile() && e.name.endsWith(".md")) set.add(`${sub}/${e.name}`);
        }
      }
    }
    merged.standingPureDocs = [...set];
  }
  return merged;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function detectOperatorIdentities(repoRoot) {
  const candidates = new Set();
  try {
    const u = os.userInfo().username;
    if (u) candidates.add(u.trim());
  } catch {}
  for (const envKey of ["USERNAME", "USER"]) {
    if (process.env[envKey]) candidates.add(process.env[envKey].trim());
  }
  try {
    const gitName = execFileSync("git", ["config", "user.name"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (gitName) candidates.add(gitName);
  } catch {}

  const regexes = [];
  for (const name of candidates) {
    if (!name || name.length < 4 || GENERIC_NAMES.has(name.toLowerCase())) continue;
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      regexes.push(new RegExp(parts.map(escapeRegex).join("\\s*"), "gi"));
    } else if (name.length >= 5) {
      regexes.push(new RegExp(`\\b${escapeRegex(name)}\\b`, "gi"));
    }
  }
  return regexes;
}
