# gsd-upgrade — Upgrade @opengsd/gsd-core Runtime & Legacy Projects

**When to use:** Upgrading the global `@opengsd/gsd-core` runtime across OpenCode and Antigravity (`runtime-upgrade`) or migrating and repairing legacy/older-GSD projects (`project-upgrade`) with zero silent drift (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [runtime-upgrade | project-upgrade]

Inspect Line-2 repo root and global `@opengsd/gsd-core` install, then run Line-2 mode cleanly (`runtime-upgrade` upgrades global OpenCode/Antigravity runtimes and audits shadows/surface/patches; `project-upgrade` migrates legacy `.gsd/` or older `.planning/`, repairs state/verification health, refreshes link-mode `AGENTS.md`, and routes flat monoliths to `workstream-split`).

Upgrade & Migration Steps:
1. **Batched pre-flight:** Run 1 PowerShell 5.1 check via `run_command`: `gsd-tools runtime-identity`, `git branch --show-current`, `git status --short`, `git log --oneline -15`, `.planning/` vs `.gsd/`, `AGENTS.md`, `opencode --version`, `~/.gemini/config/{skills,agents,hooks.json}`, and T3 threads (full IDs). Hold `git push`, tags, deletes, and paid spend for approval; emit an exact mutation ledger on a tool-call cap.
2. **Execute Line-2 mode:**
   - `runtime-upgrade`: confirm `gsd-tools runtime-identity` reports `@opengsd/gsd-core` (flag stale `get-shit-done-cc` or `@gsd-build/sdk` globals for removal); run `/gsd-update` (`--sync`, `--reapply --interactive=exceptions`) or `npx @opengsd/gsd-core@latest --opencode --global` and `--antigravity --global` (covering OpenCode 2.x Migration 011 `--no-prompts` and Antigravity `#3738` Migration 010 canonizing `~/.gemini/config/{skills,agents,hooks.json}` while retiring legacy `~/.gemini/antigravity/` `gsd-*` copies); run `restore-custom-files --apply` where backups exist; inspect `W028` shadows; tune tokens via `/gsd-surface` or `--profile`; apply `--relative-includes` or `--portable-hooks` where needed.
   - `project-upgrade`: migrate legacy `.gsd/` via `/gsd-import --from-gsd2` or brownfield docs via `/gsd-onboard` -> `/gsd-map-codebase` -> `/gsd-ingest-docs`; preview bracket IDs via `roadmap upgrade --convention bracket` (dry-run then `--apply` on clean tree); refresh link-mode `AGENTS.md` via `gsd-tools.cjs query generate-claude-md --auto`, verifying Layer-1 rules parity against `Drive _AI/templates/AGENTS.md` and `.gitignore` entries for `.agents/local/`, `.planning/active-workstream`, and `.cache/`; run `/gsd-health --repair --backfill` (`W018`/`W030`), `state.validate --strict` verifying BOTH `valid === true` AND `scope === "complete"` + `state sync --verify` -> `state sync`; fix `VERIFICATION.md` YAML `status:` (`passed`, `gaps_found`, `human_needed`; `stale`/`human_needed` -> `/gsd-verify-work`, `missing` -> `/gsd-execute-phase`); run `check verify-failure-directions` (`fails_when`); route flat monoliths to `workstream-split`; commit explicit paths atomically and sync `planning/` single-flight to Drive (`rclone check --one-way --size-only` exit `0`).

Open your reply with `Verified against:` listing checked paths, commands, `runtime-identity` version, and short HEAD SHA, then report pre-flight/actions completed or held, `W018`/`W028`/`W030`, `state.validate --strict` (`valid` + `scope`), `verify-failure-directions`, Drive parity, and next single prompt ID (`approve-exec`, `workstream-split`, `dispatch-goal`, `fleet-rotate`, or `debrief`).

Done when: `runtime-identity` and Line-2 upgrade/migration checks pass with `valid === true` and `scope === "complete"`, zero `W030`, refreshed `AGENTS.md`, clean `git status --short`, and verified summary under `Verified against:`.
```
