import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  initRepo,
  adoptRepo,
  upgradeRepo,
  doctorOverwatch,
  formatLifecycleResult,
  formatDoctorOverwatch,
  runVerifySubprocess,
  runAuditSubprocess,
  runPromptSubprocess,
  runSessionRecordSubprocess,
  runModelsSubprocess,
  runSkillsSubprocess,
  runArchiveSubprocess,
  GitSafetyError,
} from "./install.mjs";
import { PACKAGE_VERSION, getVersionPayload } from "./version.mjs";
import { cleanGitEnv } from "../harness/tools/harness-config.mjs";
import { buildRedactor, redactValue } from "../harness/tools/overwatch.mjs";
import {
  AGENT_OVERWATCH_REVERSE_INDEX,
  formatNextStepHint,
  formatRemediationHint,
  formatReverseIndex,
  formatUnknownCommandError,
  formatUnknownFlagError,
  getSubcommandHelp,
  installEpipeHandler,
  isColorEnabled,
  styleText,
} from "../harness/tools/cli-ux.mjs";

installEpipeHandler();

const VALID_AUDIT_STAGES = new Set(["all", "privacy", "invariants", "hardcodes", "diataxis"]);
const PASSTHROUGH_COMMANDS = new Set(["prompt", "session-record", "models", "skills", "archive"]);
const RUNTIME_COMMANDS = new Set(["init", "adopt", "upgrade", "verify", "audit", "doctor", "status"]);
const DISPATCHABLE_COMMANDS = [
  "init",
  "adopt",
  "upgrade",
  "verify",
  "audit",
  "doctor",
  "status",
  "prompt",
  "session-record",
  "models",
  "skills",
  "archive",
  "version",
  "help",
];
const COMMON_FLAG_SUGGESTIONS = ["--repo", "--target", "--json", "--no-color", "--help"];
const VALID_FLAGS = {
  init: [...COMMON_FLAG_SUGGESTIONS, "--cockpit", "--harness", "--include-legacy", "--force", "--dry-run", "--apply", "--source", "--with-docs", "--no-docs", "--with-tests", "--no-tests", "--yes"],
  adopt: [...COMMON_FLAG_SUGGESTIONS, "--cockpit", "--harness", "--include-legacy", "--force", "--dry-run", "--apply", "--source", "--with-docs", "--no-docs", "--with-tests", "--no-tests", "--yes"],
  upgrade: [...COMMON_FLAG_SUGGESTIONS, "--cockpit", "--harness", "--include-legacy", "--force", "--dry-run", "--apply", "--source", "--skip-verify", "--skip-hooks", "--min-free-gib", "--yes"],
  verify: [...COMMON_FLAG_SUGGESTIONS, "--skip-hooks", "--staged", "--strict-diff", "--redact-paths", "--min-free-gib"],
  audit: [...COMMON_FLAG_SUGGESTIONS, "--stage", "--staged", "--redact-paths", "--strict"],
  doctor: [...COMMON_FLAG_SUGGESTIONS, "--min-free-gib", "--redact-paths"],
  status: [...COMMON_FLAG_SUGGESTIONS, "--min-free-gib", "--redact-paths"],
  version: ["--json", "--no-color", "--help"],
};

export const HELP_TEXT = `Agent Overwatch v${PACKAGE_VERSION} - Safe onboarding, verification, and multi-stage audit for coding harnesses

What do you want to do?
${formatReverseIndex(AGENT_OVERWATCH_REVERSE_INDEX)}

Focused subcommand help:
  agent-overwatch <command> --help    (or -h; works for init, adopt, upgrade, verify, audit, doctor, wakeup, prompt, session-record, models, skills, archive, sync, t3, oc, ag, plan, query, outline, record)

Everyday Commands:
  agent-overwatch init [--repo|--target <dir>] [--cockpit t3|opencode|antigravity|claude-code|kilo|codex|generic|all] [--no-docs] [--no-tests] [--dry-run] [--force] [--json]
      Example: agent-overwatch init --repo . --dry-run
  agent-overwatch adopt [--repo|--target <dir>] [--cockpit <name>] [--no-docs] [--no-tests] [--dry-run | --apply] [--force] [--json]
      Example: agent-overwatch adopt --repo . --apply
  agent-overwatch upgrade [--repo|--target <dir>] [--skip-verify] [--skip-hooks] [--source <dir>] [--dry-run | --apply] [--force] [--json]
      Example: agent-overwatch upgrade --repo . --apply
  agent-overwatch verify [--repo|--target <dir>] [--skip-hooks] [--staged] [--strict-diff] [--min-free-gib <N>] [--redact-paths] [--json]
      Example: agent-overwatch verify --repo .
  agent-overwatch audit [--repo|--target <dir>] [--stage all|privacy|invariants|hardcodes|diataxis] [--staged] [--redact-paths] [--strict] [--json]
      Example: agent-overwatch audit --repo . --stage all

Session & Prompt Recording:
  agent-overwatch prompt --kind <role> [--repo|--target <dir>] [--brief-out <path>] [--pointer] [--json]
      Generate canonical skill-anchored prompts (web-schedule, web-instructions, web-handoff, cron-supervisor, orchestrator-goal, worker-slice, adversarial-verifier).
      Example: agent-overwatch prompt --kind web-schedule --repo . --json
  agent-overwatch session-record [--repo|--target <dir>] [--started-at <iso>] [--run-count <n>] [--item-count <n>] [--cron-role <role>] [--compacted <true|false>] [--queued-stale <n>] [--successor-running <true|false>] [--violation <code>] [--reset] [--json]
      Merge session health telemetry into .cache/overwatch-session.json for wakeup rotation cutoffs.
      Example: agent-overwatch session-record --repo . --run-count 1 --item-count 50 --json
  agent-overwatch models [--repo|--target <dir>] --tier <orchestrator|bulk|cron|verifier-high|verifier-bulk> [--json] [--redact] [--redact-paths]
      Resolve a model tier deterministically from untracked local config or T3 settings (--all inspects every tier; --verify --tier <tier> --actual <instanceId>/<model> catches drift).
      Example: agent-overwatch models --repo . --tier orchestrator --json
  agent-overwatch skills sync [--dry-run] [--apply] [--dir <path>] [--source <path>] [--force] [--redact-paths] [--json]
      Opt-in sync of the 5 canonical global overwatch-* T3 role skills into ~/.agents/skills/ (dry-run default; locally modified files preserved unless --force).
      Example: agent-overwatch skills sync --dir <tmp>/skills --json
  agent-overwatch skills list [--source <path>] [--json]
      List the bundled global T3 role skills with line/byte sizes and descriptions.
  agent-overwatch archive [--repo|--target <dir>] --file <path> [--dry-run | --apply] [--max-bytes <N>] [--watermark-bytes <N>] [--archive-dir <dir>] [--date <YYYY-MM-DD>] [--json]
      Archive completed sections and checked items from TODO.md/GOAL.md into docs/progress/archive/<stem>-YYYY-MM.md (dry-run default; active file gains a ## Archive pointer).
      Example: agent-overwatch archive --repo . --file TODO.md --apply --json
  These commands forward every remaining flag to harness/tools/overwatch.mjs and propagate its exit code.

Diagnostics & Utility Commands:
  agent-overwatch doctor [--repo|--target <dir>] [--min-free-gib <N>] [--redact-paths] [--json]
  agent-overwatch status [--repo|--target <dir>] [--min-free-gib <N>] [--redact-paths] [--json]  (alias for doctor)
  agent-overwatch help [cmd]
      Print global help or focused help for a command (example: agent-overwatch help doctor)
  agent-overwatch version [--json]
  agent-overwatch --version | -v [--json]
  agent-overwatch --help | -h

Repo-Local Runner Commands (via node scripts/agent/overwatch.mjs):
  node scripts/agent/overwatch.mjs wakeup [--repo|--target <dir>] [--strict] [--redact-paths] [--json]
  node scripts/agent/overwatch.mjs sync --repo <path> --remote <name:subdir> [--dry-run | --apply] [--json]
  node scripts/agent/overwatch.mjs t3 <status|threads|launch|send|wait|read|interrupt|worktrees|env> [flags]

Lifecycle Flags:
  --harness <name>  --with-docs | --no-docs  --with-tests | --no-tests
  --include-legacy  --source <dir>  --dry-run | --apply  --force  --yes  --json  --no-color

Environment:
  NO_COLOR  Disable ANSI color output when set to any non-empty value (no-color.org).

Exit Codes:
  0 success | 1 failed checks | 2 refused (unsafe git state, invalid .agent-harness.json config)
`;

function colorizeHelp(text, enabled) {
  if (!enabled) return text;
  const headings = new Set([
    "What do you want to do?",
    "Focused subcommand help:",
    "Everyday Commands:",
    "Session & Prompt Recording:",
    "Diagnostics & Utility Commands:",
    "Repo-Local Runner Commands (via node scripts/agent/overwatch.mjs):",
    "Lifecycle Flags:",
    "Environment:",
    "Exit Codes:",
  ]);
  return text
    .split("\n")
    .map((line, index) => {
      if (index === 0) return styleText("bold", line, true);
      if (headings.has(line)) return styleText("cyan", line, true);
      return line;
    })
    .join("\n");
}

function colorizeSubcommandHelp(text, enabled) {
  if (!enabled) return text;
  const lines = text.split("\n");
  if (lines.length > 0) lines[0] = styleText("bold", lines[0], true);
  return lines.join("\n");
}

function unknownCommandMessage(sub) {
  const candidates = DISPATCHABLE_COMMANDS.filter((name) => name !== sub);
  return formatUnknownCommandError(sub, candidates, { binName: "agent-overwatch" });
}

function isGitRepository(dir) {
  try {
    if (!fs.existsSync(dir)) return false;
    const res = spawnSync("git", ["-C", dir, "rev-parse", "--is-inside-work-tree"], {
      encoding: "utf8",
      env: cleanGitEnv(),
      windowsHide: true,
    });
    return res.status === 0 && String(res.stdout || "").trim() === "true";
  } catch {
    return false;
  }
}

function emitRepoRemediationHints(targetDir, err) {
  let exists = false;
  try {
    exists = fs.existsSync(targetDir) && fs.statSync(targetDir).isDirectory();
  } catch {
    exists = false;
  }
  if (!exists) return;
  if (!isGitRepository(targetDir)) {
    const hint = formatRemediationHint("NOT_GIT_REPO", { binName: "agent-overwatch", repo: "." });
    if (hint) err(hint);
  }
  if (!fs.existsSync(path.join(targetDir, ".agent-harness.json"))) {
    const hint = formatRemediationHint("MISSING_CONFIG", { binName: "agent-overwatch", repo: "." });
    if (hint) err(hint);
  }
}

function displayRepoArg(targetDir, { redactPaths = false } = {}) {
  if (redactPaths) return "<repo>";
  try {
    if (path.resolve(targetDir) === path.resolve(process.cwd())) return ".";
  } catch {}
  const value = String(targetDir);
  if (/[\s"'`]/.test(value)) return JSON.stringify(value);
  return value;
}

function requireFlagValue(argv, idx, flag, { allowNegativeNumber = false } = {}) {
  const val = argv[idx + 1];
  if (val === undefined || (val.startsWith("-") && !(allowNegativeNumber && /^-\d/.test(val)))) {
    throw new Error(`Missing value for ${flag}. Run "agent-overwatch --help" for usage.`);
  }
  return val;
}

// A refusal is strictly `status: "refused"` or exit code 2 (GitSafetyError / HarnessConfigError).
// Runtime errors (`status: "error"`, exit 1) are ordinary failures and must never be labelled REFUSED.
function isRefusedPayload(payload) {
  return Boolean(payload && (payload.status === "refused" || payload.exitCode === 2));
}

function formatDiagnosticText(payload) {
  if (!payload) return null;
  const code = typeof payload.code === "string" && payload.code ? payload.code : null;
  const message = typeof payload.message === "string" && payload.message ? payload.message : null;
  const error = typeof payload.error === "string" && payload.error ? payload.error : null;
  const tail = message || error || null;
  if (!code && !tail) return null;
  if (code && tail) return tail.startsWith(`${code}:`) ? tail : `${code}: ${tail}`;
  return code || tail;
}

function formatVerifyBrief(verify, heading = "Agent Overwatch verify") {
  if (!verify) return "";
  const lines = [`${heading} (${verify.status || (verify.ok ? "ok" : "failed")})${verify.repo ? ` - ${verify.repo}` : ""}:`];
  const refused = isRefusedPayload(verify);
  const diagnostic = formatDiagnosticText(verify);
  if (refused && diagnostic) lines.push(`  [REFUSED] ${diagnostic}`);
  for (const check of verify.checks || []) {
    lines.push(`  [${check.status}] ${check.name}${typeof check.durationMs === "number" ? ` (${check.durationMs}ms)` : ""}: ${check.detail}`);
    if (check.status === "FAIL" && check.output) {
      const snippet = String(check.output).split(/\r?\n/).filter((line) => line.trim().length > 0).slice(0, 20);
      for (const outLine of snippet) lines.push(`      ${outLine}`);
      if (snippet.length === 0) lines.push("      (no output captured)");
    }
  }
  if (!refused && diagnostic) lines.push(`  [FAIL] verify-runner: ${diagnostic}`);
  if (verify.ok) {
    lines.push(`Verify: OK${typeof verify.durationMs === "number" ? ` (${verify.durationMs}ms)` : ""}`);
  } else if (refused) {
    lines.push(`Verify: REFUSED (${verify.code || "error"})\n  Next step: fix the invalid .agent-harness.json or unsafe git state shown above, then re-run "agent-overwatch verify --repo .".`);
  } else {
    lines.push(`Verify: FAILED (${(verify.failed || []).join(", ") || verify.code || "error"})\n  Next step: fix the failing check output above, then re-run "agent-overwatch verify --repo ."; use "agent-overwatch audit --repo ." for stage-by-stage diagnostics.`);
  }
  return lines.join("\n");
}

function formatAuditBrief(audit) {
  if (!audit) return "";
  const lines = [`Agent Overwatch audit - ${audit.repo || "."} [stage=${audit.stage || "all"}]`];
  const refused = isRefusedPayload(audit);
  const diagnostic = formatDiagnosticText(audit);
  if (refused && diagnostic) lines.push(`  [REFUSED] ${diagnostic}`);
  for (const st of audit.stages || []) {
    lines.push(`  [${st.status}] ${st.id} - ${st.name}${typeof st.durationMs === "number" ? ` (${st.durationMs}ms)` : ""}: ${st.detail}`);
    if ((st.status === "FAIL" || st.status === "WARN") && Array.isArray(st.findings) && st.findings.length > 0) {
      for (const item of st.findings.slice(0, 10)) lines.push(`      - ${item}`);
      if (st.findings.length > 10) lines.push(`      ...and ${st.findings.length - 10} more`);
    }
  }
  if (!refused && diagnostic) lines.push(`  [FAIL] audit-runner: ${diagnostic}`);
  lines.push(
    audit.ok
      ? `Audit: OK${typeof audit.durationMs === "number" ? ` (${audit.durationMs}ms)` : ""}`
      : `${refused ? "Audit: REFUSED" : "Audit: FAILED"} (${(audit.failed || []).join(", ") || (audit.code || "error")})\n  Next step: ${refused ? "fix .agent-harness.json or the unsafe git state shown above" : "fix the failing stage(s) above"}, then re-run "agent-overwatch audit --repo . --stage ${(audit.failed && audit.failed[0]) || audit.stage || "all"}".`,
  );
  return lines.join("\n");
}

export function runCli(argv = process.argv.slice(2), { log = console.log, err = console.error, stream = process.stdout } = {}) {
  const rawArgv = Array.isArray(argv) ? argv.map((item) => String(item)) : [];
  const rawDashIdx = rawArgv.indexOf("--");
  const rawBeforeDash = rawDashIdx === -1 ? rawArgv : rawArgv.slice(0, rawDashIdx);
  const rawAfterDash = rawDashIdx === -1 ? [] : rawArgv.slice(rawDashIdx);
  const trailingAfterDash = rawDashIdx === -1 ? [] : rawArgv.slice(rawDashIdx + 1);
  const argsBeforeDash = rawBeforeDash.filter((item) => item !== "--no-color");
  const args = [...argsBeforeDash, ...rawAfterDash];
  const colorEnabled = isColorEnabled({ argv: rawArgv, env: process.env, stream, json: argsBeforeDash.includes("--json") });
  const isHelpToken = (token) => token === "-h" || token === "--help";
  const unexpectedPositionalMessage = (token) => `Unexpected positional argument "${token}". Run \`agent-overwatch --help\` for usage.`;
  const printGlobalHelp = () => {
    log(colorizeHelp(HELP_TEXT.trim(), colorEnabled));
    return 0;
  };
  const printSubcommandHelp = (cmd) => {
    if (cmd === "status") {
      const doctorHelp = getSubcommandHelp("doctor", { binName: "agent-overwatch" });
      if (doctorHelp) {
        const statusHelp = doctorHelp
          .replace(/^Agent Overwatch doctor/, "Agent Overwatch status (alias for doctor)")
          .replace("Usage: agent-overwatch doctor", "Usage: agent-overwatch status");
        log(colorizeSubcommandHelp(statusHelp, colorEnabled));
        return 0;
      }
    }
    const focused = getSubcommandHelp(cmd, { binName: "agent-overwatch" });
    if (focused) {
      log(colorizeSubcommandHelp(focused, colorEnabled));
      return 0;
    }
    if (cmd === "version") {
      const text = "Agent Overwatch version\nUsage: agent-overwatch version [--json]\nPurpose: Print the installed Agent Overwatch version.";
      log(colorizeSubcommandHelp(text, colorEnabled));
      return 0;
    }
    throw new Error(unknownCommandMessage(cmd));
  };

  const HELP_VALID_FLAGS = ["--help", "-h", "--no-color"];

  if (args.length === 0) return printGlobalHelp();
  if (args[0] === "help") {
    if (trailingAfterDash.length > 0) {
      throw new Error(unexpectedPositionalMessage(trailingAfterDash[0]));
    }
    const helpArgs = argsBeforeDash.slice(1);
    if (helpArgs.length === 0) return printGlobalHelp();
    if (isHelpToken(helpArgs[0])) {
      const extra = helpArgs.slice(1).find((token) => !isHelpToken(token));
      if (extra !== undefined) {
        throw new Error(formatUnknownFlagError(extra, HELP_VALID_FLAGS, {
          command: "help",
          binName: "agent-overwatch",
        }));
      }
      return printGlobalHelp();
    }
    if (helpArgs[0].startsWith("-")) {
      throw new Error(formatUnknownFlagError(helpArgs[0], HELP_VALID_FLAGS, {
        command: "help",
        binName: "agent-overwatch",
      }));
    }
    const extra = helpArgs.slice(1).find((token) => !isHelpToken(token));
    if (extra !== undefined) {
      throw new Error(formatUnknownFlagError(extra, HELP_VALID_FLAGS, {
        command: "help",
        binName: "agent-overwatch",
      }));
    }
    if (helpArgs[0] === "help") return printGlobalHelp();
    return printSubcommandHelp(helpArgs[0]);
  }
  if (isHelpToken(argsBeforeDash[0])) {
    if (trailingAfterDash.length > 0) throw new Error(unexpectedPositionalMessage(trailingAfterDash[0]));
    return printGlobalHelp();
  }
  if (argsBeforeDash.slice(1).some(isHelpToken)) {
    if (trailingAfterDash.length > 0) throw new Error(unexpectedPositionalMessage(trailingAfterDash[0]));
    if (argsBeforeDash[0].startsWith("-")) return printGlobalHelp();
    return printSubcommandHelp(argsBeforeDash[0]);
  }

  if (args[0] === "-v" || args[0] === "--version") {
    let asJson = false;
    for (let i = 1; i < args.length; i++) {
      if (args[i] === "--") {
        const trailing = args.slice(i + 1);
        if (trailing.length > 0) throw new Error(unexpectedPositionalMessage(trailing[0]));
        break;
      }
      if (args[i] === "--json") asJson = true;
      else {
        throw new Error(formatUnknownFlagError(args[i], VALID_FLAGS.version, { command: args[0], binName: "agent-overwatch" }));
      }
    }
    log(asJson ? JSON.stringify(getVersionPayload(), null, 2) : PACKAGE_VERSION);
    return 0;
  }

  const sub = args[0];
  if (sub === "version") {
    let asJson = false;
    for (let i = 1; i < args.length; i++) {
      if (args[i] === "--") {
        const trailing = args.slice(i + 1);
        if (trailing.length > 0) throw new Error(unexpectedPositionalMessage(trailing[0]));
        break;
      }
      if (args[i] === "--json") asJson = true;
      else {
        throw new Error(formatUnknownFlagError(args[i], VALID_FLAGS.version, { command: "version", binName: "agent-overwatch" }));
      }
    }
    log(asJson ? JSON.stringify(getVersionPayload(), null, 2) : PACKAGE_VERSION);
    return 0;
  }

  if (PASSTHROUGH_COMMANDS.has(sub)) {
    // Prompt, session-record, models, skills, and archive are thin synchronous passthroughs to overwatch.mjs.
    // Every flag (including --json) is forwarded verbatim; --repo/--target selects the working repo.
    if (sub === "skills") {
      const forwarded = args.slice(1);
      const res = runSkillsSubprocess(forwarded);
      const printedStdout = Boolean(res && typeof res.stdout === "string" && res.stdout);
      if (printedStdout) log(res.stdout);
      else if (res && res.exitCode === 0 && forwarded.includes("--json")) log(JSON.stringify(res, null, 2));
      if (res && typeof res.stderr === "string" && res.stderr) err(res.stderr);
      if (!res || typeof res.exitCode !== "number") return 1;
      return res.exitCode === 0 ? 0 : res.exitCode;
    }
    const forwarded = [];
    let passthroughTarget = process.cwd();
    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a === "--") {
        forwarded.push(...args.slice(i));
        break;
      }
      if (a === "--target" || a === "--repo") {
        passthroughTarget = requireFlagValue(args, i++, a);
        continue;
      }
      forwarded.push(a);
    }
    const res = sub === "prompt"
      ? runPromptSubprocess(forwarded, { targetDir: passthroughTarget })
      : sub === "models"
        ? runModelsSubprocess(forwarded, { targetDir: passthroughTarget })
        : sub === "archive"
          ? runArchiveSubprocess(forwarded, { targetDir: passthroughTarget })
          : runSessionRecordSubprocess(forwarded, { targetDir: passthroughTarget });
    const printedStdout = Boolean(res && typeof res.stdout === "string" && res.stdout);
    if (printedStdout) log(res.stdout);
    else if (res && res.exitCode === 0 && forwarded.includes("--json")) log(JSON.stringify(res, null, 2));
    if (res && typeof res.stderr === "string" && res.stderr) err(res.stderr);
    if (!res || typeof res.exitCode !== "number") return 1;
    return res.exitCode === 0 ? 0 : (res.status === "refused" ? 2 : res.exitCode);
  }

  if (!RUNTIME_COMMANDS.has(sub)) {
    throw new Error(unknownCommandMessage(sub));
  }

  let targetDir = process.cwd();
  let cockpit = null;
  let harness = null;
  let withDocs = sub === "init" || sub === "adopt";
  let withTests = sub === "init" || sub === "adopt";
  let includeLegacy = false; // default-on-allow: legacy non-T3 tools require explicit --include-legacy opt-in
  let force = false;
  let dryRun = undefined;
  let apply = false;
  let asJson = false;
  let skipVerify = false;
  let skipHooks = false;
  let staged = false;
  let strictDiff = false;
  let strict = false;
  let redactPaths = false;
  let stage = "all";
  let sourceDir = null;
  let minSystemFreeGiB;

  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a === "--") {
      const trailing = args.slice(i + 1);
      if (trailing.length > 0) throw new Error(unexpectedPositionalMessage(trailing[0]));
      break;
    }
    if (a === "--target" || a === "--repo") {
      targetDir = requireFlagValue(args, i++, a);
    } else if (a === "--json" && ["init", "adopt", "upgrade", "verify", "audit", "doctor", "status"].includes(sub)) {
      asJson = true;
    } else if (["init", "adopt", "upgrade"].includes(sub) && (
      a === "--cockpit" || a === "--harness" || a === "--include-legacy" ||
      a === "--force" || a === "--dry-run" || a === "--apply" || a === "--source" || a === "--yes"
    )) {
      if (a === "--cockpit") cockpit = requireFlagValue(args, i++, "--cockpit");
      else if (a === "--harness") harness = requireFlagValue(args, i++, "--harness");
      else if (a === "--include-legacy") includeLegacy = true;
      else if (a === "--force") force = true;
      else if (a === "--dry-run") dryRun = true;
      else if (a === "--apply") apply = true;
      else if (a === "--source") sourceDir = requireFlagValue(args, i++, "--source");
      else if (a === "--yes") {
        // Non-interactive confirmation flag accepted for scripted lifecycle calls.
      }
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
    } else if (sub === "verify" && (a === "--skip-hooks" || a === "--staged" || a === "--strict-diff" || a === "--redact-paths")) {
      if (a === "--skip-hooks") skipHooks = true;
      else if (a === "--staged") staged = true;
      else if (a === "--strict-diff") strictDiff = true;
      else if (a === "--redact-paths") redactPaths = true;
    } else if (sub === "audit" && (a === "--stage" || a === "--staged" || a === "--redact-paths" || a === "--strict")) {
      if (a === "--stage") {
        const raw = requireFlagValue(args, i++, "--stage").trim().toLowerCase();
        if (!VALID_AUDIT_STAGES.has(raw)) {
          throw new Error(`Invalid --stage "${raw}". Expected one of: ${[...VALID_AUDIT_STAGES].join(", ")}.`);
        }
        stage = raw;
      } else if (a === "--staged") staged = true;
      else if (a === "--redact-paths") redactPaths = true;
      else if (a === "--strict") strict = true;
    } else if (a === "--min-free-gib" && (sub === "doctor" || sub === "status" || sub === "upgrade" || sub === "verify")) {
      const raw = requireFlagValue(args, i++, "--min-free-gib", { allowNegativeNumber: true });
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Invalid --min-free-gib "${raw}". Expected a positive number (for example: --min-free-gib 10).`);
      }
      minSystemFreeGiB = parsed;
    } else {
      throw new Error(formatUnknownFlagError(a, VALID_FLAGS[sub] || COMMON_FLAG_SUGGESTIONS, {
        command: sub,
        binName: "agent-overwatch",
      }));
    }
  }

  try {
    if (sub === "init") {
      if (apply && dryRun) throw new Error("Cannot combine --apply and --dry-run. Remove one flag and re-run.");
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
      if (!asJson && !res.dryRun && res.conflicts.length === 0) {
        log(formatNextStepHint("init", { binName: "agent-overwatch", repo: displayRepoArg(targetDir) }));
      }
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
      if (!asJson && !res.dryRun && res.conflicts.length === 0) {
        log(formatNextStepHint("adopt", { binName: "agent-overwatch", repo: displayRepoArg(targetDir) }));
      }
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
      const manifestClean = Boolean(
        Array.isArray(res.conflicts) &&
        res.conflicts.length === 0 &&
        res.upstreamShaParity &&
        res.upstreamShaParity.exact === true,
      );
      res.verifyTier = manifestClean ? "manifest-clean" : "standard";
      if (!res.dryRun && !skipVerify) {
        res.verify = runVerifySubprocess(targetDir, { skipHooks, minSystemFreeGiB });
        if (manifestClean) {
          res.verify.tier = "manifest-clean";
          res.verify.verifyTier = "manifest-clean";
          res.verify.manifestClean = true;
          res.verify.checks.push({
            name: "manifest-clean",
            kind: "upgrade",
            status: "PASS",
            durationMs: 0,
            detail: "0 conflicts + 100% upstream SHA parity",
          });
          res.verify.summary.total += 1;
          res.verify.summary.passed += 1;
        } else {
          res.verify.manifestClean = false;
          res.verify.tier = "standard";
          res.verify.verifyTier = "standard";
        }
      }
      if (asJson) {
        log(JSON.stringify(res, null, 2));
      } else {
        log(formatLifecycleResult(res));
        if (res.verify) log(`\n${formatVerifyBrief(res.verify, "Post-upgrade verify")}`);
        if (!res.dryRun && res.conflicts.length === 0) {
          log(formatNextStepHint("upgrade", { binName: "agent-overwatch", repo: displayRepoArg(targetDir) }));
        }
      }
      if (!res.dryRun && res.conflicts.length > 0) return 2;
      if (res.verify && !res.verify.ok) return 1;
      return 0;
    }
    if (sub === "verify") {
      const res = runVerifySubprocess(targetDir, { skipHooks, staged, strictDiff, redactPaths, minSystemFreeGiB });
      log(asJson ? JSON.stringify(res, null, 2) : formatVerifyBrief(res));
      if (!asJson && !res.ok) emitRepoRemediationHints(targetDir, err);
      if (res.status === "refused" || res.exitCode === 2) return 2;
      return res.ok ? 0 : 1;
    }
    if (sub === "audit") {
      const res = runAuditSubprocess(targetDir, { stage, staged, redactPaths, strict });
      log(asJson ? JSON.stringify(res, null, 2) : formatAuditBrief(res));
      if (!asJson && !res.ok) emitRepoRemediationHints(targetDir, err);
      if (res.status === "refused" || res.exitCode === 2) return 2;
      return res.ok ? 0 : 1;
    }

    const res = doctorOverwatch({ targetDir, minSystemFreeGiB, redactPaths });
    log(asJson ? JSON.stringify(res, null, 2) : formatDoctorOverwatch(res));
    if (!asJson) {
      if (!res.healthy) emitRepoRemediationHints(targetDir, err);
      if (res.healthy) {
        log(formatNextStepHint("doctor", { binName: "agent-overwatch", repo: displayRepoArg(targetDir, { redactPaths }) }));
      }
    }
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
        const hint = formatRemediationHint(e.code, { binName: "agent-overwatch", repo: "." });
        if (hint) err(hint);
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
        const hint = formatRemediationHint(e.code, { binName: "agent-overwatch", repo: "." });
        if (hint) err(hint);
      }
      return 2;
    }
    throw e;
  }
}
