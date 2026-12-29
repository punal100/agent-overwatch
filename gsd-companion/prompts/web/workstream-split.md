# workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Partitioning sequential or monolithic planned phases into strictly file-disjoint parallel `/gsd-workstreams` (`--ws <name>` space-form) while preserving Step-1 native `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` discipline (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Phases / Scope: [PHASE_RANGE_OR_ALL]

Assume the active locked project and Drive mirror; ground in `AGENTS.md`, `.planning/STATE.md`, and standing `.agents/local/checklist.md`. Partition the Line-2 phases/scope into file-disjoint parallel `/gsd-workstreams` ready for isolated worktree fan-out, holding mutations until the partition is approved (or dispatching `goal-workstream-split` if explicitly authorized). Emit an exact mutation ledger on any tool-call cap.

Partition & Migration Steps:
1. **Pre-flight & 3-dimension dependency check:** Run 1 compound read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.planning/{ROADMAP.md,STATE.md,config.json}`, active requirements, `.planning/phases/` plans, T3 threads (full IDs), `t3_queue`, and `.agents/local/models.json`. Run `/gsd-manager --analyze-deps` (file overlap, API/schema dependencies, data flow) plus `/gsd-phase` CRUD or `/gsd-mvp-phase` SPIDR splitting where phases bundle unrelated concerns. Flag any unsettled flat worktrees that must merge or settle first (`1` writer on root checkout).
2. **Design file-disjoint streams preserving GSD discipline:** Propose `N` strictly file-disjoint streams keeping completed baseline in origin (`none` code-reserved, `milestones` convention-reserved), preserving globally unique `NN` phase numbers plus in-flight `SPEC.md`, `CONTEXT.md`, `SUMMARY.md`, `VERIFICATION.md`, and receipt files via `git mv`, keeping 1:1 phase and `REQUIREMENTS.md` ownership, and confirming every split stream preserves Step-1 native `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` (`skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`).
3. **Execute cleanly when authorized:** On a clean default branch with flat worktrees settled, dispatch plain column-0 `goal-workstream-split` (`Drive _AI/Prompts/ALL-T3-GOALS.md`, `<= 3,500` chars, verbatim `modelSelection`) -> verify `ambiguous_matches` = `0`, `state.validate --strict` (`valid === true && scope === "complete"`), `validate.consistency`, `validate.health`, `workstream.progress` (`0` errors, `0` `W019`, outer `.planning/.gsd-allow-shrink` deleted if unconsumed), `.planning/active-workstream` cleared and gitignored -> fan out `N` idle pinned worktrees (`GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, explicit repo-root checklist pointer or tracked `docs/reference/standing-checklist.md`) -> sync `planning/` single-flight to Drive. Hold `git push`, tags, deletes, and paid spend.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and worktrees, then report the `N`-stream partition, 3-dimension disjointness proof, unsettled worktrees, and either approval prompt or verified split results (`valid` + `scope`).

Done when: Line-2 phases map to file-disjoint `/gsd-workstreams` preserving `NN`, `SPEC.md`/`CONTEXT.md`, and 1:1 requirements, and either the partition awaits approval or `goal-workstream-split` passes (`valid === true && scope === "complete"`, `0` `W019`) under `Verified against:`.
```
