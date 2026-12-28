# goal-semi — Semi-Automated GSD Delivery (Decision & EXTERNAL Checkpoints)

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery inside a workstream-isolated T3 Code thread that pauses cleanly at `/gsd-spec-phase` / `/gsd-discuss-phase` approvals, scope-shifting gaps, milestone closes, and `EXTERNAL` gates.

```text
/goal # Mission -- Semi-Automated GSD Delivery
Deliver incomplete requirements through native `@opengsd/gsd-core` workflows while pausing cleanly at explicit operator decision and `EXTERNAL` checkpoints. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md` (`<= 6 KB`).

# Step 0 -- Resume, Pinning & Dirty-Tree Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` inside a stream; keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` untouched on feature branches (`workflow.use_worktrees: false`).
- On a dirty tree, run a fresh read-only verifier to audit, commit, or revert carried-over edits before starting. Keep `1` writer per worktree and batch checkpoint questions into one crisp decision block.

# Explicit Operator Checkpoints (Pause Here)
1. **Spec & Discussion Sign-Off:** After `/gsd-spec-phase` (ambiguity `<= 0.20`, Step `5.5` edge + Step `5.6` must-NOT probes) and `/gsd-discuss-phase` (`D-NN` decisions, `## Deferred Ideas`), pause for approval whenever unresolved product, architecture, cost, or breaking tradeoffs exist.
2. **Scope-Shifting Verification Gap:** Pause if `/gsd-verify-work` uncovers a gap requiring scope, contract, or priority changes.
3. **Milestone Close & Typed Deferral:** Present `/gsd-audit-milestone` + `init manager` before `/gsd-complete-milestone`, registering approved deferrals via `audit-open acknowledge --category ... --milestone ...` plus required target flag.
4. **`EXTERNAL` Hardware/Service Gate:** Pause and classify unrunnable non-local gates honestly as `EXTERNAL` (gate, reason, exact unblock command, owner).

# Per-Phase Execution & Truthful Verification
1. Run `/gsd-plan-phase` using `Context7`/`ctx7` -> official docs -> `websearch`, locking binary verify commands and falsifiable `fails_when` (`check verify-failure-directions`), and require `gsd-plan-checker` (Dims `7`/`7b`/`11`) to pass.
2. Run `/gsd-execute-phase` (`1` writer, live production wiring, graduating `.cache/` checks into primary-runner and CI-wired `tests/`).
3. Run `/gsd-verify-work` with native probing (`deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`), valid YAML `status:` on `VERIFICATION.md`, and `state.validate --strict` returning `valid === true && scope === "complete"`. After 2 failed fix attempts on one issue, bisect diff and escalate to a fresh Planner.
4. Refresh `<= 6 KB` `.agents/local/checklist.md`, confirm clean `git status --short`, and submit `goal_report` `complete` with exact commit SHAs, verified outputs, and honest `EXTERNAL` rows (`blocked` solely on external blockers).

Done when: checkpoints resolve cleanly, `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` -> `/gsd-execute-phase` -> `/gsd-verify-work` pass with `state.validate --strict` (`valid === true && scope === "complete"`) and `fails_when`, checklist is refreshed, and `goal_report` is submitted.
```
