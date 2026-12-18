# Zero-Interference Harness Upgrade

Load standing `Skills` and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules, keeping `agent-harness` gates loaded.

- Call `t3_thread_list(projectId=..., includeSubagents=true)` first to map sessions and worktrees; use `allProjects=true` only for an explicit fleet view, and keep GPU/RAM workloads and live runs undisrupted.
- Avoid a colliding duplicate of the active main session; steer the active T3 Code main session or isolate the upgrade in a temporary worktree on branch `chore/overwatch-v<ver>`.
- Run `agent-overwatch upgrade --repo . --apply` after a `--repo .` dry-run preview, preserving `.agent-harness.json`, local settings, project-owned sections, and gitignored `.agent-harness.local.json`.
- Verify with `node scripts/agent/overwatch.mjs verify --repo . --skip-hooks`, `audit --repo . --stage all --strict`, and `doctor --redact-paths --strict`; commit cleanly, then prune the temporary worktree with `git worktree remove` and `git worktree prune`.
- Refresh Drive `code/` single-flight with `drive-code-sync.mjs --repo . --remote <remote>:<project>/code --check-dedupe --apply`, confirm receipt SHA vs local `HEAD`, and verify raw `.md` `INDEX.md` + `docs/` via `drive-code-sync.mjs --audit-workspace` with `DRIVE_CODE_MIDWAVE_LAG`/`DRIVE_CODE_STALE_HEAD`/`DRIVE_CODE_RECEIPT_STALE` tiers and immutable `snapshots/`.
- Sync five `overwatch-*` role skills with `agent-overwatch skills sync`, resolve `duplicate-skill-dirs`, run `overwatch.mjs archive` before bloat, resolve tiers via `overwatch.mjs models --repo . --tier <tier> --json` (5 tiers incl `cron`, `.agent-harness.local.json`), and use event-driven `delegate_task` (`parentThreadId` + callbacks) vs `360s` timer polling.
- Open with `Verified against:` and exact `agent-harness` results, keep `_handoff/HANDOFF.md` `<= 40` lines pointing at refreshed raw `.md` `INDEX.md` + `docs/`, keep unchanged reports delta-only `<= 12-15` lines, and avoid leaking private paths or credentials into tracked files.
- Before settling the predecessor confirm the successor is `running` via `t3_thread_list` (`session-record --successor-running true`), verify target-host runtime proof + cold-start launchability (bootstrap, live server, fresh rendered UI/output uploaded) after upgrade, and use `Always allow` Turn 1 + `<= 20`-line handoffs.
