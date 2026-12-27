# goal-ask-first — Asset & Visual-Gated GSD Delivery

**When to use:** Visual-, asset-, or architecture-gated `@opengsd/gsd-core` delivery in a workstream-isolated T3 Code thread (edit only Line 2 `Target:` and `Gate:`) that completes research, specs, and visual/asset previews first, pauses cleanly for explicit operator sign-off, and then executes and verifies once approved.

```text
/goal # Mission — Ask-First GSD Delivery
Target: [PHASES_OR_MILESTONE] | Gate: [visual | assets | architecture]

Deliver Line-2 target in 3 stages: research + Line-2 gate package, pause as awaited checkpoint for sign-off, then execute + verify post-approval. Follow `AGENTS.md` Layer-1 rules (3-tier research, `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/{checklist.md,models.json}` via root pointer.
- Inside a stream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, preserve root `.planning/PROJECT.md` + `active-workstream` (`--no-transition`), scratch in `.cache/`.
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files before Stage 1. `1` writer/worktree; rerun garbled subagents.

# Stage 1 — Research, Spec & Gate Package (Planning Only)
Restrict Stage 1 to specs, plans, previews (`/gsd-mvp-phase` + `--chunked`):
1. Subagent reads + 3-tier research (`Context7`/`ctx7` -> docs -> `websearch`) -> `CONTEXT.md` + `PLAN.md` (`fails_when` + `gsd-plan-checker`).
2. Build Line-2 `Gate` package:
   - `visual`: `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); `UI-SPEC.md`; Image Gen/Edit refs solely for new/changed surfaces (prototype = layout; generated = visual target); Playwright diff criteria.
   - `assets`: manifest (sources, formats, licenses, provenance, sizes, paths, previews) before acquiring/wiring.
   - `architecture`: boundaries, contracts, schema/migration tradeoffs, rollback options.
3. Commit Stage 1 atomically (`git add` explicit paths; clean `git status --short`).

# Stage 2 — Sign-Off (Awaited Checkpoint)
Present committed specs/previews, options, and approval prompt; pause strictly as an **awaited checkpoint** (`goal_report` `blocked` solely for external blockers). Revise Stage 1 if requested.

# Stage 3 — Approved Execution, Verification & Close
Once approved:
1. Execute `PLAN.md` (`1` writer); fresh RO Verifier (YAML `status:`, security/Nyquist/UI; `npx @opengsd/gsd-core@latest --opencode --global` or `/gsd-update` after `model_overrides`) + Playwright diff.
2. **2-Fail Breaker:** fresh Planner after 2-3 failures; close gaps (`/gsd-plan-phase --gaps`); refresh `stale`/`human_needed` (`/gsd-verify-work`) or `missing` (`/gsd-execute-phase`).
3. Pass **6-Point Drift Audit** (`NN-slug` + `W019`, disk-matched `ROADMAP.md`/`STATE.md` + h1-h3 window, Plan-Summary parity, honest `MILESTONES.md`/paths, traceability, clean `gsd-tools.cjs`: `state.validate --strict` (`valid === true` + `scope === "complete"`) & `check verify-failure-directions`; deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag). Close via `/gsd-complete-milestone` (`--dry-run` -> `--confirm`) + 4 quirks.

# `goal_report`
Submit `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + deferrals; `blocked` solely on external blockers.

Done when: Stage 1 approved at Stage 2, Stage 3 execution/visual/GSD (`valid === true` + `scope === "complete"`, YAML `status:`, `fails_when`)/6-point drift pass, clean `git status --short`, and `goal_report` submitted.
```
