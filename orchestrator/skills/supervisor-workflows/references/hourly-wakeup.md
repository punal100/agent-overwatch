# Scheduled Wakeup (Operator-Gated)

Use for a recurring scheduled supervision tick while the operator is available to answer genuine decisions. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) on every tick, and load this playbook for the tick contract.

## Tick Contract

Every scheduled wakeup emits all five checklist fields non-empty, verbatim by name:

1. `QUEUE_CLEANUP`: before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
2. `DRIVE_RECEIPT`: verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`, plus `DRIVE_CODE_DIRTY_SYNC` for dirty receipts), and confirm atomic `_COMPLETE.json` markers and immutable milestone `snapshots/`.
3. `ORCHESTRATOR_GATE`: confirm single-plane telemetry, rotation cutoffs including `SESSION_COMPACTED` early auto-compaction, a healthy Dedicated T3 Cron Supervisor (`everyMs: 1200000`), and never run cron on the Main Orchestrator.
4. `STALL_&_PARALLEL`: confirm the `2-4` parallel worktree floor with `<= 1` writer per worktree, explicit `modelSelection`, the `25 min` stall watchdog, Split-by-Audit-Type verifier routing, and the Anti-Substitution Fidelity Gate.
5. `EXTERNAL_SEARCH`: spend one bounded cited search on a blocker older than `>= 90` minutes (`researchStale`), recording query and source. Emit `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged since the prior tick.

A missing field is a failed wakeup.

## Cadence & Rotation

- Run at most `1x hourly max` (never 4x staggered slots that collide within minutes); on Gemini Web use a recurring 1-hour (minimum interval) never-expiring schedule.
- Rotate the Web supervision thread every 12-15 wakeups via the `web-session-handoff` skill (`overwatch.mjs prompt --kind web-handoff`) to clear template inertia, then re-arm the schedule.
- Steer the active T3 Code main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.

## Operator-Gated Escalation

- Spend at most one bounded steering action per tick and stop.
- Pause and ask the operator whenever a real human decision is needed; never mark a milestone `DONE` while any gap or verification remains.
- Surface `Verified against:` plus gaps, and keep all `agent-harness` gates, backups, and reversible steps verified from live evidence.
- Never spawn a colliding duplicate of the active main session; never paste prompt walls or logs into the schedule.
