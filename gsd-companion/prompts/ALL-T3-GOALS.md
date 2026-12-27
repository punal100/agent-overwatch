<!-- Generated deterministically by scripts/build-and-check.mjs -->
# All T3 Code `/goal` Prompts

T3 Code `/goal`-only copy-paste sheet (7 prompts) compiled from [`INDEX.md`](INDEX.md). Every prompt starts at column 0 with `/goal ` for direct paste into an OpenCode or Antigravity thread (pure 1-click for `goal-auto`, `goal-semi`, and `drift-close`; edit Line 2 only for `goal-ask-first`, `goal-plan`, `goal-research-exp`, and `goal-workstream-split`). For Gemini Web chat prompts, open [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md).

Keep secrets, API keys, tokens, `.env` values, SSH private keys, and credential-bearing URLs redacted and excluded from output and commits.

## Quick Jump

- [`goal-auto` — Automated GSD Delivery](#goal-auto--automated-gsd-delivery)
- [`goal-semi` — Semi-Automated GSD Delivery (4 Checkpoints)](#goal-semi--semi-automated-gsd-delivery-4-checkpoints)
- [`goal-ask-first` — Asset & Visual-Gated GSD Delivery](#goal-ask-first--asset--visual-gated-gsd-delivery)
- [`goal-plan` — Plan-Only GSD Research & Planning](#goal-plan--plan-only-gsd-research--planning)
- [`goal-research-exp` — Autonomous Iterative R&D & Experimentation Loop](#goal-research-exp--autonomous-iterative-rd--experimentation-loop)
- [`goal-workstream-split` — Convert Flat Planned Phases to Separated Workstreams](#goal-workstream-split--convert-flat-planned-phases-to-separated-workstreams)
- [`drift-close` — Planning-Drift Audit & Safe Milestone Close](#drift-close--planning-drift-audit--safe-milestone-close)

---

## goal-auto — Automated GSD Delivery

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

---

## goal-semi — Semi-Automated GSD Delivery (4 Checkpoints)

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery loop in a workstream-isolated T3 Code thread pausing strictly at 4 explicit operator decision checkpoints (recommended harness: `opencode` or `antigravity` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`).

```text
/goal # Mission — Semi-Automated GSD Delivery
Run `/gsd-autonomous` until incomplete reqs verify, pausing strictly at 4 Checkpoints. Follow `AGENTS.md` Layer-1 rules (3-tier research, `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/{checklist.md,models.json}` via root pointer.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, preserve root `.planning/PROJECT.md` + `active-workstream` (`--no-transition`), scratch in `.cache/`.
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files first. `1` writer/worktree; rerun garbled subagents; 1 batched question set/checkpoint.

# 4 Checkpoints (Pause Strictly Here)
1. **True User Decision:** Scope/req change, multi-winner UX, owner tradeoff (cost/license/breaking/irreversible), conflicting reqs.
2. **Scope-Shifting Gap:** Verification gap alters scope, reqs, or design.
3. **Milestone Close Gate:** Present `/gsd-audit-milestone` + `init manager` before `/gsd-complete-milestone`.
4. **Operator Deferral:** Typed deferral via `audit-open acknowledge --category ... --milestone ...` + target flag, then continue.

# Per-Phase Loop & UI (`/gsd-mvp-phase` + `--chunked`)
1. Subagent reads + 3-tier research (`Context7`/`ctx7` -> docs -> `websearch`) -> `CONTEXT.md` + `PLAN.md` (binary criteria + `fails_when`).
2. **UI Phases:** `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); `UI-SPEC.md`; Image Gen/Edit refs solely for new/changed surfaces (prototype = layout; generated = target); close Playwright diffs.
3. Execute (`1` writer), fresh RO Verifier (YAML `status:`, security/Nyquist/UI; `npx @opengsd/gsd-core@latest --opencode --global` or `/gsd-update` after `model_overrides`), close gaps (`/gsd-plan-phase --gaps`; Checkpoint 2 if scope shifts), refresh `stale`/`human_needed` (`/gsd-verify-work`) or `missing` (`/gsd-execute-phase`). **2-Fail Breaker:** fresh Planner after 2-3 failures.

# 6-Point Drift Audit & Milestone Close
Audit every advance/close: (1) `NN-slug` & `W019`; (2) `ROADMAP.md`/Progress/`STATE.md` match disk + h1-h3; (3) Plan/Summary parity; (4) honest `MILESTONES.md`/paths; (5) traceability; (6) `gsd-tools.cjs` (`state.validate --strict` (`valid === true` + `scope === "complete"`), `validate consistency`/`health`, `check verify-failure-directions`, `audit-open`, `init manager`) clean.
Post-Checkpoint 3: confirm `STATE.milestone`, `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`; `workstream.complete` on `main`), 4 quirks (restore `REQUIREMENTS.md`/split archives, re-derive roadmap, arm/remove `.gsd-allow-shrink` on `>60%` shrink, enrich `MILESTONES.md`/repair `STATE.md`), tag if `git.create_tag`, revert noise.

# `goal_report`
Re-invoke `/gsd-autonomous` until done/checkpoint. Submit `goal_report` `complete` with honest `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`) + deferrals; `blocked` solely on external blockers.

Done when: reqs verify (`valid === true` + `scope === "complete"`, YAML `status:`, `fails_when`), checkpoints resolve, visual/GSD/6-point drift pass, milestones close, and `goal_report` submitted.
```

---

## goal-ask-first — Asset & Visual-Gated GSD Delivery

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

---

## goal-plan — Plan-Only GSD Research & Planning

**When to use:** Researching, specifying, and pre-planning upcoming phases or a parallel milestone inside an isolated GSD workstream (edit only Line 2 `Target:` and `Workstream:`) strictly for planning artifacts in a T3 Code thread (recommended harness: `antigravity` or `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`).

```text
/goal # Mission — Research & Patch-Ready Planning Only
Target: [PHASES_OR_MILESTONE] | Workstream: [none | workstream-name]

Produce plan-checked `CONTEXT.md`, `RESEARCH.md`, `PLAN.md`, and (for UI) `UI-SPEC.md` + refs for Line-2 target. Follow `AGENTS.md` Layer-1 rules (3-tier research, parallel `/gsd-workstreams`, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`. Keep strictly plan-only -- reserve code edits, builds, tests, servers, and `/gsd-execute-phase`/`/gsd-autonomous` for execution goals.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; scratch in `.cache/`.
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files first. `1` writer/worktree; rerun garbled subagents.
- If Line 2 names a stream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY`, write solely under `.planning/workstreams/`, pass space-form `--ws` to every GSD call (flat `.planning/`, `PROJECT.md`, `active-workstream`, sibling streams read-only; disjoint phase band; stream `config.json`). If `none`, omit `--ws`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`).
- Split oversized phases (`/gsd-mvp-phase` + `--chunked`); run `/gsd-plan-phase` (`--research`, `--reviews`, `--gaps`), separating researcher, planner, checker.

# Per-Phase Planning Loop
For each targeted incomplete phase in order:
1. Reconcile `ROADMAP.md`, active reqs, `STATE.md`, artifacts, source, research; verify disk paths & 6-Point Drift/`W019` (`NN-slug`, h1-h3 window, clean `gsd-tools.cjs`: `state.validate --strict` checking `valid === true` + `scope === "complete"`, `validate consistency`/`health`, `check verify-failure-directions`, `audit-open`, `init manager`; deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag).
2. Refresh `RESEARCH.md` via 3-tier research (`Context7`/`ctx7` -> docs -> `websearch`) + `gsd-phase-researcher`; verify reference repos against official docs.
3. Author `CONTEXT.md` + patch-ready `PLAN.md` (target files, anchors, types/contracts, logic, verify cmds + `fails_when` + binary evidence, YAML `status:` `VERIFICATION.md`, rollback points, overlap risks, honest `EXTERNAL` rows).
4. **UI Phases:** `ui-ux-pro-max`, `frontend-design`, `webapp-testing`; tokens + Tailwind v4 (`@theme inline`)/shadcn (`components/ui/`); `UI-SPEC.md`; Image Gen/Edit refs solely for new/changed surfaces (prototype = layout; generated = visual target); embed Playwright diff steps.
5. Loop `gsd-plan-checker` to zero gaps (`/gsd-plan-phase --gaps` plan-only); **2-Fail Breaker** after 2-3 failures via fresh Planner.
6. Commit planning files atomically per phase (`git add` explicit paths; clean `git status --short`; sibling streams untouched).

# Deliverable & `goal_report`
Report plans, `gsd-plan-checker` verdicts, critical path/parallelizable slices, and `EXTERNAL`/deferrals. Submit `goal_report` `complete` (`blocked` solely on external blockers).

Done when: phases have committed `CONTEXT.md`, `RESEARCH.md`, `UI-SPEC.md`/refs, `fails_when`-complete `PLAN.md`, `state.validate --strict` (`valid === true` + `scope === "complete"`), passing `gsd-plan-checker`, clean `git status --short`, sibling streams untouched, and `goal_report` submitted.
```

---

## goal-research-exp — Autonomous Iterative R&D & Experimentation Loop

**When to use:** Autonomous iterative research, forensic code-gap auditing, sandboxed experimentation, and benchmark-driven hypothesis iteration inside a dedicated `exp-` GSD workstream and isolated T3 worktree (edit only Line 2 `Workstream:`, `Hypothesis:`, and `Metric:`).

```text
/goal # Mission — Autonomous Iterative R&D & Experimentation Loop
Workstream: [exp-topic] | Hypothesis: [HYPOTHESIS_OR_GAP] | Metric: [TARGET_METRIC]

Run an iterative `@opengsd/gsd-core` R&D loop for Line-2 hypothesis in Line-2 `exp-` stream until metric verifies or budget ends. Follow `AGENTS.md` Layer-1 rules (3-tier research, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`.

# Step 0 — Isolation, Resume & Dirty-Tree Guard
- Cold resume from stream `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` to Line-2 stream and pass space-form `--ws` on every GSD call; use disjoint phase band + stream `config.json` (`use_worktrees: false`, `pr_strict: true`), keeping root `.planning/` (`PROJECT.md`, `STATE.md`, `config.json`, `active-workstream`, `spikes/`) and sibling streams untouched.
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files first. `1` writer/worktree; rerun garbled subagents; scratch strictly in `.cache/research-exp/` or remote GPU scratch.

# Phase A — Forensic Code-Gap Audit
Audit live runtime code against active + archived `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/`. Classify each req `SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED` with file/symbol evidence.

# Phase B — Research & Hypothesis Design
Run 3-tier research (`Context7`/`ctx7` -> docs -> `websearch`), record baseline vs Line-2 metric, author falsifiable A/B/C hypotheses with binary criteria, `fails_when` (`check verify-failure-directions`), rollback points, and honest `EXTERNAL` tags.

# Phase C — Auto-Plan -> Execute -> Benchmark -> Verify
1. Seed hypothesis phases in Line-2 stream (`/gsd-mvp-phase` + `--chunked`, or `/gsd-quick-batch --research --validate --ws` for A/B/C variants).
2. Execute (`1` writer) and benchmark in `.cache/research-exp/` or remote GPU scratch (check `nvidia-smi` PIDs + `/tmp/*gpu*.lock`; keep LocalPC lightweight and fail over to an idle VM if primary is offline).
3. Grade via fresh RO Verifier: YAML `status:` (`stale`/`human_needed` -> `/gsd-verify-work`, `missing` -> `/gsd-execute-phase`), `state.validate --strict` (`valid === true` + `scope === "complete"`), honest `EXTERNAL` rows; `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) after `model_overrides`. **2-Fail Breaker:** fresh Planner after 2-3 failures.

# Phase D — Keep / Revert / Iterate
1. Revert losers via `/gsd-undo --phase` with `--ws`; commit winners atomically (`git add` explicit paths; clean `git status --short`).
2. Log verified numbers, citations, and dead ends in evergreen `docs/research/` (update `docs/research/README.md`), emit patch-ready `PLAN.md` + next hypothesis, loop until metric verifies or budget ends.
3. Mark winning branch ready for `/gsd-pr-branch` (`planning.pr_strict: true`) or `main` merge (hold `git push` and default-branch merge for approval).

# `goal_report`
Submit `goal_report` `complete` with gap table, baseline-vs-final metrics, commits, research paths, `EXTERNAL` rows, and merge-ready status; `blocked` solely on external blockers.

Done when: gap audit, benchmark loop, `state.validate --strict` (`valid === true` + `scope === "complete"`), YAML `status:` + `fails_when`, `docs/research/`, clean `git status --short`, and `goal_report` finish with root `.planning/` untouched.
```

---

## goal-workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Atomically migrating an already-planned flat `.planning/phases/` monolith into strictly file-disjoint `/gsd-workstreams` on a clean default-branch root checkout ready for immediate `N`-way parallel T3 worktree fan-out (edit only Line 2 `Origin:` and `Partition:`).

```text
/goal # Mission — Convert Flat Planned Phases to Separated Workstreams
Origin: [ORIG_STREAM] | Partition: [PARTITION_PLAN_OR_AUTO]

Migrate flat `.planning/phases/` into `N` file-disjoint `/gsd-workstreams` on clean default branch via `@opengsd/gsd-core`. Follow `AGENTS.md` Layer-1 rules (`1` writer, atomic commit, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md` via `AGENTS.md`.

# Step 1 — Pre-Flight, 3-Dimension Overlap & Partition
- Confirm clean default branch (`git status --short`; `git log --oneline -15`) and via `git worktree list` that flat worktrees merged/settled (`blocked` if any remain; `/gsd-workspace --new` for separate multi-repo `.planning/` roots).
- Gitignore `.planning/active-workstream` (`.gitignore` or `.git/info/exclude`).
- Run `/gsd-manager --analyze-deps` (file, API/schema, data flow) + `/gsd-phase` CRUD (`--insert`/`--sibling`/`--remove`/`--edit`) or `/gsd-mvp-phase` SPIDR if phases bundle tracks. Inspect `ROADMAP.md`, `STATE.md`, active reqs, `phases/NN-slug/*-PLAN.md`. Apply Line-2 partition (or optimal `N`-way on `auto`): keep baseline in origin, lock file-disjoint 1:1 phase/req coverage (`none` code-reserved; `milestones` convention-reserved).

# Step 2 — Migrate & Create Streams
- Run `gsd-tools.cjs query workstream.create` for first new stream with `--migrate-name` set to Line-2 origin (moves flat `ROADMAP.md`, `STATE.md`, `REQUIREMENTS.md`, `phases/` under `.planning/workstreams/`, keeping root `PROJECT.md`, `config.json`, `codebase/`, `milestones/`, `research/`, leaving `ui-reviews/`, `onboarding/`, `research-exp/` untouched).
- Run `gsd-tools.cjs query workstream.create` for remaining streams.

# Step 3 — Move Phases (`git mv`) & Partition Docs
- Move each stream's `phases/NN-slug/` via `git mv` keeping unique `NN` numbers + `SUMMARY.md`, `VERIFICATION.md`, `*-RECEIPT.md` (unique `/gsd-undo` scopes; prevents `PHASE_DIR_REUSED`).
- Split `ROADMAP.md` and `REQUIREMENTS.md` 1:1. Arm outer `.planning/.gsd-allow-shrink` (target path line 1, single-use, 15m TTL) solely before `>60%` shrink of `>= 40`-line `ROADMAP.md`/`STATE.md`; remove if unconsumed (`0` `W019`).

# Step 4 — `STATE.md`, Config & Pointer
- Set each stream `STATE.md`: `workstream`, existing `current_phase` (`S004`), synced frontmatter/body (`S003`), `total_plans_in_phase` (`S005`), `YYYY-MM-DD` `last_activity` (`S008`), true counts.
- Keep root `workflow.use_worktrees: false` + root-only `hooks.context_*` in root `config.json`; put stream overrides in stream `config.json` (`C001` advisory). Run `gsd-tools.cjs query workstream.set --clear`.

# Step 5 — Validate, Commit & `goal_report`
- Verify every stream using space-form `--ws`: `ambiguous_matches` = `0`, `state.validate --strict --ws` (`valid === true` + `scope === "complete"`), `validate.consistency --ws`, `validate.health --ws`, `workstream.progress` (`0` errors; `0` `W019`/`W006`/`W007`/`C002`/`C003`/`C004`; `C001` advisory).
- Stage explicit paths (`git add`), confirm clean `git status --short`, land 1 atomic commit ready for `N`-way fan-out (hold `git push`, tags, deletes), submit `goal_report` `complete` (`blocked` solely on unsettled flat worktrees/external blockers).

Done when: `workstream.create --migrate-name`, `git mv` preserving `NN` + in-flight files, 1:1 split (`0` `W019`), `workstream.set --clear`, space-form `--ws` (`valid === true` + `scope === "complete"`), 1 commit, and `goal_report` pass.
```

---

## drift-close — Planning-Drift Audit & Safe Milestone Close

**When to use:** Pure 1-click 6-Point Planning-Drift Audit and safe Milestone Close sequence (with workstream isolation, YAML `status:` verification checks, and all `@opengsd/gsd-core` tool quirks guarded) in a T3 Code thread.

```text
/goal # Mission — Planning-Drift Audit & Milestone Close
Audit `.planning/` against disk, repair drift atomically, and run safe Milestone Close once phases verify. Follow `AGENTS.md` Layer-1 rules (Thin-Coordinator, parallel `/gsd-workstreams`, `1` writer, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets) and `.agents/local/checklist.md`.

# Step 0 — Workstream, Resume & Dirty-Tree Guard
- Cold resume from `.planning/STATE.md` (or stream `STATE.md`) + `git log --oneline -15`; active reqs = live `.planning/REQUIREMENTS.md` (else `.planning/milestones/`); read `.agents/local/{checklist.md,models.json}` via root pointer; scratch in `.cache/`.
- Inside a stream, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, preserve root `.planning/PROJECT.md` + `active-workstream` (`workstream.complete` solely on `main` post-merge).
- **Dirty-Tree Guard:** On dirty tree, fresh RO Verifier audits/commits/reverts carried-over files first. `1` writer/worktree; rerun garbled subagents; **2-Fail Breaker** after 2-3 failed repairs.

# Part 1 — 6-Point Planning-Drift Audit
Verify all 6 points against disk and commit repairs atomically before Part 2:
1. **Dirs & `W019`:** `.planning/phases/` uses `NN-slug` (`git mv` + ref rewrite); `.planning/` root holds canonical GSD files solely (`.planning/ui-reviews/`, `.planning/milestones/`, `.cache/`).
2. **ROADMAP/STATE:** Disk counts match `ROADMAP.md`/Progress/`STATE.md`, every `### Phase N:` in h1-h3 window.
3. **Plan-Summary, YAML & `fails_when`:** `*-PLAN.md` pairs with `*-SUMMARY.md`/typed gap; `VERIFICATION.md` has YAML `status:` (`passed`/`gaps_found`/`human_needed`); automated checks pass `check verify-failure-directions` (`fails_when`).
4. **Milestones & paths:** Honest `MILESTONES.md`; `.planning/` paths exist; `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides`.
5. **Traceability:** Disk coverage matches executed phases (zero `Pending` on executed phases).
6. **GSD CLI:** `gsd-tools.cjs` (`state.validate --strict` checking `valid === true` + `scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`, `check`) clean.

# Part 2 — Safe Milestone Close (All Phases Verified)
1. Run `/gsd-audit-milestone` + `init manager`. On `stale`/unverified, pause with choices: `/gsd-verify-work` (`stale`/`human_needed`), `/gsd-execute-phase` (`missing`), or typed deferral via `audit-open acknowledge --category ... --milestone ...` (+ target flag) and `STATE.md` `## Deferred Items` (separate from satisfied reqs).
2. Confirm `STATE.milestone`; `/gsd-complete-milestone` (`--dry-run` -> `--confirm`; `--archive-quick`; `workstream.complete` on `main`).
3. **4 GSD Quirks:** restore `REQUIREMENTS.md`/split archives; re-derive archived roadmap; arm/remove `.planning/.gsd-allow-shrink` solely before `>60%` `ROADMAP.md` shrink (`0` `W019`); enrich `MILESTONES.md`/repair `STATE.md`.
4. Tag if `git.create_tag`; `/gsd-new-milestone` commit; revert noise; report `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows`).

# `goal_report`
Submit `goal_report` `complete` once all 6 checks and repairs verify cleanly with honest `EXTERNAL`/deferrals; `blocked` solely on external blockers or unresolved gates.

Done when: all 6 drift checks, `state.validate --strict` (`valid === true` + `scope === "complete"`), YAML `status:`, and `fails_when` pass, milestone closes cleanly, `EXTERNAL`/deferrals are honest, and `goal_report` is submitted.
```
