# goal-plan — Plan-Only GSD Research & Planning

**When to use:** Researching, specifying, and pre-planning upcoming phases or a parallel milestone inside an isolated GSD workstream (edit only Line 2 `Target:` and `Workstream:`) strictly for planning artifacts in a T3 Code thread (recommended harness: `antigravity` or `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`).

```text
/goal # Mission — Research & Patch-Ready Planning Only
Target: [PHASES_OR_MILESTONE] | Workstream: [none | workstream-name]

Produce plan-checked `CONTEXT.md`, `RESEARCH.md`, `PLAN.md`, and (for UI) `UI-SPEC.md` + refs for Line-2 target. Follow `AGENTS.md` Layer-1 rules (3-tier research, parallel `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`. Keep strictly plan-only -- reserve code edits, builds, tests, servers, and `/gsd-execute-phase`/`/gsd-autonomous` for execution goals.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; scratch in `.cache/`.
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files first. `1` writer/worktree; rerun garbled subagents.
- If Line 2 names a stream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY`, write solely under `.planning/workstreams/`, pass space-form `--ws` to every GSD call (flat `.planning/`, `PROJECT.md`, `active-workstream`, sibling streams read-only; disjoint phase band; stream `config.json`). If `none`, omit `--ws`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- Split oversized phases (`/gsd-mvp-phase` + `--chunked`); run `/gsd-plan-phase` (`--research`, `--reviews`, `--gaps`), separating researcher, planner, checker.

# Per-Phase Planning Loop
For each targeted incomplete phase in order:
1. Reconcile `ROADMAP.md`, active reqs, `STATE.md`, artifacts, source, research; verify disk paths & 6-Point Drift/`W019` (`NN-slug`, h1-h3 window, clean `gsd-tools.cjs`: `state.validate --strict` checking `valid === true` + `scope === "complete"`, `validate consistency`/`health`, `check verify-failure-directions`, `audit-open`, `init manager`; deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag).
2. Refresh `RESEARCH.md` via 3-tier research (`Context7`/`ctx7` -> docs -> `websearch`) + `gsd-phase-researcher`; verify reference repos against official docs.
3. Author `CONTEXT.md` + patch-ready `PLAN.md` (target files, anchors, types/contracts, logic, verify cmds + `fails_when` + binary evidence, YAML `status:` `VERIFICATION.md`, rollback points, overlap risks, honest `EXTERNAL` rows).
4. **UI Phases:** `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); `UI-SPEC.md`; Image Gen/Edit refs solely for new/changed surfaces (prototype = layout; generated = visual target); embed Playwright diff steps.
5. Loop `gsd-plan-checker` to zero gaps (`/gsd-plan-phase --gaps` plan-only); **2-Fail Breaker** after 2-3 failures via fresh Planner.
6. Commit planning files atomically per phase (`git add` explicit paths; clean `git status --short`; sibling streams untouched).

# Deliverable & `goal_report`
Report plans, `gsd-plan-checker` verdicts, critical path/parallelizable slices, and `EXTERNAL`/deferrals. Submit `goal_report` `complete` (`blocked` solely on external blockers).

Done when: phases have committed `CONTEXT.md`, `RESEARCH.md`, `UI-SPEC.md`/refs, `fails_when`-complete `PLAN.md`, `state.validate --strict` (`valid === true` + `scope === "complete"`), passing `gsd-plan-checker`, clean `git status --short`, sibling streams untouched, and `goal_report` submitted.
```
