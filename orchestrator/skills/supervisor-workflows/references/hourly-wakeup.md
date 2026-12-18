# Scheduled Wakeup (Operator-Gated)

Load standing `Skills` and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules, keeping `agent-harness` gates loaded.

Emit all five fields non-empty by name:

- `QUEUE_CLEANUP`: follow sole-owner `t3-code-agent` `t3_queue` drain rules; keep `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, clear `session-record --queued-stale 0` after evidence in `_handoff/HANDOFF.md`.
- `DRIVE_RECEIPT`: verify raw `.md` `INDEX.md`, `docs/`, and `code/_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD`; run `drive-code-sync.mjs --audit-workspace`. Treat `DRIVE_CODE_MIDWAVE_LAG` (clean `< 6h`) as advisory, escalating to `DRIVE_CODE_STALE_HEAD` (`>= 6h`) and `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`).
- `ORCHESTRATOR_GATE`: check single-plane telemetry, `overwatch.mjs models --repo . --tier <tier> --json` (5 tiers incl `cron`, `.agent-harness.local.json`), synced `overwatch-*` skills, clean `duplicate-skill-dirs`, `overwatch.mjs archive`, `SESSION_COMPACTED`, and Dedicated T3 Cron Supervisor (`everyMs: 1200000`) off the Main Orchestrator.
- `STALL_&_PARALLEL`: check `2-4` worktrees (`<= 1` writer each), explicit `modelSelection`, event-driven `delegate_task` (`parentThreadId` + callbacks vs disconnected `t3_thread_launch`/`360s` timer polling), `25 min` watchdog, Split-by-Audit-Type routing, and Anti-Substitution.
- `EXTERNAL_SEARCH`: spend one bounded cited search on a `>= 90` minute blocker (`researchStale`); use `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged; default healthy ticks to delta-only `<= 12-15` lines.
- Confirm successor `running` via `t3_thread_list` + `session-record --successor-running true` before settle (`SUCCESSOR_NOT_RUNNING`); escalate same `VIOLATION` across 2 consecutive turns (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; quota-lock via `models --lock-tier`/`--provider-override`/`--unlock` keeping providers enabled; verify target-host runtime proof (`runtimeProof.hosts`), never-blame-input raw artifacts, and cold-start launchability; use `Always allow` Turn 1 + `<= 20`-line handoffs.

Cadence and escalation:

- Run Web supervision at `1x/hour` while a 20m T3 Cron Supervisor is active instead of `4x` staggered slots every `15m`; rorate the Web session every 12-15 wakeups via `web-session-handoff` into a brand-new session.
- Pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` in a single-project chat even on short recovery messages; use `allProjects=true` only for an explicit fleet view.
- Spend at most one bounded steer per tick, pause for genuine human decisions, keep milestones open while gaps remain, and report `Verified against:` plus `agent-harness` results from live evidence.
