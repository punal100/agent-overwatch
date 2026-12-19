# Initialize the Always-ON Single T3-Side Supervisor

Load the standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules. Use when initializing T3-side supervision for one project. Keep one root-bound projectId-pinned always-ON supervisor thread per project, 15m default cadence, zero duplicates, and leave the Main Orchestrator untouched.

## Preconditions

- Single-project scope lock: pin `projectId`; call `list_scheduled_tasks` and `t3_thread_list(projectId=..., includeSubagents=true)` before creating anything. Use `allProjects=true` only for an explicit cross-project fleet view.
- T3 Code natively supports `/goal` on OpenCode, Codex, and Claude: `/goal <pointer>` (<=500 chars, <4,000 max) with Objective, Target, Constraints, and Completion Conditions; `/goal pause`, `/goal resume`, and `/goal clear` control goals; Antigravity rotations use `[/goal](slashCommand;goal) <Instructions>`.
- Model lock is flexible: either 100% bulk tier on supervisor + orchestrator + workers OR high-reasoning tier ONLY on the single supervisor with 100% bulk tier on all coding orchestrators/workers. Resolve explicit `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config; never guess models or disable providers.

## Procedure

1. **Check for duplicates:** list scheduled tasks and threads in the pinned project. If a schedule already exists on the Main Orchestrator, a stale feature/chore worktree, or `freshSession: true` + `bindToCurrentThread: true` bound to anything except a dedicated root-bound supervisor thread, stop and report the conflict before registering another. Keep at most one always-ON supervisor schedule per project. (never Main Orchestrator)
2. **Write the standing playbook:** create gitignored `.cache/briefs/t3-supervisor.md` with the full always-ON 15m supervision playbook: root-bound scope, live checks, skeptical verification (doubt every PASS; inspect live diffs, compiled test outputs, real target-host execution when declared, UI/visual artifacts when UI exists, Default-ON wiring, Anti-Substitution `PARTIAL` never `DONE`, newest `operator-words.md`), zero-sleep/non-overlap discipline, allowed/forbidden actions, and anti-premature-completion rule.
3. **Write minimal tick telemetry:** create gitignored `.cache/t3-supervisor/state.json` with fields `wakeups` (number, start `0`), `lastWakeupUtc` (null), `lastReviewedHead` (null), and `scheduledTaskId` (null). Update these fields every tick so `freshSession: true` has zero context rot; keep live project/thread/task ids out of tracked files.
4. **Launch ONE root-bound supervisor thread:** call `t3_thread_launch` with pinned `projectId`, scoped title, explicit `modelSelection` matching the flexible lock, `workspaceStrategy: { type: "root" }` (never a stale feature/chore worktree), and a self-contained `/goal` message referencing `.cache/briefs/t3-supervisor.md` and `.cache/t3-supervisor/state.json`. Confirm it is `running` via `t3_thread_list(projectId=..., includeSubagents=true)`.
5. **Register the 15m schedule on the supervisor thread ONLY:** call `schedule_task` with `{ "type": "interval", "everyMs": 900000 }` (15 minutes; continuous always-ON, no fixed time-window expiry unless the operator explicitly adds one), `bindToCurrentThread: true`, `freshSession: true`, and the `/goal` wakeup prompt (under 4,000 chars; full generated prompt under 3,000 bytes; prefix `/goal ...`). Keep the schedule on the supervisor thread only; never register `freshSession: true` on the Main Orchestrator.
6. **Record and confirm:** write `scheduledTaskId`, supervisor thread id, `lastWakeupUtc`, and reviewed `HEAD` into `.cache/t3-supervisor/state.json` (plus a short pointer in `_handoff/HANDOFF.md` when the project uses it). Trigger `run_scheduled_task_now` once and verify one clean tick: live checks, one `mode: "steer"` to the single active Main Orchestrator only when actionable (never spawn a duplicate), targeted cited web research on stuck blockers/edge cases, milestone-only single-flight Drive sync when the project uses Drive, then end turn cleanly.
7. **Leave the Main Orchestrator untouched:** do not restart, steer, archive, or bind schedules onto the active Main Orchestrator; discover the live orchestrator every tick via `t3_thread_list(projectId=..., includeSubagents=true)` so rotation never orphans the 15m schedule.

## Anti-Premature-Completion Rule

- One wakeup = one turn. Completing one supervision tick, steering one worker, or closing one milestone never completes the always-ON supervision goal.
- Never disable, delete, or settle the recurring schedule autonomously; keep the 15m schedule active. When all milestones are verified green, keep the repo clean and idle and report `ALL_MILESTONES_VERIFIED_IDLE` on each tick until the operator stops supervision.
- Zero-sleep/non-overlap: keep `Start-Sleep` and back-to-back `t3_thread_wait` loops out of every wakeup; finish the live checks and end the turn cleanly so the next 15m tick can start.

## Duplicate and Recovery Guidance

- Duplicate scheduled task or supervisor thread: keep the single root-bound thread with `freshSession: true` + `bindToCurrentThread: true`, pause/delete only the duplicate schedule on the stray thread, and confirm the surviving task with `list_scheduled_tasks`.
- Schedule bound to Main Orchestrator or stale worktree: stop it, record the incident, launch or locate the root-bound supervisor thread, recreate the 15m `/goal` schedule on that thread only, and confirm the Main Orchestrator was never restarted with `freshSession: true`.
- Supervisor thread missing or settled: launch one replacement root-bound thread, update `.cache/t3-supervisor/state.json`, recreate the schedule there, then confirm `running` via `t3_thread_list(projectId=..., includeSubagents=true)`. Keep exactly one active 15m schedule.
- Paused or expired goal: use `/goal resume` (or `[/goal](slashCommand;goal)`) to keep one run open across internal tool continuations; refresh stale state fields on the next tick; reset `wakeups` only on explicit operator request.
- Post-reboot or transport outage: verify the project threads and scheduled task live, then run one manual `run_scheduled_task_now` tick; if the supervisor thread is gone, recreate it and re-register the 15m schedule on the supervisor thread only.

## Verification Checklist

- Exactly one root-bound, `projectId`-pinned supervisor thread with `workspaceStrategy: { type: "root" }`.
- 15m interval (`everyMs: 900000`), continuous always-ON, `/goal`-prefixed wakeup prompt, `bindToCurrentThread: true` + `freshSession: true` on the supervisor thread only, never Main Orchestrator.
- `.cache/briefs/t3-supervisor.md` and `.cache/t3-supervisor/state.json` exist and are gitignored.
- Main Orchestrator untouched and never bound to `freshSession: true`; zero duplicate schedules; zero `Start-Sleep`/`t3_thread_wait` loops.

- **Column-0 `/goal` on EVERY spawned session:** `t3_thread_launch`, `delegate_task`, rotations, and 15m supervisors must start at column 0 with `/goal ` (zero attachments/leading whitespace; pointer `<= 500` chars, `< 4,000` max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or pass `role: "general"` so T3 does not prepend `Act as the <role> sub-agent...` and break `^/goal`; put role rules inside `/goal`, keep `interactionMode: "plan"` for read-only reviewers; flag spawning without column-0 `/goal ` as `VIOLATION`.
