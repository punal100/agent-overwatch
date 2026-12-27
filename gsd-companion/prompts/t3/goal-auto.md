# goal-auto — Automated GSD Delivery

**When to use:** Pure 1-click unattended autonomous `@opengsd/gsd-core` delivery loop in a workstream-isolated T3 Code thread (recommended harness: `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json` and active context monitoring).

```text
/goal # Mission — Automated GSD Delivery
Run `/gsd-autonomous` until all incomplete reqs verify. Follow `AGENTS.md` Layer-1 rules (3-tier research, parallel `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/` via root pointer.
- Inside a workstream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`, preserve root `.planning/PROJECT.md` + `active-workstream` (`--no-transition`), keep scratch in `.cache/`.
- **Dirty-Tree Guard:** On dirty tree, run fresh RO Verifier subagent to audit/commit/revert carried-over files first. Keep `1` writer/worktree; rerun garbled subagents; pause solely on structural gates.

# Per-Phase Loop (Split via `/gsd-mvp-phase` + `--chunked`)
1. Subagent reads + 3-tier research (`Context7`/`ctx7` -> docs -> `websearch`) -> `CONTEXT.md` + `PLAN.md` (binary criteria).
2. **UI Phases:** Load `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; honor tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); write `UI-SPEC.md`; Image Gen/Edit MCP refs solely for new/changed surfaces (prototype = layout truth; generated = visual target); close Playwright visual diff gaps.
3. Execute (`1` writer), verify via fresh RO Verifier (YAML `status:` on `VERIFICATION.md`, security/Nyquist/UI; `npx @opengsd/gsd-core@latest --opencode --global` or `/gsd-update` after `model_overrides`), close gaps (`/gsd-plan-phase --gaps`), refresh `stale`/`human_needed` (`/gsd-verify-work`) or `missing` (`/gsd-execute-phase`).
4. **2-Fail Breaker:** After 2-3 failures on one issue, escalate to fresh Planner for re-research/re-plan.
5. Advance solely after verification, visual diff, 6-Point Drift Audit, clean `git status --short`.

# 6-Point Drift Audit & Milestone Close
Audit every advance/close: (1) `NN-slug` (`git mv` + ref rewrite) & `W019` (`.planning/ui-reviews/`, `.planning/milestones/`, `.cache/`); (2) `ROADMAP.md`/Progress/`STATE.md` match disk + `### Phase N:` in h1-h3 window; (3) `*-PLAN.md` pairs with `*-SUMMARY.md`/typed gap; (4) honest `MILESTONES.md`/valid paths; (5) traceability; (6) `gsd-tools.cjs` (`validate consistency`/`validate health`/`audit-open`/`init manager`/`check`) clean, zero `stale`/`phase_dir_not_found`.
Close verified milestones (`workstream.complete` on `main` after merge):
1. `/gsd-audit-milestone` + `init manager`; pause on `stale`/unverified (`/gsd-verify-work` or `/gsd-execute-phase`, else `audit-open acknowledge --category ... --milestone ...` + target flag).
2. Confirm `STATE.milestone`; run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`).
3. **4 GSD Quirks:** restore `REQUIREMENTS.md`/split archives; re-derive roadmap; arm/remove `.planning/.gsd-allow-shrink` solely before `>60%` `ROADMAP.md` shrink; enrich `MILESTONES.md`/repair `STATE.md`.
4. Tag at close if `git.create_tag`; `/gsd-new-milestone` commit; revert fixture noise.

# `goal_report`
Re-invoke `/gsd-autonomous` until done. Call `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + deferrals; `blocked` solely on external blockers.

Done when: all reqs verify with YAML `status:`, visual/GSD/6-point drift pass, milestones close cleanly, and `goal_report` is submitted.
```
