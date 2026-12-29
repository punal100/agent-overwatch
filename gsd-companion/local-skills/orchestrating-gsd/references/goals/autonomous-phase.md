# autonomous-phase -- Deliver Planned Phases End-to-End

**When to use:** Pure 1-click autonomous `@opengsd/gsd-core` phase delivery inside a workstream-isolated T3 Code thread with Step-1 native workflow loading and verified `HEAD` receipts.

```text
/goal # Mission -- Autonomous Phase Delivery
Deliver open requirements end-to-end via `@opengsd/gsd-core` following `AGENTS.md`, `orchestrating-gsd`, `improving-autonomously`, `.planning/STATE.md`, and `.agents/local/checklist.md`.

# Step 0 -- Resume & Worktree Check
- Resume from `.planning/STATE.md` and `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via repo root.
- Confirm idle worktree (1 writer/worktree, 1 on root, ephemeral ports). Check `workstream list --raw`; keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode, pinning `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws` only for a named workstream.
- Keep root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned; delegate multi-file reads and independent verification (`edit: deny`) to subagents returning `<= 20`-line summaries.

# Step 1 -- Load Native Workflow & Execute
1. Load native GSD workflow first: OpenCode `skill` (`gsd-autonomous` or `gsd-progress`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/antigravity/gsd-core/workflows/autonomous.md` + `SKILL.md` or MCP `gsd://workflows/autonomous.md`.
2. Self-create missing phases via `/gsd-phase`, then drive via `/gsd-autonomous --only N --text` or `/gsd-progress --next --auto` (Tier 2 `/gsd-quick --validate`, Tier 3 `/gsd-fast`; cap `/gsd-ui-review` at max `2` polish rounds).
3. Fix failing root causes before re-running broad sweeps.
4. Route `stale` to `/gsd-execute-phase N --no-transition`, `gaps_found` to `--gaps --auto` -> `--gaps-only --no-transition` -> `/gsd-audit-fix --max 10 --severity all`, and unattended `human_needed` via `improving-autonomously`.

# Step 2 -- Verify & Report
- Use concise technical Conventional Commits (`type(scope): summary`) describing only the code or documentation change.
- Verify `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gsd-tools check verify-failure-directions N --raw`, `state.validate --strict` (`valid === true && scope === "complete"`), and clean `git status --short`.
- Submit `goal_report` `complete` when registered; otherwise end with a concise summary of Automatable vs External counts and verified proof.

Done when: Step-1 workflow loads, all automatable gates pass on `HEAD` with fresh `VERIFICATION.md`, clean `git status`, and final summary or `goal_report` is emitted.
```
