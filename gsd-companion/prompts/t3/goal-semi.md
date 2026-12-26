# goal-semi — Semi-Automated GSD Delivery (4 Checkpoints)

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery loop in a T3 Code thread pausing strictly at 4 explicit operator decision checkpoints (recommended harness: `opencode` or `antigravity` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`).

```text
/goal # Mission — Semi-Automated GSD Delivery
Run `/gsd-autonomous` until all incomplete reqs verify, pausing strictly at the 4 Checkpoints. Follow `AGENTS.md` Layer-1 rules (3-tier research, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Resume, Dirty-Tree & Subagents
- Cold resume from `.planning/STATE.md` + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- **Setup Dirty-Tree Reconciliation:** On dirty `git status --short` at startup, run a fresh read-only Verifier subagent to audit and commit/revert carried-over files first.
- Keep `1` writer at a time; rerun missing/garbled subagents and verify first. Resolve routine choices via 3-tier research; batch one question set per checkpoint.

# 4 Checkpoints (Pause Strictly Here)
1. **True User Decision:** Scope/req change, multi-winner UX, owner tradeoff (cost/licensing/breaking/irreversible), or conflicting reqs.
2. **Scope-Shifting Gap:** Verification gap alters scope, reqs, or approved design.
3. **Milestone Close Gate:** Present `/gsd-audit-milestone` + `init manager` readiness before `/gsd-complete-milestone`.
4. **Operator Deferral:** Record typed deferral (what, why, who, when, closing command) via `audit-open acknowledge --category ... --milestone ...` + target flag, then continue.

# Per-Phase Loop & UI (Verify `.planning/` Paths)
1. Subagent reads + 3-tier research -> `CONTEXT.md` + executable `PLAN.md` (binary criteria).
2. **UI Phases:** Load UI skills (`ui-ux-pro-max`, `frontend-design`, `webapp-testing`), honor tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`), write `UI-SPEC.md`, generate Image Gen/Edit MCP refs solely for materially new/changed surfaces (prototype = layout/content truth; generated = visual quality target), close Playwright/fixture visual diff gaps (separate gate from functional tests).
3. Execute (`1` writer), verify (verifier/security/Nyquist/UI), close gaps via `/gsd-plan-phase --gaps` (Checkpoint 2 if scope shifts), refresh `stale` via `/gsd-execute-phase`.
4. **2-Fail Escalation Breaker:** After 2–3 verifier failures on one issue, escalate to fresh Planner for root-cause re-research/re-planning.

# 6-Point Drift Audit & Milestone Close
Audit every advance/close: (1) `NN-slug` (`git mv` + ref rewrite) & `W019`; (2) `ROADMAP.md`/Progress/`STATE.md` match disk + `### Phase N:` in h1-h3 window; (3) `*-PLAN.md` pairs with `*-SUMMARY.md`/typed gap; (4) honest `MILESTONES.md`/valid paths; (5) traceability; (6) `gsd-tools.cjs` (`validate consistency`/`validate health`/`audit-open`/`init manager`/`check`) clean, zero `stale`/`phase_dir_not_found`.
After Checkpoint 3: confirm `STATE.milestone`, run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`), apply all 4 GSD quirks (restore `REQUIREMENTS.md`/split archives; re-derive roadmap; arm/delete `.planning/.gsd-allow-shrink` with abs `ROADMAP.md` path; enrich `MILESTONES.md`/repair stale `STATE.md`), tag if `git.create_tag`, revert fixture noise.

# `goal_report`
Re-invoke `/gsd-autonomous` until done or checkpoint pause. Call `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + deferrals; `blocked` solely on external blockers.

Done when: all reqs verify, checkpoints resolve, visual/GSD/6-point drift gates pass, milestones close with clean `git status --short`, and `goal_report` is submitted.
```
