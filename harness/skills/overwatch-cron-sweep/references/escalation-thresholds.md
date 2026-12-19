# Escalation Thresholds

Load this reference when a wakeup tick is not ok, a frozen-telemetry warning appears, a cutoff or stall triggers, or a steer message must be drafted and validated.

## Exact Threshold Table

| Signal | Threshold | Action |
| --- | --- | --- |
| Supervisor cadence | `15 min` always-ON (`everyMs: 900000`) | Always-ON Single T3-Side Skeptical Supervisor on one root-bound `projectId`-pinned thread per project (`workspaceStrategy: { type: "root" }`); `/goal` wakeup prompt; `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json` (`wakeups`, `lastWakeupUtc`, `lastReviewedHead`, `scheduledTaskId`); `bindToCurrentThread: true` + `freshSession: true` supervisor-only (never Main Orchestrator); flexible model lock (100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers); anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`; zero `Start-Sleep`/`t3_thread_wait` loops |
| Supervisor model | `models --repo . --tier cron --json` or matching tier | Optional `cron` tier helper; resolve the flexible lock model, reserve high-reasoning/xhigh for escalations, UI/visual reviews, and milestone/release audits when not supervisor-only |
| Frozen local telemetry | `sessionActive: false`, `frozenTelemetry: true` | Ignore false `SESSION_ROTATION_REQUIRED` / `RESEARCH_STALE` when no session is active; keep `STALE_QUEUE_CALLBACKS` / `CRON_HIJACK_RISK` |
| Supervisor thread rotation | `>= 100` runs or `>= 1,500` items | Record via `session-record --cron-runs <n> --cron-items <n>`, handle `CRON_ROTATION_DUE`, rotate root-bound supervisor thread and move the 15m schedule |
| Worker stall | `>= 25 min` silent | Read once, steer once, recover or relaunch from last clean commit if still silent |
| Age rotation | `>= 150 min (2.5h)` | Commit, handoff, rotate to successor |
| Item rotation | `>= 800` items | Commit, handoff, rotate to successor |
| Run rotation | `>= 30` runs | Commit, handoff, rotate to successor |
| Compaction rotation | `SESSION_COMPACTED` | Immediate stop, commit, handoff, rotate when active wave drained (or rotate Main Orchestrator only at clean milestone boundary with `0` running children) |
| Mid-wave rotation | child workers running | Drain the active wave first; never rotate mid-wave; confirm successor `running` via `t3_thread_list` before settle |
| Stale queue callbacks | `queuedStaleCount > 0` | Follow sole-owner `t3-code-agent` drain rules, promote live work, drain verified stale callbacks, then settle |
| Polling loops | any | Zero `Start-Sleep` / `t3_thread_wait` polling loops; inspect once and end turn cleanly |
| Steer message size | `< 500` chars | Rewrite until it fits before sending one `mode: "steer"` to the single active Main Orchestrator |
| Dispatch pointer size | `< 1,500` chars | Move details to `.cache/briefs/<lane>.md`; clean `.cache/briefs/` after use |
| Drive clean lag | `< 6h` clean | Emit advisory `DRIVE_CODE_MIDWAVE_LAG` only; milestone-only single-flight Drive sync |
| Drive head mismatch | `>= 6h` or dirty | Escalate to `DRIVE_CODE_STALE_HEAD` |
| Drive receipt age | `>= 24h` | Escalate to `DRIVE_CODE_RECEIPT_STALE` |
| Repeated violation | same `VIOLATION` 2 consecutive turns | Record `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) and dispatch a bounded cleanup worker |
| Successor before settle | rotation/settle/archive | Confirm successor `running` via `t3_thread_list` and record `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING` warns) |
| Quota lock | provider quota exhausted | `node scripts/agent/overwatch.mjs models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` keeping providers enabled |

## Recovery Routing

Route each failure class by its primary symptom and keep the response proportional to evidence, ending every tick cleanly after one bounded action.

- **Thrashing or repeated failures:** stop blind retries, inspect the failing diff and error log, revert the dead end, then steer one corrective action or rotate after repeated failures.
- **Close to answer but brute-forcing:** pause local trial-and-error, cite the exact warning or line from output, verify the upstream rule, and apply the canonical fix.
- **Drifting from goal or frozen boundaries:** revert out-of-scope or frozen-file changes, rerun the inner-loop guard command, and rotate if prior assumptions persist.
- **Drifting from the last handoff packet:** identify the unclosed criterion or guard-gaming edit, restore scope, and require fresh task-first L3 verification only at milestone/release/UI.
- **Abrupt crash, dead watchdog, or stalled worker:** read the thread and liveness evidence once, steer the active thread if alive, or write the handoff and relaunch from the last clean commit.
- **Duplicate writer or cross-project interrupt:** compare thread and worktree inventory, interrupt only the duplicate, and reconcile its worktree before relaunching one writer.
- **Silent fidelity substitution or stale Drive handoff:** mark the deliverable `PARTIAL` with the exact substitution, refresh the one-way Drive sync at milestone/release, verify the real artifact, and keep it blocked until fixed or signed off.
- **Missed rotation, hijacked thread, or orphaned schedule:** read `sessionHealth` and rotation reasons, rotate with a resolved `modelSelection`, and move the schedule to the root-bound Always-ON 15m Single T3-Side Supervisor thread with `/goal` wakeup, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, pinned `projectId`, and `.cache/t3-supervisor/state.json` ids.
- **Duplicate or missing supervisor thread:** keep exactly one root-bound `projectId`-pinned supervisor thread with `freshSession: true` + `bindToCurrentThread: true` and one 15m `everyMs: 900000` schedule; pause/delete only the stray duplicate, recreate on the replacement root-bound thread when missing, confirm `running` via `t3_thread_list`, and leave the Main Orchestrator untouched.
- **Early auto-compaction:** treat `SESSION_COMPACTED` as an immediate hard stop when a session is active, commit cleanly, record compaction telemetry, and rotate after draining the active wave.
- **Stale queue callbacks:** follow sole-owner `t3-code-agent` classification and drain rules; clear telemetry only after a genuine drain.
- **Provider blip or model drift:** verify reachability with `orchestrator_capabilities`, spend one clean retry on the same resolved model, verify with `models --verify --tier <tier> --actual <spec> --json`, then fail over only the affected bulk lane to the high-reasoning tier while keeping providers enabled.
- **Frozen telemetry warning:** when no active session exists, confirm `frozenTelemetry: true` and skip rotation/research warnings; act only on live-session warnings or non-frozen telemetry codes.

## Cadence & Scope Lock

- Run Web supervision at `1x/hour` beside the Always-ON 15m Single T3-Side Supervisor; keep `4x` staggered schedules every `15m` disabled.
- Pin `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` in a single-project chat, including short recovery messages; use `allProjects=true` only for an explicit cross-project fleet view.
- Keep healthy wakeup output delta-only (`<= 12-15` lines) and rotate Web supervision sessions through `web-session-handoff` every 12-15 wakeups; use `Always allow` on Turn 1 and keep handoffs `<= 20` lines.
- Routine ticks check inner-loop health only (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans stay milestone/release-only.
- Verify raw `.md` `INDEX.md` + mandatory `docs/` freshness with `drive-code-sync.mjs --audit-workspace` only at milestone/release; sync the five global role skills via `agent-overwatch skills sync`, resolve `duplicate-skill-dirs`, and run `overwatch.mjs archive` before living docs bloat.
- **Runtime & launch proof:** when hosts/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`/Compute Lease) for linked required runtime capabilities and non-zero utilization when accelerator required; fail closed on silent CPU fallback (`RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, `RUNTIME_CPU_FALLBACK`); inspect raw inputs/metadata/artifacts/logs before blaming inputs, environment, or hardware; require cold-start launchability (real end-to-end startup/execution for the project type; fresh rendered UI/output when UI/visual output exists) before milestone/release sign-off.
- **Safety boundaries:** autonomously interrupt/recover `>= 25m` stalls, drain verified stale `t3_queue` callbacks, rotate Main Orchestrator only at a clean milestone boundary with `0` running children if compacted/degraded (confirm successor `running` via `t3_thread_list` before `settle`), cited web research, clean milestone Drive syncs. Forbidden autonomously: `git push`, merge `main`, release tags, deleting user data/caches, mutating `rclone dedupe`, relaxing `operator-words.md`/licenses, paid APIs.

## Steer Contract (`< 500` Chars)

- One target: name the single active Main Orchestrator thread or lane; never spawn a colliding duplicate.
- Symptom: state the verified issue in one line; doubt every PASS and cite live diffs, compiled test outputs, declared target-host execution, visual/UI artifacts when UI exists, Default-ON wiring, Anti-Substitution (`PARTIAL`, never `DONE`), and newest `operator-words.md`.
- Evidence: cite the command result or `file:line` that proves it.
- Single action: give one executable instruction, not a menu.
- Completion condition: state the observable result that ends the intervention.
- Count characters before sending; keep the total strictly under `< 500` chars and omit history, greetings, or repeated context. Follow sole-owner `t3-code-agent` for `mode: "steer"` and `t3_queue` drain rules.

Template:

```text
STOP <symptom> at <file:line or command result>. <Single action>. Report <completion condition> with fresh command output.
```

## Quiet-Exit Rule

When wakeup is ok, no threshold fired, model verification matches, and the Drive receipt is fresh, doubt every PASS with live evidence, send no steer, and exit with at most a compact delta-only OK receipt (`<= 12-15` lines) while keeping the repo clean/idle and reporting `ALL_MILESTONES_VERIFIED_IDLE` when all milestones verify green. Escalate to the operator only for a hard blocker such as expired auth, exhausted disk headroom, or a repeated failure loop; keep the 15m schedule active (`1 wakeup = 1 turn`).

## Column-0 /goal Spawn Contract
- EVERY spawned session (t3_thread_launch, delegate_task, rotations, 15m supervisors) starts column-0 `/goal ` (zero attachments/leading whitespace/BOM; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit role or pass role: "general" (non-general prepends `Act as ...` and breaks ^/goal), role rules inside /goal, `interactionMode: "plan"` for read-only; spawn without column-0 /goal = VIOLATION.
