# gsd-upgrade — Upgrade @opengsd/gsd-core Runtime & Legacy Projects

**When to use:** Upgrading the global `@opengsd/gsd-core` runtime (`runtime-upgrade`), migrating/repairing project `.planning/` config and probing keys (`project-upgrade`), or running `both` (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Mode: [runtime-upgrade | project-upgrade | both] | Scope: [ALL_OR_WORKSTREAM]

Assume the active locked project and Drive mirror; run the Line-2 upgrade mode across the Line-2 scope with zero silent drift. Emit an exact mutation ledger on any tool-call cap; hold `git push`, tags, deletes, and paid spend for approval.

Upgrade & Probing Enablement Steps:
1. **Batched pre-flight:** Run 1 batched read-only check (`run_command`): `gsd-tools runtime-identity`, `git branch --show-current`, `git status --short`, `git log --oneline -15`, `.planning/` vs `.gsd/`, `.planning/config.json`, `AGENTS.md`, `opencode --version`, `~/.gemini/config/{skills,agents,hooks.json}`, and active T3 threads (full IDs).
2. **`runtime-upgrade` (when mode is `runtime-upgrade` or `both`):**
   - Confirm `gsd-tools runtime-identity` reports `@opengsd/gsd-core` and flag stale legacy globals for removal.
   - Run `/gsd-update` (`--sync`, `--reapply --interactive=exceptions`) or `npx @opengsd/gsd-core@latest --opencode --global` and `npx @opengsd/gsd-core@latest --antigravity --global` (updating static OpenCode `model_overrides` renders and canonical `~/.gemini/config/` discovery).
   - Run `restore-custom-files --apply` where backups exist, inspect `W028` shadows, and tune cold-start token footprint via `/gsd-surface` or `--profile`.
3. **`project-upgrade` (when mode is `project-upgrade` or `both`):**
   - Migrate legacy `.gsd/` via `/gsd-import --from-gsd2` or brownfield docs via `/gsd-onboard` -> `/gsd-map-codebase` -> `/gsd-ingest-docs`.
   - Enable all 4 native probing keys in `.planning/config.json` (`deep_verify: true`, `deep_verify_all_phases: true`, `live_dom_uat: true`, `ui_interaction_capture: true`), set `skip_discuss: false`, `use_worktrees: false`, `text_mode: true`, and `claude_md_assembly.mode: "link"`.
   - Refresh `AGENTS.md` via `gsd-tools.cjs query generate-claude-md --auto` matching `Drive _AI/templates/AGENTS.md` (`<= 60` lines); ensure `.gitignore` covers `.agents/local/`, `.planning/active-workstream`, `.verification-ledger.json`, and `.cache/`.
   - Run `/gsd-health --repair --backfill`, `state.validate --strict` verifying `valid === true && scope === "complete"`, `state sync --verify`, YAML `status:` repair (`W030`), and `check verify-failure-directions` (`fails_when`). Commit explicit paths atomically and mirror `planning/` single-flight to Drive (`rclone check` exit `0`).

Open your reply with `Verified against:` listing checked paths, `runtime-identity` output, commands, and short HEAD SHA, then report actions completed/held, probing-key status, `state.validate --strict` (`valid` + `scope`), Drive parity, and next prompt ID.

Done when: Line-2 upgrade mode finishes with verified `runtime-identity`, all 4 probing keys + `skip_discuss: false` enabled, `state.validate --strict` (`valid === true && scope === "complete"`), `0` `W030`, clean `git status --short`, and summary under `Verified against:`.
```
