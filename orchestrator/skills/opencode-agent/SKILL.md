---
name: opencode-agent
description: Use when the user wants to supervise, steer, rotate, or debug an OpenCode Desktop (v2) session. Web Orchestrator skill for supervising and steering OpenCode Desktop (v2) via its official local shared background service over the self-hosted Remote MCP ultra-minimal 3-tool profile (run_command handles every launch and auto-promotes long runs into tracked background jobs; read_image and write_file complete the surface), Thin-Coordinator subagents, WAL-safe CLI inspection, single-quoted PowerShell dispatch, and direct 1.5-3h HANDOFF.md session rotation. Distinguishes T3-managed OpenCode threads from direct local daemon control with opencode-ctl.mjs --transport auto|http|cli and the opencode api fallback.
---
# OpenCode Agent (Web Orchestrator Skill)

Tool-specific instructions for **OpenCode Desktop** (v2). Combine with `pc-dev-workspace`.

## T3-Managed Threads vs. Direct Local Daemon

- **T3-managed session (`provider = opencode` inside a T3 Code thread):** the T3 thread is the control surface. Use `t3_thread_send` / `t3_thread_read` / `t3_thread_wait` / `t3_thread_interrupt` / `t3_thread_configure` (see [`t3-code-agent`](../t3-code-agent/SKILL.md)) and do not spawn a second `opencode-ctl.mjs` writer against the same worktree. T3 enforces one running turn per thread, but it does **not** enforce one writer per path, so the shared launch lease and a `git worktree list` check still apply.
- **Direct local daemon (no T3 thread owns it):** use `opencode-ctl.mjs`. `--transport <auto|http|cli>` selects the control channel: `http` speaks the live `/api` surface, `cli` shells out to `opencode api` for dynamic auth-gated Desktop ports, and `auto` (default) probes HTTP first and falls back to the CLI on `ECONNREFUSED`, `401`, or a probe timeout. An explicit `--url` or `OPENCODE_SERVER_URL` **disables fallback** so a supervisor never silently acts on a different daemon; `OPENCODE_BIN` points at a non-PATH CLI.
- **Evidence:** structured JSON from `opencode-ctl.mjs` carries `transport: "http" | "cli"`. `opencode api` may start the background service, so `overwatch.mjs wakeup` remains HTTP-only under `auto` and uses the CLI only when `openCodeTransport: "cli"` is explicit.
- **Shared launch lease:** `opencode-ctl.mjs spawn` and host-local `t3-ctl.mjs launch` contend on the same OS-temp lease: both hash the canonical workspace directory (realpath, trailing separators stripped, lowercased on Windows) into `agent-overwatch-launch-<sha256>.lock`. T3 assigns worktree paths server-side, so the launched worktree path is reconciled with `t3_worktree_list` after the canonical-directory lease is released. The residual gap is explicit: T3 serializes turns per thread, not writers per path.

## Direct Live Dispatch & Session Rotation

OpenCode Desktop runs against an official local shared background service (`opencode service status` → `http://127.0.0.1:<port>`). CLI prompts dispatched through the single `run_command` surface (long launches auto-promote into tracked background jobs) stream live into the Desktop window with zero ToS issues and zero manual copy-paste.

- **CLI resolution & auth:** Resolve `opencode` on `PATH` first, falling back to OpenCode Desktop's bundled CLI sidecar (`opencode-cli.exe` / `opencode-cli`). Verify configured providers read-only with `& $cli auth list`; if missing, ask the user to connect them in **OpenCode Desktop Settings → Providers** (or `/connect`).
- **PowerShell quoting rule (mandatory):** Always pass prompts in single-quoted literals (`'...'`) or single-quoted here-strings (`@'...'@`)—never double-quoted `"..."`—so Markdown inline-code backticks are preserved and never corrupted into control characters.

1. **Launch a fresh focused session** from the repository directory (always pipe `"" |` in non-TTY shells so `run` receives immediate stdin EOF):
   ```powershell
   $prompt = @'
   <prompt>
   '@
   "" | & $cli run -m '<PROVIDER/MODEL#VARIANT>' --auto --title '<STEP-ID>: <short goal>' $prompt
   ```
2. **Steer in-place (`-s <session_id>`)** *only* for `< 3`-strike nudges or transient stream-drop recovery within the same healthy step:
   ```powershell
   $prompt = @'
   <prompt>
   '@
   "" | & $cli run -s '<session_id>' -m '<PROVIDER/MODEL#VARIANT>' --auto $prompt
   ```
3. **Direct 1.5–3h / `~200K`-token rotation:** Check live token usage via `& $cli session export <session_id>`. At a verified commit boundary, write `_handoff/HANDOFF.md` (`node scripts/agent/inbox-watchdog.mjs --write-handoff`) and launch a brand-new `--title` session reading `_handoff/HANDOFF.md`. Never reuse `-s <session_id>` after `/goal` rule drift or multi-try context poisoning. Treat `/compact` only as an emergency fallback.
4. **Useful dispatch flags:** `-w` / `--worktree[=<name>]` for isolated git worktrees, `--format json`, `--thinking`, and `--auto`.
5. **Slash commands & `/goal` limitation in OpenCode v2 CLI (`run` vs. `api`):** `opencode run <message>` posts directly to `/api/session/{sessionID}/prompt` and does **not** expand leading slash commands (`--command` was removed in OpenCode v2), and OpenCode v2's local OpenAPI surface (`/openapi.json`) exposes no native `/goal` API endpoint. Never rely on a leading `/goal` string inside `opencode run` to start an autonomous loop—send explicit, self-contained milestone prompts and supervise/rotate externally. To trigger a custom command registered under `.opencode/commands/` programmatically, call `opencode api session.command --param sessionID=<id> --data '{"name":"<cmd>","text":"<args>"}'`.

### Per-Session `/goal` Contract

- **Every OpenCode session must open with an explicit per-session `/goal`, because OpenCode v2 `run` does not expand a leading `/goal` natively.** Write a structured `Session /goal` block: Objective, Scope, Hard Constraints, and Evidence-Backed Completion Conditions. When a custom command is registered under `.opencode/commands/`, it may be invoked through `session.command` instead, but the session still carries the same contract.
- Never mark the `/goal` complete until the required verification gate exits `0`. Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`.

## Native `opencode api` Control Surface (v2.5+, Anti-Stuck & Anti-Duplicate)

Every v2.5+ HTTP route carries the `/api/...` prefix. Legacy v1 paths (`/session/...`, `/abort`) are **not** aliases - they answer with HTML or `HTTP 405`, which is exactly why a blocking-wrapper timeout or PID hunt must never be the first reaction. Always go through `opencode api`, which handles service discovery and auth. When Desktop's auth-gated port is not the configured `127.0.0.1:4096`, `opencode-ctl.mjs --transport auto|cli` reaches the same surface without hand-rolled HTTP:

1. **Check before you dispatch (anti-collision):** `opencode api GET /api/session/active` returns the active-session map, but it has **no directory field** and is scoped to *this* OpenCode process. Filter by repo with two calls - list sessions with `?directory=<abs repo>` (and each worktree), then intersect with `/api/session/active` - via `node scripts/agent/opencode-ctl.mjs active --repo <path>`. An empty intersection means `liveness=unknown`, not "idle": a different daemon can own the session. A lingering session for the same step is the one to interrupt, not a second writer to launch beside it.
2. **Interrupt stuck turns cleanly:** `opencode api POST /api/session/<id>/interrupt` takes no body and stops the turn in place. `interrupted:false` means *this* daemon had nothing to stop - treat it as `unknown`, never as proof the session is idle. Only if the child subprocess survives that interrupt do you inspect and kill orphaned child PIDs - never as the opening move.
3. **Prefer non-blocking durable-inbox dispatch:** `opencode api POST /api/session` (`session.create`; optional `title`, `agent`, `model`, `parentID`, `location.directory`) then `opencode api POST /api/session/<id>/prompt --data '{"text":"..."}'` (`session.prompt`; `text` is the only required field). The prompt persists in the session inbox and long runs stream live into Desktop, so the remote MCP `run_command` wrapper never stays blocked long enough to time out.
4. **Health probes while a run is live:** `GET /api/experimental/session/<id>/context/usage` for window-relative context pressure (use `percent`, never cumulative `session.tokens`), `GET /api/session/<id>/inbox` for queued follow-ups, `GET /api/session/<id>/permission` and `GET /api/session/<id>/form` for prompts blocked on a human answer, and `POST /api/session/<id>/background` (no body) to push a blocking tool call into the background instead of aborting the whole session.
5. **Degrade gracefully, never invent routes:** on a pre-v2.5 CLI without `api`, fall back to the `run` / `session` CLI verbs, but read `/openapi.json` first and only use operation IDs that actually exist there.

## Workspace Isolation, Safe Permission Unblock & Single-Writer Spawns

Use `node scripts/agent/opencode-ctl.mjs` rather than hand-written HTTP payloads. It reads the live `/openapi.json`, refuses cross-repo sessions, and makes the colliding duplicate writer failure modes from long dual-harness runs explicit. Pass `--transport auto|http|cli` when the daemon port is dynamic; both transports re-run the same repo-scope checks:

- **Always pass `--repo <path>`.** Every command (`active`, `spawn`, `steer`, `interrupt`, `approve-safe`, `dedup`, `context`) refuses a session whose `location.directory` is outside that repo and its registered `git worktree` directories.
- **Spawn with an explicit absolute workspace:** `opencode-ctl.mjs spawn --repo <path> --dir <abs-path> --model <provider/model#variant>`. The tool refuses the user home, filesystem roots, home ancestors, and any directory outside repo scope; takes a per-worktree single-writer lock; sends `location.directory` plus the full `{providerID, id, variant}` tuple; and verifies the returned directory and model. `DIR_DRIFT`/`MODEL_DRIFT` exit `3`, and a missing `--model` emits `MODEL_UNPINNED` because OpenCode otherwise stores a silent catalog default.
- **Resolve duplicate writers before spawning:** `opencode-ctl.mjs dedup --repo <path>` reports the keeper and duplicates per worktree; `--apply` interrupts all but the keeper (oldest by default, or `--keep <id>`).
- **Unblock only benign permissions:** `opencode-ctl.mjs approve-safe --repo <path>` is a dry run until `--apply`. It classifies the union of `resources` and `metadata.command` and rejects chained/piped commands, credential reads (`.env*`, `auth.json`, SSH/AWS/rclone/browser stores), destructive deletes, force pushes, traversal, out-of-repo access, and dangerous flags (`-delete`, `-exec`, `--pre`, `--output`). Only a narrow read/test/git allowlist is approved, always as `"once"` - never `"always"`, because `save[]` can persist a blanket rule. **This is deadlock relief for repositories you own, not a security sandbox:** `npm test` and `git status` execute repo-supplied hooks and scripts.
- **Read context pressure from the usage endpoint:** `opencode-ctl.mjs context <id>` reports `tokens`, `window`, `percent`, and `OK`/`YELLOW`/`RED`. Use `percent` of the model window as the primary signal; absolute caps are only a configured fallback. If the experimental endpoint is unavailable, the result is `UNKNOWN`, never a false `OK`.

## Dual-Harness Pairing, Planning, Research & Adversarial Audit

- **Role beyond writer:** Even when Antigravity is the primary writer, pair OpenCode for planning, external research verification (Context7, primary docs, papers, forums), adversarial auditing, and independent cross-checking of diffs, logs, and visual outputs.
- **Single-writer safety:** Only one writer may edit a shared working tree at a time; keep companion lanes read-only or isolate work in separate `git worktree` checkouts (`-w`), then merge in the order the `Main Coordinator Session` declares.
- **Default asymmetry & operator override:** Antigravity primary -> almost always pair OpenCode alongside; OpenCode primary -> pair Antigravity selectively or rarely when its distinct strengths add value. The operator may override to `single-harness` or `dual-harness` at any time.

## Thin-Coordinator Subagents, 7-scenario Steering & WAL-Safe Inspection

- **Thin Coordinator:** Primary `build` delegates scouting (`> 2` files) and external research to `@explore` / `.opencode/agents/explorer.md` (`2–4` parallel), single-writer implementation slices to `@implementer` / `general` (or isolated `-w` git worktrees), and adversarial read-only verification (`edit: deny`) to `@verifier`. (Note: OpenCode v2 removed `@scout`.)
- **Context7 setup & research verification in OpenCode v2:** Configure Context7 via `opencode plugin add @upstash/context7-opencode` or `mcp.servers` in `opencode.json`. Use `resolve-library-id` -> `query-docs` (replacing legacy `get-library-docs`). Because spawned subagents may not inherit project-scoped MCP servers, fall back to installed `ctx7` CLI (`ctx7 library <name> <query>` -> `ctx7 docs <libraryId> <query> [--language ...] [--json]`, never `npx --yes`) or local `--help`/headers. Tag findings `HIGH` (Context7 / local installed source / version-pinned vendor docs), `MEDIUM` (corroborated GitHub issues/papers), or `LOW` (blogs/memory — verify before shipping), guard against the 4 pitfalls (config scope blindness, deprecated features, negative claims without evidence, single-source reliance), and if a provider/runtime lacks search, emit `RESEARCH_NEEDED` rather than fabricating URLs or signatures.
- **7-scenario CLI steering:**
  1. *Thrashing:* `< 3` tries & clean context -> `run -s <id>` with exact root cause & `git checkout -- <bad-file>`; `>= 3` tries -> reset bad hunks and launch a **fresh session**.
  2. *Local brute-force / missed clue:* Research docs externally -> `run -s <id>` citing the exact log warning + canonical versioned fix, ordering hacks reverted.
  3. *`/goal` rule drift:* Revert frozen-file edits / restored thresholds -> **immediately launch a fresh session**.
  4. *Partial win / yak-shave:* Revert out-of-scope edits; dispatch a delta-only prompt (`run -s <id>` if context `< 100K`, else fresh session) for remaining gates.
  5. *Abrupt stop / crash:* Inspect `service status`, orphaned PIDs, disk headroom, `git diff`, and `opencode.log`; check `/api/session/active` for a lingering turn, interrupt it (`opencode api POST /api/session/<id>/interrupt`) before launching any replacement, then resume `-s <id>` on transient drops if the diff is clean, rotate on overflow, or pause wakeups + alert the user on hard blockers.
- **WAL-safe live inspection:** Always inspect live turns via `& $cli session list` and `& $cli session export <session_id>` inside the repo working directory rather than raw `sqlite3 ?mode=ro` on `opencode.db` (active v2 turns stay in `opencode.db-wal` until checkpointed). Additional read-only commands: `service status`, `stats` (`--days`, `--models`, `--cost`, `--tools`), `debug agents`, `debug config`, `models`, `auth list`, `mcp list`.
- **Security:** Never run `opencode uninstall`, never read `auth.json` or secret tables (`credential`, `env_secret`, `account`), and never open `opencode.db` read-write.

