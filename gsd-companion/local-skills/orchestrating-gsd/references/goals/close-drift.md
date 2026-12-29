# close-drift -- Audit & Close Verification, Wiring & Planning Drift

**When to use:** Pure 1-click audit and closure of open verification drift, stale receipts, wiring gaps, and `.planning/` state drift inside a T3 Code thread.

```text
/goal # Mission -- Close Verification & Planning Drift
Audit and close all open verification, wiring, CI-baseline, and `.planning/` drift on current `HEAD` following `AGENTS.md`, `orchestrating-gsd`, `improving-autonomously`, `.planning/STATE.md`, and `.agents/local/checklist.md`.

# Step 0 -- Ground Truth & Drift Inventory
- Load native GSD workflow first: OpenCode `skill` (`gsd-audit-fix` + `gsd-health`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/antigravity/gsd-core/workflows/audit-fix.md` + `SKILL.md` or MCP `gsd://workflows/audit-fix.md`.
- Run `git status --short`, `git log --oneline -15`, `gsd-tools.cjs query state.validate --strict`, `validate health`, `audit-open`, and inspect `VERIFICATION.md` across active phases (`stale`, `gaps_found`, `human_needed`, `missing`).

# Step 1 -- Close All Automatable Drift
1. Repair `.planning/` state drift cleanly via `state sync --verify`, `state sync`, or `/gsd-health --repair --backfill`.
2. Partition open items strictly into Automatable Software vs External / Operator Gates (`improving-autonomously`).
3. Fix failing root causes and wire permanent tests BEFORE re-running broad sweeps: route `1-2` file fixes to `/gsd-fast`, scoped `2-5` file fixes or tests to `/gsd-quick --validate`, and unclear root causes to `/gsd-debug --diagnose`.
4. Route `stale` receipts to `/gsd-execute-phase N --no-transition` and `gaps_found` to `--gaps --auto` -> `--gaps-only --no-transition` -> `/gsd-audit-fix --max 10 --severity all`.

# Step 2 -- Verify on HEAD & Report
- Use concise technical Conventional Commits (`type(scope): summary`) describing only the code or documentation change.
- Confirm `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `state.validate --strict` (`valid === true && scope === "complete"`), green build/tests, and clean `git status`.
- Submit `goal_report` `complete` when registered; otherwise end with a concise summary of Automatable vs External counts and verified proof.

Done when: all automatable drift is closed and re-verified on `HEAD` with fresh receipts and final summary or `goal_report` is emitted.
```
