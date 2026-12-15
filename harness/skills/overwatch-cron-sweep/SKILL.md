---
name: overwatch-cron-sweep
description: Use when running the dedicated T3 cron supervisor sweep to check wakeup health, stalls, queue hygiene, model drift, and rotation cutoffs.
---
# Overwatch Cron Sweep

Run one compact Dedicated T3 Cron Supervisor tick on the 20m schedule. Keep the recurring 20m cron prompt to a 3-line skill pointer instead of a ~1,400-char rule wall, and let this workflow own the sweep.

## Sweep Procedure

- Run the deterministic wakeup sweep: `node scripts/agent/overwatch.mjs wakeup --repo . --strict --redact-paths --json`. Treat non-zero exit, criticals, and red warnings as actionable.
- Call `t3_thread_list(includeSubagents=true, limit=20)` exactly once to discover the live orchestrator, active workers, verifiers, and any stale child threads. Never loop polls or call `t3_thread_list` twice in one tick.
- Verify dispatched model drift when `sessionHealth` records `modelTier` and `actualModel`: run `node scripts/agent/overwatch.mjs models --repo . --verify --tier <tier> --actual <spec> --json`. Any `MODEL_TIER_MISMATCH` or `MODEL_TIER_UNRESOLVED` result is a drift incident; resolve tiers with `overwatch.mjs models --tier <tier> --json` and never guess or disable providers.
- Update telemetry with `node scripts/agent/overwatch.mjs session-record --repo . ... --json` for runs, items, workers, compaction, queue count, and verification results observed this tick.
- Check thresholds: stall (`>= 25 min`), rotation (`>= 150 min (2.5h)`, `>= 800` items, `>= 30` runs, or `SESSION_COMPACTED`), `STALE_QUEUE_CALLBACKS` (`queuedStaleCount > 0`), duplicate writers or stale worktrees, and the Drive sync receipt (`_DRIVE_SYNC_RECEIPT.json` freshness and head parity).
- Confirm the single `agent-harness` wakeup and audit evidence for this tick is current; never repeat a steer from a prior tick without new evidence.

## Intervene or Exit Quietly

- Healthy tick: when wakeup is ok, no threshold fired, model verification matches, and the Drive receipt is fresh, exit quietly with at most a one-line OK receipt. Do not send a steer message.
- Actionable tick: send exactly one `t3_thread_send` message to the active orchestrator or active worker with explicit `mode: "steer"` and a total length `< 500` chars naming the symptom, verified evidence, single action, and completion condition.
- If rotation or thread replacement is required, follow the orchestrator or worker role skill's rotation path instead of stacking steers.
- Never use `mode: "steer"` for initial `t3_thread_launch` or worker launches, and never send a second steer in the same tick without new evidence.
- Route every failure class through the escalation matrix before drafting the message.

## References

- [`references/escalation-thresholds.md`](references/escalation-thresholds.md) - Contains the 11-scenario recovery routing, exact threshold table, and the `< 500`-char steer contract; load when wakeup is not ok, a cutoff or stall triggers, or a steer message must be drafted and validated.
