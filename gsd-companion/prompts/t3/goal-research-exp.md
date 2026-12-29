# goal-research-exp — Autonomous Time-Boxed R&D & Experimentation Loop

**When to use:** Running Step-1 native workflow loading + a generic, time-boxed `@opengsd/gsd-core` experimentation loop inside an isolated `exp-` workstream with a validated `/gsd-quick --discuss --validate` (or `--full`) contract, Gate-First check, Fresh-HEAD baseline vs candidate proof, and evergreen `docs/research/` capture (edit only Line 2).

```text
/goal # Mission -- Time-Boxed R&D & Experimentation Loop
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Run a time-boxed, isolated `@opengsd/gsd-core` experimentation loop testing Line-2 hypothesis within Line-2 budget. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`), and any active opt-in profile.

# Step 0 -- Load Native Workflow, Isolation & Gate-First Pre-Flight
- Load native GSD workflow first: OpenCode `skill` (`gsd-quick` or `gsd-quick-batch`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-quick/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/quick.md` or MCP `read_resource` `gsd://workflows/quick.md`.
- Cold resume from stream `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer (`1` writer/worktree, ephemeral per-run ports).
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` to the `exp-` stream (`skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`, `planning.pr_strict: true`), leaving root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams untouched.
- Verify higher-priority blocking requirement/wiring gates are green or staffed (Gate-First) and `job.headSha === HEAD` before every run (Fresh-HEAD). Keep scratch inside `.cache/research-exp/`.

# Step 1 -- Validated Discuss Contract & Forensic Gap Audit
1. Lock a `/gsd-quick --discuss --validate` (or `--full`) contract BEFORE running variants: hypothesis, baseline metric, Line-2 budget, must-NOT boundaries, `fails_when` (`check verify-failure-directions N --raw`), rollback plan, and promotion vs abandon criteria.
2. Audit live code against active `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/` (`SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED`).
3. Run 3-tier local research (`Context7`/`ctx7` -> official docs -> `websearch`) to design falsifiable A/B/C variants.

# Step 2 -- Execute, Benchmark & Keep or Revert
1. Run scoped variants (`1` writer, or `/gsd-quick-batch --research --validate --ws`), measuring real baseline vs candidate outputs on `HEAD` (recording non-local hardware gates as `EXTERNAL`).
2. Revert losers via `/gsd-undo`; graduate winning `.cache/` scripts into primary-runner/CI `tests/`; commit winners atomically (`git add` explicit paths; clean `git status --short`; technical Conventional Commits omitting model/provider names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers).
3. Log verified metrics, citations, and dead ends in evergreen `docs/research/` (updating `docs/research/README.md`).
4. Confirm `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `fails_when`, and `state.validate --strict` (`valid === true && scope === "complete"`), ready for `/gsd-pr-branch` (hold `git push`/merges), and submit `goal_report` `complete`.

Done when: Step-1 workflow loads, `/gsd-quick --discuss --validate` contract (`skip_discuss: false`), Gate-First + Fresh-HEAD proof, keep/revert cleanup, `docs/research/` report, `verification.status === "passed"`, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, and `goal_report` complete.
```
