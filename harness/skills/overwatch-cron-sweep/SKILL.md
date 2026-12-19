---
name: overwatch-cron-sweep
description: Use when running the Always-ON 15m Single T3-Side Skeptical Supervisor tick for wakeup health, skepticism, stalls, queue hygiene, model drift, rotation, and Drive freshness.
---
# Overwatch Single T3-Side Supervisor

Run one compact tick of the **Always-ON 15m Single T3-Side Skeptical Supervisor** on its root-bound thread per project: 15m (`everyMs: 900000`) always-ON, no fixed expiry unless operator adds one. Wakeup uses a column-0 `/goal` pointer; this skill owns the tick.

## Thread, Schedule & State

- **One supervisor thread per project:** bind strictly to repo root (`workspaceStrategy: { type: "root" }`, never stale feature/chore worktree); keep one root-bound projectId-pinned thread per project; pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)`; keep `allProjects=true` disabled.
- **Supervisor-thread-only:** `schedule_task` `{ type: "interval", everyMs: 900000 }` with `bindToCurrentThread: true` + `freshSession: true` on the supervisor thread ONLY; never bind `freshSession: true` to the Main Orchestrator. Wakeup AND EVERY spawn (`t3_thread_launch`/`delegate_task`/rotations) starts column-0 `/goal ` (zero attachments; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or `role: "general"` (non-general prepends `Act as ...`, breaks `^/goal`), role rules + `interactionMode: "plan"` inside `/goal`; missing column-0 `/goal` = VIOLATION; so T3 keeps one run open.
- **`.cache/` split:** standing playbook `.cache/briefs/t3-supervisor.md`; minimal telemetry `.cache/t3-supervisor/state.json` (`wakeups`, `lastWakeupUtc`, `lastReviewedHead`, `scheduledTaskId`); update every tick; live ids stay untracked.
- **Flexible model lock:** 100% bulk on supervisor+orchestrator+workers OR high-reasoning ONLY on supervisor with 100% bulk coding orchestrators/workers; `models --repo . --tier cron --json`, pass `modelSelection` verbatim, keep providers enabled, never commit slugs; quota-lock `--lock-tier`/`--provider-override`/`--unlock`.
- **Anti-premature `1 wakeup = 1 turn`:** one tick, steer, or milestone closure NEVER completes the always-ON supervision goal; NEVER disable, delete, or settle the recurring schedule autonomously; all milestones verified green -> keep repo clean/idle and report `ALL_MILESTONES_VERIFIED_IDLE` until the operator stops it.

## Tick Procedure

- **Zero-sleep/non-overlap:** zero `Start-Sleep` or back-to-back `t3_thread_wait` loops; run checks and end the turn cleanly for the next 15m tick.
- **Wakeup & live discovery:** `node scripts/agent/overwatch.mjs wakeup --repo . --strict --redact-paths --json`; call `t3_thread_list(projectId=..., includeSubagents=true)` once; read `Active Sessions & Harness Topology` in `_handoff/HANDOFF.md`; resolve the single active Main Orchestrator; never spawn a colliding duplicate.
- **Extreme skepticism:** doubt every PASS; inspect live diffs, compiled test outputs, target-host execution, UI artifacts when UI exists, Default-ON wiring, Anti-Substitution (PARTIAL, never DONE), newest `docs/reference/requirements/operator-words.md`.
- **Frozen telemetry:** when `sessionActive` is false (`frozenTelemetry: true`), ignore false `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE`; keep `STALE_QUEUE_CALLBACKS` and `CRON_HIJACK_RISK`; rotate only live sessions.
- **Model drift:** verify recorded `modelTier`/`actualModel` via `models --repo . --verify --tier <tier> --actual <spec> --json`; resolve `MODEL_TIER_MISMATCH`/`MODEL_TIER_UNRESOLVED`.
- **Inner-loop scope:** routine ticks check inner-loop health only; heavy `audit --strict`, `doctor --strict`, Diataxis, Drive workspace scans run ONLY milestone/release.
- **Telemetry & thresholds:** `session-record --cron-runs <n> --cron-items <n> --json`; handle `CRON_ROTATION_DUE` (`>= 100` runs or `>= 1,500` items) with root-bound successor (`--successor-running true`, `SUCCESSOR_NOT_RUNNING`) and move schedule; track `SESSION_COMPACTED`, `queuedStaleCount`, duplicates/stale worktrees, Drive tiers; full threshold table in [escalation-thresholds.md](references/escalation-thresholds.md).
- **Allowed autonomously:** interrupt/recover >= 25m stalls, drain verified stale t3_queue callbacks, rotate Main Orchestrator ONLY at clean milestone boundary with 0 running children when compacted/degraded (confirm successor running via t3_thread_list before settle), cited web research, milestone-only single-flight Drive sync. Forbidden: `git push`, merge `main`, release tags, deleting user data/caches, mutating rclone dedupe, relaxing operator-words.md/licenses, paid APIs.
- **No mid-wave rotation:** while child workers are running, drain the active wave first and confirm successor running via t3_thread_list before settle; 2-turn `VIOLATION` (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) -> bounded cleanup worker.
- **Milestone/release only:** `runtimeProof.hosts`, `RUNTIME_CPU_FALLBACK`, Never-Blame-Input raw artifacts, cold-start launchability (fresh UI/output when UI exists).

## Intervene or Exit Quietly

- **Healthy tick:** wakeup ok, no threshold, model verified, Drive fresh -> doubt every PASS, exit quietly with delta-only `<= 12-15` line receipt, no steer.
- **Actionable tick:** one `t3_thread_send` `mode: "steer"` to the single active Main Orchestrator per `t3-code-agent` steer/safe `t3_queue` drain rules, `< 500` chars: target, symptom, evidence, single action, completion condition.
- **Rotation/thread replacement:** follow orchestrator/worker rotation path instead of stacking steers; Web supervision `1x/hour` beside Always-ON 15m Single T3-Side Supervisor, `4x` staggered `15m` Web slots disabled.
- Route failures through the escalation matrix before drafting any message.

## References

- [`references/escalation-thresholds.md`](references/escalation-thresholds.md) - Contains recovery routing matrix, thresholds, cadence/state/anti-premature rules, flexible model lock, Drive tiers, quiet-exit rule, `< 500`-char steer contract; load when wakeup is not ok, cutoff/stall triggers, or drafting steer.
