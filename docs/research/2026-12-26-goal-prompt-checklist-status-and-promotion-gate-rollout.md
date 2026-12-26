# Research Brief — `goal-prompt.mjs`, `CHECKLIST.md`, `STATUS.md` Rollup, Promotion Gate & `_Prompts/` `v11` Rollout

- **Date (UTC):** `2026-12-26` (authored `2026-12-25T20:30Z`)
- **Scope:** Cross-project supervision & harness workflow standardization (`_AI/_Prompts/` `v11`, `_AI/_Web-Skills/` `v9`; `agent-overwatch` repo code parked on `feat/v1.5.0` per `P41`–`P44`)
- **Authority:** `operator-words.md` (`P41`–`P44`), [`2026-12-25-trusted-goal-patterns-analysis.md`](2026-12-25-trusted-goal-patterns-analysis.md), [`2026-12-25-operator-trusted-goal-prompts-reference.md`](2026-12-25-operator-trusted-goal-prompts-reference.md)

---

## 1. Problem Solved

Earlier autonomous supervision cycles suffered from four recurring operational drift modes:
1. **Prompt bloat & drift during handoffs/rotations:** Hand-authored `/goal` prompts accumulated chat history and duplicated policy prose, while forgetting critical recurring invariants (such as checking idle remote VMs before queuing local runs).
2. **Unpromoted verbatim directives:** Human directives logged into `operator-words.md` could age out into `operator-words-archive/` without landing in `REQUIREMENTS.md`, `PROMPT-INFERENCES.md`, or `docs/progress/todos/pending/`.
3. **Split-brain assumptions & stale progress snapshots:** Active assumptions drifted between `docs/reference/requirements/assumptions.md` and `docs/progress/PROMPT-INFERENCES.md`, while per-TODO runtime status lacked a single deterministic rollup.
4. **Late docs & visual verification gaps:** Docs drifted behind code commits, and visual/UI/3D tasks were occasionally marked `DONE` without a fresh independent visual audit.

---

## 2. Finalized Rollout Architecture

### A. Deterministic Zero-Bloat `/goal` Assembler (`scripts/agent/goal-prompt.mjs`)
- Pure ESM, zero runtime dependencies, 7-bit ASCII, Node.js `>= 20`, tested by `goalPrompt.test.mjs` (`4/4` passing across Windows/Linux/macOS).
- Supports four co-located role templates under `scripts/agent/templates/`:
  - `coordinator.md` (with `--rotated` cold-start block for zero-bloat session rotation)
  - `worker.md` (`--todo <slug>` required)
  - `verifier.md` (`--todo <slug>` required; fail-closed `0 P0 / 0 P1` `READY_TO_MERGE` verdict)
  - `visual-auditor.md` (read-only live-data visual/UI/3D/render & Drive gallery verifier)
- Fails closed on missing required disk ledgers (`AGENTS.md`, `docs/progress/{CHECKLIST,STATUS,TODO,REQUIREMENTS}.md`), invalid or traversal `--todo` slugs, unresolved `{{...}}` placeholders, missing column-0 `/goal `, or prompts exceeding `--max-chars` (default `4,500`).

### B. Standing Operational Checklist (`docs/progress/CHECKLIST.md`) + `coordinator.md`
- Evaluated on Turn 1, after every rotation/compaction, and before every dispatch wave.
- Combines cross-project standing invariants with custom directives mined from each repository's `operator-words.md`:
  1. **Compute, VM & Accelerator Utilization:** Inspect live VMs/hosts before dispatching; keep remote accelerators utilized and the local workstation reserved; preserve production quality/VRAM with clean CPU RAM overflow offload on test hosts.
  2. **Fleet, Worktree & Queue Discipline:** File-disjoint worktrees, Max-1 Queue & Steer-vs-Spawn, immediate local merges on `0 P0 / 0 P1`, drain-to-zero rotation (`warn: 800 / drain: 900 / cap: 1,000` via `goal-prompt.mjs --role coordinator --rotated`).
  3. **Docs Updating & Promotion Parity:** Explicit standing checklist item and coordinator loop step requiring same-commit updates across `REQUIREMENTS.md`, `PROMPT-INFERENCES.md`, `TODO.md`, per-TODO `status.md`, `STATUS.md`, `CHECKLIST.md`, `docs/README.md`, and `AGENTS.md`, promoting every `P<NNN>` via `--tracked-in` (zero `PENDING_PROMOTION`), and mirroring `docs/` single-flight (`--exclude "/decisions/**" --exclude "/releases/**"`) at clean milestones.
  4. **Visual Auditing (`--role visual-auditor`):** Explicit standing checklist item and coordinator loop step requiring a fresh read-only visual auditor (`node scripts/agent/goal-prompt.mjs --role visual-auditor --mode plan-only`) to inspect real live-data visual/UI/3D/render proofs directly on exact `HEAD` before declaring visual tasks `DONE`.
  5. **Hard Safety Boundaries:** Local commits only (never push, merge to default branch, tag releases, delete user data, or spend paid quota without explicit approval).

### C. Per-TODO `status.md` + Rolled-Up `STATUS.md`
- Each pending task folder (`docs/progress/todos/pending/<slug>/`) holds `todo.md` (`<= 4 KB`), optional lean `research.md` and `plan.md` (`<= 8 KB` each), and live `status.md` (exact `HEAD`, commands run, host/VM used, honest `DONE`/`PARTIAL`/`EXTERNAL`/`UNVERIFIED` classifications).
- `sync-todo.mjs --write` rolls up per-TODO `status.md` files into a single concise `docs/progress/STATUS.md` alongside `TODO.md` so coordinators and rotated successors read current truth in one pass.

### D. Mechanical `P<NNN>` `--tracked-in` / `PENDING_PROMOTION` Gate & Single `PROMPT-INFERENCES.md`
- `record-prompt.mjs` attaches `- **Tracked in:** <ids>` to every newly recorded `P<NNN>` entry and defaults to `PENDING_PROMOTION` when omitted.
- `sync-todo.mjs --check` fails closed whenever any active `P<NNN>` carries `PENDING_PROMOTION` or points to a missing requirement/inference/TODO target, guaranteeing verbatim directives are promoted in the same commit.
- `docs/progress/PROMPT-INFERENCES.md` (+ `inferences/`) is the single active assumptions/inferences store; `docs/reference/requirements/assumptions.md` remains a lightweight compatibility pointer only.

---

## 3. Global `_AI/_Prompts/` `v11` Rollout (`00`–`20`)

Prior `v10` was archived intact under `_AI/_Prompts/archive/v10/` (`v1`–`v10` preserved) and live `_AI/_Prompts/` was upgraded to `v11` (`31` standalone prompt files, 1:1 parity in `ALL-PROMPTS.md`, synced alongside `_AI/_Web-Skills/` `v9`):
- **`18A` (`18a-launch-checklist-coordinator.md`):** Builds and launches an autonomous T3 coordinator via `goal-prompt.mjs --role coordinator --mode automated` anchored to `CHECKLIST.md`, `STATUS.md`, `TODO.md`, `REQUIREMENTS.md`, and `operator-words.md`.
- **`18B` (`18b-zero-bloat-session-rotation.md`):** Executes drain-to-zero rotation (`todos/pending/<slug>/status.md` -> `sync-todo.mjs --write` + `--check` -> `goal-prompt.mjs --role coordinator --rotated` -> confirm successor `running` -> drain stale queues -> settle predecessor).
- **`19` (`19-checklist-docs-and-promotion-refresh.md`):** Strictly docs-only hygiene refresh across `CHECKLIST.md`, `STATUS.md`, `PROMPT-INFERENCES.md`, `REQUIREMENTS.md`, `TODO.md`, `todos/`, `AGENTS.md`, and `operator-words.md` (100% `--tracked-in` parity) + single-flight Drive mirror.
- **`20` (`20-bootstrap-project-workflow-kit.md`):** Standardizes/bootstraps any project repo onto `goal-prompt.mjs` + 4 role templates, custom-tailored `CHECKLIST.md` mined from its `operator-words.md`, `STATUS.md` rollup, `--tracked-in` promotion gate, single `PROMPT-INFERENCES.md`, and `AGENTS.md`.

---

## 4. Adoption Status & Next Step (Parked Boundary)

- Active production projects adopt `goal-prompt.mjs`, custom-tailored `CHECKLIST.md`, `STATUS.md`, `--tracked-in`, and single `PROMPT-INFERENCES.md` directly via `_AI/_Prompts/` `v11` (`18A`–`20`).
- Per operator directives `P41`–`P44`, `agent-overwatch` source code, tests, scripts, and harness templates remain intentionally parked on `feat/v1.5.0` until the operator explicitly authorizes porting the `v11` kit into `agent-overwatch` and running the `V15-12` release critic gate.
