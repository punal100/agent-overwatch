# goal-research-exp — Autonomous Iterative R&D & Experimentation Loop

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
