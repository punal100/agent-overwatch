# Pre-Live Audit & Edge-Case Kickoff

Use before live testing a milestone to research uncovered edge cases, audit the implementation, and start parallel hardening work. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) first.

## Procedure

1. Verify live state first: read `operator-words.md`, `GOAL.md`, `TODO.md`, `_handoff/HANDOFF.md`, live threads, worktrees, and recent diffs. Open the report with `Verified against:` naming those sources.
2. Research uncovered failure modes externally (official docs, papers, issue trackers, forums) and report cited findings before steering. Spend one bounded search per unverified API or failure class.
3. Audit every edge case before live testing: bug hunt, empirical reproduction, property-based and regression tests for implicit invariants, unnecessary hardcodes, and anti-substitution checks (no mocked or synthetic proxy marked `DONE`).
4. Profile and optimize real bottlenecks with measured before/after evidence and coupled guardrail checks. Prove first-time-user UI/UX discoverability against real user feedback and guidelines.
5. Record the operator's directive verbatim in `docs/reference/requirements/operator-words.md` before partial or full implementation starts.

## Gates

- Before declaring any lane ready, prove `agent-harness` gates from live evidence: `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, `overwatch.mjs doctor --redact-paths --strict`, and tests exiting `0`.
- Verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), atomic `_COMPLETE.json` markers, and immutable `snapshots/`.
- Require an independent read-only adversarial verifier (`edit: deny`) applying Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check.
- Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`. Never write unverified outage claims into `_handoff/HANDOFF.md`.
- Steer the active T3 Code main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate vs live/unhandled. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.

## Launching Parallel Work

Spin up parallel sessions and swarms under the main session (isolated worktrees, explicit `modelSelection` per lane, independent read-only verifier) for the audit work. Reconcile `TODO.md`, `_handoff/HANDOFF.md`, and docs locally and on Drive so there is zero drift from operator words, and catch silently ignored or deferred requests.

## Never

- Never report a lane ready from a single signal or cached chat memory.
- Never spawn a colliding duplicate of the active main session.
- Never let a slice run without a verification command and fresh evidence.
