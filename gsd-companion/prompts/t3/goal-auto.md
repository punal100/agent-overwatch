# goal-auto — Automated GSD Delivery

**When to use:** Pure 1-click full autonomous `@opengsd/gsd-core` phase delivery inside a workstream-isolated T3 Code thread running the complete spec -> discuss -> plan -> execute -> verify lifecycle with live probing and continuous merge readiness.

```text
/goal # Mission -- Automated GSD Delivery
Deliver incomplete requirements end-to-end through native `@opengsd/gsd-core` workflows following repo `AGENTS.md`, `gsd-local-orchestrator`, and gitignored `.agents/local/checklist.md` (`<= 6 KB`).

# Step 0 -- Resume, Workstream Pinning & Dirty-Tree Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root repo pointer in worktrees.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` inside a workstream; keep root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` untouched on feature branches (`workflow.use_worktrees: false`).
- On a dirty tree, run a fresh read-only verifier to audit, commit, or revert carried-over edits before starting. Keep `1` writer per worktree and absorb bulk reads in subagents (`<= 20`-line summaries).

# Step 1 -- Full Native GSD Lifecycle (Zero Bypass)
Confirm `.planning/config.json` enables `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, and `ui_interaction_capture` with `skip_discuss: false` and `claude_md_assembly.mode: "link"`. For each incomplete phase (`/gsd-mvp-phase` + `--chunked` for oversized slices):
1. Run `/gsd-spec-phase` (ambiguity `<= 0.20`, Step `5.5` edge + Step `5.6` must-NOT exclusions).
2. Run `/gsd-discuss-phase` locking `D-NN` decisions, canonical refs, `## Deferred Ideas`, and `DISCUSSION-LOG.md`.
3. Run `/gsd-plan-phase` using `Context7`/`ctx7` -> official docs -> `websearch` (binary verify commands + falsifiable `fails_when`) and require `gsd-plan-checker` (Dims `7`/`7b`/`11`) to pass with zero blockers.
4. Run `/gsd-execute-phase` (`1` writer, atomic explicit-path commits, live production wiring with zero closure-only shortcuts, graduating `.cache/` checks into primary-runner and CI-wired `tests/`).
5. Run `/gsd-verify-work` + live Primary `1 -> N` E2E and exploratory probing where user-facing (`0 P0 / 0 P1` continuous-merge readiness, max `2` visual-critic rounds, local `.cache/e2e-media/` captures untracked). Close gaps via `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only`; after 2 failed attempts on one issue, bisect diff and escalate to a fresh Planner.

# Step 2 -- Drift Audit, Checklist Refresh & `goal_report`
Confirm YAML `status:` on `VERIFICATION.md`, `check verify-failure-directions` (`fails_when`), `state.validate --strict` returning `valid === true && scope === "complete"`, clean `git status --short`, and refreshed `<= 6 KB` `.agents/local/checklist.md`. Record non-local hardware/service gates honestly as `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows` while open). Submit `goal_report` `complete` with exact commit SHAs, test outputs, and `EXTERNAL` rows (`blocked` solely on external blockers).

Done when: `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` (`gsd-plan-checker` green) -> `/gsd-execute-phase` -> `/gsd-verify-work`, live wiring + Primary `1 -> N` E2E proof, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, `<= 6 KB` checklist refresh, clean `git status --short`, and `goal_report` pass on current `HEAD`.
```
