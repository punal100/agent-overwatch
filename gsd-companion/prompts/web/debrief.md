# debrief — Return Debrief, Queue Cleanup & Read-Only Audit

**When to use:** Pure 1-click post-window gaps-first anti-spin debrief to pause recurring schedules first, audit landed commits against live requirements and fresh receipts, catch unwired gates or dropped action items, clean stale queues, and pick the exact next step.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror. Keep repository source and `.planning/` read-only during this debrief (`<= 20`-line Thin-Coordinator summaries). Emit an exact mutation ledger on any tool-call cap covering executed schedule pauses and queue cleanups.

Step 1 -- **Pause recurring autonomous schedules first:** Inspect active recurring schedules, switch every autonomous watchdog to `enabled: false`, and confirm zero autonomous watchdogs remain active before auditing.

Step 2 -- Run 1 batched read-only shell command via `run_command`:
1. Git, checklist & Drive parity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `AGENTS.md`, `.agents/local/checklist.md` (`<= 6 KB` freshness), active `docs/reference/requirements/operator-words*.md` shards, and read-only `rclone check --one-way --size-only` when active `rclone` count is `0`.
2. GSD health & real requirement closure: `.planning/{STATE.md,ROADMAP.md,config.json}`, `.planning/workstreams/`, active requirements cross-checked against `SUMMARY.md`, `VERIFICATION.md` (valid YAML `status:`), `UI-REVIEW.md`, fresh `receipt.headSha === HEAD`, and `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`).
3. Fleet, session caps, queues & prior-turn continuity: active and completed/rotated T3 threads (full untruncated IDs), verify `sessionCaps.maxActiveFrontierSessions: 1` compliance, drain stale `t3_queue`, flag completed AI threads or merged retired worktrees for `thread-cleanup`, and verify whether any action item from the pre-window handoff was dropped.

Open your reply with `Verified against:` listing schedule state, paths, commands, full thread IDs, and short HEAD SHA. Deliver a **Gaps-First Anti-Spin** debrief:
- **1. Verified Gaps, Open Failures & Dropped Items (FIRST):** Failing/stale checks, unwired gates or runners (triggering `codebase-fitment-audit` when unit passes hide wiring gaps), stale receipts, dropped action items, and honest `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows` while open).
- **2. Schedules Paused & Queue/Worktree Hygiene:** Confirmed `enabled: false` watchdogs, cleared `t3_queue`, threads/worktrees queued for `thread-cleanup`, and Drive parity status.
- **3. Verified Landed Wins:** Commits, truly closed requirements, and evergreen `docs/research/` additions recomputed directly from disk.
- **4. GSD Health Verdict & Next Single Step:** `state.validate --strict` (`valid` + `scope`), calibrated ETA for remaining gates, and exact next Web prompt ID (plus matching `/goal` template and `modelSelection` when dispatching).

Done when: recurring autonomous schedules are paused (`enabled: false`), gaps/failures/unwired gates/stale receipts/dropped items/`EXTERNAL` rows are surfaced BEFORE wins, GSD health (`valid === true && scope === "complete"`) and Drive parity are verified, and one next step appears under `Verified against:`.
```
