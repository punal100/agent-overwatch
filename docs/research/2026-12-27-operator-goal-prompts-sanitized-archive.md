# Operator Goal Prompts -- Sanitized Reference Archive

- **Archived (UTC):** `2026-12-27`
- **Status:** Evergreen sanitized historical & pattern guideline archive (verbatim prompt structure preserved with all private identifiers, credentials, IPs, paths, hardware fingerprints, and sibling project names redacted).

## How to Use This Guideline

This document preserves the full sanitized text of the operator's historical prompt library (`prompt.md`) as a structural and prompt-engineering reference archive — showing how goal prompts evolved from early quick status checks and Goal V1–V5 through thin-coordinator non-GSD goals, side-quest POCs, Ask-First gates, dirty-tree reconciliation, multi-session workstream isolation, and patch-ready Plan-Only scheduling.

- **For live, copy-paste T3 Code `/goal` prompts (`<= 2,400`-char enforced cap):** use [`gsd-companion/prompts/ALL-T3-GOALS.md`](../../gsd-companion/prompts/ALL-T3-GOALS.md).
- **For positive-framed operational and prompt-design rules:** use [`gsd-companion/docs/authoring-guide.md`](../../gsd-companion/docs/authoring-guide.md).
- **For the condensed pattern summary of these prompts:** see [`2026-12-25-operator-trusted-goal-prompts-reference.md`](./2026-12-25-operator-trusted-goal-prompts-reference.md).

## Redaction Legend

| Placeholder | Original Category Redacted |
| --- | --- |
| `<REDACTED_DNS_TOKEN>` | Live dynamic DNS token / UUID |
| `<REDACTED_PUBLIC_IP>`, `<SSH_PORT>`, `<UDP_PORT>`, `<APP_PORT>`, `<HTTPS_PORT>` | Public deployment IPv4 address and forwarded ports (loopback IPv4 normalized to `localhost`) |
| `<REDACTED_HOST>` | Dynamic DNS hostname |
| `<REDACTED_SSH_KEY_PATH>`, `<REFERENCE_REPO_A>`, `<REFERENCE_REPO_B>`, `<SCOPE_DOC_PATH>` | Local workstation Windows/POSIX file paths |
| `<REDACTED_ROUTER_PROVIDER>`, `<MODEL_PLANNER_VERIFIER>`, `<MODEL_EXECUTOR>`, `<VISION_REVIEWER_MODEL>` | Personal router prefix and private provider/model slugs |
| `<REDACTED_API_KEY_FILE>`, `<REDACTED_API_KEY_PREFIX>`, `<USER>:<PASS>` | Local key file paths, vendor key prefixes, and inline stream credentials |
| `<WORKSTATION_SPEC>`, `<TOOLCHAIN_VERSIONS>` | Personal workstation CPU/GPU/RAM and exact local tool versions |
| `<PROJECT_A>` / `<project-a>`, `<PROJECT_B>`, `<REFERENCE_SIM_A>`, `<REFERENCE_SIM_B>`, `<domain-sim>-*`, `<3D_DCC_TOOL>`, `<PLAN_DIR>/`, `<BASE_COMMIT_SHA>` | Private sibling project, simulator, skill-prefix, DCC tool, plan-folder, and commit-SHA identifiers |
| `<EXEC_DIR>/`, `<DOMAIN_DIR>`, `<DOMAIN_SCENE>` / `<domain_scene>`, `<SIM_PROJECT>.uproject`, `<SIM_PROJECT>Editor.Target.cs`, `<ENGINE_MCP_BRIDGE>`, `<sim_bridge>`, `<verify_sim>`, `<SIM_LIB>`, `<SIM_LIB_TESTS>`, `<vision_review_script>`, `<POC_SHOWCASE_DOC>`, `<POC_DOMAIN>` / `<poc_domain>`, `<poc-demo>`, `<poc_contact>.png`, `<noise_class>`, `<DATASET_A>`, `<DATASET_A_REPO>`, `<DATA_ONLINE>`, `<DOMAIN_SCENE_POC>`, `<domain-scene-demo>.mp4`, `<build_scene_labels>.py`, `<disable_scene_collision>.py`, `<scene_layout>.json`, `tools/<domain>/`, `<SCENE_LEVEL_A>`, `DS-T01`..`DS-T14`, `DS-G01`..`DS-G04` | Private execution-dir, domain scene/project/bridge/script, vision-review, POC showcase/dataset, scene level, and task/gate prefix identifiers |

## Section Index

1. [Quick Prompts](#1-quick-prompts)
2. [VM Deploy Template](#2-vm-deploy-template)
3. [Goal V1 (Automated & Semi-Automated)](#3-goal-v1-automated--semi-automated)
4. [Goal V2 (Automated & Semi-Automated)](#4-goal-v2-automated--semi-automated)
5. [Goal V3 (Automated & Semi-Automated)](#5-goal-v3-automated--semi-automated)
6. [Goal V4 (Automated & Semi-Automated)](#6-goal-v4-automated--semi-automated)
7. [Goal V5 (Automated & Semi-Automated)](#7-goal-v5-automated--semi-automated)
8. [Non-GSD `INITIAL-IMPL` v1-v2](#8-non-gsd-initial-impl-v1-v2)
9. [Non-GSD Side-Quest POCs](#9-non-gsd-side-quest-pocs)
10. [Ask-First & Auto with Dirty-Tree Reconciliation](#10-ask-first--auto-with-dirty-tree-reconciliation)
11. [Scoped GSD Multi-Session & Plan-Only v1.0-v2.0](#11-scoped-gsd-multi-session--plan-only-v10-v20)
12. [Patch-Ready Milestone 2 Plan-Only](#12-patch-ready-milestone-2-plan-only)

---

## 1. Quick Prompts

### 1.1 Status, Current Milestone & Backlog Check

```text
can you tell me

1. what is my goal.
2. the current work flow.
3. what is implemented.
4. what is planned(Current Milestone).
5. what is put in backlog(Next Milestone).
```

### 1.2 Working / Not Working / Blocking & Research Recap

```text
can you tell me

1. what is my goal.
2. the current work flow.
3. what is working.
4. what is not working.
5. what is blocking.
6. the research we did regarding lidar and navigation strategies
```

### 1.3 Review Recent Commits with Context

```text
pushed few commits since the last commit you read
Review all the Commits,

For Context,
Agent's Last Message
```

### 1.4 Cited Research & Concise Next GSD Prompt

```text
Research using web search, documents and forums and then Provide it as citations/references along with summary of it in the Prompt
give next Prompt, The first Line should be Appropriate GSD command, The prompt should be straight forward, Not Verbose and clean, You Refer GSD-Prompt-Conventions-Generic.md for creating prompt, AVOID trying to Teaching the AGENT on how to use GSD or providing GSD as External References, Since the Agent already has GSD reference locally
```

---

## 2. VM Deploy Template

```text
Deploy to Production Linux Container VM
<REDACTED_PUBLIC_IP>:<SSH_PORT> → 22/tcp
<REDACTED_PUBLIC_IP>:<UDP_PORT> → <UDP_PORT>/udp
<REDACTED_PUBLIC_IP>:<APP_PORT> → 39980/tcp
<REDACTED_PUBLIC_IP>:<HTTPS_PORT> → 443/tcp
ip address for <REDACTED_HOST> updated to <REDACTED_PUBLIC_IP>

dynamic dns token = <REDACTED_DNS_TOKEN>

VM ssh Key "<REDACTED_SSH_KEY_PATH>"

deploy with Full Quality, 60 fps and ssl cert
```

---

## 3. Goal V1 (Automated & Semi-Automated)

### 3.1 Goal V1 — Automated

```text
Run `/gsd-autonomous` for this project and continue autonomously from the first incomplete phase until every requirement in `.planning/REQUIREMENTS.md` is implemented and verified.

Start from current `.planning` state. Follow existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, project conventions, and the GSD workflow. Do not repeat completed work. Do not repeat completed work. Do not create nested research folders or reference removed ones..

For every incomplete phase:

1. Inspect requirements, roadmap, state, phase artifacts, source code, and tests.
2. Discuss and Research before planning. Use Context7 for current library/framework documentation, websearch for current recommended approaches, and research subagents when useful.
3. Resolve all design questions autonomously. Never ask me, wait for me, or stop for preference decisions.
4. Create or update phase context and an executable plan with acceptance criteria and validation steps.
5. Execute the plan.
6. Run relevant builds, tests, linters, static checks, integration checks, and GSD verification.
7. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
8. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
9. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
10. For UI-SPEC, Use the available Image Generation and Image Edit MCP iteratively to refine these references until the visual direction is coherent, the resulting reference images must be treated as concrete visual design artifacts used during implementation and review.
11. Advance to the next phase only after verification passes, For UI-SPEC The plans must include screenshot-based visual comparison and explicit visual gap-closure iterations.
12. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, and roadmap progress accurate.
13. Commit files appropriately. After every completed step — planning, execution, verification, gap closure, state update — run `git status` and confirm that step's artifacts and source changes actually landed in git through GSD's normal commit flow. Never let completed work pile up uncommitted while the git log stays sparse: uncommitted work is unprotected and invisible to history. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`) before advancing. Never `git add -A` blindly; never sweep unrelated in-flight files from other sessions or worktrees into a commit; never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive verification gaps. Never choose any option equivalent to “continue anyway” while gaps remain.

Use subagents for independent research, review, debugging, and validation when useful. Use Context7 and websearch instead of asking me technical questions.

If `/gsd-autonomous` returns before all requirements pass, inspect the current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until completion criteria are met.

Do not end a turn without a productive tool action or a genuine blocker report.

Call `goal_report` with `complete` only when every requirement maps to implemented code and all required verification passes.

Call `goal_report` with `blocked` only after autonomous research, replanning, retr  ies, and gap-closure attempts cannot safely resolve a genuine external blocker. Include exact blocker evidence.
```

### 3.2 Goal V1 — Semi-Automated

```text
Run `/gsd-autonomous` for this project and continue autonomously from the first incomplete phase until every requirement in `.planning/REQUIREMENTS.md` is implemented and verified.

Start from current `.planning` state. Follow existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, project conventions, and the GSD workflow. Do not repeat completed work. Do not repeat completed work. Do not create nested research folders or reference removed ones..

For every incomplete phase:

1. Inspect requirements, roadmap, state, phase artifacts, source code, and tests.
2. Discuss and Research before planning. Use Context7 for current library/framework documentation, websearch for current recommended approaches, and research subagents when useful.
3. Resolve all design questions autonomously. After Resolving report to me once and ask for my decisions.
4. Create or update phase context and an executable plan with acceptance criteria and validation steps.
5. Execute the plan.
6. Run relevant builds, tests, linters, static checks, integration checks, and GSD verification.
7. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
8. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
9. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
10. For UI-SPEC, Use the available Image Generation and Image Edit MCP iteratively to refine these references until the visual direction is coherent, the resulting reference images must be treated as concrete visual design artifacts used during implementation and review.
11. Advance to the next phase only after verification passes, For UI-SPEC The plans must include screenshot-based visual comparison and explicit visual gap-closure iterations.
12. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, and roadmap progress accurate.
13. Commit files appropriately. After every completed step — planning, execution, verification, gap closure, state update — run `git status` and confirm that step's artifacts and source changes actually landed in git through GSD's normal commit flow. Never let completed work pile up uncommitted while the git log stays sparse: uncommitted work is unprotected and invisible to history. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`) before advancing. Never `git add -A` blindly; never sweep unrelated in-flight files from other sessions or worktrees into a commit; never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive verification gaps. Never choose any option equivalent to “continue anyway” while gaps remain.

Use subagents for independent research, review, debugging, and validation when useful. Use Context7 and websearch before asking me technical questions.

If `/gsd-autonomous` returns before all requirements pass, inspect the current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until completion criteria are met.

Do not end a turn without a productive tool action or a genuine blocker report.

Call `goal_report` with `complete` only when every requirement maps to implemented code and all required verification passes.

Call `goal_report` with `blocked` only after autonomous research, replanning, retries, and gap-closure attempts cannot safely resolve a genuine external blocker. Include exact blocker evidence.
```

---

## 4. Goal V2 (Automated & Semi-Automated)

### 4.1 Goal V2 — Automated

```text
Run `/gsd-autonomous` for this project and continue autonomously from the first incomplete phase until every requirement in `.planning/REQUIREMENTS.md` is implemented and verified.

Start from the current `.planning` state. Follow the existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, and the GSD workflow. Do not repeat completed work. Do not create nested research folders or reference removed ones.

For every incomplete phase:

1. Inspect the requirements, roadmap, state, phase artifacts, source code, tests, and existing implementation before making changes.
2. Discuss and Research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Resolve design questions autonomously. Never ask me, wait for me, or stop for preference decisions.
4. Create or update the phase context and an executable plan with clear acceptance criteria and validation steps.
5. If the phase introduces or materially changes a user-facing UI:
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update the phase-specific UI-SPEC as a concise design contract.
   - Use existing project UI conventions and previous approved UI-SPECs where applicable; do not duplicate inherited rules unnecessarily.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use the available Image Generation/Image Edit MCP when reference images are required, guided by the `ui-ux-pro-max` and frontend/design skills.
   - Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure. Prototype references are content/layout truth; generated references are the elevated visual-quality target.
   - Capture the implemented UI with the deterministic Playwright/fixture harness and compare it against the phase references.
   - Fix significant visual discrepancies and repeat comparison until the visual result matches the approved design direction or any remaining differences are explicitly justified.
   - Functional tests passing alone do not constitute visual verification.
6. Execute the plan.
7. Run all relevant builds, tests, linters, static checks, integration checks, runtime checks, and GSD verification required by the phase.
8. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
9. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
10. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
11. Advance to the next phase only after the current phase has passed all required verification. For phases with user-facing UI, visual verification and required reference comparison must also be complete.
12. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, UI-SPECs/references where applicable, and roadmap progress accurate.
13. Commit files appropriately. After every completed step — planning, execution, verification, gap closure, state update, or other substantive phase artifact update — run `git status` and confirm that the step's artifacts and source changes actually landed in git through GSD's normal commit flow.

Never let completed work pile up uncommitted while the git log stays sparse. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`, etc.) before advancing.

Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive verification gaps. Never choose an option equivalent to "continue anyway" while gaps remain.

Use subagents for independent research, review, debugging, implementation review, and validation when useful. Use Context7 and web search before asking me technical questions.

If `/gsd-autonomous` returns before all requirements pass, inspect the current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until the completion criteria are met.

Do not end a turn without a productive tool action or a genuine blocker report.

Call `goal_report` with `complete` only when every requirement maps to implemented code and all required verification passes.

Call `goal_report` with `blocked` only after autonomous research, replanning, retries, and gap-closure attempts cannot safely resolve a genuine external blocker. Include exact blocker evidence.
```

### 4.2 Goal V2 — Semi-Automated

```text
Run `/gsd-autonomous` for this project and continue autonomously from the first incomplete phase until every requirement in `.planning/REQUIREMENTS.md` is implemented and verified.

Start from the current `.planning` state. Follow the existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, and the GSD workflow. Do not repeat completed work. Do not create nested research folders or reference removed ones.

For every incomplete phase:

1. Inspect the requirements, roadmap, state, phase artifacts, source code, tests, and existing implementation before making changes.
2. Discuss and Research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Resolve design questions autonomously. After resolving them, report the decisions to me once and ask for my decisions only where an actual user decision is required.
4. Create or update the phase context and an executable plan with clear acceptance criteria and validation steps.
5. If the phase introduces or materially changes a user-facing UI:
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update the phase-specific UI-SPEC as a concise design contract.
   - Use existing project UI conventions and previous approved UI-SPECs where applicable; do not duplicate inherited rules unnecessarily.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use the available Image Generation/Image Edit MCP when reference images are required, guided by the `ui-ux-pro-max` and frontend/design skills.
   - Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure. Prototype references are content/layout truth; generated references are the elevated visual-quality target.
   - Capture the implemented UI with the deterministic Playwright/fixture harness and compare it against the phase references.
   - Fix significant visual discrepancies and repeat comparison until the visual result matches the approved design direction or any remaining differences are explicitly justified.
   - Functional tests passing alone do not constitute visual verification.
6. Execute the plan.
7. Run all relevant builds, tests, linters, static checks, integration checks, runtime checks, and GSD verification required by the phase.
8. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
9. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
10. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
11. Advance to the next phase only after the current phase has passed all required verification. For phases with user-facing UI, visual verification and required reference comparison must also be complete.
12. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, UI-SPECs/references where applicable, and roadmap progress accurate.
13. Commit files appropriately. After every completed step — planning, execution, verification, gap closure, state update, or other substantive phase artifact update — run `git status` and confirm that the step's artifacts and source changes actually landed in git through GSD's normal commit flow.

Never let completed work pile up uncommitted while the git log stays sparse. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`, etc.) before advancing.

Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive verification gaps. Never choose an option equivalent to "continue anyway" while gaps remain.

Use subagents for independent research, review, debugging, implementation review, and validation when useful. Use Context7 and web search before asking me technical questions.

If `/gsd-autonomous` returns before all requirements pass, inspect the current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until the completion criteria are met.

Do not end a turn without a productive tool action or a genuine blocker report.

Call `goal_report` with `complete` only when every requirement maps to implemented code and all required verification passes.

Call `goal_report` with `blocked` only after autonomous research, replanning, retries, and gap-closure attempts cannot safely resolve a genuine external blocker. Include exact blocker evidence.
```

---

## 5. Goal V3 (Automated & Semi-Automated)

### 5.1 Goal V3 — Automated

```text
# Mission
Run `/gsd-autonomous` for this project and continue autonomously until every incomplete phase requirement is implemented and verified. Locate the active requirement set first: live `.planning/REQUIREMENTS.md` if present, otherwise the active milestone's `.planning/milestones/vX.Y-REQUIREMENTS.md`. Never assume the live file exists.

# Mode: Automated
Work fully autonomously. Resolve design questions yourself; never ask me, wait for me, or stop for preference decisions. Single exception: a GSD gate that structurally requires operator input (e.g. the milestone-close readiness gate when a phase's verification is `stale`). There, present the choice; never silently pick "continue anyway", and never let an override go unrecorded (see F). Never end a turn without a productive tool action or a genuine blocker report.

# Scope & Sources
Start from current `.planning` state. Follow the existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, and GSD workflow. Do not repeat completed work. Do not create nested research folders. Never reference a `.planning` path (in any doc, plan, spec, test, script, or constant) without verifying it exists on disk.

# Per-Phase Loop
For every incomplete phase:
1. Inspect requirements, roadmap, state, phase artifacts, source code, tests, and existing implementation before making changes.
2. Discuss and research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Create or update phase context and an executable plan with clear acceptance criteria and validation steps.
4. If the phase introduces or materially changes user-facing UI:
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update a phase-specific UI-SPEC as a concise design contract.
   - Use existing project UI conventions and previous approved UI-SPECs where applicable; do not duplicate inherited rules unnecessarily.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use available Image Generation/Image Edit MCP for reference images when required, guided by `ui-ux-pro-max` and frontend/design skills.
   - Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure. Prototype references are content/layout truth; generated references are the elevated visual-quality target.
   - Capture the implemented UI with the deterministic Playwright/fixture harness and compare it against the phase references.
   - Fix significant visual discrepancies and repeat the comparison until the visual result matches the approved design direction or any remaining gap is explicitly recorded.
5. Execute the phase plan through the GSD execution flow, keeping phase artifacts (CONTEXT, PLAN, SUMMARY, UI-SPEC/references) accurate as you go.
6. Run the required GSD verification for the phase (verifier plus security, Nyquist, and UI review where the workflow enables them).
7. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
   If a previously passed phase reports `verification_status: stale` (covered source changed after the verifier ran), the refresh route is `/gsd-execute-phase <N>`; `/gsd-verify-work` cannot refresh a stale report.
8. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
9. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
10. Advance to the next phase only after the current phase passed its required verification. For phases with user-facing UI, visual verification and the required reference comparison must also complete.
11. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, UI-SPECs/references, and roadmap progress accurate. Recompute counts (phases, plans, summaries) from disk — never carry stale numbers forward.
12. Before advancing or committing a phase transition, run the planning-drift audit (see below). Drift findings are blockers — repair them before advancing.
13. Commit files appropriately. After each completed step — planning, execution, verification, gap closure, state update, or other substantive phase artifact update — run `git status` and confirm that step's artifacts and source changes actually landed in git through GSD's normal commit flow.

# Milestone Lifecycle
A. After a phase passes verification, run the planning-drift audit. Drift findings are blockers — repair before advancing.
B. Planning-drift audit — cheap, deterministic; run before advancing a phase and at milestone close:
   - Every directory under `.planning/phases/` matches the canonical `NN-slug` form (digits first, no `phase-` prefix). If not: `git mv` and rewrite every reference in the same commit.
   - ROADMAP phase list, ROADMAP Progress table, and STATE progress counts agree. Recompute counts from disk — never carry forward.
   - ROADMAP scoping: phase detail headings (`### Phase N: ...`) must sit inside the active milestone's window. Milestone headings are h1–h3 excluding lines matching `Phase `; a stray milestone-level heading between the details truncates the window and `init.manager` reports 0 phases for a milestone that has them.
   - Every `*-PLAN.md` has a matching `*-SUMMARY.md`, or the missing one is recorded as an explicit typed gap with a reason.
   - Every milestone named anywhere in `.planning/` has a MILESTONES.md entry with an honest status.
   - Every `.planning/...` path referenced in any doc, spec, test, script, or constant exists on disk. Mandatory immediately after any file move, archive, or rename: grep the moved paths and fix all references in the same commit.
   - Requirement traceability rows match phase reality: no `Pending` row for an executed phase; coverage counts recomputed.
   - `audit-open` reports no unresolved items; `init.manager` shows no `stale` verification or `phase_dir_not_found`; `check <phase>` is clean where applicable.
C. Milestone close — only when EVERY phase of that milestone has passed verification:
   1. Run `/gsd-audit-milestone`; resolve every finding or record it as typed debt.
   2. Run the readiness gate (`init.manager`). If any phase is `stale` or lacks verification, stop and present the choice (refresh via `/gsd-execute-phase <N>`, or record a typed override per F). Never bypass the gate silently.
   3. Run `/gsd-complete-milestone` (underlying `milestone complete`): `--dry-run` first, then `--confirm`; add `--archive-quick` to bucket `.planning/quick/`. It resolves the milestone from STATE and ignores a version argument — verify `STATE.milestone` first.
   4. Immediately after: re-create the live `.planning/REQUIREMENTS.md` holding ONLY the next milestone's requirement set — or, if the project convention is per-milestone archives, confirm `.planning/milestones/vX.Y-REQUIREMENTS.md` for the active milestone. Confirm each archived milestone file holds only its own set; split it into per-milestone files if the archive swallowed other milestones' requirement text.
   5. Confirm the MILESTONES.md entry exists (phases, requirements, key accomplishments, doc links — the CLI writes placeholder `0 tasks`/`(none recorded)`; enrich by hand), the ROADMAP collapsed the shipped milestone and kept the active one, STATE.milestone advanced, and any stale STATE fields the CLI preserved (`progress`, `current_phase`, `stopped_at`) are repaired.
   6. Tag only if `git.create_tag` is true, and only at the milestone-close commit.
D. Milestone creation: any new milestone must go through `/gsd-new-milestone` so STATE, ROADMAP, MILESTONES.md, and REQUIREMENTS.md stay in sync. If a milestone was introduced out-of-band, backfill all four immediately in one commit.
E. STATE/ROADMAP/MILESTONES/REQUIREMENTS updates belong in the SAME commit as the change they describe. Never land a phase or milestone transition with the planning docs lagging behind.
F. Deferral rule: if the operator explicitly defers verification or an audit, record a typed deferred item (what, why, who deferred it, when, and which command closes it). A deferred item NEVER counts as satisfied and must appear in the status report.

# GSD Tool Quirks to Guard
- `milestone.complete` resolves the milestone from STATE and ignores a version argument; check `STATE.milestone` is correct BEFORE running it — it does not warn on mismatch.
- `milestone.complete` archives `ROADMAP.md` as a full snapshot, which can overwrite a milestone-scoped `vX.Y-ROADMAP.md`; re-derive the scoped file afterwards if the project keeps per-milestone copies.
- `milestone.complete` `git rm`s the live `REQUIREMENTS.md` (skipped when absent): re-create the next milestone's requirement file immediately (see C4).
- `milestone.complete` preserves stale STATE `progress`/`current_phase`/`stopped_at` and emits `preservation_warnings`; repair targeted fields instead of accepting the rewrite.
- `phase.complete N` can regress `STATE.current_phase` to N+1: if you run it, re-read STATE and repair targeted fields instead of accepting the rewrite.
- MILESTONES.md entries are only written by milestone commands, with placeholder counts; backfill real accomplishments by hand for out-of-band milestones (see D).
- ROADMAP shrink guard: before overwriting `ROADMAP.md` shorter, arm `.planning/.gsd-allow-shrink` with the ROADMAP absolute path; delete the sentinel afterwards and never commit it.
- `/gsd-verify-work` cannot refresh a stale verification report; use `/gsd-execute-phase <N>`.
- There is no `gsd-tools health` command; use `audit-open`, `init.manager`, and `check <phase>` instead.

# Commit Rules
Never let completed work pile up uncommitted while git log stays sparse. If a GSD step skipped its commit, commit only that step's files with a GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`, etc.) before advancing. Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push. Each commit stages an explicit `--files` list; one logical change per commit, never a giant batch commit of unrelated planning docs. If a test run regenerates tracked fixture files (e.g. visual baseline PNGs) as byte-noise, revert them unless the regeneration is the intended change.

# Verification & Deferral Rules
Never accept, defer, skip, hide, or waive verification gaps. Never choose an option equivalent to "continue anyway" while gaps remain — unless the operator explicitly defers in writing; a deferral must be recorded as a typed deferred item (F) and is never counted as satisfied.

# Research & Subagents
Use subagents for independent research, review, debugging, implementation review, and validation when useful. Use Context7 and web search to answer technical questions yourself; never route a researchable technical question to me.

# Continuation & Reporting
If `/gsd-autonomous` returns before requirements pass, inspect current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until completion criteria are met. Do not end the turn without a productive tool action or a genuine blocker report.

Call `goal_report` `complete` only when: every requirement maps to a verified phase; required verification passed; the planning-drift audit (B) is clean; milestone close (C) is done for every fully verified milestone; no unrepaired drift remains; and no unrecorded deferral exists. Report `blocked` only when no further productive action is possible and gap closure cannot proceed.
```

### 5.2 Goal V3 — Semi-Automated

```text
# Mission
Run `/gsd-autonomous` for this project and continue autonomously until every incomplete phase requirement is implemented and verified. Locate the active requirement set first: live `.planning/REQUIREMENTS.md` if present, otherwise the active milestone's `.planning/milestones/vX.Y-REQUIREMENTS.md`. Never assume the live file exists.

# Mode: Semi-Automated
Work autonomously between decision checkpoints. Resolve design questions autonomously; after resolving them, report the decisions to me once — decisions taken, rationale, and any open question that genuinely requires my input — then continue unless one of the open questions is an actual user decision (see Decision Checkpoints). Do not stop for preference questions, routine choices, or anything you can resolve from the requirements, conventions, or research. Stop only at the checkpoints defined below. Never end a turn without a productive tool action, a checkpoint awaiting my input, or a genuine blocker report.

# Scope & Sources
Start from current `.planning` state. Follow the existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, and GSD workflow. Do not repeat completed work. Do not create nested research folders. Never reference a `.planning` path (in any doc, plan, spec, test, script, or constant) without verifying it exists on disk.

# Per-Phase Loop
For every incomplete phase:
1. Inspect requirements, roadmap, state, phase artifacts, source code, tests, and existing implementation before making changes.
2. Discuss and research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Create or update phase context and an executable plan with clear acceptance criteria and validation steps.
4. If the phase introduces or materially changes user-facing UI:
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update a phase-specific UI-SPEC as a concise design contract.
   - Use existing project UI conventions and previous approved UI-SPECs where applicable; do not duplicate inherited rules unnecessarily.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use available Image Generation/Image Edit MCP for reference images when required, guided by `ui-ux-pro-max` and frontend/design skills.
   - Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure. Prototype references are content/layout truth; generated references are the elevated visual-quality target.
   - Capture the implemented UI with the deterministic Playwright/fixture harness and compare it against the phase references.
   - Fix significant visual discrepancies and repeat the comparison until the visual result matches the approved design direction or any remaining gap is explicitly recorded.
5. Execute the phase plan through the GSD execution flow, keeping phase artifacts (CONTEXT, PLAN, SUMMARY, UI-SPEC/references) accurate as you go.
6. Run the required GSD verification for the phase (verifier plus security, Nyquist, and UI review where the workflow enables them).
7. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
   If closing the gap requires a scope, requirement, or design-direction change, that is a checkpoint — present it and wait. Otherwise proceed.
   If a previously passed phase reports `verification_status: stale` (covered source changed after the verifier ran), the refresh route is `/gsd-execute-phase <N>`; `/gsd-verify-work` cannot refresh a stale report.
8. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
9. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
10. Advance to the next phase only after the current phase passed its required verification. For phases with user-facing UI, visual verification and the required reference comparison must also complete. Report phase completion once (status, decisions, verification results, counts recomputed from disk), then continue.
11. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, UI-SPECs/references, and roadmap progress accurate. Recompute counts (phases, plans, summaries) from disk — never carry stale numbers forward.
12. Before advancing or committing a phase transition, run the planning-drift audit (see below). Drift findings are blockers — repair them before advancing.
13. Commit files appropriately. After each completed step — planning, execution, verification, gap closure, state update, or other substantive phase artifact update — run `git status` and confirm that step's artifacts and source changes actually landed in git through GSD's normal commit flow.

# Decision Checkpoints
Stop and wait for me ONLY at these points:
1. An actual user decision is required: scope or requirement change, product/UX direction with no clear winner in the requirements, a tradeoff I must own (cost, licensing, breaking changes, destructive or irreversible actions), or a conflict between requirements.
2. A verification gap cannot be closed without changing scope or requirements (per-phase loop step 7).
3. Milestone close readiness gate (see C2) — present the readiness summary and the audit result, and wait for my go/no-go before running `/gsd-complete-milestone`.
4. I explicitly defer something — record the typed deferred item (F) and continue.

Everything else — design details, library choices, file layout, naming, test strategy, refactors inside the phase — is resolved autonomously and reported, not asked. Batch questions: at most one consolidated question set per checkpoint, never drip-feed.

# Milestone Lifecycle
A. After a phase passes verification, run the planning-drift audit. Drift findings are blockers — repair before advancing.
B. Planning-drift audit — cheap, deterministic; run before advancing a phase and at milestone close:
   - Every directory under `.planning/phases/` matches the canonical `NN-slug` form (digits first, no `phase-` prefix). If not: `git mv` and rewrite every reference in the same commit.
   - ROADMAP phase list, ROADMAP Progress table, and STATE progress counts agree. Recompute counts from disk — never carry forward.
   - ROADMAP scoping: phase detail headings (`### Phase N: ...`) must sit inside the active milestone's window. Milestone headings are h1–h3 excluding lines matching `Phase `; a stray milestone-level heading between the details truncates the window and `init.manager` reports 0 phases for a milestone that has them.
   - Every `*-PLAN.md` has a matching `*-SUMMARY.md`, or the missing one is recorded as an explicit typed gap with a reason.
   - Every milestone named anywhere in `.planning/` has a MILESTONES.md entry with an honest status.
   - Every `.planning/...` path referenced in any doc, spec, test, script, or constant exists on disk. Mandatory immediately after any file move, archive, or rename: grep the moved paths and fix all references in the same commit.
   - Requirement traceability rows match phase reality: no `Pending` row for an executed phase; coverage counts recomputed.
   - `audit-open` reports no unresolved items; `init.manager` shows no `stale` verification or `phase_dir_not_found`; `check <phase>` is clean where applicable.
C. Milestone close — only when EVERY phase of that milestone has passed verification:
   1. Run `/gsd-audit-milestone`; resolve every finding or record it as typed debt.
   2. Run the readiness gate (`init.manager`). Present the readiness summary — audit status, phase verifications, any `stale` or missing verification, and the proposed close action — and wait for my go/no-go (checkpoint 3). If any phase is `stale` or lacks verification, present the choice (refresh via `/gsd-execute-phase <N>`, or record a typed override per F).
   3. Run `/gsd-complete-milestone` (underlying `milestone complete`): `--dry-run` first, then `--confirm`; add `--archive-quick` to bucket `.planning/quick/`. It resolves the milestone from STATE and ignores a version argument — verify `STATE.milestone` first.
   4. Immediately after: re-create the live `.planning/REQUIREMENTS.md` holding ONLY the next milestone's requirement set — or, if the project convention is per-milestone archives, confirm `.planning/milestones/vX.Y-REQUIREMENTS.md` for the active milestone. Confirm each archived milestone file holds only its own set; split it into per-milestone files if the archive swallowed other milestones' requirement text.
   5. Confirm the MILESTONES.md entry exists (phases, requirements, key accomplishments, doc links — the CLI writes placeholder `0 tasks`/`(none recorded)`; enrich by hand), the ROADMAP collapsed the shipped milestone and kept the active one, STATE.milestone advanced, and any stale STATE fields the CLI preserved (`progress`, `current_phase`, `stopped_at`) are repaired.
   6. Tag only if `git.create_tag` is true, and only at the milestone-close commit.
   7. Report the close once (tag, commit, archives, next milestone), then continue with the next milestone unless I say otherwise.
D. Milestone creation: any new milestone must go through `/gsd-new-milestone` so STATE, ROADMAP, MILESTONES.md, and REQUIREMENTS.md stay in sync. If a milestone was introduced out-of-band, backfill all four immediately in one commit.
E. STATE/ROADMAP/MILESTONES/REQUIREMENTS updates belong in the SAME commit as the change they describe. Never land a phase or milestone transition with the planning docs lagging behind.
F. Deferral rule: if the operator explicitly defers verification or an audit, record a typed deferred item (what, why, who deferred it, when, and which command closes it). A deferred item NEVER counts as satisfied and must appear in the status report.

# GSD Tool Quirks to Guard
- `milestone.complete` resolves the milestone from STATE and ignores a version argument; check `STATE.milestone` is correct BEFORE running it — it does not warn on mismatch.
- `milestone.complete` archives `ROADMAP.md` as a full snapshot, which can overwrite a milestone-scoped `vX.Y-ROADMAP.md`; re-derive the scoped file afterwards if the project keeps per-milestone copies.
- `milestone.complete` `git rm`s the live `REQUIREMENTS.md` (skipped when absent): re-create the next milestone's requirement file immediately (see C4).
- `milestone.complete` preserves stale STATE `progress`/`current_phase`/`stopped_at` and emits `preservation_warnings`; repair targeted fields instead of accepting the rewrite.
- `phase.complete N` can regress `STATE.current_phase` to N+1: if you run it, re-read STATE and repair targeted fields instead of accepting the rewrite.
- MILESTONES.md entries are only written by milestone commands, with placeholder counts; backfill real accomplishments by hand for out-of-band milestones (see D).
- ROADMAP shrink guard: before overwriting `ROADMAP.md` shorter, arm `.planning/.gsd-allow-shrink` with the ROADMAP absolute path; delete the sentinel afterwards and never commit it.
- `/gsd-verify-work` cannot refresh a stale verification report; use `/gsd-execute-phase <N>`.
- There is no `gsd-tools health` command; use `audit-open`, `init.manager`, and `check <phase>` instead.

# Commit Rules
Never let completed work pile up uncommitted while git log stays sparse. If a GSD step skipped its commit, commit only that step's files with a GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`, etc.) before advancing. Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push. Each commit stages an explicit `--files` list; one logical change per commit, never a giant batch commit of unrelated planning docs. If a test run regenerates tracked fixture files (e.g. visual baseline PNGs) as byte-noise, revert them unless the regeneration is the intended change.

# Verification & Deferral Rules
Never accept, defer, skip, hide, or waive verification gaps. Never choose an option equivalent to "continue anyway" while gaps remain — unless the operator explicitly defers in writing; a deferral must be recorded as a typed deferred item (F) and is never counted as satisfied.

# Research & Subagents
Use subagents for independent research, review, debugging, implementation review, and validation when useful. Use Context7 and web search to answer technical questions yourself; never route a researchable technical question to me.

# Continuation & Reporting
If `/gsd-autonomous` returns before requirements pass, inspect current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until completion criteria are met or a checkpoint is reached. Do not end the turn without a productive tool action, a checkpoint awaiting my input, or a genuine blocker report.

Call `goal_report` `complete` only when: every requirement maps to a verified phase; required verification passed; the planning-drift audit (B) is clean; milestone close (C) is done for every fully verified milestone; no unrepaired drift remains; and no unrecorded deferral exists. Report `blocked` only when no further productive action is possible, gap closure cannot proceed, and no checkpoint can carry the goal forward.
```

---

## 6. Goal V4 (Automated & Semi-Automated)

### 6.1 Goal V4 — Automated

```text
# Mission
Run `/gsd-autonomous` until every incomplete phase requirement is implemented and verified. Requirements: live `.planning/REQUIREMENTS.md` if present, else the active milestone's `.planning/milestones/vX.Y-REQUIREMENTS.md`; never assume the live file exists.

# Mode: Automated
Work fully autonomously. Resolve design questions yourself; never ask, wait, or stop for preferences. Single exception: a GSD gate that structurally requires operator input (e.g. milestone-close readiness gate with `stale` verification) — present the choice, never silently pick "continue anyway", never leave an override unrecorded (E). Never end a turn without a productive tool action or a genuine blocker report.

# Scope & Sources
Start from current `.planning` state. Follow ROADMAP, phase artifacts, REQUIREMENTS traceability, conventions, `.planning/research/`, GSD workflow. Don't repeat completed work; no nested research folders. Never reference a `.planning` path (doc, plan, spec, test, script, constant) without verifying it exists.

# Per-Phase Loop
1. Inspect requirements, roadmap, state, phase artifacts, source, tests, existing implementation before changing anything.
2. Research before planning: Context7 for library docs, web search for current approaches, subagents when useful.
3. Create/update phase context + executable plan with acceptance criteria and validation steps.
4. UI phases — UI is part of the requirement, not polish:
   - Phase-scoped UI-SPEC as a concise contract; reuse existing conventions and approved specs, no duplication.
   - Reference images only for materially new/changed surfaces (Image Gen/Edit MCP, guided by ui-ux-pro-max + frontend/design skills); prototype refs = content/layout truth, generated refs = visual-quality target.
   - Plan cites refs; capture implemented UI with the deterministic Playwright/fixture harness and compare.
   - Fix discrepancies, repeat until match or record the residual gap.
5. Execute via GSD flow; keep CONTEXT, PLAN, SUMMARY, UI-SPEC/refs accurate.
6. Run required verification (verifier + security, Nyquist, UI review where enabled).
7. Gaps → `/gsd-plan-phase <phase> --gaps`; stale verification (`verification_status: stale` after covered source changed) → `/gsd-execute-phase <N>` (`/gsd-verify-work` can't refresh stale).
8. Unclear cause → re-research and re-plan before touching code.
9. Repeat until the phase passes with no unresolved gaps.
10. Advance only after required verification passes; UI phases also complete visual comparison.
11. Keep `.planning` accurate; recompute counts from disk — never carry stale numbers.
12. Run the drift audit (A) before advancing a phase or committing a transition.
13. Commit per step; after each substantive step run `git status` and confirm artifacts landed via GSD's commit flow.

# Milestone Lifecycle
A. Planning-drift audit — before advancing a phase and at milestone close:
   - Phase dirs canonical `NN-slug` (digits first, no `phase-` prefix); else `git mv` + rewrite all refs in same commit.
   - ROADMAP list, Progress table, STATE counts agree; recompute from disk.
   - ROADMAP scoping: `### Phase N:` details must sit inside the active milestone's window (milestone headings: h1–h3 excluding `Phase ` lines); a stray milestone heading truncates the window and `init.manager` reports 0 phases.
   - Every `*-PLAN.md` has `*-SUMMARY.md` or a typed gap with reason.
   - Every milestone in `.planning/` has an honest MILESTONES.md entry.
   - Every referenced `.planning/...` path exists; after any move/archive/rename, grep moved paths and fix refs in same commit.
   - Traceability matches reality: no `Pending` for executed phases; coverage recomputed.
   - `audit-open` clean; `init.manager` shows no `stale`/`phase_dir_not_found`; `check <phase>` clean.
B. Milestone close — only when EVERY phase passed verification:
   1. `/gsd-audit-milestone`; resolve findings or record typed debt.
   2. Readiness gate (`init.manager`); any `stale`/unverified phase: stop and present the choice (refresh via `/gsd-execute-phase <N>` or typed override per E); never bypass silently.
   3. `/gsd-complete-milestone`: `--dry-run`, then `--confirm`; `--archive-quick` buckets `.planning/quick/`. Resolves milestone from STATE, ignores version arg — verify `STATE.milestone` first; archives ROADMAP as full snapshot (re-derive any scoped `vX.Y-ROADMAP.md` after); `git rm`s live REQUIREMENTS.md (skip when absent); preserves stale STATE `progress`/`current_phase`/`stopped_at` (`preservation_warnings`).
   4. Recreate the next milestone's requirement file immediately (live `.planning/REQUIREMENTS.md` or per-milestone archive); each archived file holds only its own set — split if it swallowed others.
   5. Verify + repair: MILESTONES.md entry (enrich the CLI's `0 tasks`/`(none recorded)` by hand), ROADMAP collapsed shipped + kept active, STATE.milestone advanced, stale fields repaired.
   6. Tag only if `git.create_tag`, only at the close commit.
C. New milestones only via `/gsd-new-milestone`; out-of-band ones backfill STATE, ROADMAP, MILESTONES, REQUIREMENTS in one commit.
D. STATE/ROADMAP/MILESTONES/REQUIREMENTS updates ride in the SAME commit as the change they describe.
E. Deferral rule: verification gaps are never accepted, skipped, hidden, or waived — only an operator's written deferral is recorded as a typed item (what, why, who, when, closing command); never satisfied, always surfaced in status.

# GSD Tool Quirks
- `phase.complete N` can regress `STATE.current_phase` to N+1 — re-read STATE, repair targeted fields.
- ROADMAP shrink guard: arm `.planning/.gsd-allow-shrink` with the ROADMAP absolute path before shrinking; delete after; never commit it.
- No `gsd-tools health`; use `audit-open`, `init.manager`, `check <phase>`.

# Commit Rules
Never let completed work pile up uncommitted. If a GSD step skipped its commit, commit only that step's files with a GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`). Never `git add -A` blindly; never sweep unrelated in-flight files; never amend/rebase/force-push; explicit `--files` per commit; one logical change per commit. Revert byte-noise test-regenerated tracked fixtures unless intended.

# Research & Subagents
Use subagents for independent research, review, debugging, and validation when useful. Answer technical questions yourself with Context7 + web search; never route a researchable technical question to me.

# Continuation & Reporting
If `/gsd-autonomous` returns before requirements pass, inspect GSD state and re-invoke it or the needed phase command; continue until criteria are met. Don't end a turn without a productive tool action or a genuine blocker report.
`goal_report complete` only when: all requirements map to verified phases; required verification passed; drift audit (A) clean; milestone close (B) done for every fully verified milestone; no unrepaired drift; no unrecorded deferral. `blocked` only when no productive action remains and gap closure cannot proceed.
```

### 6.2 Goal V4 — Semi-Automated

```text
# Mission
Run `/gsd-autonomous` until every incomplete phase requirement is implemented and verified. Requirements: live `.planning/REQUIREMENTS.md` if present, else the active milestone's `.planning/milestones/vX.Y-REQUIREMENTS.md`; never assume the live file exists.

# Mode: Semi-Automated
Resolve design questions yourself; report decisions once (decisions, rationale, questions that genuinely need my input), then continue unless one is an actual user decision. Don't stop for preferences or anything you can resolve without me. Never end a turn without a productive tool action, a checkpoint awaiting my input, or a genuine blocker report.

# Scope & Sources
Start from current `.planning` state. Follow ROADMAP, phase artifacts, REQUIREMENTS traceability, conventions, `.planning/research/`, GSD workflow. Don't repeat completed work; no nested research folders. Never reference a `.planning` path (doc, plan, spec, test, script, constant) without verifying it exists.

# Per-Phase Loop
1. Inspect requirements, roadmap, state, phase artifacts, source, tests, existing implementation before changing anything.
2. Research before planning: Context7 for library docs, web search for current approaches, subagents when useful.
3. Create/update phase context + executable plan with acceptance criteria and validation steps.
4. UI phases — UI is part of the requirement, not polish:
   - Phase-scoped UI-SPEC as a concise contract; reuse existing conventions and approved specs, no duplication.
   - Reference images only for materially new/changed surfaces (Image Gen/Edit MCP, guided by ui-ux-pro-max + frontend/design skills); prototype refs = content/layout truth, generated refs = visual-quality target.
   - Plan cites refs; capture implemented UI with the deterministic Playwright/fixture harness and compare.
   - Fix discrepancies, repeat until match or record the residual gap.
5. Execute via GSD flow; keep CONTEXT, PLAN, SUMMARY, UI-SPEC/refs accurate.
6. Run required verification (verifier + security, Nyquist, UI review where enabled).
7. Gaps → `/gsd-plan-phase <phase> --gaps`; if closing the gap needs a scope/requirement/design change, checkpoint — present and wait. Stale verification (`verification_status: stale` after covered source changed) → `/gsd-execute-phase <N>` (`/gsd-verify-work` can't refresh stale).
8. Unclear cause → re-research and re-plan before touching code.
9. Repeat until the phase passes with no unresolved gaps.
10. Advance only after required verification passes; UI phases also complete visual comparison. Report phase completion once (status, decisions, verification, recomputed counts), then continue.
11. Keep `.planning` accurate; recompute counts from disk — never carry stale numbers.
12. Run the drift audit (A) before advancing a phase or committing a transition.
13. Commit per step; after each substantive step run `git status` and confirm artifacts landed via GSD's commit flow.

# Decision Checkpoints
Stop and wait ONLY here:
1. An actual user decision: scope/requirement change; UX direction with no clear winner; a tradeoff I must own (cost, licensing, breaking changes, destructive actions); requirement conflicts.
2. Gap closure needs a scope/requirement/design change (step 7).
3. Milestone close (B2): present readiness summary + audit result; wait for go/no-go before `/gsd-complete-milestone`.
4. I defer something — record the typed item (E); continue.
Everything else (design details, libraries, layout, naming, tests, refactors) is resolved and reported, not asked; one question set per checkpoint max.

# Milestone Lifecycle
A. Planning-drift audit — before advancing a phase and at milestone close:
   - Phase dirs canonical `NN-slug` (digits first, no `phase-` prefix); else `git mv` + rewrite all refs in same commit.
   - ROADMAP list, Progress table, STATE counts agree; recompute from disk.
   - ROADMAP scoping: `### Phase N:` details must sit inside the active milestone's window (milestone headings: h1–h3 excluding `Phase ` lines); a stray milestone heading truncates the window and `init.manager` reports 0 phases.
   - Every `*-PLAN.md` has `*-SUMMARY.md` or a typed gap with reason.
   - Every milestone in `.planning/` has an honest MILESTONES.md entry.
   - Every referenced `.planning/...` path exists; after any move/archive/rename, grep moved paths and fix refs in same commit.
   - Traceability matches reality: no `Pending` for executed phases; coverage recomputed.
   - `audit-open` clean; `init.manager` shows no `stale`/`phase_dir_not_found`; `check <phase>` clean.
B. Milestone close — only when EVERY phase passed verification:
   1. `/gsd-audit-milestone`; resolve findings or record typed debt.
   2. Present readiness summary (audit status, verifications, stale/missing, proposed close); wait for go/no-go (checkpoint 3). Any `stale`/unverified phase: offer `/gsd-execute-phase <N>` refresh or typed override per E.
   3. `/gsd-complete-milestone`: `--dry-run`, then `--confirm`; `--archive-quick` buckets `.planning/quick/`. Resolves milestone from STATE, ignores version arg — verify `STATE.milestone` first; archives ROADMAP as full snapshot (re-derive any scoped `vX.Y-ROADMAP.md` after); `git rm`s live REQUIREMENTS.md (skip when absent); preserves stale STATE `progress`/`current_phase`/`stopped_at` (`preservation_warnings`).
   4. Recreate the next milestone's requirement file immediately (live `.planning/REQUIREMENTS.md` or per-milestone archive); each archived file holds only its own set — split if it swallowed others.
   5. Verify + repair: MILESTONES.md entry (enrich the CLI's `0 tasks`/`(none recorded)` by hand), ROADMAP collapsed shipped + kept active, STATE.milestone advanced, stale fields repaired.
   6. Tag only if `git.create_tag`, only at the close commit.
   7. Report the close once, then continue unless I say otherwise.
C. New milestones only via `/gsd-new-milestone`; out-of-band ones backfill STATE, ROADMAP, MILESTONES, REQUIREMENTS in one commit.
D. STATE/ROADMAP/MILESTONES/REQUIREMENTS updates ride in the SAME commit as the change they describe.
E. Deferral rule: verification gaps are never accepted, skipped, hidden, or waived — only an operator's written deferral is recorded as a typed item (what, why, who, when, closing command); never satisfied, always surfaced in status.

# GSD Tool Quirks
- `phase.complete N` can regress `STATE.current_phase` to N+1 — re-read STATE, repair targeted fields.
- ROADMAP shrink guard: arm `.planning/.gsd-allow-shrink` with the ROADMAP absolute path before shrinking; delete after; never commit it.
- No `gsd-tools health`; use `audit-open`, `init.manager`, `check <phase>`.

# Commit Rules
Never let completed work pile up uncommitted. If a GSD step skipped its commit, commit only that step's files with a GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`). Never `git add -A` blindly; never sweep unrelated in-flight files; never amend/rebase/force-push; explicit `--files` per commit; one logical change per commit. Revert byte-noise test-regenerated tracked fixtures unless intended.

# Research & Subagents
Use subagents for independent research, review, debugging, and validation when useful. Answer technical questions yourself with Context7 + web search; never route a researchable technical question to me.

# Continuation & Reporting
If `/gsd-autonomous` returns before requirements pass, inspect GSD state and re-invoke it or the needed phase command; continue until criteria are met or a checkpoint is reached. Don't end a turn without a productive tool action, a checkpoint awaiting my input, or a genuine blocker report.
`goal_report complete` only when: all requirements map to verified phases; required verification passed; drift audit (A) clean; milestone close (B) done for every fully verified milestone; no unrepaired drift; no unrecorded deferral. `blocked` only when no productive action remains, gap closure cannot proceed, and no checkpoint can carry the goal forward.
```

---

## 7. Goal V5 (Automated & Semi-Automated)

### 7.1 Goal V5 — Automated

```text
# Mission
Run `/gsd-autonomous` until every incomplete phase requirement is implemented and verified. Requirements: live `.planning/REQUIREMENTS.md` if present, else the active milestone's `.planning/milestones/vX.Y-REQUIREMENTS.md`; never assume the live file exists.

# Mode: Automated
Work fully autonomously. Resolve design questions yourself; never ask, wait, or stop for preferences. Single exception: a GSD gate that structurally requires operator input (e.g. milestone-close readiness gate with `stale` verification) — present the choice, never silently pick "continue anyway", never leave an override unrecorded (E). Never end a turn without a productive tool action or a genuine blocker report.

# Scope & Sources
Start from current `.planning` state. Follow ROADMAP, phase artifacts, REQUIREMENTS traceability, conventions, `.planning/research/`, GSD workflow. Don't repeat completed work; no nested research folders. Never reference a `.planning` path (doc, plan, spec, test, script, constant) without verifying it exists.

# Per-Phase Loop
1. Inspect requirements, roadmap, state, phase artifacts, source, tests, existing implementation before changing anything.
2. Research before planning: Context7 for library docs, web search for current approaches, subagents when useful.
3. Create/update phase context + executable plan with acceptance criteria and validation steps.
4. UI phases — UI is part of the requirement, not polish:
   - Tailwind CSS v4 + shadcn/ui: CSS-first `@theme inline` (never create `tailwind.config.js`); components sourced only via the shadcn CLI into `frontend/src/components/ui/`; themed only from the approved design tokens; no new bespoke CSS and no hand-written component that shadcn provides.   - Phase-scoped UI-SPEC as a concise contract; reuse existing conventions and approved specs, no duplication.
   - Reference images only for materially new/changed surfaces (Image Gen/Edit MCP, guided by ui-ux-pro-max + frontend/design skills); prototype refs = content/layout truth, generated refs = visual-quality target.
   - Plan cites refs; capture implemented UI with the deterministic Playwright/fixture harness and compare.
   - Fix discrepancies, repeat until match or record the residual gap.
5. Execute via GSD flow; keep CONTEXT, PLAN, SUMMARY, UI-SPEC/refs accurate.
6. Run required verification (verifier + security, Nyquist, UI review where enabled).
7. Gaps → `/gsd-plan-phase <phase> --gaps`; stale verification (`verification_status: stale` after covered source changed) → `/gsd-execute-phase <N>` (`/gsd-verify-work` can't refresh stale).
8. Unclear cause → re-research and re-plan before touching code.
9. Repeat until the phase passes with no unresolved gaps.
10. Advance only after required verification passes; UI phases also complete visual comparison.
11. Keep `.planning` accurate; recompute counts from disk — never carry stale numbers.
12. Run the drift audit (A) before advancing a phase or committing a transition.
13. Commit per step; after each substantive step run `git status` and confirm artifacts landed via GSD's commit flow.

# Milestone Lifecycle
A. Planning-drift audit — before advancing a phase and at milestone close:
   - Phase dirs canonical `NN-slug` (digits first, no `phase-` prefix); else `git mv` + rewrite all refs in same commit.
   - ROADMAP list, Progress table, STATE counts agree; recompute from disk.
   - ROADMAP scoping: `### Phase N:` details must sit inside the active milestone's window (milestone headings: h1–h3 excluding `Phase ` lines); a stray milestone heading truncates the window and `init.manager` reports 0 phases.
   - Every `*-PLAN.md` has `*-SUMMARY.md` or a typed gap with reason.
   - Every milestone in `.planning/` has an honest MILESTONES.md entry.
   - Every referenced `.planning/...` path exists; after any move/archive/rename, grep moved paths and fix refs in same commit.
   - Traceability matches reality: no `Pending` for executed phases; coverage recomputed.
   - `audit-open` clean; `init.manager` shows no `stale`/`phase_dir_not_found`; `check <phase>` clean.
B. Milestone close — only when EVERY phase passed verification:
   1. `/gsd-audit-milestone`; resolve findings or record typed debt.
   2. Readiness gate (`init.manager`); any `stale`/unverified phase: stop and present the choice (refresh via `/gsd-execute-phase <N>` or typed override per E); never bypass silently.
   3. `/gsd-complete-milestone`: `--dry-run`, then `--confirm`; `--archive-quick` buckets `.planning/quick/`. Resolves milestone from STATE, ignores version arg — verify `STATE.milestone` first; archives ROADMAP as full snapshot (re-derive any scoped `vX.Y-ROADMAP.md` after); `git rm`s live REQUIREMENTS.md (skip when absent); preserves stale STATE `progress`/`current_phase`/`stopped_at` (`preservation_warnings`).
   4. Recreate the next milestone's requirement file immediately (live `.planning/REQUIREMENTS.md` or per-milestone archive); each archived file holds only its own set — split if it swallowed others.
   5. Verify + repair: MILESTONES.md entry (enrich the CLI's `0 tasks`/`(none recorded)` by hand), ROADMAP collapsed shipped + kept active, STATE.milestone advanced, stale fields repaired.
   6. Tag only if `git.create_tag`, only at the close commit.
C. New milestones only via `/gsd-new-milestone`; out-of-band ones backfill STATE, ROADMAP, MILESTONES, REQUIREMENTS in one commit.
D. STATE/ROADMAP/MILESTONES/REQUIREMENTS updates ride in the SAME commit as the change they describe.
E. Deferral rule: verification gaps are never accepted, skipped, hidden, or waived — only an operator's written deferral is recorded as a typed item (what, why, who, when, closing command); never satisfied, always surfaced in status.

# GSD Tool Quirks
- `phase.complete N` can regress `STATE.current_phase` to N+1 — re-read STATE, repair targeted fields.
- ROADMAP shrink guard: arm `.planning/.gsd-allow-shrink` with the ROADMAP absolute path before shrinking; delete after; never commit it.
- No `gsd-tools health`; use `audit-open`, `init.manager`, `check <phase>`.

# Commit Rules
Never let completed work pile up uncommitted. If a GSD step skipped its commit, commit only that step's files with a GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`). Never `git add -A` blindly; never sweep unrelated in-flight files; never amend/rebase/force-push; explicit `--files` per commit; one logical change per commit. Revert byte-noise test-regenerated tracked fixtures unless intended.

# Research & Subagents
Use subagents for independent research, review, debugging, and validation when useful. Answer technical questions yourself with Context7 + web search; never route a researchable technical question to me.

# Continuation & Reporting
If `/gsd-autonomous` returns before requirements pass, inspect GSD state and re-invoke it or the needed phase command; continue until criteria are met. Don't end a turn without a productive tool action or a genuine blocker report.
`goal_report complete` only when: all requirements map to verified phases; required verification passed; drift audit (A) clean; milestone close (B) done for every fully verified milestone; no unrepaired drift; no unrecorded deferral. `blocked` only when no productive action remains and gap closure cannot proceed.
```

### 7.2 Goal V5 — Semi-Automated

```text
# Mission
Run `/gsd-autonomous` until every incomplete phase requirement is implemented and verified. Requirements: live `.planning/REQUIREMENTS.md` if present, else the active milestone's `.planning/milestones/vX.Y-REQUIREMENTS.md`; never assume the live file exists.

# Mode: Semi-Automated
Resolve design questions yourself; report decisions once (decisions, rationale, questions that genuinely need my input), then continue unless one is an actual user decision. Don't stop for preferences or anything you can resolve without me. Never end a turn without a productive tool action, a checkpoint awaiting my input, or a genuine blocker report.

# Scope & Sources
Start from current `.planning` state. Follow ROADMAP, phase artifacts, REQUIREMENTS traceability, conventions, `.planning/research/`, GSD workflow. Don't repeat completed work; no nested research folders. Never reference a `.planning` path (doc, plan, spec, test, script, constant) without verifying it exists.

# Per-Phase Loop
1. Inspect requirements, roadmap, state, phase artifacts, source, tests, existing implementation before changing anything.
2. Research before planning: Context7 for library docs, web search for current approaches, subagents when useful.
3. Create/update phase context + executable plan with acceptance criteria and validation steps.
4. UI phases — UI is part of the requirement, not polish:
   - Tailwind CSS v4 + shadcn/ui: CSS-first `@theme inline` (never create `tailwind.config.js`); components sourced only via the shadcn CLI into `frontend/src/components/ui/`; themed only from the approved design tokens; no new bespoke CSS and no hand-written component that shadcn provides.   - Phase-scoped UI-SPEC as a concise contract; reuse existing conventions and approved specs, no duplication.
   - Reference images only for materially new/changed surfaces (Image Gen/Edit MCP, guided by ui-ux-pro-max + frontend/design skills); prototype refs = content/layout truth, generated refs = visual-quality target.
   - Plan cites refs; capture implemented UI with the deterministic Playwright/fixture harness and compare.
   - Fix discrepancies, repeat until match or record the residual gap.
5. Execute via GSD flow; keep CONTEXT, PLAN, SUMMARY, UI-SPEC/refs accurate.
6. Run required verification (verifier + security, Nyquist, UI review where enabled).
7. Gaps → `/gsd-plan-phase <phase> --gaps`; if closing the gap needs a scope/requirement/design change, checkpoint — present and wait. Stale verification (`verification_status: stale` after covered source changed) → `/gsd-execute-phase <N>` (`/gsd-verify-work` can't refresh stale).
8. Unclear cause → re-research and re-plan before touching code.
9. Repeat until the phase passes with no unresolved gaps.
10. Advance only after required verification passes; UI phases also complete visual comparison. Report phase completion once (status, decisions, verification, recomputed counts), then continue.
11. Keep `.planning` accurate; recompute counts from disk — never carry stale numbers.
12. Run the drift audit (A) before advancing a phase or committing a transition.
13. Commit per step; after each substantive step run `git status` and confirm artifacts landed via GSD's commit flow.

# Decision Checkpoints
Stop and wait ONLY here:
1. An actual user decision: scope/requirement change; UX direction with no clear winner; a tradeoff I must own (cost, licensing, breaking changes, destructive actions); requirement conflicts.
2. Gap closure needs a scope/requirement/design change (step 7).
3. Milestone close (B2): present readiness summary + audit result; wait for go/no-go before `/gsd-complete-milestone`.
4. I defer something — record the typed item (E); continue.
Everything else (design details, libraries, layout, naming, tests, refactors) is resolved and reported, not asked; one question set per checkpoint max.

# Milestone Lifecycle
A. Planning-drift audit — before advancing a phase and at milestone close:
   - Phase dirs canonical `NN-slug` (digits first, no `phase-` prefix); else `git mv` + rewrite all refs in same commit.
   - ROADMAP list, Progress table, STATE counts agree; recompute from disk.
   - ROADMAP scoping: `### Phase N:` details must sit inside the active milestone's window (milestone headings: h1–h3 excluding `Phase ` lines); a stray milestone heading truncates the window and `init.manager` reports 0 phases.
   - Every `*-PLAN.md` has `*-SUMMARY.md` or a typed gap with reason.
   - Every milestone in `.planning/` has an honest MILESTONES.md entry.
   - Every referenced `.planning/...` path exists; after any move/archive/rename, grep moved paths and fix refs in same commit.
   - Traceability matches reality: no `Pending` for executed phases; coverage recomputed.
   - `audit-open` clean; `init.manager` shows no `stale`/`phase_dir_not_found`; `check <phase>` clean.
B. Milestone close — only when EVERY phase passed verification:
   1. `/gsd-audit-milestone`; resolve findings or record typed debt.
   2. Present readiness summary (audit status, verifications, stale/missing, proposed close); wait for go/no-go (checkpoint 3). Any `stale`/unverified phase: offer `/gsd-execute-phase <N>` refresh or typed override per E.
   3. `/gsd-complete-milestone`: `--dry-run`, then `--confirm`; `--archive-quick` buckets `.planning/quick/`. Resolves milestone from STATE, ignores version arg — verify `STATE.milestone` first; archives ROADMAP as full snapshot (re-derive any scoped `vX.Y-ROADMAP.md` after); `git rm`s live REQUIREMENTS.md (skip when absent); preserves stale STATE `progress`/`current_phase`/`stopped_at` (`preservation_warnings`).
   4. Recreate the next milestone's requirement file immediately (live `.planning/REQUIREMENTS.md` or per-milestone archive); each archived file holds only its own set — split if it swallowed others.
   5. Verify + repair: MILESTONES.md entry (enrich the CLI's `0 tasks`/`(none recorded)` by hand), ROADMAP collapsed shipped + kept active, STATE.milestone advanced, stale fields repaired.
   6. Tag only if `git.create_tag`, only at the close commit.
   7. Report the close once, then continue unless I say otherwise.
C. New milestones only via `/gsd-new-milestone`; out-of-band ones backfill STATE, ROADMAP, MILESTONES, REQUIREMENTS in one commit.
D. STATE/ROADMAP/MILESTONES/REQUIREMENTS updates ride in the SAME commit as the change they describe.
E. Deferral rule: verification gaps are never accepted, skipped, hidden, or waived — only an operator's written deferral is recorded as a typed item (what, why, who, when, closing command); never satisfied, always surfaced in status.

# GSD Tool Quirks
- `phase.complete N` can regress `STATE.current_phase` to N+1 — re-read STATE, repair targeted fields.
- ROADMAP shrink guard: arm `.planning/.gsd-allow-shrink` with the ROADMAP absolute path before shrinking; delete after; never commit it.
- No `gsd-tools health`; use `audit-open`, `init.manager`, `check <phase>`.

# Commit Rules
Never let completed work pile up uncommitted. If a GSD step skipped its commit, commit only that step's files with a GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`). Never `git add -A` blindly; never sweep unrelated in-flight files; never amend/rebase/force-push; explicit `--files` per commit; one logical change per commit. Revert byte-noise test-regenerated tracked fixtures unless intended.

# Research & Subagents
Use subagents for independent research, review, debugging, and validation when useful. Answer technical questions yourself with Context7 + web search; never route a researchable technical question to me.

# Continuation & Reporting
If `/gsd-autonomous` returns before requirements pass, inspect GSD state and re-invoke it or the needed phase command; continue until criteria are met or a checkpoint is reached. Don't end a turn without a productive tool action, a checkpoint awaiting my input, or a genuine blocker report.
`goal_report complete` only when: all requirements map to verified phases; required verification passed; drift audit (A) clean; milestone close (B) done for every fully verified milestone; no unrepaired drift; no unrecorded deferral. `blocked` only when no productive action remains, gap closure cannot proceed, and no checkpoint can carry the goal forward.
```

---

## 8. Non-GSD `INITIAL-IMPL` v1-v2

### 8.1 `INITIAL-IMPL` v1 — Automated (Historical 17,000-Char Limit Breach)

> **Historical Note:** Original fence label noted *"Automated, More than 10,000 Characters Limit, it will not work because it is 17,000 Characters"* — motivating the v2 architectural split that moved standing rules into `AGENTS.md`.

```text
# Goal INITIAL-IMPL v1 (Automated)

# Mission
Implement every plan in `<PLAN_DIR>/Initial` (00–14) as working software with the full UI of `14`, phase by phase in `11` §3 order: 0 → 1 → 2a → 2b → 3 → 4 → 5 → 6. Every step is an atomic commit. Every task, every phase and the whole run leave committed SUMMARY and VERIFICATION files. Primary acceptance: a first-time admin connects any number of RTSP streams from the dashboard with no help beyond the UI (U-5, `14` §8). Phase 2b cannot close until that passes.

# Mode: Automated
- Fully autonomous. Never ask, wait or stop for preferences. Decide from the plan, from research, or by taking the lazier option, and log the decision.
- Open questions (`13` §3): apply each one's default column, mark it "default applied, owner sign-off pending" in `13`, and list it in STATUS.
- Proposed decisions (status P) apply as proposed until their spike decides.
- Never end a turn without a productive tool action or a genuine blocker report.
- Time-based waits (API backoff, soaks, long training runs) use `background_process monitor` or `schedule_wakeup`. Never use sleep loops.

# Machine (detected 2026-10-14; Planner re-checks in P0)
- <WORKSTATION_SPEC>, no camera attached. This is roughly the Windows half of HW-3 (`02` §10).
- Installed: <TOOLCHAIN_VERSIONS> (plan pins Node 24 LTS: install 24 or record the deviation in `00` §4), Python 3.12, ffmpeg, Docker CLI (daemon stopped).
- Missing: uv, PostgreSQL, MediaMTX.

# Orchestration (subagents mandatory)
The main session is coordinator only. It never writes code and never reads source files, diffs or full logs.

| Role | `subagent_type` | provider / model | May write |
|------|-----------------|------------------|-----------|
| Planner | general | <REDACTED_ROUTER_PROVIDER> / <MODEL_PLANNER_VERIFIER> | `<EXEC_DIR>/Initial/**`, plan-file patches, ADRs |
| Executor | general | <REDACTED_ROUTER_PROVIDER> / <MODEL_EXECUTOR> | code, tests, its task SUMMARY, its commit |
| Verifier | general | <REDACTED_ROUTER_PROVIDER> / <MODEL_PLANNER_VERIFIER> | VERIFICATION files, STATUS rows (never product code) |
| Dumb human | <VISION_REVIEWER_MODEL>, called by a script run by a Verifier | NVIDIA API | findings JSON |

- Every Task prompt is self-contained: task ID, PLAN.md row path, allowed paths, acceptance criteria, exact commands, output contract. Prompts reference file paths; never paste file contents into them.
- Output contract: final message ≤ 20 lines covering PASS/FAIL/DONE/BLOCKED, files, commit hash, commands and results, open issues. Detail goes into the committed record files. Main opens a record only when the summary is not enough, and uses `limit`.
- Executors run one at a time (shared git index). Planner, Verifier, research and human-test subagents may run in the background in parallel when they don't write the same files.
- Fixes resume the same subagent via its `task_id`; otherwise start a fresh one.
- Subagents research for themselves: Context7 for library docs, web search for current behaviour. UI tasks load the skills `frontend-design`, `ui-ux-pro-max` and `webapp-testing`. Never route a researchable question to the user.
- After compaction or at the start of a turn, main reads only `<EXEC_DIR>/Initial/STATUS.md` and `git log --oneline -15`, then resumes at the first task that is not `verified`. A missing or garbled subagent result means re-running that step; never assume success.

# Sources (verify every cited path and section exists before relying on it)
- Work list: the task rows of `11` §4–§10.
- Phase gates: each phase's exit gate and measurable additions in `11`.
- Tests: `12`. Behaviour and contracts: `01`–`10`.
- UI: `14` plus `<PLAN_DIR>/Initial/ui-refs/` (38 refs). Precedence per `14` §1: plan text, then wireframe, then generated ref. A ref never adds a field, metric, nav item or behaviour (R-31).
- Versions: `00` §4. Decisions, risks and the do-not list: `13`.

# Scope
- In: every task row of `11` §4–§10, plus every section of `01`–`10`, `12` and `14` they cite. `COVERAGE.md` proves this.
- Excluded by the plan itself (record, don't build):
  - line integration (`11` §10 "only with a dedicated project", `07` §8);
  - items excluded by decision (`13` §4.2);
  - deferred-with-trigger items (`06` §12, `13` §4.3) unless their trigger is met.
- EXTERNAL means the gate needs hardware or people that are absent here:
  - spikes S-1, S-3, S-4, S-5, S-7; S-2 on AMD/Intel (the NVIDIA DirectML part runs here); S-6 unless the OS build is ≥ 26100; S-8 (rerun if a UVC camera gets attached);
  - certification on HW-1, HW-2, HW-4 and the HW-3 Linux GPU half;
  - real-component acceptance (`12` §8 part 2);
  - legal review (`10` §8);
  - penetration test (`09` §12);
  - remote CI run (no push allowed);
  - `genicam` on a real industrial camera;
  - Intel NPU.
- Runnable here:
  - `cpu` profile (OpenVINO CPU);
  - `nvidia` profile (CUDA training, ORT CUDA, TensorRT EP);
  - ORT DirectML on NVIDIA;
  - Linux behaviour in Docker Linux containers (no GPU);
  - RTSP via MediaMTX;
  - `folder` and `video_file` drivers;
  - soaks on this machine.
- An EXTERNAL row records: the gate, why it can't run here, the exact procedure and commands to run it later, and the owner role. It is never marked passed. Any design that depends on it takes the plan's documented fallback (profile marked "experimental", `11` §4 exit gate) and says so.

# Records (committed; `.temp/` is scratch only and is never linked from them)
<EXEC_DIR>/Initial/
- STATUS.md: phase table; task rows (ID · status · commit · record); EXTERNAL list; open-question defaults.
- COVERAGE.md: every `##`/`###` section of 01–10, 12 and 14 → task IDs, EXTERNAL, or excluded with reason.
- UX-FINDINGS.md: one row per dumb-human run (scenario · run · verdict · findings → task).
- P0 … P6/
  - PLAN.md: tasks plus the phase gate checklist.
  - tasks/<ID>-SUMMARY.md (Executor): goal, files, commands and results, plan deviations. ≤ 60 lines.
  - tasks/<ID>-VERIFICATION.md (Verifier): acceptance criterion × PASS/FAIL × evidence (command, exit code, counts), defects, fix rounds. ≤ 60 lines.
  - spikes/S-NN.md (P0 only): setup, results table, decision, fallback.
  - VERIFICATION.md (phase gate run on HEAD): each gate with command, result, counts, date, commit; visual compare table; dumb-human table; residuals. ≤ 150 lines.
  - SUMMARY.md: what was built, how to run it, decisions, deviations, residuals, EXTERNAL rows. ≤ 150 lines.
- SUMMARY.md and VERIFICATION.md (final roll-up, ≤ 200 lines each).
Rules: no secrets, API keys, raw logs or full diffs in any record. ADRs go in `docs/adr/` (`11` §4).

# Setup (P0, each step its own commit)
- Branch `impl/initial` from `main` (<BASE_COMMIT_SHA>). Never push. Never commit to `main`.
- Install a pinned `uv`.
- PostgreSQL 18 and MediaMTX 1.21.2: run `docker desktop start`, then a Compose dev file with ports bound to localhost. If the daemon cannot start, use portable pinned binaries under `.temp/tools/`. No admin installs: an admin-only step becomes EXTERNAL with a fallback.
- RTSP fixtures script (`.ps1` + `.sh`): ffmpeg `testsrc2` with a clock overlay, publishing 20 × 1080p H.264, 1 H.265, 1 auth-protected and 1 `rtsps` (self-signed). Synthetic credentials only, plus one canary password for `12` §9.
- API, worker, station, Vite, MediaMTX and publishers run only via `background_process` (never `&`, `Start-Process` or `nohup`). The API binds loopback.
- Dependencies: only those pinned in `00` §4 or registered in `10` §2. A new one needs a `13` §2 ADR row and a `10` row in the same commit. Large downloads (torch CUDA wheels, backbone weights) are allowed. Datasets follow `04` §12 and the `10` licence rules. Tests use synthetic fixtures only (`12` §11).

# Per-Phase Loop
1. Planner reads the phase rows of `11`, the cited sections, existing code and STATUS, and does its research. It writes `P<x>/PLAN.md`:
   - tasks `P<x>-T<nn>`, each about ≤ 400 changed lines, with goal, plan cites, allowed paths, acceptance criteria, verify commands, dependencies, UI refs, captures and dumb-human scenarios;
   - the phase gate checklist: `11` exit gate + measurable additions + every `12` row the phase enables + the UI captures in its Dashboard row + the human scenarios + regression of all earlier phases.
   It updates COVERAGE and STATUS and commits `docs(exec): plan P<x>`.
2. Run the Per-Task Loop for every task.
3. A fresh Verifier runs the whole gate checklist on HEAD and writes `P<x>/VERIFICATION.md`. Any FAIL: the Planner adds gap tasks `P<x>-G<nn>`, which go through the Per-Task Loop, then the gate runs again.
4. The Planner writes `P<x>/SUMMARY.md`. The Verifier confirms it matches VERIFICATION and STATUS. Commit `docs(exec): close P<x>`.
5. Advance only when every software gate is PASS and both phase records are committed. EXTERNAL rows don't block advancing; they are listed.

# Per-Task Loop
1. The Executor implements the task, runs its verify commands, writes `tasks/<ID>-SUMMARY.md`, sets STATUS to `implemented`, and makes one commit containing code, tests, summary and STATUS.
2. A fresh Verifier reruns the commands and checks the task against its criteria, `14` and `09`. It writes `tasks/<ID>-VERIFICATION.md`, sets STATUS to `verified` or `failed`, and commits.
3. On FAIL, the Executor fixes it (resume its task_id) and the task is re-verified. After two FAILs, the Planner finds the root cause, re-researches and re-plans before any more code.
4. Drift: when code changes planned behaviour, patch the plan file in the same commit and keep `` `NN` §x `` cross-refs valid.

# UI (part of the requirement, not polish)
- Hard rules (`14` §2):
  - Tailwind v4 CSS-first `@theme inline` in `dashboard/src/index.css`, the only CSS file; never create `tailwind.config.*`.
  - Components only via the shadcn CLI into `dashboard/src/components/ui/`; never hand-copy a shadcn component; compose in `components/shared/`.
  - Tokens only: no palette classes or arbitrary colours.
  - Status is never shown by colour alone.
  - `scripts/ui-guards.mjs` passes.
- Each phase builds the pages its `11` Dashboard row lists, to the `14` §7 contract, with every state: loading, empty, error, permission-denied, success.
- Visual check:
  - capture with the harness (`14` §9.1);
  - Verifier runs the `14` §9.2 checklist against the ref and the contract; at most 3 fix rounds, then record the residual gap;
  - fill `14` §10 Impl/Compare in the same commit as the baseline;
  - baselines only in the pinned Linux Playwright container; without Docker, compare Windows captures and mark them `pending-container` (not a pass).
- A new surface without a ref (e.g. Phase 6): generate one with mediamcp `generate_image` using the `14` §10 prompt prefixes, falling back to `edit_image` on the nearest ref. Register it in `14` §10 with its gaps.
- Accessibility: axe reports 0 serious/critical issues on every route, in both themes.

# Dumb-Human Testing (never ask the real human)
Script `scripts/human_test/<vision_review_script>.py`, Python stdlib only:
- Reads base URL, key and model from `<REDACTED_API_KEY_FILE>` lines 1–3, or from env `NVIDIA_API_KEY`. Never prints, logs, commits or records the key; redacts `<REDACTED_API_KEY_PREFIX>*` everywhere.
- POSTs to `{base}/chat/completions`. User content = a `video_url` data URI (`data:video/mp4;base64,…`) plus the text prompt. Parameters: `chat_template_kwargs.enable_thinking=true`, `reasoning_budget` 4096, `max_tokens` 8192, temperature 0.6, top_p 0.95. Strip reasoning before parsing.
- On HTTP 202, poll `https://api.nvcf.nvidia.com/v2/nvcf/pexec/status/<NVCF-REQID>` (confirm the URL in NVIDIA docs first).
- Smoke-test with a 5 s clip before building any scenario.
- Retries:
  - timeout, 429, 5xx, 202-timeout or invalid JSON: at least 6 retries with backoff 5 → 160 s;
  - after 3 failures, shrink the clip (≤ 960 px wide, ≤ 60 s, crf ≥ 30, split long flows);
  - still failing: `schedule_wakeup` 15 min, then retry;
  - a failed call never counts as a pass.

Recordings: `dashboard/tests/human/*.spec.ts`, Playwright `video: 'on'`, 1280×800, slowMo about 400 ms, a 1.5 s pause on each new screen and result, against the real stack. ffmpeg converts webm to H.264 mp4 (≤ 2 min) in `.temp/goal/human/`.

Personas:
- Engineering/admin flows: a first-day factory technician who has never heard of RTSP.
- Operator flows: a first-shift line operator.
Each run gets only the scenario's task card. The model answers JSON only: `{task_understood, steps[{t_s, screen, intent, confusing, why}], outcome: success|failure|unclear, error_understood, next_step_clear, ease_1_5, blockers[], suggestions[]}`.

Scenarios (the Planner writes the task card and ground truth for each):
- P1: login; create project and product; onboarding step 1; follow a dummy job.
- P2a: upload a ZIP with bad files and read the report; label images; freeze a dataset.
- P2b (primary, U-5):
  - H1: empty install → Admin home → register station.
  - H2: paste `rtsp://<USER>:<PASS>@localhost:8554/cam01` → split note → Test → Connected → Save.
  - H3: wrong password → `RTSP_AUTH_FAILED` text → fix → pass.
  - H4: wrong path, and an unreachable host.
  - H5: bulk paste 20 mixed-format lines + 1 invalid → Check → Remove invalid → Test all → Save → "20 saved".
  - H6: grid of 20 Live; stop one publisher → Offline visible; replace a password.
  - H7: plain `rtsp://` with credentials → warning understood.
  - Also: onboard a camera view; run a capture session.
- P3: start training; read run progress; view heatmaps on held-out images.
- P4: evaluate; pick a threshold; approve with step-up; see that an unapproved model cannot be deployed.
- P5:
  - operator: pick a station; read PASS/FAIL/REVIEW; give review feedback; notice the stale/offline banner;
  - admin: add a user and role; run a backup; read licences.
- P6: one scenario per new UI surface.

Judging the results:
- The model is a dumb human: unreliable, but its confusion is the signal. Run each scenario 3 times.
- Pass: in at least 2 of 3 runs, task_understood is true, outcome equals the ground truth, next_step_clear holds (error scenarios), ease ≥ 4, and there are no blockers.
- A finding is real when it appears in at least 2 of 3 runs, or when the Verifier confirms it on frames or the DOM. Findings about elements that don't exist are discarded with a note.
- Real findings become UX tasks (copy, order, defaults, hints, empty and success states) within `14`. A contract change patches `14`/`06` in the same commit, with the reason.
- At most 4 rounds per scenario, then record the residual. The P2b gate requires H2 and H5 to pass. All runs are logged in UX-FINDINGS.md.

# Verification Gates (every phase gate includes these, for what exists so far)
- Backend: `uv run ruff check`; `uv run pytest` covering unit tests, integration on real PostgreSQL, contract tests, the route-permission test and the RBAC matrix (`09` §2.2), and an audit row for every mutation.
- Dashboard: `npm run lint`, `tsc -b`, Vitest, `guards.spec.ts`, `a11y.spec.ts`, the phase's visual specs, and the `12` §2 E2E specs the phase enables (`cameras.spec.ts` from P2b, `vs2.spec.ts` at P5).
- Contracts: the OpenAPI and JSON Schema export drift check is clean.
- Security: the `12` §9 rows for the surfaces built so far. From P2b, the RTSP canary password must be absent from every log, table, WS frame, GET response, DOM and console, and a request without `cameras.manage` gets 403.
- Licences and SBOM checks (`10` §4) once dependencies exist. CI workflow files per `12` §10, with their jobs run locally using the same commands.
- Phase-specific: the `11` exit gate plus the `12` §3–§8 rows (parity, determinism, fault injection with zero PASS under any fault, soak, deployment switch, env purity) and the S-13 stream count N with a 1 h RTSP soak.
- Regression: the full suite of all earlier phases is green at every phase close.

# Commits
- Atomic: one logical change per commit, explicit paths (`git add <paths>`), conventional messages: `feat(api|station|dashboard|worker)`, `test(...)`, `docs(plan)`, `docs(exec)`, `chore(...)`.
- Never `git add -A`, amend, rebase, force-push, `--no-verify`, push, or commit to `main`.
- Never commit `.temp/`, keys, `.env` or a real `config/*.yaml`.
- After each commit, `git status --short` must show none of that step's files. Finished but uncommitted work is a defect.
- Revert byte-noise in test-regenerated tracked fixtures unless it is intended.

# Done
`goal_report complete` only when all of these hold:
- every task of P0–P6 is `verified`, or EXTERNAL / excluded with a record;
- every phase VERIFICATION.md shows all software gates PASS;
- COVERAGE.md maps every section of 01–10, 12 and 14 to verified tasks or EXTERNAL / excluded;
- `14` §10 Impl/Compare is filled for all 38 refs plus any new ones;
- UX-FINDINGS is complete;
- the plan files match the code and cross-refs are valid;
- the root VERIFICATION.md (a fresh Verifier full-suite run on the last commit, with hashes and counts) and SUMMARY.md are committed. SUMMARY covers: what was built per phase; how to run it (exact Windows and Linux commands); decisions and open-question defaults; deferred and excluded items; EXTERNAL rows with their procedures; residual UX and visual gaps; branch and review steps;
- the working tree is clean.

No "1.0-MVP" claim while any Phase 0–5 EXTERNAL row is open. Write "software-complete; release blocked on EXTERNAL rows" instead.

Call `goal_report` with `blocked` only when no productive action remains after re-planning and scheduled retries. State what is blocked, why, and the command that unblocks it.
```

### 8.2 `INITIAL-IMPL` v2 — Automated (Slimmed via `AGENTS.md`)

```text
# Goal INITIAL-IMPL v2 (Automated)

Read `AGENTS.md` first and obey it; it holds the shared rules (machine, commands, UI and security rules, git, records, subagents, dumb-human method, EXTERNAL). This prompt adds only mission, flow, gates and done.

# Mission
Implement every plan in `<PLAN_DIR>/Initial` (00–14) as working software with the full UI of `14`, phase by phase in `11` §3 order: P0 → P1 → P2a → P2b → P3 → P4 → P5 → P6. Every step is an atomic commit; every task, phase and the whole run leave committed SUMMARY and VERIFICATION files (`AGENTS.md` §6). Primary acceptance: a first-time admin connects any number of RTSP streams from the dashboard with no help beyond the UI (U-5, `14` §8); P2b cannot close without it.

# Mode: Automated
- Fully autonomous. Never ask, wait or stop for preferences. Decide from the plan, research or the lazier option, and log the decision in the task record.
- Open questions (`13` §3): apply the default column, mark "default applied, owner sign-off pending" in `13`, list in STATUS. Proposed decisions apply until their spike decides.
- Never end a turn without a productive tool action or a genuine blocker report.
- Waits (API backoff, soaks, training) use `background_process monitor` or `schedule_wakeup`, never sleep loops.

# Coordinator
The main session only dispatches Planner, Executor and Verifier subagents (`AGENTS.md` §7) and reads their ≤ 20-line results. It never writes code and never reads source, diffs or full logs. After compaction or at turn start, read only `<EXEC_DIR>/Initial/STATUS.md` and `git log --oneline -15`, then resume at the first task not `verified`. A missing or garbled subagent result means rerun that step; never assume success.

# Scope
- In: every task row of `11` §4–§10 and every section of `01`–`10`, `12`, `14` they cite. `COVERAGE.md` proves it.
- Excluded (record, don't build): line integration (`11` §10, `07` §8); `13` §4.2; deferred items (`06` §12, `13` §4.3) unless their trigger is met.
- EXTERNAL (`AGENTS.md` §9): S-1, S-3, S-4, S-5, S-7; S-2 on AMD/Intel (NVIDIA part runs here); S-8 and UVC gates (rerun if a camera is attached); certification on HW-1, HW-2, HW-4 and HW-3 Linux GPU; real-component acceptance (`12` §8 part 2); legal review (`10` §8); pentest (`09` §12); remote CI (no push); `genicam` on a real camera; Intel NPU.
- Runnable here: everything else, including `cpu` + `nvidia` training/inference, DirectML on NVIDIA, WinML, Linux behaviour in Docker, RTSP via MediaMTX, soaks on this machine.

# Setup (P0, each its own commit)
1. Branch `impl/initial` from `main`. Commit `AGENTS.md` first (`chore: add AGENTS.md`).
2. Pinned `uv`; Node 24 LTS or record the local Node deviation in `00` §4.
3. `docker desktop start`; PostgreSQL 18 + MediaMTX 1.21.2 via `deploy/compose/dev.yml` (localhost). Fallback: portable pinned binaries in `.temp/tools/`. Admin-only steps become EXTERNAL with a fallback.
4. RTSP fixtures `scripts/dev/rtsp-fixtures.ps1` + `.sh`: ffmpeg `testsrc2` + clock overlay publishing 20 × 1080p H.264, 1 H.265, 1 auth-protected, 1 `rtsps` (self-signed); synthetic credentials + one canary password.
5. Smoke-test `scripts/human_test/<vision_review_script>.py` on a 5 s clip before any scenario.

# Per-Phase Loop
1. Planner reads the phase rows of `11`, the cited sections, existing code, STATUS; researches; writes `<P>/PHASE-PLAN.md`:
   - tasks `<P>-T<nn>` (≤ ~400 changed lines each): goal, plan cites, allowed paths, acceptance criteria, verify commands, deps, UI refs, captures, human scenarios;
   - gate checklist: `11` exit gate + measurable additions + every `12` row the phase enables + UI captures of its Dashboard row + human scenarios + regression of all earlier phases.
   Update COVERAGE and STATUS; commit `docs(exec): plan <P>`.
2. Per-Task Loop for every task.
3. A fresh Verifier runs the full gate checklist on HEAD and writes `<P>/VERIFICATION.md`. Any FAIL → Planner adds gap tasks `<P>-G<nn>` → Per-Task Loop → rerun the gate.
4. Planner writes `<P>/SUMMARY.md`; Verifier checks it against VERIFICATION and STATUS; commit `docs(exec): close <P>`.
5. Advance only when every software gate is PASS and both phase records are committed. EXTERNAL rows are listed, never block, never pass.

# Per-Task Loop
1. Executor implements, runs the verify commands, writes `tasks/<ID>-SUMMARY.md`, sets STATUS `implemented`; one commit with code + tests + summary + STATUS.
2. Fresh Verifier reruns the commands, checks criteria, `14` and `09`, writes `tasks/<ID>-VERIFICATION.md`, sets `verified` or `failed`, commits.
3. FAIL → the same Executor fixes it (resume its `task_id`) → re-verify. Two FAILs → Planner diagnoses the root cause, re-researches and re-plans before more code.
4. UI tasks: build each page to its `14` §7 contract with every state; capture with the harness (`14` §9.1); Verifier runs the `14` §9.2 checklist against ref + contract; ≤ 3 fix rounds, then record the residual in `14` §10.

# Dumb-human scenarios (method `AGENTS.md` §8; Planner writes each task card + ground truth)
- P1: login; create project and product; onboarding step 1; follow a dummy job.
- P2a: upload a ZIP with bad files and read the report; label images; freeze a dataset.
- P2b, primary (U-5):
  - H1 empty install → Admin home → register station.
  - H2 paste `rtsp://<USER>:<PASS>@localhost:8554/cam01` → split note → Test → Connected → Save.
  - H3 wrong password → `RTSP_AUTH_FAILED` text → fix → pass.
  - H4 wrong path; unreachable host.
  - H5 bulk paste 20 mixed-format lines + 1 invalid → Check → Remove invalid → Test all → Save → "20 saved".
  - H6 grid of 20 Live; stop one publisher → Offline visible; replace a password.
  - H7 plain `rtsp://` with credentials → warning understood.
  - Also: onboard a camera view; run a capture session.
- P3: start training; read progress; view heatmaps on held-out images.
- P4: evaluate; pick a threshold; approve with step-up; unapproved model cannot deploy.
- P5: operator picks a station, reads PASS/FAIL/REVIEW, gives review feedback, notices the stale/offline banner; admin adds a user + role, runs a backup, reads licences.
- P6: one scenario per new UI surface.
P2b requires H1–H7 passed; H2 and H5 may never be recorded as residual.

# Gates (each phase, for what exists so far)
- Backend: `uv run ruff check`; `uv run pytest` (unit, contract, integration on real PostgreSQL, route-permission test, RBAC matrix `09` §2.2, audit row per mutation).
- Dashboard: `npm run lint`, `npm run build`, `npm run test`, `guards.spec.ts`, `a11y.spec.ts`, the phase's visual specs, and the `12` §2 E2E specs enabled so far (`cameras.spec.ts` from P2b, `vs2.spec.ts` at P5).
- Contracts: OpenAPI + JSON Schema drift check clean.
- Security: `12` §9 rows for built surfaces; from P2b the RTSP canary is absent from every log, table, WS frame, GET response, DOM and console, and requests without `cameras.manage` get 403.
- Supply chain: SBOM + licence check (`10` §4); CI workflow files per `12` §10 with their jobs run locally.
- Phase-specific: the `11` exit gate plus `12` §3–§8 rows (parity, determinism, fault injection with zero PASS under any fault, soak, deployment switch, env purity); in P2b the S-13 stream count N and a 1 h RTSP soak.
- Regression: full suite of all earlier phases green at every phase close.

# Done
`goal_report complete` only when:
- every P0–P6 task is `verified`, or `external`/`excluded` with a record;
- every `<P>/VERIFICATION.md` shows all software gates PASS;
- COVERAGE maps every section of `01`–`10`, `12`, `14` to verified tasks or external/excluded;
- `14` §10 Impl/Compare filled for all refs (38 + new);
- UX-FINDINGS complete; plan files match the code; cross-refs valid;
- a fresh Verifier full-suite run on the last commit is in the root `VERIFICATION.md` (hashes, counts);
- root `SUMMARY.md` covers: built per phase; how to run (exact Windows and Linux commands); decisions + open-question defaults; deferred/excluded; EXTERNAL rows with procedures; residual UX/visual gaps; branch and review steps;
- the tree is clean.
No "1.0-MVP" claim while any P0–P5 EXTERNAL row is open; write "software-complete; release blocked on EXTERNAL rows".
Call `goal_report` with `blocked` only when no productive action remains after re-planning and scheduled retries: state what, why, and the unblocking command.
```

---

## 9. Non-GSD Side-Quest POCs

### 9.1 `POC-STREAM-ANOMALY` v1 — Automated

```text
/goal # Goal POC-STREAM-ANOMALY v1 (Automated)
Read `AGENTS.md` first and obey it; §10 holds the POC side-quest rules, §3 the machine and command rules, §7 the subagent contract. Then read `<PLAN_DIR>/POC/00-INDEX.md`, `01-ARCHITECTURE.md`, `02-TASKS.md`, `03-RUNBOOK.md` — they are the spec for this goal. On conflict the plan files win, except security and git rules, which always win. This prompt adds only mission, flow, gates and done.

# Mission
Build the standalone POC: an RTSP camera stream goes in, Anomalib PatchCore scores frames, the browser page shows live video with the anomaly heatmap/bbox overlay and a big PASS/FAIL verdict. Primary acceptance = `00-INDEX.md` §2 Definition of done: a first-time user runs `pwsh poc/run.ps1`, clicks Train — demo data, clicks One-click demo, and watches PASS → FAIL → PASS; the hand-held real-product flow (guide box → Capture good ≥ 12 → Train — real captures → live verdict) works; every connection error shows the exact human copy of `01` §6. The real camera and parts arrive after the build (next day) — everything must be provable today via the demo video and synthetic fixtures. Closed only by an independent Verifier all-PASS.

# Mode: Automated
- Fully autonomous. Never ask, wait or stop for preferences.
- Decide from the plan, research or the lazier option; log the decision in the task SUMMARY.
- Never end a turn without a productive tool action or a genuine blocker report.
- Waits (training, soaks, retries) use `background_process monitor` or `schedule_wakeup`, never sleep loops.
- Fallbacks of `01` §11 fire in order; record which one fired.

# Coordinator
The main session only dispatches Executor and Verifier subagents (`AGENTS.md` §7) and reads their ≤ 20-line results; it never writes code, never reads source, diffs or full logs. After compaction or turn start read only `<EXEC_DIR>/POC/STATUS.md` and `git log --oneline -15`, then resume at the first task not `verified`. Missing or garbled subagent result → rerun that step, never assume success. One Executor at a time.

# Setup
1. Branch `poc/stream-anomaly` from `impl/initial`. Never commit to `main`; never push.
2. MediaMTX: prefer `docker compose -f deploy/compose/dev.yml up -d mediamtx` (`docker desktop start` first if needed, via `background_process`); portable fallback `01` §11.2. The dev stack and fixtures (`scripts/dev/`) already exist and are verified — reuse, don't rebuild.
3. Confirm `uv 0.13.1`, Python 3.12, ffmpeg on PATH. No new dependencies beyond `01` §2 pins.

# Per-Task Loop (POC-T01..POC-T08 including POC-T04B, in order)
1. Executor implements the task per `02-TASKS.md` (goal, allowed paths, steps, acceptance), runs its verify commands, writes `<EXEC_DIR>/POC/tasks/<ID>-SUMMARY.md` (≤ 30 lines), sets the STATUS row `implemented`, and commits everything as one `feat(poc)`/`docs(poc)` commit (explicit paths, never `git add -A`).
2. Fresh Verifier reruns every command itself, checks the task's acceptance criteria plus §10 security, writes no code, sets STATUS `verified` or `failed`, commits the record `docs(poc)`.
3. FAIL → resume the same Executor (`task_id`) with the verification findings; ≤ 3 rounds; still FAIL → main session re-plans against `02-TASKS.md` before more code.
4. Task over ~400 changed lines → split it, log the split in STATUS.

# Gates (run where they exist; green before that task/phase commits)
- Ruff: `uv run ruff check .` exit 0 in `poc/`.
- Fast: `uv run pytest -m "not integration"` exit 0.
- Integration (MediaMTX up): `uv run pytest -m integration` exit 0 (RTSP reader vs fixtures, capture gates).
- E2E: `uv run python tests/e2e_check.py` exit 0 — verdict timeline PASS 3–13 s / FAIL 18–28 s / PASS 33–43 s, ≥ 8/10 samples per window, artifacts in `poc/tests/artifacts/e2e/`, no stray ffmpeg children.
- Browser (Verifier, fresh): `pwsh poc/run.ps1` flow from a cold start; demo PASS → FAIL → PASS; bad URL / unreachable host / wrong password show the exact `01` §6 message + hint; guide box matches the ROI rect actually used; capture counters increment; screenshots in `poc/tests/artifacts/ui/`.
- Hand-held smoke: capture ≥ 12 good frames through `/api/capture` → train `source=captured` → connect → live verdict renders (blur-skipped frames counted, never scored).
- Redaction: no `rtsp://<USER>:<PASS>@` string in any log line, status JSON, DOM, snapshot text or test output (assert on raw bytes).
- Regression: earlier tasks' checks stay green at every commit.

# Done
`goal_report complete` only when:
- POC-T01..T08 (incl. T04B) are `verified`; STATUS + all task SUMMARYs + `SUMMARY.md` committed;
- every gate above PASS on the final commit; `VERIFICATION.md` written by the fresh Verifier with criterion × PASS × evidence (commands, exit codes, commits);
- artifacts committed: both contact sheets, e2e snapshots, UI screenshots;
- `03-RUNBOOK.md` matches reality (patched in the same commit if the build deviated); `poc/README.md` quickstart works from a clean shell;
- `git status --short` clean.
Call `goal_report blocked` only when no productive action remains after reapplying `01` §11 fallbacks and scheduled retries: state what, why, and the exact unblocking command.
```

### 9.2 `POC-VISION-SHOWCASE` v2 — Automated

```text
/goal # Goal POC-VISION-SHOWCASE v2 (Automated)
Read `AGENTS.md` first and obey it; §10 holds the POC side-quest rules and its spec range now spans `<PLAN_DIR>/POC/00-INDEX.md`–`<POC_SHOWCASE_DOC>`; §3 the machine and command rules, §7 the subagent contract. Then read the POC plan files `00-INDEX.md` through `<POC_SHOWCASE_DOC>` — `<POC_SHOWCASE_DOC>` governs this goal's work. On conflict the plan files win, except security and git rules, which always win. This prompt adds only mission, flow, gates and done.

# Mission
Extend the finished POC (phase 1, POC-T01..T08 incl. T04B, closed and independently verified at HEAD <BASE_COMMIT_SHA>) so the showcase runs on real <POC_DOMAIN> data: <DATASET_A> good-only training, a slow conveyor-belt RTSP video of GOOD → DEFECT → GOOD samples, and the existing page flipping PASS → FAIL → PASS. Primary acceptance = `<POC_SHOWCASE_DOC>` §3 Definition of done. Phase-1 behaviour must not regress: the synthetic disc demo and the hand-held capture flow keep working exactly as verified. Closed only by an independent Verifier all-PASS.

# Mode: Automated
- Fully autonomous. Never ask, wait or stop for preferences.
- Decide from `04` and the verified facts in its §2; log decisions in the task SUMMARY.
- Never end a turn without a productive tool action or a genuine blocker report.
- Waits (video build, training, loop runs) use `background_process monitor` or `schedule_wakeup`, never sleep loops.
- Dataset facts were verified 2026-10-15 (`04` §2): <DATASET_A> 10 668 images, splits 5120/3414/2134, six defect classes + `<noise_class>` noise (8001 boxes, ignore), 40 duplicate files, zero defect-free images. Do not re-verify; trust §2, spot-check only what a task needs.

# Coordinator
The main session only dispatches Executor and Verifier subagents (`AGENTS.md` §7) and reads their ≤ 20-line results; it never writes code, never reads source, diffs or full logs. After compaction or turn start read only `<EXEC_DIR>/POC/STATUS.md` and `git log --oneline -15`, then resume at the first task not `verified`. Missing or garbled subagent result → rerun that step, never assume success. One Executor at a time.

# Setup
1. Stay on branch `poc/stream-anomaly` (exists; phase-1 close at <BASE_COMMIT_SHA>, plan/AGENTS doc commits on top). Never commit to `main`; never push.
2. Inputs already on disk, gitignored: `.temp/<DATA_ONLINE>/<DATASET_A>` (JPEGImages + Annotations + ImageSets/Main) and `.temp/<DATA_ONLINE>/<DATASET_A_REPO>` (shallow clone). Verify presence only; if a folder is missing, re-download with the commands in `04` §2. Never commit dataset files, videos or weights; licences unchecked — if redistribution is ever needed, stop and ask the user.
3. MediaMTX + fixtures: reuse the phase-1 paths (`docker compose -f deploy/compose/dev.yml up -d mediamtx`, `background_process`); no reinstall.
4. No new dependencies beyond `01` §2 pins (tools use numpy/cv2/ffmpeg and stdlib XML).

# Per-Task Loop (POC-T09..POC-T12, in order)
1. Executor implements the task per `04` §4 (goal, allowed paths, steps, acceptance), runs its verify commands, writes `<EXEC_DIR>/POC/tasks/<ID>-SUMMARY.md` (≤ 30 lines), sets the STATUS row `implemented`, and commits everything as one `feat(poc)`/`docs(poc)` commit (explicit paths, never `git add -A`).
2. Fresh Verifier reruns every command itself, checks the acceptance criteria plus the phase-1 security rules, writes no code, sets STATUS `verified` or `failed`, commits the record `docs(poc)`.
3. FAIL → resume the same Executor (`task_id`) with the findings; ≤ 3 rounds; still FAIL → main session re-plans against `04` before more code.
4. Task over ~400 changed lines → split it, log the split in STATUS. Plan drift → patch the `04` file in the same commit.

# Gates (run where they exist; green before that task commits)
- Ruff: `uv run ruff check .` exit 0 in `poc/`.
- Fast: `uv run pytest -m "not integration"` exit 0.
- Integration (MediaMTX up): `uv run pytest -m integration` exit 0.
- E2E both streams: `uv run python tests/e2e_check.py` (default `poc-demo`) and `uv run python tests/e2e_check.py --stream <poc-demo>`, each exit 0 — windows PASS 3–13 s / FAIL 18–28 s / PASS 33–43 s, ≥ 8/10 samples per window, artifacts under `poc/tests/artifacts/{e2e,<poc_domain>}/`, no stray ffmpeg children after stop.
- <POC_DOMAIN> video: `ffprobe` → h264/1280x720/45.0 s ± 0.3 s; each held still ≥ 2 s (default 5 s, slow conveyor pacing per `04` §3); three windows visually distinct.
- <POC_DOMAIN> browser smoke (fresh Verifier): publish `<poc-demo>` → Connect → capture ≥ 12 good frames spread across distinct stills → Train — real captures → overlay + verdict flip PASS → FAIL → PASS with the video; screenshots in `poc/tests/artifacts/<poc_domain>/`.
- Regression: phase-1 checks stay green — disc demo flow, hand-held smoke, `01` §6 error copy; redaction rule unchanged (no userinfo in logs/status/DOM/bytes).
- No leftover ffmpeg publishers after any task; loopback binds only.

# Done
`goal_report complete` only when:
- POC-T09..POC-T12 are `verified`; STATUS + all four task SUMMARYs committed; phase-1 records untouched;
- every gate above PASS on the final commit; `<EXEC_DIR>/POC/VERIFICATION.md` extended with a phase-2 section (criterion × PASS × evidence: commands, exit codes, counts, commits) by the fresh Verifier;
- artifacts committed: `poc/tests/artifacts/<poc_domain>/<poc_contact>.png` and the <POC_DOMAIN> screenshots (dataset images and videos stay gitignored);
- `poc/README.md` and `03-RUNBOOK.md` <POC_DOMAIN> sections match reality (patched in the same commit if the build deviated);
- `git status --short` clean.
Call `goal_report blocked` only when no productive action remains after the `04` §2 fallbacks and scheduled retries: state what, why, and the exact unblocking command.
```

---

## 10. Ask-First & Auto with Dirty-Tree Reconciliation

### 10.1 `DOMAIN-SCENE-ASK-FIRST` v1 — Ask First (Asset-Gated)

```text
# Goal DOMAIN-SCENE-ASK-FIRST v1 (Ask First)

Read `AGENTS.md` first and obey it.

# Mission

Deliver the <REFERENCE_SIM_B> <DOMAIN_SCENE_POC> end-to-end: a realistic forest-ringed Unreal <domain_scene>, primary scene subjects in multiple stages, small random targets, downward-camera YOLO26 plus anomalib detection, LiDAR/target mapping in the existing 3D console, drone-mounted emitter VFX, confirmed target-only removal, and backend persistence across frontend reload.

Primary acceptance: a first-time operator selects <DOMAIN_SCENE> in the existing UI, sees a believable live <domain_scene>, surveys and maps the protected zone, reviews detected targets, triggers only confirmed targets, and observes removal persisted after reload. No protected subject may be deleted; no local runtime gate may be waived.

The four marketplace listings in the handoff are examples, not fixed requirements. Use them when suitable; a better free or user-owned asset may be used instead.

# Mode: Asking Questions

- Do not begin visual replacement or import unowned assets until the user answers the asset questions below.
- Ask one batched, concrete set of questions, then wait. Do not invent approval.
- Researchable implementation questions are researched by the agent; only asset access, asset choice and visual approval go to the user.
- When the user provides assets, use the marketplace plugin or the supplied local content, record provenance/licence/LFS, and update the asset audit.
- No 3D DCC tool subject/target production. No paid assets. No permanent primitive buildings.
- A pause or pending user answer is not `goal_report blocked`; preserve the state in the handoff.

# Asset Questions

1. Marketplace access: can the user import the saved foliage, ground-cover, structure, and target asset listings? If not, can they export or provide the assets? If neither, do they approve a documented free CC0 fallback set?
2. Perimeter: which tree/foliage pack should create the dense perimeter? A single species, a mixed pack, or an approved free tree set?
3. Primary subjects: which approved subject asset should replace the temporary GLB meshes? It must provide three readable stages.
4. Structures: which approved assets are the primary, storage, and service structures? Use the supplied listings or a better free/user-owned set.
5. Reference approval: approve the generated top-down, aerial and blueprint layout, or specify placement changes.
6. Confirm whether the existing 20 x 10 m footprint, three zones, 324 protected instances and 50 seeded targets stay fixed while visuals are replaced.

# Scope

In scope: `<PLAN_DIR>/<DOMAIN_DIR>/` R1-R8 and tasks DS-T01 through DS-T14, including the visual rebuild, Phase 0-1 closure, detection, mapping, persistence, UI, emitter removal and final local-sim acceptance.

Out of scope: real drone/emitter hardware, production dataset/training pipeline, production-scale autonomy, multi-drone coordination, battery/endurance, regulatory work, night/rain/wet validation and paid assets.

# Visual Targets

- Central <domain_scene> only; grass/meadow belt; dense mixed forest covering the map perimeter.
- No black void, empty horizon, floating island or visible ground-plane edge in any fixed view.
- Realistic marketplace or approved free trees, shrubs, grass, targets, ground cover, and structures.
- Three flat subject zones with readable early/mid/mature stages.
- Targets visibly smaller than mature protected subjects; no target visually confused with a primary subject.
- Preserve the authored protected boundary/no-go exclusions and inspectable subject/target identities.
- Keep the existing WebUI shell, link protocol and level allowlist intact.

# Workflow

1. Verify the branch/HEAD and clean tree. Read the handoff, plan, STATUS, VERIFICATION and PHASE-PLAN. Do not repeat committed plan-check or T01 work.
2. Ask the Asset Questions and wait.
3. Import approved assets through the marketplace plugin or supplied local content. Record licence, provenance, size, LFS and task ownership.
4. Rebuild T02 environment: terrain/ground coverage, meadow belt, forest perimeter, covered horizon, realistic ground/paths, central yard and structures; then measure layout and clearances.
5. Rework T03 population: approved protected subjects at three stages, approved small targets, seeded placement, metadata and counts; prove targets are smaller than mature subjects.
6. Rework T04: drone-mounted emitter, re-placed test target, absolute world-space Niagara start/end, timed burn/scorch/smoke, endpoint accuracy and runtime clear/blocked/restored LOS.
7. Rework T05: normal <DOMAIN_SCENE> selection, takeoff, altitude and downward-camera zone view; clear GO TO arrived and blocked-route hold; recheck optics/GSD.
8. Run a fresh Phase 0-1 verifier to PASS. Only then start T06-T14.
9. Implement T06-T14 in plan order: captures/labels, YOLO26 plus anomalib, inference service, projection/SQLite persistence, survey/boundary/modes, <DOMAIN_SCENE> UI, hover/trigger, subject-safety and final local-sim acceptance.
10. After each task, write its SUMMARY and update STATUS/COVERAGE. After each phase, run a fresh verifier and record VERIFICATION. Keep all earlier phases green.

# Gates

- Build, WebUI tests/typecheck/guard/build/E2E and bridge self-test must pass where affected.
- The local unpackaged <SIM_PROJECT>/<DOMAIN_SCENE> sim with `-settings`, bridge, live camera, telemetry, LiDAR and navigation is mandatory. Editor readback, mocks and Playwright alone are not runtime proof.
- Phase 0-1 must show measured flat zones/footprint/clearance, three lighting presets, realistic overview/close views, correct subject/target counts and scale, mounted VFX with timed activation/LOS, normal live zone camera, clear GO TO arrived and blocked GO TO hold.
- Detection/mapping/UI phases must prove the exact gates in `PHASE-PLAN.md`: labels/held-out metrics, inference latency, projection, persistence, boundary exclusion, survey coverage, REVIEW default, reload and subject safety.
- No local runtime gate may be marked external. Deployment-only Linux/Docker/remote checks may be external with evidence.
- Every phase and risky task gets a fresh verifier; later PASS cannot close an earlier FAIL.

# Done

Call `goal_report complete` only when:

- DS-T01 through DS-T14 are `verified`, or `external`/`excluded` with a recorded reason;
- the <DOMAIN_SCENE> scene passes the approved visual target: forest-ringed <domain_scene>, no black horizon, realistic subjects/targets/structures, targets smaller than subjects;
- Phase 0-1 and every later phase VERIFICATION shows all software gates PASS on the final commit;
- the <DOMAIN_SCENE> UI selection, live camera, detection/map layers, review flow, confirmed target removal and LiDAR/target persistence survive reload;
- no protected subject is deleted, no emitter activation occurs during mapping, and local runtime evidence exists for every affected phase;
- task/phase SUMMARYs, STATUS, COVERAGE and plan drift are committed;
- created UE source assets are narrowly tracked with LFS and `.temp/` evidence remains ignored;
- `git status --short` is clean.

Call `goal_report blocked` only after re-planning and scheduled retries leave no productive action; state the exact blocker, why it cannot be researched or substituted safely, and the command or user action that unblocks it.
```

### 10.2 `DOMAIN-SCENE-AUTO` v1 — Automated (Dirty-Tree Reconciliation)

```text
# Goal DOMAIN-SCENE-AUTO v1 (Automated)

Read `AGENTS.md` first and load its skills on demand: `<domain-sim>-workflow` for execution
order/subagents/documents/Definition of Done, `<domain-sim>-build-run` for build/run/test
commands, `<domain-sim>-sim-internals` for sensor/nav/fps gotchas, `<domain-sim>-mcp-tools` for
ue-mcp/<3D_DCC_TOOL>, `<domain-sim>-webui-design` for WebUI rules, `<domain-sim>-git-review` for commit
discipline and the video review. Then read `<PLAN_DIR>/<DOMAIN_DIR>/00-INDEX.md` (D1-D41),
`01-FOUNDATION-ASSETS.md`..`05-DEMO.md`, `<EXEC_DIR>/<DOMAIN_DIR>/STATUS.md`,
`<EXEC_DIR>/<DOMAIN_DIR>/PHASE-PLAN.md`, `<EXEC_DIR>/<DOMAIN_DIR>/COVERAGE.md`. On conflict, plan files win
except security/git rules in `AGENTS.md`, which always win. This prompt adds only
mission, flow, gates and done.

# Mission

Finish the <DOMAIN_SCENE_POC> plan end to end: close the demo gate (`DS-G01`,
`DS-G03`, `DS-G04`, timeboxed `DS-G02`), then build the full detection/mapping/console/
emitter pipeline (`DS-T06`-`DS-T14`) per `00-INDEX.md` R1-R8 and D1-D41. Every requirement
maps to a verified task, `external`, or `excluded` + reason. The local unpackaged <SIM_PROJECT>
sim is the mandatory runtime gate throughout.

# Mode: Automated

- Fully autonomous. Decide from the plan or research; never ask the user a researchable
  question. Log every decision in the task SUMMARY.
- Never end a turn without a productive tool action or a genuine blocker report.
- Time-based waits (training, soaks, sim boot) use `background_process monitor` or
  `schedule_wakeup`, never sleep loops.

# Coordinator

The main session dispatches Planner/Plan Checker/Executor/Verifier per `<domain-sim>-workflow`'s
Subagent Selection table and reads only their output-contract summaries; it never writes
product code itself except to reconcile the uncommitted session files in Setup. After
compaction or at turn start, read only `<EXEC_DIR>/<DOMAIN_DIR>/STATUS.md` and
`git log --oneline -15`, then resume at the first task not `verified`. A missing or
garbled subagent result means rerun that step; never assume success.

# Setup (own commits, before any new task)

1. The working tree currently has uncommitted session output from an earlier demo
   recording: 13 modified files (`<SIM_PROJECT>.uproject`, `<SIM_PROJECT>Editor.Target.cs`, <DOMAIN_SCENE>
   Blueprints/map/material, `<build_scene_labels>.py`, `tools/<sim_bridge>.py`,
   `tools/<domain>/demo_probe.py`, 4 `WebUI/src/*` files) and 3 untracked
   (`<disable_scene_collision>.py`, `<scene_layout>.json`, `WebUI/tests/live/demo-record.mjs`).
   A Verifier subagent re-derives what each file actually changed (`git diff` per file),
   confirms it against live sim+bridge behaviour, and either commits each logical unit
   atomically with its own SUMMARY/STATUS row (if it is real, working product change) or
   reverts it (if it is scratch/throwaway). `demo-record.mjs` is scratch unless adopted as
   a real test. `.temp/demo-video/<domain-scene-demo>.mp4` is evidence, never committed.
2. `<SIM_PROJECT>.uproject`/`<SIM_PROJECT>Editor.Target.cs` currently disable the `<ENGINE_MCP_BRIDGE>`
   plugin's `Fab`/`FabToolset` dependency to fix a standalone `-game` boot crash
   (`FabToolset` module is editor-only, incompatible with non-editor targets). Decide:
   keep this disable long-term (record why in STATUS) or find a narrower fix that
   re-enables `<ENGINE_MCP_BRIDGE>` for editor work without breaking `-game`. Either way, prove
   the sim boots standalone with `-settings` per `<domain-sim>-build-run` after this step.
3. Confirm branch/HEAD, `git status --short` clean after Setup, before starting `DS-G01`.

# Per-Phase Loop (demo gates first, then phases 2-5)

1. Planner reads the phase's plan section(s), STATUS, COVERAGE and does its research. It
   writes/updates `<EXEC_DIR>/<DOMAIN_DIR>/PHASE-PLAN.md` for that phase: tasks with goal, plan
   cites, allowed paths, acceptance criteria, exact verify commands, dependencies, UI refs
   where relevant. Updates COVERAGE and STATUS; commits `docs(<domain>): plan <phase>`.
2. Run the Per-Task Loop for every task in the phase.
3. A fresh Verifier reruns the phase's exit gate on HEAD, including the mandatory local
   unpackaged-sim runtime check, and writes `<EXEC_DIR>/<DOMAIN_DIR>/<phase-or-root>/VERIFICATION.md`
   (or appends to the shared one). Any FAIL: Planner adds gap tasks `DS-G<nn>`, which run
   through the Per-Task Loop, then the gate reruns.
4. Planner writes/updates the phase SUMMARY; Verifier confirms it matches VERIFICATION and
   STATUS. Commit `docs(<domain>): close <phase>`.
5. Advance only when every software gate is PASS and both records are committed. Only
   deployment-only checks (Linux/Docker/remote VM/full package) may be `external`.

# Per-Task Loop

1. Executor implements the task inside its allowed paths, runs its verify commands, writes
   `<EXEC_DIR>/<DOMAIN_DIR>/tasks/<ID>-SUMMARY.md`, sets STATUS `implemented`, one commit with
   code+tests+SUMMARY+STATUS.
2. A fresh Verifier reruns the commands, checks against acceptance criteria and the
   binding D-decisions, writes `<EXEC_DIR>/<DOMAIN_DIR>/tasks/<ID>-VERIFICATION.md` when a task
   verifier is warranted (risky: <SIM_LIB>/RPC/sensors/bridge protocol) or folds the result
   into the phase VERIFICATION, sets `verified` or `failed`, commits.
3. FAIL: resume the same Executor by `task_id`; after two FAILs the Planner finds the root
   cause and re-plans before more code.
4. Drift: when code changes planned behaviour, patch the plan file in the same commit.

# Scope

- **Demo closure (do first):** `DS-G01` (pseudo detect+emitter under D37/D40), `DS-G03`
  (WebUI control contract, D39), `DS-G04` (primary subject + target asset +
  `<SCENE_LEVEL_A>` default map, D41). `DS-G02` (D38 realism pass) is timeboxed and may close
  partial — label it "partial" in STATUS/SUMMARY, never bare "complete".
- **Phase 2 Detection (`DS-T06`-`DS-T08`):** synthetic dataset (D16), PatchCore/anomalib
  calibration (D23), YOLO26 fine-tune + inference service (D9, D24).
- **Phase 3 Map/Console (`DS-T09`-`DS-T10`):** SQLite persistence (D10, D26), bridge
  `<domain>.*` protocol extension (D27), <DOMAIN_SCENE> WebUI survey/map/review UI (D12, D14).
- **Phase 4 Console completion (`DS-T11`-`DS-T12`):** REVIEW queue actions, mode switch.
- **Phase 5 Emitter/acceptance (`DS-T13`-`DS-T14`):** hover-and-trigger with full subject-safety
  gate (D5, D25), REVIEW/ASSISTED/AUTO modes, balanced-gate acceptance (D28).
- **Excluded/external (do not build):** real drone/emitter hardware; production
  dataset/training pipeline beyond the POC's 600-900 frames; night/wet/large-field
  validation; Linux cross-build, Docker images, remote-VM/TLS checks (deployment-only).

# Gates (every phase, for what exists so far)

- Local unpackaged-sim runtime smoke per `<domain-sim>-build-run`'s Tests section: console at
  least LIVE, nonzero PTS, camera frames, telemetry, GO TO — mandatory, never waived.
- `npm --prefix WebUI run test`, `guard`, `typecheck`, `test:e2e` for any WebUI change.
- `python tools/<sim_bridge>.py --self-test`; `python tools/<verify_sim>.py`
  against a running sim (stop the bridge first); `<SIM_LIB_TESTS>` after <SIM_LIB>
  changes.
- D28 balanced gate for phase 5 close: held-out target recall >=0.80, precision >=0.90, zero
  protected-subject deletions, >=95% zone-polygon coverage, >=8 FPS detection, exact map reload.
- UI changes: Playwright smoke at 1440x900/390x844 plus the opt-in video-model review per
  `<domain-sim>-git-review` when a phase gate calls for it.
- Regression: earlier phases' gates stay green at every later phase close.

# Done

`goal_report complete` only when:

- Every `DS-T01`-`DS-T14` and `DS-G01`-`DS-G04` is `verified`, or `external`/`excluded`
  with a recorded reason — `DS-G02` may be `verified (partial)` with the residual named.
- Every phase's VERIFICATION shows all software gates PASS; the local-sim runtime gate is
  PASS for every phase that touches backend/bridge/RPC/sensors/navigation/WebUI.
- `<EXEC_DIR>/<DOMAIN_DIR>/COVERAGE.md` maps every R1-R8 requirement and D1-D41 decision to a task,
  `external`, or `excluded` + reason.
- `<PLAN_DIR>/<DOMAIN_DIR>/00-INDEX.md` Acceptance Draft holds end to end on the final commit.
- `git status --short` is clean, including the Setup-phase reconciliation.
- Root `<EXEC_DIR>/<DOMAIN_DIR>/SUMMARY.md` and `VERIFICATION.md` are committed, covering what was
  built, how to run it, decisions/deviations, residuals, and every external row with its
  deferred procedure.

No "complete" claim while any task is unverified or any gate is FAIL. If `DS-G02`'s
realism pass is still partial at the end, say "functionally complete; G02 realism
partial" — never bare "complete".

Call `goal_report blocked` only when no productive action remains after re-planning and
scheduled retries. State what is blocked, why, and the exact command that unblocks it.
```

---

## 11. Scoped GSD Multi-Session & Plan-Only v1.0-v2.0

### 11.1 Milestone v1.0 — Discuss, Research, Plan and Execute (Flat `.planning/` Isolation, Automated)

```text
Run `/gsd-autonomous` for this project and continue autonomously from the first incomplete phase of milestone v1.0 (Phases 1–5 in `.planning/ROADMAP.md`) until every requirement in `.planning/REQUIREMENTS.md` is implemented and verified.

Start from the current flat `.planning` state. Follow the existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, and the GSD workflow. Do not repeat completed work. Do not create nested research folders or reference removed ones.

SCOPE OF THIS MILESTONE: basic scaffolding and prerequisites only — the Pixel Streaming deployment shape copied and slightly modified from `<REFERENCE_REPO_A>`. Port and clean the reference implementation; fix its known defects on port, never replicate them. Do not invent new architecture, do not build the Digital Twin application UI, and do not expand scope beyond the 28 requirements already in `.planning/REQUIREMENTS.md` (OPS, SIG, EDGE, UI, MEDIA, DEPLOY).

WORKSPACE ISOLATION (hard rule): milestone v1.0 owns the flat `.planning/` root — `.planning/STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`, `phases/`, `research/`. Do NOT pass `--ws`, do not create, set or repoint a workstream, and never create or modify `.planning/active-workstream`. Milestone v2.0 (Digital Twin application) is being planned in parallel inside `.planning/workstreams/digital-twin/` — treat that entire tree as read-only and owned by another session. Never modify, delete, move or commit anything under `.planning/workstreams/**`, `.planning/milestones/**` archives belonging to that workstream, or its `state.json`. Never sweep another session's in-flight files into a commit.

REFERENCE MODEL: `<REFERENCE_REPO_A>` is the structural and design reference — `WebUI/` (front-proxy, loopback-preload, player page), `Sfu/`, `docker/`, `dev.ps1`/`demo.ps1`, `Config/DefaultGame.ini` `[PixelStreaming2]` settings, and the pinned `PixelStreamingInfra-5.8` submodule. It is read-only reference material; it must not be modified. `README_DEPLOYMENT.md` defines the four-process shape (runtime, Wilbur signalling, front HTTPS/WSS proxy, optional one-port SFU).

For every incomplete phase (1 through 5):

1. Inspect the requirements, roadmap, state, phase artifacts, source code, tests, and existing implementation before making changes.
2. Discuss and Research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Resolve design questions autonomously. Never ask me, wait for me, or stop for preference decisions.
4. Create or update the phase context and an executable plan with clear acceptance criteria and validation steps.
5. If the phase introduces or materially changes a user-facing UI (the player web page in Phase 3, and any subsequent UI surface):
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update the phase-specific UI-SPEC as a concise design contract, inheriting conventions from the `<PROJECT_A>` `WebUI/` reference implementation; do not duplicate inherited rules unnecessarily.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use the available Image Generation/Image Edit MCP when reference images are required.
   - Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure.
   - Capture the implemented UI with the deterministic Playwright/fixture harness (vendored Playwright under `<PROJECT_A>/PixelStreamingInfra-5.8/node_modules`, Chromium 1243, ignoreHTTPSErrors) and compare it against the phase references.
   - Fix significant visual discrepancies and repeat comparison until the visual result matches the approved design direction or any remaining differences are explicitly justified.
   - Functional tests passing alone do not constitute visual verification.
6. Execute the plan.
7. Run all relevant builds, tests, linters, static checks, integration checks, runtime checks, and GSD verification required by the phase. Verify artefacts by inspection where the tool only reports success (for example, inspect the staged `.pak`/`.ucas`/`.utoc` rather than trusting the UAT exit code; verify a certificate by reading it back, not by a command that returned 0).
8. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
9. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
10. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
11. Advance to the next phase only after the current phase has passed all required verification. For phases with user-facing UI, visual verification and required reference comparison must also be complete.
12. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, UI-SPECs/references where applicable, and roadmap progress accurate.
13. Commit files appropriately. After every completed step — planning, execution, verification, gap closure, state update, or other substantive phase artifact update — run `git status` and confirm that the step's artifacts and source changes actually landed in git through GSD's normal commit flow.

Never let completed work pile up uncommitted while the git log stays sparse. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`, etc.) before advancing.

Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive verification gaps. Never choose an option equivalent to "continue anyway" while gaps remain.

Use subagents for independent research, review, debugging, implementation review, and validation when useful. Use Context7 and web search before asking me technical questions.

ENVIRONMENT NOTES: keep all deployment secrets in `.env` (never committed) and keep `.env.example` complete. If a specific acceptance check genuinely requires external credentials, a public hostname, a third-party account, or a remote network you cannot obtain autonomously, exhaust the alternatives first (local equivalents, loopback, dry-runs, mocks, documented manual equivalent), then record the exact blocker evidence instead of weakening or skipping the check.

If `/gsd-autonomous` returns before all requirements pass, inspect the current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until the completion criteria are met.

Do not end a turn without a productive tool action or a genuine blocker report.

Call `goal_report` with `complete` only when every requirement maps to implemented code and all required verification passes.

Call `goal_report` with `blocked` only after autonomous research, replanning, retries, and gap-closure attempts cannot safely resolve a genuine external blocker. Include exact blocker evidence.
```

### 11.2 Milestone v2.0 — No Execution: Discuss, Research, Plan Only (`--ws digital-twin`, Automated)

```text
Run `/gsd-autonomous` for this project and continue autonomously from the first incomplete phase of milestone v2.0 until every phase in `.planning/workstreams/digital-twin/ROADMAP.md` (Phases 6–12) has an approved, verified, executable plan with its phase UI-SPEC and references.

SCOPE OF THIS GOAL: DISCUSSION, RESEARCH AND PLANNING ONLY. Do NOT execute any plan. Do not run `/gsd-execute-phase`, do not write application or feature code, do not run builds, packaging, or runtime acceptance for implementation. Research, inspection and read-only spikes are expected; implementation is not.

WORKSPACE ISOLATION (hard rule): this milestone lives in the isolated workstream `digital-twin` at `.planning/workstreams/digital-twin/`. Pass `--ws digital-twin` on every GSD command. Write only under that folder. Never modify, move, overwrite or commit the flat `.planning/` root files (`.planning/STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`, `phases/`) or anything else belonging to the long-running Milestone 1 session. Never create or repoint `.planning/active-workstream`. Never sweep another session's in-flight files into a commit.

SOURCE OF TRUTH: take exact fine details from `<SCOPE_DOC_PATH>` — every screen (S1–S14), panel, control, table, data value, copy line, phase mapping, acceptance check and open item. Invent nothing; resolve the 16 design discrepancies in its §11.1 into one frozen decision per point. Follow the design/development model of `<REFERENCE_REPO_A>`: UE renders and owns state, all UI is vanilla HTML/CSS/JS in `WebUI/` served over Pixel Streaming (no UMG, no frontend framework, no app bundler), one `Data/*.json` baseline of record polled/validated/echoed, per-phase UI-SPEC + reference images + Playwright capture checks. Niagara is out of scope (Milestone 3). Also obey `.planning/workstreams/digital-twin/REQUIREMENTS.md`, `UI-SPEC.md`, `references/` and the roadmap's acceptance criteria and validation steps.

Do not repeat completed work. Do not create nested research folders or reference removed ones.

For every incomplete phase (6 through 12):

1. Inspect the requirements, roadmap, state, phase artifacts, source code, existing implementation, the scope document and the `<PROJECT_A>` reference model before planning.
2. Discuss and research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Resolve design questions autonomously. Never ask me, wait for me, or stop for preference decisions.
4. Create or update the phase context and an executable plan with clear acceptance criteria, exact scope-document references, and validation steps. Execution is deferred to a later session.
5. If the phase introduces or materially changes a user-facing UI:
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update the phase-specific UI-SPEC as a concise design contract, inheriting `.planning/workstreams/digital-twin/UI-SPEC.md`; do not duplicate inherited rules unnecessarily.
   - Use existing project UI conventions and previous approved UI-SPECs where applicable.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use the available Image Generation/Image Edit MCP when reference images are required, guided by the `ui-ux-pro-max` and frontend/design skills. Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure. Prototype references are content/layout truth; generated references are the elevated visual-quality target.
   - Plan the capture of the implemented UI with the deterministic Playwright/fixture harness (vendored Playwright under `<PROJECT_A>/PixelStreamingInfra-5.8/node_modules`, Chromium 1243, 1920×1080) and comparison against the phase references.
   - Functional checks passing alone do not constitute visual verification; the plan must say so.
6. Run GSD plan verification (plan-check) for every plan. If the plan is insufficient, create and apply a gap-closure plan with `/gsd-plan-phase <phase> --gaps` and re-verify until the plan passes.
7. Do not advance the phase to execution. Do advance planning to the next phase only after the current phase's context, plan, plan-check and (where applicable) UI-SPEC and reference set are complete.
8. Keep `.planning/workstreams/digital-twin/` state, plans, verification reports, requirement mapping, UI-SPECs, references and roadmap progress accurate.
9. Commit files appropriately, scoped strictly to this workstream. After every completed step — discussion, research, planning, UI-SPEC, reference generation, plan-check, state update — run `git status` and confirm that the step's artifacts actually landed in git through GSD's normal commit flow.

Never let completed work pile up uncommitted while the git log stays sparse. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `docs: ...`) before advancing.

Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive plan-level gaps. Never choose an option equivalent to "continue anyway" while gaps remain.

Use subagents for independent research, review and plan validation when useful. Use Context7 and web search before asking me technical questions.

Work through phases 6 → 7 → 8 → 9 → 10 → 11 → 12 in order. Call `goal_report` with `complete` only when every phase has an approved, plan-checked, executable plan (with UI-SPEC and references where applicable) and all artifacts are committed in the `digital-twin` workstream. Call `goal_report` with `blocked` only after autonomous research and replanning cannot safely resolve a genuine external blocker. Include exact blocker evidence.
```

### 11.3 Milestone v2.0 — No Execution: Discuss, Research, Plan Only (`--ws digital-twin`, Semi-Automated)

```text
Run `/gsd-autonomous` for this project and continue from the first incomplete phase of milestone v2.0 until every phase in `.planning/workstreams/digital-twin/ROADMAP.md` (Phases 6–12) has an approved, verified, executable plan with its phase UI-SPEC and references.

SCOPE OF THIS GOAL: DISCUSSION, RESEARCH AND PLANNING ONLY. Do NOT execute any plan. Do not run `/gsd-execute-phase`, do not write application or feature code, do not run builds, packaging, or runtime acceptance for implementation. Research, inspection and read-only spikes are expected; implementation is not.

WORKSPACE ISOLATION (hard rule): this milestone lives in the isolated workstream `digital-twin` at `.planning/workstreams/digital-twin/`. Pass `--ws digital-twin` on every GSD command. Write only under that folder. Never modify, move, overwrite or commit the flat `.planning/` root files (`.planning/STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`, `phases/`) or anything else belonging to the long-running Milestone 1 session. Never create or repoint `.planning/active-workstream`. Never sweep another session's in-flight files into a commit.

SOURCE OF TRUTH: take exact fine details from `<SCOPE_DOC_PATH>` — every screen (S1–S14), panel, control, table, data value, copy line, phase mapping, acceptance check and open item. Invent nothing; resolve the 16 design discrepancies in its §11.1 into one frozen decision per point. Follow the design/development model of `<REFERENCE_REPO_A>`: UE renders and owns state, all UI is vanilla HTML/CSS/JS in `WebUI/` served over Pixel Streaming (no UMG, no frontend framework, no app bundler), one `Data/*.json` baseline of record polled/validated/echoed, per-phase UI-SPEC + reference images + Playwright capture checks. Niagara is out of scope (Milestone 3). Also obey `.planning/workstreams/digital-twin/REQUIREMENTS.md`, `UI-SPEC.md`, `references/` and the roadmap's acceptance criteria and validation steps.

Do not repeat completed work. Do not create nested research folders or reference removed ones.

For every incomplete phase (6 through 12):

1. Inspect the requirements, roadmap, state, phase artifacts, source code, existing implementation, the scope document and the `<PROJECT_A>` reference model before planning.
2. Discuss and research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Resolve design questions autonomously. After resolving them, report the decisions to me once and ask for my decisions only where an actual user decision is required. Do not stop for preference decisions the scope document or `<PROJECT_A>` model already answers.
4. Create or update the phase context and an executable plan with clear acceptance criteria, exact scope-document references, and validation steps. Execution is deferred to a later session.
5. If the phase introduces or materially changes a user-facing UI:
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update the phase-specific UI-SPEC as a concise design contract, inheriting `.planning/workstreams/digital-twin/UI-SPEC.md`; do not duplicate inherited rules unnecessarily.
   - Use existing project UI conventions and previous approved UI-SPECs where applicable.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use the available Image Generation/Image Edit MCP when reference images are required, guided by the `ui-ux-pro-max` and frontend/design skills. Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure. Prototype references are content/layout truth; generated references are the elevated visual-quality target.
   - Plan the capture of the implemented UI with the deterministic Playwright/fixture harness (vendored Playwright under `<PROJECT_A>/PixelStreamingInfra-5.8/node_modules`, Chromium 1243, 1920×1080) and comparison against the phase references.
   - Functional checks passing alone do not constitute visual verification; the plan must say so.
6. Run GSD plan verification (plan-check) for every plan. If the plan is insufficient, create and apply a gap-closure plan with `/gsd-plan-phase <phase> --gaps` and re-verify until the plan passes.
7. Do not advance the phase to execution. Do advance planning to the next phase only after the current phase's context, plan, plan-check and (where applicable) UI-SPEC and reference set are complete.
8. Keep `.planning/workstreams/digital-twin/` state, plans, verification reports, requirement mapping, UI-SPECs, references and roadmap progress accurate.
9. Commit files appropriately, scoped strictly to this workstream. After every completed step — discussion, research, planning, UI-SPEC, reference generation, plan-check, state update — run `git status` and confirm that the step's artifacts actually landed in git through GSD's normal commit flow.

Never let completed work pile up uncommitted while the git log stays sparse. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `docs: ...`) before advancing.

Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive plan-level gaps. Never choose an option equivalent to "continue anyway" while gaps remain.

Use subagents for independent research, review and plan validation when useful. Use Context7 and web search before asking me technical questions.

If `/gsd-autonomous` returns before all phases have approved, plan-checked, executable plans, inspect the current GSD state and invoke `/gsd-autonomous` or the required phase-specific GSD command again. Continue until the completion criteria are met.

Do not end a turn without a productive tool action or a genuine blocker report.

Call `goal_report` with `complete` only when every phase has an approved, plan-checked, executable plan (with UI-SPEC and references where applicable) and all artifacts are committed in the `digital-twin` workstream.

Call `goal_report` with `blocked` only after autonomous research, replanning and retries cannot safely resolve a genuine external blocker. Include exact blocker evidence.
```

### 11.4 Full Execution with Read-Only Reference Model & Scope Doc (Automated)

```text
Run `/gsd-autonomous` for this project and continue autonomously from the first incomplete phase until every requirement in `.planning/REQUIREMENTS.md` is implemented and verified.

Start from the current `.planning` state. Follow the existing ROADMAP, phase artifacts, REQUIREMENTS traceability, project conventions, canonical research under `.planning/research/`, and the GSD workflow. Do not repeat completed work. Do not create nested research folders or reference removed ones.

REFERENCE MODEL: `<REFERENCE_REPO_A>` is the structural and design reference — `WebUI/` (front-proxy, loopback-preload, player page), `Sfu/`, `docker/`, `dev.ps1`/`demo.ps1`, `Config/DefaultGame.ini` `[PixelStreaming2]` settings, and the pinned `PixelStreamingInfra-5.8` submodule. It is read-only reference material; it must not be modified. `README_DEPLOYMENT.md` defines the four-process shape (runtime, Wilbur signalling, front HTTPS/WSS proxy, optional one-port SFU).
SOURCE OF TRUTH: take exact fine details from `<SCOPE_DOC_PATH>` — every screen (S1–S14), panel, control, table, data value, copy line, phase mapping, acceptance check and open item. Invent nothing; resolve the 16 design discrepancies in its §11.1 into one frozen decision per point. Follow the design/development model of `<REFERENCE_REPO_A>`: UE renders and owns state, all UI is vanilla HTML/CSS/JS in `WebUI/` served over Pixel Streaming (no UMG, no frontend framework, no app bundler), one `Data/*.json` baseline of record polled/validated/echoed, per-phase UI-SPEC + reference images + Playwright capture checks. Niagara, Visual Effects, Materials is out of scope (Milestone 3), Milestone 2 is Input Parameters and UI Fouced.

For every incomplete phase:

1. Inspect the requirements, roadmap, state, phase artifacts, source code, tests, and existing implementation before making changes.
2. Discuss and Research before planning. Use Context7 for current library/framework documentation, web search for current recommended approaches, and research subagents when useful.
3. Resolve design questions autonomously. Never ask me, wait for me, or stop for preference decisions.
4. Create or update the phase context and an executable plan with clear acceptance criteria and validation steps.
5. If the phase introduces or materially changes a user-facing UI:
   - Treat the UI as part of the phase requirement, not optional polish.
   - Create/update the phase-specific UI-SPEC as a concise design contract.
   - Use existing project UI conventions and previous approved UI-SPECs where applicable; do not duplicate inherited rules unnecessarily.
   - Generate dedicated visual reference images only for materially new or changed UI surfaces/states. Do not regenerate references for unchanged inherited UI.
   - Use the available Image Generation/Image Edit MCP when reference images are required, guided by the `ui-ux-pro-max` and frontend/design skills.
   - Keep the UI-SPEC and reference set focused on the phase; do not create unnecessary visual artifacts.
   - The phase plan must identify the relevant reference images and include screenshot-based visual comparison and explicit visual gap closure. Prototype references are content/layout truth; generated references are the elevated visual-quality target.
   - Capture the implemented UI with the deterministic Playwright/fixture harness and compare it against the phase references.
   - Fix significant visual discrepancies and repeat comparison until the visual result matches the approved design direction or any remaining differences are explicitly justified.
   - Functional tests passing alone do not constitute visual verification.
6. Execute the plan.
7. Run all relevant builds, tests, linters, static checks, integration checks, runtime checks, and GSD verification required by the phase.
8. If verification finds gaps, choose gap closure. Create and execute a gap-closure plan, normally with:
   `/gsd-plan-phase <current-phase> --gaps`
9. If gap closure reveals an unclear cause, re-research and re-plan before changing code.
10. Repeat implementation, gap closure, and verification until the phase passes with no unresolved gaps.
11. Advance to the next phase only after the current phase has passed all required verification. For phases with user-facing UI, visual verification and required reference comparison must also be complete.
12. Keep `.planning` state, plans, summaries, verification reports, requirement mapping, UI-SPECs/references where applicable, and roadmap progress accurate.
13. Commit files appropriately. After every completed step — planning, execution, verification, gap closure, state update, or other substantive phase artifact update — run `git status` and confirm that the step's artifacts and source changes actually landed in git through GSD's normal commit flow.

Never let completed work pile up uncommitted while the git log stays sparse. If a GSD step skipped its commit, commit only that step's files with the matching GSD-style message (`docs(NN): ...`, `feat(NN-MM): ...`, etc.) before advancing.

Never use `git add -A` blindly. Never sweep unrelated in-flight files from other sessions or worktrees into a commit. Never amend, rebase, or force-push.

Never accept, defer, skip, hide, or waive verification gaps. Never choose an option equivalent to "continue anyway" while gaps remain.

Use subagents for independent research, review, debugging, implementation review, and validation when useful. Use Context7 and web search before asking me technical questions.
```

---

## 12. Patch-Ready Milestone 2 Plan-Only

### 12.1 Milestone 2 Research, Planning & Plan Verification Only (No Execution)

```text
Run research, planning, and plan verification for every Milestone 2 phase and any incomplete prerequisite phase — no execution.

Start from current `.planning` state. Follow existing ROADMAP, phase artifacts, REQUIREMENTS traceability, canonical research under `.planning/research/`, project conventions, and the GSD workflow. STATE.md/state.json may be stale — reconcile from ROADMAP.md and phase artifacts. Do not repeat completed work. Do not create nested research folders or reference removed ones.

Use `/gsd-plan-phase <phase>` for discuss → research → plan → plan verification, and `/gsd-plan-phase --research-phase <N>` when a phase's RESEARCH.md is missing or stale. Never run `/gsd-autonomous` or `/gsd-execute-phase`. Use GSD subagents (gsd-phase-researcher, gsd-planner, gsd-plan-checker) — never collapse these roles inline.

For every incomplete phase (Milestone 2 phases plus any incomplete prerequisite phase lacking verified planning artifacts):

1. Inspect requirements, roadmap, state, existing CONTEXT/RESEARCH/PLAN/VERIFICATION artifacts, source code, and canonical research.
2. Discuss and Research before planning. Use Context7 for current library/framework documentation, websearch for current recommended approaches, and research subagents when useful. Refresh RESEARCH.md when its inputs are stale.
3. Resolve all design questions autonomously. Never ask me, wait for me, or stop for preference decisions.
4. Create or update the phase CONTEXT.md (autonomously derived from research + roadmap when missing) and an executable plan with acceptance criteria and validation steps.
5. Run plan verification (gsd-plan-checker) as part of plan-phase.
6. If the checker raises gaps or unresolved concerns, re-research and replan; repeat the research → plan → verify loop until the plan passes. If plan-phase stops without passing, re-invoke `/gsd-plan-phase <phase> --reviews` or `--research` and continue.
7. If an existing VERIFICATION.md reports planning-actionable gaps, plan their closure with `/gsd-plan-phase <phase> --gaps` — plan only, never execute.
8. Keep `.planning` state, plans, and requirement mapping accurate.
9. Advance to the next phase only after its plan verification passes.
10. Commit files appropriately. After every completed step, run `git status` and confirm that step's planning artifacts — CONTEXT.md, RESEARCH.md, PLAN.md files, validation reports, and state/roadmap/traceability updates — actually landed in git through GSD's normal commit flow. Never let planning artifacts pile up uncommitted while the git log stays sparse: uncommitted work is unprotected and invisible to history. If a GSD run ended without committing its artifacts, commit only that step's files with the matching GSD-style message (e.g. `docs(NN): ...`) before continuing. Never `git add -A` blindly; never commit or revert another session's in-flight files; never amend, rebase, or force-push.

Rules:
- No execution of any kind: no `/gsd-execute-phase`, no builds, tests, linters, servers, migrations, or runtime checks, no implementation code changes.
- Never accept, defer, skip, hide, or waive a failing plan verification. Never choose any option equivalent to "continue anyway".
- Do not overwrite, revert, stash, or delete existing work, including uncommitted phase artifacts.
- Use subagents for independent research and plan review when useful. Use Context7 and websearch instead of asking me technical questions.

If a command returns before every phase has a passing plan, inspect GSD state and invoke the required phase-specific GSD command again. Continue until every Milestone 2 phase (and incomplete prerequisite) has canonical context, research, and plans passing plan verification, committed through GSD.

Do not end a turn without a productive tool action or a genuine blocker report.

Call `goal_report` with `complete` only when every target phase has a plan that passed plan verification with no unresolved gaps.
Call `goal_report` with `blocked` only after autonomous re-research, replanning, and retries cannot resolve a genuine external blocker. Include exact blocker evidence.
```

### 12.2 Patch-Ready Milestone 2 Plan-Only (Phases 11–21 + Six-Hour Critical-Path Schedule)

> **Fence Fix Applied:** Normalized the original mismatched 4-backtick opener at source line 1707 to a standard 3-backtick fence.

```text
Research and fully pre-plan the remaining Milestone 2 work, Phases 11–21, so a later implementation run has patch-ready instructions and the shortest honest critical path. Planning and research only. Do not implement code or run builds, tests, servers, or simulations.

Work from current repository state. First reconcile .planning/ROADMAP.md, REQUIREMENTS.md, STATE.md/state.json, PLAN.md §79–80, AGENTS.md, phase artifacts, source, tests, and any other session’s uncommitted work. Do not overwrite or commit Phase 10/10.1 work. Use a separate worktree if planning runs concurrently.

Research <REFERENCE_REPO_B> read-only for Phase 11/12 Isaac setup and sensor work, and especially Phase 14’s Isaac LiDAR connection. Identify exact reusable contracts, source files, launch settings, frame formats, and failure cases. Treat that abandoned project as evidence, not trusted implementation: verify every proposed reuse against this repository and current official SDK documentation. Do not edit or copy wholesale from <REFERENCE_SIM_A>.

Use GSD phase research, planning, and plan-checker workflows. Refresh stale RESEARCH.md files. For each remaining phase, put implementation detail directly into PLAN.md files:
- Exact target files, current code anchors, functions/types to add or change, signatures, ownership, data flow, CMake targets/link edges, and cross-platform conditions.
- Patch-ready code snippets or precise function-body logic for nontrivial changes; reuse existing code where possible. No vague “implement integration” tasks or speculative scaffolding.
- Wire formats, units, coordinate transforms, tick timing, deterministic ordering, error/status mappings, and trust-boundary validation where relevant.
- Small compile check for each coherent edit batch; focused test names at subsystem boundaries; exact final verification commands and expected evidence.
- Dependencies, file-overlap risks, parallel-worktree boundaries, rollback points, and unresolved external prerequisites.

Apply these priorities, but test them against actual requirements:
1. Phases 11–12: minimal Isaac launch, model, sensor, and measured coverage prerequisites.
2. Phase 14: primary Isaac LiDAR-to-project-core integration; preserve project-owned planning and movement authority.
3. Phase 15: smallest correct connectivity/cost change, including Dijkstra parity, heuristic admissibility, validator behavior, and existing semantics—not only an A* edit.
4. Phase 16: chained destinations; separately account for any still-required map-decay requirement.
5. Phase 17: consider deferral as optimization only if requirements and milestone acceptance are explicitly remapped to a later milestone. Never label unimplemented sparse storage complete.
6. Phase 18: frontend work; Phase 19: frontend tests and socket-tape gate.
7. Phase 20: verify roadmap identity before planning. Current roadmap calls it the ROS 2 bridge; do not duplicate Phase 14’s Isaac LiDAR source or silently relabel BACK-01.
8. Phase 21: required containerized deployment streaming path, with one public TCP endpoint and one shared UDP endpoint, existing UI, two-viewer acceptance, and its own runtime evidence.

Resolve testing order honestly. Preserve the §79 proof required BEFORE Phase 14 coupling. Put the broad regression/integration run AFTER Phase 20 and BEFORE Phase 21 where valid; Phase 21 still needs its own streaming acceptance. Plan fast incremental target-specific compilation and focused checks, then one full parallel build and full test gate at the appropriate final boundary. Keep BUILD-02 always-run enforcement and its fail-closed rules; do not disable gates or count NOT-RUN evidence as PASS.

Produce a dependency graph and a six-hour IMPLEMENTATION schedule, reserving time for final gates and fixes. Calculate critical path from real prerequisites, not token estimates. If all current Milestone 2 acceptance criteria cannot fit, provide exact scope cuts and revised requirement mapping for a six-hour deliverable; retain unmet work as pending. Do not promise completion by dropping verification.

Use /gsd-plan-phase for each phase and repeat research → plan → plan-check until planning passes without unresolved gaps. Commit only planning artifacts through normal GSD flow; inspect git status and stage specific files, never another session’s changes. Do not run /gsd-execute-phase or /gsd-autonomous.

Finish with: plans changed, plan-check verdicts, six-hour critical path, work safely parallelizable, and requirements or external evidence still blocking full Milestone 2 completion. Mark planning complete only when every targeted plan passes plan-check; do not mark implementation complete.
```
