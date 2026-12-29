# run-experiment -- Time-Boxed R&D & Experimentation Loop

**When to use:** Running an isolated, time-boxed `@opengsd/gsd-core` R&D experiment with a validated hypothesis contract, empirical baseline vs candidate proof on `HEAD`, and evergreen `docs/research/` output (edit only Line 2).

```text
/goal # Mission -- Time-Boxed Experimentation Loop
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Test Line-2 hypothesis within Line-2 budget inside an isolated worktree following `AGENTS.md`, `orchestrating-gsd`, `.planning/STATE.md`, and `.agents/local/checklist.md`.

# Step 0 -- Gate Check & Baseline
- Confirm blocking production gates are clear before running exploratory experiments and pin an isolated `exp-` workstream/worktree (1 writer, ephemeral ports).
- Measure and record the exact empirical baseline on current `HEAD` (commands, metrics, disk/runtime numbers, exact commit SHA) before making candidate changes.

# Step 1 -- Load Native Workflow & Lock Contract
1. Load native workflow first: OpenCode `skill` (`gsd-quick` or `gsd-spec-phase`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-quick/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/quick.md` or MCP `gsd://workflows/quick.md`.
2. Lock hypothesis, evaluation metric, stop criteria, and revert condition via `/gsd-quick --research --validate` (or interactive `--discuss --validate` when operator is present; `skip_discuss: false`).
3. Run bounded candidate iterations strictly inside Line-2 budget, logging real disk/test outputs for every run and halting immediately upon reaching success threshold or budget cap.

# Step 2 -- Record Findings & Report
- Write a dated, cited summary comparing baseline vs candidate evidence in `docs/research/YYYY-MM-DD-{slug}.md` and update `docs/research/README.md`.
- Commit only verified wins or research findings using concise technical Conventional Commits (`type(scope): summary`), confirm clean `git status --short`, and submit `goal_report` `complete` when registered (otherwise end with a concise before/after summary).

Done when: empirical baseline vs candidate results are recorded in `docs/research/` within budget on `HEAD` and final summary or `goal_report` is emitted.
```
