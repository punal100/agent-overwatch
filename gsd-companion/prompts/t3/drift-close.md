# drift-close — Planning-Drift Audit & Safe Milestone Close

**When to use:** Pure 1-click 6-Point Planning-Drift Audit and safe Milestone Close sequence (with workstream isolation, YAML `status:` verification checks, and all `@opengsd/gsd-core` tool quirks guarded) in a T3 Code thread.

```text
/goal # Mission — Planning-Drift Audit & Milestone Close
Audit `.planning/` against disk, repair drift atomically, and run safe Milestone Close once target phases verify. Follow `AGENTS.md` Layer-1 rules (Thin-Coordinator, parallel `/gsd-workstreams`, `1` writer, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/` via root pointer; keep scratch in `.cache/`.
- Inside a workstream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws` and preserve root `.planning/PROJECT.md` + `active-workstream` (`workstream.complete` solely on `main` after merge).
- **Dirty-Tree Guard:** On dirty tree, run fresh RO Verifier subagent to audit/commit/revert carried-over files first. Keep `1` writer/worktree; rerun garbled subagents; **2-Fail Breaker** after 2-3 failed repairs.

# Part 1 — 6-Point Planning-Drift Audit
Verify all 6 points against disk and commit repairs atomically before Part 2:
1. **Dirs & `W019`:** `.planning/phases/` uses `NN-slug` (`git mv` + ref rewrite); `.planning/` root holds canonical GSD files solely (`.planning/ui-reviews/`, `.planning/milestones/`, `.cache/`).
2. **ROADMAP/STATE:** Disk counts match `ROADMAP.md`/Progress/`STATE.md`, with every `### Phase N:` in h1-h3 window.
3. **Plan-Summary & YAML frontmatter:** `*-PLAN.md` pairs with `*-SUMMARY.md`/typed gap; `VERIFICATION.md` carries valid YAML `status:` (`passed`/`gaps_found`/`human_needed`).
4. **Milestones & paths:** Honest `MILESTONES.md`; `.planning/` paths exist; `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides`.
5. **Traceability:** Disk coverage matches executed phases (zero `Pending` on executed phases).
6. **GSD CLI:** `gsd-tools.cjs` (`validate consistency`/`validate health`/`audit-open`/`init manager`/`check`) clean.

# Part 2 — Safe Milestone Close (All Phases Verified)
1. Run `/gsd-audit-milestone` + `init manager`. On `stale`/unverified phase, pause with choices: `/gsd-verify-work` (`stale`/`human_needed`) or `/gsd-execute-phase` (`missing`), or typed deferral via `audit-open acknowledge --category ... --milestone ...` (plus target flag) and `STATE.md` `## Deferred Items` (separate from satisfied reqs).
2. Confirm `STATE.milestone`; run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`; `workstream.complete` on `main`).
3. **All 4 GSD Tool-Quirk Repairs:**
   - Restore `.planning/REQUIREMENTS.md` or verify archive (`milestone.complete` deletes live file); split over-broad archives.
   - Re-derive overwritten archived roadmap.
   - Arm `.planning/.gsd-allow-shrink` solely before `>60%` `ROADMAP.md` shrink, then remove if unconsumed (`0` `W019`).
   - Enrich placeholder `MILESTONES.md` and repair `STATE.md` (`progress`, `current_phase`, `stopped_at`).
4. Tag at close if `git.create_tag`; `/gsd-new-milestone` commit; revert fixture noise; report `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`).

# `goal_report`
Call `goal_report` `complete` once all 6 checks and repairs verify cleanly with honest `EXTERNAL`/deferrals; `blocked` solely on external blockers or unresolved gates.

Done when: all 6 drift checks and YAML `status:` pass, milestone closes cleanly, `EXTERNAL`/deferrals are honest, and `goal_report` is submitted.
```
