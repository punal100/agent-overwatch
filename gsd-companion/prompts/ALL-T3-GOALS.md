<!-- Generated deterministically by scripts/build-and-check.mjs -->
# All T3 Code `/goal` Prompts

T3 Code `/goal`-only copy-paste sheet (9 prompts) compiled from [`INDEX.md`](INDEX.md). Every prompt starts at column 0 with `/goal ` for direct paste into an OpenCode or Antigravity thread (pure 1-click for `goal-auto`, `goal-semi`, and `drift-close`; edit Line 2 only for `goal-ask-first`, `goal-plan`, `goal-research-exp`, `goal-workstream-split`, `goal-e2e-triage`, and `goal-fitment-audit`). For Gemini Web chat prompts, open [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md).

Keep secrets, API keys, tokens, `.env` values, private keys, and credential-bearing URLs redacted and excluded from output and commits.

## Quick Jump

- [`goal-auto` — Automated GSD Delivery](#goal-auto--automated-gsd-delivery)
- [`goal-semi` — Semi-Automated GSD Delivery (Decision & EXTERNAL Checkpoints)](#goal-semi--semi-automated-gsd-delivery-decision--external-checkpoints)
- [`goal-ask-first` — Research-First Spec & Discussion Before Editing](#goal-ask-first--research-first-spec--discussion-before-editing)
- [`goal-plan` — Plan-Only GSD Research, Spec, Discussion & Plan Check](#goal-plan--plan-only-gsd-research-spec-discussion--plan-check)
- [`goal-research-exp` — Autonomous Time-Boxed R&D & Experimentation Loop](#goal-research-exp--autonomous-time-boxed-rd--experimentation-loop)
- [`goal-workstream-split` — Convert Flat Planned Phases to Separated Workstreams](#goal-workstream-split--convert-flat-planned-phases-to-separated-workstreams)
- [`drift-close` — Verification Drift Audit, 3-Tier Gap Closure & Milestone Close](#drift-close--verification-drift-audit-3-tier-gap-closure--milestone-close)
- [`goal-e2e-triage` — Live Primary 1-to-N E2E Probing & 3-Tier GSD Triage](#goal-e2e-triage--live-primary-1-to-n-e2e-probing--3-tier-gsd-triage)
- [`goal-fitment-audit` — 5-Archetype Codebase Fitment, Live Wiring & Testing Docs Audit](#goal-fitment-audit--5-archetype-codebase-fitment-live-wiring--testing-docs-audit)

---

## goal-auto — Automated GSD Delivery

**When to use:** Pure 1-click full autonomous `@opengsd/gsd-core` phase delivery inside a workstream-isolated T3 Code thread running the complete spec -> discuss -> plan -> execute -> verify lifecycle with live probing and continuous merge readiness.

```text
/goal # Mission -- Automated GSD Delivery
Deliver incomplete requirements end-to-end through native `@opengsd/gsd-core` workflows following repo `AGENTS.md`, `gsd-local-orchestrator`, and gitignored `.agents/local/checklist.md` (`<= 6 KB`).

# Step 0 -- Resume, Workstream Pinning & Dirty-Tree Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` inside a workstream; keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` untouched on feature branches (`workflow.use_worktrees: false`).
- On a dirty tree, run a fresh read-only verifier to audit, commit, or revert carried-over edits before starting. Keep `1` writer per worktree and absorb bulk reads in subagents (`<= 20`-line summaries).

# Step 1 -- Full Native GSD Lifecycle (Zero Bypass)
Confirm `.planning/config.json` enables `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, and `ui_interaction_capture` with `skip_discuss: false` and `claude_md_assembly.mode: "link"`. For each incomplete phase (`/gsd-mvp-phase` + `--chunked` for oversized slices):
1. Run `/gsd-spec-phase` (ambiguity `<= 0.20`, Step `5.5` edge + Step `5.6` must-NOT exclusions).
2. Run `/gsd-discuss-phase` locking `D-NN` decisions, canonical refs, `## Deferred Ideas`, and `DISCUSSION-LOG.md`.
3. Run `/gsd-plan-phase` using `Context7`/`ctx7` -> official docs -> `websearch` (binary verify commands + falsifiable `fails_when`) and require `gsd-plan-checker` (Dims `7`/`7b`/`11`) to pass with zero blockers.
4. Run `/gsd-execute-phase` (`1` writer, atomic explicit-path commits, live production wiring with zero closure-only shortcuts, graduating `.cache/` checks into primary-runner and CI-wired `tests/`).
5. Run `/gsd-verify-work` + live Primary `1 -> N` E2E and exploratory probing where user-facing (`0 P0 / 0 P1` continuous-merge readiness, max `2` visual-critic rounds, local `.cache/e2e-media/` captures untracked). Close gaps via `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only`; after 2 failed attempts on one issue, bisect diff and escalate to a fresh Planner.

# Step 2 -- Drift Audit, Checklist Refresh & `goal_report`
Confirm YAML `status:` on `VERIFICATION.md`, `check verify-failure-directions` (`fails_when`), `state.validate --strict` returning `valid === true && scope === "complete"`, clean `git status --short`, and refreshed `<= 6 KB` `.agents/local/checklist.md`. Record non-local hardware/service gates honestly as `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows` while open). Submit `goal_report` `complete` with exact commit SHAs, test outputs, and `EXTERNAL` rows (`blocked` solely on external blockers).

Done when: `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` (`gsd-plan-checker` green) -> `/gsd-execute-phase` -> `/gsd-verify-work`, live wiring + Primary `1 -> N` E2E proof, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, `<= 6 KB` checklist refresh, clean `git status --short`, and `goal_report` pass on current `HEAD`.
```

---

## goal-semi — Semi-Automated GSD Delivery (Decision & EXTERNAL Checkpoints)

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery inside a workstream-isolated T3 Code thread that pauses cleanly at `/gsd-spec-phase` / `/gsd-discuss-phase` approvals, scope-shifting gaps, milestone closes, and `EXTERNAL` gates.

```text
/goal # Mission -- Semi-Automated GSD Delivery
Deliver incomplete requirements through native `@opengsd/gsd-core` workflows while pausing cleanly at explicit operator decision and `EXTERNAL` checkpoints. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md` (`<= 6 KB`).

# Step 0 -- Resume, Pinning & Dirty-Tree Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` inside a stream; keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` untouched on feature branches (`workflow.use_worktrees: false`).
- On a dirty tree, run a fresh read-only verifier to audit, commit, or revert carried-over edits before starting. Keep `1` writer per worktree and batch checkpoint questions into one crisp decision block.

# Explicit Operator Checkpoints (Pause Here)
1. **Spec & Discussion Sign-Off:** After `/gsd-spec-phase` (ambiguity `<= 0.20`, Step `5.5` edge + Step `5.6` must-NOT probes) and `/gsd-discuss-phase` (`D-NN` decisions, `## Deferred Ideas`), pause for approval whenever unresolved product, architecture, cost, or breaking tradeoffs exist.
2. **Scope-Shifting Verification Gap:** Pause if `/gsd-verify-work` uncovers a gap requiring scope, contract, or priority changes.
3. **Milestone Close & Typed Deferral:** Present `/gsd-audit-milestone` + `init manager` before `/gsd-complete-milestone`, registering approved deferrals via `audit-open acknowledge --category ... --milestone ...` plus required target flag.
4. **`EXTERNAL` Hardware/Service Gate:** Pause and classify unrunnable non-local gates honestly as `EXTERNAL` (gate, reason, exact unblock command, owner).

# Per-Phase Execution & Truthful Verification
1. Run `/gsd-plan-phase` using `Context7`/`ctx7` -> official docs -> `websearch`, locking binary verify commands and falsifiable `fails_when` (`check verify-failure-directions`), and require `gsd-plan-checker` (Dims `7`/`7b`/`11`) to pass.
2. Run `/gsd-execute-phase` (`1` writer, live production wiring, graduating `.cache/` checks into primary-runner and CI-wired `tests/`).
3. Run `/gsd-verify-work` with native probing (`deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`), valid YAML `status:` on `VERIFICATION.md`, and `state.validate --strict` returning `valid === true && scope === "complete"`. After 2 failed fix attempts on one issue, bisect diff and escalate to a fresh Planner.
4. Refresh `<= 6 KB` `.agents/local/checklist.md`, confirm clean `git status --short`, and submit `goal_report` `complete` with exact commit SHAs, verified outputs, and honest `EXTERNAL` rows (`blocked` solely on external blockers).

Done when: checkpoints resolve cleanly, `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` -> `/gsd-execute-phase` -> `/gsd-verify-work` pass with `state.validate --strict` (`valid === true && scope === "complete"`) and `fails_when`, checklist is refreshed, and `goal_report` is submitted.
```

---

## goal-ask-first — Research-First Spec & Discussion Before Editing

**When to use:** Running research-first (`Context7` -> official docs -> `websearch`) upfront `/gsd-spec-phase` and `/gsd-discuss-phase` to lock boundaries, must-NOT exclusions, and `D-NN` decisions before any planning or code edits begin (edit only Line 2).

```text
/goal # Mission -- Research-First Spec & Discussion Gate
Goal: [FEATURE_OR_FIX_SCOPE] | Workstream: [WS_OR_MAIN]

Run research-first specification and discussion for the Line-2 goal inside the Line-2 workstream, pausing cleanly for operator sign-off before planning or implementation edits begin. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Pinning & Read-Only Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when Line 2 names a workstream (keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` untouched on parallel branches).
- Keep all production source files strictly read-only during this gate; commit solely spec, research, and discussion artifacts once verified.

# Step 1 -- 3-Tier Research & Feasibility Verification
1. Inspect affected codebase entrypoints, active `REQUIREMENTS.md`, active `docs/reference/requirements/operator-words*.md` shards, and relevant `docs/research/` reports via compact read-only scouts (`<= 20`-line summaries).
2. Run 3-tier local research: `Context7` MCP (or pre-installed global `ctx7` CLI fallback) -> official docs and changelogs -> `websearch`, checking explicit counter-evidence and runtime constraints. Treat training weights strictly as a hypothesis and wrap quoted external excerpts in fresh random 8-char `DATA_RAND_START` / `DATA_RAND_END` delimiters.

# Step 2 -- Native `/gsd-spec-phase` & `/gsd-discuss-phase`
1. Execute `/gsd-spec-phase` scoring Goal (`35%`), Boundary (`25%`), Constraint (`20%`), and Acceptance (`20%`) until ambiguity is `<= 0.20`; complete Step `5.5` edge-case probes and Step `5.6` must-NOT exclusion probes explicitly ruling out impossible targets or unrequested redesigns, plus falsifiable `fails_when` acceptance signals.
2. Execute `/gsd-discuss-phase` authoring genuine `CONTEXT.md` (`D-NN` numbered decisions, canonical refs, `## Deferred Ideas`) and `DISCUSSION-LOG.md` while keeping `workflow.skip_discuss: false`.
3. Validate via `gsd-tools.cjs query state.validate --strict` confirming `valid === true && scope === "complete"`, commit spec and discussion artifacts atomically (`git add` explicit paths), and pause cleanly as an awaited checkpoint presenting options, tradeoffs, and locked `D-NN` decisions before any planning or code edits.

Done when: 3-tier research, `SPEC.md` (`ambiguity <= 0.20`, edge + must-NOT probes, `fails_when`), `CONTEXT.md` (`D-NN` + `## Deferred Ideas`), `DISCUSSION-LOG.md`, `state.validate --strict` (`valid === true && scope === "complete"`), zero code edits, atomic commit, and awaited-checkpoint `goal_report` complete.
```

---

## goal-plan — Plan-Only GSD Research, Spec, Discussion & Plan Check

**When to use:** Running a strict plan-only `@opengsd/gsd-core` pass invoking `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` -> `gsd-plan-checker` (Dimensions `7`/`7b`/`11`) with zero implementation edits and `skip_discuss: false` (edit only Line 2).

```text
/goal # Mission -- Plan-Only GSD Spec, Discuss & Plan Check
Phase / Scope: [PHASE_OR_SCOPE] | Workstream: [WS_OR_MAIN]

Produce verified, plan-checked `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `PLAN.md` for the Line-2 phase/scope inside the Line-2 workstream with strictly zero implementation edits. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Pinning & Plan-Only Boundary
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees; keep scratch inside `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when Line 2 names a workstream (keep root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams read-only).
- Keep all production source files, builds, test runs, and `/gsd-execute-phase` strictly out of scope for this plan-only goal; confirm `workflow.skip_discuss: false` in `.planning/config.json`.

# Step 1 -- Full Planning Pipeline (Zero Bypass)
Split oversized phases via `/gsd-mvp-phase` + `--chunked` (`2-3` tasks per plan targeting `~50%` context). For each targeted phase in order:
1. Reconcile `ROADMAP.md`, active `REQUIREMENTS.md`, `STATE.md`, and active `operator-words*.md` shards via compact read-only scouts (`<= 20`-line summaries).
2. Run `/gsd-spec-phase` confirming ambiguity `<= 0.20` plus Step `5.5` edge-case probes and Step `5.6` must-NOT exclusions.
3. Run `/gsd-discuss-phase` locking genuine `CONTEXT.md` (`D-NN` decisions, canonical refs, `## Deferred Ideas`) and `DISCUSSION-LOG.md`.
4. Run `/gsd-plan-phase` (`--research`) using `Context7`/`ctx7` -> official docs -> `websearch` to author `RESEARCH.md` and patch-ready `PLAN.md` (target files, symbol anchors, live production wiring, permanent primary-runner/CI test coverage, falsifiable `fails_when` criteria, YAML `status:` verification plan, rollback points, and honest `EXTERNAL` rows).
5. Run `gsd-plan-checker` enforcing Dimensions `7` (Context Compliance), `7b` (Scope Reduction), and `11` (Research Resolution) to zero blockers (max `3` bounded revision rounds; escalate locked clashes via `REVISION_CONFLICT`).

# Step 2 -- Validate, Commit & Report
Run `state.validate --strict` (`valid === true && scope === "complete"`), `validate consistency`, `validate health`, and `check verify-failure-directions` (`fails_when`). Commit planning files atomically per phase (`git add` explicit paths, zero source changes, clean `git status --short`), and submit `goal_report` `complete` with `gsd-plan-checker` verdicts and critical-path slice order.

Done when: committed `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `fails_when`-complete `PLAN.md` pass `gsd-plan-checker` (Dims `7`/`7b`/`11`) and `state.validate --strict` (`valid === true && scope === "complete"`) with zero source edits, `skip_discuss: false`, and `goal_report` submitted.
```

---

## goal-research-exp — Autonomous Time-Boxed R&D & Experimentation Loop

**When to use:** Running a generic, time-boxed `@opengsd/gsd-core` experimentation loop inside an isolated `exp-` workstream with a lightweight `/gsd-quick --discuss` contract, Gate-First check, Fresh-HEAD baseline vs candidate proof, and evergreen `docs/research/` capture (edit only Line 2).

```text
/goal # Mission -- Time-Boxed R&D & Experimentation Loop
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Execute a time-boxed, isolated `@opengsd/gsd-core` experimentation loop testing the Line-2 hypothesis within the Line-2 budget. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, `.agents/local/checklist.md`, and any active repo opt-in profile.

# Step 0 -- Isolation, Gate-First & Fresh-HEAD Pre-Flight
- Cold resume from stream `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` to the dedicated `exp-` stream (`workflow.use_worktrees: false`, `skip_discuss: false`, `planning.pr_strict: true`), keeping root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams untouched.
- Verify higher-priority blocking requirement and wiring gates are green or staffed before spending compute (Gate-First rule), and verify `job.headSha === HEAD` before every benchmark or experiment run (Fresh-HEAD rule). Keep scratch strictly inside `.cache/research-exp/`.

# Step 1 -- Lightweight Discuss Contract & Forensic Gap Audit
1. Lock a lightweight `/gsd-quick --discuss` contract BEFORE running variants: exact hypothesis, baseline metric, Line-2 budget cap, explicit must-NOT boundaries, falsifiable `fails_when` (`check verify-failure-directions`), rollback plan, and crisp promotion vs abandon criteria.
2. Audit live runtime code against active `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/`, classifying items `SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED`.
3. Run 3-tier local research (`Context7`/`ctx7` -> official docs -> `websearch`) to design falsifiable A/B/C candidate variants.

# Step 2 -- Execute, Measure Baseline vs Candidate & Keep or Revert
1. Run scoped variants (`1` writer, or `/gsd-quick-batch --research --validate --ws` for disjoint variants), measuring real baseline vs candidate outputs on exact current `HEAD` (recording any non-local hardware dependencies honestly as `EXTERNAL`).
2. Revert non-winning variants cleanly via `/gsd-undo`; graduate winning reusable `.cache/` scripts into primary-runner and CI-wired `tests/`; commit winners atomically (`git add` explicit paths; clean `git status --short`).
3. Log verified baseline vs candidate measurements, citations, and dead ends in evergreen `docs/research/` (updating `docs/research/README.md`).
4. Verify YAML `status:` on `VERIFICATION.md`, `fails_when`, and `state.validate --strict` (`valid === true && scope === "complete"`), mark winning branch ready for `/gsd-pr-branch` (holding `git push` and merges for approval), and submit `goal_report` `complete`.

Done when: `/gsd-quick --discuss` contract (`skip_discuss: false`), Gate-First + Fresh-HEAD baseline vs candidate proof, keep/revert cleanup, evergreen `docs/research/` report, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, and `goal_report` complete.
```

---

## goal-workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Atomically migrating flat or monolithic `.planning/phases/` into strictly file-disjoint `/gsd-workstreams` (`--ws <name>` space-form) on a clean default branch while preserving `SPEC.md`/`CONTEXT.md` provenance and unique `NN` phase numbers (edit only Line 2).

```text
/goal # Mission -- Convert Flat Planned Phases to Separated Workstreams
Phases: [PHASE_RANGE_OR_ALL] | TargetWorkstreams: [WS_LIST_OR_AUTO]

Migrate Line-2 phases from flat `.planning/phases/` into strictly file-disjoint `/gsd-workstreams` on a clean default-branch checkout ready for `N`-way worktree fan-out. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 1 -- Pre-Flight, Overlap & Partition
- Confirm clean default branch (`git status --short`; `git log --oneline -15`) and confirm via `git worktree list` that prior flat worktrees are merged and settled (return `blocked` if any remain; use `/gsd-workspace --new` for separate multi-repo `.planning/` roots).
- Ensure `.planning/active-workstream` is gitignored (`.gitignore` or `.git/info/exclude`).
- Run `/gsd-manager --analyze-deps` (file overlap, API/schema deps, data flow) plus `/gsd-phase` CRUD or `/gsd-mvp-phase` SPIDR if phases bundle tracks. Partition Line-2 phases across Line-2 streams (or optimal `N`-way split on `auto`), keeping completed baseline in origin and reserving `none` and `milestones`.

# Step 2 -- Migrate & Move Phases Preserving `SPEC.md`/`CONTEXT.md`
- Run `gsd-tools.cjs query workstream.create` for the first new stream with `--migrate-name` for origin, then create remaining streams.
- Move each stream's `phases/NN-slug/` via `git mv` preserving unique `NN` numbers plus in-flight `SPEC.md`, `CONTEXT.md`, `DISCUSSION-LOG.md`, `SUMMARY.md`, `VERIFICATION.md`, and receipt files (leaving root `ui-reviews/`, `onboarding/`, and `research-exp/` intact).
- Split `ROADMAP.md` and `REQUIREMENTS.md` 1:1 across streams. Arm outer `.planning/.gsd-allow-shrink` ONLY right before a `> 60%` shrink of `>= 40`-line `ROADMAP.md`/`STATE.md`, and delete it immediately afterward if unconsumed (`0` `W019`).

# Step 3 -- Reconcile `STATE.md`, Config & Active Pointer
- Sync each stream's `STATE.md` (`workstream`, existing `current_phase`, synced frontmatter/body, true plan counts, `YYYY-MM-DD` `last_activity`).
- Keep `workflow.use_worktrees: false`, `skip_discuss: false`, and root-only hooks in root `.planning/config.json`; put stream overrides in stream `config.json`; run `gsd-tools.cjs query workstream.set --clear`.

# Step 4 -- Validate All Streams, Commit & Report
- Verify every stream via space-form `--ws`: `ambiguous_matches` = `0`, `state.validate --strict --ws` (`valid === true && scope === "complete"`), `validate.consistency --ws`, `validate.health --ws`, and `workstream.progress` (`0` errors, `0` `W019`).
- Stage explicit paths (`git add`), verify clean `git status --short`, land `1` atomic commit ready for `N`-way fan-out (hold `git push`, tags, deletes), and submit `goal_report` `complete`.

Done when: `workstream.create --migrate-name`, `git mv` preserving `NN` + `SPEC.md`/`CONTEXT.md`, 1:1 split (`0` `W019`), `workstream.set --clear`, space-form `--ws` (`valid === true && scope === "complete"`), `1` commit, and `goal_report` pass.
```

---

## drift-close — Verification Drift Audit, 3-Tier Gap Closure & Milestone Close

**When to use:** Pure 1-click audit and closure of open verification, wiring, CI-baseline, and `.planning/` drift via `/gsd-verify-work`, `/gsd-audit-fix`, `/gsd-debug --diagnose`, and 3-tier GSD routing inside a T3 Code thread.

```text
/goal # Mission -- Verification Drift Closure & Safe Milestone Close
Audit `.planning/`, live wiring, CI baseline, and `.agents/local/checklist.md` against `HEAD`, close drift via 3-tier `@opengsd/gsd-core` routing, and close verified milestones cleanly. Follow `AGENTS.md` and `gsd-local-orchestrator`.

# Step 0 -- Resume, Pinning & Dirty-Tree Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; scratch in `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` inside a stream; preserve root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` (`workstream.complete` on default branch post-merge).
- On a dirty tree, fresh RO verifier audits/commits/reverts carried-over edits first. Keep `1` writer/worktree; escalate to fresh Planner after 2 failed repairs.

# Part 1 -- 6-Point Drift, Wiring & CI-Baseline Audit
Verify all 6 checks directly against disk and live runners:
1. **Dirs & `W019`:** Canonical `.planning/` root (`0` stray files, `0` unconsumed `.gsd-allow-shrink`); `NN-slug` phase dirs.
2. **ROADMAP/STATE & Probing:** Disk matches `ROADMAP.md`/`STATE.md`; `.planning/config.json` enables `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`.
3. **YAML `status:`, `fails_when` & Receipts:** Valid YAML `status:` (`passed`/`gaps_found`/`human_needed`) on `VERIFICATION.md`, `check verify-failure-directions` (`fails_when`), and `receipt.headSha === HEAD`.
4. **Live Wiring & CI Baseline:** Real production wiring, zero unwired meta-gates or orphaned `tests/*`, zero ungraduated `.cache/` scripts, green baseline build/typecheck/tests, shrinking-allowlist ratchets (`unexpected` and `stale` empty).
5. **Traceability & Checklist:** Zero `Pending` on executed reqs, refreshed `<= 6 KB` `.agents/local/checklist.md`, `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides`.
6. **GSD CLI:** `state.validate --strict` (`valid === true && scope === "complete"`), `validate consistency`/`health`, `audit-open`, `init manager` clean.

# Part 2 -- 3-Tier Gap Closure & Safe Milestone Close
- Run `/gsd-verify-work` on `stale`/`human_needed`, `/gsd-debug --diagnose` on unclear bugs, `/gsd-audit-fix` for UAT drift. Route fixes: `/gsd-fast` (`1-2` files + test), `/gsd-quick --discuss` (`2-5` files), or `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` (`> 5` files).
- Once verified, run `/gsd-audit-milestone` -> `/gsd-complete-milestone` (`--dry-run` -> `--confirm`), guarding quirks (req split, roadmap re-derive, `.gsd-allow-shrink` cleanup, `STATE.md` sync). Register deferrals via `audit-open acknowledge`, report `EXTERNAL` honestly (`software-complete; release blocked on EXTERNAL rows`), submit `goal_report` `complete`.

Done when: 6-point drift, live wiring, CI baseline, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, `<= 6 KB` checklist, clean `git status --short`, and `goal_report` pass on `HEAD`.
```

---

## goal-e2e-triage — Live Primary 1-to-N E2E Probing & 3-Tier GSD Triage

**When to use:** Running live compiled-stack Primary `1 -> N` plus autonomous exploratory self-navigation E2E, capturing local screenshots and video recordings, classifying defects with the 8-code taxonomy, diagnosing via `/gsd-verify-work` and `/gsd-debug --diagnose`, and routing fixes through the 3-tier GSD ladder (edit only Line 2).

```text
/goal # Mission -- Live E2E Probing & 3-Tier GSD Triage
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | MediaDir: [E2E_MEDIA_RUN_DIR]

Verify Line-2 target live on the compiled stack, save untracked media in Line-2 dir, classify defects with the 8-code taxonomy, and close them via 3-tier `@opengsd/gsd-core` routing. Follow `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Probing Config & Live Stack
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` (`workflow.use_worktrees: false`).
- Confirm `.planning/config.json` enables `live_dom_uat`, `deep_verify`, `deep_verify_all_phases`, `ui_interaction_capture`, `skip_discuss: false`. Boot real compiled backend and built frontend (zero closure-injection mocks).

# Step 1 -- Authentic Human-Like Primary `1 -> N`, Combinatorial & Exploratory Capture
1. Run **Primary `1 -> N` journeys** first (happy path + recovery) with a visible DOM cursor overlay, click ripple, and paced interpolated pointer; use UI-only flows (zero database/REST backdoor seeding); assert `naturalWidth > 0`, non-uniform canvas variance, and `>= 5s` continuous progression; fail loudly on unrequested blocking startup modals.
2. Run **pairwise combinatorial** E2E (pre-login, multi-role, disabled resources), **cross-surface DOM contradiction probes** (status pills vs table rows), and **exploratory self-navigation** via `gsd-dom-verifier`, `gsd-behavior-verifier`, and `/gsd-ui-review` using full pointer/focus user-event portal helpers asserting DOM/HTTP/console, fail-closed auth (`401`/`403`, zero leaked nav), **Zero-Hidden-Feature**, and **Outcome-Clarity**.
3. Save untracked screenshots, `2x`-`4x` crops, and visible-cursor E2E video in Line-2 dir under `.cache/e2e-media/` (`0` tracked binaries in `git status --short`).

# Step 2 -- 8-Code Triage, Diagnosis & 3-Tier GSD Routing
1. Write `.planning/ui-reviews/` `FINDINGS.md` and 100%-mapped `FIX-PROPOSALS.md` with `P0`/`P1`/`P2`, 8 codes (`UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`), media timestamps, and `fails_when` oracles.
2. Run `/gsd-verify-work` and `/gsd-debug --diagnose` on unclear causes. Route Tier 3 (`1-2` files) to `/gsd-fast` + wired E2E test, Tier 2 (`2-5` files) to `/gsd-quick --discuss`, Tier 1 (cross-layer/auth/wiring) to `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work`.
3. Enforce max `2` retries/tier and max `2` visual-critic rounds (escalate to `/gsd-discuss-phase` or operator). Re-run E2E on new `HEAD`, confirm `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, continuous merge at `0 P0 / 0 P1`, and submit `goal_report` `complete`.

Done when: visible-cursor Primary `1 -> N` + pairwise/cross-surface + self-navigation captures `.cache/e2e-media/` media, 8-code reports + 3-tier fixes + wired E2E tests + `fails_when` + `state.validate --strict` (`valid === true && scope === "complete"`) pass at `0 P0 / 0 P1` with `goal_report` submitted.
```

---

## goal-fitment-audit — 5-Archetype Codebase Fitment, Live Wiring & Testing Docs Audit

**When to use:** Executing a skeptical 5-archetype codebase fitment audit directly in T3 Code to expose unwired modules, split-brain store/runtime state, stub pipelines, cross-layer math mismatches, unauthenticated legacy routes, and testing-docs or packaging drift, routing fixes via 3-tier `@opengsd/gsd-core` (edit only Line 2).

```text
/goal # Mission -- 5-Archetype Codebase Fitment & Live Wiring Audit
Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [WS_OR_MAIN]

Audit the Line-2 scope skeptically across all 5 codebase fitment archetypes, verify active `operator-words*.md` and `"Validated Baseline"` claims against live production code, check mandatory `docs/how-to/testing-and-verification/`, and route findings through 3-tier `@opengsd/gsd-core`. Follow `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Pinning & Baseline Claims
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` (`workflow.use_worktrees: false`).
- Inspect active `docs/reference/requirements/operator-words*.md` shards, active `REQUIREMENTS.md`, and `"Validated Baseline"` claims via compact read-only scouts (`<= 20`-line summaries).

# Step 1 -- Audit All 5 Fitment Archetypes in Live Code
Trace production entrypoints, live non-test callers, UI controls, store-to-runtime wiring, cross-layer math, and auth boundaries:
1. **Unit-Test-Only Islands:** Modules, workers, or services with `0` live non-test callers.
2. **Split-Brain Store vs. Runtime:** Persisted database/config/UI stores disconnected from live runtime state.
3. **Manual-CRUD Stubs Masquerading as Live Pipelines:** Routes or UI buttons returning static CRUD stubs rather than invoking the live pipeline.
4. **Cross-Layer Contract, Unit-Space & Sidecar-Metadata Math Mismatches:** Coordinate, unit, timestamp, schema, or sidecar metadata math disagreeing across layers.
5. **Orphaned Unauthenticated Legacy vs. Versioned API Route Splits:** Unauthenticated legacy routes mounted alongside authenticated versioned API routes.

# Step 2 -- Testing Docs, Anti-Evasion Hygiene & Packaging Parity
- Verify `docs/how-to/testing-and-verification/` stays complete (landing `README.md`, Primary vs Secondary split, Operator-Word Verification Methods, Honesty Boundary table, full script/CI inventory).
- Verify extension-wide scratch hygiene (blocking `.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus immutable shrinking baseline), local launcher source-mtime staleness rebuilds, and secondary deployment/container/installer config + deploy-bundle parity in CI.

# Step 3 -- 3-Tier GSD Remediation & Verification
- Route Tier-3 `1-2` file fixes to `/gsd-fast`, Tier-2 `2-5` file wiring/contract fixes to `/gsd-quick --discuss`, and Tier-1 architectural/auth/pipeline gaps to `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work` (unclear causes -> `/gsd-debug --diagnose`).
- Pair every fix with permanent wired AST/contract parity tests and falsifiable `fails_when` (`check verify-failure-directions`). Confirm `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and submit `goal_report`.

Done when: all 5 fitment archetypes, `operator-words*.md` and `"Validated Baseline"` checks, `docs/how-to/testing-and-verification/`, anti-evasion/parity gates, 3-tier GSD routing, `fails_when`, `state.validate --strict` (`valid === true && scope === "complete"`), and `goal_report` pass.
```
