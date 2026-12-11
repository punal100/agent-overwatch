# The 5-Scenario Failure & Drift Recovery Taxonomy

Autonomous runs encounter five recurring failure modes, each pairing a **preemptive repository guard** with a **deterministic wakeup action**:

1. **Thrashing on repeated build/test errors:** Preempted by a 2-strike stop-and-diagnose rule in `AGENTS.md`; resolved by external root-cause diagnosis and either an exact in-place fix recipe (`< 3` tries) or a fresh session reset when stack traces have poisoned context.
2. **Glossing over a log clue while brute-forcing locally:** Preempted by research-first triggers; resolved by external upstream documentation lookup and reverting trial-and-error hacks (`setTimeout`, `!important`, lint suppressions).
3. **Drifting from `/goal` constraints or frozen files:** Preempted by executable `audit-guard.mjs` exit codes; resolved by immediate surgical `git checkout` revert and mandatory session rotation so rationalized shortcut bias is wiped.
4. **Partial wins or yak-shaving on a handoff packet:** Preempted by `< 45`-line single-concern packets and an Archive-Last rule; resolved by adversarial pixel/diff verification and a delta-only closure prompt.
5. **Abrupt error, stream drop, or process hang:** Preempted by small atomic commits and data-drive caches; resolved by read-only PID/lock/`git diff` triage before choosing between in-place resume, clean rotation, or pausing wakeups on hard external blockers.
