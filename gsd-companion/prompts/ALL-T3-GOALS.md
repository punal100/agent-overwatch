<!-- Generated deterministically by scripts/build-and-check.mjs -->
# All T3 Code `/goal` Prompts

T3 Code `/goal`-only copy-paste sheet (5 prompts) compiled from [`INDEX.md`](INDEX.md). Every prompt starts at column 0 with `/goal ` for direct paste into an OpenCode or Antigravity thread (pure 1-click for `goal-auto`, `goal-semi`, and `drift-close`; edit Line 2 only for `goal-ask-first` and `goal-plan`). For Gemini Web chat prompts, open [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md).

Keep secrets, API keys, tokens, `.env` values, SSH private keys, and credential-bearing URLs redacted and excluded from output and commits.

## Quick Jump

- [`goal-auto` — Automated GSD Delivery](#goal-auto--automated-gsd-delivery)
- [`goal-semi` — Semi-Automated GSD Delivery (4 Checkpoints)](#goal-semi--semi-automated-gsd-delivery-4-checkpoints)
- [`goal-ask-first` — Asset & Visual-Gated GSD Delivery](#goal-ask-first--asset--visual-gated-gsd-delivery)
- [`goal-plan` — Plan-Only GSD Research & Planning](#goal-plan--plan-only-gsd-research--planning)
- [`drift-close` — Planning-Drift Audit & Safe Milestone Close](#drift-close--planning-drift-audit--safe-milestone-close)

---

## goal-auto — Automated GSD Delivery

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

---

## goal-semi — Semi-Automated GSD Delivery (4 Checkpoints)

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

---

## goal-ask-first — Asset & Visual-Gated GSD Delivery

**When to use:** Visual-, asset-, or architecture-gated `@opengsd/gsd-core` delivery in a T3 Code thread (edit only Line 2 `Target:` and `Gate:`) that completes research, specs, and visual/asset previews first, pauses cleanly for explicit operator sign-off, and then executes and verifies once approved.

```text
/goal # Mission — Ask-First GSD Delivery
Target: [PHASES_OR_MILESTONE] | Gate: [visual | assets | architecture]

Deliver Line-2 target in 3 stages: research + Line-2 gate package first, pause as an awaited checkpoint for sign-off, then execute + verify solely after approval. Follow `AGENTS.md` Layer-1 rules (3-tier research, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Resume, Dirty-Tree & Subagents
- Cold resume from `.planning/STATE.md` + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- **Setup Dirty-Tree Reconciliation:** On dirty `git status --short` at startup, run a fresh read-only Verifier subagent to audit and commit/revert carried-over files before Stage 1.
- Keep `1` writer at a time; rerun missing/garbled subagents and verify first.

# Stage 1 — Research, Spec & Gate Package (Planning Only)
Restrict Stage 1 to specs, plans, and previews before production edits/downloads:
1. Subagent reads + 3-tier research (`Context7` -> official docs -> `websearch`) -> `CONTEXT.md` + patch-ready `PLAN.md` passing `gsd-plan-checker`.
2. Build Line-2 `Gate` package:
   - `visual`: load UI skills (`ui-ux-pro-max`, `frontend-design`, `webapp-testing`), honor tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`), write `UI-SPEC.md`, generate Image Gen/Edit MCP refs solely for new/changed surfaces (prototype = layout/content truth; generated = visual target), define Playwright visual diff criteria.
   - `assets`: author asset manifest (sources, formats, licenses, provenance, sizes, paths, previews) before acquiring/wiring assets.
   - `architecture`: document boundaries, contracts, schema/migration tradeoffs, and rollback options.
3. Commit Stage 1 atomically (`git add` explicit paths; clean `git status --short`).

# Stage 2 — Sign-Off (Awaited Checkpoint)
Present committed specs/previews, options, and approval prompt; pause strictly as an **awaited checkpoint** (reserve `goal_report` `blocked` solely for external blockers). Revise Stage 1 if requested.

# Stage 3 — Approved Execution, Verification & Close
Once approved:
1. Execute `PLAN.md` (`1` writer) honoring approved choices; run GSD verification (verifier/security/Nyquist/UI) + Playwright visual diff (separate gate from functional tests).
2. **2-Fail Escalation Breaker:** After 2–3 verifier failures on one issue, escalate to fresh Planner for root-cause re-research/re-planning; close gaps via `/gsd-plan-phase --gaps`; refresh `stale` via `/gsd-execute-phase`.
3. Pass **6-Point Drift Audit** (`NN-slug` + `W019`, disk-matched `ROADMAP.md`/`STATE.md` + h1-h3 window, Plan-Summary parity, honest `MILESTONES.md`/paths, traceability, clean `gsd-tools.cjs` `validate consistency`/`validate health`/`audit-open`/`init manager`/`check`; deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag). On close: `/gsd-complete-milestone` (`--dry-run` -> `--confirm`) + all 4 GSD quirks (restore `REQUIREMENTS.md`/split archives, re-derive roadmap, arm/delete `.planning/.gsd-allow-shrink`, enrich `MILESTONES.md`/repair stale `STATE.md`).

# `goal_report`
Submit `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + deferrals; `blocked` solely on external blockers.

Done when: Stage 1 is approved at Stage 2, Stage 3 execution/visual/GSD/6-point drift gates pass with clean `git status --short`, and `goal_report` is submitted.
```

---

## goal-plan — Plan-Only GSD Research & Planning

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

---

## drift-close — Planning-Drift Audit & Safe Milestone Close

**When to use:** Pure 1-click 6-Point Planning-Drift Audit and safe Milestone Close sequence (with all `@opengsd/gsd-core` tool quirks guarded) in a T3 Code thread.

```text
/goal # Mission — Planning-Drift Audit & Milestone Close
Audit `.planning/` against disk, repair drift atomically, and run safe Milestone Close once every target phase passes verification. Follow `AGENTS.md` Layer-1 rules (Thin-Coordinator, `1` writer, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Resume, Dirty-Tree & Subagents
- Cold resume from `.planning/STATE.md` + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- **Setup Dirty-Tree Reconciliation:** On dirty `git status --short` at startup, run a fresh read-only Verifier subagent to audit and commit/revert carried-over files first.
- Keep `1` writer at a time; rerun missing/garbled subagents and verify first. Apply **2-Fail Escalation Breaker** (fresh Planner root-cause re-research after 2–3 failed repair attempts).

# Part 1 — 6-Point Planning-Drift Audit
Verify all 6 points against disk and commit repairs atomically before Part 2:
1. **Dirs & `W019`:** `.planning/phases/` uses `NN-slug` (`git mv` + ref rewrite); `.planning/` root holds canonical GSD files solely (`.planning/ui-reviews/`, `.planning/milestones/`, `.cache/`).
2. **ROADMAP/STATE & windowing:** Disk counts match `ROADMAP.md` list/Progress/`STATE.md`, with every `### Phase N:` in the active h1-h3 window.
3. **Plan-Summary:** Every `*-PLAN.md` pairs with `*-SUMMARY.md` or typed gap.
4. **Milestones & paths:** Honest `MILESTONES.md` entries; all `.planning/` paths exist on disk (grep/update moves in same commit).
5. **Traceability:** Disk-recomputed coverage matches executed phases (zero `Pending` on executed phases).
6. **GSD CLI:** `gsd-tools.cjs` (`validate consistency`/`validate health`/`audit-open`/`init manager`/`check`) clean, zero `stale`/`phase_dir_not_found`.

# Part 2 — Safe Milestone Close (All Phases Verified)
1. Run `/gsd-audit-milestone` + `init manager`. On any `stale`/unverified phase, pause with choices: `/gsd-execute-phase` refresh, or operator-signed typed deferral via `gsd-tools.cjs audit-open acknowledge --category ... --milestone ...` (plus required target flag `--phase`/`--file`, `--slug`, `--filename`, `--dir`, `--seed-id`, or `--text`) and `STATE.md` `## Deferred Items` (what, why, who, when, closing command — separate from satisfied reqs).
2. Confirm `STATE.milestone`; run `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`).
3. **All 4 GSD Tool-Quirk Repairs:**
   - Restore live `.planning/REQUIREMENTS.md` or verify archive (`milestone.complete` deletes live file); split over-broad archives.
   - Re-derive overwritten archived roadmap.
   - Arm `.planning/.gsd-allow-shrink` with abs `ROADMAP.md` path before shrinking, then delete untracked sentinel immediately.
   - Enrich placeholder `MILESTONES.md` and repair stale `STATE.md` (`progress`, `current_phase`, `stopped_at`).
4. Tag at close commit if `git.create_tag`; `/gsd-new-milestone` atomic commit; revert fixture noise; report open `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows`).

# `goal_report`
Call `goal_report` `complete` once all 6 checks and close/repairs verify with clean `git status --short` and honest `EXTERNAL`/deferrals; `blocked` solely on external blockers or unresolved readiness gates.

Done when: all 6 drift checks pass, milestone closes with post-close repairs committed atomically, `git status --short` is clean, `EXTERNAL`/deferrals are honest, and `goal_report` is submitted.
```
