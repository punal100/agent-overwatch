# Co-Located `/goal ` Templates (`local-orchestrator`)

Eight reusable plain column-0 `/goal ` templates for local T3 Code, OpenCode, and Antigravity sessions. Every fenced block is strictly `<= 3,500` characters, opens with Step-1 native GSD workflow loading, enforces clean technical Conventional Commits omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers, places `[SQUARE_BRACKET]` fill-ins strictly on Line 2, uses zero angle-bracket tags, and ends with an explicit `Done when:` exit criterion. Measure every instantiated prompt before dispatch to confirm plain column-0 `/goal ` prefix and length `<= 3,500` characters (`< 3,600` checked cap, `< 4,000` ceiling).

## 1. `auto-phase` -- Full Autonomous GSD Phase Delivery

```text
/goal # auto-phase -- Full Autonomous GSD Phase Delivery
Target: [PHASE_OR_MILESTONE] | Workstream: [STREAM_OR_DEFAULT]

Deliver the Line-2 target end-to-end through native `@opengsd/gsd-core` inside the Line-2 workstream. Follow root `AGENTS.md`, live `.planning/STATE.md` (sole sprint/wave authority), and permanent standing nitpicks at `{repo-root}/.agents/local/checklist.md` (or tracked `docs/reference/standing-checklist.md`, `<= 16 KB`/shard; zero transient status overwrites).

# Step 0 -- Resume, Idle-Worktree Guard & Pinning
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; confirm worktree is idle/settled (`1` writer per worktree, `1` writer on root checkout, ephemeral per-run test ports).
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when scoped; keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` Coordinator-owned on feature branches.
- On a dirty tree, run a fresh read-only verifier to audit, commit, or revert carried-over edits first. Absorb bulk reads in subagents (`<= 20`-line summaries) and batch read-only audits into compound commands.

# Step 1 -- Load Native GSD Workflow & Execute Single Native Orchestrator
1. Load native GSD workflow first: OpenCode `skill` (`gsd-autonomous` or `gsd-progress`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-autonomous/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/autonomous.md` or MCP `gsd://workflows/autonomous.md`.
2. Confirm `.planning/config.json` enables `hooks.workflow_guard`, `hooks.community`, `workflow.text_mode`, `skip_discuss: false`, `ai_integration_phase`, `windows_enforce`, `compact_content`, `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, and `ui_interaction_capture`.
3. Run `/gsd-spec-phase N` explicitly beforehand if spec disambiguation is needed (else `workflow.specless_probe_fallback`). Drive via `/gsd-autonomous --only N --text` or `/gsd-progress --next --auto` (`discuss -> ui-phase -> plan -> execute -> code-review -> verification routing -> ui-review`; invoke `/gsd-verify-work` explicitly for interactive UAT, using `Context7`/`ctx7` -> official docs -> `websearch` and wired `tests/`).
4. Require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `fails_when` (`check verify-failure-directions N --raw`), and `state.validate --strict` (`valid === true && scope === "complete"`). On `gaps_found`, auto-run `/gsd-plan-phase N --gaps` -> `/gsd-execute-phase N --gaps-only` -> `/gsd-audit-fix` before reporting complete (fresh Planner after 2 failures).

# Step 2 -- Truthful Report & Clean Commits
Use technical Conventional Commits (`type(scope): summary`) omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers. Record non-local gates honestly as `EXTERNAL` (reason, unblock command, owner); treat `could_not_look` as `NOT RUN`. Submit `goal_report` `complete` with SHAs, `covered_digest`, test outputs, and `EXTERNAL` rows (`blocked` solely on external blockers).

Done when: Step-1 native workflow loads, single native orchestrator completes with `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gaps_found` loops resolve, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, and `goal_report` pass on current `HEAD`.
```

## 2. `spec-and-discuss` -- Upfront Spec & Discussion Gate

```text
/goal # spec-and-discuss -- Upfront Spec & Discussion Gate
Target: [PHASE_OR_SCOPE] | Workstream: [STREAM_OR_DEFAULT]

Run the dedicated upfront `@opengsd/gsd-core` specification and discussion gate for the Line-2 target before any implementation plan or compute sweep begins. Follow `AGENTS.md`, `.planning/STATE.md`, and permanent standing nitpicks at `{repo-root}/.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`).

# Step 1 -- Load Native GSD Workflows & Ground Truth
- Load native GSD workflows explicitly first: on OpenCode invoke `skill` tool for `gsd-spec-phase` and `gsd-discuss-phase` + read `@`-referenced workflow `.md`; on Antigravity call `read_file` on `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `read_resource` `gsd://workflows/{name}.md`.
- Read `.planning/STATE.md`, active `REQUIREMENTS.md`, `ROADMAP.md`, and live codebase entrypoints via compact read-only scouts (`<= 20`-line summaries).
- Query `Context7`/`ctx7` -> official docs -> `websearch` to verify real APIs, constraints, and runtime feasibility before locking assumptions.

# Step 2 -- `/gsd-spec-phase`
- Execute `/gsd-spec-phase` with space-form `--ws` when inside a workstream.
- Score all 4 clarity dimensions (Goal `35%`, Boundary `25%`, Constraint `20%`, Acceptance `20%`) until ambiguity is `<= 0.20`.
- Complete Step `5.5` Edge-Completeness Probe and Step `5.6` Prohibition-Completeness Probe (must-NOT list) explicitly ruling out infeasible targets, retired components, unrequested redesigns, and environment impossibilities.

# Step 3 -- `/gsd-discuss-phase`
- Execute `/gsd-discuss-phase` to author genuine `CONTEXT.md` + `DISCUSSION-LOG.md` containing sequential `D-NN` decisions, canonical refs, code context, and explicit `## Deferred Ideas`.
- Keep `workflow.skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, and `workflow.text_mode: true` in `.planning/config.json` and confirm zero implementation code files are modified during this gate.

# Step 4 -- Validate & Report
- Run `gsd-tools.cjs query state.validate --strict` (`valid === true && scope === "complete"` on active phases), commit explicit paths atomically via clean technical Conventional Commits (`type(scope): summary`) omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers, and submit `goal_report` summarizing locked `D-NN` decisions, must-NOT exclusions, and deferred ideas.

Done when: Step-1 native workflows load, `SPEC.md` (`ambiguity <= 0.20` with edge + must-NOT probes), `CONTEXT.md` (`D-NN` + `## Deferred Ideas`), `DISCUSSION-LOG.md`, `state.validate --strict` (`valid === true && scope === "complete"`), atomic commit, and `goal_report` finish cleanly.
```

## 3. `quick-discuss` -- Scoped Tier-2 GSD Quick Change

```text
/goal # quick-discuss -- Scoped Tier-2 GSD Quick Change
Task: [SCOPED_TASK] | Workstream: [STREAM_OR_DEFAULT]

Execute the Line-2 medium-scope (`2-5` files or `1-2` scoped design choices) change through native `@opengsd/gsd-core` Tier-2 validated workflow. Follow `AGENTS.md`, `.planning/STATE.md`, and permanent standing nitpicks at `{repo-root}/.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`, `<= 16 KB`/shard).

# Step 1 -- Load Native Workflow, Scope Check & `/gsd-quick --discuss --validate`
- Load the native GSD workflow explicitly first: on OpenCode invoke `skill` tool for `gsd-quick` (or `gsd-quick-batch`) and read `@`-referenced workflow `.md`; on Antigravity call `read_file` on `~/.gemini/config/skills/gsd-quick/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/quick.md` or MCP `read_resource` `gsd://workflows/quick.md`.
- Verify the Line-2 task fits Tier-2 bounds (`2-5` files, clear bounded interface). If cross-layer architecture or `> 5` files emerge, escalate cleanly to Tier-1 `/gsd-spec-phase` -> `/gsd-autonomous --only N --text`.
- Run `/gsd-quick --discuss --validate` (or `--full`; `/gsd-quick-batch --validate` for disjoint batches) with space-form `--ws` if inside a workstream, enabling `gsd-plan-checker` and `gsd-verifier` and locking quick `CONTEXT.md`, `PLAN.md`, and falsifiable `fails_when` criteria before editing.
- Use `Context7`/`ctx7` -> official docs -> `websearch` for library/API verification.

# Step 2 -- Execute & Wire Permanent Tests
- Implement the planned change (`1` writer per worktree, `1` writer on root checkout, ephemeral per-run test ports), wiring production entrypoints directly (zero closure-only mock shortcuts).
- Add or update permanent regression tests inside tracked `tests/` wired directly into the primary test runner and CI (zero silent `t.skip`/`.skip` additions); graduate any `.cache/` helper script in the same commit.

# Step 3 -- Verify, Close Gaps & Report
- Run the primary test runner, typecheck/build, `check verify-failure-directions N --raw`, and `state.validate --strict` (`valid === true && scope === "complete"`), confirming `verification.status === "passed"` + `covered_digest` (on `gaps_found`, run `/gsd-audit-fix` or `--gaps`/`--gaps-only` before reporting complete).
- Verify clean `git status --short`, commit explicit paths atomically via clean technical Conventional Commits (`type(scope): summary`) omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers, and submit `goal_report` with commit SHA, `covered_digest`, test output, and verified files.

Done when: Step-1 native workflow loads, `/gsd-quick --discuss --validate` (or `--full`) completes with `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), wired primary-runner tests pass on `HEAD`, `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and `goal_report` complete.
```

## 4. `fast-fix` -- Trivial Tier-3 Fix With Regression Test

```text
/goal # fast-fix -- Trivial Tier-3 Fix With Regression Test
Fix: [EXACT_SYMPTOM_OR_CHANGE] | Files: [TARGET_FILES]

Apply the Line-2 trivial, zero-ambiguity (`1-2` files) fix through native `@opengsd/gsd-core` Tier-3 `/gsd-fast`. Follow `AGENTS.md`, `.planning/STATE.md`, and permanent standing nitpicks at `{repo-root}/.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`).

# Step 1 -- Load Native Workflow, Confirm Scope & Isolate Root Cause
- Load the native GSD workflow explicitly first: on OpenCode invoke `skill` tool for `gsd-fast` and read `@`-referenced workflow `.md`; on Antigravity call `read_file` on `~/.gemini/config/skills/gsd-fast/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/fast.md` or MCP `read_resource` `gsd://workflows/fast.md`.
- Inspect the Line-2 target files and confirm the fix stays within `1-2` files with zero architectural ambiguity. If broader coupling appears, escalate immediately to `/gsd-quick --discuss --validate` (or `--full`) or `/gsd-debug --diagnose`.
- Reproduce the symptom with a focused failing test or command output before editing (using ephemeral per-run ports).

# Step 2 -- Execute `/gsd-fast` & Wire Regression Test
- Run `/gsd-fast` to land the minimal root-cause fix inline (`1` writer per worktree, zero unnecessary subagent sprawl).
- Add or update a permanent regression test inside tracked `tests/` wired directly into the primary test runner proving the previous failure now passes and fails closed on regression (zero silent `t.skip`/`.skip`).

# Step 3 -- Verify & Commit
- Run the primary test runner and typecheck/build on current `HEAD` confirming `0` failures.
- Check `git status --short`, stage explicit paths only (`git add`), commit atomically via clean technical Conventional Commits (`type(scope): summary`) omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers, and submit `goal_report` citing exact commit SHA, repro-before vs pass-after output, and modified files.

Done when: Step-1 native workflow loads, `/gsd-fast` fix + permanent wired regression test pass in primary test runner on current `HEAD`, `git status --short` is clean, atomic commit lands, and `goal_report` finishes.
```

## 5. `e2e-probe-and-triage` -- Live E2E Probing & 3-Tier GSD Triage

```text
/goal # e2e-probe-and-triage -- Live E2E Probing & 3-Tier GSD Triage
Surface: [JOURNEY_OR_PHASE] | Workstream: [STREAM_OR_DEFAULT]

Run authentic human-like live E2E and exploratory probing on the Line-2 surface, save local media, classify via the 8-code taxonomy, and route defects through 3-tier `@opengsd/gsd-core`.

# Step 1 -- Load Local Verifier + Native GSD Workflows & Authentic E2E Probes
- Load `e2e-human-verifier` + native GSD workflows first: OpenCode `skill` (`e2e-human-verifier`, `gsd-verify-work`, `gsd-ui-review`) + `@`-ref `.md`; Antigravity `read_file` `~/.agents/skills/e2e-human-verifier/SKILL.md`, `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md`, or MCP `gsd://workflows/{name}.md`.
- Boot compiled backend/frontend on ephemeral ports (zero closure shortcuts). Verify isolated DevTools MCP (`live_dom_uat`, `tier: "full"`, `onError: "skip"`), automation MCP (`deep_verify`), and `CHROME_BIN` for `ui_interaction_capture`; treat `could_not_look` as `NOT RUN`.
- Enforce Authentic Human-Like E2E: visible DOM cursor, click ripple, paced pointer; UI-only flows (zero backdoor seeding); same-scenario authentic fixtures (zero frozen frames); `naturalWidth > 0`, non-uniform canvas, `>= 5s` progression; fail loudly on unrequested blocking startup modals.
- Enforce **Full-Suite Coverage Breadth Gate** (`executed_specs / total_specs`, `tested_scenarios / declared_scenarios`), **horizontal scroll-container clipping** (`overflow-x-auto` inner `scrollWidth > clientWidth`), and **zero silent `t.skip`/`.skip`**. Run Primary `1 -> N` + pairwise combinatorial + cross-surface DOM contradiction + exploratory probes via pointer/focus user-event portal helpers, checking Zero-Hidden-Feature and Outcome-Clarity. Save untracked media in `.cache/e2e-media/`.

# Step 2 -- 8-Code Classification & 3-Tier GSD Remediation
- Write tracked `docs/audits/ui-reviews/` `FINDINGS.md` and 100%-mapped `FIX-PROPOSALS.md` with the 8 codes (`UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`), timestamps, and Binary Oracles.
- Route Tier-3 (`1-2` files) to `/gsd-fast`, Tier-2 (`2-5` files) to `/gsd-quick --discuss --validate` (or `--full`), Tier-1 defects to `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-audit-fix`, and unclear causes to `/gsd-debug --diagnose`.
- Wire permanent E2E regression tests; cap max `2` retries/tier and max `2` visual rounds; re-run live E2E on `HEAD`; verify `verification.status === "passed"` + `covered_digest` + `0 P0 / 0 P1` + `0` tracked binaries; use technical Conventional Commits omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers.

Done when: Step-1 workflows load, authentic visible-cursor full-breadth E2E + `overflow-x-auto` clipping + `.cache/e2e-media/` captures + 8-code reports + 3-tier GSD fixes + wired E2E tests pass at `0 P0 / 0 P1` with `goal_report` submitted.
```

## 6. `research-experiment` -- Time-Boxed R&D Experiment Loop

```text
/goal # research-experiment -- Time-Boxed R&D Experiment Loop
Workstream: [EXP_STREAM] | Hypothesis: [HYPOTHESIS_OR_GAP] | Metric: [TARGET_METRIC]

Run a time-boxed `@opengsd/gsd-core` R&D experiment for the Line-2 hypothesis inside the Line-2 workstream with Gate-First discipline and Fresh-HEAD verification. Follow `AGENTS.md`, `.planning/STATE.md`, and permanent standing nitpicks at `{repo-root}/.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`).

# Step 0 -- Load Native Workflow, Isolation & Gate-First Pre-Flight
- Load the native GSD workflow explicitly first: on OpenCode invoke `skill` tool for `gsd-quick` (or `gsd-quick-batch`) + read `@`-referenced workflow `.md`; on Antigravity `read_file` `~/.gemini/config/skills/gsd-quick/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/quick.md` or MCP `read_resource` `gsd://workflows/quick.md`.
- Cold resume from stream `STATE.md` + `git log --oneline -15`; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` to Line-2 stream (`1` writer per worktree, ephemeral per-run ports); keep root `.planning/{PROJECT.md,STATE.md,config.json}` and sibling streams untouched.
- Confirm higher-priority blocking requirement and wiring gates are green or assigned before spending compute (Gate-First rule), and verify `job.headSha === HEAD` before every benchmark run (Fresh-HEAD rule).
- Lock a lightweight `/gsd-quick --discuss --validate` (or `--full`) contract (hypothesis, baseline metric, must-NOT boundaries, `fails_when`, rollback plan, budget) with `workflow.skip_discuss: false`.

# Step 1 -- Forensic Gap Audit & 3-Tier Research
- Audit live runtime code against active `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/`, classifying gaps `SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED`.
- Run `Context7`/`ctx7` -> official docs -> `websearch` to design falsifiable A/B/C variants; confine scratch outputs strictly to `.cache/research-exp/`.

# Step 2 -- Execute, Benchmark, Keep or Revert
- Run scoped variants (`1` writer, or `/gsd-quick-batch --research --validate --ws` for disjoint variants), measuring real baseline vs candidate metrics on current `HEAD`.
- Revert non-winning variants cleanly via `/gsd-undo`; graduate winning reusable `.cache/` scripts into primary-runner and CI-wired `tests/`; record verified numbers, citations, and dead ends in evergreen `docs/research/` (updating `docs/research/README.md`).
- Validate stream with `state.validate --strict` (`valid === true && scope === "complete"`), `verification.status === "passed"`, `covered_digest`, and `fails_when`; commit via clean technical Conventional Commits (`type(scope): summary`) omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers; mark winning branch ready for `/gsd-pr-branch` (holding `git push` and merges for approval).

Done when: Step-1 native workflow loads, `/gsd-quick --discuss --validate` contract, Fresh-HEAD baseline vs final metrics, keep/revert cleanup, evergreen `docs/research/` report, `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and `goal_report` complete.
```

## 7. `workstream-split` -- Split Flat Phases Into Parallel Workstreams

```text
/goal # workstream-split -- Split Flat Phases Into Parallel Workstreams
Origin: [ORIG_STREAM] | Partition: [PARTITION_PLAN_OR_AUTO]

Convert flat `.planning/phases/` into file-disjoint `/gsd-workstreams` on a clean default-branch checkout ready for `N`-way worktree fan-out. Follow `AGENTS.md`, `.planning/STATE.md`, and standing nitpicks at `{repo-root}/.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`).

# Step 1 -- Load Native Workflow, Pre-Flight & Partition
- Load native GSD workflows first: OpenCode `skill` (`gsd-workstreams`, `gsd-manager`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `read_resource` `gsd://workflows/{name}.md`.
- Confirm clean default branch (`git status --short`; `git log --oneline -15`; `1` writer on root) and confirm via `git worktree list` that prior flat worktrees are merged and settled (return `blocked` otherwise). Gitignore `.planning/active-workstream`.
- Run `/gsd-manager --analyze-deps` (file overlap, API/schema deps, data flow) plus `/gsd-phase` or `/gsd-mvp-phase` if phases bundle tracks. Apply Line-2 partition (or optimal `N`-way split on `auto`), keeping baseline in Line-2 origin and reserving `none` and `milestones`.

# Step 2 -- Migrate & Move Phases Preserving Unique `NN`
- Run `gsd-tools.cjs query workstream.create` for the first stream with `--migrate-name` set to Line-2 origin, then create remaining streams.
- Move each stream's `phases/NN-slug/` via `git mv` preserving unique `NN` numbers + in-flight `SPEC.md`, `CONTEXT.md`, `SUMMARY.md`, `VERIFICATION.md`, and receipts (leaving root `onboarding/` and `research-exp/` intact).
- Split `ROADMAP.md` and `REQUIREMENTS.md` 1:1. Arm outer `.planning/.gsd-allow-shrink` ONLY right before a `> 60%` shrink of `>= 40`-line `ROADMAP.md`/`STATE.md` and delete immediately if unconsumed (`0` `W019`).

# Step 3 -- Reconcile `STATE.md`, Config & Validate
- Sync each stream's `STATE.md` (`workstream`, `current_phase`, synced frontmatter/body, true plan counts, `YYYY-MM-DD` `last_activity`). Keep `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`, `workflow.ai_integration_phase: true`, `workflow.windows_enforce: true`, and `workflow.compact_content: true` in root `.planning/config.json`; run `workstream.set --clear`.
- Verify every stream via space-form `--ws`: `ambiguous_matches` = `0`, `state.validate --strict --ws` (`valid === true && scope === "complete"`), `validate.consistency --ws`, `validate.health --ws`, `workstream.progress` (`0` errors, `0` `W019`). Stage explicit paths, land `1` atomic technical Conventional Commit (`type(scope): summary`) omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers, and submit `goal_report` `complete`.

Done when: Step-1 native workflow loads, `workstream.create --migrate-name`, `git mv` preserving `NN` + in-flight files, 1:1 split (`0` `W019`), `workstream.set --clear`, space-form `--ws` (`valid === true && scope === "complete"`), `1` commit, and `goal_report` pass.
```

## 8. `codebase-fitment-audit` -- 5-Archetype Live Fitment & Wiring Audit

```text
/goal # codebase-fitment-audit -- 5-Archetype Live Fitment & Wiring Audit
Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [STREAM_OR_DEFAULT]

Run a skeptical 5-archetype codebase fitment audit across the Line-2 scope reconciling live wiring, active `operator-words*.md` shards, `"Validated Baseline"` claims, and mandatory testing docs via native `@opengsd/gsd-core`. Follow `AGENTS.md`, `.planning/STATE.md`, and `{repo-root}/.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`).

# Step 0 -- Load Native Workflows & Ground Truth
- Load native GSD audit workflows first: OpenCode `skill` (`gsd-code-review`, `gsd-verify-work`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `read_resource` `gsd://workflows/{name}.md`.
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/models.json` via root pointer; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` keeping root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned.
- Collect active `docs/reference/requirements/operator-words*.md` shards, `REQUIREMENTS.md`, and `"Validated Baseline"` claims via compact read-only scouts (`<= 20`-line summaries) and compound read-only commands.

# Step 1 -- Audit All 5 Fitment Archetypes
Inspect live call graphs, stores, API routes, UI triggers, and cross-layer schemas for:
1. **Unit-Test-Only Islands:** Modules/workers with `0` live non-test callers.
2. **Split-Brain Store vs. Runtime:** Persisted stores disconnected from live runtime state.
3. **Manual-CRUD Stubs Masquerading as Live Pipelines:** Routes/buttons returning synthetic stubs instead of live pipelines.
4. **Cross-Layer Contract, Unit-Space & Sidecar-Metadata Math Mismatches:** Coordinate/unit/timestamp/schema math drifting across layers.
5. **Orphaned Unauthenticated Legacy vs. Versioned API Route Splits:** Unauthenticated legacy routes left mounted beside versioned routes.

# Step 2 -- Testing Docs, Breadth, Anti-Evasion & Config Parity
- Verify `docs/how-to/testing-and-verification/` (`README.md`, Primary vs Secondary, Operator-Word Verification Methods, Honesty Boundary, runner/CI inventory), Full-Suite Breadth (`executed_specs / total_specs`), and zero silent `t.skip`/`.skip`.
- Verify extension-wide scratch hygiene (blocking `.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus immutable shrinking baseline), launcher source-mtime staleness rebuilds, and secondary deployment/container/installer config parity in CI.

# Step 3 -- 3-Tier GSD Routing & Report
- Route findings via `/gsd-fast`, `/gsd-quick --discuss --validate`, or `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` with AST/contract parity tests and `fails_when`. Use technical Conventional Commits omitting model/provider names, session/harness IDs, internal prompt IDs, private metadata, and AI `Co-Authored-By:` trailers. Confirm `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and submit `goal_report`.

Done when: Step-1 workflows load, all 5 fitment archetypes, `operator-words*.md` reconciliation, `docs/how-to/testing-and-verification/`, anti-evasion/parity audit, 3-tier GSD routing, `fails_when`, `state.validate --strict` (`valid === true && scope === "complete"`), and `goal_report` finish.
```

## Safety Boundary

Hold `git push`, default-branch merges, release tags, package publishes, destructive deletes, and paid spend for explicit operator approval, and never print, log, or commit secrets, tokens, private keys, or credential-bearing URLs.
