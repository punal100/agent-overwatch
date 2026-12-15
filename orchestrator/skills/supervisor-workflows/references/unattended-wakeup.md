# Unattended Scheduled Wakeup

Use for a recurring wakeup while the operator is away and cannot answer routine engineering questions. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) on every tick, and load this playbook for the unattended contract.

## Tick Contract

Emit all five checklist fields non-empty, verbatim by name:

1. `QUEUE_CLEANUP`: inspect `t3_queue` entries (message + `targetRunId`) before `settle`/archiving/rotating and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
2. `DRIVE_RECEIPT`: verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), plus atomic `_COMPLETE.json` markers and immutable `snapshots/`.
3. `ORCHESTRATOR_GATE`: confirm single-plane telemetry, mechanical cutoffs plus `SESSION_COMPACTED`, a healthy Dedicated T3 Cron Supervisor (`everyMs: 1200000`), and no cron bound to the Main Orchestrator.
4. `STALL_&_PARALLEL`: confirm the `2-4` parallel worktree floor (`<= 1` writer each), explicit `modelSelection`, the `25 min` stall watchdog, Split-by-Audit-Type verifier routing, and Anti-Substitution.
5. `EXTERNAL_SEARCH`: one bounded cited search for any blocker older than `>= 90` minutes, or `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged since the prior tick.

## Autonomous Decision Rule

- When a routine engineering decision blocks progress, research the options, pick the safest reversible option, and record the decision plus rationale, alternatives, and rollback in durable `docs/` and `_handoff/HANDOFF.md`. Never write AI prose into `operator-words.md`.
- Require an independent read-only T3 peer-review session (`edit: deny`) to verify autonomous decisions before landing. The main session stays a Thin Coordinator; never solo-code.
- Halt only on hard safety boundaries: never run destructive or irreversible actions, never force-push, publish releases, touch secrets or billing, or change remote push settings without the operator.
- Never mark synthetic or mocked proxies `DONE`; mark them `PARTIAL` and keep completion blocked until sign-off.
- Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`.

## Cadence & Steering

- Run at most `1x hourly max`; rotate the supervision thread every 12-15 wakeups through the `web-session-handoff` skill (`overwatch.mjs prompt --kind web-handoff`).
- Steer the active T3 Code main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); use `queue`/`restart` only when intentionally queueing or restarting, and never `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- Open with `Verified against:` backed by live evidence and report every `agent-harness` gate result.
