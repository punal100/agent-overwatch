# Supervision, Scheduling & Mechanical Rotation

Owned by `pc-dev-workspace`. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) on every scheduled wakeup.

## Scheduling Watchdogs (Platform-Aware)

Gemini Web does not allow self-chaining schedules: only a single one-time schedule or a **never-expiring recurring schedule with a 1-hour minimum interval** is supported. Default to a recurring 1-hour never-expiring schedule on Gemini Web, and never assume host-specific task limits on Claude Web or ChatGPT Web.

- **Platform best practice:** 1-hour minimum for orchestrator schedules; 20-minute (`everyMs: 1200000`) for the Dedicated T3 Cron Supervisor on its own thread.
- **Notification:** the orchestrator UI notifies the operator on completion or scheduling; no separate notification tool exists in the minimal profile. Never rely on a T3 thread finishing silently.
- **Cadence ceiling:** run scheduled Web supervision at most `1x hourly max` (never 4x staggered slots that collide within minutes). Keep healthy/unchanged wakeups to compact delta-only output (`<= 12-15` lines), recommend `1x/hour` Web cadence while a 20m T3 Cron Supervisor is active instead of `4x` staggered slots every `15m`, and rotate the supervision thread every 12-15 wakeups via `web-handoff` into a brand-new session. Wakeups emit the forced 5-field checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH`; `NO_NEW_WAVE_DELTA` only when `HEAD` and lanes are unchanged).
- **Dedicated T3 Cron Supervisor:** it runs routine 20m sweeps (`everyMs: 1200000`) with the fifth `cron` tier resolved via `node scripts/agent/overwatch.mjs models --repo . --tier cron --json` (local `.agent-harness.local.json` overrides) while high-reasoning/`xhigh` stays for escalations, visual/UI, Diataxis, and release audits; it rediscovers the live orchestrator through `t3_thread_list(projectId=..., includeSubagents=true)` and `Active Sessions & Harness Topology` in `_handoff/HANDOFF.md`. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator.

## Research Cadence & Verifier Stack

| Trigger | Required action |
| --- | --- |
| Hardest blocker `>= 90` minutes old (`researchStale`) | Spend one bounded research action per wakeup on primary docs, papers, forums, or Context7 and record the cited finding. |
| Cutoffs `>= 150` minutes / `>= 800` items / `>= 30` runs / `~200K` tokens / `SESSION_COMPACTED` | Hard stop, clean commit, `<= 40`-line `_handoff/HANDOFF.md`, launch successor with explicit `modelSelection`, confirm successor `running` via `t3_thread_list` + `session-record --successor-running true`, settle predecessor (`SUCCESSOR_NOT_RUNNING` warns). |
| Lane silent for `25 min` | Read it, steer once, relaunch from the last clean commit if the next `25 min` are also silent. |
| Independent verifier gate | Read-only adversarial verifier (`edit: deny`) applies Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, and the Anti-Substitution Fidelity Gate. |
| Provider blip | Verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`. |

## Tight Live Supervision Loop (Zero-Polling)

- **Default mode:** the orchestrator is the scheduler and evidence reviewer; the local coding harness does the heavy lifting, while the active main session gets periodic steers and remains the single ongoing thread.
- **Dual-harness pairing & operator override:** pair OpenCode with Antigravity for planning, research, audit, and cross-check; enforce single-writer safety on shared trees or isolated `git worktree` checkouts, and let the operator override to `single-harness` or `dual-harness`.
- **Main Coordinator Session hierarchy:** keep one authoritative `Main Coordinator Session` per project, tracking active sessions/roles/harnesses/worktrees in `_handoff/HANDOFF.md` under `Active Sessions & Harness Topology` and owning integration order. Each session still runs its own `subagent swarm`: `2-4` parallel read-only explorer/verifier subagents plus `<= 1` scoped writer per worktree (never let one session's swarm edit another's tree).
- **Silent watchdog model:** use platform-native scheduled tasks (or the `_handoff/inbox/` fallback) as the reactive watchdog; never busy-loop in chat. Each tick spends exactly one control-plane call as defined in `references/mcp-profile-and-hygiene.md` (linked from `SKILL.md`).
- **Hard single-project scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query in a single-project chat, including short recovery messages (`"check again"`, `"they stopped"`). Use `allProjects=true` only when the operator explicitly requests a cross-project fleet view.
- **Event-driven `delegate_task`:** prefer in-thread `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) instead of disconnected top-level `t3_thread_launch` plus `sleep`/timer polling (`360s` timers). Keep one writer per worktree.
- **Close the loop on wakeup:** verify live state, compare with prior handoff, surface blockers, then spend at most one bounded steering action. Never spawn colliding sessions and never re-arm a schedule bound to the working thread.
- **Steering default:** steer the active main session or each active timer-loop thread via `t3_thread_send` `mode: "steer"` and safe `t3_queue` classification/drain per sole-owner `t3-code-agent` rules; keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` visible and clear via `session-record --queued-stale 0` only after evidence in `_handoff/HANDOFF.md`.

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

`overwatch.mjs wakeup --repo . --json` reports `sessionHealth.rotationDue` reasons for age, items, runs, and `compaction`; `session-record` merges `startedAt`/`ageMin`, `itemCount`, `runCount`, `--cron-runs <n>`, `--cron-items <n>`, workers, research/rotation timestamps, `--compacted <true|false>` (set `--compacted true` on `SESSION_COMPACTED`), and `--queued-stale <n>` into `.cache/overwatch-session.json`. `rotationDue: true` blocks new dispatch until a successor is live; also surface `STALE_QUEUE_CALLBACKS` / `queuedStaleCount`, `DRIVE_CODE_STALE_HEAD`, `DRIVE_CODE_RECEIPT_STALE`, and `CRON_ROTATION_DUE` at `>= 100` runs or `>= 1,500` items.

Write a compact `<= 40`-line `_handoff/HANDOFF.md` (`HEAD` SHA, clean `git status`, landed commits/decisions, open metrics, exact next task and verification commands), then rotate in cockpit order:

1. **T3 cockpit:** `t3_thread_launch` successor whose message points at `_handoff/HANDOFF.md` with explicit `modelSelection` from `orchestrator_capabilities`; use a fresh `workspaceStrategy` worktree when the tree is shared. Confirm the successor thread is `running` via `t3_thread_list` and record `session-record --successor-running true` before stopping, settling, or archiving the predecessor (`t3_thread_organize`/`archive`); avoid a 0-active-session gap.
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
- stale raw `.md` `INDEX.md`/`docs/` or stale `code/`, raw `.md` `INDEX.md` or mandatory `docs/` drift, empty `snapshots/` after major milestones, dirty or unreceipted Drive syncs, unreceipted uploads, and bundles missing atomic `_COMPLETE.json` markers or immutable milestone `snapshots/` verification.
- **Drive integrity wakeup gate:** verify raw `.md` `INDEX.md` + mandatory `docs/` via `drive-code-sync.mjs --audit-workspace`, clean-tree `_DRIVE_SYNC_RECEIPT.json` SHA vs `HEAD`, `DRIVE_CODE_MIDWAVE_LAG` advisory when clean `< 6h`, `DRIVE_CODE_STALE_HEAD` at `>= 6h`, and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`; resolve rclone config via `--config`/`RCLONE_CONFIG`/untracked `.agent-harness.local.json` `rcloneConfigPath` (never tracked `.agent-harness.json`), single-host `rclone --drive-stop-on-upload-limit` with 3-way error classification (`rateLimitExceeded`, `userRateLimitExceeded`, `invalid_grant`), read-only `rclone dedupe --dedupe-mode list`, and one designated sync host.
- **Session, skills and docs parity:** never bind `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator; keep `overwatch.mjs archive` for living-doc (`maxLivingDocBytes`, `livingDocs`) bloat, sync the five `overwatch-*` role skills via `agent-overwatch skills sync`, resolve `duplicate-skill-dirs`, keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, and raw `.md` `INDEX.md` as `<=1-page pointer map` docs with history under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/` instead of `narrative logs`, and run zero-interference upgrades per `docs/how-to/upgrade-prompts.md` (`chore/overwatch-v<ver>`, `overwatch.mjs verify --repo . --skip-hooks`).

## Anti-Drift Escalation, GPU Queue & Reply Caps

- **2-turn `VIOLATION` escalation & quota lock:** if the same `VIOLATION` repeats across 2 consecutive turns (for example `DRIVE_NON_MARKDOWN_DOC`, `CRON_ROTATION_DUE`, or stale `research/`), record `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED` at streak `>= 2`) and dispatch a bounded cleanup worker instead of re-reporting; quota-lock cleanly via `node scripts/agent/overwatch.mjs models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` without stray defaults while keeping providers enabled.
- **GPU queue hygiene:** on a broken binary, halt queued GPU runs immediately and keep the next GPU job pre-staged to avoid idle GPU waste.
- **Reply & approval hygiene:** enforce delta-only `<= 12-15`-line supervision replies, use `Always allow` on Turn 1, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot.

## Payload & Compaction Caps

- Stage detailed worker/verifier specs in gitignored `.cache/briefs/<lane>.md` and send only a `<= 500`-char pointer. Keep every `t3_thread_launch`/`t3_thread_send`/`delegate_task`/`schedule_task` message `< 1,500` chars and every `/goal` objective `< 4,000` chars.
- Emit at most `1-2` T3 MCP calls per planner step. Verified failure mode: Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails on `5,000-11,000`-char args (`400 INVALID_ARGUMENT`) and becomes sticky after auto-compaction on batched calls (`pingdotgg/t3code#51506`, `#53720`). Rotate before auto-compaction; never bare-retry a batched `400` turn.
- `agent-harness` gates: `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, and `wakeup --strict` all run before dispatch or rotation.
