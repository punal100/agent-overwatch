# Supervision, Scheduling & Mechanical Rotation

Owned by `pc-dev-workspace`. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) on every scheduled wakeup.

## Scheduling Watchdogs (Platform-Aware)

Gemini Web does not allow self-chaining schedules: only a single one-time schedule or a **never-expiring recurring schedule with a 1-hour minimum interval** is supported. Default to a recurring 1-hour never-expiring schedule on Gemini Web, and never assume host-specific task limits on Claude Web or ChatGPT Web.

- **Platform best practice:** 1-hour minimum for Web AI schedules; 20-minute (`everyMs: 1200000`) for the Dedicated T3 Cron Supervisor on its own thread.
- **Notification:** the Web AI UI notifies the operator on completion or scheduling; no separate notification tool exists in the minimal profile. Never rely on a T3 thread finishing silently.
- **Cadence ceiling:** run scheduled Web supervision at most `1x hourly max` (never 4x staggered slots that collide within minutes). Rotate the supervision thread every 12-15 wakeups via `web-handoff`.
- **Dedicated T3 Cron Supervisor:** it rediscovers the live orchestrator through `t3_thread_list` and `Active Sessions & Harness Topology` in `_handoff/HANDOFF.md`. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator.

## Research Cadence & Verifier Stack

| Trigger | Required action |
| --- | --- |
| Hardest blocker `>= 90` minutes old (`researchStale`) | Spend one bounded research action per wakeup on primary docs, papers, forums, or Context7 and record the cited finding. |
| Cutoffs `>= 150` minutes / `>= 800` items / `>= 30` runs / `~200K` tokens / `SESSION_COMPACTED` | Hard stop, clean commit, `<= 40`-line `_handoff/HANDOFF.md`, launch successor with explicit `modelSelection`, settle predecessor. |
| Lane silent for `25 min` | Read it, steer once, relaunch from the last clean commit if the next `25 min` are also silent. |
| Independent verifier gate | Read-only adversarial verifier (`edit: deny`) applies Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, and the Anti-Substitution Fidelity Gate. |
| Provider blip | Verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`. |

## Tight Live Supervision Loop (Zero-Polling)

- **Default mode:** Web AI is the scheduler and evidence reviewer; the local coding harness does the heavy lifting, while the active main session gets periodic steers and remains the single ongoing thread.
- **Dual-harness pairing & operator override:** pair OpenCode with Antigravity for planning, research, audit, and cross-check; enforce single-writer safety on shared trees or isolated `git worktree` checkouts, and let the operator override to `single-harness` or `dual-harness`.
- **Main Coordinator Session hierarchy:** keep one authoritative `Main Coordinator Session` per project, tracking active sessions/roles/harnesses/worktrees in `_handoff/HANDOFF.md` under `Active Sessions & Harness Topology` and owning integration order. Each session still runs its own `subagent swarm`: `2-4` parallel read-only explorer/verifier subagents plus `<= 1` scoped writer per worktree (never let one session's swarm edit another's tree).
- **Silent watchdog model:** use platform-native scheduled tasks (or the `_handoff/inbox/` fallback) as the reactive watchdog; never busy-loop in chat. Each tick spends exactly one control-plane call as defined in `references/mcp-profile-and-hygiene.md` (linked from `SKILL.md`).
- **Close the loop on wakeup:** verify live state, compare with prior handoff, surface blockers, then spend at most one bounded steering action. Never spawn colliding sessions and never re-arm a schedule bound to the working thread.
- **Steering default:** steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); use `queue`/`restart` only when intentionally queueing or restarting, and never `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- **Queue hygiene before `settle`:** inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate vs live/unhandled work; safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or live/mid-flight work; promote still-needed follow-ups to the live successor; keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry; clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.

## Operator Words Capture

- Record the initial operator prompt AND every substantive in-between follow-up, correction, `/btw` note, and refinement verbatim via `node scripts/agent/record-prompt.mjs --kind operator` into `docs/reference/requirements/operator-words.md`; commit as `docs(requirements): record P<NN> verbatim operator directive` before code edits (or as the turn/milestone's first commit).
- Keep that file strictly human-only (`15 KiB` ceiling): no AI `/goal` walls or supervisor packets. When the active file nears the cap, move older completed/superseded entries verbatim into `operator-words-archive/` shards; never trim, summarize, or delete operator wording. If `operator-words.md` is missing, stop and scaffold it before any work.
- The newest operator-words entry outranks code, comments, and older docs; flag conflicts directly as `VIOLATION`.

## Anti-Context-Rot Mechanical Rotation

Rotate before the model's context rots; hard mechanical anchors are authoritative:

- A focused goal or milestone batch (`3-5` focused commits) completes cleanly;
- Session age `>= 150` minutes (or platform-native clock);
- Context items `>= 800`;
- Supervisor runs/wakeups `>= 30`;
- Active main-session context approaches `~200K` tokens (before forced lossy compaction) or `SESSION_COMPACTED` already occurred.

`overwatch.mjs wakeup --repo . --json` reports `sessionHealth.rotationDue` reasons for age, items, runs, and `compaction`; `session-record` merges `startedAt`/`ageMin`, `itemCount`, `runCount`, workers, research/rotation timestamps, `--compacted <true|false>`, and `--queued-stale <n>` into `.cache/overwatch-session.json`. `rotationDue: true` blocks new dispatch until a successor is live.

Write a compact `<= 40`-line `_handoff/HANDOFF.md` (`HEAD` SHA, clean `git status`, landed commits/decisions, open metrics, exact next task and verification commands), then rotate in cockpit order:

1. **T3 cockpit:** `t3_thread_launch` successor whose message points at `_handoff/HANDOFF.md` with explicit `modelSelection` from `orchestrator_capabilities`; use a fresh `workspaceStrategy` worktree when the tree is shared. Record the new thread id before archiving the predecessor (`t3_thread_organize`/`archive`).
2. **Direct harness CLI:** start the harness's own fresh session (`opencode-ctl.mjs spawn`, host-local `t3-ctl.mjs launch`, or the harness-native command).
3. **Antigravity:** in-session `conversations` self-rotation only (see `../../antigravity-agent/SKILL.md`).

Never rotate over uncommitted work, never wait for auto-compaction to decide, and never hunt or kill PIDs as the rotation mechanism. Every successor re-declares its own per-session `/goal`.

- **Split-by-Audit-Type routing:** mechanical per-slice build/test verifiers stay on the `bulk tier` (escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier); all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits MUST run on an independent **Read-Only high-reasoning tier auditor**.
- **Expanded hard `VIOLATION` list & stop conditions:**

Flag each of these directly as `VIOLATION` or a failed gate, never rationalize them away:

- `> 20m` Dedicated T3 Cron Supervisor intervals (for example a `1h` `everyMs` setting; the T3 default and ceiling is `20 minutes` / `everyMs: 1200000`).
- visual/UI audits, doc-alignment/Diataxis audits, or milestone/release code audits routed to the bulk tier.
- missing explicit `modelSelection` on bulk workers, and skipped mandatory external research (`RESEARCH_NEEDED:` ignored, or parametric-memory fallback instead of citations).
- `>= 25m` stalled threads left unread, unsteered, or unrelaunched.
- stale Drive `INDEX` or stale `code/`, empty `snapshots/` after major milestones, dirty or unreceipted Drive syncs, unreceipted uploads, and bundles missing atomic `_COMPLETE.json` markers or immutable milestone `snapshots/` verification.

## Payload & Compaction Caps

- Stage detailed worker/verifier specs in gitignored `.cache/briefs/<lane>.md` and send only a `<= 500`-char pointer. Keep every `t3_thread_launch`/`t3_thread_send`/`delegate_task`/`schedule_task` message `< 1,500` chars and every `/goal` objective `< 4,000` chars.
- Emit at most `1-2` T3 MCP calls per planner step. Verified failure mode: Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails on `5,000-11,000`-char args (`400 INVALID_ARGUMENT`) and becomes sticky after auto-compaction on batched calls (`pingdotgg/t3code#51506`, `#53720`). Rotate before auto-compaction; never bare-retry a batched `400` turn.
- `agent-harness` gates: `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, and `wakeup --strict` all run before dispatch or rotation.
