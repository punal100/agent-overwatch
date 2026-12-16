---
name: opencode-agent
description: Use when supervising, steering, rotating, or debugging OpenCode Desktop (v2) sessions over Remote MCP or opencode-ctl.mjs (--transport auto|http|cli and opencode api fallback).
---
# OpenCode Agent (Web Orchestrator Skill)

Tool-specific instructions for **OpenCode Desktop** (v2). Combine with `pc-dev-workspace`, `t3-code-agent`, and `project-drive-sync`.

## T3-Managed Threads vs. Direct Local Daemon

- **T3-managed session (`provider = opencode` inside a T3 Code thread):** the T3 thread is the control surface. Use `t3_thread_send` / `t3_thread_read` / `t3_thread_wait` / `t3_thread_interrupt` / `t3_thread_configure` (see [`t3-code-agent`](../t3-code-agent/SKILL.md)) and do not spawn a second `opencode-ctl.mjs` writer against the same worktree. T3 enforces one running turn per thread, not one writer per path, so the shared launch lease and `git worktree list` check still apply.
- **Direct local daemon (no T3 thread owns it):** use `opencode-ctl.mjs` with `--transport <auto|http|cli>`; `auto` (default) probes HTTP first and falls back to `cli` on `ECONNREFUSED`, `401`, or probe timeout. Explicit `--url` / `OPENCODE_SERVER_URL` **disables fallback** so a supervisor never acts on a different daemon; `OPENCODE_BIN` points at a non-PATH CLI.
- **Shared launch lease:** `opencode-ctl.mjs spawn` and host-local `t3-ctl.mjs launch` contend on the same OS-temp lease `agent-overwatch-launch-<sha256>.lock`; T3 worktree paths are reconciled after release. Structured JSON carries `transport: "http" | "cli"`; `overwatch.mjs wakeup` stays HTTP-only under `auto` unless `openCodeTransport: "cli"` is explicit.

## Direct Dispatch, Rotation & `/goal`

OpenCode Desktop runs against an official local shared background service (`opencode service status` -> `http://127.0.0.1:<port>`).

- **CLI resolution & auth:** resolve `opencode` on `PATH`, else the bundled Desktop CLI sidecar (`opencode-cli.exe` / `opencode-cli`). Check providers read-only with `& $cli auth list`; have the operator connect them in **OpenCode Desktop Settings -> Providers** (or `/connect`).
- **PowerShell quoting (mandatory):** pass prompts in single-quoted literals (`'...'`) or single-quoted here-strings (`@'...'@`), never double-quoted `"..."`, so Markdown backticks survive.
- **Launch / steer / rotate:** pipe `"" | & $cli run -m '<PROVIDER/MODEL#VARIANT>' --auto --title '<STEP-ID>: <short goal>' $prompt`; steer in place (`-s <session_id>`) only for `< 3`-strike nudges or transient stream drops; rotate at `1.5-3h` or `~200K` tokens via `_handoff/HANDOFF.md` (`inbox-watchdog.mjs --write-handoff`) and a fresh `--title`; flags include `-w`/`--worktree`, `--format json`, `--thinking`, `--auto`.
- **No native `/goal` expansion in `run`:** `opencode run` posts to `/api/session/{sessionID}/prompt` and does not expand leading slash commands (`--command` removed in v2), and `/openapi.json` exposes no `/goal` endpoint. Every session opens with a structured `Session /goal` block (Objective, Scope, Hard Constraints, Evidence-Backed Completion Conditions); never mark it complete before verification exits `0`. Record major numbered goals with `record-prompt.mjs --kind goal`. To trigger a `.opencode/commands/` command, use `opencode api session.command --param sessionID=<id> --data '{"name":"<cmd>","text":"<args>"}'`.

## Native `opencode api` Control Surface (Anti-Stuck & Anti-Duplicate)

Every v2.5+ HTTP route carries the `/api/...` prefix; legacy v1 paths (`/session/...`, `/abort`) answer with HTML or `HTTP 405`. Always go through `opencode api` (which discovers the auth-gated port), or `opencode-ctl.mjs --transport auto|cli`, rather than hand-rolled HTTP:

1. **Anti-collision:** `opencode api GET /api/session/active` has no directory field and is scoped to this OpenCode process. Intersect it with `?directory=<abs repo>` listings via `opencode-ctl.mjs active --repo <path>`; an empty intersection is `liveness=unknown`, never idle. Interrupt the lingering session for the step instead of launching a colliding duplicate.
2. **Interrupt:** `opencode api POST /api/session/<id>/interrupt` stops the turn in place; `interrupted:false` means this daemon had nothing to stop (treat as `unknown`). Only if a child subprocess survives the interrupt do you inspect and kill orphaned child PIDs.
3. **Durable-inbox dispatch:** `opencode api POST /api/session` (`session.create`; optional `title`, `agent`, `model`, `parentID`, `location.directory`) then `POST /api/session/<id>/prompt --data '{"text":"..."}'` (`session.prompt`); long runs stream live into Desktop and the Remote MCP `run_command` wrapper never blocks to timeout.
4. **Health probes while live:** `GET /api/experimental/session/<id>/context/usage` (use window `percent`, never cumulative tokens), `GET /api/session/<id>/inbox`, `GET /api/session/<id>/permission`, `GET /api/session/<id>/form`, and `POST /api/session/<id>/background` to push a blocking tool call into the background.
5. **Degrade gracefully:** on a pre-v2.5 CLI without `api`, fall back to `run`/`session` verbs after reading `/openapi.json`; only use operation IDs that exist there.

## `opencode-ctl.mjs` Workspace Isolation & Safe Permissions

- **Always pass `--repo <path>`:** every command (`active`, `spawn`, `steer`, `interrupt`, `approve-safe`, `dedup`, `context`) refuses sessions outside the repo and its registered worktrees.
- **Spawn:** `spawn --repo <path> --dir <abs-path> --model <provider/model#variant>` refuses home/roots/outside paths, takes a per-worktree single-writer lock, sends `location.directory` + full model tuple, and verifies the result (`DIR_DRIFT`/`MODEL_DRIFT` exit `3`; missing `--model` emits `MODEL_UNPINNED`).
- **Dedup:** `dedup --repo <path>` reports keeper and duplicates; `--apply` interrupts all but the keeper (oldest by default, or `--keep <id>`).
- **Approve-safe:** `approve-safe --repo <path>` is a dry run until `--apply`; it rejects chained/piped commands, credential reads, destructive deletes, force pushes, traversal, out-of-repo access, and dangerous flags. Only a narrow read/test/git allowlist is approved, always `"once"`, never `"always"`. It is deadlock relief for owned repos, not a security sandbox.
- **Context pressure:** `context <id>` reports `tokens`, `window`, `percent`, and `OK`/`YELLOW`/`RED`; missing experimental endpoint is `UNKNOWN`, never `OK`.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/control-surface.md`](references/control-surface.md) | Service/transport resolution, T3-managed vs direct daemon, PowerShell dispatch, `/goal` limits, native `/api` routes, repo scope, WAL-safe inspection |
| [`references/subagents-and-research.md`](references/subagents-and-research.md) | Dual-harness pairing, Thin-Coordinator delegates, Context7 setup, 7-scenario steering, queue interface |

## Dual-Harness Pairing, Subagents, Research & Steering

- **Role beyond writer:** even when Antigravity is primary, pair OpenCode for planning, external research verification (Context7, primary docs, papers, forums), adversarial auditing, and independent cross-checking of diffs, logs, and visual outputs. Keep one writer per shared tree or isolate in `git worktree` (`-w`); operator may override `single-harness` or `dual-harness`.
- **Thin Coordinator:** primary `build` delegates scouting (`> 2` files) and research to `@explore` (`.opencode/agents/explorer.md`, `2-4` parallel), implementation slices to `@implementer`/`general` (or isolated `-w` worktrees), and read-only verification (`edit: deny`) to `@verifier` (OpenCode v2 removed `@scout`).
- **Context7 setup:** `opencode plugin add @upstash/context7-opencode` or `mcp.servers` in `opencode.json`; use `resolve-library-id` -> `query-docs`, fall back to installed `ctx7` CLI (`ctx7 library` -> `ctx7 docs`, never `npx --yes`) or local `--help`/headers; tag findings `HIGH`/`MEDIUM`/`LOW`, guard the 4 pitfalls, and emit `RESEARCH_NEEDED` when search is unavailable.
- **7-scenario CLI steering:** thrashing (`< 3` tries -> `run -s <id>` with root cause and revert; `>= 3` -> fresh session); local brute-force (research docs, cite exact log + canonical versioned fix); `/goal` rule drift (revert frozen-file edits and rotate immediately); partial win/yak-shave (revert out-of-scope edits, delta-only prompt if context `< 100K`, else fresh); abrupt stop/crash (inspect `service status`, orphaned PIDs, disk, `git diff`, `opencode.log`, `/api/session/active`, interrupt lingering turn before replacement, then resume/rotate/pause); scenarios 6-7 (colliding duplicate, context pressure/rotation) live in [`references/subagents-and-research.md`](references/subagents-and-research.md).
- **WAL-safe inspection:** use `& $cli session list` and `& $cli session export <session_id>` inside the repo working directory rather than raw `sqlite3 ?mode=ro` on `opencode.db` (active v2 turns stay in `opencode.db-wal`). Extra read-only commands: `service status`, `stats`, `debug agents`, `debug config`, `models`, `auth list`, `mcp list`.
- **Security:** never run `opencode uninstall`, never read `auth.json` or secret tables (`credential`, `env_secret`, `account`), never open `opencode.db` read-write.
- **`agent-harness` gates:** confirm `/api/session/active`, live context, and verification commands exit `0` before claiming a step complete. Steer the active main session or active timer-loop thread(s) with explicit `mode: "steer"` when using T3 tools; keep `t3_queue` handled only after inspecting message + `targetRunId`.
