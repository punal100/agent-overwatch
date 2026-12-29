# goal-ask-first — Research-First Spec & Discussion Before Editing

**When to use:** Running Step-1 native workflow loading + research-first (`Context7` -> official docs -> `websearch`) upfront `/gsd-spec-phase` and `/gsd-discuss-phase` to lock boundaries, must-NOT exclusions, and `D-NN` decisions before any planning or code edits begin (edit only Line 2).

```text
/goal # Mission -- Research-First Spec & Discussion Gate
Goal: [FEATURE_OR_FIX_SCOPE] | Workstream: [WS_OR_MAIN]

Run research-first spec and discussion for the Line-2 goal inside the Line-2 workstream, pausing for operator sign-off before planning or code edits. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`).

# Step 0 -- Resume, Pinning & Read-Only Guard
- Resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when Line 2 names a workstream (leave root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` untouched on parallel branches).
- Keep production source files read-only; commit solely spec, research, and discussion artifacts once verified using technical Conventional Commits omitting model/provider names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers.

# Step 1 -- Load Native GSD Workflows & 3-Tier Research
1. Load native GSD workflows first: OpenCode `skill` (`gsd-spec-phase`, `gsd-discuss-phase`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.
2. Inspect affected codebase entrypoints, active `REQUIREMENTS.md`, active `docs/reference/requirements/operator-words*.md` shards, and relevant `docs/research/` reports via compact read-only scouts (`<= 20`-line summaries) and compound read-only commands.
3. Run 3-tier research: `Context7` MCP (or global `ctx7` CLI fallback) -> official docs/changelogs -> `websearch` with counter-evidence and runtime constraints; treat training weights as hypothesis and wrap quoted external excerpts in fresh random 8-char `DATA_RAND_START` / `DATA_RAND_END` delimiters.

# Step 2 -- Native `/gsd-spec-phase` & `/gsd-discuss-phase`
1. Run `/gsd-spec-phase` scoring Goal (`35%`), Boundary (`25%`), Constraint (`20%`), Acceptance (`20%`) until ambiguity `<= 0.20`; complete Step `5.5` edge-case & Step `5.6` must-NOT probes ruling out impossible targets or unrequested redesigns, plus falsifiable `fails_when` signals.
2. Run `/gsd-discuss-phase` writing genuine `CONTEXT.md` (`D-NN` decisions, canonical refs, `## Deferred Ideas`) & `DISCUSSION-LOG.md` with `workflow.skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`.
3. Validate via `gsd-tools.cjs query state.validate --strict` (`valid === true && scope === "complete"`), commit spec/discussion artifacts atomically (`git add` explicit paths; clean technical Conventional Commit), and pause as an awaited checkpoint presenting options, tradeoffs, and locked `D-NN` decisions.

Done when: Step-1 native workflows load, 3-tier research, `SPEC.md` (`ambiguity <= 0.20`, edge + must-NOT probes, `fails_when`), `CONTEXT.md` (`D-NN` + `## Deferred Ideas`), `DISCUSSION-LOG.md`, `state.validate --strict` (`valid === true && scope === "complete"`), zero code edits, atomic commit, and awaited-checkpoint `goal_report` complete.
```
