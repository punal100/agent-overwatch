# Analysis: Why the Operator's Trusted Goal Prompts Worked So Reliably

- **Date:** `2026-12-25`
- **Source Analyzed:** [`2026-12-25-operator-trusted-goal-prompts-reference.md`](2026-12-25-operator-trusted-goal-prompts-reference.md) (sanitized archive of operator-trusted `/goal` prompts)
- **Scope Note:** Sanitized evergreen research reference extracting universal, harness-agnostic engineering mechanisms from operator-trusted goal workflows.

---

## Why These Goals Earned Trust (6 Core Mechanisms)

### 1. Hard Separation of Roles + Tiny Coordinator Context Surface (`INITIAL-IMPL v2`, Side-Quest POC, Domain-Skill Goals)
- The main session is explicitly forbidden from writing code or reading source files, diffs, or full logs. It dispatches self-contained, path-referenced subagent prompts (`Planner`, `Executor`, `Verifier`) and consumes only `<= 20`-line output contracts.
- **Compaction resilience:** On turn start or after compaction, the coordinator reads ONLY `STATUS.md` + `git log --oneline -15` and resumes from the first task not marked `verified`. It never relies on chat memory to know where it is.
- **Escalation breaker:** One `Executor` at a time per shared index; `<= 2–3` verifier fail rounds before escalating back to `Planner` to diagnose root cause, re-research, and re-plan (preventing blind patch loops).

### 2. Two-Layer Prompt Architecture (`AGENTS.md` + Compact `/goal` under 10K Chars)
- `INITIAL-IMPL v1` (~17K chars) hit the 10,000-character prompt ceiling because it stuffed machine facts, UI rules, security rules, git discipline, and record schemas into the prompt itself.
- `INITIAL-IMPL v2`, Side-Quest POC, and Domain-Skill goals fixed this by keeping durable standing rules in `AGENTS.md` (plus on-demand project skills) and making the `/goal` prompt a crisp state machine:
  **Mission -> Mode -> Coordinator Contract -> Scope/External -> Setup -> Per-Phase/Per-Task Loop -> Gates -> Done (`goal_report`)**.

### 3. Closed-Loop Continuation & Fail-Closed Exit Contract (`Goal V1–V5`, `INITIAL-IMPL`, Domain-Skill Goals)
- Every prompt closes the two classic agent premature-exit loopholes:
  1. *"Never end a turn without a productive tool action, a defined checkpoint, or a genuine blocker report."*
  2. *"If the autonomous runner returns before all requirements pass, inspect disk state and re-invoke the next step until completion criteria hold."*
- `goal_report complete` is gated on objective disk artifacts (every requirement mapped in `COVERAGE.md`, every task `verified` or explicitly `external`/`excluded`, fresh Verifier full-suite pass on final commit, clean `git status`), while `goal_report blocked` is allowed only after autonomous research, re-planning, and scheduled retries are exhausted.

### 4. Built-In Deterministic Drift Audit & Honest Deferral / `EXTERNAL` Labels (`Goal V3–V5`, `INITIAL-IMPL`)
- Across V1 -> V5, the operator iteratively encoded every real failure mode into deterministic pre-transition checks:
  - Recompute counts from disk (never carry forward stale numbers).
  - Verify every referenced file path exists on disk immediately after moves/renames.
  - Enforce `PLAN` <-> `SUMMARY` <-> `VERIFICATION` <-> `REQUIREMENTS` parity in the **same commit** as the code/phase transition.
  - Classify unrunnable hardware/deployment gates honestly as `EXTERNAL` (with exact future commands) or typed `DEFERRED` (written operator sign-off only) — never `PASS`, never hidden, and explicitly preventing inflated `"complete"` / `"1.0-MVP"` claims (`"software-complete; release blocked on EXTERNAL rows"`, `"functionally complete; G02 realism partial"`).

### 5. Explicit Four-Mode Operator Control (`Automated`, `Semi-Automated`, `Ask First`, `Plan-Only`)
- Rather than vague autonomy, each prompt declares its exact decision boundary:
  - **Automated:** Resolve all design questions autonomously; apply open-question defaults and log them; stop only on structural readiness gates.
  - **Semi-Automated:** Stop ONLY at 4 enumerated Decision Checkpoints (scope/requirement change, unresolvable UX/tradeoff conflict, milestone close readiness, explicit operator deferral); resolve everything else autonomously and batch questions (max 1 consolidated set per checkpoint).
  - **Ask First (Asset-Gated):** Pause upfront for asset/visual sign-off without inventing approval; explicitly note that awaiting operator input is a handoff pause, not `goal_report blocked`.
  - **Plan-Only:** Hard prohibition on execution/builds/code; demands patch-ready plans (`file paths`, `anchors`, `signatures`, `wire formats`, `verify commands`, `critical path`) validated by an independent plan-checker before advancing.

### 6. Independent Verification Beyond Unit Tests (Runtime, Visual & Black-Box UX)
- **Fresh Verifier on exact HEAD:** Separate agent reruns every command itself and inspects real outputs (staged bundles, certificates, raw-byte secret redaction, live sim/stack telemetry — explicitly rejecting editor readback/mocks/Playwright-only as runtime proof).
- **UI as First-Class Requirement:** Phase-scoped `UI-SPEC` + reference images only for materially new/changed surfaces + deterministic Playwright capture comparison + explicit visual gap closure.
- **Black-Box "Dumb-Human" UX Review (`INITIAL-IMPL`):** Records real Playwright video flows and sends them (3 runs each, task card only) to an independent vision model acting as a first-day user; real confusion (>= 2/3 runs or DOM-verified) automatically becomes UX fix tasks.

---

## Mapping These Proven Patterns to Harness-Agnostic T3 Code Supervision (No `gsd-core` Dependency)

| Proven Pattern in `prompt.md` | Current Gap in Our T3 Code Prompts | Direct Harness-Agnostic Adaptation (Future Iteration) |
| --- | --- | --- |
| **Thin Coordinator + `STATUS.md` + `<= 20`-line subagent contract** | Some T3 coordinators still read large diffs/logs directly, burning context toward `800–1000` items fast. | Keep coordinators strictly on `STATUS` / `TODO.md` + `git log --oneline -15` + `<= 20`-line worker summaries; delegate code/diff/log reads to workers & verifiers. |
| **Compact `/goal` (`< 10K` chars) pointing to `AGENTS.md`** | Long ad-hoc prompts risk duplicating standing rules or losing closure criteria. | Keep durable repo rules in `AGENTS.md` and use a crisp 7-block `/goal` template: `Mission`, `Mode`, `Coordinator`, `Scope/External`, `Loop`, `Gates`, `Done`. |
| **Explicit 4 Modes (`Automated`, `Semi-Automated`, `Ask First`, `Plan-Only`)** | `02-goal-dispatch.md` and `17A/17B` cover parts of this, but lack a single named Semi-Automated 4-checkpoint contract and `Ask First` asset-approval mode. | Add explicit mode headers + enumerated Decision Checkpoints (batch max 1 question set) when authoring multi-phase `/goal` contracts. |
| **2-Fail Escalation to Re-Research & Re-Plan** | Workers can loop on patches without returning to root-cause research. | Enforce: `Executor` fix resume max `2` fails -> escalate to fresh `Planner`/researcher before any further code edits. |
| **Honest `EXTERNAL` / `PARTIAL` / Typed `DEFERRED` Labels** | Already partially in our fail-closed rubric (`PARTIAL`/`UNVERIFIED`), but not formalized as a structured `EXTERNAL` table with future commands. | Standardize an `EXTERNAL` / `DEFERRED` section in phase `VERIFICATION.md` / `SUMMARY.md` that explicitly blocks bare `"complete"` / `"release-ready"` labels. |
| **Deterministic Pre-Transition Drift Audit** | Covered by `sync-todo.mjs` + `audit-guard.mjs` + `check-test-hygiene.mjs` + `check-internal-ids.mjs` + `check-prod-fixtures.mjs`. | Keep running the deterministic `.mjs` gate suite before every phase/task transition and commit `TODO.md` + `REQUIREMENTS.md` + `IMPLEMENTATION-STATUS.md` in the same commit. |
| **Workstream Directory Isolation + Setup Dirty-Tree Reconciliation** | Parallel T3 worktrees handle code isolation, but shared root docs/uncommitted session outputs can still collide. | Add an explicit `Setup` verifier audit step whenever a branch starts on a dirty/carried-over tree, and enforce explicit-path commits (`never git add -A`). |
| **Black-Box First-Time-User UX Video Review** | Currently we check static screenshots + Playwright assertions. | Optional high-value gate for complex operator UIs (e.g., industrial console or multi-camera dashboard onboarding): record Playwright flows and run an independent black-box usability pass (3x majority rule). |
