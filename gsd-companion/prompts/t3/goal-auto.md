# goal-auto — Automated GSD Delivery

**When to use:** Pure 1-click full autonomous `@opengsd/gsd-core` phase delivery inside a workstream-isolated T3 Code thread running Step-1 native workflow loading, single native orchestrator execution, mandatory verification receipts, and `--gaps`/`--gaps-only` correction loops.

```text
/goal # Mission -- Automated GSD Delivery
Deliver incomplete requirements end-to-end via native `@opengsd/gsd-core` following `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md` (sole sprint/wave authority), and standing nitpicks at `.agents/local/checklist.md` (`<= 16 KB`/shard via repo-root pointer or `docs/reference/standing-checklist.md`; zero status overwrites).

# Step 0 -- Resume, Pinning & Idle-Worktree Guard
- Resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; confirm worktree idle/settled (`1` writer/worktree, `1` on root, ephemeral ports).
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws` inside a stream; leave root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` Coordinator-owned on feature branches.
- On dirty tree, fresh RO verifier audits/commits/reverts carried-over edits first. Absorb bulk reads in subagents (`<= 20`-line summaries) and batch read-only audits into compound commands.

# Step 1 -- Load Native Workflow & Run Single Native Orchestrator
1. Load native GSD workflow explicitly first: OpenCode `skill` (`gsd-autonomous` or `gsd-progress`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-autonomous/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/autonomous.md` or MCP `gsd://workflows/autonomous.md`.
2. Confirm `.planning/config.json` enables `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}`, `skip_discuss: false`, and `claude_md_assembly.mode: "link"`.
3. Run `/gsd-spec-phase N` explicitly beforehand if spec disambiguation is needed (else `workflow.specless_probe_fallback`). Drive delivery via `/gsd-autonomous --only N --text` or `/gsd-progress --next --auto` (`discuss -> ui-phase -> plan -> execute -> code-review (+ --fix --auto) -> verification routing -> ui-review`, advancing on `passed`; invoke `/gsd-verify-work` explicitly for interactive UAT, max `2` visual rounds, untracked `.cache/e2e-media/`).
4. Require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `fails_when` (`check verify-failure-directions N --raw`), and `state.validate --strict` (`valid === true && scope === "complete"` on active phases). On `gaps_found`, auto-run `/gsd-plan-phase N --gaps` -> `/gsd-execute-phase N --gaps-only` -> `/gsd-audit-fix` before reporting complete (fresh Planner after 2 failures).

# Step 2 -- Clean Commits & Truthful Report
Use technical Conventional Commits omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers. Treat `could_not_look` as `NOT RUN`; record non-local gates honestly as `EXTERNAL` (`software-complete; release blocked on EXTERNAL rows` while open). Submit `goal_report` `complete` with SHAs, `covered_digest`, test outputs, and `EXTERNAL` rows (`blocked` solely on external blockers).

Done when: Step-1 native workflow loads, single native orchestrator passes with `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gaps_found` loops close, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, and `goal_report` pass on `HEAD`.
```
