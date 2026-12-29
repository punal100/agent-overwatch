# session-debrief — Post-Window Debrief, Schedule Stop & Ground-Truth Audit

**When to use:** Pure 1-click debrief after returning from an unattended window to disable recurring schedules first, audit landed commits and receipts on `HEAD`, clear stale queues, and choose the next step.

```text
@LocalPC @T3 Code @supervising-cockpit

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Run a post-window debrief verifying every landed result on disk.

1. **Stop Schedules & Inspect Fleet:** Disable recurring monitoring schedules first, then inspect global `t3_thread_list` (full IDs, active vs settled, item counts) and drain stale `t3_queue` items.
2. **Audit Landed Work on `HEAD`:** Run 1 read-only check verifying `git log --oneline -20` (Conventional Commits), `git status --short`, `git worktree list`, `VERIFICATION.md`, `state.validate --strict`, `audit-open`, and `executed_specs / total_specs`.
3. **Surface Gaps First:** Identify any stale receipts, unwired gates, failed or skipped tests, dropped prior-turn action items, and open `EXTERNAL` rows before summarizing landed commits.

Open with `Verified against:` (checked paths, commands, short `HEAD` SHA, full thread IDs). Report Automatable Software progress separately from External / Operator Gates and recommend one exact next action.

Done when: recurring schedules are off, landed commits and receipts are verified on `HEAD`, queues are clean, and gaps-first debrief appears under `Verified against:`.
```
