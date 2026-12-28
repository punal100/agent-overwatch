# goal-research-exp — Autonomous Time-Boxed R&D & Experimentation Loop

**When to use:** Running a generic, time-boxed `@opengsd/gsd-core` experimentation loop inside an isolated `exp-` workstream with a lightweight `/gsd-quick --discuss` contract, Gate-First check, Fresh-HEAD baseline vs candidate proof, and evergreen `docs/research/` capture (edit only Line 2).

```text
/goal # Mission -- Time-Boxed R&D & Experimentation Loop
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Execute a time-boxed, isolated `@opengsd/gsd-core` experimentation loop testing the Line-2 hypothesis within the Line-2 budget. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, `.agents/local/checklist.md`, and any active repo opt-in profile.

# Step 0 -- Isolation, Gate-First & Fresh-HEAD Pre-Flight
- Cold resume from stream `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` to the dedicated `exp-` stream (`workflow.use_worktrees: false`, `skip_discuss: false`, `planning.pr_strict: true`), keeping root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams untouched.
- Verify higher-priority blocking requirement and wiring gates are green or staffed before spending compute (Gate-First rule), and verify `job.headSha === HEAD` before every benchmark or experiment run (Fresh-HEAD rule). Keep scratch strictly inside `.cache/research-exp/`.

# Step 1 -- Lightweight Discuss Contract & Forensic Gap Audit
1. Lock a lightweight `/gsd-quick --discuss` contract BEFORE running variants: exact hypothesis, baseline metric, Line-2 budget cap, explicit must-NOT boundaries, falsifiable `fails_when` (`check verify-failure-directions`), rollback plan, and crisp promotion vs abandon criteria.
2. Audit live runtime code against active `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/`, classifying items `SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED`.
3. Run 3-tier local research (`Context7`/`ctx7` -> official docs -> `websearch`) to design falsifiable A/B/C candidate variants.

# Step 2 -- Execute, Measure Baseline vs Candidate & Keep or Revert
1. Run scoped variants (`1` writer, or `/gsd-quick-batch --research --validate --ws` for disjoint variants), measuring real baseline vs candidate outputs on exact current `HEAD` (recording any non-local hardware dependencies honestly as `EXTERNAL`).
2. Revert non-winning variants cleanly via `/gsd-undo`; graduate winning reusable `.cache/` scripts into primary-runner and CI-wired `tests/`; commit winners atomically (`git add` explicit paths; clean `git status --short`).
3. Log verified baseline vs candidate measurements, citations, and dead ends in evergreen `docs/research/` (updating `docs/research/README.md`).
4. Verify YAML `status:` on `VERIFICATION.md`, `fails_when`, and `state.validate --strict` (`valid === true && scope === "complete"`), mark winning branch ready for `/gsd-pr-branch` (holding `git push` and merges for approval), and submit `goal_report` `complete`.

Done when: `/gsd-quick --discuss` contract (`skip_discuss: false`), Gate-First + Fresh-HEAD baseline vs candidate proof, keep/revert cleanup, evergreen `docs/research/` report, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, and `goal_report` complete.
```
