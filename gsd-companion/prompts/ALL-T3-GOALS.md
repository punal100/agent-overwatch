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

**When to use:** Pure 1-click full autonomous `@opengsd/gsd-core` phase delivery inside a workstream-isolated T3 Code thread running Step-1 native workflow loading, single native orchestrator execution, mandatory verification receipts, and `--gaps`/`--gaps-only` correction loops.

```text
/goal # Mission -- Automated GSD Delivery
Deliver incomplete requirements end-to-end via native `@opengsd/gsd-core` following `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md` (sole sprint/wave authority), and standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`; zero status overwrites).

# Step 0 -- Resume, Pinning & Idle-Worktree Guard
- Resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; confirm worktree idle/settled (`1` writer/worktree, `1` on root, ephemeral ports).
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws` inside a stream; leave root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` Coordinator-owned on feature branches.
- On dirty tree, fresh RO verifier audits/commits/reverts carried-over edits first. Absorb bulk reads in subagents (`<= 20`-line summaries) and batch read-only audits into compound commands.

# Step 1 -- Load Native Workflow & Run Single Native Orchestrator
1. Load native GSD workflow explicitly first: OpenCode `skill` (`gsd-autonomous` or `gsd-progress`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-autonomous/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/autonomous.md` or MCP `gsd://workflows/autonomous.md`.
2. Confirm `.planning/config.json` enables `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}`, `skip_discuss: false`, and `claude_md_assembly.mode: "link"`.
3. Run `/gsd-spec-phase N` explicitly beforehand if spec disambiguation is needed (else `workflow.specless_probe_fallback`). Drive delivery via `/gsd-autonomous --only N --text` or `/gsd-progress --next --auto` (`discuss -> ui-phase -> plan -> execute -> code-review (+ --fix --auto) -> verification routing -> ui-review`, advancing on `passed`; invoke `/gsd-verify-work` explicitly for interactive UAT, max `2` visual rounds, untracked `.cache/e2e-media/`).
4. Require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `fails_when` (`check verify-failure-directions N --raw`), and `state.validate --strict` (`valid === true && scope === "complete"` on active phases). On `gaps_found`, auto-run `/gsd-plan-phase N --gaps` -> `/gsd-execute-phase N --gaps-only` -> `/gsd-audit-fix` before reporting complete (fresh Planner after 2 failures).

# Step 2 -- Clean Commits & Truthful Report
Use technical Conventional Commits omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers. Treat `could_not_look` as `NOT RUN`; record non-local gates honestly as `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows` while open). Submit `goal_report` `complete` with SHAs, `covered_digest`, test outputs, and `EXTERNAL` rows (`blocked` solely on external blockers).

Done when: Step-1 native workflow loads, single native orchestrator passes with `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gaps_found` loops close, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, and `goal_report` pass on `HEAD`.
```

---

## goal-semi — Semi-Automated GSD Delivery (Decision & EXTERNAL Checkpoints)

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery inside a workstream-isolated T3 Code thread running Step-1 native workflow loading while pausing cleanly at spec/discussion approvals, scope-shifting gaps, milestone closes, and `EXTERNAL` gates.

```text
/goal # Mission -- Semi-Automated GSD Delivery
Deliver incomplete requirements via native `@opengsd/gsd-core` while pausing at explicit operator decision and `EXTERNAL` checkpoints. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md` (sole sprint/wave authority), and standing `.agents/local/checklist.md` (`<= 16 KB`/shard via root pointer or `docs/reference/standing-checklist.md`; zero status overwrites).

# Step 0 -- Resume, Pinning & Idle-Worktree Guard
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; confirm worktree idle/settled (`1` writer/worktree, `1` on root, ephemeral ports).
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`; keep root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` Coordinator-owned on feature branches.
- On dirty tree, fresh RO verifier audits/commits/reverts carried-over edits first; batch checkpoint questions into one crisp decision block.

# Step 1 -- Load Native GSD Workflow First
- OpenCode: `skill` (`gsd-progress`, `gsd-autonomous`, or active phase skill) + `@`-ref `.md`; Antigravity: `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.

# Explicit Operator Checkpoints (Pause Here)
1. **Spec & Discussion Sign-Off:** After `/gsd-spec-phase` (`ambiguity <= 0.20`, Step `5.5` edge + Step `5.6` must-NOT) and `/gsd-discuss-phase` (`D-NN`, `## Deferred Ideas`), pause on unresolved product, architecture, cost, or breaking tradeoffs.
2. **Scope-Shifting Gap:** Pause if `/gsd-verify-work` uncovers a gap changing scope, contract, or priority.
3. **Milestone Close & Deferral:** Present `/gsd-audit-milestone` + `init manager` before `/gsd-complete-milestone`; register deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag.
4. **`EXTERNAL` Gate:** Pause and classify non-local gates honestly as `EXTERNAL` (gate, reason, unblock command, owner).

# Per-Phase Execution, Clean Commits & Verification Loop
1. Drive approved phases via `/gsd-progress --next --auto` or `/gsd-autonomous --only N --text` (`discuss -> ui-phase -> plan -> execute -> code-review -> verification routing -> ui-review`, advancing on `passed`; invoke `/gsd-verify-work` for interactive UAT; `Context7`/`ctx7` -> official docs -> `websearch`, wired `tests/`).
2. Confirm `.planning/config.json` sets `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}`, `skip_discuss: false`.
3. Use technical Conventional Commits omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers. Require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `fails_when`, and `state.validate --strict` (`valid === true && scope === "complete"`). Auto-route `gaps_found -> /gsd-plan-phase N --gaps -> /gsd-execute-phase N --gaps-only -> /gsd-audit-fix` (fresh Planner after 2 fails). Treat `could_not_look` as `NOT RUN`; clean `git status --short`; submit `goal_report` `complete`.

Done when: Step-1 workflow loads, checkpoints resolve, `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gaps_found` loops close, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, and `goal_report` pass.
```

---

## goal-ask-first — Research-First Spec & Discussion Before Editing

**When to use:** Running Step-1 native workflow loading + research-first (`Context7` -> official docs -> `websearch`) upfront `/gsd-spec-phase` and `/gsd-discuss-phase` to lock boundaries, must-NOT exclusions, and `D-NN` decisions before any planning or code edits begin (edit only Line 2).

```text
/goal # Mission -- Research-First Spec & Discussion Gate
Goal: [FEATURE_OR_FIX_SCOPE] | Workstream: [WS_OR_MAIN]

Run research-first spec and discussion for the Line-2 goal inside the Line-2 workstream, pausing for operator sign-off before planning or code edits. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`).

# Step 0 -- Resume, Pinning & Read-Only Guard
- Resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when Line 2 names a workstream (leave root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` untouched on parallel branches).
- Keep production source files read-only; commit solely spec, research, and discussion artifacts once verified using technical Conventional Commits omitting model/provider names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers.

# Step 1 -- Load Native GSD Workflows & 3-Tier Research
1. Load native GSD workflows first: OpenCode `skill` (`gsd-spec-phase`, `gsd-discuss-phase`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.
2. Inspect affected codebase entrypoints, active `REQUIREMENTS.md`, active `docs/reference/requirements/operator-words*.md` shards, and relevant `docs/research/` reports via compact read-only scouts (`<= 20`-line summaries) and compound read-only commands.
3. Run 3-tier research: `Context7` MCP (or global `ctx7` CLI fallback) -> official docs/changelogs -> `websearch` with counter-evidence and runtime constraints; treat training weights as hypothesis and wrap quoted external excerpts in fresh random 8-char `DATA_RAND_START` / `DATA_RAND_END` delimiters.

# Step 2 -- Native `/gsd-spec-phase` & `/gsd-discuss-phase`
1. Run `/gsd-spec-phase` scoring Goal (`35%`), Boundary (`25%`), Constraint (`20%`), Acceptance (`20%`) until ambiguity `<= 0.20`; complete Step `5.5` edge-case & Step `5.6` must-NOT probes ruling out impossible targets or unrequested redesigns, plus falsifiable `fails_when` signals.
2. Run `/gsd-discuss-phase` writing genuine `CONTEXT.md` (`D-NN` decisions, canonical refs, `## Deferred Ideas`) & `DISCUSSION-LOG.md` with `workflow.skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`.
3. Validate via `gsd-tools.cjs query state.validate --strict` (`valid === true && scope === "complete"`), commit spec/discussion artifacts atomically (`git add` explicit paths; clean technical Conventional Commit), and pause as an awaited checkpoint presenting options, tradeoffs, and locked `D-NN` decisions.

Done when: Step-1 native workflows load, 3-tier research, `SPEC.md` (`ambiguity <= 0.20`, edge + must-NOT probes, `fails_when`), `CONTEXT.md` (`D-NN` + `## Deferred Ideas`), `DISCUSSION-LOG.md`, `state.validate --strict` (`valid === true && scope === "complete"`), zero code edits, atomic commit, and awaited-checkpoint `goal_report` complete.
```

---

## goal-plan — Plan-Only GSD Research, Spec, Discussion & Plan Check

**When to use:** Running Step-1 native workflow loading + a strict plan-only `@opengsd/gsd-core` pass invoking `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` -> `gsd-plan-checker` (Dimensions `7`/`7b`/`11`) with zero implementation edits and `skip_discuss: false` (edit only Line 2).

```text
/goal # Mission -- Plan-Only GSD Spec, Discuss & Plan Check
Phase / Scope: [PHASE_OR_SCOPE] | Workstream: [WS_OR_MAIN]

Produce verified, plan-checked `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `PLAN.md` for Line-2 phase/scope inside Line-2 workstream with strictly zero implementation edits. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`).

# Step 0 -- Resume, Pinning & Plan-Only Boundary
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; keep scratch in `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` when scoped (keep root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams read-only).
- Keep production source, builds, tests, and `/gsd-execute-phase` strictly out of scope; confirm `workflow.skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, and `workflow.text_mode: true` in `.planning/config.json`.

# Step 1 -- Load Native GSD Workflows & Execute Planning Pipeline
Load native GSD workflows first: OpenCode `skill` (`gsd-spec-phase`, `gsd-discuss-phase`, `gsd-plan-phase`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `read_resource` `gsd://workflows/{name}.md`. Split oversized phases via `/gsd-mvp-phase` + `--chunked` (`2-3` tasks/plan, `~50%` context). Per target phase:
1. Reconcile `ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, and active `operator-words*.md` shards via compact RO scouts (`<= 20`-line summaries) and compound read-only commands.
2. Run `/gsd-spec-phase` (`ambiguity <= 0.20`, Step `5.5` edge + Step `5.6` must-NOT exclusions).
3. Run `/gsd-discuss-phase` locking genuine `CONTEXT.md` (`D-NN`, canonical refs, `## Deferred Ideas`) and `DISCUSSION-LOG.md`.
4. Run `/gsd-plan-phase` (`--research`) using `Context7`/`ctx7` -> official docs -> `websearch` to author `RESEARCH.md` and patch-ready `PLAN.md` (target files, live production wiring, primary-runner/CI tests, `fails_when`, YAML `status:` + `covered_digest` verification plan, rollbacks, honest `EXTERNAL` rows).
5. Run `gsd-plan-checker` (Dims `7`/`7b`/`11`) to zero blockers (max `3` revision rounds; escalate locked clashes via `REVISION_CONFLICT`).

# Step 2 -- Validate, Commit & Report
Run `state.validate --strict` (`valid === true && scope === "complete"` on active phases), `validate consistency`, `validate health`, and `check verify-failure-directions N --raw` (`fails_when`). Commit planning files atomically (`git add` explicit paths, zero source changes, clean `git status --short`) using clean technical Conventional Commits omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers, and submit `goal_report` `complete` with checker verdicts and slice order.

Done when: Step-1 workflows load, committed `SPEC.md`, `CONTEXT.md`, `RESEARCH.md`, and `fails_when`-complete `PLAN.md` pass `gsd-plan-checker` (Dims `7`/`7b`/`11`) and `state.validate --strict` (`valid === true && scope === "complete"`) with zero source edits, `skip_discuss: false`, and `goal_report` submitted.
```

---

## goal-research-exp — Autonomous Time-Boxed R&D & Experimentation Loop

**When to use:** Running Step-1 native workflow loading + a generic, time-boxed `@opengsd/gsd-core` experimentation loop inside an isolated `exp-` workstream with a validated `/gsd-quick --discuss --validate` (or `--full`) contract, Gate-First check, Fresh-HEAD baseline vs candidate proof, and evergreen `docs/research/` capture (edit only Line 2).

```text
/goal # Mission -- Time-Boxed R&D & Experimentation Loop
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Run a time-boxed, isolated `@opengsd/gsd-core` experimentation loop testing Line-2 hypothesis within Line-2 budget. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`), and any active opt-in profile.

# Step 0 -- Load Native Workflow, Isolation & Gate-First Pre-Flight
- Load native GSD workflow first: OpenCode `skill` (`gsd-quick` or `gsd-quick-batch`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-quick/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/quick.md` or MCP `read_resource` `gsd://workflows/quick.md`.
- Cold resume from stream `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer (`1` writer/worktree, ephemeral per-run ports).
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` to the `exp-` stream (`skip_discuss: false`, `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`, `planning.pr_strict: true`), leaving root `.planning/{PROJECT.md,STATE.md,config.json}`, `.planning/active-workstream`, and sibling streams untouched.
- Verify higher-priority blocking requirement/wiring gates are green or staffed (Gate-First) and `job.headSha === HEAD` before every run (Fresh-HEAD). Keep scratch inside `.cache/research-exp/`.

# Step 1 -- Validated Discuss Contract & Forensic Gap Audit
1. Lock a `/gsd-quick --discuss --validate` (or `--full`) contract BEFORE running variants: hypothesis, baseline metric, Line-2 budget, must-NOT boundaries, `fails_when` (`check verify-failure-directions N --raw`), rollback plan, and promotion vs abandon criteria.
2. Audit live code against active `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/` (`SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED`).
3. Run 3-tier local research (`Context7`/`ctx7` -> official docs -> `websearch`) to design falsifiable A/B/C variants.

# Step 2 -- Execute, Benchmark & Keep or Revert
1. Run scoped variants (`1` writer, or `/gsd-quick-batch --research --validate --ws`), measuring real baseline vs candidate outputs on `HEAD` (recording non-local hardware gates as `EXTERNAL`).
2. Revert losers via `/gsd-undo`; graduate winning `.cache/` scripts into primary-runner/CI `tests/`; commit winners atomically (`git add` explicit paths; clean `git status --short`; technical Conventional Commits omitting model/provider names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers).
3. Log verified metrics, citations, and dead ends in evergreen `docs/research/` (updating `docs/research/README.md`).
4. Confirm `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `fails_when`, and `state.validate --strict` (`valid === true && scope === "complete"`), ready for `/gsd-pr-branch` (hold `git push`/merges), and submit `goal_report` `complete`.

Done when: Step-1 workflow loads, `/gsd-quick --discuss --validate` contract (`skip_discuss: false`), Gate-First + Fresh-HEAD proof, keep/revert cleanup, `docs/research/` report, `verification.status === "passed"`, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, and `goal_report` complete.
```

---

## goal-workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Running Step-1 native workflow loading + atomically migrating flat or monolithic `.planning/phases/` into strictly file-disjoint `/gsd-workstreams` (`--ws <name>` space-form) on a clean default branch while preserving `SPEC.md`/`CONTEXT.md` provenance and unique `NN` phase numbers (edit only Line 2).

```text
/goal # Mission -- Convert Flat Planned Phases to Separated Workstreams
Phases: [PHASE_RANGE_OR_ALL] | TargetWorkstreams: [WS_LIST_OR_AUTO]

Migrate Line-2 phases from flat `.planning/phases/` into file-disjoint `/gsd-workstreams` on a clean default-branch checkout ready for `N`-way worktree fan-out. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and standing nitpicks at `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`).

# Step 1 -- Load Native Workflow, Pre-Flight & Partition
- Load native GSD workflows first: OpenCode `skill` (`gsd-workstreams`, `gsd-manager`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `read_resource` `gsd://workflows/{name}.md`.
- Confirm clean default branch (`git status --short`; `git log --oneline -15`; `1` writer on root) and confirm via `git worktree list` that prior flat worktrees are merged and settled (return `blocked` otherwise; use `/gsd-workspace --new` for separate multi-repo `.planning/` roots).
- Ensure `.planning/active-workstream` is gitignored (`.gitignore` or `.git/info/exclude`).
- Run `/gsd-manager --analyze-deps` (file overlap, API/schema deps, data flow) plus `/gsd-phase` or `/gsd-mvp-phase` if phases bundle tracks. Partition Line-2 phases across Line-2 streams (or optimal `N`-way split on `auto`), keeping completed baseline in origin and reserving `none` and `milestones`.

# Step 2 -- Migrate & Move Phases Preserving `SPEC.md`/`CONTEXT.md`
- Run `gsd-tools.cjs query workstream.create` for the first stream with `--migrate-name` for origin, then create remaining streams.
- Move each stream's `phases/NN-slug/` via `git mv` preserving unique `NN` numbers + in-flight `SPEC.md`, `CONTEXT.md`, `DISCUSSION-LOG.md`, `SUMMARY.md`, `VERIFICATION.md`, and receipts (leaving root `onboarding/` and `research-exp/` intact).
- Split `ROADMAP.md` and `REQUIREMENTS.md` 1:1 across streams. Arm outer `.planning/.gsd-allow-shrink` ONLY right before a `> 60%` shrink of `>= 40`-line `ROADMAP.md`/`STATE.md`, and delete immediately if unconsumed (`0` `W019`).

# Step 3 -- Reconcile `STATE.md`, Config & Validate
- Sync each stream's `STATE.md` (`workstream`, `current_phase`, synced frontmatter/body, true plan counts, `YYYY-MM-DD` `last_activity`).
- Keep `skip_discuss: false`, `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content}`, and root-only hooks in root `.planning/config.json`; run `workstream.set --clear`.
- Verify every stream via `--ws`: `ambiguous_matches` = `0`, `state.validate --strict --ws` (`valid === true && scope === "complete"`), `validate.consistency --ws`, `validate.health --ws`, `workstream.progress` (`0` errors, `0` `W019`). Stage explicit paths, confirm clean `git status --short`, land `1` atomic technical Conventional Commit omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers (hold `git push`, tags, deletes), and submit `goal_report` `complete`.

Done when: Step-1 workflows load, `workstream.create --migrate-name`, `git mv` preserving `NN` + `SPEC.md`/`CONTEXT.md`, 1:1 split (`0` `W019`), `workstream.set --clear`, space-form `--ws` (`valid === true && scope === "complete"`), `1` commit, and `goal_report` pass.
```

---

## drift-close — Verification Drift Audit, 3-Tier Gap Closure & Milestone Close

**When to use:** Pure 1-click Step-1 native workflow loading + audit and closure of open verification, wiring, CI-baseline, and `.planning/` drift via `/gsd-verify-work`, `/gsd-audit-fix`, `/gsd-debug --diagnose`, and 3-tier GSD routing inside a T3 Code thread.

```text
/goal # Mission -- Verification Drift Closure & Safe Milestone Close
Audit `.planning/`, wiring, CI baseline, and `.agents/local/checklist.md` against `HEAD`, close drift via native `@opengsd/gsd-core`, and close verified milestones. Follow `AGENTS.md` & `local-orchestrator`.

# Step 0 -- Load Native Workflows, Resume & Dirty-Tree Guard
- Load native workflows first: OpenCode `skill` (`gsd-verify-work`, `gsd-audit-fix`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root (`<= 16 KB`/shard; `STATE.md` owns live state); scratch in `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`; keep root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` Coordinator-owned (`1` writer/worktree, `1` on root, ephemeral ports). On dirty tree, RO verifier audits/commits/reverts first (fresh Planner after 2 fails).

# Part 1 -- 6-Point Drift, Hooks & CI-Baseline Audit
Verify via compound RO commands:
1. **Dirs & `W019`:** Canonical `.planning/` root (`0` stray files, `0` unconsumed `.gsd-allow-shrink`); `NN-slug` phase dirs.
2. **ROADMAP/STATE & Config:** Disk matches `ROADMAP.md`/`STATE.md`; `.planning/config.json` sets `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}`, `skip_discuss: false`; `@opengsd/gsd-core >= 1.26.0` hooks/MCPs live (`could_not_look` = `NOT RUN`).
3. **Receipts & `fails_when`:** `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `check verify-failure-directions N --raw` (`fails_when`), `receipt.headSha === HEAD`.
4. **Wiring, Breadth & CI:** Live prod wiring, `0` unwired gates/`tests/*`, `0` silent `t.skip`/`.skip`, Full-Suite Breadth (`executed_specs / total_specs`), `0` ungraduated `.cache/` scripts, green baseline, empty allowlists.
5. **Traceability & Checklist:** `0` `Pending` on executed reqs, `<= 16 KB`/shard `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), `npx @opengsd/gsd-core@latest --opencode --global` parity.
6. **GSD CLI:** `state.validate --strict` (`valid === true && scope === "complete"` on active phases; `"unscoped"` on fresh repos), `validate consistency`/`health`, `audit-open`, `init manager` clean.

# Part 2 -- 3-Tier Gap Closure, Clean Commits & Milestone Close
- Run `/gsd-verify-work` (`stale`/`human_needed`), `/gsd-debug --diagnose`, `/gsd-code-review`, `/gsd-ui-review`. Route `gaps_found -> /gsd-plan-phase N --gaps -> /gsd-execute-phase N --gaps-only -> /gsd-audit-fix`, `/gsd-fast` (`1-2` files), or `/gsd-quick --discuss --validate` (`2-5` files).
- Use technical Conventional Commits omitting model names, session/harness IDs, private metadata, & AI `Co-Authored-By:` trailers. Run `/gsd-audit-milestone` -> `gsd-tools milestone complete VER --dry-run` -> `--confirm` (or `/gsd-complete-milestone`); register deferrals via `audit-open acknowledge`, report `EXTERNAL`, submit `goal_report` `complete`.

Done when: Step-1 workflows load, 6-point drift, hooks, wiring, `verification.status === "passed"` + `covered_digest`, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status`, & `goal_report` pass.
```

---

## goal-e2e-triage — Live Primary 1-to-N E2E Probing & 3-Tier GSD Triage

**When to use:** Loading `e2e-human-verifier` + native GSD workflows to run live compiled-stack Full-Suite Breadth + Primary `1 -> N` + exploratory self-navigation E2E with horizontal clipping checks, `.cache/e2e-media/` captures, 8-code triage, and 3-tier GSD remediation (edit only Line 2).

```text
/goal # Mission -- Live E2E Probing & 3-Tier GSD Triage
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | MediaDir: [E2E_MEDIA_RUN_DIR]

Verify Line-2 target on compiled stack, save media in Line-2 dir, classify with 8 codes, and fix via 3-tier `@opengsd/gsd-core`. Follow `AGENTS.md`, `local-orchestrator`, `e2e-human-verifier`, and `.agents/local/checklist.md` (`<= 16 KB`/shard or `docs/reference/standing-checklist.md`).

# Step 0 -- Load Local Verifier + Native Workflows & Boot Stack
- Load `e2e-human-verifier` + native workflows: OpenCode `skill` (`e2e-human-verifier`, `gsd-verify-work`, `gsd-ui-review`) + `@`-ref `.md`; Antigravity `read_file` `~/.agents/skills/e2e-human-verifier/SKILL.md`, `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md`, or MCP `gsd://workflows/{name}.md`.
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`.
- Check `.planning/config.json` (`hooks.{workflow_guard,community}`, `workflow.{text_mode,live_dom_uat,deep_verify,deep_verify_all_phases,ui_interaction_capture}`, `skip_discuss: false`), MCPs (`tier: "full"`, `onError: "skip"`, `could_not_look` = `NOT RUN`), and `CHROME_BIN`. Boot real stack on ephemeral ports.

# Step 1 -- Authentic E2E, Breadth & Clipping Capture
1. Run Primary `1 -> N` journeys first (visible cursor overlay, click-ripple, paced pointer; UI-only flows, zero backdoor seeding; same-scenario fixtures, zero frozen frames; `naturalWidth > 0`, canvas variance, `>= 5s` progression; fail loud on unexpected blocking startup modals).
2. Enforce Full-Suite Breadth (`executed_specs / total_specs`, `tested_scenarios / declared_scenarios`), horizontal clipping (`overflow-x-auto` rail/table `scrollWidth > clientWidth`), and zero silent `t.skip`/`.skip`.
3. Run pairwise combinatorial E2E (pre-login, multi-role, disabled states), cross-surface DOM contradiction probes (pills vs table rows), and self-navigation (`gsd-dom-verifier`, `gsd-behavior-verifier`, `/gsd-ui-review`) with user-event portal helpers checking auth (`401`/`403`), Zero-Hidden-Feature, Outcome-Clarity. Save in `.cache/e2e-media/` (`0` tracked binaries).

# Step 2 -- 8-Code Triage & 3-Tier GSD Routing
1. Write tracked `docs/audits/ui-reviews/` `FINDINGS.md` & `FIX-PROPOSALS.md` (`P0`/`P1`/`P2`, `UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`, breadth, timestamps, `fails_when`).
2. Run `/gsd-verify-work` & `/gsd-debug --diagnose`. Route Tier 3 (`1-2` files) -> `/gsd-fast` + test, Tier 2 (`2-5` files) -> `/gsd-quick --discuss --validate` (or `--full`), Tier 1 -> `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-audit-fix`.
3. Max `2` retries/tier & max `2` critic rounds. Re-run full-breadth E2E on `HEAD`; verify `verification.status === "passed"` + `covered_digest` + `state.validate --strict` (`valid === true && scope === "complete"`) + `fails_when` + clean `git status` + `0 P0 / 0 P1`; submit `goal_report`.

Done when: Step-1 workflows load, visible-cursor full-breadth E2E + `overflow-x-auto` clipping + `.cache/e2e-media/` + 8-code reports + 3-tier fixes + wired tests + `fails_when` + `state.validate --strict` (`valid === true && scope === "complete"`) pass.
```

---

## goal-fitment-audit — 5-Archetype Codebase Fitment, Live Wiring & Testing Docs Audit

**When to use:** Running Step-1 native workflow loading + a skeptical 5-archetype codebase fitment audit directly in T3 Code to expose unwired modules, split-brain store/runtime state, stub pipelines, cross-layer math mismatches, unauthenticated legacy routes, and testing-docs or packaging drift, routing fixes via 3-tier `@opengsd/gsd-core` (edit only Line 2).

```text
/goal # Mission -- 5-Archetype Codebase Fitment & Live Wiring Audit
Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [WS_OR_MAIN]

Audit Line-2 scope across all 5 fitment archetypes, reconcile `operator-words*.md` & `"Validated Baseline"` claims against live code, verify `docs/how-to/testing-and-verification/`, and route via 3-tier `@opengsd/gsd-core`. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and `.agents/local/checklist.md` (`<= 16 KB`/shard via root pointer or `docs/reference/standing-checklist.md`).

# Step 0 -- Load Native Workflows & Resume
- Load native audit workflows first: OpenCode `skill` (`gsd-code-review`, `gsd-verify-work`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws` (root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned).
- Collect `docs/reference/requirements/operator-words*.md`, `REQUIREMENTS.md`, and `"Validated Baseline"` claims via RO scouts (`<= 20`-line summaries) and compound read-only commands.

# Step 1 -- Audit All 5 Fitment Archetypes in Live Code
Trace prod entrypoints, live callers, UI triggers, store-to-runtime wiring, math contracts, and auth boundaries:
1. **Unit-Test-Only Islands:** Modules/workers/services with `0` live non-test callers.
2. **Split-Brain Store vs. Runtime:** Persisted DB/config/UI stores disconnected from live runtime state.
3. **Manual-CRUD Stubs Masquerading as Live Pipelines:** Routes/UI buttons returning static stubs instead of live pipelines.
4. **Cross-Layer Contract, Unit-Space & Sidecar-Metadata Math Mismatches:** Coordinate/unit/timestamp/schema/sidecar math disagreeing across layers.
5. **Orphaned Unauthenticated Legacy vs. Versioned API Route Splits:** Unauthenticated legacy routes mounted beside versioned API routes.

# Step 2 -- Testing Docs, Breadth, Anti-Evasion & Parity
- Verify `docs/how-to/testing-and-verification/` (`README.md`, Primary vs Secondary, Operator-Word Verification Methods, Honesty Boundary, script/CI inventory), Full-Suite Breadth (`executed_specs / total_specs`), and zero silent `t.skip`/`.skip`.
- Verify extension-wide scratch hygiene (blocking `.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus shrinking baseline), launcher source-mtime rebuilds, and secondary deployment/container/installer config + deploy-bundle parity in CI.

# Step 3 -- 3-Tier GSD Remediation & Verification
- Route Tier 3 (`1-2` files) -> `/gsd-fast`, Tier 2 (`2-5` files) -> `/gsd-quick --discuss --validate` (or `--full`), Tier 1 -> `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-audit-fix` (unclear -> `/gsd-debug --diagnose`).
- Add wired AST/contract tests + `fails_when`. Confirm `verification.status === "passed"`, `covered_digest`, `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, submit `goal_report`.

Done when: Step-1 workflows load, all 5 archetypes, `operator-words*.md` & baseline checks, `docs/how-to/testing-and-verification/`, anti-evasion/parity gates, 3-tier routing, `fails_when`, `state.validate --strict` (`valid === true && scope === "complete"`), and `goal_report` pass.
```
