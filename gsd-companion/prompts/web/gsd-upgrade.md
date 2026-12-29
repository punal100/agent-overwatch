# gsd-upgrade — Upgrade @opengsd/gsd-core Runtime & Legacy Projects

**When to use:** Upgrading the global `@opengsd/gsd-core` runtime (`>= 1.26.0` hooks adapter, `runtime-upgrade`), migrating/repairing project `.planning/` hooks, probing keys, and browser MCP readiness (`project-upgrade`), or running `both` (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Mode: [runtime-upgrade | project-upgrade | both] | Scope: [ALL_OR_WORKSTREAM]

Assume the active locked project and Drive mirror; run the Line-2 upgrade mode across the Line-2 scope with zero silent drift. Emit an exact mutation ledger on any cap; hold `git push`, tags, deletes, and paid spend for approval.

Upgrade, Hooks & Probing Steps:
1. **Batched pre-flight:** Run 1 compound read-only check (`run_command`): `node --version` (Node.js `>= 24.0.0`), `gsd-tools runtime-identity`, `git branch --show-current`, `git status --short`, `git log --oneline -15`, `.planning/` vs `.gsd/`, `.planning/config.json`, `AGENTS.md`, `opencode --version`, `~/.gemini/config/{skills,agents,hooks.json}`, `~/.gemini/antigravity/{mcp_config.json,gsd-core/workflows/}`, `~/.config/opencode/opencode.json`, `~/.agents/skills/{local-orchestrator,e2e-human-verifier}/SKILL.md`, and active T3 threads.
2. **`runtime-upgrade` (`runtime-upgrade` or `both`):**
   - Confirm Node.js `>= 24.0.0` and `@opengsd/gsd-core >= 1.26.0` (Antigravity `hooks.json` loaded; `PostToolUse` advisories silent on Antigravity) and flag stale globals.
   - Run `/gsd-update` (`--sync`, `--reapply --interactive=exceptions`) or `npx @opengsd/gsd-core@latest --opencode --global` and `--antigravity --global` (refreshing static OpenCode `model_overrides` and `~/.gemini/{config,antigravity}/`).
   - Verify DevTools + automation MCPs (`tier: "full"`, `onError: "skip"`, `could_not_look` = `NOT RUN`) and `CHROME_BIN` (`ui_interaction_capture` CLI); run `restore-custom-files --apply`, check `W028`, tune `/gsd-surface`.
3. **`project-upgrade` (`project-upgrade` or `both`):**
   - Migrate `.gsd/` via `/gsd-import --from-gsd2` or brownfield docs via `/gsd-onboard` -> `/gsd-map-codebase` -> `/gsd-ingest-docs`.
   - Set `.planning/config.json`: `model_profile: "adaptive"`, `hooks.{workflow_guard,community}: true`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,code_review,ui_phase,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}: true`, `skip_discuss: false`, `claude_md_assembly.mode: "link"` (omit `claude_md_path` and forced `use_worktrees: false`).
   - Refresh `AGENTS.md` via `gsd-tools query generate-claude-md --auto --output AGENTS.md` (or `GEMINI.md`/`.claude/CLAUDE.md`) matching `Drive _AI/Templates/AGENTS.md` (`<= 4 KB`); split `.agents/local/checklist.md` (`<= 16 KB`/shard; `STATE.md` owns live state); gitignore `.agents/local/`, `.planning/active-workstream`, `.verification-ledger.json`, `.cache/`.
   - Run `/gsd-health --repair --backfill`, `state.validate --strict` (`valid === true && scope === "complete"` on active phases; `"unscoped"` valid on fresh repos), `state sync --verify`, `W030` repair, and `check verify-failure-directions N --raw` (`fails_when`). Commit and mirror `planning/` to Drive (`rclone check` exit `0`).

Open your reply with `Verified against:` listing checked paths, `runtime-identity`, hooks/MCPs, commands, and HEAD SHA, then report actions, config status, `state.validate --strict` (`valid` + `scope`), Drive parity, and next prompt ID.

Done when: Line-2 upgrade passes with Node.js `>= 24.0.0`, `@opengsd/gsd-core >= 1.26.0`, hooks/probing/config (`skip_discuss: false`), `state.validate --strict` (`valid === true && scope === "complete"`), `0` `W030`, clean `git status --short`, and summary under `Verified against:`.
```
