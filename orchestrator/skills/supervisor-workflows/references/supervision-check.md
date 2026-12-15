# Full Supervision Check

Use for a standard or quick-ping live-state supervision pass over a running session. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) first, then choose the depth that fits the turn.

## Procedure

1. Inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`), worktrees, cron and watchdog health, rotation cutoffs, Drive freshness, and drift across `operator-words.md`, `TODO.md`, and `_handoff/HANDOFF.md`.
2. Confirm `sessionHealth.rotationDue` and its reasons against the mechanical cutoffs (`>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens), and treat early auto-compaction (`SESSION_COMPACTED`) as an immediate rotation trigger.
3. Verify the live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), not just the `INDEX` age. Confirm atomic `_COMPLETE.json` markers on `results/` and `snapshots/` bundles.
4. Inspect prior audit findings and independent read-only verifier proof: Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, plus fresh binaries with no mocked or synthetic proxies marked `DONE`.
5. Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`. Never write unverified transient outage claims into `_handoff/HANDOFF.md`.
6. Surface stalled lanes, silently ignored or deferred items, and broken assumptions. Run a quick web search (docs, papers, issues, forums) if a blocker is stuck or unverified, and apply `agent-harness` gates from live evidence.
7. Open the report with `Verified against:` plus concrete gaps, then steer the active T3 Code main session with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) for the active main session or any active timer-loop thread(s). Never spawn a colliding duplicate.

## Quick-Ping Variant

Keep the same verification and steering rules in a compact single-paragraph pulse check:

- Live threads and subagents, stalled lanes, rotation cutoffs, and early compaction (`SESSION_COMPACTED`).
- Stale `t3_queue` callbacks (`STALE_QUEUE_CALLBACKS`, `queuedStaleCount`): inspect message + `targetRunId` and cancel ONLY verified handled-callback/stale/duplicate callbacks; never blind-cancel all queued entries or live/unhandled work; promote still-needed follow-ups; clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- Drive receipt SHA against local `HEAD`, operator words and roadmap drift, and independent verifier proof.
- Report `Verified against:` plus gaps, then steer with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`; `queue`/`restart` only when intentionally queueing or restarting; never `mode: "steer"` on initial `t3_thread_launch`/worker launches) and no duplicate spawns.

## Gates

- Every claim starts with a 1-line `Verified against:` header backed by live tool evidence.
- Any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker keeps completion blocked and must surface through `requirementBlockAudit`.
- Before `settle`/archiving/rotating, always drain stale `t3_queue` callbacks safely and record evidence in `_handoff/HANDOFF.md`.
