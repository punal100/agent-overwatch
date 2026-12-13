import {
  initRepo,
  adoptRepo,
  upgradeRepo,
  doctorOverwatch,
  formatLifecycleResult,
  formatDoctorOverwatch,
  runVerifySubprocess,
  GitSafetyError,
} from "./install.mjs";
import { PACKAGE_VERSION, getVersionPayload } from "./version.mjs";
import { buildRedactor, redactValue } from "../harness/tools/overwatch.mjs";

export const HELP_TEXT = `Agent Overwatch v${PACKAGE_VERSION}

Usage:
  agent-overwatch init [--repo|--target <dir>] [--cockpit t3|opencode|antigravity|claude-code|kilo|codex|generic|all] [--harness <name>] [--with-docs|--no-docs] [--with-tests|--no-tests] [--include-legacy] [--source <dir>] [--dry-run] [--force] [--json]
  agent-overwatch adopt [--repo|--target <dir>] [--cockpit <name>] [--harness <name>] [--with-docs|--no-docs] [--with-tests|--no-tests] [--include-legacy] [--source <dir>] [--dry-run | --apply] [--force] [--json]
  agent-overwatch upgrade [--repo|--target <dir>] [--cockpit <name>] [--harness <name>] [--include-legacy] [--source <dir>] [--skip-verify] [--skip-hooks] [--min-free-gib <N>] [--dry-run | --apply] [--force] [--json]
  agent-overwatch doctor [--repo|--target <dir>] [--min-free-gib <N>] [--redact-paths] [--json]
  agent-overwatch version [--json]
  agent-overwatch --version | -v [--json]
  agent-overwatch --help | -h
`;

function requireFlagValue(argv, idx, flag, { allowNegativeNumber = false } = {}) {
  const val = argv[idx + 1];
  if (val === undefined || (val.startsWith("-") && !(allowNegativeNumber && /^-\d/.test(val)))) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return val;
}

function formatVerifyBrief(verify) {
  if (!verify) return "";
  const lines = [`Post-upgrade verify (${verify.status || (verify.ok ? "ok" : "failed")}):`];
  for (const check of verify.checks || []) {
    lines.push(`  [${check.status}] ${check.name}${typeof check.durationMs === "number" ? ` (${check.durationMs}ms)` : ""}: ${check.detail}`);
  }
  if (verify.error) lines.push(`  [FAIL] verify-runner: ${verify.error}`);
  lines.push(verify.ok ? "Verify: OK" : `Verify: FAILED (${(verify.failed || []).join(", ") || "error"})`);
  return lines.join("\n");
}

export function runCli(argv = process.argv.slice(2), { log = console.log, err = console.error } = {}) {
  if (argv.length === 0 || argv.includes("-h") || argv.includes("--help")) {
    log(HELP_TEXT.trim());
    return 0;
  }
  if (argv[0] === "-v" || argv[0] === "--version") {
    let asJson = false;
    for (let i = 1; i < argv.length; i++) {
      if (argv[i] === "--json") asJson = true;
      else throw new Error(`Unknown option "${argv[i]}" for "${argv[0]}". Expected "--json".`);
    }
    log(asJson ? JSON.stringify(getVersionPayload(), null, 2) : PACKAGE_VERSION);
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
  let withDocs = sub === "init" || sub === "adopt";
  let withTests = sub === "init" || sub === "adopt";
  let includeLegacy = false;
  let force = false;
  let dryRun = undefined;
  let apply = false;
  let asJson = false;
  let skipVerify = false;
  let skipHooks = false;
  let redactPaths = false;
  let sourceDir = null;
  let minSystemFreeGiB;

  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--target" || a === "--repo") {
      targetDir = requireFlagValue(argv, i++, a);
    } else if (a === "--json" && ["init", "adopt", "upgrade", "doctor", "status"].includes(sub)) {
      asJson = true;
    } else if (["init", "adopt", "upgrade"].includes(sub) && (
      a === "--cockpit" || a === "--harness" || a === "--include-legacy" ||
      a === "--force" || a === "--dry-run" || a === "--apply" || a === "--source"
    )) {
      if (a === "--cockpit") cockpit = requireFlagValue(argv, i++, "--cockpit");
      else if (a === "--harness") harness = requireFlagValue(argv, i++, "--harness");
      else if (a === "--include-legacy") includeLegacy = true;
      else if (a === "--force") force = true;
      else if (a === "--dry-run") dryRun = true;
      else if (a === "--apply") apply = true;
      else if (a === "--source") sourceDir = requireFlagValue(argv, i++, "--source");
    } else if (["init", "adopt"].includes(sub) && (
      a === "--with-docs" || a === "--no-docs" || a === "--with-tests" || a === "--no-tests"
    )) {
      if (a === "--with-docs") withDocs = true;
      else if (a === "--no-docs") withDocs = false;
      else if (a === "--with-tests") withTests = true;
      else if (a === "--no-tests") withTests = false;
    } else if (sub === "upgrade" && (a === "--skip-verify" || a === "--skip-hooks")) {
      if (a === "--skip-verify") skipVerify = true;
      else if (a === "--skip-hooks") skipHooks = true;
    } else if (a === "--redact-paths" && (sub === "doctor" || sub === "status")) {
      redactPaths = true;
    } else if (a === "--min-free-gib" && (sub === "doctor" || sub === "status" || sub === "upgrade")) {
      const raw = requireFlagValue(argv, i++, "--min-free-gib", { allowNegativeNumber: true });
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
      const res = initRepo({
        targetDir,
        cockpit,
        harness,
        withDocs,
        withTests,
        includeLegacy,
        dryRun: Boolean(dryRun),
        force,
        sourceDir,
      });
      log(asJson ? JSON.stringify(res, null, 2) : formatLifecycleResult(res));
      if (!res.dryRun && res.conflicts.length > 0) return 2;
      return 0;
    }
    if (sub === "adopt") {
      const res = adoptRepo({
        targetDir,
        cockpit,
        harness,
        withDocs,
        withTests,
        includeLegacy,
        apply,
        dryRun,
        force,
        sourceDir,
      });
      log(asJson ? JSON.stringify(res, null, 2) : formatLifecycleResult(res));
      if (!res.dryRun && res.conflicts.length > 0) return 2;
      return 0;
    }
    if (sub === "upgrade") {
      const res = upgradeRepo({
        targetDir,
        cockpit,
        harness,
        includeLegacy,
        apply,
        dryRun,
        force,
        sourceDir,
      });
      if (!res.dryRun && !skipVerify) {
        res.verify = runVerifySubprocess(targetDir, { skipHooks, minSystemFreeGiB });
      }
      if (asJson) {
        log(JSON.stringify(res, null, 2));
      } else {
        log(formatLifecycleResult(res));
        if (res.verify) log(`\n${formatVerifyBrief(res.verify)}`);
      }
      if (!res.dryRun && res.conflicts.length > 0) return 2;
      if (res.verify && !res.verify.ok) return 1;
      return 0;
    }

    const res = doctorOverwatch({ targetDir, minSystemFreeGiB, redactPaths });
    log(asJson ? JSON.stringify(res, null, 2) : formatDoctorOverwatch(res));
    return res.healthy ? 0 : 1;
  } catch (e) {
    const redactor = redactPaths ? buildRedactor(targetDir) : null;
    if (e instanceof GitSafetyError || (e && e.name === "GitSafetyError")) {
      const payload = redactPaths
        ? redactValue({ status: "refused", code: e.code, message: e.message, gitSafety: e.safety }, redactor)
        : { status: "refused", code: e.code, message: e.message, gitSafety: e.safety };
      if (asJson) {
        log(JSON.stringify(payload, null, 2));
      } else {
        const msg = `Error [${payload.code}]: ${payload.message}`;
        err(redactPaths ? redactValue(msg, redactor) : msg);
      }
      return e.exitCode || 2;
    }
    if (e && e.name === "HarnessConfigError") {
      const payload = redactPaths
        ? redactValue({ status: "refused", code: e.code, message: e.message }, redactor)
        : { status: "refused", code: e.code, message: e.message };
      if (asJson) {
        log(JSON.stringify(payload, null, 2));
      } else {
        const msg = `Error [${payload.code}]: ${payload.message}`;
        err(redactPaths ? redactValue(msg, redactor) : msg);
      }
      return 2;
    }
    throw e;
  }
}
