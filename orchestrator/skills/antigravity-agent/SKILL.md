---
name: antigravity-agent
description: Use when the user wants to check Antigravity Desktop liveness or supervise an interactive Antigravity Desktop session. Web Orchestrator skill for read-only supervision of Antigravity Desktop sessions over self-hosted Remote MCP, Thin-Coordinator invoke_subagent enforcement, reactive inbox-watchdog.mjs wakeups, 7-scenario recovery packets, and strictly ToS-compliant in-session self-rotation via Antigravity's built-in conversations skill. Antigravity is hard-routed to interactive, single-user work only: never an automated batch or swarm lane.
---
# Antigravity Agent (Web Orchestrator Skill)

Tool-specific instructions for **Antigravity Desktop** (plus read-only `agy` discovery checks). Combine with `pc-dev-workspace`.

## Hard ToS Routing Rule: Interactive / Single-User Only

- **Antigravity is an interactive, human-driven desktop harness.** Run **one** thread at a time for **one** human operator. Never use it as an automated batch worker, a swarm implementer, a parallel scout, or a verifier lane.
- **Allowed:** the operator (or the session's own agent) works one Antigravity conversation; the Web AI may read its telemetry, steer through the operator, and stage `_handoff/` packets. A T3 thread may run Antigravity only as an operator-attended interactive thread.
- **Forbidden:** `t3_thread_launch` or any cockpit targeting Antigravity as an automated swarm lane; multi-conversation fan-out; automated `/goal` batches; driving Antigravity through T3-linked environments; credential or token scraping.
- **Routing:** automated swarm, batch, scout, and verifier work goes to OpenCode or another API-backed provider allowed by its ToS. When a plan names Antigravity for such a lane, stop and reroute rather than silently substituting.
- **Rotation:** in-session self-rotation with Antigravity's built-in `conversations` skill remains the **only** rotation mechanism. Never launch a replacement Antigravity session externally, and never treat a T3 thread as a rotation shortcut.

## Strict Terms-of-Service Boundary & In-Session Self-Rotation

- **External supervisor restrictions (non-negotiable):** Never use `agy -p` or `agy -i` to edit files or delegate execution; never read/scrape `ANTIGRAVITY_CSRF_TOKEN`, `ANTIGRAVITY_LS_ADDRESS`, or OAuth tokens; and never call `ConversationService` from outside Antigravity.
- **Official in-session self-rotation (`builtin/skills/conversations/SKILL.md`):**
  - Inside an active Antigravity session's own shell commands, Antigravity natively provides `ANTIGRAVITY_LS_ADDRESS`, `ANTIGRAVITY_CSRF_TOKEN`, `ANTIGRAVITY_CONVERSATION_ID`, and `ANTIGRAVITY_PROJECT_ID`.
  - When rotating (`1.5–3h`, focused goal complete, or `~200K–220K` tokens before ~500K `SYSTEM:CHECKPOINT` compaction), **the Antigravity session itself** writes `_handoff/HANDOFF.md`, cancels its own watchdog/`schedule` tasks, and runs `.agents/antigravity-self-rotate.ps1` (Windows PowerShell, using `$env:ANTIGRAVITY_*` and single-quoted `'...'` / `@'...'@` literals so Markdown backticks are preserved) or `.agents/antigravity-self-rotate.sh` (POSIX) from its own shell, passing:
    - `"projectId"` = `$env:ANTIGRAVITY_PROJECT_ID` / `$ANTIGRAVITY_PROJECT_ID` (required because `ConversationService` does not auto-infer the project);
    - `"model"` = explicit active high-reasoning model ID or `"pro"` (**never omit `"model"`**, which defaults to `"flash"`);
    - `"title"` and `"prompt"` bootstrapping the successor Thin-Coordinator session from `_handoff/HANDOFF.md`. **Mandatory `/goal` wire syntax:** Always invoke `.agents/antigravity-self-rotate.ps1` (supports `-PromptText` or `-PromptFile`, optional `-ProjectId`, `-NoGoal`, `-ArchiveCurrent`) or `.sh` (supports `--project-id`, `--no-goal`) rather than raw `CreateConversation` calls, and start the prompt with `[/goal](slashCommand;goal) <Instructions>` — **never** plain `/goal <Instructions>`, which Antigravity treats as literal text instead of registering the `/goal` slash command (both helpers auto-normalize leading `/goal` and auto-prepend `[/goal](slashCommand;goal) ` unless `-NoGoal` / `--no-goal` is passed).
  - **If the Antigravity UI thread already crashed or stopped:** Never try to launch a session externally. Stage `_handoff/HANDOFF.md` (or draft/promote a recovery `_handoff/inbox/` packet), pause or stop your active supervision schedule (on Gemini Web, pause the recurring 1-hour schedule), and give the operator a 1-line copy-paste `/goal` prompt.

## Per-Session `/goal` Requirement

- **Every Antigravity session - initial, an interactive T3-launched thread, or a rotated successor - MUST open with `/goal`.** Interactive and T3 prompts use native `/goal <Instructions>`. Rotation through `ConversationService` must use `[/goal](slashCommand;goal) <Instructions>`; the self-rotate helpers auto-normalize a leading `/goal` unless `-NoGoal` / `--no-goal` is explicit.
- A `/goal` states the Objective, Target Files, Hard Constraints, and Evidence-Backed Completion Conditions. Never mark it complete before its verification commands exit `0`.
- Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`.
- Never run automated `/goal` batches, multi-conversation fan-out, or an unattended Antigravity lane; one human-attended session at a time.

## Dual-Harness Pairing & Single-Writer Safety

- **OpenCode companion lanes:** Antigravity is typically the primary writer and almost always pairs OpenCode alongside for planning, external research verification, adversarial auditing, and independent cross-checking.
- **Single-writer safety:** Never let two harnesses edit the same shared working tree at once; keep companion lanes read-only or isolate them in separate `git worktree` checkouts, with the `Main Coordinator Session` owning integration/merge order.
- **Operator override:** The operator may override the pairing default to `single-harness` or `dual-harness` at any time.

## Thin Coordinator (`invoke_subagent`) & Reactive Watchdog

- **Subagent delegation:** Main Antigravity sessions delegate all multi-file scouting (`> 2` files), builds/tests, implementation slices, and audits to `invoke_subagent` (steering via `send_message`; `2–4` parallel read-only scouts/verifiers, `1` writer at a time, returning `<= 15`-bullet verified summaries). Always use `invoke_subagent` rather than `ConversationService` or user-only `/swarm`.
- **Reactive inbox wakeup:** Arm one background `run_command` running `node scripts/agent/inbox-watchdog.mjs --wait --timeout-sec 3600` (`0` tokens while idle; ~1–2s `<SYSTEM_MESSAGE>` wakeup on packet arrival) plus at most one hourly `0 * * * *` dead-man's `schedule` fallback.
- **7-scenario steering via `_handoff/inbox/`:** Prefer drafting packets in `_handoff/inbox/_staging/<YYYY-MM-DD-NN-unblock|course-correction|close-gap>/` (`node scripts/agent/inbox-watchdog.mjs --draft <slug>`) and promoting atomically with `node scripts/agent/inbox-watchdog.mjs --send <slug>` (which enforces the `30s` settle queue + `--recall` safety window, or `--immediate` for zero wait) so `inbox-watchdog.mjs` wakes the coordinator cleanly without ingesting half-written packets.

## Read-Only Supervision & Telemetry

- **SQLite (`?mode=ro` only) & presence lock:** Open `conversation_summaries.db` read-only (`file:<path>?mode=ro`, `uri=True`) to inspect `conversation_id`, `title`, `step_count`, `last_modified_time`, `status`, `parent_conversation_id` (`WHERE parent_conversation_id = ?` verifies subagent usage `> 0`), `nesting_depth`, and `not_fully_idle`. Test `presence/<conversation_id>.lock` for active Desktop lock contention.
- **Bounded context-rot telemetry:** Stream bounded tails of `.system_generated/logs/transcript.jsonl` (checking `PLANNER_RESPONSE` `model`, `input_tokens + cache_read_tokens`, `SYSTEM:CHECKPOINT` compaction count, and `ERROR` count) and top-5 recent `.system_generated/tasks/` logs without ever recursively listing `brain/<id>/`.
- **Read-only `agy` discovery only:** `agy models`, `agy agents`, `agy conversations list`, `agy -p "/usage" --output-format json --print-timeout 30s`, `agy -p "/effort" --output-format json --print-timeout 30s`.
- **Composite liveness, never a single signal:** `node scripts/agent/overwatch.mjs ag` (or the `Antigravity:` line in `wakeup`) combines `parent_active || not_fully_idle == 1 || any_child_active || recent transcript write` with process liveness and a quiet floor longer than a typical long tool call (`30m`, configurable). Status is tri-state: `ACTIVE`, `IDLE` (process alive, all signals idle), `STOPPED` (process not running), or `UNKNOWN` (missing/unreadable/WAL-blind/`SQLITE_BUSY`). `UNKNOWN` must be treated as `ACTIVE` for duplicate-spawn decisions. Never infer idle from `not_fully_idle` being absent, from an empty transcript, or from mtime alone.
- **Token pressure uses window occupancy:** prefer the harness's own usage percentage and treat absolute token counts as a configured fallback. `YELLOW >= 180K` / `RED >= 220K` are defaults for a large-window model, not universal facts; a smaller window should be rotated proportionally. Missing usage data is `UNKNOWN`, never green.


