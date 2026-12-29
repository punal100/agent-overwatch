# plan-phase -- Plan-Only Spec, Discussion & Verified Plan Check

**When to use:** Running a strict plan-only `@opengsd/gsd-core` pass through `/gsd-plan-phase` and `gsd-plan-checker` with zero product-code edits (edit only Line 2).

```text
/goal # Mission -- Plan-Only Phase Preparation
Phase: [PHASE_OR_SCOPE] | Workstream: [NAMED_WORKSTREAM_OR_FLAT]

Produce a checked, executable GSD plan for Line-2 phase without modifying product code, following `AGENTS.md`, `orchestrating-gsd`, `improving-autonomously`, `.planning/STATE.md`, and `.agents/local/checklist.md`.

# Step 0 -- Ground & Research
- Resume from `.planning/{STATE.md,ROADMAP.md,REQUIREMENTS.md,config.json}` and `git log --oneline -15`. Check `workstream list --raw`; keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode, pinning `GSD_WORKSTREAM` + `--ws` only for a named stream.
- Verify library signatures and codebase conventions via `Context7` MCP -> official docs -> read-only subagents returning `<= 20`-line summaries.

# Step 1 -- Load Native Plan Workflow & Check Plans
1. Load native workflows first: OpenCode `skill` (`gsd-plan-phase`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-plan-phase/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/plan-phase.md` or MCP `gsd://workflows/plan-phase.md`.
2. Self-create the phase via `/gsd-phase` if missing, ensure `SPEC.md` and `CONTEXT.md` are locked (`skip_discuss: false`), and run `/gsd-plan-phase N` with `gsd-plan-checker` passing (max `3` checker rounds).
3. Author executable automated verification commands and falsifiable `fails_when` checks for every machine-testable requirement, reserving manual checks strictly for genuine external or operator-only gates.

# Step 2 -- Commit Planning Artifacts & Report
- Keep product code untouched and commit `.planning/` plan artifacts with concise technical Conventional Commits (`type(scope): summary`).
- Verify `state.validate --strict` and submit `goal_report` `complete` when registered (otherwise end with a concise summary of plan waves, automated proof commands, and external gates).

Done when: `PLAN.md` passes `gsd-plan-checker` with falsifiable automated checks, zero product-code diffs, and final summary or `goal_report` is emitted.
```
