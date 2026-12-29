# status-and-steer — Live Status Check, Realistic ETAs & Safe Steer

**When to use:** Pure 1-click check-in (optionally append a brief note below the block) to verify live repo, GSD health, and global fleet status, report gaps before wins, and apply safe reversible steers.

```text
@LocalPC @T3 Code @supervising-cockpit

Assume the locked project and follow `supervising-cockpit` (including `references/routing-and-gates.md`). Verify live state rather than trusting prior chat summaries.

Run 1 compound read-only check inspecting:
1. `git branch --show-current`, `git status --short`, `git log --oneline -10`, `git worktree list`, and `.planning/{STATE.md,ROADMAP.md}`.
2. `gsd-tools.cjs query state.validate --strict`, `VERIFICATION.md` status (`passed`, `stale`, `gaps_found`, `human_needed`), and `audit-open`.
3. Global `t3_thread_list` across ALL active repos (full IDs, global frontier count, `750`-item headroom), `t3_queue`, and active schedules.

Apply any safe, reversible steers requested or needed to keep already-authorized software work moving continuously while holding `git push`, tags, publishes, deletes, and paid spend.

Open with `Verified against:` (checked paths, short `HEAD` SHA, full thread IDs). Report Automatable Software separately from External / Operator Gates, lead with gaps before wins, and give measured-cycle ETAs (`open_gates x measured_cycle_time`).

Done when: live status, separate gate counts, verified gaps, calibrated ETAs, and any safe steers appear under `Verified against:`.
```
