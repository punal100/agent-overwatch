# Full Supervision Check

Load standing `Skills` and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules, keeping `agent-harness` gates loaded.

- Pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` for every single-project check, including short recovery messages (`"check again"`, `"they stopped"`); use `allProjects=true` only for an explicit fleet view.
- Inspect live threads, child subagents, worktrees, watchdog health, drift from `operator-words.md`/`TODO.md`/`_handoff/HANDOFF.md`, and rotation cutoffs (`>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, `SESSION_COMPACTED`).
- Verify raw `.md` `INDEX.md`, `docs/`, and live `code/_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD` with `drive-code-sync.mjs --audit-workspace`; treat `DRIVE_CODE_MIDWAVE_LAG` (clean `< 6h`) as advisory, escalating to `DRIVE_CODE_STALE_HEAD` (`>= 6h`) and `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`).
- Confirm explicit `modelSelection` via `overwatch.mjs models --repo . --tier <tier> --json` (5 tiers incl `cron`, `.agent-harness.local.json`), synced `overwatch-*` skills, clean `duplicate-skill-dirs`, and `overwatch.mjs archive` for bloated living docs.
- Check event-driven `delegate_task` (`parentThreadId` + callbacks vs disconnected `t3_thread_launch`/`360s` timer polling), the `2-4` worktree floor with `<= 1` writer each, and the `25 min` watchdog.
- Inspect independent read-only proof (Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, no mocked proxy `DONE`) and apply Provider-Blip Hysteresis: verify `orchestrator_capabilities`, spend one clean retry before failing `bulk tier` over to `high-reasoning tier`.
- Open with `Verified against:` plus gaps, keep unchanged checks delta-only `<= 12` lines, and allow one bounded steer per tick.

Quick-ping: verify live threads/subagents, stalls, rotation cutoffs, `SESSION_COMPACTED`, `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, Drive receipt tiers, and verifier proof; report `Verified against:` plus gaps and zero duplicate spawns. Drain stale `t3_queue` callbacks per sole-owner `t3-code-agent` rules with evidence in `_handoff/HANDOFF.md` before `settle`.
