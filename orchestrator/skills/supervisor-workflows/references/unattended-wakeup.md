# Unattended Scheduled Wakeup

Load standing `Skills` and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules, keeping `agent-harness` gates loaded.

Emit all five fields non-empty by name; keep healthy ticks delta-only `<= 12-15` lines:

- `QUEUE_CLEANUP`: follow sole-owner `t3-code-agent` `t3_queue` drain rules; keep `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, clear `session-record --queued-stale 0` after evidence in `_handoff/HANDOFF.md`.
- `DRIVE_RECEIPT`: verify raw `.md` `INDEX.md`, `docs/`, and `code/_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD`; run `drive-code-sync.mjs --audit-workspace`. Treat `DRIVE_CODE_MIDWAVE_LAG` (clean `< 6h`) as advisory, escalating to `DRIVE_CODE_STALE_HEAD` (`>= 6h`) and `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`).
- `ORCHESTRATOR_GATE`: check rotation cutoffs plus `SESSION_COMPACTED`, `overwatch.mjs models --repo . --tier <tier> --json` (5 tiers incl `cron`, `.agent-harness.local.json`), synced `overwatch-*` skills, clean `duplicate-skill-dirs`, `overwatch.mjs archive`, and Dedicated T3 Cron Supervisor (`everyMs: 1200000`) off the Main Orchestrator.
- `STALL_&_PARALLEL`: check `2-4` worktrees (`<= 1` writer each), explicit `modelSelection`, event-driven `delegate_task` (`parentThreadId` + callbacks vs disconnected `t3_thread_launch`/`360s` timer polling), `25 min` watchdog, Split-by-Audit-Type routing, and Anti-Substitution.
- `EXTERNAL_SEARCH`: spend one bounded cited search on a `>= 90` minute blocker (`researchStale`); use `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged.

Autonomous decision rule:

- Research options, choose the safest reversible path, record rationale/alternatives/rollback in durable `docs/` and `_handoff/HANDOFF.md`, and keep AI prose out of `operator-words.md`.
- Require an independent read-only T3 peer-review session (`edit: deny`) for autonomous decisions, keep the main session a Thin Coordinator, and mark mocked or synthetic proxies `PARTIAL` instead of `DONE`.
- Halt on hard safety boundaries: destructive/irreversible actions, force-push or release publication, secrets, billing, or remote push-setting changes.
- Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to `high-reasoning tier`.
- Run Web supervision at `1x/hour` while a 20m T3 Cron Supervisor is active; rotate every 12-15 wakeups via `web-session-handoff` into a brand-new session.
- Pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` in a single-project chat even on short recovery messages; use `allProjects=true` only for an explicit fleet view. Open with `Verified against:` and `agent-harness` results; confirm successor `running` (`--successor-running true`) before settle; 2-turn `VIOLATION` (`--violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) -> cleanup worker; target-host runtime proof + never-blame-input + cold-start launchability; `Always allow` Turn 1 + `<= 20`-line handoffs.
