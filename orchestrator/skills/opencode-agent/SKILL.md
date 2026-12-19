---
name: opencode-agent
description: Use when supervising, steering, rotating, or debugging non-T3 legacy OpenCode Desktop direct-daemon sessions; inside T3 Code use t3-code-agent from the T3 thread surface instead.
---
# OpenCode Agent (Web Orchestrator Skill)

**OpenCode Desktop**: combine the five standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`); load [`references/control-surface.md`](references/control-surface.md) and [`references/subagents-and-research.md`](references/subagents-and-research.md).

## T3-Managed Threads vs. Legacy Direct Local Daemon

- **LEGACY - Non-T3 Only; banned inside T3 Code:** T3 threads use [`t3-code-agent`](../t3-code-agent/SKILL.md) (`t3_thread_*`) instead of direct-daemon OpenCode control or legacy inbox watch loops; keep direct-daemon playbooks outside T3 Code only.
- **T3-managed (`provider = opencode` inside a T3 Code thread):** the T3 thread is the control surface: use `t3_thread_*`, pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)`, prefer event-driven `delegate_task` (`parentThreadId` + callbacks) over timer polling or `Start-Sleep`/`t3_thread_wait` polling loops, and resolve `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config (fifth `cron` tier; keep providers enabled, never guess models). Do not spawn a second OpenCode writer against the same worktree.
- **Direct local daemon (LEGACY - Non-T3 only):** use OpenCode's own API/CLI transport (`--transport <auto|http|cli>` semantics; `auto` probes HTTP then falls back to `cli` on `ECONNREFUSED`, `401`, or timeout; explicit `--url`/`OPENCODE_SERVER_URL` disables fallback). Spawn and host-local launch share an OS-temp per-repo launch lease.

## Legacy Non-T3 Dispatch, Rotation & `/goal`

- **CLI and auth:** prefer `opencode` on `PATH`, else the bundled CLI sidecar; check providers read-only via `auth list` and let the operator connect them in Desktop **Settings -> Providers**; pass PowerShell prompts single-quoted. Never disable model providers or guess models; pin explicit models on every launch.
- **Launch and rotate:** `"" | & $cli run -m '<PROVIDER/MODEL#VARIANT>' --auto --title '<STEP-ID>: <goal>' $prompt`; steer in place (`-s <id>`) for nudges or transient drops; rotate at `>= 150 min (2.5h)`, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED` via `<= 40`-line `_handoff/HANDOFF.md` and fresh `--title`. Drain active wave first and confirm any successor is running before settle (no mid-wave rotation while child workers are running); zero `Start-Sleep`/`t3_thread_wait` polling loops.
- **Native `/goal` support:** T3 Code natively supports `/goal` on OpenCode, Codex, and Claude; prefix `/goal <pointer>` (<=500-char pointer, <4,000 max) with Objective, Target Files, Constraints, and Evidence-Backed Completion Conditions on T3/OpenCode launches, and use `/goal pause`, `/goal resume`, and `/goal clear` to manage one continuing run. For legacy direct-CLI dispatch outside T3 (`opencode run`), open with a structured goal block; invoke `.opencode/commands/` via `opencode api session.command`; never mark complete before verification exits `0`.

## Legacy Non-T3 `opencode api` Control Surface

Every v2.5+ HTTP route carries the `/api/...` prefix; legacy v1 paths (`/session/...`, `/abort`) answer HTML or `HTTP 405`. Prefer the official `opencode api` CLI over hand-rolled HTTP:

1. **Anti-collision:** `opencode api GET /api/session/active` lacks a directory field; intersect it with `?directory=<abs repo>` listings, treat an empty intersection as `liveness=unknown` never idle, and interrupt lingering same-step sessions instead of a colliding duplicate.
2. **Interrupt and dispatch:** `POST /api/session/<id>/interrupt` stops the turn in place (`interrupted:false` means `unknown`); kill orphaned child PIDs only if a child survives. Create via `POST /api/session` and send with `POST /api/session/<id>/prompt --data '{"text":"..."}'`; long runs stream into Desktop so Remote MCP `run_command` never blocks.
3. **Probes and fallback:** use `GET /api/experimental/session/<id>/context/usage` (`percent`, never cumulative tokens), `GET /api/session/<id>/inbox`, `GET /api/session/<id>/permission`, `GET /api/session/<id>/form`, and `POST /api/session/<id>/background`; on pre-v2.5 read `/openapi.json` and use only existing operation IDs.

## Legacy CLI Workspace, Permissions & Pairing

- **Always scope to `<repo>`:** legacy direct-daemon operations refuse outside-repo sessions; spawns reject home/roots/outside paths, take a per-worktree single-writer lock, verify `DIR_DRIFT`/`MODEL_DRIFT` (exit `3`), and require `--model` (`MODEL_UNPINNED`).
- **Dedup, approvals, context:** duplicate resolution interrupts all but the oldest keeper (`--keep <id>`); safe-approval dry-runs until `--apply`, approves a narrow read/test/git allowlist `"once"`, and rejects chained commands, credentials, destructive deletes, force pushes, traversal, and out-of-repo access; context inspection reports `tokens`/`window`/`percent` (`UNKNOWN`, never `OK`, when missing).
- **Dual-harness and Thin Coordinator:** pair OpenCode for planning, research verification, adversarial audits, and cross-checking with `single-harness`/`dual-harness` overrides and `git worktree` isolation; `@explore`/`@implementer`/`@verifier` (`edit: deny`) run `2-4` read-only lanes or one writer per tree; cap parallel feature worktrees at <=3 disjoint domain/vertical slices with single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, and clean `.cache/briefs/` after use.
- **Context7 and research:** configure `@upstash/context7-opencode` or `mcp.servers` in `opencode.json`; use `resolve-library-id` -> `query-docs` (installed `ctx7` CLI fallback, never `npx --yes`), tag `HIGH`/`MEDIUM`/`LOW`, and emit `RESEARCH_NEEDED` when unavailable.
- **Lean Fast-Ship verification & security:** routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans only on explicit milestone/release gates; skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge on green compiled/targeted tests, and run ONE task-first L3 milestone/release/UI pass blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing). Keep fresh artifacts content-anchored: tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) plus `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256; never walk gitignored paths and never stamp or rely on HEAD SHA alone. Keep static rules first at the top of prompts/templates with volatile timestamps/counters out of prompt prefixes (KV-cache prefix stability), Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`, root-bound, `projectId`-pinned, `/goal` wakeup, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, anti-premature 1 wakeup = 1 turn / `ALL_MILESTONES_VERIFIED_IDLE`), ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` from frozen local telemetry when no session is active, follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` drain, use `session list`/`export` instead of raw `sqlite3` on `opencode.db`, and confirm verification commands exit `0` before claiming complete.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/control-surface.md`](references/control-surface.md) | Service, transport, T3 vs daemon, quoting, `/goal`, routes, scope, WAL |
| [`references/subagents-and-research.md`](references/subagents-and-research.md) | Dual-harness pairing, delegates, Context7, 11-scenario steering, queue |
