# drift-close — Verification Drift Audit, 3-Tier Gap Closure & Milestone Close

**When to use:** Pure 1-click Step-1 native workflow loading + audit and closure of open verification, wiring, CI-baseline, and `.planning/` drift via `/gsd-verify-work`, `/gsd-audit-fix`, `/gsd-debug --diagnose`, and 3-tier GSD routing inside a T3 Code thread.

```text
/goal # Mission -- Verification Drift Closure & Safe Milestone Close
Audit `.planning/`, wiring, CI baseline, and `.agents/local/checklist.md` against `HEAD`, close drift via native `@opengsd/gsd-core`, and close verified milestones. Follow `AGENTS.md` & `local-orchestrator`.

# Step 0 -- Load Native Workflows, Resume & Dirty-Tree Guard
- Load native workflows first: OpenCode `skill` (`gsd-verify-work`, `gsd-audit-fix`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root (`<= 16 KB`/shard; `STATE.md` owns live state); scratch in `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`; keep root `.planning/{PROJECT.md,STATE.md,config.json}` & `.planning/active-workstream` Coordinator-owned (`1` writer/worktree, `1` on root, ephemeral ports). On dirty tree, RO verifier audits/commits/reverts first (fresh Planner after 2 fails).

# Part 1 -- 6-Point Drift, Hooks & CI-Baseline Audit
Verify via compound RO commands:
1. **Dirs & `W019`:** Canonical `.planning/` root (`0` stray files, `0` unconsumed `.gsd-allow-shrink`); `NN-slug` phase dirs.
2. **ROADMAP/STATE & Config:** Disk matches `ROADMAP.md`/`STATE.md`; `.planning/config.json` sets `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}`, `skip_discuss: false`; `@opengsd/gsd-core >= 1.26.0` hooks/MCPs live (`could_not_look` = `NOT RUN`).
3. **Receipts & `fails_when`:** `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `check verify-failure-directions N --raw` (`fails_when`), `receipt.headSha === HEAD`.
4. **Wiring, Breadth & CI:** Live prod wiring, `0` unwired gates/`tests/*`, `0` silent `t.skip`/`.skip`, Full-Suite Breadth (`executed_specs / total_specs`), `0` ungraduated `.cache/` scripts, green baseline, empty allowlists.
5. **Traceability & Checklist:** `0` `Pending` on executed reqs, `<= 16 KB`/shard `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), `npx @opengsd/gsd-core@latest --opencode --global` parity.
6. **GSD CLI:** `state.validate --strict` (`valid === true && scope === "complete"` on active phases; `"unscoped"` on fresh repos), `validate consistency`/`health`, `audit-open`, `init manager` clean.

# Part 2 -- 3-Tier Gap Closure, Clean Commits & Milestone Close
- Run `/gsd-verify-work` (`stale`/`human_needed`), `/gsd-debug --diagnose`, `/gsd-code-review`, `/gsd-ui-review`. Route `gaps_found -> /gsd-plan-phase N --gaps -> /gsd-execute-phase N --gaps-only -> /gsd-audit-fix`, `/gsd-fast` (`1-2` files), or `/gsd-quick --discuss --validate` (`2-5` files).
- Use technical Conventional Commits omitting model names, session/harness IDs, private metadata, & AI `Co-Authored-By:` trailers. Run `/gsd-audit-milestone` -> `gsd-tools milestone complete VER --dry-run` -> `--confirm` (or `/gsd-complete-milestone`); register deferrals via `audit-open acknowledge`, report `EXTERNAL`, submit `goal_report` `complete`.

Done when: Step-1 workflows load, 6-point drift, hooks, wiring, `verification.status === "passed"` + `covered_digest`, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status`, & `goal_report` pass.
```
