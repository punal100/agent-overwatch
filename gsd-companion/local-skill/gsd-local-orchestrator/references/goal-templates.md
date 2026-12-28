# Co-Located `/goal ` Templates (`gsd-local-orchestrator`)

Eight reusable column-0 `/goal ` templates for local T3 Code, OpenCode, and Antigravity sessions. Every fenced block is strictly `<= 3,500` characters, places `[SQUARE_BRACKET]` fill-ins strictly on Line 2, uses zero angle-bracket tags, and ends with an explicit `Done when:` exit criterion. Measure the final instantiated prompt before dispatch and confirm length stays strictly `< 3,600` characters (`< 4,000` ceiling).

## 1. `auto-phase` -- Full Autonomous GSD Phase Delivery

```text
/goal # auto-phase -- Full Autonomous GSD Phase Delivery
Target: [PHASE_OR_MILESTONE] | Workstream: [STREAM_OR_DEFAULT]

Deliver the Line-2 target end-to-end through native `@opengsd/gsd-core` lifecycle stages inside the Line-2 workstream. Follow root `AGENTS.md` and gitignored `.agents/local/checklist.md` (via root repo pointer in worktrees).

# Step 0 -- Resume, Pinning & Dirty-Tree Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when scoped to a workstream; keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` untouched on feature branches.
- On a dirty working tree, run a fresh read-only verifier to audit, commit, or revert carried-over changes before starting. Keep `1` writer per worktree and absorb bulk reads in subagents (`<= 20`-line summaries).

# Step 1 -- Full GSD Phase Pipeline (Zero Bypass)
1. Run `/gsd-spec-phase` (confirm ambiguity `<= 0.20` plus Step `5.5` edge and Step `5.6` must-NOT exclusions).
2. Run `/gsd-discuss-phase` locking numbered `D-NN` decisions, canonical refs, `## Deferred Ideas`, and `DISCUSSION-LOG.md`.
3. Run `/gsd-plan-phase` using `Context7`/`ctx7` -> official docs -> `websearch` and require `gsd-plan-checker` (Dims `7`, `7b`, `11`) to pass with zero blockers before execution.
4. Run `/gsd-execute-phase` (`1` writer, atomic explicit-path commits, graduating any reusable `.cache/` checks into primary-runner and CI-wired `tests/`).
5. Run `/gsd-verify-work` (enabling `deep_verify`, `live_dom_uat`, and `ui_interaction_capture` where applicable), verifying YAML `status:`, falsifiable `fails_when` (`check verify-failure-directions`), and `state.validate --strict` returning `valid === true && scope === "complete"`.
6. Close discovered gaps via `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only`; after 2 failed attempts on one issue, bisect diff and escalate to a fresh Planner.

# Step 2 -- Truthful Report
Record any genuinely non-local hardware or external gates honestly as `EXTERNAL` (reason, unblock command, owner). Submit `goal_report` `complete` with exact commit SHAs, test outputs, and `EXTERNAL` rows; return `blocked` solely on external blockers.

Done when: `/gsd-spec-phase`, `/gsd-discuss-phase`, `/gsd-plan-phase` (`gsd-plan-checker` green), `/gsd-execute-phase`, `/gsd-verify-work` (`valid === true && scope === "complete"`, YAML `status:`, `fails_when`), clean `git status --short`, and `goal_report` pass on current `HEAD`.
```

## 2. `spec-and-discuss` -- Upfront Spec & Discussion Gate

```text
/goal # spec-and-discuss -- Upfront Spec & Discussion Gate
Target: [PHASE_OR_SCOPE] | Workstream: [STREAM_OR_DEFAULT]

Run the dedicated upfront `@opengsd/gsd-core` specification and discussion gate for the Line-2 target before any implementation plan or compute sweep begins. Follow `AGENTS.md` and `.agents/local/checklist.md`.

# Step 1 -- Ground Truth & Anti-Impossible-Chase Audit
- Read `.planning/STATE.md`, active `REQUIREMENTS.md`, `ROADMAP.md`, and live codebase entrypoints via compact read-only scouts (`<= 20`-line summaries).
- Query `Context7`/`ctx7` -> official docs -> `websearch` to verify real APIs, constraints, and runtime feasibility before locking assumptions.

# Step 2 -- `/gsd-spec-phase`
- Execute `/gsd-spec-phase` with space-form `--ws` when inside a workstream.
- Score all 4 clarity dimensions (Goal `35%`, Boundary `25%`, Constraint `20%`, Acceptance `20%`) until ambiguity is `<= 0.20`.
- Complete Step `5.5` Edge-Completeness Probe and Step `5.6` Prohibition-Completeness Probe (must-NOT list) explicitly ruling out infeasible targets, retired components, unrequested redesigns, and container/environment impossibilities.

# Step 3 -- `/gsd-discuss-phase`
- Execute `/gsd-discuss-phase` to author genuine `CONTEXT.md` + `DISCUSSION-LOG.md` containing sequential `D-NN` decisions, canonical refs, code context, and explicit `## Deferred Ideas`.
- Keep `workflow.skip_discuss: false` in `.planning/config.json` and confirm zero implementation code files are modified during this gate.

# Step 4 -- Validate & Report
- Run `gsd-tools.cjs query state.validate --strict` (`valid === true && scope === "complete"`), commit spec and discussion artifacts atomically (`git add` explicit paths), and submit `goal_report` summarizing locked `D-NN` decisions, must-NOT exclusions, and deferred ideas.

Done when: `SPEC.md` (`ambiguity <= 0.20` with edge + must-NOT probes), `CONTEXT.md` (`D-NN` + `## Deferred Ideas`), `DISCUSSION-LOG.md`, `state.validate --strict` (`valid === true && scope === "complete"`), atomic commit, and `goal_report` finish cleanly.
```

## 3. `quick-discuss` -- Scoped Tier-2 GSD Quick Change

```text
/goal # quick-discuss -- Scoped Tier-2 GSD Quick Change
Task: [SCOPED_TASK] | Workstream: [STREAM_OR_DEFAULT]

Execute the Line-2 medium-scope (`2-5` files or `1-2` scoped design choices) change through native `@opengsd/gsd-core` Tier-2 workflow. Follow `AGENTS.md` and `.agents/local/checklist.md`.

# Step 1 -- Scope Check & `/gsd-quick --discuss`
- Verify the Line-2 task fits Tier-2 bounds (`2-5` files, clear bounded interface). If cross-layer architecture or `> 5` files emerge, pause and escalate cleanly to Tier-1 `/gsd-spec-phase` -> `/gsd-discuss-phase`.
- Run `/gsd-quick --discuss` (or `/gsd-quick --full` when research and validation are warranted) with space-form `--ws` if inside a workstream, locking quick `CONTEXT.md`, `PLAN.md`, read-only boundaries, and falsifiable `fails_when` criteria before editing.
- Use `Context7`/`ctx7` -> official docs -> `websearch` for any library/API verification.

# Step 2 -- Execute & Wire Permanent Tests
- Implement the planned change (`1` writer per worktree), wiring production entrypoints directly (zero closure-only mock shortcuts).
- Add or update permanent regression tests inside tracked `tests/` wired directly into the primary test runner and CI; graduate any `.cache/` helper script in the same commit.

# Step 3 -- Verify & Report
- Run the primary test runner, typecheck/build, `check verify-failure-directions`, and `state.validate --strict` (`valid === true && scope === "complete"`).
- Verify clean `git status --short`, commit explicit paths atomically, and submit `goal_report` with commit SHA, test output, and verified files.

Done when: quick `CONTEXT.md`, `PLAN.md`, `SUMMARY.md`, wired primary-runner tests passing on current `HEAD`, `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and `goal_report` complete.
```

## 4. `fast-fix` -- Trivial Tier-3 Fix With Regression Test

```text
/goal # fast-fix -- Trivial Tier-3 Fix With Regression Test
Fix: [EXACT_SYMPTOM_OR_CHANGE] | Files: [TARGET_FILES]

Apply the Line-2 trivial, zero-ambiguity (`1-2` files) fix through native `@opengsd/gsd-core` Tier-3 `/gsd-fast`. Follow `AGENTS.md` and `.agents/local/checklist.md`.

# Step 1 -- Confirm Scope & Isolate Root Cause
- Inspect the Line-2 target files and confirm the fix stays within `1-2` files with zero architectural ambiguity. If broader coupling appears, escalate immediately to `/gsd-quick --discuss` or `/gsd-debug --diagnose`.
- Reproduce the symptom with a focused failing test or command output before editing.

# Step 2 -- Execute `/gsd-fast` & Wire Regression Test
- Run `/gsd-fast` to land the minimal root-cause fix inline (zero unnecessary subagent sprawl).
- Add or update a permanent regression test inside tracked `tests/` wired directly into the primary test runner proving the previous failure now passes and fails closed on regression.

# Step 3 -- Verify & Commit
- Run the primary test runner and typecheck/build on current `HEAD` confirming `0` failures.
- Check `git status --short`, stage explicit paths only (`git add`), commit atomically, and submit `goal_report` citing exact commit SHA, repro-before vs pass-after output, and modified files.

Done when: `/gsd-fast` fix, permanent wired regression test, primary test runner green on current `HEAD`, clean `git status --short`, atomic commit, and `goal_report` finish.
```

## 5. `e2e-probe-and-triage` -- Live E2E Probing & 3-Tier GSD Triage

```text
/goal # e2e-probe-and-triage -- Live E2E Probing & 3-Tier GSD Triage
Surface: [JOURNEY_OR_PHASE] | Workstream: [STREAM_OR_DEFAULT]

Run authentic human-like live end-to-end verification and autonomous exploratory probing on the Line-2 surface, capture local review media, classify findings with the 8-code taxonomy, and route every verified defect through 3-tier `@opengsd/gsd-core` remediation.

# Step 1 -- Authentic Human-Like Primary `1 -> N` E2E & Exploratory Self-Navigation
- Start the real compiled backend and built frontend (zero injected-closure production shortcuts) and run scripted Primary `1 -> N` user-journey E2E checks first before secondary views or harnesses.
- Enforce the Authentic Human-Like E2E Standard: inject a non-intercepting visible DOM cursor overlay with click ripple and paced interpolated pointer movement; execute user flows strictly via visible UI controls (zero database or REST backdoor seeding for user actions); assert rendered media pixels (`naturalWidth > 0`, non-uniform canvas pixel variance) and `>= 5s` continuous live stream or state progression; fail loudly on any unrequested blocking startup modal rather than auto-bypassing it.
- Run pairwise combinatorial covering-array E2E across roles, profiles, and resource states (pre-login, multi-role, disabled resources), automated cross-surface DOM contradiction probes (status pills vs actual table row counts), and autonomous exploratory self-navigation via GSD native probing (`live_dom_uat`, `deep_verify`, `ui_interaction_capture`, `/gsd-ui-review`) using full pointer/focus user-event helpers on headless UI portals, asserting DOM transitions, HTTP responses, clean console logs, fail-closed auth, Zero-Hidden-Feature reachability, and Outcome-Clarity.
- Save all untracked screenshots, `2x`-`4x` crops, and video recordings under `.cache/e2e-media/` in a dated per-run folder.

# Step 2 -- 8-Code Classification & 100%-Mapped Fix Proposals
- Write `.planning/ui-reviews/` `FINDINGS.md` and `FIX-PROPOSALS.md` tagging every issue with one of the 8 codes (`UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`), exact media filenames/timestamps, and binary pass/fail oracles.

# Step 3 -- 3-Tier GSD Triage, Bounded Loops & Merge Readiness
- Route Tier-3 `1-2` file defects to `/gsd-fast`, Tier-2 `2-5` file defects to `/gsd-quick --discuss`, Tier-1 architectural/wiring defects to `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only`, and unclear causes to `/gsd-debug --diagnose`.
- Add a permanent wired E2E regression test for every fixed product bug. Enforce max `2` fix retries per tier and max `2` visual-critic rounds before escalating to `/gsd-discuss-phase` or operator decision.
- Re-run live E2E on new `HEAD`; mark ready for continuous merge immediately at verified `0 P0 / 0 P1` with zero tracked media binaries in `git status --short`.

Done when: authentic visible-cursor Primary `1 -> N` + pairwise/cross-surface + exploratory probing, `.cache/e2e-media/` captures, 8-code `FINDINGS.md`/`FIX-PROPOSALS.md`, 3-tier GSD fixes + wired E2E tests, `0 P0 / 0 P1` on current `HEAD` (or escalation), clean `git status --short`, and `goal_report` complete.
```

## 6. `research-experiment` -- Time-Boxed R&D Experiment Loop

```text
/goal # research-experiment -- Time-Boxed R&D Experiment Loop
Workstream: [EXP_STREAM] | Hypothesis: [HYPOTHESIS_OR_GAP] | Metric: [TARGET_METRIC]

Run a time-boxed `@opengsd/gsd-core` R&D experiment for the Line-2 hypothesis inside the Line-2 workstream with Gate-First discipline and Fresh-HEAD verification. Follow `AGENTS.md` and `.agents/local/checklist.md`.

# Step 0 -- Isolation, Gate-First & Lightweight Discuss Contract
- Cold resume from stream `STATE.md` + `git log --oneline -15`; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` to Line-2 stream; keep root `.planning/{PROJECT.md,STATE.md,config.json}` and sibling streams untouched.
- Confirm higher-priority blocking requirement and wiring gates are green or assigned before spending compute (Gate-First rule), and verify `job.headSha === HEAD` before every benchmark run (Fresh-HEAD rule).
- Lock a lightweight `/gsd-quick --discuss` contract (hypothesis, baseline metric, explicit must-NOT boundaries, `fails_when`, rollback plan, and time/compute budget) with `workflow.skip_discuss: false`.

# Step 1 -- Forensic Gap Audit & 3-Tier Research
- Audit live runtime code against active `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/`, classifying gaps `SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED`.
- Run `Context7`/`ctx7` -> official docs -> `websearch` to design falsifiable A/B/C variants; confine scratch outputs strictly to `.cache/research-exp/`.

# Step 2 -- Execute, Benchmark, Keep or Revert
- Run scoped variants (`1` writer, or `/gsd-quick-batch --research --validate --ws` for disjoint variants), measuring real baseline vs candidate metrics on current `HEAD`.
- Revert non-winning variants cleanly via `/gsd-undo`; graduate winning reusable `.cache/` scripts into primary-runner and CI-wired `tests/`; record verified numbers, citations, and dead ends in evergreen `docs/research/` (updating `docs/research/README.md`).
- Validate stream with `state.validate --strict` (`valid === true && scope === "complete"`), YAML `status:`, and `fails_when`; mark winning branch ready for `/gsd-pr-branch` (holding `git push` and merges for approval).

Done when: `/gsd-quick --discuss` contract, Fresh-HEAD baseline vs final metrics, keep/revert cleanup, evergreen `docs/research/` report, `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and `goal_report` complete.
```

## 7. `workstream-split` -- Split Flat Phases Into Parallel Workstreams

```text
/goal # workstream-split -- Split Flat Phases Into Parallel Workstreams
Origin: [ORIG_STREAM] | Partition: [PARTITION_PLAN_OR_AUTO]

Convert flat `.planning/phases/` into strictly file-disjoint parallel `/gsd-workstreams` on a clean default-branch checkout ready for immediate `N`-way worktree fan-out. Follow `AGENTS.md` and `.agents/local/checklist.md`.

# Step 1 -- Pre-Flight & 3-Dimension Overlap Partition
- Confirm clean default branch (`git status --short`; `git log --oneline -15`) and confirm via `git worktree list` that prior flat worktrees are merged and settled (return `blocked` if unsettled flat worktrees remain).
- Ensure `.planning/active-workstream` is gitignored (`.gitignore` or `.git/info/exclude`).
- Run `/gsd-manager --analyze-deps` (file overlap, API/schema deps, data flow) plus `/gsd-phase` CRUD or `/gsd-mvp-phase` if phases bundle unrelated tracks. Apply Line-2 partition (or optimal file-disjoint `N`-way split on `auto`), preserving baseline in Line-2 origin and reserving `none` and `milestones`.

# Step 2 -- Migrate & Move Phases Preserving Unique `NN`
- Run `gsd-tools.cjs query workstream.create` for the first new stream passing `--migrate-name` set to Line-2 origin, then create remaining streams.
- Move each stream's `phases/NN-slug/` via `git mv` preserving original globally unique `NN` numbers plus in-flight `SUMMARY.md`, `VERIFICATION.md`, and receipt files (leaving root `ui-reviews/`, `onboarding/`, and `research-exp/` intact).
- Partition `ROADMAP.md` and `REQUIREMENTS.md` 1:1 across streams. Arm outer `.planning/.gsd-allow-shrink` ONLY right before a `> 60%` whole-file shrink of `>= 40`-line `ROADMAP.md`/`STATE.md`, and remove it immediately afterward if unconsumed (`0` `W019`).

# Step 3 -- Reconcile `STATE.md`, Config & Clear Active Pointer
- Synchronize each stream's `STATE.md` (`workstream`, existing `current_phase`, synced frontmatter/body, true plan counts, `YYYY-MM-DD` `last_activity`).
- Keep root `workflow.use_worktrees: false` and root-only hooks in root `.planning/config.json`; put stream overrides in stream `config.json`; run `gsd-tools.cjs query workstream.set --clear`.

# Step 4 -- Validate All Streams & Commit Atomically
- Verify every stream using space-form `--ws`: `ambiguous_matches` = `0`, `state.validate --strict --ws` (`valid === true && scope === "complete"`), `validate.consistency --ws`, `validate.health --ws`, and `workstream.progress` (`0` errors, `0` `W019`).
- Stage explicit paths (`git add`), verify clean `git status --short`, land 1 atomic commit ready for `N`-way worktree fan-out, and submit `goal_report` `complete`.

Done when: `workstream.create --migrate-name`, `git mv` preserving unique `NN` + in-flight files, 1:1 split (`0` `W019`), `workstream.set --clear`, space-form `--ws` validation (`valid === true && scope === "complete"`), 1 atomic commit, and `goal_report` pass.
```

## 8. `codebase-fitment-audit` -- 5-Archetype Live Fitment & Wiring Audit

```text
/goal # codebase-fitment-audit -- 5-Archetype Live Fitment & Wiring Audit
Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [STREAM_OR_DEFAULT]

Run a skeptical 5-archetype codebase fitment audit across the Line-2 scope reconciling live runtime wiring, active `operator-words*.md` shards, `"Validated Baseline"` claims, and mandatory testing docs through native `@opengsd/gsd-core` triage. Follow `AGENTS.md` and `.agents/local/checklist.md`.

# Step 0 -- Ground Truth & Scope Pinning
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` (`workflow.use_worktrees: false`).
- Collect active `docs/reference/requirements/operator-words*.md` shards, active `REQUIREMENTS.md`, and recent `"Validated Baseline"` or verification claims using compact read-only scouts (`<= 20`-line summaries).

# Step 1 -- Audit All 5 Codebase Fitment Archetypes
Inspect real production call graphs, stores, API routes, UI triggers, and cross-layer schemas for:
1. **Unit-Test-Only Islands:** Modules, services, or workers with `0` live non-test callers in production entrypoints.
2. **Split-Brain Store vs. Runtime:** Database, config, or UI stores persisted cleanly yet disconnected from live runtime state or workers.
3. **Manual-CRUD Stubs Masquerading as Live Pipelines:** Endpoints or UI buttons returning synthetic/static CRUD records rather than invoking the live processing pipeline.
4. **Cross-Layer Contract, Unit-Space & Sidecar-Metadata Math Mismatches:** Coordinate/unit/schema/timestamp/metadata conversions drifting between backend, frontend, storage, and sidecar manifests.
5. **Orphaned Unauthenticated Legacy vs. Versioned API Route Splits:** Legacy unauthenticated routes left mounted alongside newer authenticated versioned API routes.

# Step 2 -- Mandatory Testing Docs, Scratch Anti-Evasion & Config Parity
- Verify `docs/how-to/testing-and-verification/` exists and stays current (landing `README.md`, Primary vs Secondary split, Operator-Word Verification Methods, Honesty Boundary table, full script/CI inventory).
- Verify extension-wide scratch hygiene (blocking `.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus immutable shrinking baseline), source-mtime staleness rebuilds in local launchers, and secondary deployment/container/installer config parity in CI.

# Step 3 -- 3-Tier GSD Routing & Report
- Classify every finding by archetype, live caller/route evidence, and GSD tier (`/gsd-fast`, `/gsd-quick --discuss`, or `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps`), adding AST or contract parity tests with `fails_when`.
- Confirm `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and submit `goal_report`.

Done when: all 5 fitment archetypes, `operator-words*.md` reconciliation, `docs/how-to/testing-and-verification/` check, anti-evasion/parity audit, 3-tier GSD routing, `fails_when`, `state.validate --strict` (`valid === true && scope === "complete"`), and `goal_report` finish.
```

## Safety Boundary

Hold `git push`, default-branch merges, release tags, package publishes, destructive deletes, and paid spend for explicit operator approval, and never print, log, or commit secrets, tokens, private keys, or credential-bearing URLs.
