# goal-auto — Automated GSD Delivery

**When to use:** Pure 1-click unattended autonomous `@opengsd/gsd-core` delivery loop in a T3 Code thread (recommended harness: `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json` and active context monitoring).

```text
/goal # Mission — Automated GSD Delivery
Run `/gsd-autonomous` until all incomplete phase requirements pass verification. Follow `AGENTS.md` Layer-1 rules (3-tier research, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Resume, Dirty-Tree & Subagents
- Cold resume from `.planning/STATE.md` + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/` archive).
- **Setup Dirty-Tree Reconciliation:** If `git status --short` is dirty at startup, run a fresh read-only Verifier subagent to audit and commit/revert carried-over files first.
- Keep `1` writer at a time; rerun missing/garbled subagent results and verify first. Pause solely on structural operator GSD gates.

# Per-Phase Loop (Verify `.planning/` Disk Paths)
For each incomplete phase:
1. Subagent reads + 3-tier research (`Context7` -> official docs -> `websearch`) -> `CONTEXT.md` + executable `PLAN.md` (binary criteria).
2. **UI Phases:** Load UI skills (`ui-ux-pro-max`, `frontend-design`, `webapp-testing`), honor design tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`), write `UI-SPEC.md`, generate Image Gen/Edit MCP refs solely for materially new/changed surfaces (prototype = layout/content truth; generated = visual quality target), close Playwright/fixture visual diff gaps (separate gate from functional tests).
3. Execute (`1` writer), run verifier/security/Nyquist/UI review, close gaps via `/gsd-plan-phase --gaps`, refresh `stale` via `/gsd-execute-phase`.
4. **2-Fail Escalation Breaker:** After 2–3 verifier failures on one issue, escalate to fresh Planner for root-cause re-research/re-planning.
5. Advance solely after verification, visual diff, 6-Point Drift Audit, and clean `git status --short`.

# 6-Point Drift Audit & Milestone Close
Audit every advance/close: (1) `NN-slug` dirs (`git mv` + ref rewrite) & `W019` root guard (`.planning/ui-reviews/`, `.planning/milestones/`, `.cache/`); (2) `ROADMAP.md`/Progress/`STATE.md` match disk + `### Phase N:` in active h1-h3 window; (3) `*-PLAN.md` pairs with `*-SUMMARY.md`/typed gap; (4) honest `MILESTONES.md` & valid disk paths; (5) recomputed traceability; (6) `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`, `check`) clean, zero `stale`/`phase_dir_not_found`.
Close verified milestones:
1. `/gsd-audit-milestone` + `init manager`; pause on `stale`/unverified (`/gsd-execute-phase` refresh or deferral via `audit-open acknowledge --category ... --milestone ...` + target flag).
2. Confirm `STATE.milestone`; run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`).
3. **4 GSD Quirks:** restore next `REQUIREMENTS.md`/split archives; re-derive overwritten roadmap; arm `.planning/.gsd-allow-shrink` with abs `ROADMAP.md` path then delete untracked; enrich `MILESTONES.md`/repair stale `STATE.md`.
4. Tag strictly at close if `git.create_tag`; `/gsd-new-milestone` atomic commit; revert fixture noise.

# `goal_report`
Re-invoke `/gsd-autonomous` until done. Call `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + typed deferrals; `blocked` solely for genuine external blockers with evidence.

Done when: all requirements verify, visual/GSD/6-point drift gates pass, milestones close with clean `git status --short`, `EXTERNAL`/deferrals are honest, and `goal_report` is submitted.
```
