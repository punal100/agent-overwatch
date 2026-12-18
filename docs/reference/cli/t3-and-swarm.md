# T3 Cockpit & Swarm Planner Reference

## T3 Code Cockpit (`scripts/agent/t3-ctl.mjs`)

Host-local T3 control and telemetry wrapper around the `t3` CLI. Every call uses an `execFile` argv array, never a shell string, and is bounded by a timeout. `--t3-bin <path>` wins over `AGENT_OVERWATCH_T3_BIN`, then the `t3Bin` config value, then `where`/`which t3`. On Windows a `.cmd`/`.bat` shim is refused with `UNSUPPORTED_SHIM` (exit `4`) because it cannot be executed without a shell; point `--t3-bin` at the real `t3.exe`. Exit codes separate usage errors (`1`), project guards (`2`), model drift (`3`), and shim/timeout failures (`4`). An absent CLI is reported as `ABSENT` and never throws.

`t3-ctl launch` and `opencode-ctl spawn` hash the same canonical workspace directory (realpath, trailing separators removed, lowercased on Windows) into `agent-overwatch-launch-<sha256>.lock` in the OS temp directory, so the two cockpits genuinely contend on one launch lease instead of maintaining separate locks.

- `status [--json]` - T3 service and environment status; `ABSENT` when the CLI is missing.
- `threads` - Project-scoped thread inventory, including running and needs-input counts.
- `launch --repo <path> --provider <id> --model <slug> --message <text> [--title <text>] [--workspace worktree|root] [--base-ref <ref>] [--allow-dirty] [--plan] [--wait [--wait-ms <n>]]` - Resolves the project by matching the git top-level, refuses an unknown project (`T3_PROJECT_NOT_FOUND`, exit `2`), requires a pinned provider/model and verifies the started thread's model tuple (falling back to `t3 thread show --json` and its flat `providerInstanceId`/`model` when `t3 v0.1.16`'s start payload omits `modelSelection`; `T3_MODEL_DRIFT`, exit `3` on a mismatch or an unverifiable model), and serializes launches on the shared cross-cockpit lease. `--message -` reads the prompt from stdin; `--` precedes the positional project/message so a leading `-` is never parsed as a flag. `--worktree` needs a clean tree unless `--allow-dirty` is explicit (`UNCLEAN_WORKTREE`, exit `2`); `--plan` validates and prints the resolved launch plan (project, model, workspace strategy, canonical lease key/path, dirty-tree verdict) without acquiring the lease or starting a thread. `--wait-sec <n>` is **only** the shared-lease queue timeout. `--wait` does not block the launch: the lease is released as soon as the thread exists and completion polling then uses `--wait-ms <n>` (default `60000`) and `--poll-ms <n>`. `--workspace worktree` (default) always creates a new worktree, `root` runs in the project root, and `existing_worktree` is refused because the CLI cannot bind one (use MCP). `--worktree <ref>` remains a legacy alias for `--base-ref`.
- `send <threadID> --message <text> [--wait [--wait-ms <n>]]` - Message a thread; `--wait` polls after the turn is accepted with the same bounded wait semantics as `wait`.
- `wait`, `read`, `interrupt` - Wait on, read incrementally, or interrupt a thread through the host CLI. Standalone `wait` treats a poll timeout as failure and exits `4`.
- **Wait exit semantics:** `launch --wait` and `send --wait` exit `0` even when the completion poll times out, reporting `wait.timedOut: true`; the thread/turn was still created or accepted. Only standalone `wait` exits `4` on timeout.
- `worktrees`, `env` - Host-visible branch/worktree inventory and environment load telemetry.
- `overwatch t3 [flags]` - Delegates to `t3-ctl.mjs` with the remaining flags, exactly like `overwatch oc`/`overwatch sync`.

T3 MCP remains the preferred surface for linked machines and existing-worktree binding; `t3-ctl.mjs` is the host-local fallback. See [`../../orchestrator/skills/t3-code-agent/SKILL.md`](../../../orchestrator/skills/t3-code-agent/SKILL.md).

## Swarm Planner (`scripts/agent/swarm-plan.mjs`)

Deterministic dry-run planner for the opt-in swarm overlay. It never launches a thread, writes a file, or changes config.

- `--repo <path>` - Repository whose `.agent-harness.json` and topology the roster uses.
- `--tasks <n>` - Number of independently deliverable task lanes (demand input, not a fleet-size target).
- `--scouts <n>` - Overrides the demand-derived scout count (one per workstream by default).
- `--phase <active|feature-complete|turn-end>` - Demand profile: implementation lanes, feature-completion audits, or the end-of-turn verification/research burst.
- `--pressure <none|elevated|severe>` - Live machine pressure from `t3_environment_read`; `elevated` holds new implementer, scout, and verifier lanes (the coordinator continues), `severe` pauses the coordinator as well. The deterministic roster itself is unchanged.
- `--provider <id>` / `--model <slug>` - Pins automated lanes to a verified provider/model.
- `--base-ref <ref>` - Base for every implementer worktree (`startFromOrigin: true`).
- `--max-sessions <n>` - Optional explicit cap. Omit it for demand-driven scaling; a numeric cap is an operator policy choice, never a hidden default.
- `--lane-files <lane:path,...>` - Optional repeatable per-lane planned file ownership specification; surfaces shared-file overlaps and lockfile/manifest hotspot warnings across parallel lanes.
- `--touched-files <path,...>` - Optional comma-separated list of planned files for lockfile/manifest contention warnings (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `Cargo.lock`, `poetry.lock`, `go.sum`, `package.json`, `Cargo.toml`, `pyproject.toml`, `go.mod`, `.agent-harness.json`, `.agent-harness.manifest.json`, `docs/README.md`).
- `--json` - Machine-readable roster for `_handoff/HANDOFF.md` and launch scripts.

The emitted roster contains exactly one coordinator, an implementer lane per independent task with `workspaceStrategy: { type: "worktree", baseRef, startFromOrigin: true }`, read-only scout lanes for unresolved evidence questions, and a verifier lane last when `swarmRequireVerifier` is true. It fails closed with `SWARM_TOS_VIOLATION` (exit `2`) when an automated lane names an interactive-only provider, and with a roster error when the demand cannot satisfy the configured constraints. See [`../explanation/swarm-overlay.md`](../../explanation/swarm-overlay.md) and [`../how-to/run-an-opt-in-swarm.md`](../../how-to/run-an-opt-in-swarm.md).
