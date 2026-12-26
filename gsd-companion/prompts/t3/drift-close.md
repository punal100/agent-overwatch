# drift-close — Planning-Drift Audit & Safe Milestone Close

**When to use:** Pure 1-click 6-Point Planning-Drift Audit and safe Milestone Close sequence (with all `@opengsd/gsd-core` tool quirks guarded) in a T3 Code thread.

```text
/goal # Mission — Planning-Drift Audit & Milestone Close
Audit `.planning/` against disk, repair drift atomically, and run safe Milestone Close once every target phase passes verification. Follow `AGENTS.md` Layer-1 rules (Thin-Coordinator, `1` writer, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Resume, Dirty-Tree & Subagents
- Cold resume from `.planning/STATE.md` + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- **Setup Dirty-Tree Reconciliation:** On dirty `git status --short` at startup, run a fresh read-only Verifier subagent to audit and commit/revert carried-over files first.
- Keep `1` writer at a time; rerun missing/garbled subagents and verify first. Apply **2-Fail Escalation Breaker** (fresh Planner root-cause re-research after 2–3 failed repair attempts).

# Part 1 — 6-Point Planning-Drift Audit
Verify all 6 points against disk and commit repairs atomically before Part 2:
1. **Dirs & `W019`:** `.planning/phases/` uses `NN-slug` (`git mv` + ref rewrite); `.planning/` root holds canonical GSD files solely (`.planning/ui-reviews/`, `.planning/milestones/`, `.cache/`).
2. **ROADMAP/STATE & windowing:** Disk counts match `ROADMAP.md` list/Progress/`STATE.md`, with every `### Phase N:` in the active h1-h3 window.
3. **Plan-Summary:** Every `*-PLAN.md` pairs with `*-SUMMARY.md` or typed gap.
4. **Milestones & paths:** Honest `MILESTONES.md` entries; all `.planning/` paths exist on disk (grep/update moves in same commit).
5. **Traceability:** Disk-recomputed coverage matches executed phases (zero `Pending` on executed phases).
6. **GSD CLI:** `gsd-tools.cjs` (`validate consistency`/`validate health`/`audit-open`/`init manager`/`check`) clean, zero `stale`/`phase_dir_not_found`.

# Part 2 — Safe Milestone Close (All Phases Verified)
1. Run `/gsd-audit-milestone` + `init manager`. On any `stale`/unverified phase, pause with choices: `/gsd-execute-phase` refresh, or operator-signed typed deferral via `gsd-tools.cjs audit-open acknowledge --category ... --milestone ...` (plus required target flag `--phase`/`--file`, `--slug`, `--filename`, `--dir`, `--seed-id`, or `--text`) and `STATE.md` `## Deferred Items` (what, why, who, when, closing command — separate from satisfied reqs).
2. Confirm `STATE.milestone`; run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`).
3. **All 4 GSD Tool-Quirk Repairs:**
   - Restore live `.planning/REQUIREMENTS.md` or verify archive (`milestone.complete` deletes live file); split over-broad archives.
   - Re-derive overwritten archived roadmap.
   - Arm `.planning/.gsd-allow-shrink` with abs `ROADMAP.md` path before shrinking, then delete untracked sentinel immediately.
   - Enrich placeholder `MILESTONES.md` and repair stale `STATE.md` (`progress`, `current_phase`, `stopped_at`).
4. Tag at close commit if `git.create_tag`; `/gsd-new-milestone` atomic commit; revert fixture noise; report open `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows`).

# `goal_report`
Call `goal_report` `complete` once all 6 checks and close/repairs verify with clean `git status --short` and honest `EXTERNAL`/deferrals; `blocked` solely on external blockers or unresolved readiness gates.

Done when: all 6 drift checks pass, milestone closes with post-close repairs committed atomically, `git status --short` is clean, `EXTERNAL`/deferrals are honest, and `goal_report` is submitted.
```
