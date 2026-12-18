---
name: overwatch-cron-sweep
description: Use when running an opted-in dedicated 20-minute cron supervisor sweep for wakeup health, stalls, queue hygiene, model drift, rotation cutoffs, and Drive freshness.
---
# Overwatch Cron Sweep

Run one compact Dedicated T3 Cron Supervisor tick from the repository root when the operator has explicitly opted in. The dedicated 20m cron (`everyMs: 1200000`, `freshSession: true`) is OFF by default and enabled only for explicit unattended/overnight opt-in; never auto-schedule it, and never run it on the Main Orchestrator. Keep the recurring prompt a short skill pointer and let this skill own the sweep.

## Sweep Procedure

- **Cron model tier:** resolve the sweep model with `node scripts/agent/overwatch.mjs models --repo . --tier cron --json` and pass that `modelSelection` verbatim; local overrides live in gitignored `.agent-harness.local.json`. Quota-lock via `models --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock`, keeping providers enabled; never commit model slugs. Reserve high-reasoning/xhigh tiers for escalations, UI/visual reviews, and milestone/release audits.
- **Wakeup & thread discovery:** run `node scripts/agent/overwatch.mjs wakeup --repo . --strict --redact-paths --json`; call `t3_thread_list(projectId=..., includeSubagents=true, limit=20)` once in the locked project (use `allProjects=true` only for an explicit cross-project fleet view). Zero `Start-Sleep`/`t3_thread_wait` polling loops: inspect once, steer once when actionable, and exit.
- **Frozen telemetry suppression:** when `sessionHealth.sessionActive` is false (`frozenTelemetry: true`), ignore stale local telemetry that would emit false `SESSION_ROTATION_REQUIRED` or `RESEARCH_STALE` warnings because no session is active. Keep actionable warnings such as `STALE_QUEUE_CALLBACKS` and `CRON_HIJACK_RISK`; rotate only when a live session is active.
- **Model drift:** when `sessionHealth` records `modelTier` and `actualModel`, run `models --repo . --verify --tier <tier> --actual <spec> --json`; resolve `MODEL_TIER_MISMATCH` or `MODEL_TIER_UNRESOLVED` with `models --tier <tier> --json`.
- **Inner-loop scope:** routine ticks check inner-loop health only (targeted tests green, privacy-clean tree, verbatim `operator-words.md`, `.cache/briefs/` cleanup, fresh receipts). Heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run ONLY at explicit milestone/release, never per tick or per commit.
- **Telemetry & thresholds:** update with `session-record --repo . --cron-runs <n> --cron-items <n> --json`. Rotate the cron thread at `>= 100` runs or `>= 1,500` items (`CRON_ROTATION_DUE`): write handoff, launch successor, confirm `running` via `t3_thread_list` (`session-record --successor-running true`, `SUCCESSOR_NOT_RUNNING`), recreate the task. Track stall (`>= 25 min`), age `>= 150 min`, `>= 800` items, `>= 30` runs, `SESSION_COMPACTED`, `STALE_QUEUE_CALLBACKS` (`queuedStaleCount > 0`), duplicate writers or stale worktrees, and Drive receipt lag tiers (`DRIVE_CODE_MIDWAVE_LAG` advisory when clean `< 6h`, `DRIVE_CODE_STALE_HEAD` at `>= 6h`, `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`).
- **No mid-wave rotation:** while child workers are running, drain the active wave first and do not rotate mid-wave. Confirm the successor is `running` before settle, and escalate a same `VIOLATION` across 2 consecutive turns via `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker instead of re-reporting.
- **Milestone/release claims only:** verify declared-host runtime proof (`runtimeProof.hosts`/required runtime capabilities, every declared host on target without silent local or degraded fallback, fail closed on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw artifacts, and cold-start launchability (real end-to-end startup/execution for the project type; fresh UI/output when UI exists) when a tick touches a milestone/release claim.

## Intervene or Exit Quietly

- Healthy tick: when wakeup is ok, no threshold fired, model verification matches, and the Drive receipt is fresh, exit quietly with a compact delta-only receipt (`<= 12-15` lines) and send no steer.
- Actionable tick: send exactly one `t3_thread_send` message to the active orchestrator or active worker following the sole-owner `t3-code-agent` `mode: "steer"` and safe `t3_queue` drain rules, under `< 500` chars naming symptom, verified evidence, single action, and completion condition.
- When rotation or thread replacement is required, follow the orchestrator or worker skill's rotation path instead of stacking steers; recommend `1x/hour` Web cadence while the 20m T3 Cron Supervisor is active.
- Route every failure class through the escalation matrix before drafting the message.

## References

- [`references/escalation-thresholds.md`](references/escalation-thresholds.md) - Contains the recovery routing matrix, exact threshold table, cron tier/rotation rules, Drive lag tiers, quiet-exit rule, and `< 500`-char steer contract; load when wakeup is not ok, a cutoff or stall triggers, or a steer message must be drafted and validated.
