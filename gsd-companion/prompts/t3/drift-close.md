# drift-close — Planning-Drift Audit & Safe Milestone Close

**When to use:** Pure 1-click 6-Point Planning-Drift Audit and safe Milestone Close sequence (with workstream isolation, YAML `status:` verification checks, and all `@opengsd/gsd-core` tool quirks guarded) in a T3 Code thread.

```text
/goal # Mission — Planning-Drift Audit & Milestone Close
Audit `.planning/` against disk, repair drift atomically, and run safe Milestone Close once phases verify. Follow `AGENTS.md` Layer-1 rules (Thin-Coordinator, parallel `/gsd-workstreams`, `1` writer, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/{checklist.md,models.json}` via root pointer; scratch in `.cache/`.
- Inside a stream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, preserve root `.planning/PROJECT.md` + `active-workstream` (`workstream.complete` solely on `main` post-merge).
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files first. `1` writer/worktree; rerun garbled subagents; **2-Fail Breaker** after 2-3 failed repairs.

# Part 1 — 6-Point Planning-Drift Audit
Verify all 6 points against disk and commit repairs atomically before Part 2:
1. **Dirs & `W019`:** `.planning/phases/` uses `NN-slug` (`git mv` + ref rewrite); `.planning/` root holds canonical GSD files solely (`.planning/ui-reviews/`, `.planning/milestones/`, `.cache/`).
2. **ROADMAP/STATE:** Disk counts match `ROADMAP.md`/Progress/`STATE.md`, every `### Phase N:` in h1-h3 window.
3. **Plan-Summary, YAML & `fails_when`:** `*-PLAN.md` pairs with `*-SUMMARY.md`/typed gap; `VERIFICATION.md` has YAML `status:` (`passed`/`gaps_found`/`human_needed`); automated checks pass `check verify-failure-directions` (`fails_when`).
4. **Milestones & paths:** Honest `MILESTONES.md`; `.planning/` paths exist; `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides`.
5. **Traceability:** Disk coverage matches executed phases (zero `Pending` on executed phases).
6. **GSD CLI:** `gsd-tools.cjs` (`state.validate --strict` checking `valid === true` + `scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`, `check`) clean.

# Part 2 — Safe Milestone Close (All Phases Verified)
1. Run `/gsd-audit-milestone` + `init manager`. On `stale`/unverified, pause with choices: `/gsd-verify-work` (`stale`/`human_needed`), `/gsd-execute-phase` (`missing`), or typed deferral via `audit-open acknowledge --category ... --milestone ...` (+ target flag) and `STATE.md` `## Deferred Items` (separate from satisfied reqs).
2. Confirm `STATE.milestone`; `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`; `workstream.complete` on `main`).
3. **4 GSD Quirks:** restore `REQUIREMENTS.md`/split archives; re-derive archived roadmap; arm/remove `.planning/.gsd-allow-shrink` solely before `>60%` `ROADMAP.md` shrink (`0` `W019`); enrich `MILESTONES.md`/repair `STATE.md`.
4. Tag if `git.create_tag`; `/gsd-new-milestone` commit; revert noise; report `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`).

# `goal_report`
Submit `goal_report` `complete` once all 6 checks and repairs verify cleanly with honest `EXTERNAL`/deferrals; `blocked` solely on external blockers or unresolved gates.

Done when: all 6 drift checks, `state.validate --strict` (`valid === true` + `scope === "complete"`), YAML `status:`, and `fails_when` pass, milestone closes cleanly, `EXTERNAL`/deferrals are honest, and `goal_report` is submitted.
```
