# Why Dedicated Supervisor Threads and Mechanical Rotation Exist

Supervised autonomy degrades through compounding failures rather than one dramatic break. Three of them account for most of the silent quality loss in a long-running project: the thread that holds the live plan gets overwritten by its own schedule, the working session's context rots past the point where its judgments can be trusted, and the supervision schedule survives the rotation that was supposed to replace it. Each failure is individually survivable; together they produce a supervisor that reports progress while nothing is actually supervised.

## Thread Hijack and the Idle Trap

The first failure starts with a scheduling convenience. The never-safe pattern is a recurring task created with `bindToCurrentThread: true` and `freshSession: true`: it is attached to the very thread that is executing the milestone, and every tick replaces that thread's provider session with a blank one. The visible conversation still looks continuous, which is precisely why the damage is easy to miss: the accumulated plan, the rejected approaches, and the operator's in-between corrections are gone, while the schedule keeps counting ticks as if the work were intact. The orchestrator then spends its next turns reconstructing context that already existed, and the milestone appears to move while it actually regresses.

The Idle Trap is the same mechanism observed from the other side. Because each wakeup arrives as a fresh session inside the working thread, the orchestrator cannot distinguish "a supervised checkpoint" from "start over and look busy". Long-running work is parked behind a wakeup that has no memory of it, and the idle period is filled with re-orientation rather than verified progress. The failure is structural, not a matter of model quality: any schedule that writes into the thread it is supposed to observe will eventually overwrite the observation target.

## Zombie Threads and Context Rot

The second failure is slower and better documented. A session that keeps reading files, build logs, and diffs accumulates attention debt long before it reaches a hard token limit. Past a few hundred thousand tokens, the model summarizes a summary, earlier requirements fall out of view, and ruled-out dead ends get rediscovered as fresh ideas. The session keeps answering confidently, which makes the rot invisible to anyone reading only its conclusions.

This is why a proactive cutoff beats reactive compaction. Compaction is lossy by design and fires after the point where judgment has already degraded; a rotation at a clean commit boundary hands a curated handoff to a successor that has never seen the noise. The difference matters most for the requirements that are easy to drop: verbatim operator words, fidelity constraints, and the reasons a previous approach failed. A rotated session reads those deliberately; a compacted session inherits a paraphrase of them.

## Orphaned Schedules

The third failure is an ownership bug. When the orchestrator rotates, any schedule bound to it keeps pointing at a thread that no longer works. The cron still fires, still reports, and still looks healthy, but its wakes land in an archived thread while the real successor runs unsupervised. Nothing errors, so the operator sees a schedule that exists and concludes that supervision is active.

One root-bound Always-ON 15m Single T3-Side Supervisor thread fixes the ownership model rather than the symptom. The supervisor owns the 15-minute schedule (`everyMs: 900000`) and `/goal` wakeup; the orchestrator owns the work. Because the supervisor rediscovers the single active Main Orchestrator each tick with pinned `projectId` from the project's thread list and the recorded session topology, rotation becomes a routine event instead of a schedule-breaking one. When the cron itself ages out, the schedule is explicitly deleted and recreated on its successor, so no wake can silently address a retired thread.

## Why Mechanical Cutoffs Beat Judgment

Thresholds expressed as intentions ("rotate when the session feels long") lose to thresholds expressed as numbers, because the session doing the judging is the component most affected by the degradation. A mechanical cutoff - elapsed minutes, context items processed, supervisor runs completed, or approximate tokens - removes the decision from the tired participant and makes it auditable after the fact. The point is not that the specific numbers are magical; it is that they are unconditional, visible in telemetry, and identical for every session.

Mechanical rotation also makes the handoff contract enforceable. If rotation can happen at any moment, the compact handoff must always be current enough to resume from, and commits must always be at a clean boundary. That pressure improves the session's discipline well before the cutoff arrives.

## Why Independent Adversarial Verification Is the Last Line

Mechanical rotation controls how much degraded context a session can accumulate; it does not control whether the session's conclusions were ever true. A self-graded summary is the weakest possible evidence, because the same context that produced the work also produces the judgment about the work. An independent read-only verifier that re-runs the gates, inspects the diff for vacuous tests, and is explicitly barred from editing files breaks that loop. Escalating that verifier to a high-reasoning model for milestone and release audits raises the cost of a false pass exactly where a false pass is most expensive.

The adversarial posture matters more than the tier. A verifier that accepts quoted test output, or that treats a `PARTIAL` marker as a pass, reproduces the original failure with extra ceremony. Silent-block detection is therefore part of verification rather than an adjacent nicety: any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker that survives into a completion claim is evidence that the reported state and the actual state have diverged.

## Payload Size, Compaction, and Sticky Failure

Tool-call failures are not distributed evenly across a session; they concentrate around large payloads and freshly compacted contexts. The observed Antigravity `>= 1.5.26` behavior is a case in point: lazy `call_mcp_tool` invocations fail mid-stream with `400 INVALID_ARGUMENT` on argument payloads in the `5,000-11,000`-character range, while failures under `5,000` characters are absent in the sampled runs. A planner that inlines a full specification into a launch is therefore increasing its own failure probability in exchange for a small amount of convenience.

The second half of the pattern is stickiness. After auto-compaction, the same batched call shape fails at a materially higher rate (~`6%` on batched `t3-code` calls versus none on never-compacted threads, per upstream `pingdotgg/t3code#51506` and `#53720`), which means a retry loop does not merely repeat a transient error - it operates inside a degraded regime. Bare retries burn turns and often reproduce the failure; advancing with exactly one non-batched call, or rotating into a fresh session, changes the regime instead of repeating it.

File-backed briefs are the structural fix rather than a size-only patch. When the detailed specification lives in `.cache/briefs/<lane>.md` and the launch carries a short pointer, payload size stops scaling with specification quality, and the planner can keep every message under the mechanical caps (`< 1,500` characters per launch, with a `<= 500`-character `/goal` pointer) without losing detail. The caps are only credible because the pointer makes the detail retrievable on disk, and the same reasoning explains why `/goal` objectives must stay under `4,000` characters for OpenCode.

## Early Compaction, Stale Queues, and Scheduled-Tier Template Inertia

Early auto-compaction is a lagging symptom that deserves a leading response. By the time a session reports `SESSION_COMPACTED`, the lossy self-summary has already replaced curated context, so waiting for the wall-clock, item, or run cutoffs to expire means supervising a degraded thread. Treating `compacted: true` as an unconditional trigger for immediate rotation, recording it through `session-record --compacted true`, and letting `wakeup --strict` fail closed while compacted converts an easily ignored warning into a mechanical stop. The cutoff is not a judgment about whether the session "probably still remembers"; it is an acknowledgment that the original context is already gone.

Stale `t3_queue` callbacks represent a different kind of deferred state: messages queued for a thread that is settling or rotating. If those callbacks are left in place, they fire into a retired session or arrive after the work they referenced has moved to a successor. Counting them as `queuedStaleCount` and surfacing `STALE_QUEUE_CALLBACKS` makes the queue part of the health signal rather than an invisible side channel, and draining stale callbacks before `settle` turns rotation into a clean ownership boundary. The queue is small in size but disproportionately damaging, because a stale callback can resurrect a decision the successor has already replaced.

Scheduled-tier template inertia explains why a recurring wakeup degrades even when every individual run looks superficially compliant. A model running on a `scheduled/fast tier` tends to compress a long instruction set into a short prose habit, skipping fields that are not mechanically enumerated. Forcing a five-field structured output (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH` with `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged) moves supervision from vague compliance to auditable sections. Running at most `1x hourly max` avoids four staggered slots that collide within minutes, and rotating the Web supervision thread every 12-15 wakeups through `web-handoff` resets the accumulated conversational shortcuts that otherwise reduce a detailed checklist to ritual repetition.

Provider-Blip Hysteresis protects routing decisions from transient noise. A single timeout or provider error is weak evidence about a tier's health, so the supervisor verifies `orchestrator_capabilities` and spends one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`, and it never writes an unverified outage claim into `_handoff/HANDOFF.md`. The pause between symptom and reroute is deliberate: it keeps escalation proportional to evidence instead of abandoning a working tier after one blip.

## Successor Confirmation, Violation Escalation, and Approval Friction

A rotation is only complete when the successor is actually `running`. Confirm status via `t3_thread_list` and record `session-record --successor-running true` before settling or archiving the predecessor; skipping this leaves a 0-active-session gap that `SUCCESSOR_NOT_RUNNING` surfaces (critical under `wakeup --strict`). When the same `VIOLATION` repeats across 2 consecutive turns, record `session-record --violation <code>`; `violationStreak >= 2` raises `VIOLATION_ESCALATION_REQUIRED` and a bounded cleanup worker owns the fix instead of endless re-reporting. Keep healthy supervision replies delta-only at `<= 12-15` lines, use `Always allow` on Turn 2 (first active MCP turn in a fresh Web chat), and cap handoffs at `<= 20` lines: verbose updates coupled with repeated permission prompts cause `100+`-click approval churn and accelerate early chat context rot. For provider quota exhaustion, quota-lock cleanly with `overwatch.mjs models --repo . --lock-tier <tier>` / `--provider-override <spec>` / `--unlock` (keeping providers enabled).

## The Compounding Effect

None of these failures is dramatic on its own. A hijacked thread recovers with extra work; one rotted session produces one weak milestone; one orphaned schedule costs a few unattended hours. What makes them dangerous is that they reinforce each other: rotation hides the hijack that caused the rot, the rot produces a handoff that omits the orphaned schedule, and the orphaned schedule means the next wakeup never notices. By the time a human looks closely, the visible artifacts - commits, reports, a live schedule - all suggest a functioning system.

The architectural response is deliberately boring: separate the schedule from the work, replace judgment with unconditionally applied cutoffs, and require an independent skeptic before anything is called done. That combination does not make supervision autonomous in the sense of removing the operator; it makes the supervised system honest about its own state, which is the only property that lets a human intervene at the right moment.

## See Also

- [Rotate Sessions Safely Without Losing Context or Violating ToS](../how-to/rotate-sessions-safely.md)
- [Set Up the Always-ON Single T3-Side Supervisor and Mechanical Self-Rotation](../how-to/t3-self-rotation-and-cron.md)
- [Context Engineering, Thin Coordinators & Why Pre-Compaction Rotation Beats `/compact`](context-engineering.md)
- [Multi-Project Compute Policy & Anti-Substitution Fidelity Gate](multi-project-compute-policy.md)
