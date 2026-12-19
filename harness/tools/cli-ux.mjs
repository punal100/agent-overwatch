#!/usr/bin/env node
// Harness-agnostic CLI UX helpers: EPIPE handling, color policy, typo suggestions,
// remediation/next-step hints, task-oriented reverse index, and subcommand help registry.
// Zero dependencies; Node.js >= 20 built-ins only; pure 7-bit ASCII.

const STYLE_CODES = {
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
};
const ANSI_RESET = "\x1b[0m";
const installedEpipeStreams = new WeakSet();

// Install resilient broken-pipe handling on output streams. Writing to a closed pipe
// (for example `agent-overwatch --help | head -n 5`) must exit 0 silently, never dump
// an uncaught EPIPE stack trace. Non-EPIPE stream errors are re-thrown unchanged.
export function installEpipeHandler(streams = [process.stdout, process.stderr]) {
  const list = Array.isArray(streams) ? streams : [streams];
  for (const stream of list) {
    if (!stream || typeof stream.on !== "function") continue;
    if (installedEpipeStreams.has(stream)) continue;
    installedEpipeStreams.add(stream);
    stream.on("error", (err) => {
      if (err && (err.code === "EPIPE" || (process.platform === "win32" && err.code === "EOF"))) {
        process.exit(0);
      }
      throw err;
    });
  }
}

// Respect --no-color, NO_COLOR (no-color.org: any non-empty value disables color),
// --json, and non-TTY output streams. Never emit ANSI codes when any condition applies.
export function isColorEnabled({ argv = process.argv, env = process.env, stream = process.stdout, json = false } = {}) {
  if (json) return false;
  const rawArgs = Array.isArray(argv) ? argv : [];
  const dashIdx = rawArgs.indexOf("--");
  const args = dashIdx === -1 ? rawArgs : rawArgs.slice(0, dashIdx);
  if (args.includes("--json") || args.includes("--no-color")) return false;
  if (env && Object.prototype.hasOwnProperty.call(env, "NO_COLOR")) {
    const value = env.NO_COLOR;
    if (value !== undefined && value !== null && String(value) !== "") return false;
  }
  if (!stream || !stream.isTTY) return false;
  return true;
}

// Minimal subtle ANSI styling. Returns raw `text` unchanged when disabled or unknown kind.
export function styleText(kind, text, enabled) {
  if (!enabled) return text;
  if (!Object.prototype.hasOwnProperty.call(STYLE_CODES, kind)) return text;
  const code = STYLE_CODES[kind];
  if (!code) return text;
  return `${code}${text}${ANSI_RESET}`;
}

// Deterministic edit distance (Levenshtein) over UTF-16 code units.
export function levenshtein(a, b) {
  let left = String(a === undefined || a === null ? "" : a);
  let right = String(b === undefined || b === null ? "" : b);
  if (left === right) return 0;
  if (left.length === 0) return right.length;
  if (right.length === 0) return left.length;
  if (right.length > left.length) {
    const tmp = left;
    left = right;
    right = tmp;
  }
  let prev = new Array(right.length + 1);
  let curr = new Array(right.length + 1);
  for (let j = 0; j <= right.length; j++) prev[j] = j;
  for (let i = 1; i <= left.length; i++) {
    curr[0] = i;
    const leftChar = left[i - 1];
    for (let j = 1; j <= right.length; j++) {
      const cost = leftChar === right[j - 1] ? 0 : 1;
      const deletion = prev[j] + 1;
      const insertion = curr[j - 1] + 1;
      const substitution = prev[j - 1] + cost;
      curr[j] = Math.min(deletion, insertion, substitution);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[right.length];
}

function sharesAnyChar(left, right) {
  for (let i = 0; i < left.length; i++) {
    if (right.includes(left[i])) return true;
  }
  return false;
}

// Return the closest candidate within maxDistance (case-insensitive, deterministic tie-break
// by lexicographic candidate order), or null when nothing is close enough.
export function suggestClosest(input, candidates, { maxDistance = 2 } = {}) {
  if (input === undefined || input === null) return null;
  const needle = String(input);
  if (!needle || needle === "-" || needle === "--") return null;
  const limit = Number.isFinite(Number(maxDistance)) ? Math.max(0, Number(maxDistance)) : 2;
  const pool = Array.isArray(candidates) ? candidates : (candidates && typeof candidates[Symbol.iterator] === "function" ? [...candidates] : []);
  const lowerNeedle = needle.toLowerCase();
  let best = null;
  let bestDistance = Infinity;
  for (const raw of pool) {
    if (typeof raw !== "string" || raw.length === 0) continue;
    const candidate = raw;
    const lowerCandidate = candidate.toLowerCase();
    const maxLen = Math.max(lowerNeedle.length, lowerCandidate.length);
    const effectiveLimit = maxLen <= 3 ? Math.min(limit, 1) : limit;
    if (maxLen <= 2 && !sharesAnyChar(lowerNeedle, lowerCandidate)) continue;
    if (Math.abs(lowerCandidate.length - lowerNeedle.length) > effectiveLimit) continue;
    const distance = levenshtein(lowerNeedle, lowerCandidate);
    if (distance > effectiveLimit) continue;
    if (distance < bestDistance || (distance === bestDistance && (best === null || candidate < best))) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

export function formatUnknownCommandError(cmd, validCommands, { binName = "agent-overwatch", maxDistance = 2 } = {}) {
  const suggestion = suggestClosest(cmd, validCommands, { maxDistance });
  const lines = [`Unknown command "${cmd}".`];
  if (suggestion && suggestion !== cmd) lines[0] += ` Did you mean \`${suggestion}\`?`;
  lines.push(`Run \`${binName} --help\` for usage.`);
  return lines.join("\n");
}

export function formatUnknownFlagError(flag, validFlags, { command = null, binName = "agent-overwatch", maxDistance = 2 } = {}) {
  let suggestion = suggestClosest(flag, validFlags, { maxDistance });
  if (!suggestion && typeof flag === "string" && flag.length > 0) {
    const lowerFlag = flag.toLowerCase();
    const pool = Array.isArray(validFlags) ? validFlags : (validFlags && typeof validFlags[Symbol.iterator] === "function" ? [...validFlags] : []);
    const prefixMatches = pool
      .filter((candidate) => typeof candidate === "string" && candidate.length > 0 && lowerFlag.startsWith(`${candidate.toLowerCase()}-`))
      .sort((left, right) => right.length - left.length || (left < right ? -1 : left > right ? 1 : 0));
    if (prefixMatches.length > 0) suggestion = prefixMatches[0];
  }
  const context = command ? ` for "${command}"` : "";
  const lines = [`Unknown or unsupported option "${flag}"${context}.`];
  if (suggestion && suggestion !== flag) lines[0] += ` Did you mean \`${suggestion}\`?`;
  lines.push(`Run \`${binName} --help\` for usage.`);
  return lines.join("\n");
}

// Actionable one-command remediation hints for common first-run failures.
export function formatRemediationHint(code, { binName = "agent-overwatch", repo = "." } = {}) {
  const normalized = String(code || "").trim().toUpperCase();
  if (normalized === "MISSING_CONFIG") {
    return `Hint: Missing .agent-harness.json. Run \`${binName} adopt --repo ${repo}\` for an existing repository or \`${binName} init --repo ${repo}\` for a new one.`;
  }
  if (normalized === "NOT_GIT_REPO") {
    return `Hint: Not a git repository. Run \`git init && ${binName} init --repo ${repo}\` to initialize and scaffold.`;
  }
  if (normalized === "MISSING_RCLONE") {
    return "Hint: rclone is not installed. Install rclone (https://rclone.org/install/) and run `rclone config` to connect your Drive remote.";
  }
  return null;
}

// Concise follow-up guidance after a command succeeds.
export function formatNextStepHint(command, { binName = "agent-overwatch", repo = "." } = {}) {
  const normalized = String(command || "").trim().toLowerCase();
  if (normalized === "init" || normalized === "adopt" || normalized === "upgrade") {
    return `Next: run \`${binName} verify --repo ${repo}\``;
  }
  if (normalized === "doctor") {
    return `Next: run \`${binName} verify --repo ${repo}\``;
  }
  if (normalized === "wakeup") {
    return `Next: run \`${binName} session-record --repo ${repo} --json\``;
  }
  return null;
}

// Task-oriented reverse index: each user intent maps to one copy-paste command.
export const AGENT_OVERWATCH_REVERSE_INDEX = [
  {
    task: "Start a new repo",
    intent: "Start a new repo",
    command: "agent-overwatch init --repo . --cockpit t3",
    description: "Scaffold T3 core tools, managed AGENTS.md, manifest, docs, and tests.",
  },
  {
    task: "Check health & rules",
    intent: "Check health & rules",
    command: "agent-overwatch verify --repo .",
    description: "Run composite checks: docs, privacy, doctor, tests, and verifyHooks.",
  },
  {
    task: "Coordinate T3 sessions",
    intent: "Coordinate T3 sessions",
    command: "node scripts/agent/overwatch.mjs wakeup --repo . --json",
    description: "One-shot T3 MCP-first supervision sweep from an onboarded repo.",
  },
  {
    task: "Sync to Drive",
    intent: "Sync to Drive",
    command: "node scripts/agent/overwatch.mjs sync --repo . --remote <remote>:Projects/<project>/code --dry-run",
    description: "Preview a tracked-file Drive sync before passing --apply.",
  },
  {
    task: "Prepare a release",
    intent: "Prepare a release",
    command: "node scripts/verify-release.mjs --allow-untagged",
    description: "Run the release gate: docs coverage, privacy, ASCII, and Diataxis.",
  },
  {
    task: "Archive living docs",
    intent: "Archive living docs",
    command: "agent-overwatch archive --repo . --file TODO.md --apply",
    description: "Archive completed TODO.md/GOAL.md history into docs/progress/archive/.",
  },
  {
    task: "Check artifact freshness",
    intent: "Check artifact freshness",
    command: "node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> [--stamp <path>] [--write] [--exclude <glob>] --json",
    description: "Content-anchored build freshness check using .cache/build-stamp.json (--write refreshes the stamp).",
  },
];

export const OVERWATCH_REVERSE_INDEX = [
  {
    task: "Start a new repo",
    intent: "Start a new repo",
    command: "node scripts/agent/overwatch.mjs init --repo . --cockpit t3",
    description: "Scaffold T3 core tools, managed AGENTS.md, manifest, docs, and tests.",
  },
  {
    task: "Check health & rules",
    intent: "Check health & rules",
    command: "node scripts/agent/overwatch.mjs verify --repo .",
    description: "Run composite checks: docs, privacy, doctor, tests, and verifyHooks.",
  },
  {
    task: "Coordinate T3 sessions",
    intent: "Coordinate T3 sessions",
    command: "node scripts/agent/overwatch.mjs wakeup --repo . --json",
    description: "One-shot T3 MCP-first supervision sweep.",
  },
  {
    task: "Sync to Drive",
    intent: "Sync to Drive",
    command: "node scripts/agent/overwatch.mjs sync --repo . --remote <remote>:Projects/<project>/code --dry-run",
    description: "Preview a tracked-file Drive sync before passing --apply.",
  },
  {
    task: "Prepare a release",
    intent: "Prepare a release",
    command: "node scripts/agent/overwatch.mjs audit --repo . --stage all --strict",
    description: "Run the strict 4-stage adversarial audit before shipping.",
  },
  {
    task: "Archive living docs",
    intent: "Archive living docs",
    command: "node scripts/agent/overwatch.mjs archive --repo . --file TODO.md --apply",
    description: "Archive completed TODO.md/GOAL.md history into docs/progress/archive/.",
  },
  {
    task: "Check artifact freshness",
    intent: "Check artifact freshness",
    command: "node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> [--stamp <path>] [--write] [--exclude <glob>] --json",
    description: "Content-anchored build freshness check using .cache/build-stamp.json (--write refreshes the stamp).",
  },
];

export function formatReverseIndex(index = AGENT_OVERWATCH_REVERSE_INDEX) {
  const items = Array.isArray(index) ? index : [];
  if (items.length === 0) return "";
  const width = items.reduce((max, item) => Math.max(max, String(item.task || "").length), 0) + 2;
  return items
    .map((item) => `  ${String(item.task || "").padEnd(width)}${item.command}`)
    .join("\n");
}

const GLOBAL_OPTIONS = [
  { flag: "--repo, --target <dir>", description: "Target repository root (default: current directory)." },
  { flag: "--json", description: "Emit machine-readable JSON on stdout (no ANSI, no diagnostics mixed in)." },
  { flag: "--no-color", description: "Disable ANSI color output (NO_COLOR is also respected)." },
];

const LIFECYCLE_EXIT_CODES = [
  { code: "0", meaning: "Success." },
  { code: "1", meaning: "Failed checks or invalid arguments." },
  { code: "2", meaning: "Refused: conflicts, unsafe git state, or invalid .agent-harness.json." },
];

export const SUBCOMMAND_HELP = {
  init: {
    purpose: "Scaffold a new repository with T3 core tools, managed AGENTS.md, SHA-256 manifest, docs, and tests.",
    usage: "[--repo|--target <dir>] [--cockpit <name>] [--no-docs] [--no-tests] [--dry-run] [--force] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--cockpit <name>", description: "t3 | opencode | antigravity | claude-code | kilo | codex | generic | all (default: t3)." },
      { flag: "--harness <name>", description: "Alias for --cockpit." },
      { flag: "--with-docs | --no-docs", description: "Include or skip the docs/ scaffold (default: include)." },
      { flag: "--with-tests | --no-tests", description: "Include or skip tests/agentScripts.test.mjs (default: include)." },
      { flag: "--include-legacy", description: "Include legacy non-T3 tools such as opencode-ctl.mjs." },
      { flag: "--source <dir>", description: "Use an alternate package harness/ source directory." },
      { flag: "--dry-run", description: "Preview planned actions without writing files." },
      { flag: "--force", description: "Overwrite conflicting files after creating .temp backups." },
      { flag: "--yes", description: "Non-interactive confirmation flag accepted for scripted use." },
    ],
    examples: [
      "agent-overwatch init --repo . --dry-run",
      "agent-overwatch init --repo . --cockpit t3",
    ],
    exitCodes: LIFECYCLE_EXIT_CODES,
  },
  adopt: {
    purpose: "Non-destructively onboard an existing repository (preview by default; pass --apply to write).",
    usage: "[--repo|--target <dir>] [--cockpit <name>] [--no-docs] [--no-tests] [--dry-run | --apply] [--force] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--cockpit <name>", description: "Cockpit preset to adopt (default: t3 or existing config)." },
      { flag: "--harness <name>", description: "Alias for --cockpit." },
      { flag: "--with-docs | --no-docs", description: "Include or skip the docs/ scaffold." },
      { flag: "--with-tests | --no-tests", description: "Include or skip tests/agentScripts.test.mjs." },
      { flag: "--include-legacy", description: "Include legacy non-T3 tools." },
      { flag: "--dry-run", description: "Preview planned actions (default when --apply is absent)." },
      { flag: "--apply", description: "Write the planned changes to disk." },
      { flag: "--force", description: "Overwrite protected conflicts after creating backups." },
      { flag: "--yes", description: "Non-interactive confirmation flag accepted for scripted use." },
    ],
    examples: [
      "agent-overwatch adopt --repo .",
      "agent-overwatch adopt --repo . --apply",
    ],
    exitCodes: LIFECYCLE_EXIT_CODES,
  },
  upgrade: {
    purpose: "Upgrade unmodified core tools and the managed AGENTS.md block, then run verify on --apply.",
    usage: "[--repo|--target <dir>] [--skip-verify] [--skip-hooks] [--source <dir>] [--dry-run | --apply] [--force] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--cockpit <name>", description: "Cockpit preset override (default: existing config)." },
      { flag: "--harness <name>", description: "Alias for --cockpit." },
      { flag: "--include-legacy", description: "Include legacy non-T3 tools discovered in the manifest." },
      { flag: "--source <dir>", description: "Use an alternate package harness/ source directory." },
      { flag: "--skip-verify", description: "Skip the post-apply verify run." },
      { flag: "--skip-hooks", description: "Pass --skip-hooks to the post-apply verify run." },
      { flag: "--min-free-gib <N>", description: "Free-disk floor forwarded to the post-apply verify run." },
      { flag: "--dry-run", description: "Preview planned actions (default when --apply is absent)." },
      { flag: "--apply", description: "Write upgrades to disk." },
      { flag: "--force", description: "Overwrite locally modified files after creating backups." },
      { flag: "--yes", description: "Non-interactive confirmation flag accepted for scripted use." },
    ],
    examples: [
      "agent-overwatch upgrade --repo . --dry-run",
      "agent-overwatch upgrade --repo . --apply",
    ],
    exitCodes: LIFECYCLE_EXIT_CODES,
  },
  verify: {
    purpose: "Run composite verification: audit-guard, privacy-scan, doctor, agentScripts.test.mjs, and configured verifyHooks.",
    usage: "[--repo|--target <dir>] [--skip-hooks] [--staged] [--strict-diff] [--min-free-gib <N>] [--redact-paths] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--skip-hooks", description: "Skip configured verifyHooks." },
      { flag: "--staged", description: "Audit staged diff only when diff checking is enabled." },
      { flag: "--strict-diff", description: "Fail on diff hygiene findings." },
      { flag: "--min-free-gib <N>", description: "Free-disk headroom floor forwarded to doctor." },
      { flag: "--redact-paths", description: "Redact local paths and identities from output." },
    ],
    examples: [
      "agent-overwatch verify --repo .",
      "agent-overwatch verify --repo . --json",
    ],
    exitCodes: [
      { code: "0", meaning: "All checks passed." },
      { code: "1", meaning: "One or more checks failed." },
      { code: "2", meaning: "Refused: invalid .agent-harness.json or unsafe git state." },
    ],
  },
  audit: {
    purpose: "Run the 4-stage adversarial audit (privacy, hardcodes, diataxis, invariants).",
    usage: "[--repo|--target <dir>] [--stage all|privacy|invariants|hardcodes|diataxis] [--staged] [--redact-paths] [--strict] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--stage <name>", description: "all | privacy | invariants | hardcodes | diataxis (default: all)." },
      { flag: "--staged", description: "Scan staged diff only for diff-related checks." },
      { flag: "--redact-paths", description: "Redact local paths and identities from output." },
      { flag: "--strict", description: "Promote advisory WARN findings (such as requirement markers) to FAIL." },
    ],
    examples: [
      "agent-overwatch audit --repo . --stage all",
      "agent-overwatch audit --repo . --strict --json",
    ],
    exitCodes: [
      { code: "0", meaning: "Audit passed (warnings allowed unless --strict)." },
      { code: "1", meaning: "One or more stages failed." },
      { code: "2", meaning: "Refused: invalid .agent-harness.json or unsafe git state." },
    ],
  },
  doctor: {
    purpose: "Check environment, git, tool manifest integrity, AGENTS.md managed block, disk headroom, docs, and (via scripts/agent/overwatch.mjs doctor) 6 hardening detectors (cron-governance, build-cache-env, stale-worktrees, git-locks, config-keys, git-hooks).",
    usage: "[--repo|--target <dir>] [--min-free-gib <N>] [--redact-paths] [--json]",
    overwatchUsage: "[--repo|--target <dir>] [--min-free-gib <N>] [--redact-paths] [--strict] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--min-free-gib <N>", description: "Free-disk headroom floor in GiB (default: 25)." },
      { flag: "--redact-paths", description: "Redact local paths and identities from output." },
      { flag: "--strict (overwatch.mjs)", description: "Promote advisory hardening WARN findings to FAIL when invoking scripts/agent/overwatch.mjs doctor directly." },
    ],
    examples: [
      "agent-overwatch doctor --repo .",
      "agent-overwatch doctor --repo . --redact-paths --json",
    ],
    exitCodes: [
      { code: "0", meaning: "Repository health checks passed." },
      { code: "1", meaning: "One or more health checks failed." },
      { code: "2", meaning: "Refused: invalid .agent-harness.json." },
    ],
  },
  wakeup: {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "One-shot supervision status sweep (T3 MCP-first sessions, git, worktrees, disk, docs, Drive, and sessionHealth) for the Always-ON 15m Single T3-Side Supervisor.",
    usage: "[--repo|--target <dir>] [--json] [--strict] [--redact-paths] [--min-free-gib <N>]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--strict", description: "Exit 1 when the wakeup report is not ok." },
      { flag: "--redact-paths", description: "Redact local paths and identities from output." },
      { flag: "--min-free-gib <N>", description: "Free-disk headroom floor in GiB." },
      { flag: "--include-legacy", description: "Opt in to legacy non-T3 probes." },
      { flag: "--ag-home <dir>", description: "Explicit Antigravity home directory for read-only telemetry." },
      { flag: "--index <file>", description: "Drive INDEX.md file path for freshness checks." },
    ],
    examples: [
      "agent-overwatch wakeup --repo . --json",
      "agent-overwatch wakeup --repo . --redact-paths",
    ],
    exitCodes: [
      { code: "0", meaning: "Sweep completed (advisory WARN findings allowed unless --strict)." },
      { code: "1", meaning: "Strict mode failed or runtime error." },
      { code: "2", meaning: "Refused: invalid .agent-harness.json." },
    ],
  },
  prompt: {
    purpose: "Generate canonical skill-anchored prompts (web-schedule, web-instructions, web-handoff, cron-supervisor, orchestrator-goal, worker-slice, adversarial-verifier).",
    usage: "--kind <role> [--repo|--target <dir>] [--brief-out <path>] [--pointer] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--kind <role>", description: "Required prompt kind (see Kinds below)." },
      { flag: "--brief-out <path>", description: "Write the full brief to <path> and print a capped pointer." },
      { flag: "--pointer", description: "Force pointer output (requires --brief-out)." },
    ],
    details: [
      "Kinds:",
      "  web-schedule          Standing Web Supervision Schedule tick checklist",
      "  web-instructions      Vendor-neutral Web AI custom instructions (3 rules)",
      "  web-handoff           Pointer-only manual session handoff prompt (<= 20 lines)",
      "  cron-supervisor       Always-ON 15m Single T3-Side Skeptical Supervisor thread prompt",
      "  orchestrator-goal     Thin Main Orchestrator goal prompt",
      "  worker-slice          Single-writer isolated worktree slice prompt",
      "  adversarial-verifier  Read-only skeptical verifier prompt",
    ],
    examples: [
      "agent-overwatch prompt --kind web-schedule --repo . --json",
      "agent-overwatch prompt --kind web-handoff --repo . --brief-out .cache/briefs/web-handoff.md",
    ],
    exitCodes: [
      { code: "0", meaning: "Prompt printed or brief written." },
      { code: "1", meaning: "Invalid --kind, invalid arguments, or pointer too long." },
    ],
  },
  "session-record": {
    purpose: "Merge session health telemetry into .cache/overwatch-session.json for wakeup rotation cutoffs.",
    usage: "[--repo|--target <dir>] [--started-at <iso>] [--run-count <n>] [--item-count <n>] [--cron-runs <n>] [--cron-items <n>] [--compacted <true|false>] [--queued-stale <n>] [--successor-running <true|false>] [--violation <code>] [--cron-role <role>] [--reset] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--started-at <iso>", description: "Session start timestamp (ISO 8601)." },
      { flag: "--run-count <n>", description: "Completed run count." },
      { flag: "--item-count <n>", description: "Consumed item count." },
      { flag: "--cron-runs <n>", description: "Completed single T3-side supervisor run count (non-negative integer)." },
      { flag: "--cron-items <n>", description: "Consumed single T3-side supervisor item count (non-negative integer)." },
      { flag: "--active-workers <n>", description: "Active worker count." },
      { flag: "--active-verifiers <n>", description: "Active verifier count." },
      { flag: "--worker-idle-min <name:min>", description: "Repeatable or comma-separated worker idle minutes." },
      { flag: "--backlog-open <true|false>", description: "Whether the backlog is open." },
      { flag: "--compacted <true|false>", description: "Whether early auto-compaction was observed." },
      { flag: "--queued-stale <n>", description: "Stale t3_queue callback count." },
      { flag: "--successor-running <true|false>", description: "Whether the successor thread is confirmed running before settle (warns SUCCESSOR_NOT_RUNNING on rotation when not true)." },
      { flag: "--violation <code>", description: "VIOLATION code reported this turn; same normalized code on consecutive turns increments violationStreak and warns VIOLATION_ESCALATION_REQUIRED at streak >= 2." },
      { flag: "--last-research-at <iso>", description: "Last external research timestamp." },
      { flag: "--last-rotation-at <iso>", description: "Last orchestrator rotation timestamp." },
      { flag: "--cron-role <role>", description: "dedicated-supervisor | main-orchestrator | none." },
      { flag: "--consecutive-failures <n>", description: "Explicit consecutive failure counter." },
      { flag: "--record-failure", description: "Increment consecutive failure counter by 1." },
      { flag: "--reset-failures", description: "Reset consecutive failure counter and error signature." },
      { flag: "--error-signature <text>", description: "Error signature for repeated-failure thrash detection." },
      { flag: "--checkpoint-sha <sha>", description: "Verified git commit SHA for rollback checkpoint." },
      { flag: "--state-signature <text>", description: "State transition signature for oscillation detection." },
      { flag: "--head-sha <sha>", description: "Current git HEAD SHA paired with --state-signature." },
      { flag: "--tier <tier>", description: "orchestrator | bulk | cron | verifier-high | verifier-bulk (recorded as modelTier)." },
      { flag: "--actual-model <spec>", description: "Actual dispatched model spec (<instanceId>/<model>[#<option>]) recorded as actualModel." },
      { flag: "--verify-model", description: "Fail fast when --actual-model does not match the resolved --tier model." },
      { flag: "--local-config <path>", description: "Explicit repo-local model config path for --verify-model." },
      { flag: "--global-config <path>", description: "Explicit global model config path for --verify-model." },
      { flag: "--t3-settings <path>", description: "Explicit T3 settings path for --verify-model." },
      { flag: "--reset", description: "Start a fresh state file before merging." },
    ],
    examples: [
      "agent-overwatch session-record --repo . --run-count 1 --item-count 50 --json",
      "agent-overwatch session-record --repo . --cron-role dedicated-supervisor --cron-runs 1 --cron-items 25 --json",
      "agent-overwatch session-record --repo . --tier bulk --actual-model <instanceId>/<model> --verify-model --json",
    ],
    exitCodes: [
      { code: "0", meaning: "Session state updated." },
      { code: "1", meaning: "Invalid arguments, corrupt/unwritable session state, or model verification failed." },
    ],
  },
  models: {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "Resolve model tiers deterministically from untracked local config or T3 settings, manage a repo-local quota lock, and verify dispatched model drift.",
    usage: "--repo . --tier <orchestrator|bulk|cron|verifier-high|verifier-bulk> [--json] [--all] [--project-id <id>] [--local-config <path>] [--global-config <path>] [--t3-settings <path>] [--verify --actual <instanceId>/<model>[#<option>]] [--lock-tier <tier>] [--provider-override <spec>] [--unlock] [--dry-run] [--redact] [--redact-paths]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--tier <tier>", description: "orchestrator | bulk | cron | verifier-high | verifier-bulk." },
      { flag: "--all", description: "Inspect all five tiers and report per-tier results." },
      { flag: "--verify", description: "Compare --actual against the resolved --tier model (MODEL_TIER_MATCH / MODEL_TIER_MISMATCH)." },
      { flag: "--actual <spec>", description: "Actual dispatched model spec (<instanceId>/<model>[#<option>])." },
      { flag: "--lock-tier <tier>", description: "Quota-lock every tier to the resolved <tier> selection; writes lockedTier + normalized providerOverride to the untracked repo-local config (MODEL_TIER_LOCKED)." },
      { flag: "--provider-override <spec>", description: "Lock every tier to an explicit model spec (<instanceId>/<model>[#<option>]); alone or with --lock-tier." },
      { flag: "--unlock", description: "Remove only lockedTier and providerOverride from the repo-local config (MODEL_TIER_UNLOCKED); siblings are preserved." },
      { flag: "--dry-run", description: "Compute the lock/unlock result without writing the repo-local config." },
      { flag: "--project-id <id>", description: "Project key for global config projects[projectId] and T3 projectSettingsOverrides." },
      { flag: "--local-config <path>", description: "Explicit repo-local .agent-harness.local.json path." },
      { flag: "--global-config <path>", description: "Explicit machine-global local.json path." },
      { flag: "--t3-settings <path>", description: "Explicit T3 settings.json path." },
      { flag: "--redact", description: "Redact concrete model slugs and provider ids as <redacted-model> (plus paths)." },
      { flag: "--redact-paths", description: "Redact local paths as <repo> / <home>." },
    ],
    examples: [
      "node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json",
      "node scripts/agent/overwatch.mjs models --repo . --all --redact --json",
      "node scripts/agent/overwatch.mjs models --repo . --verify --tier bulk --actual <instanceId>/<model>#max --json",
      "node scripts/agent/overwatch.mjs models --repo . --lock-tier bulk --json",
      "node scripts/agent/overwatch.mjs models --repo . --provider-override <instanceId>/<model>#variant=low --dry-run --json",
      "node scripts/agent/overwatch.mjs models --repo . --unlock --json",
    ],
    exitCodes: [
      { code: "0", meaning: "Tier resolved, actual model matched, or lock updated (source=repo-local-lock)." },
      { code: "1", meaning: "MODEL_TIER_UNRESOLVED, MODEL_TIER_BLOCKED, MODEL_TIER_MISMATCH, lock safety errors (LOCAL_CONFIG_TRACKED / LOCAL_CONFIG_UNIGNORED), or invalid arguments." },
    ],
  },
  skills: {
    purpose: "Opt-in sync and listing for the five canonical global overwatch-* T3 role skills (real files only, zero symlinks, dry-run default).",
    usage: "sync [--dry-run] [--apply] [--dir <path>] [--source <path>] [--force] [--redact-paths] [--json] | list [--source <path>] [--json]",
    options: [
      { flag: "--dry-run", description: "Preview planned skill changes without writing (default for sync)." },
      { flag: "--apply", description: "Write skill files and update .overwatch-skills-manifest.json inside the target directory." },
      { flag: "--dir <path>", description: "Target skills directory (default: ~/.agents/skills or OVERWATCH_SKILLS_DIR)." },
      { flag: "--source <path>", description: "Bundled skills source directory (default: package harness/skills)." },
      { flag: "--force", description: "Overwrite locally modified managed files (default: preserve with warning)." },
      { flag: "--redact-paths", description: "Replace source, target, and home paths with placeholders in sync output." },
      { flag: "--json", description: "Machine-readable JSON output." },
    ],
    examples: [
      "agent-overwatch skills sync --dir <tmp>/skills --json",
      "agent-overwatch skills sync --apply --json",
      "agent-overwatch skills list --json",
    ],
    exitCodes: [
      { code: "0", meaning: "Sync plan, apply, or list succeeded." },
      { code: "1", meaning: "Invalid arguments, missing source, invalid manifest, or symlink/path refusal." },
    ],
  },
  archive: {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "Archive completed sections and checked checklist items from living docs (TODO.md / GOAL.md) into docs/progress/archive/<stem>-YYYY-MM.md (dry-run default).",
    usage: "--repo <dir> --file <path> [--dry-run | --apply] [--max-bytes <N>] [--watermark-bytes <N>] [--archive-dir <dir>] [--date <YYYY-MM-DD>] [--json]",
    options: [
      { flag: "--file <path>", description: "Living progress doc to archive (repo-relative; required)." },
      { flag: "--dry-run", description: "Preview the archive plan without writing (default)." },
      { flag: "--apply", description: "Write the archive shard and updated active file atomically." },
      { flag: "--max-bytes <N>", description: "Byte cap that triggers archiving (default: 15360)." },
      { flag: "--watermark-bytes <N>", description: "Target byte size after draining oldest completed blocks (default: 10752)." },
      { flag: "--archive-dir <dir>", description: "Archive shard directory (default: docs/progress/archive)." },
      { flag: "--date <YYYY-MM-DD>", description: "Deterministic date/month for the archive shard name." },
      { flag: "--redact-paths", description: "Replace local repo paths with <repo> in output." },
      { flag: "--json", description: "Emit machine-readable JSON output." },
    ],
    examples: [
      "agent-overwatch archive --repo . --file TODO.md",
      "agent-overwatch archive --repo . --file TODO.md --apply --json",
      "node scripts/agent/overwatch.mjs archive --repo . --file docs/progress/TODO.md --apply",
    ],
    exitCodes: [
      { code: "0", meaning: "Plan or archive succeeded (including advisory warnings)." },
      { code: "1", meaning: "Invalid arguments, missing file, unsafe path, or write failure." },
    ],
  },
  sync: {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "Safely sync git-tracked files to a Google Drive remote with rclone (dry-run plan by default; anti-wipe guards).",
    usage: "--repo <path> --remote <name:subdir> [--dry-run] [--apply] [--json]",
    options: [
      { flag: "--repo <path>", description: "Repository root to sync (default: current directory in wrapper)." },
      { flag: "--remote <name:subdir>", description: "Destination remote plus non-empty subdirectory." },
      { flag: "--dry-run", description: "Print the plan and pass --dry-run to rclone." },
      { flag: "--apply", description: "Actually run rclone (default: plan only)." },
      { flag: "--allow-dirty", description: "Allow --apply with dirty tracked files." },
      { flag: "--no-receipt", description: "Skip local and remote _DRIVE_SYNC_RECEIPT.json writes." },
      { flag: "--write-complete <dir>", description: "Write an atomic _COMPLETE.json marker for a bundle directory." },
      { flag: "--check-dedupe", description: "Run read-only rclone dedupe --dedupe-mode list --dry-run preflight." },
      { flag: "--skip-rclone-check", description: "Skip the active-rclone process preflight." },
      { flag: "--drive-stop-on-upload-limit | --no-stop-on-upload-limit", description: "Toggle --drive-stop-on-upload-limit (default: include)." },
      { flag: "--json", description: "Machine-readable summary." },
    ],
    examples: [
      "agent-overwatch sync --repo . --remote <remote>:Projects/<project>/code --dry-run",
      "agent-overwatch sync --repo . --remote <remote>:Projects/<project>/code --apply",
    ],
    exitCodes: [
      { code: "0", meaning: "Sync or dry-run plan succeeded." },
      { code: "1", meaning: "Sync failed or rclone is missing/unconfigured." },
      { code: "2", meaning: "Refused/aborted by anti-wipe, dirty-tree, or collision guard." },
    ],
  },
  t3: {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "Host-local T3 Code cockpit control: probe status, list threads, launch/send/wait/read/interrupt threads, inspect worktrees, and resolve environment.",
    usage: "<status|threads|launch|send|wait|read|interrupt|worktrees|env> [flags]",
    options: [
      { flag: "--repo <path>", description: "Repository root that owns the T3 project." },
      { flag: "--provider <id>", description: "Provider assignment for launch (required on launch)." },
      { flag: "--model <slug>", description: "Model assignment for launch (required on launch)." },
      { flag: "--message <text>", description: "Prompt text for launch or send." },
      { flag: "--workspace <worktree|root>", description: "Launch workspace strategy." },
      { flag: "--base-ref <ref>", description: "Worktree base ref for launch." },
      { flag: "--plan", description: "Validate guards and print the launch plan without starting a thread." },
      { flag: "--allow-dirty", description: "Allow launch from a dirty repo." },
      { flag: "--json", description: "Machine-readable JSON output." },
      { flag: "--t3-bin <path>", description: "Explicit T3 CLI binary path." },
    ],
    examples: [
      "agent-overwatch t3 status --repo . --json",
      "agent-overwatch t3 launch --repo . --provider <id> --model <slug> --message \"Plan this slice\" --plan",
    ],
    exitCodes: [
      { code: "0", meaning: "Command succeeded." },
      { code: "1", meaning: "Runtime or argument error." },
      { code: "2", meaning: "Refused: wrong repo, dirty tree, or busy shared lease." },
    ],
  },
  oc: {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "Repo-scoped OpenCode control (active, spawn, steer, interrupt, approve-safe, dedup, context); omitted by default in cockpit=t3.",
    usage: "<active|spawn|steer|interrupt|approve-safe|dedup|context> --repo <path> [flags]",
    options: [
      { flag: "--repo <path>", description: "Repository root scope (required; cross-repo sessions refused)." },
      { flag: "--transport <auto|http|cli>", description: "Control channel (default: auto)." },
      { flag: "--url <http://host:port>", description: "Explicit daemon URL (disables transport fallback)." },
      { flag: "--bin <path>", description: "Explicit OpenCode CLI binary path." },
      { flag: "--apply", description: "Apply approve-safe or dedup actions." },
      { flag: "--keep <sessionID>", description: "Session to keep during dedup." },
      { flag: "--dry-run", description: "Preview without mutating." },
      { flag: "--json", description: "Machine-readable JSON output." },
    ],
    examples: [
      "agent-overwatch oc active --repo . --json",
      "agent-overwatch oc context <sessionID> --repo . --transport auto",
    ],
    exitCodes: [
      { code: "0", meaning: "Command succeeded." },
      { code: "1", meaning: "Not installed, unavailable, or runtime error." },
      { code: "2", meaning: "Refused: invalid arguments or unsafe cross-repo scope." },
    ],
  },
  ag: {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "Read-only Antigravity composite liveness and token-pressure check.",
    usage: "[--repo|--target <dir>] [--ag-home <dir>] [--yellow <n>] [--red <n>] [--age-warn-min <n>] [--active-window-min <n>] [--redact-paths] [--json]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--ag-home <dir>", description: "Explicit Antigravity home directory." },
      { flag: "--yellow <n>", description: "Yellow token-pressure threshold." },
      { flag: "--red <n>", description: "Red token-pressure threshold." },
      { flag: "--age-warn-min <n>", description: "Session age warning threshold in minutes." },
      { flag: "--active-window-min <n>", description: "Active session window in minutes." },
      { flag: "--redact-paths", description: "Redact local paths and identities from output." },
    ],
    examples: [
      "agent-overwatch ag --repo . --json",
      "agent-overwatch ag --repo . --redact-paths",
    ],
    exitCodes: [
      { code: "0", meaning: "Liveness check completed." },
      { code: "1", meaning: "Runtime error." },
    ],
  },
  plan: {
    commandPrefix: "node scripts/agent/swarm-plan.mjs",
    standalone: true,
    purpose: "Dry-run the opt-in swarm roster (coordinator, implementers, read-only scouts, and verifier gate).",
    usage: "--provider <id> --model <slug> [--repo <dir>] [--tasks <n>] [--scouts <n>] [--phase <name>] [--pressure <level>] [--json]",
    options: [
      { flag: "--repo <dir>", description: "Repository whose .agent-harness.json supplies roles and bounds." },
      { flag: "--provider <id>", description: "Provider assignment for every lane (required)." },
      { flag: "--model <slug>", description: "Model assignment for every lane (required)." },
      { flag: "--tasks <n>", description: "Independent writable tasks (default: 1)." },
      { flag: "--scouts <n>", description: "Override derived scout count." },
      { flag: "--phase <name>", description: "active | feature-complete | turn-end (default: active)." },
      { flag: "--pressure <level>", description: "none | elevated | severe (default: none)." },
      { flag: "--base-ref <ref>", description: "Worktree base ref for implementer lanes (default: HEAD)." },
      { flag: "--max-sessions <n>", description: "Explicit operator cap layered over config caps." },
      { flag: "--json", description: "Print machine-readable JSON." },
    ],
    examples: [
      "agent-overwatch plan --repo . --provider generic --model default --tasks 2 --phase active --json",
      "agent-overwatch plan --repo . --provider generic --model default --pressure elevated --json",
    ],
    exitCodes: [
      { code: "0", meaning: "Plan generated." },
      { code: "1", meaning: "Invalid arguments." },
      { code: "2", meaning: "Refused: ToS violation, missing verifier, or invalid config." },
    ],
  },
  query: {
    commandPrefix: "node scripts/agent/query-reqs.mjs",
    standalone: true,
    purpose: "Ranked spec lookup: operator-words, requirement rows, specs, GOAL/TODO/HANDOFF, then AGENTS.md.",
    usage: "[--repo <dir>] [--limit <n>] [--archive] [--json] <query terms...>",
    options: [
      { flag: "--repo <dir>", description: "Repository root (default: current directory)." },
      { flag: "--limit <n>", description: "Maximum result count." },
      { flag: "--archive", description: "Include archived operator words." },
      { flag: "--json", description: "Machine-readable JSON output." },
    ],
    examples: [
      "agent-overwatch query --repo . --limit 5 \"auth flow\"",
      "agent-overwatch query --repo . --json \"release gate\"",
    ],
    exitCodes: [
      { code: "0", meaning: "Query completed (zero matches still exits 0)." },
      { code: "1", meaning: "Invalid arguments or runtime error." },
    ],
  },
  outline: {
    commandPrefix: "node scripts/agent/code-outline.mjs",
    standalone: true,
    purpose: "Bounded symbol and start..end line-range outliner for source files, plus a token-budget check.",
    usage: "[--repo <dir>] (<file> | --tokens-check [--strict])",
    options: [
      { flag: "--repo <dir>", description: "Repository root (default: current directory)." },
      { flag: "--tokens-check", description: "Check token/size budgets instead of outlining a file." },
      { flag: "--strict", description: "Fail when token-budget limits are exceeded." },
    ],
    examples: [
      "agent-overwatch outline --repo . src/app.ts",
      "agent-overwatch outline --repo . --tokens-check --strict",
    ],
    exitCodes: [
      { code: "0", meaning: "Outline or token check succeeded." },
      { code: "1", meaning: "Invalid arguments, missing file, or strict budget failure." },
    ],
  },
  "fresh-artifact": {
    commandPrefix: "node scripts/agent/overwatch.mjs",
    purpose: "Content-anchored build artifact freshness check: tracked input tree hash + artifact SHA-256 + tracked-source mtime (never walks gitignored paths; never trusts HEAD alone).",
    usage: "--repo <dir> --artifact <path> [--stamp <path>] [--write] [--exclude <glob>]... [--strict-mtime] [--json] [--redact-paths]",
    options: [
      ...GLOBAL_OPTIONS,
      { flag: "--artifact <path>", description: "Build artifact to verify or stamp (repo-relative or absolute inside repo; regular files only)." },
      { flag: "--stamp <path>", description: "Build stamp JSON path (default: .cache/build-stamp.json, repo-relative)." },
      { flag: "--write", description: "Create or update the build stamp for --artifact instead of verifying freshness." },
      { flag: "--exclude <glob>", description: "Additional tracked-input exclude glob; repeatable (generated manifests are excluded by default)." },
      { flag: "--strict-mtime", description: "Fail closed on ANY tracked-source mtime newer than the artifact, even when inputTreeHash and artifact SHA-256 match (disables mtimeDriftOnly tolerance)." },
      { flag: "--redact-paths", description: "Redact local paths and identities from output." },
    ],
    examples: [
      "node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --write --json",
      "node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --stamp .cache/build-stamp.json --json",
    ],
    exitCodes: [
      { code: "0", meaning: "Fresh artifact verified (FRESH_ARTIFACT_OK) or stamp written." },
      { code: "1", meaning: "Stale/invalid build stamp, missing artifact, unsafe path, or invalid arguments." },
    ],
  },
  record: {
    commandPrefix: "node scripts/agent/record-prompt.mjs",
    standalone: true,
    purpose: "Record a verbatim operator directive or /goal provenance entry with redaction and a 15 KiB hysteresis cap.",
    usage: "--kind <goal|operator> [--repo <dir>] [--title <t>] [--date <UTC>] [--max-bytes <N>] (--text <str> | --file <path> | stdin) [--dry-run]",
    options: [
      { flag: "--repo <dir>", description: "Repository root (default: current directory)." },
      { flag: "--kind <goal|operator>", description: "Record /goal provenance (GP-NN) or operator words (P-NN)." },
      { flag: "--text <str>", description: "Verbatim text to record." },
      { flag: "--file <path>", description: "Read verbatim text from a file." },
      { flag: "--title <t>", description: "Short entry title." },
      { flag: "--date <UTC>", description: "UTC timestamp override." },
      { flag: "--max-bytes <N>", description: "Active file byte cap before archiving." },
      { flag: "--dry-run", description: "Preview without writing." },
    ],
    examples: [
      "agent-overwatch record --kind operator --repo . --text \"Keep verification deterministic.\"",
      "agent-overwatch record --kind goal --repo . --title \"Milestone\" --text \"Ship v1.0\" --dry-run",
    ],
    exitCodes: [
      { code: "0", meaning: "Entry recorded or previewed." },
      { code: "1", meaning: "Invalid arguments or runtime error." },
      { code: "2", meaning: "Refused: AI-packet guard or invalid config." },
    ],
  },
};

export function getSubcommandHelp(cmd, options = {}) {
  const settings = typeof options === "string" ? { binName: options } : (options || {});
  const requestedBin = settings.binName || "agent-overwatch";
  const key = String(cmd || "").trim();
  if (!Object.prototype.hasOwnProperty.call(SUBCOMMAND_HELP, key)) return null;
  const entry = SUBCOMMAND_HELP[key];
  if (!entry) return null;
  const effectiveBin = entry.commandPrefix || requestedBin;
  const isOverwatchBin = effectiveBin.includes("overwatch.mjs");
  const usageFlags = isOverwatchBin && entry.overwatchUsage ? entry.overwatchUsage : entry.usage;
  const usageLine = entry.standalone
    ? `Usage: ${effectiveBin} ${usageFlags}`
    : `Usage: ${effectiveBin} ${key} ${usageFlags}`;
  const lines = [];
  lines.push(`Agent Overwatch ${key}`);
  lines.push(`Purpose: ${entry.purpose}`);
  lines.push(usageLine);
  lines.push("Options:");
  const optionsList = Array.isArray(entry.options) ? entry.options : [];
  const width = optionsList.reduce((max, option) => Math.max(max, String(option.flag || "").length), 0);
  for (const option of optionsList) {
    lines.push(`  ${String(option.flag || "").padEnd(width)}  ${option.description || ""}`);
  }
  if (Array.isArray(entry.details) && entry.details.length > 0) {
    lines.push("");
    for (const detail of entry.details) lines.push(detail);
    lines.push("");
  }
  lines.push("Examples:");
  for (const example of entry.examples || []) {
    const formatted = entry.standalone
      ? String(example).replace(new RegExp(`^agent-overwatch\\s+${key}\\b`), effectiveBin)
      : String(example).replace(/^agent-overwatch\b/, effectiveBin);
    lines.push(`  ${formatted}`);
  }
  lines.push("Exit codes:");
  for (const exit of entry.exitCodes || []) {
    lines.push(`  ${exit.code}  ${exit.meaning}`);
  }
  return lines.join("\n");
}
