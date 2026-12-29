# guided-phase -- Guided GSD Delivery With Operator Checkpoints

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery inside a workstream-isolated T3 Code thread that pauses cleanly at spec, scope, milestone, and external decision checkpoints.

```text
/goal # Mission -- Guided Phase Delivery
Deliver active requirements via `@opengsd/gsd-core` following `AGENTS.md`, `orchestrating-gsd`, `.planning/STATE.md`, and `.agents/local/checklist.md`, pausing for operator decisions at major boundaries.

# Step 0 -- Resume & Worktree Check
- Resume from `.planning/STATE.md` and `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via repo root.
- Confirm idle worktree (1 writer/worktree, 1 on root, ephemeral ports). Check `workstream list --raw`; keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode, pinning `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws` only for a named workstream.
- Delegate multi-file reads and independent verification (`edit: deny`) to subagents returning `<= 20`-line summaries.

# Step 1 -- Load Native Workflow & Execute With Checkpoints
1. Load native GSD workflow first: OpenCode `skill` (`gsd-progress` or `gsd-execute-phase`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/antigravity/gsd-core/workflows/progress.md` + `SKILL.md` or MCP `gsd://workflows/progress.md`.
2. Execute approved plans cleanly via `/gsd-execute-phase N`, `/gsd-quick --discuss --validate` (when operator is present), or `/gsd-fast`, fixing root causes before re-running broad sweeps.
3. Pause cleanly and ask the operator before locking new `/gsd-spec-phase` or `/gsd-discuss-phase` scope, resolving scope-changing `gaps_found`, closing a milestone, adding any blocking startup gate, or running `EXTERNAL` gates.

# Step 2 -- Verify & Report
- Use concise technical Conventional Commits (`type(scope): summary`) describing only the code or documentation change.
- Verify `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gsd-tools check verify-failure-directions N --raw`, `state.validate --strict` (`valid === true && scope === "complete"`), and clean `git status --short`.
- Submit `goal_report` `complete` when registered (or end with a concise summary of verified proof, Automatable vs External counts, and checkpoint options when paused).

Done when: approved slices pass on `HEAD` with fresh `VERIFICATION.md` and final summary or `goal_report` is emitted, or session pauses cleanly at an explicit operator checkpoint.
```
