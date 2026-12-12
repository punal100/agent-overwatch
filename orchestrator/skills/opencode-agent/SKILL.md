---
name: opencode-agent
description: Web Orchestrator skill for supervising and steering OpenCode Desktop (v2) via its official local shared background service over the self-hosted Remote MCP ultra-minimal 3-tool profile (run_command handles every launch and auto-promotes long runs into tracked background jobs; read_image and write_file complete the surface), Thin-Coordinator subagents, WAL-safe CLI inspection, single-quoted PowerShell dispatch, and direct 1.5-3h HANDOFF.md session rotation.
---
# OpenCode Agent (Web Orchestrator Skill)

Tool-specific instructions for **OpenCode Desktop** (v2). Combine with `pc-dev-workspace`.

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

## Dual-Harness Pairing, Planning, Research & Adversarial Audit

- **Role beyond writer:** Even when Antigravity is the primary writer, pair OpenCode for planning, external research verification (Context7, primary docs, papers, forums), adversarial auditing, and independent cross-checking of diffs, logs, and visual outputs.
- **Single-writer safety:** Only one writer may edit a shared working tree at a time; keep companion lanes read-only or isolate work in separate `git worktree` checkouts (`-w`), then merge in the order the `Main Coordinator Session` declares.
- **Default asymmetry & operator override:** Antigravity primary -> almost always pair OpenCode alongside; OpenCode primary -> pair Antigravity selectively or rarely when its distinct strengths add value. The operator may override to `single-harness` or `dual-harness` at any time.

## Thin-Coordinator Subagents, 5-Scenario Steering & WAL-Safe Inspection

- **Thin Coordinator:** Primary `build` delegates scouting (`> 2` files) and external research to `@explore` / `.opencode/agents/explorer.md` (`2–4` parallel), single-writer implementation slices to `@implementer` / `general` (or isolated `-w` git worktrees), and adversarial read-only verification (`edit: deny`) to `@verifier`. (Note: OpenCode v2 removed `@scout`.)
- **Context7 setup & research verification in OpenCode v2:** Configure Context7 via `opencode plugin add @upstash/context7-opencode` or `mcp.servers` in `opencode.json`. Use `resolve-library-id` -> `query-docs` (replacing legacy `get-library-docs`). Because spawned subagents may not inherit project-scoped MCP servers, fall back to installed `ctx7` CLI (`ctx7 library <name> <query>` -> `ctx7 docs <libraryId> <query> [--language ...] [--json]`, never `npx --yes`) or local `--help`/headers. Tag findings `HIGH` (Context7 / local installed source / version-pinned vendor docs), `MEDIUM` (corroborated GitHub issues/papers), or `LOW` (blogs/memory — verify before shipping), guard against the 4 pitfalls (config scope blindness, deprecated features, negative claims without evidence, single-source reliance), and if a provider/runtime lacks search, emit `RESEARCH_NEEDED` rather than fabricating URLs or signatures.
- **5-scenario CLI steering:**
  1. *Thrashing:* `< 3` tries & clean context -> `run -s <id>` with exact root cause & `git checkout -- <bad-file>`; `>= 3` tries -> reset bad hunks and launch a **fresh session**.
  2. *Local brute-force / missed clue:* Research docs externally -> `run -s <id>` citing the exact log warning + canonical versioned fix, ordering hacks reverted.
  3. *`/goal` rule drift:* Revert frozen-file edits / restored thresholds -> **immediately launch a fresh session**.
  4. *Partial win / yak-shave:* Revert out-of-scope edits; dispatch a delta-only prompt (`run -s <id>` if context `< 100K`, else fresh session) for remaining gates.
  5. *Abrupt stop / crash:* Inspect `service status`, orphaned PIDs, disk headroom, `git diff`, and `opencode.log`; resume `-s <id>` on transient drops if diff is clean, rotate on overflow, or pause wakeups + alert user on hard blockers.
- **WAL-safe live inspection:** Always inspect live turns via `& $cli session list` and `& $cli session export <session_id>` inside the repo working directory rather than raw `sqlite3 ?mode=ro` on `opencode.db` (active v2 turns stay in `opencode.db-wal` until checkpointed). Additional read-only commands: `service status`, `stats` (`--days`, `--models`, `--cost`, `--tools`), `debug agents`, `debug config`, `models`, `auth list`, `mcp list`.
- **Security:** Never run `opencode uninstall`, never read `auth.json` or secret tables (`credential`, `env_secret`, `account`), and never open `opencode.db` read-write.
