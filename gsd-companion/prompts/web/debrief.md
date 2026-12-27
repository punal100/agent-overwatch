# debrief — Return Debrief, Queue Cleanup & Read-Only Audit

**When to use:** Pure 1-click return debrief after an autonomous or unattended run to pause active recurring schedules first, inspect landed work, audit operator-words Drive parity and parallel workstream/GPU saturation, flag completed threads for `thread-cleanup`, clear stale `t3_queue` items, and audit GSD health before dispatching the next step.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror. Keep repo source and `.planning/` read-only during this debrief, using Thin-Coordinator isolation (`<= 20`-line summaries). On a tool-call cap, emit an exact mutation ledger of executed schedule pauses and queue cleanups.

Step 1 -- **Pause active recurring autonomous schedules first:** Inspect active recurring schedules, set every autonomous watchdog/recurring schedule to `enabled: false`, and re-verify zero autonomous watchdogs remain firing before auditing the repo.

Step 2 -- Run 1 batched PowerShell 5.1 inspection via `run_command`:
1. Git, repo rules & operator-words parity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `AGENTS.md`, gitignored `.agents/local/checklist.md`, active `docs/reference/requirements/operator-words*.md` shards, and read-only `rclone check --one-way --size-only` when `rclone` count is `0`.
2. GSD state & integrity: read `.planning/STATE.md` and `.planning/workstreams/`, check YAML `status:` on new `VERIFICATION.md` files, and run `gsd-tools.cjs` (`state.validate --strict` verifying BOTH `valid === true` AND `scope === "complete"`, `validate consistency`, `validate health`, `audit-open`, `init manager`).
3. Active requirement source: read live `.planning/REQUIREMENTS.md` (else archived milestone reqs), cross-checked against latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md`.
4. T3 threads & `t3_queue`: list active and completed/rotated threads by full untruncated ID, clear stale `t3_queue`, and flag completed AI threads or merged `W027` worktrees ready for `thread-cleanup`.
5. Remote GPU/SSH & R&D saturation when active: 1 batched `ssh` probe per host (`nvidia-smi` SM%, live PIDs, `/tmp/*gpu*.lock`, disk) plus `exp-` R&D status.

Open your reply with `Verified against:` listing schedule list, paths, commands, full untruncated thread IDs, and short HEAD SHA, then deliver:
- **Schedules Paused:** Recurring autonomous schedules switched to `enabled: false` and confirmed paused (plus mutation ledger on cap).
- **Landed:** Commits, verified phases, closed reqs, and evergreen `docs/research/` findings recomputed from disk.
- **In Progress / Blocked:** Blocker evidence, `stale`/`human_needed` (`/gsd-verify-work`) vs `missing` (`/gsd-execute-phase`), typed deferrals, and open `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows` while open).
- **Queue, Settling, Worktree & Parity Hygiene:** Cleared `t3_queue`, completed AI threads/merged `W027` worktrees for `thread-cleanup`, operator-words Drive parity, and GPU/R&D saturation.
- **Drift & Health Verdict:** `state.validate --strict` (`valid` + `scope`), `validate consistency`, `validate health`, `audit-open`, and `init manager`.
- **Next Single Step:** Exact Web prompt ID (`approve-exec`, `thread-cleanup`, `dispatch-goal`, `workstream-split`, `gsd-upgrade`, `experiment-launch`, `unattended-launch`, `drive-sync`, or `fleet-rotate`), matching `/goal` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, and `modelSelection` from `.agents/local/models.json`.

Done when: recurring autonomous schedules are paused (`enabled: false`), landed commits, `AGENTS.md`/`.planning/STATE.md`, `state.validate --strict` (`valid` + `scope`), cleaned `t3_queue`, operator-words Drive parity, `thread-cleanup` flags, honest `EXTERNAL` status, and one next step are reported under `Verified against:`.
```
