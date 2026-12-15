# Wakeup Preconditions, Research Cadence & Rotation

Owned by `project-drive-sync`. Apply with the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) loaded.

## Wakeup Preconditions

1. Read `operator-words.md`, `GOAL.md`, `TODO.md`, and `_handoff/HANDOFF.md` before acting.
2. Pass the Drive Freshness Gate: `INDEX` freshness (`24h` or declared timestamp), live `code/` copy matching local `HEAD <sha>`, newest `results/` bundle complete, and `snapshots/` populated after the latest milestone.
3. Verify `code/_DRIVE_SYNC_RECEIPT.json` `head` against `git rev-parse HEAD` and surface `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE` / `DRIVE_CODE_DIRTY_SYNC`.
4. Confirm the Dedicated T3 Cron Supervisor owns the schedule (`everyMs: 1200000`) and the Main Orchestrator never binds `bindToCurrentThread: true` + `freshSession: true`.
5. Spend at most one control-plane call for the tick, then stop and follow `next`.

## Research Cadence

- While the hardest blocker is `>= 90` minutes old (`researchStale`), spend one bounded research action per wakeup: primary docs, papers, forums, or Context7. Record the cited finding and target version in the wakeup report.
- Worker slices return `RESEARCH_EVIDENCE` or an explicit `RESEARCH_NEEDED:` block; runtime/compute changes include before/after performance measurements.
- If research tools are unavailable, never fabricate a source; emit the `RESEARCH_NEEDED` questions for the Web AI side.

## Mechanical Rotation

- Cutoffs: `>= 150` minutes, `>= 800` items, `>= 30` supervisor runs, `~200K` tokens, or early `SESSION_COMPACTED`, whichever hits first.
- Rotate only after the Drive Freshness Gate passes and the current atomic write is committed cleanly.
- Write a `<= 40`-line `_handoff/HANDOFF.md` with `HEAD`, landed commits, open metrics, exact next task, verification commands, the cron thread id, the schedule id, and `Active Sessions & Harness Topology`.
- `t3_thread_launch` the successor with explicit `modelSelection` from `orchestrator_capabilities`; settle the predecessor only after draining `t3_queue`.
- Record the successor id before dispatching new work; the cron rediscovers it through `t3_thread_list` on the next tick.

## Steering & Queue Hygiene

- Steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); use `queue`/`restart` only when intentionally queueing or restarting, and never `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.

## Gates

- **Payload & compaction caps:** keep every `t3_thread_launch`, `t3_thread_send`, `delegate_task`, and `schedule_task` message `< 1,500` chars, stage detailed specs in `.cache/briefs/<lane>.md` with a `<= 500`-char `/goal` pointer, emit at most `1-2` T3 MCP calls per planner step, and rotate before auto-compaction instead of bare-retrying a batched `400` turn (`#51506`/`#53720`; Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails with `400 INVALID_ARGUMENT` on `5,000-11,000`-char args); keep `/goal` objectives `< 4,000` chars.
- **Fidelity and blocker gates:** independent read-only verifiers (`edit: deny`) apply the Anti-Substitution Fidelity Gate (a lower-fidelity proxy is `PARTIAL`, never `DONE`) and the Zero-Silent-Block Gate: any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker surfaces through `requirementBlockAudit` and blocks completion. Workers return `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after performance measurements on runtime/compute changes.
- `agent-harness` gates: `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, `overwatch.mjs doctor --redact-paths --strict`, and `wakeup --strict` must pass before rotation.
- Independent read-only adversarial verifier (`edit: deny`) applies Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, Anti-Substitution Fidelity Gate, and Zero-Silent-Block (`requirementBlockAudit`).
- `2-4` worktree floor with `<= 1` writer each, `25 min` stall watchdog, explicit `modelSelection` on every launch, and Provider-Blip Hysteresis before any tier failover.
