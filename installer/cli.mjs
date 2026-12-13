import {
  installOverwatch,
  initRepo,
  adoptRepo,
  upgradeRepo,
  doctorOverwatch,
  formatLifecycleResult,
  GitSafetyError,
} from "./install.mjs";
import { PACKAGE_VERSION, getVersionPayload } from "./version.mjs";

export const HELP_TEXT = `Agent Overwatch v${PACKAGE_VERSION}

Usage:
  agent-overwatch init [--repo|--target <dir>] [--cockpit t3|opencode|antigravity|claude-code|kilo|codex|generic|all] [--harness <name>] [--with-docs] [--with-tests] [--include-legacy] [--dry-run] [--force] [--json]
  agent-overwatch adopt [--repo|--target <dir>] [--cockpit <name>] [--harness <name>] [--include-legacy] [--dry-run | --apply] [--force] [--json]
  agent-overwatch upgrade [--repo|--target <dir>] [--cockpit <name>] [--harness <name>] [--include-legacy] [--dry-run | --apply] [--force] [--json]
  agent-overwatch doctor [--repo|--target <dir>] [--min-free-gib <N>]
  agent-overwatch version [--json]
  agent-overwatch --version | -v
  agent-overwatch --help | -h
`;

function requireFlagValue(argv, idx, flag) {
  const val = argv[idx + 1];
  if (val === undefined || val.startsWith("-")) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return val;
}

export function runCli(argv = process.argv.slice(2), { log = console.log, err = console.error } = {}) {
  if (argv.length === 0 || argv.includes("-h") || argv.includes("--help")) {
    log(HELP_TEXT.trim());
    return 0;
  }
  if (argv.length === 1 && (argv[0] === "-v" || argv[0] === "--version")) {
    log(PACKAGE_VERSION);
    return 0;
  }

  const sub = argv[0];
  if (sub === "version") {
    let asJson = false;
    for (let i = 1; i < argv.length; i++) {
      if (argv[i] === "--json") asJson = true;
      else throw new Error(`Unknown option "${argv[i]}" for "version". Expected "--json".`);
    }
    log(asJson ? JSON.stringify(getVersionPayload(), null, 2) : PACKAGE_VERSION);
    return 0;
  }

  if (!["init", "adopt", "upgrade", "doctor", "status"].includes(sub)) {
    throw new Error(`Unknown command "${sub}". Expected "init", "adopt", "upgrade", "doctor", or "version".`);
  }

  let targetDir = process.cwd();
  let cockpit = null;
  let harness = null;
  let withDocs = sub === "adopt";
  let withTests = sub === "adopt";
  let includeLegacy = false;
  let force = false;
  let dryRun = undefined;
  let apply = false;
  let asJson = sub === "init";
  let minSystemFreeGiB;

  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--target" || a === "--repo") {
      targetDir = requireFlagValue(argv, i++, a);
    } else if (a === "--json" && ["init", "adopt", "upgrade", "doctor", "status"].includes(sub)) {
      asJson = true;
    } else if (["init", "adopt", "upgrade"].includes(sub) && (
      a === "--cockpit" || a === "--harness" || a === "--with-docs" || a === "--with-tests" ||
      a === "--include-legacy" || a === "--force" || a === "--dry-run" || a === "--apply"
    )) {
      if (a === "--cockpit") cockpit = requireFlagValue(argv, i++, "--cockpit");
      else if (a === "--harness") harness = requireFlagValue(argv, i++, "--harness");
      else if (a === "--with-docs") withDocs = true;
      else if (a === "--with-tests") withTests = true;
      else if (a === "--include-legacy") includeLegacy = true;
      else if (a === "--force") force = true;
      else if (a === "--dry-run") dryRun = true;
      else if (a === "--apply") apply = true;
    } else if (a === "--min-free-gib" && (sub === "doctor" || sub === "status")) {
      const raw = requireFlagValue(argv, i++, "--min-free-gib");
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Invalid --min-free-gib "${raw}". Expected a positive number.`);
      }
      minSystemFreeGiB = parsed;
    } else {
      throw new Error(`Unknown or unsupported option "${a}" for "${sub}". Run "agent-overwatch --help" for usage.`);
    }
  }

  try {
    if (sub === "init") {
      if (apply && dryRun) throw new Error("Cannot combine --apply and --dry-run.");
      if (dryRun) {
        const res = initRepo({ targetDir, cockpit: cockpit || (harness ? null : "t3"), harness, withDocs, withTests, includeLegacy, dryRun: true, force });
        log(asJson ? JSON.stringify(res, null, 2) : formatLifecycleResult(res));
        return 0;
      }
      const res = installOverwatch({ targetDir, cockpit, harness, withDocs, withTests, includeLegacy, force });
      log(JSON.stringify({ status: "installed", ...res }, null, 2));
      return 0;
    }
    if (sub === "adopt") {
      const res = adoptRepo({ targetDir, cockpit, harness, withDocs, withTests, includeLegacy, apply, dryRun, force });
      log(asJson ? JSON.stringify(res, null, 2) : formatLifecycleResult(res));
      if (!res.dryRun && res.conflicts.length > 0) return 2;
      return 0;
    }
    if (sub === "upgrade") {
      const res = upgradeRepo({ targetDir, cockpit, harness, includeLegacy, apply, dryRun, force });
      log(asJson ? JSON.stringify(res, null, 2) : formatLifecycleResult(res));
      if (!res.dryRun && res.conflicts.length > 0) return 2;
      return 0;
    }
  } catch (e) {
    if (e instanceof GitSafetyError) {
      if (asJson) {
        log(JSON.stringify({ status: "refused", code: e.code, message: e.message, gitSafety: e.safety }, null, 2));
      } else {
        err(`Error [${e.code}]: ${e.message}`);
      }
      process.exitCode = e.exitCode;
      return e.exitCode;
    }
    throw e;
  }

  const res = doctorOverwatch({ targetDir, minSystemFreeGiB });
  log(JSON.stringify(res, null, 2));
  if (!res.healthy) process.exitCode = 1;
  return res.healthy ? 0 : 1;
}
