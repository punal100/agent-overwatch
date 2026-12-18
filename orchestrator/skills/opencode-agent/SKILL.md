---
name: opencode-agent
description: Use when supervising, steering, rotating, or debugging non-T3 legacy OpenCode Desktop direct-daemon sessions; inside T3 Code use t3-code-agent from the T3 thread surface instead.
---
# OpenCode Agent (Web Orchestrator Skill)

**OpenCode Desktop**: combine the five standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`); load [`references/control-surface.md`](references/control-surface.md) and [`references/subagents-and-research.md`](references/subagents-and-research.md).

## T3-Managed Threads vs. Legacy Direct Local Daemon

- **LEGACY - Non-T3 Only; banned inside T3 Code:** T3 threads use [`t3-code-agent`](../t3-code-agent/SKILL.md) (`t3_thread_*`) instead of `inbox-watchdog.mjs --wait` or direct-daemon `opencode-ctl.mjs`; legacy playbooks live in [`legacy-tools.md`](../../../docs/reference/cli/legacy-tools.md).
- **T3-managed (`provider = opencode` inside a T3 Code thread):** the T3 thread is the control surface: use `t3_thread_*`, pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)`, prefer event-driven `delegate_task` (`parentThreadId` + callbacks) over `360s` timer polling, and resolve tiers via `overwatch.mjs models --tier <tier> --json` (5 tiers incl `cron`, `.agent-harness.local.json`). Do not spawn a second `opencode-ctl.mjs` writer.
- **Direct local daemon (LEGACY - Non-T3 only):** use `opencode-ctl.mjs` with `--transport <auto|http|cli>`; `auto` probes HTTP then falls back to `cli` on `ECONNREFUSED`, `401`, or timeout; explicit `--url`/`OPENCODE_SERVER_URL` disables fallback. Spawn and `t3-ctl.mjs launch` share the OS-temp lease `agent-overwatch-launch-<sha256>.lock`.

## Legacy Non-T3 Dispatch, Rotation & `/goal`

- **CLI and auth:** prefer `opencode` on `PATH`, else the bundled CLI sidecar; check providers read-only via `auth list` and let operator connect them in Desktop **Settings -> Providers**; pass PowerShell prompts single-quoted.
- **Launch and rotate:** `"" | & $cli run -m '<PROVIDER/MODEL#VARIANT>' --auto --title '<STEP-ID>: <goal>' $prompt`; steer in place (`-s <id>`) for nudges or transient drops; rotate at `>= 150 min (2.5h)` or `~200K` tokens via `_handoff/HANDOFF.md` and fresh `--title`.
- **No native `/goal` expansion in `run`:** `opencode run` posts to `/api/session/{sessionID}/prompt` and ignores slash commands; open every session with a structured `Session /goal` block (Objective, Scope, Constraints, Evidence-Backed Completion Conditions), never mark complete before verification exits `0`, and invoke `.opencode/commands/` via `opencode api session.command`.

## Legacy Non-T3 `opencode api` Control Surface

Every v2.5+ HTTP route carries the `/api/...` prefix; legacy v1 paths (`/session/...`, `/abort`) answer HTML or `HTTP 405`. Prefer `opencode api` or `opencode-ctl.mjs --transport auto|cli` over hand-rolled HTTP:

1. **Anti-collision:** `opencode api GET /api/session/active` lacks a directory field; intersect with `?directory=<abs repo>` listings via `opencode-ctl.mjs active --repo <path>`, treat empty intersection as `liveness=unknown` never idle, and interrupt lingering same-step sessions instead of a colliding duplicate.
2. **Interrupt and dispatch:** `POST /api/session/<id>/interrupt` stops the turn in place (`interrupted:false` means `unknown`); kill orphaned child PIDs only if a child survives. Create via `POST /api/session` and send with `POST /api/session/<id>/prompt --data '{"text":"..."}'`; long runs stream into Desktop so Remote MCP `run_command` never blocks.
3. **Probes and fallback:** use `GET /api/experimental/session/<id>/context/usage` (`percent`, never cumulative tokens), `GET /api/session/<id>/inbox`, `GET /api/session/<id>/permission`, `GET /api/session/<id>/form`, and `POST /api/session/<id>/background`; on pre-v2.5 read `/openapi.json` and use only existing operation IDs.

## Legacy CLI Workspace, Permissions & Pairing

- **Always pass `--repo <path>`:** `active`, `spawn`, `steer`, `interrupt`, `approve-safe`, `dedup`, and `context` refuse outside-repo sessions; `spawn --dir <abs>` rejects home/roots/outside paths, takes a per-worktree single-writer lock, verifies `DIR_DRIFT`/`MODEL_DRIFT` (exit `3`), and requires `--model` (`MODEL_UNPINNED`).
- **Dedup, approvals, context:** `dedup --repo <path> --apply` interrupts all but the oldest keeper (`--keep <id>`); `approve-safe --repo <path>` dry-runs until `--apply`, approves a narrow read/test/git allowlist `"once"`, and rejects chained commands, credentials, destructive deletes, force pushes, traversal, and out-of-repo access; `context <id>` reports `tokens`/`window`/`percent` (`UNKNOWN`, never `OK`, when missing).
- **Dual-harness and Thin Coordinator:** pair OpenCode for planning, research verification, adversarial audits, and cross-checking with `single-harness`/`dual-harness` overrides and `git worktree` isolation; `@explore`/`@implementer`/`@verifier` (`edit: deny`) run `2-4` read-only lanes or one writer per tree.
- **Context7 and research:** configure `@upstash/context7-opencode` or `mcp.servers` in `opencode.json`; use `resolve-library-id` -> `query-docs` (installed `ctx7` CLI fallback, never `npx --yes`), tag `HIGH`/`MEDIUM`/`LOW`, and emit `RESEARCH_NEEDED` when unavailable.
- **Steering, queue and security:** follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` drain; use `session list`/`export` instead of raw `sqlite3` on `opencode.db`, and confirm `agent-harness` verification commands exit `0` before claiming complete.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/control-surface.md`](references/control-surface.md) | Service, transport, T3 vs daemon, quoting, `/goal`, routes, scope, WAL |
| [`references/subagents-and-research.md`](references/subagents-and-research.md) | Dual-harness pairing, delegates, Context7, 11-scenario steering, queue |
