# experiment-launch — Launch Parallel Autonomous R&D & Experimentation Workstream

**When to use:** Launching a time-boxed, isolated experimentation workstream with Step-1 native workflow loading, a validated `/gsd-quick --discuss --validate` (or `--full`) or `/gsd-spec-phase` hypothesis and stop-criterion contract, Gate-First check, and Fresh-HEAD baseline proof (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Assume the active locked project and Drive mirror; ground in `AGENTS.md`, `.planning/STATE.md`, and standing `.agents/local/checklist.md`. Launch an isolated, time-boxed experimentation workstream for Line-2 hypothesis and budget using `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md` with zero bypass of discussion contracts. Emit a mutation ledger on any cap.

Experiment Launch Steps:
1. **Gate-First, Fresh-HEAD & pre-flight:** Run 1 compound read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.planning/{STATE.md,config.json}`, `.planning/workstreams/`, `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate health`), global `t3_thread_list`, `t3_queue`, and `.agents/local/models.json`. Confirm higher-priority blocking gates are green or staffed (Gate-First), verify `job.headSha === HEAD` (Fresh-HEAD), and run provider-health preflight + `60s` backoff before bulk fan-out.
2. **Pre-create isolated `exp-` stream (`skip_discuss: false`):** Pre-create a file-disjoint `exp-` stream on default branch with gitignored `.planning/active-workstream`, root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned, and stream `config.json` setting `skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`, `research: true`, `verifier: true`. Fork `1` idle worktree (`1` writer, ephemeral ports) pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, and repo-root `.agents/local/` pointer.
3. **Require Step-1 native loading & validated contract:** Dispatch plain column-0 `goal-research-exp` (`<= 3,500` chars, verbatim `modelSelection` honoring global `sessionCaps.maxActiveFrontierSessions: 1`) requiring Step-1 native GSD workflow loading and a `/gsd-quick --discuss --validate` (or `--full`) / `/gsd-spec-phase` contract FIRST -- baseline metric, Line-2 budget, must-NOT boundaries, `fails_when`, and promotion vs abandon criteria.
4. **Sandbox & evergreen persistence:** Confirm thread is `running`, scratch stays inside `.cache/research-exp/`, results log baseline-vs-candidate measurements and dead ends in evergreen `docs/research/`, winners route via `/gsd-pr-branch`, losers revert via `/gsd-undo`. Hold `git push`, merges, tags, deletes, and paid spend.

Open your reply with `Verified against:` listing checked paths, short HEAD SHA, full thread ID, and worktree/workstream names, then report Gate-First/Fresh-HEAD status, `exp-` config (`skip_discuss: false`), promotion/abandon criteria, dispatched thread, and mutation ledger.

Done when: Gate-First + Fresh-HEAD + `state.validate --strict` (`valid === true && scope === "complete"`) pass, `exp-` stream is isolated with `skip_discuss: false`, `goal-research-exp` (`<= 3,500` chars) is `running` with Step-1 native loading + validated contract, and evidence appears under `Verified against:`.
```
