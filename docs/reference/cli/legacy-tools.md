# Legacy Non-T3 Tools Reference

> **LEGACY - Non-T3 Only; banned inside T3 Code.** T3 Code threads must use the native T3 control surface (`t3_thread_send`, `t3_thread_read`, `t3_thread_launch`, `t3_thread_list`, Always-ON 15m Single T3-Side Supervisor schedules, and the five global T3 role skills under `~/.agents/skills/`). Never arm `inbox-watchdog.mjs --wait`, `inbox-watchdog.mjs --check`, or direct-daemon `opencode-ctl.mjs` playbooks inside a T3 Code thread.

These pre-T3 compatibility tools remain only for explicit non-T3 legacy harnesses that opt into `_handoff/inbox/` or a direct local OpenCode daemon. They are installed only when a non-T3 cockpit or `--include-legacy` is selected.

## Legacy `inbox-watchdog.mjs` (Non-T3 Only)

- **`inbox-watchdog.mjs`:**
  - `--check [--min-age-sec 30] [--repo <dir>] [--min-free-gib <N>]` - Instant JSON snapshot: ready packets, `settling` packets with `readyInSec`, `staged` drafts, watcher lock telemetry, `staleReady` alerts, plus `warnings[]` for `_staging/` drafts older than `stagingDraftWarnSec` (`900s`), unread `inbox/` packets older than `inboxUnreadWarnSec` (`300s`), and a missing watcher.
  - `--wait [--timeout-sec 3600] [--poll-ms 2500] [--min-age-sec 30] [--replace] [--repo <dir>] [--min-free-gib <N>]` - Acquires `.cache/inbox-watchdog.lock` atomically (heartbeat freshness, `SIGINT`/`SIGTERM` cleanup), ignores `_`- and `.`-prefixed folders, holds packets until quiescent and free of `*.tmp`/`*.part`/`*.swp`, and prints a JSON event on readiness, low disk, or **clean expiry** (`status: "clean_expiry"`, lock removed, exit `0`). The `3600s` default matches a one-hour scheduled wakeup cadence.
  - `--draft <slug> (--text <str> | --from <file> | stdin) [--repo <dir>]` - Validates `<slug>` containment and atomically writes `_handoff/inbox/_staging/<slug>/PROMPT.md`.
  - `--send <slug> [--immediate] [--min-age-sec 30] [--repo <dir>]` (alias `--promote`) - Promotes a staged packet into `_handoff/inbox/<slug>/` with `.ready.json`, honoring the settle queue unless `--immediate`.
  - `--recall <slug> [--repo <dir>]` - Moves an unconsumed packet back into `_staging/` during the settle window.
  - `--stage <slug> (--text <str> | --from <file> | stdin) [--immediate] [--min-age-sec 30] [--repo <dir>]` - Writes `_handoff/inbox/<slug>/PROMPT.md` directly (rejects `..`, leading dots, symlinks).
  - `--write-handoff [--max-lines 60] (--text <str> | --from <file> | stdin) [--repo <dir>]` - Atomically writes and line-caps `_handoff/HANDOFF.md`.

## Legacy `opencode-ctl.mjs` (Non-T3 Only)

Legacy direct-daemon control surface **outside T3 Code only** (never inside T3 Code; use `t3_thread_*` there):

Every command requires `--repo <path>` and refuses to touch sessions outside that repository plus its registered `git worktree` directories. Selects the control channel with `--transport <auto|http|cli>`: `http` uses `--url <http://host:port>` (or `OPENCODE_SERVER_URL`) with optional Basic auth from `OPENCODE_SERVER_PASSWORD`; `cli` shells out to `opencode api` for dynamic auth-gated Desktop ports; `auto` probes HTTP first and falls back to the CLI on `ECONNREFUSED`, `401`, or a probe timeout. An explicit `--url` or `OPENCODE_SERVER_URL` **disables fallback**; `--bin <path>` overrides `OPENCODE_BIN`, which points at a non-PATH CLI. On Windows a `.cmd`/`.bat` shim is refused with `UNSUPPORTED_SHIM` because `execFile` cannot run it without a shell; point `--bin`/`OPENCODE_BIN` at the native `opencode` executable. Structured payloads carry `transport: "http" | "cli"`, and both transports re-run the same repo-scope checks without passing the HTTP password to the CLI.

- `active` - Prints repo-scoped active sessions with age, model, and **context-usage percentage** (never cumulative token totals). An empty result is reported as `liveness=unknown` because `/api/session/active` is process-scoped.
- `spawn --dir <abs-path> [--model provider/model[#variant]] [--title <t>] [--agent <a>] [--prompt <text>] [--allow-shared] [--wait-sec <n>] [--dry-run]` - Requires an explicit absolute workspace inside `--repo`, refuses the user home / filesystem root / ancestors of home, takes a per-worktree single-writer lock, pins the model at create time, then verifies the returned `location.directory` and model/variant (`DIR_DRIFT` / `MODEL_DRIFT`, exit `3`). Missing `--model` emits `MODEL_UNPINNED`.
- `steer <sessionID> (--text <t> | --file <f> | stdin) [--delivery steer|queue]` - Sends a prompt through the durable inbox.
- `interrupt <sessionID> [--resume]` - Interrupts only a repo-scoped session; `interrupted:false` is reported as `unknown` (nothing was running *in this daemon*).
- `approve-safe [--apply] [--decision once] [--message <m>]` - Dry-run by default. Classifies each pending permission request from **all** of `resources` and `metadata.command`, denies chained/piped commands, credential reads (`.env*`, `auth.json`, SSH/AWS/rclone/browser secrets), destructive deletes, force pushes, traversal, out-of-repo reads/writes, and dangerous flags (`-delete`, `-exec`, `--pre`, `--output`). Only a narrow read/test/git allowlist is approved, always as `"once"` - never `"always"` because `save[]` can persist a blanket rule. Negotiates the live schema reply field (`decision` on v2.1+) and retries once on a 400 key mismatch. Audits every applied reply to `.cache/approve-safe.log`. **Deadlock relief for repositories you own, not a sandbox.**
- `dedup [--apply] [--keep <sessionID>]` - Detects duplicate active writers per worktree directory and interrupts all but the oldest (or `--keep`).
- `context <sessionID>` - Read-only context-usage probe (`tokens`, `window`, `percent`, pressure, age). Unavailable experimental usage reports `UNKNOWN`, never a false `OK`.
