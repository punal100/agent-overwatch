# goal-plan — Plan-Only GSD Research, Spec, Discussion & Plan Check

**When to use:** Running Step-1 native workflow loading + a strict plan-only `@opengsd/gsd-core` pass invoking `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` -> `gsd-plan-checker` (Dimensions `7`/`7b`/`11`) with zero implementation edits and `skip_discuss: false` (edit only Line 2).

```text
/goal # Mission -- Plan-Only GSD Spec, Discuss & Plan Check
Phase / Scope: [PHASE_OR_SCOPE] | Workstream: [WS_OR_MAIN]

Produce verified, plan-checked `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `PLAN.md` for Line-2 phase/scope inside Line-2 workstream with strictly zero implementation edits. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`).

# Step 0 -- Resume, Pinning & Plan-Only Boundary
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; keep scratch in `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when scoped (keep root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams read-only).
- Keep production source, builds, tests, and `/gsd-execute-phase` strictly out of scope; confirm `workflow.skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, and `workflow.text_mode: true` in `.planning/config.json`.

# Step 1 -- Load Native GSD Workflows & Execute Planning Pipeline
Load native GSD workflows first: OpenCode `skill` (`gsd-spec-phase`, `gsd-discuss-phase`, `gsd-plan-phase`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `read_resource` `gsd://workflows/{name}.md`. Split oversized phases via `/gsd-mvp-phase` + `--chunked` (`2-3` tasks/plan, `~50%` context). Per target phase:
1. Reconcile `ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, and active `operator-words*.md` shards via compact RO scouts (`<= 20`-line summaries) and compound read-only commands.
2. Run `/gsd-spec-phase` (`ambiguity <= 0.20`, Step `5.5` edge + Step `5.6` must-NOT exclusions).
3. Run `/gsd-discuss-phase` locking genuine `CONTEXT.md` (`D-NN`, canonical refs, `## Deferred Ideas`) and `DISCUSSION-LOG.md`.
4. Run `/gsd-plan-phase` (`--research`) using `Context7`/`ctx7` -> official docs -> `websearch` to author `RESEARCH.md` and patch-ready `PLAN.md` (target files, live production wiring, primary-runner/CI tests, `fails_when`, YAML `status:` + `covered_digest` verification plan, rollbacks, honest `EXTERNAL` rows).
5. Run `gsd-plan-checker` (Dims `7`/`7b`/`11`) to zero blockers (max `3` revision rounds; escalate locked clashes via `REVISION_CONFLICT`).

# Step 2 -- Validate, Commit & Report
Run `state.validate --strict` (`valid === true && scope === "complete"` on active phases), `validate consistency`, `validate health`, and `check verify-failure-directions N --raw` (`fails_when`). Commit planning files atomically (`git add` explicit paths, zero source changes, clean `git status --short`) using clean technical Conventional Commits omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers, and submit `goal_report` `complete` with checker verdicts and slice order.

Done when: Step-1 workflows load, committed `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `fails_when`-complete `PLAN.md` pass `gsd-plan-checker` (Dims `7`/`7b`/`11`) and `state.validate --strict` (`valid === true && scope === "complete"`) with zero source edits, `skip_discuss: false`, and `goal_report` submitted.
```
