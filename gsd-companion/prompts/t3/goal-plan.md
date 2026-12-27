# goal-plan — Plan-Only GSD Research & Planning

**When to use:** Researching, specifying, and pre-planning upcoming phases or a parallel milestone inside an isolated GSD workstream (edit only Line 2 `Target:` and `Workstream:`) strictly for planning artifacts in a T3 Code thread (recommended harness: `antigravity` or `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`).

```text
/goal # Mission — Research & Patch-Ready Planning Only
Target: [PHASES_OR_MILESTONE] | Workstream: [none | workstream-name]

Produce plan-checked `CONTEXT.md`, `RESEARCH.md`, `PLAN.md`, and (for UI) `UI-SPEC.md` + visual refs for Line-2 target. Follow `AGENTS.md` Layer-1 rules (3-tier research, parallel `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets). Keep strictly plan-only -- reserve code edits, builds, tests, servers, and `/gsd-execute-phase`/`/gsd-autonomous` for execution goals.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; read `.agents/local/` via root pointer; keep scratch in repo `.cache/`.
- **Dirty-Tree Guard:** On dirty startup tree, run a fresh RO Verifier subagent to audit and commit/revert carried-over files first. Keep `1` writer/worktree; rerun missing/garbled subagents.
- If Line 2 names a workstream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY`, write solely under `.planning/workstreams/`, and pass space-form `--ws` to every GSD call (flat `.planning/`, `PROJECT.md`, `active-workstream`, and sibling streams read-only; disjoint phase band; stream `config.json`). If `none`, omit `--ws`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- Split oversized phases via `/gsd-mvp-phase` + `--chunked`; run `/gsd-plan-phase` (`--research`, `--reviews`, `--gaps`), separating `gsd-phase-researcher`, `gsd-planner`, and `gsd-plan-checker`.

# Per-Phase Planning Loop
For each targeted incomplete phase in order:
1. Reconcile `ROADMAP.md`, active reqs, `STATE.md`, artifacts, source, and research; verify disk paths & 6-Point Drift/`W019` (`NN-slug`, h1-h3 window, clean `gsd-tools.cjs` `validate consistency`/`validate health`/`audit-open`/`init manager`; deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag).
2. Refresh `RESEARCH.md` via 3-tier research (`Context7`/`ctx7` -> official docs -> `websearch`) + `gsd-phase-researcher`; verify reference repos against official docs.
3. Author `CONTEXT.md` + patch-ready `PLAN.md` (target files, anchors, types/contracts, logic, verification commands + binary evidence, YAML `status:` `VERIFICATION.md`, rollback points, overlap risks, honest `EXTERNAL` rows: gate, reason, exact unblock command, owner).
4. **UI Phases:** Load `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; honor tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); write `UI-SPEC.md`; generate Image Gen/Edit MCP refs solely for new/changed surfaces (prototype = layout truth; generated = visual target); embed Playwright visual diff steps in `PLAN.md`.
5. Loop `gsd-plan-checker` until zero gaps (`/gsd-plan-phase --gaps` plan-only); apply **2-Fail Breaker** after 2-3 failures via fresh Planner re-research.
6. Commit planning files atomically per phase (`git add` explicit paths; clean `git status --short`; sibling streams untouched).

# Deliverable & `goal_report`
Report plans, `gsd-plan-checker` verdicts, critical path/parallelizable slices, and `EXTERNAL`/deferrals. Call `goal_report` `complete` for planning completion; `blocked` solely on external blockers.

Done when: targeted phases have committed `CONTEXT.md`, fresh `RESEARCH.md`, `UI-SPEC.md`/refs, and passing `gsd-plan-checker` verdicts with clean `git status --short`, sibling streams untouched, and `goal_report` submitted.
```
