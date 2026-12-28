# goal-plan — Plan-Only GSD Research, Spec, Discussion & Plan Check

**When to use:** Running a strict plan-only `@opengsd/gsd-core` pass invoking `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` -> `gsd-plan-checker` (Dimensions `7`/`7b`/`11`) with zero implementation edits and `skip_discuss: false` (edit only Line 2).

```text
/goal # Mission -- Plan-Only GSD Spec, Discuss & Plan Check
Phase / Scope: [PHASE_OR_SCOPE] | Workstream: [WS_OR_MAIN]

Produce verified, plan-checked `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `PLAN.md` for the Line-2 phase/scope inside the Line-2 workstream with strictly zero implementation edits. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Pinning & Plan-Only Boundary
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees; keep scratch inside `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when Line 2 names a workstream (keep root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams read-only).
- Keep all production source files, builds, test runs, and `/gsd-execute-phase` strictly out of scope for this plan-only goal; confirm `workflow.skip_discuss: false` in `.planning/config.json`.

# Step 1 -- Full Planning Pipeline (Zero Bypass)
Split oversized phases via `/gsd-mvp-phase` + `--chunked` (`2-3` tasks per plan targeting `~50%` context). For each targeted phase in order:
1. Reconcile `ROADMAP.md`, active `REQUIREMENTS.md`, `STATE.md`, and active `operator-words*.md` shards via compact read-only scouts (`<= 20`-line summaries).
2. Run `/gsd-spec-phase` confirming ambiguity `<= 0.20` plus Step `5.5` edge-case probes and Step `5.6` must-NOT exclusions.
3. Run `/gsd-discuss-phase` locking genuine `CONTEXT.md` (`D-NN` decisions, canonical refs, `## Deferred Ideas`) and `DISCUSSION-LOG.md`.
4. Run `/gsd-plan-phase` (`--research`) using `Context7`/`ctx7` -> official docs -> `websearch` to author `RESEARCH.md` and patch-ready `PLAN.md` (target files, symbol anchors, live production wiring, permanent primary-runner/CI test coverage, falsifiable `fails_when` criteria, YAML `status:` verification plan, rollback points, and honest `EXTERNAL` rows).
5. Run `gsd-plan-checker` enforcing Dimensions `7` (Context Compliance), `7b` (Scope Reduction), and `11` (Research Resolution) to zero blockers (max `3` bounded revision rounds; escalate locked clashes via `REVISION_CONFLICT`).

# Step 2 -- Validate, Commit & Report
Run `state.validate --strict` (`valid === true && scope === "complete"`), `validate consistency`, `validate health`, and `check verify-failure-directions` (`fails_when`). Commit planning files atomically per phase (`git add` explicit paths, zero source changes, clean `git status --short`), and submit `goal_report` `complete` with `gsd-plan-checker` verdicts and critical-path slice order.

Done when: committed `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `fails_when`-complete `PLAN.md` pass `gsd-plan-checker` (Dims `7`/`7b`/`11`) and `state.validate --strict` (`valid === true && scope === "complete"`) with zero source edits, `skip_discuss: false`, and `goal_report` submitted.
```
