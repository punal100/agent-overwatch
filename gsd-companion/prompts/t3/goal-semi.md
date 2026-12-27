# goal-semi — Semi-Automated GSD Delivery (4 Checkpoints)

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery loop in a workstream-isolated T3 Code thread pausing strictly at 4 explicit operator decision checkpoints (recommended harness: `opencode` or `antigravity` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`).

```text
/goal # Mission — Semi-Automated GSD Delivery
Run `/gsd-autonomous` until all incomplete reqs verify, pausing strictly at the 4 Checkpoints. Follow `AGENTS.md` Layer-1 rules (3-tier research, parallel `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/` via root pointer.
- Inside a workstream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`, preserve root `.planning/PROJECT.md` + `active-workstream` (`--no-transition`), keep scratch in `.cache/`.
- **Dirty-Tree Guard:** On dirty tree, run fresh RO Verifier subagent to audit/commit/revert carried-over files first. Keep `1` writer/worktree; rerun garbled subagents; batch one question set/checkpoint.

# 4 Checkpoints (Pause Strictly Here)
1. **True User Decision:** Scope/req change, multi-winner UX, owner tradeoff (cost/licensing/breaking/irreversible), or conflicting reqs.
2. **Scope-Shifting Gap:** Verification gap alters scope, reqs, or design.
3. **Milestone Close Gate:** Present `/gsd-audit-milestone` + `init manager` before `/gsd-complete-milestone`.
4. **Operator Deferral:** Record typed deferral (what, why, who, when, cmd) via `audit-open acknowledge --category ... --milestone ...` + target flag, then continue.

# Per-Phase Loop & UI (`/gsd-mvp-phase` + `--chunked`)
1. Subagent reads + 3-tier research (`Context7`/`ctx7` -> official docs -> `websearch`) -> `CONTEXT.md` + `PLAN.md` (binary criteria).
2. **UI Phases:** Load `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; honor tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); write `UI-SPEC.md`; Image Gen/Edit MCP refs solely for new/changed surfaces (prototype = layout truth; generated = visual target); close Playwright visual diff gaps.
3. Execute (`1` writer), verify via fresh RO Verifier (YAML `status:`, security/Nyquist/UI; `npx @opengsd/gsd-core@latest --opencode --global` or `/gsd-update` after `model_overrides`), close gaps (`/gsd-plan-phase --gaps`; Checkpoint 2 if scope shifts), refresh `stale` (`/gsd-verify-work`) or `missing` (`/gsd-execute-phase`).
4. **2-Fail Breaker:** After 2-3 failures on one issue, escalate to fresh Planner.

# 6-Point Drift Audit & Milestone Close
Audit every advance/close: (1) `NN-slug` & `W019`; (2) `ROADMAP.md`/Progress/`STATE.md` match disk + h1-h3 window; (3) `*-PLAN.md`/`*-SUMMARY.md` parity; (4) honest `MILESTONES.md`/paths; (5) traceability; (6) `gsd-tools.cjs` (`validate consistency`/`validate health`/`audit-open`/`init manager`/`check`) clean.
After Checkpoint 3: confirm `STATE.milestone`, run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`; `workstream.complete` on `main`), apply 4 quirks (restore `REQUIREMENTS.md`/split archives, re-derive roadmap, arm/remove `.gsd-allow-shrink` on `>60%` shrink, enrich `MILESTONES.md`/repair `STATE.md`), tag if `git.create_tag`, revert noise.

# `goal_report`
Re-invoke `/gsd-autonomous` until done/checkpoint. Call `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + deferrals; `blocked` solely on external blockers.

Done when: reqs verify with YAML `status:`, checkpoints resolve, visual/GSD/6-point drift pass, milestones close, and `goal_report` is submitted.
```
