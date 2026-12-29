# launch-experiment — Launch Isolated Time-Boxed R&D Experiment

**When to use:** Launching a bounded, isolated R&D experimentation workstream after verifying blocking production gates are clear and locking an empirical baseline on `HEAD` (edit Line 2).

```text
@LocalPC @T3 Code @supervising-cockpit
Hypothesis: [EXPERIMENT_QUESTION] | Budget: [MAX_RUNS_OR_TIME]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Launch a time-boxed experiment testing Line-2 Hypothesis within Line-2 Budget.

1. **Check Priority Gates & Fleet:** Confirm blocking production, wiring, and verification gates on `HEAD` are clear, check global `t3_thread_list` (`maxActiveFrontierSessions: 1`), and verify an isolated `exp-` worktree is idle.
2. **Dispatch `run-experiment`:** Launch plain column-0 `run-experiment` (`<= 2,400` chars) with verbatim `modelSelection`, requiring Step-1 native loading, empirical baseline capture on `HEAD`, and a `/gsd-quick --research --validate` contract.
3. **Capture & Bound:** Require cited before/after results in evergreen `docs/research/`, enforce Line-2 Budget strictly, and hold `git push`, merges, tags, and paid spend for approval.

Open with `Verified against:` (short `HEAD` SHA, gate check, isolated worktree, full thread ID) and state stop criteria and budget.

Done when: `run-experiment` is `running` in an isolated worktree with baseline and budget rules confirmed under `Verified against:`.
```
