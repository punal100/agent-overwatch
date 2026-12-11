import { installOverwatch, doctorOverwatch } from "./install.mjs";
import { PACKAGE_VERSION, getVersionPayload } from "./version.mjs";

export const HELP_TEXT = `Agent Overwatch v${PACKAGE_VERSION}

Usage:
  agent-overwatch init [--target <dir>] [--harness opencode|antigravity|claude-code|kilo|codex|generic|all] [--with-docs] [--force]
  agent-overwatch doctor [--target <dir>] [--min-free-gib <N>]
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

export function runCli(argv = process.argv.slice(2), { log = console.log } = {}) {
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

  if (sub !== "init" && sub !== "doctor" && sub !== "status") {
    throw new Error(`Unknown command "${sub}". Expected "init", "doctor", or "version".`);
  }

  let targetDir = process.cwd();
  let harness = "generic";
  let withDocs = false;
  let force = false;
  let minSystemFreeGiB;

  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--target") {
      targetDir = requireFlagValue(argv, i++, "--target");
    } else if ((a === "--harness" || a === "--with-docs" || a === "--force") && sub === "init") {
      if (a === "--harness") harness = requireFlagValue(argv, i++, "--harness");
      else if (a === "--with-docs") withDocs = true;
      else if (a === "--force") force = true;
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

  if (sub === "init") {
    const res = installOverwatch({ targetDir, harness, withDocs, force });
    log(JSON.stringify({ status: "installed", ...res }, null, 2));
    return 0;
  }

  const res = doctorOverwatch({ targetDir, minSystemFreeGiB });
  log(JSON.stringify(res, null, 2));
  if (!res.healthy) process.exitCode = 1;
  return res.healthy ? 0 : 1;
}
