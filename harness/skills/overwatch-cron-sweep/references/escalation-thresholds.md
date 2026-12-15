# Escalation Thresholds

Load this reference when a wakeup tick is not ok, a cutoff or stall triggers, or a steer message must be drafted and validated.

## Exact Threshold Table

| Signal | Threshold | Action |
| --- | --- | --- |
| Cron sweep cadence | `20 min` | Run one sweep per tick and exit |
| Worker stall | `>= 25 min` silent | Read once, steer once, relaunch from last clean commit if still silent |
| Age rotation | `>= 150 min (2.5h)` | Commit, handoff, rotate to successor |
| Item rotation | `>= 800` items | Commit, handoff, rotate to successor |
| Run rotation | `>= 30` runs | Commit, handoff, rotate to successor |
| Compaction rotation | `SESSION_COMPACTED` | Immediate stop, commit, handoff, rotate |
| Stale queue callbacks | `queuedStaleCount > 0` | Drain handled callbacks, promote live work, then settle |
| Steer message size | `< 500` chars | Rewrite until it fits before sending |
| Dispatch pointer size | `< 1,500` chars | Move details to `.cache/briefs/<lane>.md` |

## 11-Scenario Recovery Routing

Route each failure class by its primary symptom and keep the response proportional to evidence.

- **Thrashing or repeated failures:** stop blind retries, inspect the failing diff and error log, revert the dead end, then steer one corrective action or rotate after repeated failures.
- **Close to answer but brute-forcing:** pause local trial-and-error, cite the exact warning or line from output, verify the upstream rule, and apply the canonical fix.
- **Drifting from goal or frozen boundaries:** revert out-of-scope or frozen-file changes, rerun the guard command, and rotate if prior assumptions persist.
- **Drifting from the last handoff packet:** identify the unclosed criterion or guard-gaming edit, restore scope, and require fresh independent verification after closing it.
- **Abrupt crash, dead watchdog, or stalled worker:** read the thread and liveness evidence once, steer the active thread if alive, or write the handoff and relaunch from the last clean commit.
- **Duplicate writer or cross-project interrupt:** compare thread and worktree inventory, interrupt only the duplicate, and reconcile its worktree before relaunching one writer.
- **Silent fidelity substitution or stale Drive handoff:** mark the deliverable PARTIAL with the exact substitution, refresh the one-way Drive sync, verify the real artifact, and keep it blocked until fixed or signed off.
- **Missed rotation, hijacked thread, or orphaned schedule:** read `sessionHealth` and rotation reasons, rotate with a resolved `modelSelection`, and move the schedule to the Dedicated T3 Cron Supervisor.
- **Early auto-compaction:** treat `SESSION_COMPACTED` as an immediate hard stop, commit cleanly, record compaction telemetry, and rotate without waiting for other cutoffs.
- **Stale queue callbacks:** inspect `t3_queue` message and `targetRunId`, cancel only verified handled callbacks, promote live follow-ups, and clear telemetry only after a genuine drain.
- **Provider blip:** confirm reachability, spend one clean retry on the same resolved model, then fail over only the affected bulk lane to the high-reasoning tier; never disable OpenCode providers.

## Steer Contract (`< 500` Chars)

- One target: name the active thread or lane.
- Symptom: state the verified issue in one line.
- Evidence: cite the command result or `file:line` that proves it.
- Single action: give one executable instruction, not a menu.
- Completion condition: state the observable result that ends the intervention.
- Count characters before sending; keep the total strictly under `500` chars and avoid history, greetings, or repeated context.

Template:

```text
STOP <symptom> at <file:line or command result>. <Single action>. Report <completion condition> with fresh command output.
```

## Quiet-Exit Rule

When wakeup is ok, no threshold fired, model verification matches, and the Drive receipt is fresh, send no steer and exit with at most a one-line OK receipt. Escalate to the operator only for a hard blocker such as expired auth, exhausted disk headroom, or a repeated failure loop.
