# goal-ask-first — Research-First Spec & Discussion Before Editing

**When to use:** Running research-first (`Context7` -> official docs -> `websearch`) upfront `/gsd-spec-phase` and `/gsd-discuss-phase` to lock boundaries, must-NOT exclusions, and `D-NN` decisions before any planning or code edits begin (edit only Line 2).

```text
/goal # Mission -- Research-First Spec & Discussion Gate
Goal: [FEATURE_OR_FIX_SCOPE] | Workstream: [WS_OR_MAIN]

Run research-first specification and discussion for the Line-2 goal inside the Line-2 workstream, pausing cleanly for operator sign-off before planning or implementation edits begin. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Pinning & Read-Only Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when Line 2 names a workstream (keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` untouched on parallel branches).
- Keep all production source files strictly read-only during this gate; commit solely spec, research, and discussion artifacts once verified.

# Step 1 -- 3-Tier Research & Feasibility Verification
1. Inspect affected codebase entrypoints, active `REQUIREMENTS.md`, active `docs/reference/requirements/operator-words*.md` shards, and relevant `docs/research/` reports via compact read-only scouts (`<= 20`-line summaries).
2. Run 3-tier local research: `Context7` MCP (or pre-installed global `ctx7` CLI fallback) -> official docs and changelogs -> `websearch`, checking explicit counter-evidence and runtime constraints. Treat training weights strictly as a hypothesis and wrap quoted external excerpts in fresh random 8-char `DATA_RAND_START` / `DATA_RAND_END` delimiters.

# Step 2 -- Native `/gsd-spec-phase` & `/gsd-discuss-phase`
1. Execute `/gsd-spec-phase` scoring Goal (`35%`), Boundary (`25%`), Constraint (`20%`), and Acceptance (`20%`) until ambiguity is `<= 0.20`; complete Step `5.5` edge-case probes and Step `5.6` must-NOT exclusion probes explicitly ruling out impossible targets or unrequested redesigns, plus falsifiable `fails_when` acceptance signals.
2. Execute `/gsd-discuss-phase` authoring genuine `CONTEXT.md` (`D-NN` numbered decisions, canonical refs, `## Deferred Ideas`) and `DISCUSSION-LOG.md` while keeping `workflow.skip_discuss: false`.
3. Validate via `gsd-tools.cjs query state.validate --strict` confirming `valid === true && scope === "complete"`, commit spec and discussion artifacts atomically (`git add` explicit paths), and pause cleanly as an awaited checkpoint presenting options, tradeoffs, and locked `D-NN` decisions before any planning or code edits.

Done when: 3-tier research, `SPEC.md` (`ambiguity <= 0.20`, edge + must-NOT probes, `fails_when`), `CONTEXT.md` (`D-NN` + `## Deferred Ideas`), `DISCUSSION-LOG.md`, `state.validate --strict` (`valid === true && scope === "complete"`), zero code edits, atomic commit, and awaited-checkpoint `goal_report` complete.
```
