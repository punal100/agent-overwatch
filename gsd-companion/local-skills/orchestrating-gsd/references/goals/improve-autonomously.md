# improve-autonomously -- Closed-Loop Autonomous GSD Self-Improvement

**When to use:** Autonomous `@opengsd/gsd-core` improvement with 4-part stretch framing, 10x perf/codebase reduction, and external proof (edit Line 2).

```text
/goal # Mission -- Closed-Loop Autonomous Improvement
Scope: [FULL_APP_OR_WORKSTREAM] | Workstream: [NAMED_WORKSTREAM_OR_FLAT]

Run a closed-loop `@opengsd/gsd-core` cycle across Line-2 scope following `AGENTS.md`, `improving-autonomously`, `verifying-live-ui`, `orchestrating-gsd`, `.planning/STATE.md`, and `.agents/local/checklist.md`.

# Step 0 -- Load & Baseline
- Load `improving-autonomously`, `verifying-live-ui`, `orchestrating-gsd`, and ONLY one tier workflow (`gsd-fast`, `gsd-quick`, `gsd-phase`); treat `gsd-tools.cjs` as a black box rather than reading `gsd-core/` `.cjs` or extra docs.
- Check `workstream list --raw`: keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode; pin `GSD_WORKSTREAM` + `--ws` only for a named stream. Verify idle worktree (1 writer, ephemeral ports) and `HEAD` baseline.

# Step 1 -- Probe, Partition & Stretch
1. Boot fresh compiled stack on ephemeral ports, run `verifying-live-ui` (if UI), stop probe servers cleanly, and inspect `VERIFICATION.md` + `WINDOWS.md`.
2. Split findings into Automatable Software vs External / Operator Gates.
3. Apply 4-part stretch framing (Tame Ceiling -> 10x Stretch Lever -> Hard Invariants -> External Proof Bar) for root-cause leaps, 10x perf (fixing choking), and codebase reduction without losing features (before/after benchmarks + green tests).

# Step 2 -- Non-Interactive Fixes & Verification
1. Move promptly from baseline repro to edits, wired tests, and commits via one tier: `/gsd-fast` (`1-2` files), `/gsd-quick --validate` (`2-5` files / `*-SUMMARY.md` tests), `/gsd-phase` -> `--auto`, or `/gsd-debug --diagnose`.
2. Fix failing root causes, wire permanent tests, and update `VERIFICATION.md` BEFORE broad sweeps.
3. Route `stale` -> `/gsd-execute-phase N --no-transition`; `gaps_found` -> `--gaps --auto` -> `--gaps-only --no-transition` -> `/gsd-audit-fix --max 10 --severity all` (max `2` retries, `2` polish rounds).

# Step 3 -- Commit & Report
- Use Conventional Commits (`type(scope): summary`). Verify `VERIFICATION.md` (`passed` + `covered_digest`), `state.validate --strict`, `fails_when`, and clean `git status`.
- Submit `goal_report` when registered; else emit Automatable vs External counts and verified proof.

Done when: automatable gaps close with code, wired tests, and proofs on `HEAD`, receipts pass, and summary or `goal_report` is emitted.
```
