#!/usr/bin/env node
// Deterministic dry-run planner for the opt-in swarm overlay (zero dependencies).
//
// Roster size follows actual work demand: one coordinator for coherence, one implementer per
// independent task, read-only scouts per workstream (or an explicit --scouts count), and one
// optional verifier gate when swarmRequireVerifier is true. There is no artificial concurrent-session floor or ceiling: numeric bounds
// are enforced only when the operator configures them or passes --max-sessions. Host pressure
// can hold (elevated) or pause (severe) new lanes without changing the deterministic roster.
import path from "node:path";
import {
  DEFAULT_HARNESS_CONFIG,
  HarnessConfigError,
  isMainModule,
  loadHarnessConfig,
  validateHarnessConfig,
} from "./harness-config.mjs";

// Prefer the shared fs/git safety module; fall back gracefully when an older installed
// scripts/agent copy does not yet ship it alongside this tool.
let fsSafety = null;
try {
  fsSafety = await import("./fs-git-safety.mjs");
} catch {
  fsSafety = null;
}

function fallbackValidateSafeRelativePath(relPath) {
  if (typeof relPath !== "string" || !relPath) return { ok: false, reason: "INVALID_PATH", value: null };
  if (relPath.includes("\0") || /[\x00-\x1f\x7f]/.test(relPath)) return { ok: false, reason: "CONTROL_CHAR", value: null };
  if (relPath.includes(":") || path.posix.isAbsolute(relPath) || path.win32.isAbsolute(relPath) || /^[\\/]/.test(relPath)) {
    return { ok: false, reason: "ABSOLUTE_PATH", value: null };
  }
  const normalized = relPath.replace(/\\/g, "/");
  for (const segment of normalized.split("/")) {
    if (!segment || segment === "." || segment === ".." || /[. ]$/.test(segment)) {
      return { ok: false, reason: "UNSAFE_SEGMENT", value: null };
    }
    const base = segment.split(".")[0].trimEnd().toUpperCase();
    if (/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(base)) {
      return { ok: false, reason: "RESERVED_DEVICE_NAME", value: null };
    }
  }
  return { ok: true, reason: null, value: normalized };
}

const safeValidateSafeRelativePath = typeof fsSafety?.validateSafeRelativePath === "function"
  ? fsSafety.validateSafeRelativePath
  : fallbackValidateSafeRelativePath;

export const SWARM_PHASES = new Set(["active", "feature-complete", "turn-end"]);
export const SWARM_PRESSURES = new Set(["none", "elevated", "severe"]);
export const SHARED_LOCKFILES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "Cargo.lock",
  "bun.lock",
  "bun.lockb",
  "poetry.lock",
  "go.sum",
  "Gemfile.lock",
  "composer.lock",
]);
export const SHARED_MANIFESTS = new Set([
  "package.json",
  "Cargo.toml",
  "pyproject.toml",
  "go.mod",
  ".agent-harness.json",
]);

export class SwarmPlanError extends Error {
  constructor(code, message, { exitCode = 2 } = {}) {
    super(message);
    this.name = "SwarmPlanError";
    this.code = code;
    this.exitCode = exitCode;
  }
}

function fail(code, message, exitCode = 2) {
  throw new SwarmPlanError(code, message, { exitCode });
}

function normalizeLanePath(rawPath) {
  let value = String(rawPath ?? "").trim().replace(/\\/g, "/");
  while (value.startsWith("./")) value = value.slice(2);
  if (!value) return null;
  const verdict = safeValidateSafeRelativePath(value);
  if (!verdict.ok) {
    fail("SWARM_INVALID_ARGS", `Invalid relative file path "${rawPath}" (${verdict.reason}).`, 1);
  }
  return verdict.value || value;
}

function splitLanePaths(raw) {
  const values = Array.isArray(raw) ? raw : String(raw ?? "").split(",");
  const paths = [];
  for (const item of values) {
    for (const part of String(item ?? "").split(",")) {
      const normalized = normalizeLanePath(part);
      if (normalized && !paths.includes(normalized)) paths.push(normalized);
    }
  }
  return paths;
}

function normalizeLaneFiles(laneFiles) {
  const merged = new Map();
  const addLane = (nameRaw, filesRaw) => {
    const name = String(nameRaw ?? "").trim();
    if (!name) fail("SWARM_INVALID_ARGS", "--lane-files requires a non-empty lane name before '='.", 1);
    const paths = splitLanePaths(filesRaw);
    if (!merged.has(name)) merged.set(name, []);
    const existing = merged.get(name);
    for (const filePath of paths) {
      if (!existing.includes(filePath)) existing.push(filePath);
    }
  };
  if (laneFiles === null || laneFiles === undefined) return [];
  if (typeof laneFiles === "string") {
    for (const entry of laneFiles.split(";")) {
      if (!entry.trim()) continue;
      const eq = entry.indexOf("=");
      if (eq <= 0) fail("SWARM_INVALID_ARGS", "--lane-files entries must look like <name=path1,path2>.", 1);
      addLane(entry.slice(0, eq), entry.slice(eq + 1));
    }
  } else if (Array.isArray(laneFiles)) {
    for (const entry of laneFiles) {
      if (typeof entry === "string") {
        const eq = entry.indexOf("=");
        if (eq <= 0) fail("SWARM_INVALID_ARGS", "--lane-files entries must look like <name=path1,path2>.", 1);
        addLane(entry.slice(0, eq), entry.slice(eq + 1));
      } else if (entry && typeof entry === "object") {
        const name = entry.lane ?? entry.name ?? entry.id;
        addLane(name, entry.files ?? entry.paths ?? []);
      }
    }
  } else if (typeof laneFiles === "object") {
    for (const [name, filesRaw] of Object.entries(laneFiles)) addLane(name, filesRaw);
  }
  return [...merged.entries()].map(([lane, files]) => ({ lane, files }));
}

function normalizeTouchedFiles(touchedFiles) {
  if (touchedFiles === null || touchedFiles === undefined) return [];
  const rawValues = Array.isArray(touchedFiles) ? touchedFiles : [touchedFiles];
  const files = [];
  for (const item of rawValues) {
    for (const part of String(item ?? "").split(",")) {
      const normalized = normalizeLanePath(part);
      if (normalized && !files.includes(normalized)) files.push(normalized);
    }
  }
  return files;
}

function analyzeLockfileContention({ laneEntries, touchedFiles, parallelMode }) {
  const warnings = [];
  const lockUsage = new Map();
  const manifestUsage = new Map();
  for (const entry of laneEntries) {
    for (const file of entry.files) {
      const base = file.split("/").pop();
      const target = SHARED_LOCKFILES.has(base) ? lockUsage : SHARED_MANIFESTS.has(base) ? manifestUsage : null;
      if (!target) continue;
      if (!target.has(file)) target.set(file, []);
      const lanes = target.get(file);
      if (!lanes.includes(entry.lane)) lanes.push(entry.lane);
    }
  }
  const seenKeys = new Set();
  const pushWarning = (warning) => {
    const key = `${warning.code}|${warning.file}|${warning.lanes.join(",")}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    warnings.push(warning);
  };
  for (const [file, lanes] of lockUsage.entries()) {
    if (lanes.length < 2) continue;
    pushWarning({
      code: "LOCKFILE_CONTENTION",
      kind: "lockfile",
      file,
      lanes: [...lanes].sort(),
      message: `Shared lockfile "${file}" is touched by multiple parallel lanes (${[...lanes].sort().join(", ")}); serialize or partition dependency updates.`,
    });
  }
  for (const [file, lanes] of manifestUsage.entries()) {
    if (lanes.length < 2) continue;
    pushWarning({
      code: "MANIFEST_CONTENTION",
      kind: "manifest",
      file,
      lanes: [...lanes].sort(),
      message: `Shared manifest "${file}" is touched by multiple parallel lanes (${[...lanes].sort().join(", ")}); coordinate edits to avoid merge conflicts.`,
    });
  }
  if (parallelMode) {
    for (const file of touchedFiles) {
      const base = file.split("/").pop();
      if (!SHARED_LOCKFILES.has(base)) continue;
      if (warnings.some((warning) => warning.file === file && warning.kind === "lockfile")) continue;
      pushWarning({
        code: "LOCKFILE_HOTSPOT",
        kind: "lockfile",
        file,
        lanes: [],
        message: `Shared lockfile "${file}" is a contention hotspot in parallel swarm mode; assign a single writer or serialize lockfile updates.`,
      });
    }
  }
  warnings.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  return warnings;
}

function roleOfKind(roles, kind) {
  return (Array.isArray(roles) ? roles : []).find((role) => role && role.kind === kind) || null;
}

function capacityOf(role) {
  if (!role) return 0;
  return role.maxConcurrent === null || role.maxConcurrent === undefined ? Infinity : role.maxConcurrent;
}

function boundedCount(desired, role) {
  const capacity = capacityOf(role);
  if (capacity === Infinity) return Math.max(0, desired);
  return Math.min(Math.max(0, desired), capacity);
}

export function deriveScoutDemand({ phase, tasks, implementers }) {
  if (phase === "active") return implementers > 0 ? implementers : tasks;
  return tasks;
}

export function planSwarm({
  cfg,
  tasks = 1,
  scouts = null,
  phase = "active",
  pressure = "none",
  provider = null,
  model = null,
  baseRef = "HEAD",
  maxSessions = null,
  laneFiles = null,
  touchedFiles = null,
} = {}) {
  if (!cfg || typeof cfg !== "object") fail("SWARM_CONFIG_MISSING", "Harness configuration is required.");
  const resolvedCfg = { ...DEFAULT_HARNESS_CONFIG, ...cfg };
  validateHarnessConfig(resolvedCfg);
  if (!Number.isInteger(tasks) || tasks < 0) fail("SWARM_INVALID_ARGS", "--tasks must be a non-negative integer.", 1);
  if (scouts !== null && (!Number.isInteger(scouts) || scouts < 0)) fail("SWARM_INVALID_ARGS", "--scouts must be a non-negative integer.", 1);
  if (!SWARM_PHASES.has(phase)) fail("SWARM_INVALID_ARGS", `--phase must be one of: ${[...SWARM_PHASES].join(", ")}.`, 1);
  if (!SWARM_PRESSURES.has(pressure)) fail("SWARM_INVALID_ARGS", `--pressure must be one of: ${[...SWARM_PRESSURES].join(", ")}.`, 1);
  if (maxSessions !== null && (!Number.isInteger(maxSessions) || maxSessions < 1)) {
    fail("SWARM_INVALID_ARGS", "--max-sessions must be a positive integer.", 1);
  }
  if (provider === null || model === null) {
    fail("SWARM_INVALID_ARGS", "Swarm planning requires --provider <id> and --model <slug>.", 1);
  }

  const roles = resolvedCfg.swarmRoles;
  const coordinatorRole = roleOfKind(roles, "coordinator");
  const implementerRole = roleOfKind(roles, "implementer");
  const scoutRole = roleOfKind(roles, "scout");
  const verifierRole = roleOfKind(roles, "verifier");

  const desiredImplementers = phase === "active" ? tasks : 0;
  const implementers = boundedCount(desiredImplementers, implementerRole);
  const queuedTasks = Math.max(0, desiredImplementers - implementers);
  const scoutDemand = scouts === null ? deriveScoutDemand({ phase, tasks, implementers }) : scouts;
  const scoutCount = boundedCount(scoutDemand, scoutRole);

  if (resolvedCfg.swarmRequireVerifier === true && !verifierRole) {
    fail("SWARM_VERIFIER_REQUIRED", "swarmRequireVerifier is true but swarmRoles has no verifier role.");
  }
  const verifierCount = resolvedCfg.swarmRequireVerifier === true ? 1 : 0;

  const interactiveOnly = new Set((resolvedCfg.swarmInteractiveOnlyProviders || []).map((item) => String(item).toLowerCase()));
  const automatedLanes = implementers + scoutCount + verifierCount;
  if (provider !== null && interactiveOnly.has(String(provider).toLowerCase()) && automatedLanes > 0) {
    fail(
      "SWARM_TOS_VIOLATION",
      `Provider "${provider}" is interactive-only and cannot be assigned to automated implementer, scout, or verifier lanes.`,
    );
  }

  const totalSessions = 1 + implementers + scoutCount + verifierCount;
  const minSessions = typeof resolvedCfg.swarmMinConcurrentSessions === "number" ? resolvedCfg.swarmMinConcurrentSessions : 0;
  const configuredMax = typeof resolvedCfg.swarmMaxConcurrentSessions === "number" ? resolvedCfg.swarmMaxConcurrentSessions : null;
  const effectiveMax = maxSessions === null
    ? configuredMax
    : configuredMax === null
      ? maxSessions
      : Math.min(configuredMax, maxSessions);
  const boundSource = effectiveMax === null
    ? "demand"
    : maxSessions !== null && (configuredMax === null || maxSessions < configuredMax)
      ? "cli"
      : "config";
  if (totalSessions < minSessions) {
    fail(
      "SWARM_BOUNDS",
      `Planned ${totalSessions} session(s) is below the configured swarmMinConcurrentSessions (${minSessions}).`,
    );
  }
  if (effectiveMax !== null && totalSessions > effectiveMax) {
    fail(
      "SWARM_BOUNDS",
      `Planned ${totalSessions} session(s) exceeds the configured cap (${effectiveMax}); raise the cap, reduce --tasks/--scouts, or use demand mode.`,
    );
  }

  const newLaneDeferred = pressure !== "none";
  const coordinatorDeferred = pressure === "severe";
  const lanes = [];
  lanes.push({
    id: coordinatorRole ? coordinatorRole.id : "coordinator",
    kind: "coordinator",
    role: coordinatorRole ? coordinatorRole.id : "coordinator",
    index: 1,
    readOnly: false,
    provider,
    model,
    workspaceStrategy: { type: "root" },
    deferred: coordinatorDeferred,
    launch: !coordinatorDeferred,
  });
  for (let index = 1; index <= implementers; index++) {
    lanes.push({
      id: `${implementerRole ? implementerRole.id : "implementer"}-${index}`,
      kind: "implementer",
      role: implementerRole ? implementerRole.id : "implementer",
      index,
      readOnly: false,
      provider,
      model,
      workspaceStrategy: {
        type: "worktree",
        baseRef,
        startFromOrigin: true,
      },
      deferred: newLaneDeferred,
      launch: !newLaneDeferred,
    });
  }
  for (let index = 1; index <= scoutCount; index++) {
    lanes.push({
      id: `${scoutRole ? scoutRole.id : "scout"}-${index}`,
      kind: "scout",
      role: scoutRole ? scoutRole.id : "scout",
      index,
      readOnly: true,
      provider,
      model,
      workspaceStrategy: { type: "root" },
      deferred: newLaneDeferred,
      launch: !newLaneDeferred,
    });
  }
  if (verifierCount > 0) {
    lanes.push({
      id: `${verifierRole ? verifierRole.id : "verifier"}-1`,
      kind: "verifier",
      role: verifierRole.id,
      index: 1,
      readOnly: true,
      provider,
      model,
      workspaceStrategy: { type: "root" },
      deferred: newLaneDeferred,
      launch: !newLaneDeferred,
      gate: "last",
    });
  }

  const warnings = [];
  if (pressure === "elevated") warnings.push("SWARM_PRESSURE_ELEVATED");
  if (pressure === "severe") warnings.push("SWARM_PRESSURE_SEVERE");
  const laneEntries = normalizeLaneFiles(laneFiles);
  const normalizedTouchedFiles = normalizeTouchedFiles(touchedFiles);
  const activeLaneCount = lanes.filter((lane) => !lane.deferred).length;
  const parallelMode = activeLaneCount > 1 || laneEntries.filter((entry) => entry.files.length > 0).length > 1;
  const lockfileContentionWarnings = analyzeLockfileContention({
    laneEntries,
    touchedFiles: normalizedTouchedFiles,
    parallelMode,
  });

  return {
    status: pressure === "severe" ? "paused" : pressure === "elevated" ? "held" : "planned",
    enabled: resolvedCfg.swarmEnabled === true,
    mode: resolvedCfg.swarmConcurrencyMode,
    phase,
    demand: {
      tasks,
      requestedScouts: scoutDemand,
      queuedTasks,
      coordinator: 1,
      implementers,
      scouts: scoutCount,
      verifiers: verifierCount,
      totalSessions,
    },
    pressure: {
      level: pressure,
      action: pressure === "severe" ? "pause" : pressure === "elevated" ? "hold" : "none",
    },
    bounds: {
      mode: resolvedCfg.swarmConcurrencyMode,
      min: typeof resolvedCfg.swarmMinConcurrentSessions === "number" ? resolvedCfg.swarmMinConcurrentSessions : null,
      max: effectiveMax,
      source: boundSource,
    },
    baseRef,
    provider,
    model,
    swarmRequireVerifier: resolvedCfg.swarmRequireVerifier === true,
    cronSupervisor: {
      recommendation: "single-always-on-root-bound-supervisor",
      boundToMainOrchestrator: false,
      cadenceMinutes: 15,
      everyMs: 900000,
      freshSession: true,
      bindToCurrentThread: true,
      note: "Run one Always-ON 15m Single T3-Side Skeptical Supervisor root-bound on its own thread (freshSession: true + bindToCurrentThread: true supervisor-only, /goal wakeup, .cache/briefs/t3-supervisor.md + .cache/t3-supervisor/state.json); never bind freshSession: true to the Main Orchestrator.",
    },
    lanes,
    warnings,
    lockfileContentionWarnings,
  };
}

export function parseSwarmCount(flag, raw) {
  const text = String(raw ?? "").trim();
  if (!/^\d+$/.test(text)) fail("SWARM_INVALID_ARGS", `${flag} must be a non-negative integer.`, 1);
  const value = Number.parseInt(text, 10);
  if (!Number.isSafeInteger(value) || value < 0) fail("SWARM_INVALID_ARGS", `${flag} must be a non-negative integer.`, 1);
  return value;
}

export function parseSwarmArgs(argv = []) {
  const opts = {
    repo: null,
    tasks: 1,
    scouts: null,
    phase: "active",
    pressure: "none",
    provider: null,
    model: null,
    baseRef: "HEAD",
    maxSessions: null,
    laneFiles: [],
    touchedFiles: [],
    json: false,
    help: false,
  };
  let index = 0;
  const requireValue = (flag) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("-")) fail("SWARM_INVALID_ARGS", `Missing value for ${flag}.`, 1);
    index++;
    return value;
  };
  for (; index < argv.length; index++) {
    const token = argv[index];
    if (token === "--repo") opts.repo = path.resolve(requireValue("--repo"));
    else if (token === "--tasks") opts.tasks = parseSwarmCount("--tasks", requireValue("--tasks"));
    else if (token === "--scouts") opts.scouts = parseSwarmCount("--scouts", requireValue("--scouts"));
    else if (token === "--phase") opts.phase = requireValue("--phase");
    else if (token === "--pressure") opts.pressure = requireValue("--pressure");
    else if (token === "--provider") opts.provider = requireValue("--provider");
    else if (token === "--model") opts.model = requireValue("--model");
    else if (token === "--base-ref") opts.baseRef = requireValue("--base-ref");
    else if (token === "--max-sessions") opts.maxSessions = parseSwarmCount("--max-sessions", requireValue("--max-sessions"));
    else if (token === "--lane-files") opts.laneFiles.push(requireValue("--lane-files"));
    else if (token === "--touched-files") {
      const touched = requireValue("--touched-files");
      for (const item of touched.split(",")) {
        const trimmed = item.trim();
        if (trimmed) opts.touchedFiles.push(trimmed);
      }
    }
    else if (token === "--json") opts.json = true;
    else if (token === "-h" || token === "--help") opts.help = true;
    else fail("SWARM_INVALID_ARGS", `Unknown argument "${token}". Run with --help for usage.`, 1);
  }
  if (opts.help) return opts;
  if (!opts.provider || !opts.model) {
    fail("SWARM_INVALID_ARGS", "--provider <id> and --model <slug> are required.", 1);
  }
  return opts;
}

export const SWARM_HELP = [
  "Usage: node scripts/agent/swarm-plan.mjs --provider <id> --model <slug> [flags]",
  "",
  "Deterministic dry-run roster for the opt-in swarm overlay. Sizing follows demand:",
  "one coordinator, one implementer per independently writable task, read-only scouts per",
  "workstream (or --scouts), and a last-place verifier gate.",
  "",
  "Flags:",
  "  --repo <path>             Repository whose .agent-harness.json supplies roles/bounds",
  "  --tasks <n>               Independent writable tasks (default 1)",
  "  --scouts <n>              Override derived scout count",
  "  --phase <name>            active | feature-complete | turn-end (default active)",
  "  --pressure <level>        none | elevated (hold) | severe (pause) (default none)",
  "  --provider <id>           Provider assignment for every lane",
  "  --model <slug>            Model assignment for every lane",
  "  --base-ref <ref>          Worktree base ref for implementer lanes (default HEAD)",
  "  --max-sessions <n>        Explicit operator cap layered over config caps",
  "  --lane-files <name=csv>   Declare relative files per lane for lockfile/manifest contention (repeatable)",
  "  --touched-files <csv>     Declare shared hotspot files touched by the swarm plan",
  "  --json                    Print machine-readable JSON",
].join("\n");

export function formatSwarmPlan(plan) {
  const lines = [];
  lines.push(`Swarm plan: ${plan.status} (phase=${plan.phase}, pressure=${plan.pressure.level}, mode=${plan.mode})`);
  lines.push(`Demand: tasks=${plan.demand.tasks} implementers=${plan.demand.implementers} scouts=${plan.demand.scouts} verifiers=${plan.demand.verifiers} total=${plan.demand.totalSessions} queued=${plan.demand.queuedTasks}`);
  lines.push(`Bounds: min=${plan.bounds.min === null ? "demand" : plan.bounds.min} max=${plan.bounds.max === null ? "demand" : plan.bounds.max}`);
  for (const lane of plan.lanes) {
    const workspace = lane.workspaceStrategy && lane.workspaceStrategy.type === "worktree"
      ? `worktree@${lane.workspaceStrategy.baseRef}`
      : "root";
    lines.push(`  ${lane.id} [${lane.kind}] readOnly=${lane.readOnly} ${workspace} ${lane.launch ? "launch" : "deferred"}`);
  }
  if (plan.cronSupervisor) lines.push(`Supervisor: ${plan.cronSupervisor.recommendation} (15m always-ON, root-bound, supervisor-thread-only; never bound to the Main Orchestrator)`);
  if (plan.warnings.length > 0) lines.push(`Warnings: ${plan.warnings.join(", ")}`);
  for (const warning of plan.lockfileContentionWarnings || []) {
    lines.push(`Contention warning [${warning.code}]: ${warning.message}`);
  }
  return lines.join("\n");
}

export function runSwarmCli(argv = [], deps = {}) {
  const out = deps.out || ((line) => console.log(line));
  const err = deps.err || ((line) => console.error(line));
  const wantsJson = argv.includes("--json");
  const emitFailure = (code, message, exitCode) => {
    if (wantsJson) err(JSON.stringify({ status: "error", ok: false, code, message }, null, 2));
    else err(`ERROR ${code}: ${message}`);
    return exitCode;
  };
  try {
    const opts = parseSwarmArgs(argv);
    if (opts.help) {
      out(SWARM_HELP);
      return 0;
    }
    const repoRoot = path.resolve(opts.repo || deps.cwd || process.cwd());
    const cfg = deps.cfg || loadHarnessConfig(repoRoot);
    const plan = planSwarm({
      cfg,
      tasks: opts.tasks,
      scouts: opts.scouts,
      phase: opts.phase,
      pressure: opts.pressure,
      provider: opts.provider,
      model: opts.model,
      baseRef: opts.baseRef,
      maxSessions: opts.maxSessions,
      laneFiles: opts.laneFiles,
      touchedFiles: opts.touchedFiles,
    });
    if (opts.json) out(JSON.stringify(plan, null, 2));
    else out(formatSwarmPlan(plan));
    return 0;
  } catch (nextErr) {
    if (nextErr instanceof SwarmPlanError) {
      return emitFailure(nextErr.code, nextErr.message, nextErr.exitCode);
    }
    if (nextErr instanceof HarnessConfigError) {
      // Config ToS and bounds violations are release-gating guards, not usage errors.
      const exitCode = nextErr.code === "SWARM_TOS_VIOLATION" || nextErr.code === "SWARM_BOUNDS" ? 2 : 1;
      return emitFailure(nextErr.code, nextErr.message, exitCode);
    }
    return emitFailure("SWARM_ERROR", nextErr && nextErr.message ? nextErr.message : String(nextErr), 1);
  }
}

if (isMainModule(import.meta.url)) {
  process.exitCode = runSwarmCli(process.argv.slice(2));
}
