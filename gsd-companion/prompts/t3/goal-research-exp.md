# goal-research-exp — Autonomous Iterative R&D & Experimentation Loop

**When to use:** Autonomous iterative research, forensic code-gap auditing, sandboxed experimentation, and benchmark-driven hypothesis iteration inside a dedicated `exp-` GSD workstream and isolated T3 worktree (edit only Line 2 `Workstream:`, `Hypothesis:`, and `Metric:`).

```text
/goal # Mission — Autonomous Iterative R&D & Experimentation Loop
Workstream: [exp-topic] | Hypothesis: [HYPOTHESIS_OR_GAP] | Metric: [TARGET_METRIC]

Run an iterative `@opengsd/gsd-core` R&D loop for the Line-2 hypothesis inside the Line-2 `exp-` stream until the Line-2 metric verifies or budget ends. Follow `AGENTS.md` Layer-1 rules (3-tier research, Thin-Coordinator, atomic commits, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 0 — Workstream Isolation, Resume & Dirty-Tree Guard
- Cold resume from stream `STATE.md` + `git log --oneline -15`; read `.agents/local/` via root pointer.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` to the Line-2 stream and pass space-form `--ws` on every GSD call; use the assigned disjoint phase band and stream `config.json` (`use_worktrees: false`, `pr_strict: true`), preserving root `.planning/` (`PROJECT.md`, `STATE.md`, `config.json`, `active-workstream`, `spikes/`) and sibling streams untouched.
- **Dirty-Tree Guard:** On dirty startup tree, run a fresh RO Verifier subagent to audit and commit/revert carried-over files first. Keep `1` writer/worktree; rerun missing/garbled subagents; confine scratch strictly to `.cache/research-exp/` or remote GPU scratch.

# Phase A — Forensic Code-Gap & Requirements Audit
Audit live runtime code line-by-line against active + archived `docs/reference/requirements/operator-words*.md` shards and evergreen `docs/research/`. Classify each requirement as `SUPERSEDED`, `PRESENT & WIRED`, or `MISSING/UNWIRED` with file/symbol evidence.

# Phase B — Research & Hypothesis Design
Run 3-tier research (`Context7`/`ctx7` -> official docs -> `websearch`), record baseline vs Line-2 target metric, and author falsifiable A/B/C hypotheses with binary criteria, rollback points, and honest `EXTERNAL` tags for non-local hardware/remote gates.

# Phase C — Auto-Plan -> Execute -> Benchmark -> Verify
1. Seed hypothesis phases in the Line-2 stream (split via `/gsd-mvp-phase` + `--chunked`, or run `/gsd-quick-batch --research --validate --ws` for parallel A/B/C variants).
2. Execute (`1` writer) and run sandboxed benchmarks in `.cache/research-exp/` or remote GPU scratch (verify live `nvidia-smi` PIDs + `/tmp/*gpu*.lock` on GPU runs).
3. Grade via fresh RO Verifier writing YAML `status:` on `VERIFICATION.md` + honest `EXTERNAL` rows; run `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) after `model_overrides`. Apply **2-Fail Breaker** after 2-3 failures via fresh Planner.

# Phase D — Keep / Revert / Iterate
1. Revert losing hypotheses cleanly via `/gsd-undo --phase` with `--ws`; commit winners atomically (`git add` explicit paths; clean `git status --short`).
2. Write verified numbers, citations, and dead ends into evergreen `docs/research/` (updating `docs/research/README.md`), emit patch-ready `PLAN.md` + next hypothesis phase, and loop until target metric verifies or budget ends.
3. Mark winning branch ready for `/gsd-pr-branch` (`planning.pr_strict: true`) or clean `main` merge (hold `git push` and default-branch merge for approval).

# `goal_report`
Submit `goal_report` `complete` with code-gap classification, baseline-vs-final metrics, commits, research paths, `EXTERNAL` rows, and merge-ready status; `blocked` solely on external blockers.

Done when: forensic gap audit, sandboxed benchmark loop, YAML `status:` `VERIFICATION.md`, evergreen `docs/research/` report, clean `git status --short`, and `goal_report` finish with root `.planning/` untouched.
```
