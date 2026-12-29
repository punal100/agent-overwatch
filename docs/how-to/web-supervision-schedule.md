# Schedule Generic Web Supervision Wakeups

Set up a recurring Web AI supervision schedule that keeps the standing `Skills` loaded, spends one bounded call per wakeup, and survives session rotation under the Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`, continuous always-ON with no fixed time-window expiry unless the operator adds one). Prefer the semantic [`supervisor-workflows`](../../orchestrator/skills/supervisor-workflows/SKILL.md) playbooks (hourly-wakeup / unattended-wakeup / init-t3-supervisor); the generated prompt below remains the fallback for runtimes without skill loading. Use this guide when a local coding session runs under continuous supervision and a Web AI (Gemini Web, Claude Web, ChatGPT Web) must supervise it.

Hyper-focused wave prompts are the failure mode this guide removes: they describe one wave in detail, drop the standing skills, and silently stop supervising once that wave ends. The generated prompt is skill-anchored and re-derives every wave from live evidence instead.

## 1. Generate the Canonical Prompt

Run the generator in the target repository:

```bash
node scripts/agent/overwatch.mjs prompt --kind web-schedule --repo .
node scripts/agent/overwatch.mjs prompt --kind web-schedule --repo . --json
```

- Use the plain output as the scheduled prompt body; use `--json` when a script needs `{ kind, version, privacyClean, prompt }` (plus `briefPath`, `pointerChars`, and `fullPromptChars` when `--brief-out` is used).
- Do not edit the prompt per wave. Replace only the real placeholders (`<project-id>` and `<provider>/<model>#<variant>`) and keep live ids in untracked state.
- The emitted prompt names all five standing skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`), enforces the single-project scope lock, treats `DRIVE_CODE_MIDWAVE_LAG` as advisory, and encodes the current routing/cadence (`cron` tier, event-driven `delegate_task`, `1x/hour` Web cadence with delta-only `<= 12` lines, brand-new chat rotation), so a later wakeup cannot quietly lose them. The full reference copy lives in [`../../orchestrator/workflows/scheduled-wakeup.md`](../../orchestrator/workflows/scheduled-wakeup.md).

## 2. Choose the Host and Cadence

1. **Gemini Web:** create a recurring 1-hour (minimum interval), never-expiring schedule. Gemini Web cannot self-chain from inside a scheduled run.
2. **Other Web AI hosts:** run at most `1x hourly max` (never 4x staggered slots that collide within 1-6 minutes), and stop chaining once the milestone finishes or blocks.
3. **T3 Code cockpit:** arm the Always-ON 15m Single T3-Side Supervisor on its own root-bound `projectId`-pinned thread at the **15-minute (`everyMs: 900000`) default** with `/goal` wakeup and `bindToCurrentThread: true` + `freshSession: true` supervisor-only (distinct from Gemini Web's 1-hour floor) instead of the orchestrator; follow [`t3-self-rotation-and-cron.md`](t3-self-rotation-and-cron.md) and the `init-t3-supervisor` reference.
4. **Cadence ceiling and thread rotation (agent-harness gate):** run scheduled Web supervision at most `1x hourly max` (never 4x staggered slots that collide within 1-6 minutes), using `1x/hour` Web cadence beside the Always-ON 15m Single T3-Side Supervisor (reserve sub-hourly 15-minute cycles for that root-bound `projectId`-pinned supervisor with `everyMs: 900000`, `/goal` wakeup, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, `1 wakeup = 1 turn`, `ALL_MILESTONES_VERIFIED_IDLE`), and emit delta-only wakeups (`<= 12` lines when healthy). Rotate the Web supervision thread every 12-15 wakeups via `web-handoff` (`node scripts/agent/overwatch.mjs prompt --kind web-handoff`) and open a brand-new chat for every handoff (use a fresh chat instead of pasting a cold-start handoff into an existing long chat) so the standing prompt never ossifies into template inertia; record the successor thread id and handoff pointer in `_handoff/HANDOFF.md`.

## 3. Paste the Prompt Into the Schedule

1. Open the platform's scheduled-task or recurring-prompt surface.
2. Paste the generated prompt verbatim, replacing `<project-id>` and `<provider>/<model>#<variant>` with your project and model values.
3. Confirm line 1 is `# Web Supervision Schedule (generic project)` and line 3 opens with `Web Supervisor <project-id> (scheduled/fast tier)` while invoking `supervisor-workflows` (`hourly-wakeup`/`supervision-check`) plus all five standing skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`), the single-project scope lock, and the `DRIVE_CODE_MIDWAVE_LAG` advisory; if it does not, regenerate instead of editing.
4. Save the schedule and record its id plus cadence in `_handoff/HANDOFF.md`.

## 4. Verify the First Two Wakeups

- **First wakeup:** confirm it read `operator-words.md`, `GOAL.md`, `TODO.md`, and `HANDOFF.md` before acting, then made exactly one control-plane call.
- **Second wakeup:** confirm it still names all five standing skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`), enforces the single-project scope lock, treats `DRIVE_CODE_MIDWAVE_LAG` as advisory, and carries the `cron` tier, event-driven `delegate_task`, `1x/hour` cadence, and synced `overwatch-*` role skills. A wakeup that skips one is defective - stop the schedule and re-arm with the generated prompt, and confirm healthy ticks stay delta-only (`<= 12` lines).
- **Drive receipt classification:** confirm `DRIVE_CODE_MIDWAVE_LAG` is treated as an advisory for clean receipts whose `head` trails local `HEAD`, while `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE` are surfaced as stale-receipt warnings that require a single-flight refresh.
- **Forced 5-field checklist (agent-harness gate):** confirm every wakeup, especially on `scheduled/fast tier` models, emits all five fields non-empty: `QUEUE_CLEANUP` (before `settle`/archiving/rotating inspect `t3_queue` entries with message + `targetRunId` and classify handled-callback/stale/duplicate vs live/unhandled work; safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or live/unhandled/mid-flight work, promote still-needed follow-ups, and clear `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`; surface `STALE_QUEUE_CALLBACKS` / `queuedStaleCount`), `DRIVE_RECEIPT` (live `code/_DRIVE_SYNC_RECEIPT.json` SHA verified against local `HEAD`, not just `INDEX.md`; `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`, with `DRIVE_CODE_MIDWAVE_LAG` advisory), `ORCHESTRATOR_GATE` (single-plane telemetry, rotation cutoffs including `SESSION_COMPACTED` early auto-compaction, healthy Always-ON 15m Single T3-Side Supervisor on its own root-bound thread, `NEVER` bind `freshSession: true` on the Main Orchestrator), `STALL_&_PARALLEL` (`2-4` lanes, explicit `modelSelection`, `25 min` stall watchdog, Split-by-Audit-Type verifier routing, Anti-Substitution), and `EXTERNAL_SEARCH` (one cited query and source, hourly cadence, stale `>= 90m`) or `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged since the prior tick. A missing field is a failed wakeup.
- **Default steering & safe queue hygiene (agent-harness gate):** steer the active T3 Code main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and safely cancel ONLY verified handled-callback/stale/duplicate callbacks (target run already settled/completed or callback already processed), never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- **Dispatch safety:** confirm any dispatched harness job returned a `job_id` and log path instead of a blocking wait.
- **Research cadence:** confirm a blocker older than `>= 90` minutes (`researchStale`) received one bounded research action with a cited finding.
- **Gate report:** confirm the wakeup reported `sessionHealth` (including `compacted` and `queuedStaleCount`) and `requirementBlockAudit` rather than a free-form "looks good".
- **Rotation counter:** confirm the supervision thread rotates every 12-15 wakeups via `web-handoff` in a brand-new chat, the new thread id is recorded, and the schedule uses at most `1x hourly max` cadence (at `1x/hour` beside the Always-ON 15m Single T3-Side Supervisor) with no 4x staggered slots.

## 5. Keep the Invariants Visible

- Rotation cutoffs (`>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or early `SESSION_COMPACTED` auto-compaction) belong in the scheduled prompt, not only in the handoff.
- The `2-4` parallel worktree floor with `<= 1` writer per worktree, the `25 min` stall watchdog, explicit `modelSelection` on every launch, strict Thin-Coordinator delegation (no solo-coding), Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before bulk-to-high-reasoning failover; never write unverified transient outages to `_handoff/HANDOFF.md`), and the independent read-only adversarial verifier (`edit: deny`, applying Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check) are part of the prompt contract.
- **Anti-drift & approval-friction guards:** confirm successor `running` via `t3_thread_list` + `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING`) before settle/rotation, escalate the same `VIOLATION` across 2 consecutive turns (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker, quota-lock via `models --lock-tier`/`--provider-override`/`--unlock` keeping providers enabled, keep delta-only replies `<= 12-15` lines, use `Always allow` Turn 2 (first active MCP turn), and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot; when target hosts/accelerators/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts` proof), inspect raw inputs/artifacts/logs (Never-Blame-Input), and prove cold-start launchability (real end-to-end startup/execution appropriate to the project type; fresh rendered UI/output when UI/visual output exists) before sign-off.
- Any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker keeps completion blocked; the wakeup must surface it instead of reporting `DONE`.

## 6. Stop Cleanly

1. When the milestone finishes or a human blocker is reached, pause or delete the schedule.
2. Surface the blocker in the final wakeup reply; the 2-tool Remote MCP profile (`run_command`, `write_file`; `read_image` disabled) has no separate notification tool.
3. Record the final gate status, the successor handoff pointer, and the next action in `_handoff/HANDOFF.md`. Keep `HANDOFF.md` and (when project uses Drive/rclone) the raw `.md` Drive `INDEX.md` a strict `<=1-page pointer map` (never per-turn/per-release narrative logs) with a mandatory dedicated `docs/` folder, no native Google Docs/`.doc`/`.docx` agent-consumed text docs, no same-stem split formats, no `> 50 KB` monoliths or `> 25`-file research catch-alls, and confirm the read-only `drive-code-sync.mjs --audit-workspace --strict` (`rclone lsjson` only) is clean; route growing history into small single-purpose docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/`; `audit.maxLivingDocBytes` / `audit.livingDocs` flag over-limit docs.

## Related Guides

- [Set Up the Always-ON Single T3-Side Supervisor and Mechanical Self-Rotation](t3-self-rotation-and-cron.md)
- [Supervise Local Coding Harnesses from a Web AI](supervise-from-web-ai.md)
- [Rotate Sessions Safely Without Losing Context or Violating ToS](rotate-sessions-safely.md)
- [Operator Prompting Guide (Formula, Scorecard, and Library)](operator-prompting-guide.md)
- [Use Lean Web AI Supervisor Prompts](web-supervisor-prompts.md)
- [Why Dedicated Supervisor Threads and Mechanical Rotation Exist](../explanation/why-dedicated-cron-and-rotation.md)
- [CLI Tools & Exit Codes Reference](../reference/cli-tools.md)
