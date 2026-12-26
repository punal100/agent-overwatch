# debrief — Return Debrief, Queue Cleanup & Read-Only Audit

**When to use:** Pure 1-click return debrief after an autonomous or unattended run to pause active recurring schedules first, inspect landed work, clear stale `t3_queue` items, and audit GSD health before dispatching the next step.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep repository source files and `.planning/` artifacts read-only during this debrief, and use Thin-Coordinator isolation so large diffs and raw logs stay summarized in `<= 20` lines.

Step 1 — **Pause active recurring autonomous schedules first:** Inspect active recurring schedules, set every active autonomous watchdog or recurring run schedule to `enabled: false`, and re-verify the schedule list to confirm zero autonomous watchdogs remain firing before auditing the repository.

Step 2 — Run one batched Windows PowerShell 5.1 inspection via `run_command`:
1. Git activity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, and `git worktree list`.
2. GSD state & integrity: read `.planning/STATE.md` and run `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`.
3. Active requirement source: read live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file, cross-checked against the latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md`.
4. T3 Code threads and `t3_queue`: list queued items, confirm which ones are completed or stale, and clear stale `t3_queue` entries so fresh turns start with a clean queue.
5. Remote GPU/SSH fleet when remote jobs ran: run a single batched `ssh` probe per configured host alias for `nvidia-smi`, disk space, and active workers.

Open your reply with `Verified against:` listing checked schedule list, paths, commands, and short HEAD SHA, then deliver a structured return debrief:
- **Schedules Paused:** Active recurring autonomous schedules switched to `enabled: false` and confirmed paused on re-check.
- **Landed:** Commits, verified phases, and closed requirements recomputed from disk.
- **In Progress / Blocked:** Exact blocker evidence, `stale` verifications with refresh path via `/gsd-execute-phase`, typed deferrals, and open `EXTERNAL` rows recording gate, reason, exact unblock command, and owner. Report `software-complete; release blocked on EXTERNAL rows` whenever all local software gates pass while any `EXTERNAL` row remains open.
- **Queue & Worktree Hygiene:** Stale `t3_queue` entries cleared and worktree cleanliness.
- **Drift & Health Verdict:** Findings from `validate consistency`, `validate health`, `audit-open`, and `init manager`.
- **Next Single Step:** Exact recommended Web prompt ID, matching T3 `/goal` template from `Drive _AI/Prompts/ALL-T3-GOALS.md` when dispatching, and target `modelSelection` from `.agents/local/models.json` (fallback: global `~/.agents/models.json`).

Done when: active recurring autonomous schedules are paused (`enabled: false`) and re-verified, landed commits, `.planning/STATE.md`, `git log --oneline -15`, cleaned `t3_queue` state, honest `EXTERNAL` status, GSD health verdicts, and one concrete next step are reported under `Verified against:`.
```
