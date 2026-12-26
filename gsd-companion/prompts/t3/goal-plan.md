# goal-plan — Plan-Only GSD Research & Planning

**When to use:** Researching, specifying, and pre-planning upcoming phases or a parallel milestone inside an isolated GSD workstream (edit only Line 2 `Target:` and `Workstream:`) strictly for planning artifacts in a T3 Code thread (recommended harness: `antigravity` or `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`).

```text
/goal # Mission — Research & Patch-Ready Planning Only
Target: [PHASES_OR_MILESTONE] | Workstream: [none | workstream-name]

Produce plan-checked `CONTEXT.md`, `RESEARCH.md`, `PLAN.md`, and (for UI) `UI-SPEC.md` + visual refs for Line-2 target. Follow `AGENTS.md` Layer-1 rules (3-tier research, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets). Keep strictly read-only/plan-only — reserve code edits, builds, tests, servers, and `/gsd-execute-phase` or `/gsd-autonomous` for an execution goal.

# Step 0 — Resume, Dirty-Tree & Workstream Isolation
- Cold resume from `.planning/STATE.md` + `git log --oneline -15`; **Setup Dirty-Tree Reconciliation:** if `git status --short` is dirty at startup, run a fresh read-only Verifier subagent to audit and commit/revert carried-over files first.
- Keep `1` writer at a time; rerun missing/garbled subagent results and verify first.
- If Line 2 names a workstream, write solely under `.planning/workstreams/` and pass `--ws` to every GSD command (flat `.planning/`, `.planning/active-workstream`, and sibling workstreams read-only). If `none`, omit `--ws`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- Use `/gsd-plan-phase` (`--research`, `--reviews`, `--gaps`), separating `gsd-phase-researcher`, `gsd-planner`, and `gsd-plan-checker`.

# Per-Phase Planning Loop
For each targeted incomplete phase in order:
1. Reconcile `ROADMAP.md`, active reqs, `STATE.md`, artifacts, source, and flat research; verify disk paths and 6-Point Drift/`W019` (`NN-slug`, h1-h3 window, clean `gsd-tools.cjs` `validate consistency`/`validate health`/`audit-open`/`init manager`; deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag).
2. Refresh `RESEARCH.md` via 3-tier research (`Context7` -> official docs -> `websearch`) + `gsd-phase-researcher`; verify reference repos against official docs.
3. Author `CONTEXT.md` + patch-ready `PLAN.md` (target files, code anchors, types/contracts, concrete logic, verification commands + binary evidence, rollback points, overlap risks, honest `EXTERNAL` rows: gate, reason, exact unblock command, owner).
4. **UI Phases:** Load UI skills (`ui-ux-pro-max`, `frontend-design`, `webapp-testing`), honor tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`), write `UI-SPEC.md`, generate Image Gen/Edit MCP refs solely for materially new/changed surfaces (prototype = layout/content truth; generated = visual quality target), embed Playwright visual diff steps in `PLAN.md` (separate gate from functional tests).
5. Loop `gsd-plan-checker` until zero gaps (`/gsd-plan-phase --gaps` plan-only); apply **2-Fail Escalation Breaker** after 2–3 failures via fresh Planner root-cause re-research.
6. Commit planning files atomically per phase (`git add` explicit paths; clean `git status --short`; sibling workstreams untouched).

# Deliverable & `goal_report`
Report plans, `gsd-plan-checker` verdicts, critical path/parallelizable slices, and `EXTERNAL`/deferrals. Call `goal_report` `complete` for planning completion (implementation pending); `blocked` solely for external blockers with evidence.

Done when: targeted phases have committed `CONTEXT.md`, fresh `RESEARCH.md`, `UI-SPEC.md`/refs as needed, and passing `gsd-plan-checker` verdicts with clean `git status --short`, sibling workstreams untouched, and `goal_report` submitted.
```
