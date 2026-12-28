# experiment-launch — Launch Parallel Autonomous R&D & Experimentation Workstream

**When to use:** Launching a time-boxed, isolated experimentation workstream with a lightweight `/gsd-quick --discuss` or `/gsd-spec-phase` hypothesis and stop-criterion contract, Gate-First check, and Fresh-HEAD baseline proof (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Assume the active locked project and Drive mirror; ground in `AGENTS.md` and `.agents/local/checklist.md`. Launch an isolated, time-boxed experimentation workstream for the Line-2 hypothesis and budget using `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md` with zero bypass of discussion contracts. Emit an exact mutation ledger on any tool-call cap.

Experiment Launch Steps:
1. **Gate-First, Fresh-HEAD & workstream pre-flight:** Run 1 batched read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.planning/{STATE.md,config.json}`, `.planning/workstreams/`, `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate health`), `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`). Confirm higher-priority blocking requirement and wiring gates are green or staffed (Gate-First rule) and stamp target `HEAD` SHA (`job.headSha === HEAD`, Fresh-HEAD rule).
2. **Pre-create isolated `exp-` stream (`skip_discuss: false`):** Pre-create a file-disjoint `exp-` stream on the default branch with gitignored `.planning/active-workstream`, root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned, and stream `config.json` keeping `workflow.use_worktrees: false`, `skip_discuss: false`, `research: true`, and `verifier: true`. Fork `1` isolated worktree pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, and root `.agents/local/` pointer.
3. **Require lightweight hypothesis & stop-criterion contract:** Dispatch `goal-research-exp` (`< 3,600` chars, verbatim `modelSelection`) requiring the worker to lock a lightweight `/gsd-quick --discuss` or `/gsd-spec-phase` contract FIRST -- specifying baseline metric, Line-2 budget cap, must-NOT boundaries, falsifiable `fails_when`, and exact promotion vs abandon criteria before running variants.
4. **Sandbox & evergreen persistence:** Confirm thread reports `running`, scratch stays strictly inside `.cache/research-exp/`, results record real baseline-vs-candidate measurements (including dead ends) into evergreen `docs/research/`, and winning code routes through `/gsd-pr-branch` while losers revert via `/gsd-undo`. Hold `git push`, merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing checked paths, short HEAD SHA, full thread ID, and worktree/workstream names, then report Gate-First/Fresh-HEAD status, `exp-` stream config (`skip_discuss: false`), promotion/abandon criteria, dispatched thread (`modelSelection`), and mutation ledger on cap.

Done when: Gate-First + Fresh-HEAD + `state.validate --strict` (`valid === true && scope === "complete"`) pass, `exp-` workstream is isolated with `skip_discuss: false`, `goal-research-exp` (`< 3,600` chars) is `running` requiring an upfront discuss/spec contract, and evidence appears under `Verified against:`.
```
