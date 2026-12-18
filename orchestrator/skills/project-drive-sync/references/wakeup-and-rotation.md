# Wakeup Preconditions, Research Cadence & Rotation

Owned by `project-drive-sync`. Apply with the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) loaded.

## Wakeup Preconditions

1. Read `operator-words.md`, `GOAL.md`, `TODO.md`, and `_handoff/HANDOFF.md` before acting.
2. Pass the Drive Freshness Gate: raw `.md` `INDEX.md` + mandatory `docs/` freshness (`24h` or declared timestamp, `drive-code-sync.mjs --audit-workspace`), live `code/` copy matching local `HEAD <sha>`, newest `results/` bundle complete, and `snapshots/` populated after the latest milestone.
3. Verify `code/_DRIVE_SYNC_RECEIPT.json` `head` against `git rev-parse HEAD` and surface `DRIVE_CODE_MIDWAVE_LAG` (advisory when clean `< 6h`) / `DRIVE_CODE_STALE_HEAD` (`>= 6h`) / `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`) / `DRIVE_CODE_DIRTY_SYNC`.
4. Confirm the Dedicated T3 Cron Supervisor owns the schedule (`everyMs: 1200000`) with the `cron` tier resolved via `overwatch.mjs models --repo . --tier cron --json` (local `.agent-harness.local.json`), and the Main Orchestrator never binds `bindToCurrentThread: true` + `freshSession: true`.
5. Spend at most one control-plane call for the tick, keep healthy/unchanged wakeups delta-only `<= 12-15` lines with `Always allow` Turn 1 + `<= 20`-line handoffs, then stop and follow `next`.

## Research Cadence

- While the hardest blocker is `>= 90` minutes old (`researchStale`), spend one bounded research action per wakeup: primary docs, papers, forums, or Context7. Record the cited finding and target version in the wakeup report.
- Worker slices return `RESEARCH_EVIDENCE` or an explicit `RESEARCH_NEEDED:` block; runtime/compute changes include before/after performance measurements.
- If research tools are unavailable, never fabricate a source; emit the `RESEARCH_NEEDED` questions for the orchestrator side.

## Mechanical Rotation

- Cutoffs: `>= 150` minutes, `>= 800` items, `>= 30` supervisor runs, `~200K` tokens, or early `SESSION_COMPACTED`, whichever hits first.
- Rotate only after the Drive Freshness Gate passes and the current atomic write is committed cleanly.
- Write a `<= 40`-line `_handoff/HANDOFF.md` with `HEAD`, landed commits, open metrics, exact next task, verification commands, the cron thread id, the schedule id, and `Active Sessions & Harness Topology`.
- `t3_thread_launch` the successor with explicit `modelSelection`; confirm it is `running` via `t3_thread_list` and record `session-record --successor-running true` before stopping/settling/archiving the predecessor (`SUCCESSOR_NOT_RUNNING`; no 0-active-session gap), draining `t3_queue` first.
- Record the successor id before dispatching new work; the cron rediscovers it through `t3_thread_list` on the next tick. Escalate a repeated `VIOLATION` across 2 consecutive turns (for example `DRIVE_NON_MARKDOWN_DOC` or stale `research/`) via `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker instead of re-reporting; quota-lock via `models --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` keeping providers enabled.

## Steering, Scope & Queue Pointer

- Follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` classification/drain, including `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` and clearing `session-record --queued-stale 0` only after evidence in `_handoff/HANDOFF.md`.
- **Hard single-project scope lock:** pin explicit `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` and every launch/query in a single-project chat, including short recovery messages (`"check again"`, `"they stopped"`); use `allProjects=true` only for an explicit cross-project fleet view.
- **Event-driven delegation:** prefer in-thread `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) instead of disconnected top-level `t3_thread_launch` plus `sleep`/timer polling (`360s` timers); keep one writer per worktree.
- Keep `overwatch-*` role skills synced (`agent-overwatch skills sync`), resolve `duplicate-skill-dirs`, run `overwatch.mjs archive` before living-doc bloat, and recommend `1x/hour` Web cadence while a 20m T3 Cron Supervisor is active instead of `4x` staggered slots every `15m`.

## Gates

- **Payload & compaction caps:** keep every `t3_thread_launch`, `t3_thread_send`, `delegate_task`, and `schedule_task` message `< 1,500` chars, stage detailed specs in `.cache/briefs/<lane>.md` with a `<= 500`-char `/goal` pointer, emit at most `1-2` T3 MCP calls per planner step, and rotate before auto-compaction instead of bare-retrying a batched `400` turn (`#51506`/`#53720`; Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails with `400 INVALID_ARGUMENT` on `5,000-11,000`-char args); keep `/goal` objectives `< 4,000` chars.
- **Fidelity and blocker gates:** independent read-only verifiers (`edit: deny`) apply the Anti-Substitution Fidelity Gate (a lower-fidelity proxy is `PARTIAL`, never `DONE`) and the Zero-Silent-Block Gate: any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker surfaces through `requirementBlockAudit` and blocks completion. Workers return `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after performance measurements on runtime/compute changes.
- `agent-harness` gates: `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, `overwatch.mjs doctor --redact-paths --strict`, and `wakeup --strict` must pass before rotation.
- Independent read-only adversarial verifier (`edit: deny`) applies Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, Anti-Substitution Fidelity Gate, Zero-Silent-Block (`requirementBlockAudit`), Target-Host Runtime Proof (`runtimeProof.hosts`, GPU/CUDA/TRT + non-zero utilization, fail closed on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw artifact inspection, and Cold-Start Launchability (bootstrap + live server + fresh rendered UI/output artifacts uploaded before milestone/release sign-off; never just green unit tests).
- `2-4` worktree floor with `<= 1` writer each, `25 min` stall watchdog, explicit `modelSelection` on every launch, and Provider-Blip Hysteresis before any tier failover.
