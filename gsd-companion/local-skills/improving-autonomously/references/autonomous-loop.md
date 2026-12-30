# Closed-Loop Autonomous Improvement Protocol

On-demand reference for `improving-autonomously`. Follow this sequence during unattended improvement runs to prevent blind edits, interactive stalls, reward hacking, and unbounded loops.

## 1. Empirical Baseline Before Editing

Measure live ground truth on current `HEAD` before proposing any change:

1. **Load One Matching Workflow & Check Workstream Mode:** Load ONLY the single `@opengsd/gsd-core` skill/workflow matching the chosen tier (`gsd-fast`, `gsd-quick`, or `gsd-phase`) via `skill` on OpenCode or `read_file` / MCP `gsd://workflows/<name>.md` on Antigravity.
   Treat `gsd-tools.cjs` as a CLI/JSON black box rather than browsing `gsd-core/` trees, reading `.cjs` sources, or opening extra agent, planner, checker, or template docs inline.
   Check `workstream list --raw` first: keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode, pinning `GSD_WORKSTREAM=<name>` + `--ws <name>` ONLY when `workstream list --raw` shows a real named workstream.
   Verify `git status --short`, `git log --oneline -15`, `.planning/{STATE.md,ROADMAP.md,config.json}`, and `gsd-tools.cjs query state.validate --strict` (`valid === true && scope === "complete"`).
2. **Capture Objective Baseline:** Run existing build, typecheck, and primary test suites to record exact baseline pass/fail counts, timing, and wiring gaps on disk before touching code.
3. **Fresh Compiled-Stack Probing & Fast Transition to Code:** Compare source/lockfile mtimes against built bundles, rebuild stale artifacts, and boot the compiled stack on ephemeral ports (stopping probe servers cleanly via `try`/`finally` once checks finish).
   Run `verifying-live-ui` (when a web UI exists) and harvest `VERIFICATION.md` (`gaps_found`, `human_needed`, `stale`), `WINDOWS.md`, and `/gsd-audit-uat`, then move promptly from baseline repro to implementing fixes, wiring tests, re-verifying on `HEAD`, and committing.

## 2. Partition Automatable Software vs. External Gates

Cluster findings by shared root cause and split every open item cleanly into two buckets:

- **Automatable Software:** Covers UI rendering, layout/clipping, flows, API/runtime wiring, state transitions, concurrency, `backstop`, `PRESENT_BEHAVIOR_UNVERIFIED`, runtime bottlenecks/choking, and codebase complexity bloat.
  Apply the 4-part stretch frame for root-cause leaps, measured 10x latency/throughput/memory gains (distinct from execution-host parallel fan-out across workstreams), and codebase reduction without losing features, verified by before/after benchmarks and full tests until `VERIFICATION.md` passes.
- **External / Operator Gates:** Covers physical hardware HIL, live credentials/OAuth, destructive production approvals, and operator-only gallery sign-offs.
  Record `(gate, reason unrunnable locally, exact unblock command, owner)` in `WINDOWS.md` / `audit-open acknowledge` and keep draining open automatable software items.

Report both counts separately on every cycle (`Automatable Software: X/Y` vs `External / Operator Gates: Z`).

## 3. Non-Interactive Self-Creation Ladder

Use strictly non-interactive native commands inside unattended loops (reserving interactive `/gsd-quick --discuss --validate`, `--full`, `/gsd-verify-work`, and `/gsd-add-tests` for human-present sessions):

- **Tier 3 (`1-2` files, `<= 3` edits):** `/gsd-fast "<fix + wired regression test>"`.
- **Tier 2 (`2-5` files, scoped fix, or tests):** Run `/gsd-quick --validate "<task>"` (`--research --validate` or `/gsd-quick-batch --validate`).
  Replace interactive `/gsd-add-tests` by inspecting `*-SUMMARY.md` changed files and authoring permanent wired tests via `/gsd-quick --validate`.
- **Tier 1 (cross-layer feature, stretch leap, or defect cluster):** Self-create via `/gsd-phase "<title>"` (or `--insert <N>`).
  Run `/gsd-spec-phase <N> --auto` -> `/gsd-discuss-phase <N> --auto` -> `/gsd-ui-phase <N> --auto` (if UI) -> `/gsd-plan-phase <N> --auto --no-reversibility-gates --tdd` -> `/gsd-execute-phase <N> --no-transition` -> `/gsd-code-review <N> --fix --auto`.
- **Unclear Root Cause:** Run read-only `/gsd-debug --diagnose` before patching code.

## 4. Fix Failures First, Re-Verify on `HEAD` & Enforce Hard Bounds

- **Fix Failing Root Causes Before Broad Sweeps:** Land and test targeted code patches (plus focused unit/contract assertions) for every identified failing root cause BEFORE re-running broad multi-minute E2E sweeps.
- **Re-Verify on Current `HEAD`:**
  - Route `stale` or updated phases to `/gsd-execute-phase <N> --no-transition` to regenerate `VERIFICATION.md` with fresh `covered_digest` on `HEAD`.
  - Route `gaps_found` to `/gsd-plan-phase <N> --gaps --auto` -> `/gsd-execute-phase <N> --gaps-only --no-transition` -> `/gsd-audit-fix --max 10 --severity all`.
  - Verify external proof bars independently on disk (`edit: deny` read-only verifier where possible), confirm `gsd-tools check verify-failure-directions <N> --raw`, and use concise technical Conventional Commits (`type(scope): summary`) describing only the code or doc change.
- **Hard Round Bounds & Honest Shortfalls:**
  - Cap identical-signature fix retries at **max `2`** before escalating to `/gsd-debug --diagnose` or a fresh Planner.
  - Cap `/gsd-ui-review` polish rounds at **max `2`**; merge promptly at `0 P0 / 0 P1`.
  - Load [`feasibility-and-circuit-breakers.md`](feasibility-and-circuit-breakers.md) for pre-run feasibility checks, first-class `INFEASIBLE` exits, `K=2` no-progress halts, outcome-over-utilization, and window closeout hygiene.
  - Honor the caller's cycle/time budget strictly. When a stretch leap fails its external proof bar or a cap hits with gaps open, stop cleanly and report exact verified shortfalls, failing commands, and concrete next steps rather than softening criteria.
  - **Conditional Final Report:** Submit `goal_report` `complete` when registered; otherwise end with a concise summary of Automatable vs External counts and verified `HEAD` proof.
