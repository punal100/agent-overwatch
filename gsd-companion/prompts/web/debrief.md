# debrief — Return Debrief, Queue Cleanup & Read-Only Audit

**When to use:** Pure 1-click return debrief after an autonomous or unattended run to pause active recurring schedules first, inspect landed work, audit operator-words Drive parity and parallel workstream/GPU saturation, flag completed threads for `thread-cleanup`, clear stale `t3_queue` items, and audit GSD health before dispatching the next step.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep repository source files and `.planning/` artifacts read-only during this debrief, and use Thin-Coordinator isolation so large diffs and raw logs stay summarized in `<= 20` lines.

Step 1 -- **Pause active recurring autonomous schedules first:** Inspect active recurring schedules, set every active autonomous watchdog or recurring schedule to `enabled: false`, and re-verify the schedule list to confirm zero autonomous watchdogs remain firing before auditing the repository.

Step 2 -- Run one batched Windows PowerShell 5.1 inspection via `run_command`:
1. Git & operator-words parity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, active `docs/reference/requirements/operator-words*.md` shards, and read-only `rclone check --one-way --size-only` when `rclone` count is `0`.
2. GSD state & integrity: read `.planning/STATE.md` and `.planning/workstreams/`, check YAML `status:` frontmatter on new `VERIFICATION.md` files, and run `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`).
3. Active requirement source: read live `.planning/REQUIREMENTS.md` when present, else archived milestone requirements, cross-checked against latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md`.
4. T3 threads & `t3_queue`: list all active and completed/rotated threads using full untruncated IDs, clear stale `t3_queue` entries, and flag completed AI threads or merged `W027` worktrees ready for `thread-cleanup`.
5. Remote GPU/SSH & R&D saturation when active: one batched `ssh` probe per host alias (`nvidia-smi` SM%, live compute PIDs, `/tmp/*gpu*.lock`, disk) plus `exp-` R&D track status.

Open your reply with `Verified against:` listing schedule list, paths, commands, full untruncated thread IDs, and short HEAD SHA, then deliver:
- **Schedules Paused:** Recurring autonomous schedules switched to `enabled: false` and confirmed paused.
- **Landed:** Commits, verified phases, closed requirements, and evergreen `docs/research/` findings recomputed from disk.
- **In Progress / Blocked:** Blocker evidence, `stale`/`human_needed` verifications (`/gsd-verify-work` refresh) vs `missing` (`/gsd-execute-phase`), typed deferrals, and open `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows` when applicable).
- **Queue, Settling, Worktree & Parity Hygiene:** Cleared `t3_queue` items, completed AI threads/merged `W027` worktrees ready for `thread-cleanup`, operator-words Drive parity, and GPU/R&D saturation.
- **Drift & Health Verdict:** Findings from `validate consistency`, `validate health`, `audit-open`, and `init manager`.
- **Next Single Step:** Exact Web prompt ID (`thread-cleanup`, `dispatch-goal`, `workstream-split`, `gsd-upgrade`, `experiment-launch`, `unattended-launch`, `drive-sync`, or `fleet-rotate`), matching T3 `/goal` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, and `modelSelection` from `.agents/local/models.json`.

Done when: recurring autonomous schedules are paused (`enabled: false`), landed commits, `.planning/STATE.md`, cleaned `t3_queue`, operator-words Drive parity, `thread-cleanup` flags, honest `EXTERNAL` status, GSD verdicts, and one next step are reported under `Verified against:`.
```
