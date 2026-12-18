---
name: overwatch-cron-sweep
description: Use when running the dedicated T3 cron supervisor sweep to check wakeup health, stalls, queue hygiene, model drift, rotation cutoffs, and Drive freshness.
---
# Overwatch Cron Sweep

Run one compact Dedicated T3 Cron Supervisor tick on the 20m schedule from the repository root, keeping read-only sweeps out of stale detached worktrees. Keep the recurring 20m cron prompt a 3-line skill pointer and let this workflow own the sweep.

## Sweep Procedure

- **Cron model tier:** resolve the routine 20m sweep model with `node scripts/agent/overwatch.mjs models --repo . --tier cron --json` and pass that `modelSelection` verbatim; local overrides live in gitignored `.agent-harness.local.json`. Quota-lock: `models --repo . --lock-tier bulk` / `--unlock`; never disable providers. Reserve high-reasoning / `xhigh` for escalations, UI/visual audits, Diataxis audits, and release audits.
- Run the deterministic wakeup sweep: `node scripts/agent/overwatch.mjs wakeup --repo . --strict --redact-paths --json`. Treat non-zero exit, criticals, and red warnings as actionable.
- Call `t3_thread_list(projectId=..., includeSubagents=true, limit=20)` exactly once in the locked project to discover the live orchestrator, active workers, verifiers, and stale child threads; use `allProjects=true` only for an explicit cross-project fleet view. Keep one list call per tick.
- Verify dispatched model drift when `sessionHealth` records `modelTier` and `actualModel`: run `node scripts/agent/overwatch.mjs models --repo . --verify --tier <tier> --actual <spec> --json`. Treat `MODEL_TIER_MISMATCH` or `MODEL_TIER_UNRESOLVED` as a drift incident and resolve with `overwatch.mjs models --tier <tier> --json`.
- Update telemetry with `node scripts/agent/overwatch.mjs session-record --repo . --cron-runs <n> --cron-items <n> --json` for runs, items, workers, compaction, queue count, and verification results observed this tick. Track and rotate cron threads at `>= 100` runs or `>= 1,500` items (`CRON_ROTATION_DUE`): write the handoff, launch the successor, confirm it is `running` via `t3_thread_list` (`session-record --successor-running true`, `SUCCESSOR_NOT_RUNNING`), recreate the task, and record its thread id.
- Check thresholds: stall (`>= 25 min`), rotation (`>= 150 min (2.5h)`, `>= 800` items, `>= 30` runs, or `SESSION_COMPACTED`), `STALE_QUEUE_CALLBACKS` (`queuedStaleCount > 0`), duplicate writers or stale worktrees, and tiered Drive freshness (`DRIVE_CODE_MIDWAVE_LAG` advisory when clean and `< 6h`, escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`).
- Escalate a same `VIOLATION` across 2 consecutive turns (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker instead of re-reporting; quota-lock via `models --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` keeping providers enabled; verify target-host runtime proof (`runtimeProof.hosts`, GPU/CUDA/TRT utilization, fail closed on `RUNTIME_CPU_FALLBACK`), never-blame-input raw artifacts, and cold-start launchability on runtime/release claims.
- Confirm the single `agent-harness` wakeup and audit evidence for this tick is current; repeat a steer only with new evidence.

## Intervene or Exit Quietly

- Healthy tick: when wakeup is ok, no threshold fired, model verification matches, and the Drive receipt is fresh, exit quietly with a compact delta-only receipt (`<= 12-15` lines) and send no steer.
- Actionable tick: send exactly one `t3_thread_send` message to the active orchestrator or active worker following the sole-owner `t3-code-agent` `mode: "steer"` and safe `t3_queue` drain rules, with total length `< 500` chars naming the symptom, verified evidence, single action, and completion condition.
- When rotation or thread replacement is required, follow the orchestrator or worker role skill's rotation path instead of stacking steers.
- Follow `t3-code-agent` for initial-launch steering and queue-drain rules; recommend `1x/hour` Web cadence while the 20m T3 Cron Supervisor is active instead of `4x` staggered schedules every `15m`.
- Route every failure class through the escalation matrix before drafting the message.

## References

- [`references/escalation-thresholds.md`](references/escalation-thresholds.md) - Contains the recovery routing, exact threshold table, cron tier/rotation rules, Drive lag tiers, and the `< 500`-char steer contract; load when wakeup is not ok, a cutoff or stall triggers, or a steer message must be drafted and validated.
