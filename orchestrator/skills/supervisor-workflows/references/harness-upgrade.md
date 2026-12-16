# Zero-Interference Harness Upgrade

Use to upgrade `agent-overwatch` in an active adopted repository without disrupting live sessions or heavy workloads. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) first.

## Procedure

1. Inspect `t3_thread_list(includeSubagents=true)` first to map active sessions and worktrees so GPU/RAM workloads and live runs are never disrupted.
2. Do not spawn a colliding duplicate of the active main session. Steer the active T3 Code main session, or an isolated temporary worktree on branch `chore/overwatch-v<ver>` branched from the active base, to perform the upgrade.
3. Run `agent-overwatch upgrade --repo . --apply` (after a `--repo .` dry-run preview) preserving `.agent-harness.json`, local settings, and project-owned sections. Never commit private paths, Drive IDs, model flags, or environment IDs.
4. Verify with `node scripts/agent/overwatch.mjs verify --repo . --skip-hooks`, `node scripts/agent/overwatch.mjs audit --repo . --stage all --strict`, and `node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict`.
5. Land clean commits, then prune the temporary worktree with `git worktree remove` and `git worktree prune`.
6. Refresh Drive `code/` through the local harness via single-flight `drive-code-sync.mjs --repo . --remote <remote>:<project>/code --check-dedupe --apply`, then confirm the receipt SHA matches local `HEAD`. Never stack a second sync on the same folder.
7. Steer the active T3 Code main session or any active timer-loop thread(s) only through `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); use `queue`/`restart` only when intentionally queueing or restarting, and never `mode: "steer"` for initial `t3_thread_launch`/worker launches.

## Queue Hygiene

Before `settle`/archiving/rotating any thread, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.

## Gates

- Open the report with `Verified against:` and the exact `agent-harness` command results.
- Keep `_handoff/HANDOFF.md` compact (`<= 40` lines) and point at the refreshed `INDEX`.
- Confirm atomic `_COMPLETE.json` markers and immutable `snapshots/` still hold after the upgrade.
