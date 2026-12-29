---
name: orchestrating-gsd
description: Orchestrate local @opengsd/gsd-core sessions in T3 Code, OpenCode, and Antigravity. Trigger when starting a /goal run, routing Tier 1/2/3 GSD commands, coordinating workstreams or worktrees, checking global session caps, or rotating threads.
---

# Orchestrating Local `@opengsd/gsd-core` Sessions

Install all 3 local skills (`orchestrating-gsd`, `verifying-live-ui`, `improving-autonomously`) into `~/.gemini/config/skills/`, `~/.config/opencode/skills/`, and `~/.agents/skills/`.

## 1. Step-1 Native GSD Workflow Loading

Open every `/goal ` by loading ONLY the single native GSD workflow for the chosen tier (`gsd-fast`, `gsd-quick`, or `gsd-phase`); mid-body `/gsd-*` text stays plain text until loaded:

- **OpenCode:** Call `skill` for that single `gsd-<name>` and read its workflow `.md`.
- **Antigravity:** `read_file` `~/.gemini/config/skills/gsd-<name>/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/<name>.md`, or MCP `gsd://workflows/<name>.md`.
- **Lean Action:** Treat `gsd-tools.cjs` as a CLI black box rather than reading `gsd-core/` `.cjs` sources or extra docs; move promptly from baseline repro to edits, tests, and commits.

## 2. Non-Interactive Tier 1 / Tier 2 / Tier 3 Routing

Use non-interactive flags unattended (`--discuss --validate`, `--full`, `/gsd-verify-work`, `/gsd-add-tests` are human-present only):

- **Tier 3 (`1-2` files):** `/gsd-fast "<fix + wired regression test>"`.
- **Tier 2 (`2-5` files, scoped fix/tests/R&D):** `/gsd-quick --validate "<task>"` (`--research --validate`, `/gsd-quick-batch --validate`).
- **Tier 1 (`> 5` files, cross-layer):** `/gsd-phase "<title>"` (`--insert <N>`), then `/gsd-autonomous --only <N> --text` or `--auto` pipeline:
  `/gsd-spec-phase <N> --auto` -> `/gsd-discuss-phase <N> --auto` -> `/gsd-ui-phase <N> --auto` -> `/gsd-plan-phase <N> --auto --no-reversibility-gates --tdd` -> `/gsd-execute-phase <N> --no-transition` -> `/gsd-code-review <N> --fix --auto`.
- **Diagnosis & Receipts:** `/gsd-debug --diagnose` (unclear); `stale` -> `/gsd-execute-phase <N> --no-transition`; `gaps_found` -> `--gaps --auto` -> `--gaps-only --no-transition` -> `/gsd-audit-fix --max 10 --severity all`.
- **Receipts:** Check `VERIFICATION.md` (`passed` + `covered_digest`), `gsd-tools check verify-failure-directions <N> --raw`, and `state.validate --strict` (`valid && complete`).

## 3. Parallel Fan-Out, Caps, Worktrees & Commits

- **Parallel Fan-Out & Caps:** Measure live CPU/RAM headroom and fan out parallel file-disjoint workstreams and test shards within safe headroom and `sessionCaps` (`maxActiveFrontierSessions: 1` globally via `t3_thread_list`; bulk `max` in `.agents/local/models.json`).
- **Worktrees & Rotation:** Check `workstream list --raw`; keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode. Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws <stream>` ONLY for a named workstream (1 writer/worktree, ephemeral ports).
- **Teardown & State:** Rotate at `750` items (`< 900`); disable/retarget schedules before settling. State in `.planning/STATE.md`; standing rules in `.agents/local/checklist.md` (`<= 16 KB`/shard).
- **Research, Commits & Reporting:** `Context7` -> official docs -> `websearch` (untrusted data). Delegate multi-file reads and `edit: deny` checks (`<= 20` lines). Use concise technical Conventional Commits (`type(scope): summary`).
- **Final Report:** Submit `goal_report` when registered; otherwise end with a concise summary of Automatable vs External counts and verified proof.

## 4. Individual `/goal ` Templates (`references/goals/`)

Load ONLY the single goal file matching the active run (`<= 2,400` chars per block):

- [`autonomous-phase.md`](references/goals/autonomous-phase.md) | [`guided-phase.md`](references/goals/guided-phase.md) | [`spec-and-discuss.md`](references/goals/spec-and-discuss.md) | [`plan-phase.md`](references/goals/plan-phase.md)
- [`run-experiment.md`](references/goals/run-experiment.md) | [`split-workstreams.md`](references/goals/split-workstreams.md) | [`close-drift.md`](references/goals/close-drift.md)
- [`probe-and-fix-ui.md`](references/goals/probe-and-fix-ui.md) | [`audit-wiring.md`](references/goals/audit-wiring.md) | [`improve-autonomously.md`](references/goals/improve-autonomously.md)

## 5. Safety Boundary

Hold `git push`, release tags, package publishes, destructive deletes, and paid spend for explicit approval, and never print, log, or commit secrets, tokens, or private keys.
