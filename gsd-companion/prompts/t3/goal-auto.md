# goal-auto — Automated GSD Delivery

**When to use:** Pure 1-click unattended autonomous `@opengsd/gsd-core` delivery loop in a workstream-isolated T3 Code thread (recommended harness: `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json` and active context monitoring).

```text
/goal # Mission — Automated GSD Delivery
Run `/gsd-autonomous` until incomplete reqs verify. Follow `AGENTS.md` Layer-1 rules (3-tier research, parallel `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/{checklist.md,models.json}` via root pointer.
- Inside a stream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, preserve root `.planning/PROJECT.md` + `active-workstream` (`--no-transition`), keep scratch in `.cache/`.
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files first. Keep `1` writer/worktree; rerun garbled subagents; pause solely on structural gates.

# Per-Phase Loop (`/gsd-mvp-phase` + `--chunked`)
1. Subagent reads + 3-tier research (`Context7`/`ctx7` -> docs -> `websearch`) -> `CONTEXT.md` + `PLAN.md` (binary criteria + `fails_when` per `check verify-failure-directions`).
2. **UI Phases:** Load `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); `UI-SPEC.md`; Image Gen/Edit MCP refs solely for new/changed surfaces (prototype = layout; generated = visual target); close Playwright diff gaps.
3. Execute (`1` writer), fresh RO Verifier (YAML `status:`, security/Nyquist/UI; `npx @opengsd/gsd-core@latest --opencode --global` or `/gsd-update` after `model_overrides`), close gaps (`/gsd-plan-phase --gaps`), refresh `stale`/`human_needed` (`/gsd-verify-work`) or `missing` (`/gsd-execute-phase`).
4. **2-Fail Breaker:** After 2-3 failures on one issue, escalate to fresh Planner.
5. Advance solely after verification, visual diff, 6-Point Drift Audit, clean `git status --short`.

# 6-Point Drift Audit & Milestone Close
Audit every advance/close: (1) `NN-slug` (`git mv` + ref rewrite) & `W019`; (2) `ROADMAP.md`/Progress/`STATE.md` match disk + h1-h3 window; (3) `*-PLAN.md`/`*-SUMMARY.md` parity; (4) honest `MILESTONES.md`/paths; (5) traceability; (6) `gsd-tools.cjs` (`state.validate --strict` checking `valid === true` + `scope === "complete"`, `validate consistency`/`health`, `check verify-failure-directions`, `audit-open`, `init manager`) clean.
Close verified milestones (`workstream.complete` on `main` post-merge):
1. `/gsd-audit-milestone` + `init manager`; pause on `stale`/unverified (`/gsd-verify-work` or `/gsd-execute-phase`, else `audit-open acknowledge --category ... --milestone ...` + target flag).
2. Confirm `STATE.milestone`; run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`).
3. **4 GSD Quirks:** restore `REQUIREMENTS.md`/split archives; re-derive roadmap; arm/remove `.planning/.gsd-allow-shrink` solely before `>60%` `ROADMAP.md` shrink; enrich `MILESTONES.md`/repair `STATE.md`.
4. Tag if `git.create_tag`; `/gsd-new-milestone` commit; revert fixture noise.

# `goal_report`
Re-invoke `/gsd-autonomous` until done. Call `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + deferrals; `blocked` solely on external blockers.

Done when: reqs verify (`valid === true` + `scope === "complete"`, YAML `status:`, `fails_when`), visual/GSD/6-point drift pass, milestones close, and `goal_report` is submitted.
```
