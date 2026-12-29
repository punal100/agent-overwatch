# goal-semi — Semi-Automated GSD Delivery (Decision & EXTERNAL Checkpoints)

**When to use:** Pure 1-click semi-automated `@opengsd/gsd-core` delivery inside a workstream-isolated T3 Code thread running Step-1 native workflow loading while pausing cleanly at spec/discussion approvals, scope-shifting gaps, milestone closes, and `EXTERNAL` gates.

```text
/goal # Mission -- Semi-Automated GSD Delivery
Deliver incomplete requirements via native `@opengsd/gsd-core` while pausing at explicit operator decision and `EXTERNAL` checkpoints. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md` (sole sprint/wave authority), and standing `.agents/local/checklist.md` (`<= 16 KB`/shard via root pointer or `docs/reference/standing-checklist.md`; zero status overwrites).

# Step 0 -- Resume, Pinning & Idle-Worktree Guard
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; confirm worktree idle/settled (`1` writer/worktree, `1` on root, ephemeral ports).
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`; keep root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` Coordinator-owned on feature branches.
- On dirty tree, fresh RO verifier audits/commits/reverts carried-over edits first; batch checkpoint questions into one crisp decision block.

# Step 1 -- Load Native GSD Workflow First
- OpenCode: `skill` (`gsd-progress`, `gsd-autonomous`, or active phase skill) + `@`-ref `.md`; Antigravity: `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.

# Explicit Operator Checkpoints (Pause Here)
1. **Spec & Discussion Sign-Off:** After `/gsd-spec-phase` (`ambiguity <= 0.20`, Step `5.5` edge + Step `5.6` must-NOT) and `/gsd-discuss-phase` (`D-NN`, `## Deferred Ideas`), pause on unresolved product, architecture, cost, or breaking tradeoffs.
2. **Scope-Shifting Gap:** Pause if `/gsd-verify-work` uncovers a gap changing scope, contract, or priority.
3. **Milestone Close & Deferral:** Present `/gsd-audit-milestone` + `init manager` before `/gsd-complete-milestone`; register deferrals via `audit-open acknowledge --category ... --milestone ...` + target flag.
4. **`EXTERNAL` Gate:** Pause and classify non-local gates honestly as `EXTERNAL` (gate, reason, unblock command, owner).

# Per-Phase Execution, Clean Commits & Verification Loop
1. Drive approved phases via `/gsd-progress --next --auto` or `/gsd-autonomous --only N --text` (`discuss -> ui-phase -> plan -> execute -> code-review -> verification routing -> ui-review`, advancing on `passed`; invoke `/gsd-verify-work` for interactive UAT; `Context7`/`ctx7` -> official docs -> `websearch`, wired `tests/`).
2. Confirm `.planning/config.json` sets `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}`, `skip_discuss: false`.
3. Use technical Conventional Commits omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers. Require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `fails_when`, and `state.validate --strict` (`valid === true && scope === "complete"`). Auto-route `gaps_found -> /gsd-plan-phase N --gaps -> /gsd-execute-phase N --gaps-only -> /gsd-audit-fix` (fresh Planner after 2 fails). Treat `could_not_look` as `NOT RUN`; clean `git status --short`; submit `goal_report` `complete`.

Done when: Step-1 workflow loads, checkpoints resolve, `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gaps_found` loops close, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, and `goal_report` pass.
```
