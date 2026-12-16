# OpenCode Control Surface & Dispatch Reference

Owned by `opencode-agent`. Load `pc-dev-workspace` plus the standing `Skills` before dispatching OpenCode work.

> **LEGACY - Non-T3 Only; banned inside T3 Code:** this direct-daemon reference applies only outside T3 Code. Inside T3 Code use [`t3-code-agent`](../../t3-code-agent/SKILL.md) (`t3_thread_*`) and never run `inbox-watchdog.mjs --wait` or direct-daemon `opencode-ctl.mjs`; legacy playbooks are quarantined in [`docs/reference/cli/legacy-tools.md`](../../../../docs/reference/cli/legacy-tools.md).

## Service, Transport & Resolution

- OpenCode Desktop runs against an official local shared background service (`opencode service status` -> `http://127.0.0.1:<port>`).
- **CLI resolution:** resolve `opencode` on `PATH`, then the bundled Desktop sidecar (`opencode-cli.exe` / `opencode-cli`). Verify providers read-only with `& $cli auth list`; have the operator connect providers in **OpenCode Desktop Settings -> Providers** or `/connect`.
- **Transports:** `opencode-ctl.mjs --transport <auto|http|cli>` selects `http` (live `/api` surface) or `cli` (`opencode api` for dynamic auth-gated ports); `auto` probes HTTP first and falls back to CLI on `ECONNREFUSED`, `401`, or a probe timeout. Explicit `--url` or `OPENCODE_SERVER_URL` disables fallback so a supervisor never acts on a different daemon; `OPENCODE_BIN` points at a non-PATH CLI.
- **Structured evidence:** JSON output carries `transport: "http" | "cli"`. `opencode api` may start the background service, so `overwatch.mjs wakeup` stays HTTP-only under `auto` and uses CLI only when `openCodeTransport: "cli"` is explicit.

## T3-Managed vs Direct Local Daemon

- **T3-managed (`provider = opencode` inside a T3 Code thread):** the T3 thread is the control surface. Use `t3_thread_send` / `t3_thread_read` / `t3_thread_wait` / `t3_thread_interrupt` / `t3_thread_configure` (see [`../../t3-code-agent/SKILL.md`](../../t3-code-agent/SKILL.md)); pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` in single-project chats, prefer event-driven `delegate_task` with linked `parentThreadId` and completion callbacks over `360s` timer polling, and resolve tiers via `overwatch.mjs models --tier <tier> --json`. Do not spawn a second `opencode-ctl.mjs` writer against the same worktree.
- T3 enforces one running turn per thread, not one writer per path; the shared launch lease and `git worktree list` check still apply.
- **Shared launch lease:** `opencode-ctl.mjs spawn` and host-local `t3-ctl.mjs launch` contend on the same OS-temp lease `agent-overwatch-launch-<sha256>.lock` (canonical realpath, trailing separators stripped, lowercased on Windows). T3 assigns worktree paths server-side, so reconcile launched worktree paths with `t3_worktree_list` after the lease releases.

## PowerShell Quoting & CLI Dispatch

- **Mandatory quoting:** always pass prompts in single-quoted literals (`'...'`) or single-quoted here-strings (`@'...'@`), never double-quoted `"..."`, so Markdown inline-code backticks are preserved.
- **Fresh focused session:**
  ```powershell
  $prompt = @'
  <prompt>
  '@
  "" | & $cli run -m '<PROVIDER/MODEL#VARIANT>' --auto --title '<STEP-ID>: <short goal>' $prompt
  ```
  Always pipe `"" |` in non-TTY shells so `run` sees immediate stdin EOF.
- **Steer in-place (`-s <session_id>`):** only for `< 3`-strike nudges or transient stream-drop recovery within the same healthy step:
  ```powershell
  $prompt = @'
  <prompt>
  '@
  "" | & $cli run -s '<session_id>' -m '<PROVIDER/MODEL#VARIANT>' --auto $prompt
  ```
- **Rotation (legacy non-T3 direct-daemon path only; see [`legacy-tools.md`](../../../../docs/reference/cli/legacy-tools.md)):** check usage via `& $cli session export <session_id>`; at a verified commit boundary write `_handoff/HANDOFF.md` directly and launch a brand-new `--title` session reading it. Never reuse `-s <session_id>` after `/goal` rule drift or multi-try context poisoning; treat `/compact` only as an emergency fallback. In T3 Code rotate with `overwatch-orchestrator` only.
- **Useful flags:** `-w` / `--worktree[=<name>]`, `--format json`, `--thinking`, `--auto`.

## `/goal` Limitation & Structured Contract

- `opencode run <message>` posts directly to `/api/session/{sessionID}/prompt` and does **not** expand leading slash commands (`--command` was removed in OpenCode v2); `/openapi.json` exposes no native `/goal` API endpoint.
- Never rely on a leading `/goal` string inside `opencode run` to start an autonomous loop; send explicit, self-contained milestone prompts and supervise/rotate externally.
- Every OpenCode session opens with a structured `Session /goal` block: Objective, Scope, Hard Constraints, Evidence-Backed Completion Conditions. Never mark complete before the required verification gate exits `0`. Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`.
- To trigger a command registered under `.opencode/commands/` programmatically: `opencode api session.command --param sessionID=<id> --data '{"name":"<cmd>","text":"<args>"}'`.

## Native `opencode api` Routes (v2.5+)

Every v2.5+ HTTP route carries the `/api/...` prefix. Legacy v1 paths (`/session/...`, `/abort`) are not aliases and answer with HTML or `HTTP 405`. Always go through `opencode api` or `opencode-ctl.mjs --transport auto|cli`:

1. **`GET /api/session/active`:** returns the active-session map with no directory field and is scoped to this OpenCode process. Filter with `?directory=<abs repo>` session listings (and each worktree) and intersect via `node scripts/agent/opencode-ctl.mjs active --repo <path>`. An empty intersection is `liveness=unknown`, never "idle"; a lingering session for the same step is interrupted, not duplicated.
2. **`POST /api/session/<id>/interrupt`:** no body, stops the turn in place. `interrupted:false` means *this* daemon had nothing to stop; treat as `unknown`. Only if a child subprocess survives the interrupt do you inspect and kill orphaned child PIDs.
3. **`POST /api/session` then `POST /api/session/<id>/prompt`:** `session.create` (optional `title`, `agent`, `model`, `parentID`, `location.directory`) then `session.prompt` with `{"text":"..."}` (`text` is the only required field). Long runs stream live into Desktop so `run_command` never blocks to timeout.
4. **Health probes while live:** `GET /api/experimental/session/<id>/context/usage` (window-relative `percent`, never cumulative `session.tokens`), `GET /api/session/<id>/inbox`, `GET /api/session/<id>/permission`, `GET /api/session/<id>/form`, and `POST /api/session/<id>/background` (no body) to push a blocking tool call into the background instead of aborting.
5. **Pre-v2.5 fallback:** if the CLI lacks `api`, use `run`/`session` verbs, reading `/openapi.json` first and only using operation IDs that exist there. Never invent routes.

## `opencode-ctl.mjs` Repo Scope & Isolation

- Always pass `--repo <path>`; every command (`active`, `spawn`, `steer`, `interrupt`, `approve-safe`, `dedup`, `context`) refuses a session outside the repo or its registered `git worktree` directories.
- **Spawn:** `spawn --repo <path> --dir <abs-path> --model <provider/model#variant>` refuses home, filesystem roots, home ancestors, and out-of-repo paths; takes a per-worktree single-writer lock; sends `location.directory` plus the full `{providerID, id, variant}` tuple; verifies directory and model. `DIR_DRIFT`/`MODEL_DRIFT` exit `3`; missing `--model` emits `MODEL_UNPINNED`.
- **Dedup:** `dedup --repo <path>` reports keeper and duplicates per worktree; `--apply` interrupts all but the keeper (oldest by default, or `--keep <id>`).
- **Approve-safe:** `approve-safe --repo <path>` dry-runs until `--apply`; it rejects chained/piped commands, credential reads (`.env*`, `auth.json`, SSH/AWS/rclone/browser stores), destructive deletes, force pushes, traversal, out-of-repo access, and dangerous flags (`-delete`, `-exec`, `--pre`, `--output`). Only a narrow read/test/git allowlist is approved, always `"once"`, never `"always"`. It is deadlock relief for owned repos, not a security sandbox.
- **Context pressure:** `context <id>` reports `tokens`, `window`, `percent`, and `OK`/`YELLOW`/`RED`; use `percent` as primary and absolute caps only as a fallback; unavailable experimental endpoint is `UNKNOWN`, never `OK`.

## WAL-Safe Inspection & Security

- Inspect live turns via `& $cli session list` and `& $cli session export <session_id>` inside the repo working directory instead of raw `sqlite3 ?mode=ro` on `opencode.db` (active v2 turns stay in `opencode.db-wal` until checkpointed).
- Additional read-only commands: `service status`, `stats` (`--days`, `--models`, `--cost`, `--tools`), `debug agents`, `debug config`, `models`, `auth list`, `mcp list`.
- **Never** run `opencode uninstall`, never read `auth.json` or secret tables (`credential`, `env_secret`, `account`), and never open `opencode.db` read-write.
- **`agent-harness` gates:** verify `/api/session/active` before dispatch and run the normal verification commands before completion; follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` drain instead of duplicating them here.
