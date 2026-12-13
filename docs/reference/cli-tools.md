# CLI Tools Reference

All tools use Node.js `>= 20.0.0` standard library modules (`0` external npm dependencies) and reject unknown flags with exit code `1` before modifying files. Every script that launches a subprocess uses `execFile`/`spawn` with an argv array — never a shell string.

## `agent-overwatch` (`bin/agent-overwatch.mjs`)

- `agent-overwatch init [--target <dir>] [--harness opencode|antigravity|claude-code|kilo|codex|generic|all] [--with-docs] [--force]` — Installs `scripts/agent/*.mjs`, `_handoff/`, `.agent-harness.json`, `AGENTS.md`, and the selected runtime adapter. `codex` maps to the generic adapter (it has no dedicated projection) and is documented as such. Refuses symbolic-link targets; `--force` backs up overwritten non-tool files under `.temp/agent-overwatch-backups/<timestamp>/`.
- `agent-overwatch doctor [--target <dir>] [--min-free-gib <N>]` — Validates installed tools, `_handoff/` structure, system-drive headroom, the privacy scan, and `audit-guard.mjs` health (exits `0` when healthy, `1` otherwise; `status` is accepted as an alias).
- `agent-overwatch version [--json]` (or `agent-overwatch --version` / `-v`) — Prints the single-source-of-truth SemVer version from `package.json`.
- `-h` / `--help` — Prints the command list without touching disk.

## Installed Repository Helpers (`scripts/agent/*.mjs`)

- **`inbox-watchdog.mjs`:**
  - `--check [--min-age-sec 30] [--repo <dir>] [--min-free-gib <N>]` — Instant JSON snapshot: ready packets, `settling` packets with `readyInSec`, `staged` drafts, watcher lock telemetry, `staleReady` alerts, plus `warnings[]` for `_staging/` drafts older than `stagingDraftWarnSec` (`900s`), unread `inbox/` packets older than `inboxUnreadWarnSec` (`300s`), and a missing watcher.
  - `--wait [--timeout-sec 3600] [--poll-ms 2500] [--min-age-sec 30] [--replace] [--repo <dir>] [--min-free-gib <N>]` — Acquires `.cache/inbox-watchdog.lock` atomically (heartbeat freshness, `SIGINT`/`SIGTERM` cleanup), ignores `_`- and `.`-prefixed folders, holds packets until quiescent and free of `*.tmp`/`*.part`/`*.swp`, and prints a JSON event on readiness, low disk, or **clean expiry** (`status: "clean_expiry"`, lock removed, exit `0`). The `3600s` default matches a one-hour scheduled wakeup cadence.
  - `--draft <slug> (--text <str> | --from <file> | stdin) [--repo <dir>]` — Validates `<slug>` containment and atomically writes `_handoff/inbox/_staging/<slug>/PROMPT.md`.
  - `--send <slug> [--immediate] [--min-age-sec 30] [--repo <dir>]` (alias `--promote`) — Promotes a staged packet into `_handoff/inbox/<slug>/` with `.ready.json`, honoring the settle queue unless `--immediate`.
  - `--recall <slug> [--repo <dir>]` — Moves an unconsumed packet back into `_staging/` during the settle window.
  - `--stage <slug> (--text <str> | --from <file> | stdin) [--immediate] [--min-age-sec 30] [--repo <dir>]` — Writes `_handoff/inbox/<slug>/PROMPT.md` directly (rejects `..`, leading dots, symlinks).
  - `--write-handoff [--max-lines 60] (--text <str> | --from <file> | stdin) [--repo <dir>]` — Atomically writes and line-caps `_handoff/HANDOFF.md`.
- **`query-reqs.mjs [--limit N] [--archive] [--json] [--repo <dir>] <terms...>`** — Ranked requirement search across Rank 1 `operator-words.md` through Rank 5 `AGENTS.md` (Rank 6 archive with `--archive`).
- **`code-outline.mjs [--repo <dir>] (<file> | --tokens-check [--strict])`** — Symbol `start..end` outliner (TS/JS, CSS, C/C++/CUDA, Go, Rust, Python, CMake) and CSS UI token auditor.
- **`record-prompt.mjs --kind <operator|goal> [--title <t>] [--date <UTC>] [--max-bytes <N>] [--repo <dir>] [--dry-run] [--allow-ai-packet] (--text <str> | --file <f> | stdin)`** — Records `P-NN` / `GP-NN` prompts with dynamic identity/path redaction and nested-fence escaping. Operator prompts are `15 KiB` capped with **hysteresis** archiving (`> archiveHysteresisBytes` triggers draining to `archiveWatermarkBytes`). A high-precision AI-packet guard rejects supervisor boilerplate (`exit 2`), an over-ceiling directive returns `exit 3` and writes nothing, and `--allow-ai-packet` logs an explicit override.
- **`audit-guard.mjs [--repo <dir>] [--staged] [--strict-diff] [--cmake]`** — Verifies the `15 KiB` cap, fence-aware GFM/HTML links, machine-path/identity/secret/hostname leaks across **every tracked text file**, AI-packet pollution in `operator-words.md`, UTF-8/HTML-`alt`/`?` encoding integrity, diff artifacts, and optional CMake gates.
- **`harness-config.mjs`** — Shared pure-ESM configuration loader, case/symlink-safe `isMainModule`, and runtime OS/git identity detector.
- **`privacy-scan.mjs [--repo <dir>] [--json] [--all-files]`** — Standalone tracked-tree privacy scanner: personal Windows/POSIX/WSL paths, UNC shares, OS volume paths, operator identities, workstation hostnames, RFC1918/link-local addresses, real cloud folder IDs, and credential-shaped tokens. Binary files are skipped by extension or NUL probe; a `privacy-allow` marker on a line is the only inline exemption.

## OpenCode Control (`scripts/agent/opencode-ctl.mjs`)

Every command requires `--repo <path>` and refuses to touch sessions outside that repository plus its registered `git worktree` directories. Selects the control channel with `--transport <auto|http|cli>`: `http` uses `--url <http://host:port>` (or `OPENCODE_SERVER_URL`) with optional Basic auth from `OPENCODE_SERVER_PASSWORD`; `cli` shells out to `opencode api` for dynamic auth-gated Desktop ports; `auto` probes HTTP first and falls back to the CLI on `ECONNREFUSED`, `401`, or a probe timeout. An explicit `--url` or `OPENCODE_SERVER_URL` **disables fallback**; `--bin <path>` overrides `OPENCODE_BIN`, which points at a non-PATH CLI. On Windows a `.cmd`/`.bat` shim is refused with `UNSUPPORTED_SHIM` because `execFile` cannot run it without a shell; point `--bin`/`OPENCODE_BIN` at the native `opencode` executable. Structured payloads carry `transport: "http" | "cli"`, and both transports re-run the same repo-scope checks without passing the HTTP password to the CLI.

- `active` — Prints repo-scoped active sessions with age, model, and **context-usage percentage** (never cumulative token totals). An empty result is reported as `liveness=unknown` because `/api/session/active` is process-scoped.
- `spawn --dir <abs-path> [--model provider/model[#variant]] [--title <t>] [--agent <a>] [--prompt <text>] [--allow-shared] [--wait-sec <n>] [--dry-run]` — Requires an explicit absolute workspace inside `--repo`, refuses the user home / filesystem root / ancestors of home, takes a per-worktree single-writer lock, pins the model at create time, then verifies the returned `location.directory` and model/variant (`DIR_DRIFT` / `MODEL_DRIFT`, exit `3`). Missing `--model` emits `MODEL_UNPINNED`.
- `steer <sessionID> (--text <t> | --file <f> | stdin) [--delivery steer|queue]` — Sends a prompt through the durable inbox.
- `interrupt <sessionID> [--resume]` — Interrupts only a repo-scoped session; `interrupted:false` is reported as `unknown` (nothing was running *in this daemon*).
- `approve-safe [--apply] [--decision once] [--message <m>]` — Dry-run by default. Classifies each pending permission request from **all** of `resources` and `metadata.command`, denies chained/piped commands, credential reads (`.env*`, `auth.json`, SSH/AWS/rclone/browser secrets), destructive deletes, force pushes, traversal, out-of-repo reads/writes, and dangerous flags (`-delete`, `-exec`, `--pre`, `--output`). Only a narrow read/test/git allowlist is approved, always as `"once"` — never `"always"` because `save[]` can persist a blanket rule. Negotiates the live schema reply field (`decision` on v2.1+) and retries once on a 400 key mismatch. Audits every applied reply to `.cache/approve-safe.log`. **Deadlock relief for repositories you own, not a sandbox.**
- `dedup [--apply] [--keep <sessionID>]` — Detects duplicate active writers per worktree directory and interrupts all but the oldest (or `--keep`).
- `context <sessionID>` — Read-only context-usage probe (`tokens`, `window`, `percent`, pressure, age). Unavailable experimental usage reports `UNKNOWN`, never a false `OK`.

## T3 Code Cockpit (`scripts/agent/t3-ctl.mjs`)

Host-local T3 control and telemetry wrapper around the `t3` CLI. Every call uses an `execFile` argv array, never a shell string, and is bounded by a timeout. `--t3-bin <path>` wins over `AGENT_OVERWATCH_T3_BIN`, then the `t3Bin` config value, then `where`/`which t3`. On Windows a `.cmd`/`.bat` shim is refused with `UNSUPPORTED_SHIM` (exit `4`) because it cannot be executed without a shell; point `--t3-bin` at the real `t3.exe`. Exit codes separate usage errors (`1`), project guards (`2`), model drift (`3`), and shim/timeout failures (`4`). An absent CLI is reported as `ABSENT` and never throws.

`t3-ctl launch` and `opencode-ctl spawn` hash the same canonical workspace directory (realpath, trailing separators removed, lowercased on Windows) into `agent-overwatch-launch-<sha256>.lock` in the OS temp directory, so the two cockpits genuinely contend on one launch lease instead of maintaining separate locks.

- `status [--json]` — T3 service and environment status; `ABSENT` when the CLI is missing.
- `threads` — Project-scoped thread inventory, including running and needs-input counts.
- `launch --repo <path> --provider <id> --model <slug> --message <text> [--title <text>] [--workspace worktree|root] [--base-ref <ref>] [--allow-dirty] [--plan] [--wait [--wait-ms <n>]]` — Resolves the project by matching the git top-level, refuses an unknown project (`T3_PROJECT_NOT_FOUND`, exit `2`), requires a pinned provider/model and verifies the started thread's model tuple (falling back to `t3 thread show --json` and its flat `providerInstanceId`/`model` when `t3 v0.1.16`'s start payload omits `modelSelection`; `T3_MODEL_DRIFT`, exit `3` on a mismatch or an unverifiable model), and serializes launches on the shared cross-cockpit lease. `--message -` reads the prompt from stdin; `--` precedes the positional project/message so a leading `-` is never parsed as a flag. `--worktree` needs a clean tree unless `--allow-dirty` is explicit (`UNCLEAN_WORKTREE`, exit `2`); `--plan` validates and prints the resolved launch plan (project, model, workspace strategy, canonical lease key/path, dirty-tree verdict) without acquiring the lease or starting a thread. `--wait-sec <n>` is **only** the shared-lease queue timeout. `--wait` does not block the launch: the lease is released as soon as the thread exists and completion polling then uses `--wait-ms <n>` (default `60000`) and `--poll-ms <n>`. `--workspace worktree` (default) always creates a new worktree, `root` runs in the project root, and `existing_worktree` is refused because the CLI cannot bind one (use MCP). `--worktree <ref>` remains a legacy alias for `--base-ref`.
- `send <threadID> --message <text> [--wait [--wait-ms <n>]]` — Message a thread; `--wait` polls after the turn is accepted with the same bounded wait semantics as `wait`.
- `wait`, `read`, `interrupt` — Wait on, read incrementally, or interrupt a thread through the host CLI. Standalone `wait` treats a poll timeout as failure and exits `4`.
- **Wait exit semantics:** `launch --wait` and `send --wait` exit `0` even when the completion poll times out, reporting `wait.timedOut: true`; the thread/turn was still created or accepted. Only standalone `wait` exits `4` on timeout.
- `worktrees`, `env` — Host-visible branch/worktree inventory and environment load telemetry.
- `overwatch t3 [flags]` — Delegates to `t3-ctl.mjs` with the remaining flags, exactly like `overwatch oc`/`overwatch sync`.

T3 MCP remains the preferred surface for linked machines and existing-worktree binding; `t3-ctl.mjs` is the host-local fallback. See [`../../orchestrator/skills/t3-code-agent/SKILL.md`](../../orchestrator/skills/t3-code-agent/SKILL.md).

## Swarm Planner (`scripts/agent/swarm-plan.mjs`)

Deterministic dry-run planner for the opt-in swarm overlay. It never launches a thread, writes a file, or changes config.

- `--repo <path>` — Repository whose `.agent-harness.json` and topology the roster uses.
- `--tasks <n>` — Number of independently deliverable task lanes (demand input, not a fleet-size target).
- `--scouts <n>` — Overrides the demand-derived scout count (one per workstream by default).
- `--phase <active|feature-complete|turn-end>` — Demand profile: implementation lanes, feature-completion audits, or the end-of-turn verification/research burst.
- `--pressure <none|elevated|severe>` — Live machine pressure from `t3_environment_read`; `elevated` holds new implementer, scout, and verifier lanes (the coordinator continues), `severe` pauses the coordinator as well. The deterministic roster itself is unchanged.
- `--provider <id>` / `--model <slug>` — Pins automated lanes to a verified provider/model.
- `--base-ref <ref>` — Base for every implementer worktree (`startFromOrigin: true`).
- `--max-sessions <n>` — Optional explicit cap. Omit it for demand-driven scaling; a numeric cap is an operator policy choice, never a hidden default.
- `--json` — Machine-readable roster for `_handoff/HANDOFF.md` and launch scripts.

The emitted roster contains exactly one coordinator, an implementer lane per independent task with `workspaceStrategy: { type: "worktree", baseRef, startFromOrigin: true }`, read-only scout lanes for unresolved evidence questions, and a verifier lane last when `swarmRequireVerifier` is true. It fails closed with `SWARM_TOS_VIOLATION` (exit `2`) when an automated lane names an interactive-only provider, and with a roster error when the demand cannot satisfy the configured constraints. See [`../explanation/swarm-overlay.md`](../explanation/swarm-overlay.md) and [`../how-to/run-an-opt-in-swarm.md`](../how-to/run-an-opt-in-swarm.md).

## Google Drive Sync (`scripts/agent/drive-code-sync.mjs`)

`--repo <path> --remote <name:subdir>` are required. The remote path must be a non-empty subdirectory — `remote:` and `remote:/` are refused because they address the remote root.

- Default mode is `copy` (whitelist upload, no remote deletes). `--prune-remote` (alias `--mirror`) opts into `sync --delete-excluded`; it first runs a `--dry-run` preflight, parses the `Deleted:` count, and aborts above `--max-delete-pct` (`5`) unless `--allow-mass-delete` is supplied.
- The file list is built from `git ls-files -z` and filtered in JavaScript before writing: secrets (`.env*`, keys, `rclone.conf`, credential stores) are **never** overridable, while binaries, archives, model weights, media, `target/`, `node_modules/`, `.venv/`, `dist/`, and files above `--max-file-size-mib` are skipped. The list is validated as UTF-8 without BOM, CR, or NUL. `--exclude <regex>` and `--include <path>` refine the set.
- Mandatory guards: empty list (`EMPTY_LIST_ABORT`, never forceable), `--min-files` (`10`), >50% shrink versus the previous run, payload cap `--max-mib` (`250`, `--force` to override), and a machine-wide lock in the OS temp directory with stale-PID takeover, tombstone-rename TOCTOU protection, and `--wait-sec` queueing.
- Pacing defaults: `--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8` (`--pacer-min-sleep <duration>` overrides the pacer). `--config <path>` wins; otherwise the first resolved `rclone.conf` is passed explicitly (Windows `%APPDATA%`, then `%XDG_CONFIG_HOME%`, then `~/.config`, then `~/.rclone.conf`). Zero configs or multiple ambiguous configs abort with the candidate list. Credentials are never read or printed.
- `--apply` is required to execute rclone; `--dry-run` passes rclone's own dry run; `--json` prints a machine summary; exit codes separate guards (`2`), lock contention (`3`), and rclone failure (`4`).

## Unified Wakeup / Doctor (`scripts/agent/overwatch.mjs`)

`overwatch.mjs [wakeup|doctor|sync|oc|t3|ag] [--repo <dir>] [--json] [--strict] [--ag-home <dir>] [--index <file>] [--index-max-age-h <n>] [--yellow <n>] [--red <n>] [--age-warn-min <n>] [--active-window-min <n>] [--timeout-ms <n>] [--redact-paths]`

- `wakeup` — One deterministic status sweep: disk headroom, git branch/HEAD/dirty/untracked, worktrees with merged/superseded evidence and removal preconditions, `audit-guard` counts, inbox readiness/warnings, repo-scoped OpenCode sessions with context-usage pressure, Antigravity composite liveness (`ACTIVE` / `IDLE` / `STOPPED` / `UNKNOWN`), an additive `report.t3` probe (`OK` / `ABSENT` / `DEGRADED` / `UNSUPPORTED_SHIM`, running/needs-input/stale counts), rclone lock state, and Drive `INDEX` staleness (mtime plus a declared `Last updated` timestamp). T3 warnings stay in `report.warnings` unless `t3WakeupCritical` promotes them. `--strict` exits `1` on critical findings.
- `doctor` — PASS/WARN/FAIL environment checks (Node, git, rclone, T3 CLI/version/auth as WARN-only when absent, config resolution, installed tools or source siblings, inbox, disk, lock, Antigravity data dir, privacy, links, AI packets). Exits `1` on a FAIL.
- `sync` / `oc` / `t3` — Delegates to `drive-code-sync.mjs` / `opencode-ctl.mjs` / `t3-ctl.mjs` with the remaining flags.
- `ag` — Antigravity liveness only. `--redact-paths` replaces the repo, home, temp, and username with `<repo>`/`<home>`/`<tmp>`/`<user>` before printing, for safe public issue reports.

## Release & Coverage Gate (`scripts/verify-release.mjs`)

- `node scripts/verify-release.mjs [--tag vX.Y.Z] [--repo <dir>]` (`npm run release:check`) — Validates SemVer parity, zero runtime dependencies, Keep a Changelog format and compare links, release-note sections, Git tag parity, pure 7-bit ASCII `.mjs` sources, 100% CLI/configuration documentation coverage, scaffold-config parity, and a **zero-finding privacy scan over every git-tracked file**.
