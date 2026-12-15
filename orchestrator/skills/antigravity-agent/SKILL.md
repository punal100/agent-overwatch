---
name: antigravity-agent
description: Use when checking Antigravity Desktop liveness, supervising interactive single-user sessions via Remote MCP or T3 threads, or rotating sessions with the conversations skill.
---
# Antigravity Agent (Web Orchestrator Skill)

Tool-specific instructions for **Antigravity Desktop** (plus read-only `agy` discovery checks). Combine with `pc-dev-workspace`, `t3-code-agent`, and `project-drive-sync`.

## Hard ToS Routing Rule: Interactive / Single-User Only

- **Antigravity is an interactive, human-driven desktop harness.** Run **one** thread at a time for **one** human operator. Never use it as an automated batch worker, a swarm implementer, a parallel scout, or a verifier lane.
- **Allowed:** the operator (or the session's own agent) works one Antigravity conversation; the Web AI may read its telemetry, steer through the operator, and stage `_handoff/` packets. A T3 thread may run Antigravity only as an operator-attended interactive thread.
- **Forbidden:** `t3_thread_launch` or any cockpit targeting Antigravity as an automated swarm lane; multi-conversation fan-out; automated `/goal` batches; driving Antigravity through T3-linked environments; credential or token scraping.
- **Routing:** automated swarm, batch, scout, and verifier work goes to OpenCode or another API-backed provider allowed by its ToS. When a plan names Antigravity for such a lane, stop and reroute rather than silently substituting.
- **Rotation:** in-session self-rotation with Antigravity's built-in `conversations` skill remains the **only** rotation mechanism. Never launch a replacement Antigravity session externally, and never treat a T3 thread as a rotation shortcut.

## Strict Terms-of-Service Boundary

- Never use `agy -p` or `agy -i` to edit files or delegate execution.
- Never read or scrape `ANTIGRAVITY_CSRF_TOKEN`, `ANTIGRAVITY_LS_ADDRESS`, OAuth tokens, or provider secret tables.
- Never call `ConversationService` from outside Antigravity.
- If the Antigravity UI thread already crashed or stopped, never launch a session externally: write `_handoff/HANDOFF.md` (a non-T3 legacy `_handoff/inbox/` packet is quarantined in [`docs/reference/cli/legacy-tools.md`](../../../docs/reference/cli/legacy-tools.md)), pause or stop the active supervision schedule, and give the operator a 1-line copy-paste `/goal` prompt.

## Per-Session `/goal` & Read-Only Liveness

- Every Antigravity session - initial, interactive T3-launched thread, or rotated successor - opens with `/goal` (Objective, Target Files, Hard Constraints, Evidence-Backed Completion Conditions). Never mark complete before verification commands exit `0`; record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`.
- **Composite liveness, never a single signal:** `overwatch.mjs ag` (or the `Antigravity:` line in `wakeup`) combines `parent_active || not_fully_idle == 1 || any_child_active || recent transcript write` with process liveness and a quiet floor longer than a typical long tool call (`30m`, configurable). Status is tri-state: `ACTIVE`, `IDLE`, `STOPPED`, or `UNKNOWN`; treat `UNKNOWN` as `ACTIVE` for duplicate-spawn decisions. Never infer idle from `not_fully_idle` absent, an empty transcript, or mtime alone.
- **Token pressure uses window occupancy:** prefer the harness's own usage percentage and treat absolute token counts as a configured fallback. Missing usage data is `UNKNOWN`, never green.
- Keep `agent-harness` gates and an independent read-only adversarial verifier (`edit: deny`) for any merge; write `_handoff/HANDOFF.md` at the clean rotation boundary.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/telemetry-and-rotation.md`](references/telemetry-and-rotation.md) | Built-in `conversations` self-rotation, `/goal` wire syntax, SQLite/transcript telemetry, `agy` discovery, pairing and reactive watchdog detail |

## Dual-Harness Pairing, Thin Coordinator & Watchdog

- **OpenCode companion lanes:** Antigravity is typically the primary writer and almost always pairs OpenCode alongside for planning, external research verification, adversarial auditing, and independent cross-checking. Never let two harnesses edit one shared working tree at once; keep companion lanes read-only or isolate them in separate `git worktree` checkouts, with the `Main Coordinator Session` owning integration order. The operator may override to `single-harness` or `dual-harness` at any time.
- **Subagent delegation:** main Antigravity sessions delegate multi-file scouting (`> 2` files), builds/tests, implementation slices, and audits to `invoke_subagent` (`2-4` parallel read-only scouts/verifiers, `1` writer at a time, returning `<= 15`-bullet verified summaries). Always use `invoke_subagent` rather than `ConversationService` or user-only `/swarm`.
- **T3 Code path (default):** inside T3 Code use native `t3_thread_send`/`t3_thread_read` and schedules; never arm `inbox-watchdog.mjs --wait` in a T3 thread. Non-T3 legacy inbox wakeup (`--wait`, `--draft`, `--send`, `30s` settle queue + `--recall`, `--immediate`) is quarantined in [`docs/reference/cli/legacy-tools.md`](../../../docs/reference/cli/legacy-tools.md) (**LEGACY - Non-T3 Only; banned inside T3 Code**).
- **Steering and queue hygiene:** steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) when T3 tools are declared; use `queue`/`restart` only when intentionally queueing or restarting, and never `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`), cancel ONLY verified handled-callback/stale/duplicate callbacks, promote still-needed follow-ups, never blind-cancel all queued entries or live/mid-flight work, and clear `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
