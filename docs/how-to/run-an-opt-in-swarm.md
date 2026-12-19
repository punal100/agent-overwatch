# Run an Opt-in Swarm

A practical operator guide for enabling the swarm overlay, planning a roster from real demand, launching isolated worktrees through T3 Code, supervising the run, and tearing it down without leaving orphaned writers. Read [`swarm-overlay.md`](../explanation/swarm-overlay.md) first for the architecture and invariants.

## 1. Prerequisites

- Node.js `>= 20` and a repository initialized with `agent-overwatch` (`scripts/agent/*.mjs`, `.agent-harness.json`, `_handoff/`).
- T3 Code connected through its OAuth MCP endpoint (**Settings -> Sharing & access**), or the host-local `t3` CLI when the MCP surface is unavailable. See [`t3-code-agent`](../../orchestrator/skills/t3-code-agent/SKILL.md).
- A clean `git status` on every branch you intend to fork from. T3 does not copy uncommitted edits into a new worktree.
- OpenCode or another API-backed provider for every automated lane. Antigravity is interactive-only and is never a swarm worker.
- A ready-made starting point: [`examples/theo-t3-recommended/`](../../examples/theo-t3-recommended/README.md) (T3 cockpit, no inbox loop), [`examples/single-harness-non-t3/`](../../examples/single-harness-non-t3/README.md), or [`examples/combined-harness-non-t3/`](../../examples/combined-harness-non-t3/README.md). Compare them in [`examples/README.md`](../../examples/README.md).

## 2. Enable the Overlay

Add the overlay keys to `.agent-harness.json`; the base stays active whether or not the overlay is enabled:

```json
{
  "swarmEnabled": true,
  "swarmConcurrencyMode": "demand",
  "swarmMinConcurrentSessions": null,
  "swarmMaxConcurrentSessions": null,
  "swarmInteractiveOnlyProviders": ["antigravity"],
  "swarmRequireVerifier": true
}
```

`null` bounds mean **no fixed floor or ceiling**: the roster grows with independent tasks, feature-completion audits, and end-of-turn verification/research bursts, and shrinks under machine pressure or provider limits. Set a number only when you want a deliberate operator cap. The complete key list and validation rules are in [`../reference/configuration.md`](../reference/configuration.md).

## 3. Read Demand and Pressure

Before planning, collect two inputs:

- **Phase:** `active` while independent slices are still being implemented; `feature-complete` when the work is done and needs audit coverage; `turn-end` when the diff, tests, and research gaps need a final verification burst.
- **Pressure:** call `t3_environment_read` and read `machine.pressure` (`memory`, `cpu`, `io`, `disk` as `none`, `elevated`, or `severe`). Never guess this value.

Pressure changes the plan:

| Pressure | Planner behavior |
| --- | --- |
| `none` | Full demand-driven roster; every lane launches |
| `elevated` | Coordinator continues; new implementer, scout, and verifier lanes are deferred (held) until pressure drops |
| `severe` | Every lane, including the coordinator, is deferred (paused); wait or hand off |

## 4. Dry-run the Planner

`swarm-plan.mjs` is deterministic and never launches anything:

```sh
node scripts/agent/swarm-plan.mjs --repo . --tasks <n> --phase active \
  --pressure none --provider <provider-id> --model <model-slug> \
  --base-ref origin/main --json
```

- `--tasks <n>` is the number of independently deliverable task lanes, not a target fleet size.
- `--phase` and `--pressure` select the demand profile and throttle level.
- `--max-sessions <n>` is an optional explicit cap. Omit it to let demand and pressure decide.
- `--provider` / `--model` pin the automated lanes; never let a lane inherit an unverified model.
- `--base-ref` sets the worktree base. The planner emits `workspaceStrategy: { type: "worktree", baseRef, startFromOrigin: true }` for every implementer.

The emitted roster contains exactly one coordinator, one implementer per independent task (each with a unique worktree), read-only scouts for unresolved evidence questions, and a verifier lane last when `swarmRequireVerifier` is true. A plan that names an interactive-only provider for an automated lane, or that cannot satisfy its roster, exits `2` with `SWARM_TOS_VIOLATION` or a roster error. Fix the input; do not bypass the gate.

## 5. Launch Isolated Worktrees via T3 Code

Use the plan as the source of truth, then launch through T3 MCP (not the CLI) so worktree strategies and cross-session control are available:

1. **Commit first.** `git status --porcelain` must be empty on the base branch.
2. **Get a pinned model.** Call `orchestrator_capabilities` and pass `modelSelection: { instanceId, model }` from the live catalog.
3. **Launch the coordinator:** `t3_thread_launch` with `projectId`, a scoped `title`, a self-contained `message` pointing at the plan and `_handoff/HANDOFF.md`, `modelSelection`, and a reusable `clientRequestId`.
4. **Launch each implementer lane** with `workspaceStrategy: { type: "worktree", baseRef: "origin/main", branch: "feat/<slice>", startFromOrigin: true }`. One branch and one writer per lane. Use `startFromOrigin: false` only for unpublished or stacked work.
5. **Launch scouts read-only** in their own worktrees (or read-only sessions) with an explicit no-edit contract.
6. **Record the roster** (thread ids, branches, worktree paths, model selection) in `_handoff/HANDOFF.md` under `Active Sessions & Harness Topology`.

T3 creates the worktree as part of `t3_thread_launch`; there is no separate `t3_worktree_create`. If a thread reports a dirty-tree or project-resolution error, stop and fix the input instead of binding an existing worktree.

## 6. Supervise and Communicate

- **Wait once, then follow `next`:** call `t3_thread_wait` after each launch or steer. On timeout with `next`, end the turn and follow it on the next wakeup; never poll back-to-back.
- **Steer cross-session:** `t3_thread_send` (`auto|queue|steer|restart`) reaches any thread, including cross-provider peers. Use `steer` for a correction between tool calls and `restart` only when the current approach is abandoned.
- **Queue control:** `t3_queue` lists/read/edits/cancels/reorders pending messages and can `promote_to_steer` a queued correction.
- **Completion callbacks:** launch helpers with `notifyOnCompletion: true` and an `outputSchema`, then wait with `untilDelegatedWorkSettled`/`untilOutput` when the current turn truly needs the result.
- **Interrupt before force-stop:** `t3_thread_interrupt` stops the running turn. `t3_thread_force_stop` can kill the agent process, so use it only on an explicit operator request.
- **Wakeups:** never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator. Instead run supervision from the root-bound **Always-ON 15m Single T3-Side Supervisor** thread (15m `everyMs: 900000`, pinned `projectId`, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, `1 wakeup = 1 turn`, `ALL_MILESTONES_VERIFIED_IDLE`, zero-sleep) that rediscovers the single active orchestrator through `t3_thread_list(projectId=..., includeSubagents=true)`, rereads `_handoff/HANDOFF.md` and `operator-words.md`, doubts every PASS, and ends the turn cleanly after one bounded action. Generate its prompt with `overwatch.mjs prompt --kind cron-supervisor` and follow `init-t3-supervisor`. Add `watch_pull_request` for PR-gated work instead of polling checks.
- **Stall watchdog:** give every lane a `25`-minute heartbeat. A lane with no new commit, message, or log line at `25` minutes is inspected with `t3_thread_read`, steered once with a narrower instruction, and relaunched from its last clean commit if the next `25` minutes are also silent. Never wedge the wave on one silent lane.
- **Explicit `modelSelection`:** pass it on every `t3_thread_launch`, `delegate_task`, and `schedule_task`; omitting it lets a bulk lane silently inherit the coordinator's high-tier model.
- **Mechanical rotation:** at `>= 150` minutes, `>= 800` items, `>= 30` runs, or `~200K` tokens, commit cleanly, write a `<= 40`-line `_handoff/HANDOFF.md`, and `t3_thread_launch` a successor with an explicit `modelSelection` before the coordinator degrades.
- **Host-level check:** `node scripts/agent/overwatch.mjs wakeup --repo . --json` folds disk, git, audit, inbox, T3, and daemon state into one command when T3 MCP is not the active cockpit.

## 7. Verify

1. Each scout's worktree must show an empty `git status --porcelain` before its findings count; discard findings from a scout that wrote files.
2. The verifier reads the final diff, requirement rows, and test output with `edit: deny`, then records pass/fail per requirement and residual risk. Routine lanes use the standard verifier tier; milestone and release audits escalate that verifier to a high-reasoning model, and the verifier is never the implementer.
3. The verifier applies the Zero-Silent-Block audit: any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker still present in the requirements, `TODO.md`, or `_handoff/HANDOFF.md` is a `BLOCK` with `file:line` evidence - never a pass.
4. Run the repository gates: `npm test`, `npm run audit:docs`, `node harness/tools/privacy-scan.mjs --repo .`, and `npm run pack:check` (`npm run release:check` for a release).
5. Confirm `wakeup --json` `sessionHealth.rotationDue` was honoured for the mechanical cutoffs (`>= 150` minutes / `>= 800` items / `>= 30` runs), that `~200K` active token pressure was checked via harness context usage before forced compaction, and that no lane was left silent past the `25 min` watchdog window.
6. Merge only verified lanes, in the recorded order. A feature-completion or turn-end phase may add audit/verification lanes but does not authorize unverified merges.
7. Apply the verifier anti-drift gates: Target-Host Runtime & Capability Proof (when hosts/accelerators/capabilities are declared: every declared host on target without silent local or degraded fallback, `runtimeProof.hosts`, linked required runtime capabilities, non-zero utilization when accelerator required, fail closed on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw inputs/artifacts/logs inspection, and First-Run Cold-Start Launchability (real end-to-end startup and execution appropriate to the project type: CLI, library, service, UI, or app; fresh rendered UI/output artifacts when UI/visual output exists). Before settling or archiving any coordinator or lane, confirm the successor is `running` via `t3_thread_list` (`session-record --successor-running true`, `SUCCESSOR_NOT_RUNNING`); escalate a same `VIOLATION` across 2 consecutive turns (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; quota-lock via `models --lock-tier`/`--provider-override`/`--unlock` keeping providers enabled; keep delta-only replies `<= 12-15` lines, use `Always allow` Turn 1, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot.

## 8. Teardown

- Merge or close every lane; delete merged branches.
- Remove merged worktrees with `git worktree remove <path>` after confirming the branch is merged. T3 threads do not delete the worktree automatically.
- Archive finished threads (`t3_thread_organize` with `archive`) and clear stale queue entries.
- Pause or delete the scheduled task (`schedule_task` with `enabled: false`, or `delete_scheduled_task`) when the milestone ends.
- Set `swarmEnabled: false` when the swarm work is done; the base remains active.
- Update `_handoff/HANDOFF.md` with the final roster, verification evidence, residual gaps, and the next action.

## 9. Rollback

If the run goes wrong, stop new lanes first: set `swarmEnabled: false`, pause the scheduled task, interrupt active threads, and preserve their commits on the existing branches. Do not delete a worktree with uncommitted changes; commit or export the work first. If a provider violates its ToS or the plan routes outside the matrix, fail closed, reroute to an allowed provider, and record the incident.

## Evidence Checklist

- [ ] Config validates with demand-driven bounds (`null` unless an explicit cap is intended).
- [ ] Pressure reading came from `t3_environment_read`, and the phase matches the work.
- [ ] Planner roster has one coordinator, unique implementer worktrees, read-only scouts, and a verifier.
- [ ] Every automated lane uses an allowed provider; Antigravity is absent from batch roles.
- [ ] Base branch was clean before launch; no uncommitted edits were expected in a worktree.
- [ ] Scout worktrees are clean after their runs.
- [ ] Verifier verdict and repository gates are recorded in `_handoff/HANDOFF.md`.
- [ ] Threads, queues, schedules, and worktrees are cleaned up or explicitly handed off.
- [ ] `_handoff/HANDOFF.md` and (when project uses Drive/rclone) the raw `.md` Drive `INDEX.md` stay a strict `<=1-page pointer map` (current identity, active branch/HEAD, active session topology, links only; never per-turn/per-release narrative logs) with a mandatory dedicated `docs/` folder, raw `.md`-only agent docs (no native Google Docs/`.doc`/`.docx`), and a clean read-only `drive-code-sync.mjs --audit-workspace --strict` (`rclone lsjson` only); run records live in small single-purpose docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/`, and `audit.maxLivingDocBytes` / `audit.livingDocs` flag bloat.
