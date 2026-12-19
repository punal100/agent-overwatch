---
name: antigravity-agent
description: Use when checking Antigravity Desktop liveness, supervising interactive single-user sessions via Remote MCP or T3 threads, or rotating sessions with the built-in conversations skill.
---
# Antigravity Agent (Web Orchestrator Skill)

Tool-specific instructions for **Antigravity Desktop** (plus read-only `agy` discovery checks). Combine with all five standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`).

## Hard ToS Routing Rule: Interactive / Single-User Only

- **Antigravity is an interactive, human-driven desktop harness.** Run **one** thread at a time for **one** human operator. Never use it as an automated batch worker, a swarm implementer, a parallel scout, or a verifier lane.
- **Allowed:** the operator (or the session's own agent) works one Antigravity conversation; the orchestrator may read its telemetry, steer through the operator, and stage `_handoff/` packets. A T3 thread may run Antigravity only as an operator-attended interactive thread.
- **Forbidden:** `t3_thread_launch` or any cockpit targeting Antigravity as an automated swarm lane; multi-conversation fan-out; automated `/goal` batches; driving Antigravity through T3-linked environments; credential or token scraping.
- **Routing:** automated swarm, batch, scout, and verifier work goes to OpenCode or another API-backed provider allowed by its ToS. When a plan names Antigravity for such a lane, stop and reroute rather than silently substituting.
- **Rotation:** in-session self-rotation with Antigravity's built-in `conversations` skill remains the **only** rotation mechanism. Never launch a replacement Antigravity session externally, and never treat a T3 thread as a rotation shortcut.

## Strict Terms-of-Service Boundary

- Never use `agy -p` or `agy -i` to edit files or delegate execution.
- Never read or scrape `ANTIGRAVITY_CSRF_TOKEN`, `ANTIGRAVITY_LS_ADDRESS`, OAuth tokens, or provider secret tables.
- Never call `ConversationService` from outside Antigravity.
- If the Antigravity UI thread already crashed or stopped, never launch a session externally: write `_handoff/HANDOFF.md` and give the operator a 1-line copy-paste `/goal` prompt; pause or stop the active supervision schedule. Keep legacy non-T3 `_handoff/inbox/` wakeup loops out of T3 threads.

## Per-Session `/goal` & Read-Only Liveness

- Every Antigravity session - initial, interactive T3-launched thread, or rotated successor - opens with `/goal` (Objective, Target Files, Hard Constraints, Evidence-Backed Completion Conditions). Never mark complete before verification commands exit `0`; record major numbered goals in durable docs.
- **Composite liveness, never a single signal:** combine `parent_active || not_fully_idle == 1 || any_child_active || recent transcript write` with process liveness and a quiet floor longer than a typical long tool call (`30m`, configurable). Status is tri-state: `ACTIVE`, `IDLE`, `STOPPED`, or `UNKNOWN`; treat `UNKNOWN` as `ACTIVE` for duplicate-spawn decisions. Never infer idle from `not_fully_idle` absent, an empty transcript, or mtime alone.
- **Token pressure uses window occupancy:** prefer the harness's own usage percentage and treat absolute token counts as a configured fallback. Missing usage data is `UNKNOWN`, never green.
- Keep routine commits/merges on the inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md` check); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates. Skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge on green compiled/targeted tests, and run ONE task-first L3 milestone/release/UI pass blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- Verify fresh artifacts content-anchored: tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) plus `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256; never walk gitignored paths and never stamp or rely on HEAD SHA alone. Write `_handoff/HANDOFF.md` at the clean rotation boundary.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/telemetry-and-rotation.md`](references/telemetry-and-rotation.md) | Built-in `conversations` self-rotation, `/goal` wire syntax, SQLite/transcript telemetry, `agy` discovery, pairing and reactive watchdog detail |

## Dual-Harness Pairing, Thin Coordinator & Watchdog

- **OpenCode companion lanes:** Antigravity is typically the primary writer and almost always pairs OpenCode alongside for planning, external research verification, adversarial auditing, and independent cross-checking. Never let two harnesses edit one shared working tree at once; keep companion lanes read-only or isolate them in separate `git worktree` checkouts, with the `Main Coordinator Session` owning integration order. The operator may override to `single-harness` or `dual-harness` at any time.
- **Subagent delegation:** main Antigravity sessions delegate multi-file scouting (`> 2` files), builds/tests, implementation slices, and audits to `invoke_subagent` (`2-4` parallel read-only scouts/verifiers, `1` writer at a time, returning `<= 15`-bullet verified summaries). Always use `invoke_subagent` rather than `ConversationService` or user-only `/swarm`; inside T3 Code prefer event-driven `delegate_task` with linked `parentThreadId` and completion callbacks over timer polling, resolve `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config (keep providers enabled, never guess models), and apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before `bulk tier` fails over to `high-reasoning tier`).
- **T3 Code path (default):** inside T3 Code use native `t3_thread_send`/`t3_thread_read` and schedules; never arm legacy `_handoff/inbox/` watch loops in a T3 thread. Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`: write a `<= 40`-line `_handoff/HANDOFF.md`, drain active wave first, and confirm successor running via `t3_thread_list` before settle (`SUCCESSOR_NOT_RUNNING`); no mid-wave rotation while child workers are running. Ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` from frozen local telemetry when no session is active; Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`, root-bound, `projectId`-pinned, `/goal` wakeup, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, anti-premature 1 wakeup = 1 turn / `ALL_MILESTONES_VERIFIED_IDLE`); zero `Start-Sleep` / `t3_thread_wait` polling loops.
- **Worktree budget, KV-cache & caps:** cap parallel feature worktrees at <=3 disjoint domain/vertical slices with single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, and clean `.cache/briefs/` after use; keep static rules first at the top of prompts/templates and volatile timestamps/counters out of prompt prefixes; follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` drain instead of duplicating them here; keep `<= 12-15`-line replies, `Always allow` Turn 1, `<= 20`-line handoffs, and keep `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers blocking done.
- **Steering and queue hygiene:** follow the sole-owner [`t3-code-agent`](../t3-code-agent/SKILL.md) rules for `mode: "steer"` and safe `t3_queue` drain instead of duplicating them here; keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, confirm successor running via `t3_thread_list` before settle, escalate 2-turn `VIOLATION` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker, and when target hosts/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`, fail closed on `RUNTIME_CPU_FALLBACK`), never-blame-input raw artifacts, and cold-start launchability (real end-to-end startup/execution for the project type; fresh UI/output when UI exists) on release claims.
