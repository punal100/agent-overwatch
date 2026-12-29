# debrief — Return Debrief, Queue Cleanup & Read-Only Audit

**When to use:** Pure 1-click post-window gaps-first anti-spin debrief to disable recurring schedules first, audit landed commits against live requirements, verification receipts, and Full-Suite Coverage Breadth, catch unwired gates or dropped action items, clean stale queues, and pick the exact next step.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and Drive mirror. Keep repo source and `.planning/` read-only during this debrief (`<= 20`-line summaries). Emit an exact mutation ledger on any cap covering schedule pauses and queue cleanups.

Step 1 -- **Disable recurring autonomous schedules first:** Inspect active recurring schedules, switch every autonomous watchdog to `enabled: false` (keeping retired threads asleep), and confirm zero autonomous watchdogs remain active before auditing.

Step 2 -- Run 1 compound read-only shell command via `run_command`:
1. Git, standing checklist & Drive parity: `git branch --show-current`, `git status --short`, `git log --oneline -15` (flag commits leaking model names, session/harness IDs, private metadata, or AI `Co-Authored-By:` trailers; enforce technical Conventional Commits), `git worktree list`, `git branch --merged`, `AGENTS.md`, `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`, `<= 16 KB`/shard; `.planning/STATE.md` owns live state), active `operator-words*.md` shards, and read-only `rclone check --one-way --size-only` + case-collision check when `rclone` count is `0`.
2. GSD health, receipts & closure: `.planning/{STATE.md,ROADMAP.md,config.json}` (hooks + probing keys), `.planning/workstreams/`, requirements cross-checked against `SUMMARY.md`, `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest` + `gaps_found` loops), `UI-REVIEW.md`, Full-Suite Breadth (`executed_specs / total_specs`), zero silent `t.skip`/`.skip`, fresh `receipt.headSha === HEAD`, and `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`).
3. Global fleet, session caps, queues & continuity: active/completed T3 threads across ALL repos via `t3_thread_list` (full IDs, global `sessionCaps.maxActiveFrontierSessions: 1`, `750`-item rotation headroom), drain stale `t3_queue`, flag completed AI threads or merged worktrees for `thread-cleanup`, and verify zero pre-window handoff items dropped.

Open your reply with `Verified against:` listing schedule state, paths, commands, full thread IDs, and short HEAD SHA. Deliver a **Gaps-First Anti-Spin** debrief:
- **1. Verified Gaps, Open Failures & Dropped Items (FIRST):** Missing `VERIFICATION.md`/`covered_digest`, open `gaps_found`, `could_not_look` (`NOT RUN`), narrow E2E subsets, unwired gates (`codebase-fitment-audit` when unit passes hide wiring gaps), stale receipts, dropped items, and honest `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows` while open).
- **2. Schedules Disabled & Hygiene:** Confirmed `enabled: false` watchdogs, cleared `t3_queue`, `thread-cleanup` queue, Drive parity + case-collision status.
- **3. Verified Landed Wins:** Commits, truly closed reqs, native GSD reviews (`/gsd-verify-work`, `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix`), and evergreen `docs/research/`.
- **4. GSD Verdict & Next Step:** `state.validate --strict` (`valid` + `scope`), calibrated ETA, and single next Web prompt ID (plus `/goal` template & `modelSelection`).

Done when: recurring schedules are `enabled: false`, gaps/missing receipts/dropped items/`EXTERNAL` rows surface BEFORE wins, GSD health (`valid === true && scope === "complete"`) & Drive parity verify, and one next step appears under `Verified against:`.
```
