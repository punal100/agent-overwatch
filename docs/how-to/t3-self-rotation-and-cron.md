# Set Up a Dedicated T3 Cron Supervisor and Mechanical Self-Rotation

Run T3 Code supervision from its own cron thread and rotate the orchestrator on hard cutoffs. Use this guide when a T3 Code project needs recurring wakeups that survive rotation, instead of a schedule bound to the thread that is doing the work.

The two procedures belong together: a schedule bound to the orchestrator dies or hijacks the thread during rotation, and a rotation that leaves the schedule behind produces orphaned wakes. Set the cron first, then the rotation rules.

## 1. Launch the Dedicated Cron Supervisor Thread

1. Call `orchestrator_capabilities` and pick a durable supervisor model from the live catalog.
2. Launch it with `t3_thread_launch`, passing `projectId`, a scoped `title`, a self-contained `message` that says "cron supervisor: wake the live orchestrator, never edit code", an explicit `modelSelection`, and a reusable `clientRequestId`.
3. Confirm the thread started on the pinned model; a missing catalog entry means stop and report "catalog unavailable" rather than inventing one.
4. Record the cron thread id in `_handoff/HANDOFF.md`.

## 2. Create the Schedule on the Cron Thread

1. Generate the cron prompt:

   ```bash
   node scripts/agent/overwatch.mjs prompt --kind cron-supervisor --repo .
   ```

2. The Dedicated T3 Cron Supervisor is **OFF by default**; enable it only on explicit unattended/overnight opt-in (never auto-schedule it). When opted in, create the schedule on the cron thread with `schedule_task` and `{ type: "interval", everyMs: 1200000 }` (20-minute ceiling for a Dedicated T3 Cron Supervisor, distinct from Gemini Web's 1-hour recurring floor; the protocol minimum interval is `60000` ms).
3. Confirm the prompt instructs the run to call `t3_thread_list`, read `Active Sessions & Harness Topology` from `_handoff/HANDOFF.md`, resolve the live orchestrator, perform one bounded action, and stop.
4. Record the scheduled task id next to the cron thread id in the handoff.
5. Route routine 20-minute cron sweeps through the `cron` model tier: resolve it with `node scripts/agent/overwatch.mjs models --repo . --tier cron --json` (including local `.agent-harness.local.json` overrides), launch or relaunch with that explicit `modelSelection`, and run read-only cron sweeps from the repository root so worktree-relative paths and git locks stay truthful.
6. Track cron-thread workload counters with `node scripts/agent/overwatch.mjs session-record --repo . --cron-runs <n> --cron-items <n>` and rotate the cron thread at `>= 100` cron runs or `>= 1,500` cron items (`CRON_ROTATION_DUE` from `wakeup --json`, which fails `--strict` until rotated): commit clean, create the successor cron thread, move the schedule, and delete the old task.

## 3. Never Bind the Schedule to the Orchestrator

- Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator. It replaces the live working session with a blank one (Thread Hijack), parks real work behind an Idle Trap, and keeps firing at a settled thread after rotation.
- Keep the cron prompt generic and skill-anchored. A hand-written wave prompt drops the five standing skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) and stops supervising when the wave ends.
- **Default steering for active timer-loop thread(s) (agent-harness gate):** when steering the active orchestrator or any active timer-loop/scheduled thread, use `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- **Primary semantic routing:** load the [`supervisor-workflows`](../../orchestrator/skills/supervisor-workflows/SKILL.md) skill for the recurring wakeup playbooks and route session handoffs or 12-15 wakeup rollovers to [`web-session-handoff`](../../orchestrator/skills/web-session-handoff/SKILL.md). Keep `_handoff/HANDOFF.md` and (when project uses Drive/rclone) the raw `.md` Drive `INDEX.md` a strict `<=1-page pointer map` (never per-turn/per-release narrative logs) with a mandatory dedicated `docs/` folder, no native Google Docs/`.doc`/`.docx` text docs, no same-stem split formats, no `> 50 KB` monoliths or `> 25`-file research catch-alls, and run the read-only `drive-code-sync.mjs --audit-workspace --strict` (`rclone lsjson` only) before closeout; route history into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/` small docs instead of one monolithic doc (`audit.maxLivingDocBytes` / `audit.livingDocs` warn on bloat).
- Keep live thread ids and schedule ids in untracked state; never commit a real project, environment, or thread id.

## 4. Run the Mechanical Self-Rotation

1. Watch for any cutoff: `>= 150` minutes, `>= 800` context items, `>= 30` supervisor runs, `~200K` active tokens (monitored via harness context usage before forced compaction), or early auto-compaction (`SESSION_COMPACTED` from `session-record --compacted true`). Any one of them is a hard stop; `SESSION_COMPACTED` triggers immediate rotation even when age, items, and runs are below their cutoffs and fails `wakeup --strict`.
2. Refresh the telemetry record with `node scripts/agent/overwatch.mjs session-record --repo . --compacted <true|false> --queued-stale <n>` (merging `ageMin`/`itemCount`/`runCount`, `compacted`, `queuedStaleCount`, workers, research/rotation timestamps, and cron role into `.cache/overwatch-session.json`) and confirm `node scripts/agent/overwatch.mjs wakeup --repo . --json` reports `sessionHealth.rotationDue` with the reasons that fired for the mechanical age/items/runs cutoffs (plus `compaction` when compacted), `SESSION_COMPACTED`, `STALE_QUEUE_CALLBACKS`, and `drive.receipt` (`present`, `stale`, `reason`, `head`, `syncedAt`, `dirty` with `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE` when the live `code/_DRIVE_SYNC_RECEIPT.json` SHA disagrees with local `HEAD` or is aged).
3. Finish the current atomic write, commit cleanly, and exit `0` on `node scripts/agent/overwatch.mjs verify --repo .` plus `node scripts/agent/overwatch.mjs audit --repo .`.
4. Write a `<= 40`-line `_handoff/HANDOFF.md` covering `HEAD`, landed commits, open metrics, the exact next task, verification commands, the cron thread id, and the current `Active Sessions & Harness Topology`.
5. `t3_thread_launch` the successor with an explicit `modelSelection` and a message pointing at the handoff; use a fresh `workspaceStrategy` worktree when the tree is shared.
6. Before settling the predecessor with `t3_thread_organize`/`archive`, inspect `t3_queue` entries (message + `targetRunId`) and safely cancel ONLY verified handled-callback/stale/duplicate callbacks; never blind-cancel all queued entries or live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, and clear `--queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`. Then record the successor id in the handoff before dispatching any new work.

## 5. Prevent Orphaned Schedules After Rotation

- The cron rediscovers the successor on its next tick via `t3_thread_list` plus `Active Sessions & Harness Topology`; it never holds a guessed id.
- When the cron thread itself rotates, `delete_scheduled_task` the old task and create the replacement on the successor cron thread, then update the recorded ids.
- If a wakeup lands in a settled thread, stop the schedule, re-point it at the live orchestrator, and record the incident under the recovery playbook for missed rotation.
- Never rely on auto-compaction to force a rotation; it drops requirements and leaves the schedule untouched.

## 6. Verify the Loop

1. Trigger `run_scheduled_task_now` once and confirm it discovered the correct orchestrator.
2. Confirm the wakeup spent exactly one control-plane call, reported `Verified against:` plus `sessionHealth` and `requirementBlockAudit`, and emitted all 5 fields non-empty with delta-only output (`<= 12` lines when healthy) on the resolved `cron` tier.
3. Prefer event-driven `delegate_task` workers over disconnected top-level `t3_thread_launch` plus sleep timers; use `t3_thread_wait`/`notifyOnCompletion` callbacks instead of fixed-sleep polling.
4. Confirm the `25 min` stall watchdog is active on every concurrent lane and that a silent lane gets inspected, steered once via `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"` for active timer-loop thread(s); `queue`/`restart` only when intentionally queueing or restarting), then relaunched from its last clean commit.
5. Confirm the worktree budget held: `<= 3` disjoint vertical slices, `<= 1` writer per worktree, single-owner hotspot config files, dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, and clean `.cache/briefs/`. Skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge on green compiled/targeted tests, and run ONE task-first L3 milestone/release/UI pass (`edit: deny`) blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
6. Confirm every `delegate_task`, `t3_thread_launch`, and `schedule_task` in the run carried an explicit `modelSelection` resolved through `overwatch.mjs models --tier <tier>` (including `cron`), and that read-only cron sweeps ran from the repository root.

## 7. Enforce Payload & Compaction Caps

1. Stage each detailed worker/verifier brief in `.cache/briefs/<lane>.md` and generate it with `node scripts/agent/overwatch.mjs prompt --kind <role> --brief-out .cache/briefs/<lane>.md` (which writes the full brief and prints the pointer; optionally pass `--pointer`, which requires `--brief-out`).
2. Send only a `<= 500`-char `/goal` pointer, and keep every `t3_thread_launch`, `t3_thread_send`, `delegate_task`, and `schedule_task` message `< 1,500` chars.
3. T3 Code natively supports `/goal` on OpenCode, Codex, and Claude (mirroring OpenCode's native goal state into T3 Code's goal bar and keeping one run open across continuations with `/goal pause`, `/goal resume`, and `/goal clear`). Prefix `/goal <pointer>` (<=500-char pointer, `< 4,000` chars max: Objective, Target Files, Constraints, Evidence-Backed Completion Conditions) on T3/OpenCode launches; Antigravity rotations use `[/goal](slashCommand;goal) <Instructions>`. Never mark complete before verification exits `0`; emit at most `1-2` T3 MCP calls per planner step.
4. Rotate before auto-compaction. If a batched `400 INVALID_ARGUMENT` arrives (Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails on `5,000-11,000`-char args at ~`2%`, and turns ~`6%` sticky after auto-compaction on batched `t3-code` calls; upstream `pingdotgg/t3code#51506` and `#53720`), never bare-retry it - advance with exactly `1` single non-batched call or rotate cleanly.

## 8. Drain Stale Queue Callbacks & Verify the Drive Receipt

1. Run `node scripts/agent/overwatch.mjs wakeup --repo . --json` and read `sessionHealth.compacted`, `sessionHealth.queuedStaleCount`, `sessionHealth.warnings` (`SESSION_COMPACTED`, `STALE_QUEUE_CALLBACKS`), and `report.drive.receipt` (`DRIVE_CODE_STALE_HEAD`, `DRIVE_CODE_RECEIPT_STALE`, `DRIVE_CODE_DIRTY_SYNC`).
2. **Early compaction rotation:** `SESSION_COMPACTED` (from `session-record --repo . --compacted true`) is a critical finding that fails `wakeup --strict` and must trigger immediate rotation via `_handoff/HANDOFF.md` even when `ageMin < 150`, `itemCount < 800`, and `runCount < 30`; never continue a compacted thread.
3. **Safe handled-callback `t3_queue` cleanup before `settle`:** before settling or archiving any thread, call `t3_queue` to list/read queued entries (message + `targetRunId`) and classify each callback as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks aimed at a finishing or rotated thread; never blind-cancel all queued entries and never cancel a callback whose target run is live/unhandled or mid-flight; promote/forward still-needed follow-ups to the live successor. Keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry; only after a genuine queue drain, record `session-record --queued-stale 0` (`session-record --repo . --queued-stale 0`) with evidence in `_handoff/HANDOFF.md`; never call `settle` while `STALE_QUEUE_CALLBACKS` / `queuedStaleCount > 0` remains.
4. **`drive.receipt` check:** verify the live `code/_DRIVE_SYNC_RECEIPT.json` SHA (`head`) against local `git rev-parse HEAD`, not just the `INDEX.md` age; `DRIVE_CODE_MIDWAVE_LAG` stays advisory for clean receipts behind `HEAD` while `DRIVE_CODE_STALE_HEAD` and `DRIVE_CODE_RECEIPT_STALE` signal stale receipts, and a dirty receipt emits `DRIVE_CODE_DIRTY_SYNC`. Dispatch a one-way `drive-code-sync.mjs` refresh before dispatch or rotation when any warning fires, and run the read-only `drive-code-sync.mjs --audit-workspace --strict` before closeout.

## 9. Apply Provider-Blip Hysteresis

1. On a transient `bulk tier` provider error, timeout, or capability mismatch, run `orchestrator_capabilities` to confirm the pinned provider/model is still listed; never invent a provider/model or fall back to a hidden default.
2. Spend 1 clean retry on the same `bulk tier` lane with the verified `modelSelection` before any failover.
3. Only if that clean retry also fails, fail the lane over from the `bulk tier` to the `high-reasoning tier` with an explicit `modelSelection` and record the evidence.
4. Never write unverified transient outage claims into `_handoff/HANDOFF.md` and never reroute the whole fleet after a single provider blip.

## 10. Anti-Drift, Quota-Lock, and Approval-Friction Guards

1. Confirm the successor is `running` via `t3_thread_list` and record `session-record --successor-running true` before settling or archiving the predecessor (no 0-active-session gap; `SUCCESSOR_NOT_RUNNING` warns, critical under `--strict`).
2. Escalate the same `VIOLATION` across 2 consecutive turns with `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED` at `violationStreak >= 2`) to a bounded cleanup worker instead of re-reporting.
3. Quota-lock on provider exhaustion with `overwatch.mjs models --repo . --lock-tier <tier> [--provider-override <spec>] [--dry-run]` and `--unlock`, keeping providers enabled.
4. Keep delta-only replies `<= 12-15` lines, use `Always allow` on Turn 1, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot; when target hosts/accelerators/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts` proof), inspect raw inputs/artifacts/logs (Never-Blame-Input), and prove cold-start launchability (real end-to-end startup/execution appropriate to the project type; fresh rendered UI/output when UI/visual output exists) before milestone sign-off; when a build is broken, cancel queued runs and keep the next job pre-staged.

## Related Guides

- [Operator Prompting Guide (Formula, Scorecard, and Library)](operator-prompting-guide.md)
- [Schedule Generic Web Supervision Wakeups](web-supervision-schedule.md)
- [Rotate Sessions Safely Without Losing Context or Violating ToS](rotate-sessions-safely.md)
- [Drop-In Auto-Upgrade Prompts](upgrade-prompts.md)
- [Why Dedicated Cron Threads and Mechanical Rotation Exist](../explanation/why-dedicated-cron-and-rotation.md)
- [CLI Tools & Exit Codes Reference](../reference/cli-tools.md)
