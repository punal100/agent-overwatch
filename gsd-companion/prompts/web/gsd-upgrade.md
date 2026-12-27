# gsd-upgrade — Upgrade @opengsd/gsd-core Runtime & Legacy Projects

**When to use:** Upgrading the global `@opengsd/gsd-core` runtime across OpenCode and Antigravity (`runtime-upgrade`) or migrating and repairing legacy/older-GSD projects (`project-upgrade`) with zero silent drift (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [runtime-upgrade | project-upgrade]

Inspect the Line-2 repo root and global `@opengsd/gsd-core` installation, then apply the Line-2 mode cleanly (`runtime-upgrade` upgrades global OpenCode/Antigravity runtime installs and audits shadows/surface/patches; `project-upgrade` migrates legacy `.gsd/` or older `.planning/` layouts, repairs state/verification health, and routes flat monoliths to `workstream-split`).

Upgrade & Migration Steps:
1. **Batched pre-flight inspection:** Run one Windows PowerShell 5.1 check via `run_command` inspecting `gsd-tools runtime-identity`, `git branch --show-current`, `git status --short`, `git log --oneline -15`, `.planning/` vs `.gsd/` presence, `opencode --version`, Antigravity `~/.gemini/config/{skills,agents,hooks.json}`, and active T3 threads (full untruncated IDs). Hold `git push`, tags, deletes, and paid spend for approval; emit an exact mutation ledger if hitting a tool-call cap.
2. **Execute Line-2 mode:**
   - In `runtime-upgrade` mode: confirm `gsd-tools runtime-identity` reports `@opengsd/gsd-core` (flag stale `get-shit-done-cc` or `@gsd-build/sdk` global packages for explicit removal); run `/gsd-update` (`--sync`, `--reapply --interactive=exceptions`) or `npx @opengsd/gsd-core@latest --opencode --global` and `--antigravity --global` (covering OpenCode 2.x Migration 011 with `--no-prompts` and Antigravity `#3738` Migration 010 canonizing `~/.gemini/config/{skills,agents,hooks.json}` while retiring legacy `~/.gemini/antigravity/` `gsd-*` copies); run `restore-custom-files --apply` where backups exist; inspect `W028` install-shadow warnings; tune cold-start token footprint via `/gsd-surface` or `--profile`; apply `--relative-includes` or `--portable-hooks` where cross-environment config sharing applies.
   - In `project-upgrade` mode: migrate legacy GSD-2 `.gsd/` via `/gsd-import --from-gsd2` or brownfield docs via `/gsd-onboard` -> `/gsd-map-codebase` -> `/gsd-ingest-docs`; preview optional bracket phase IDs via `roadmap upgrade --convention bracket` (dry-run then `--apply` on clean tree); run `/gsd-health --repair --backfill` (`W018`/`W030`), `state validate --strict` verifying BOTH `valid === true` AND `scope === "complete"` plus `state sync --verify` then `state sync`; repair invalid `VERIFICATION.md` frontmatter `status:` to the closed set (`passed`, `gaps_found`, `human_needed`), routing `stale`/`human_needed` to `/gsd-verify-work` and `missing` to `/gsd-execute-phase`; run `check verify-failure-directions` to ensure every automated verify command has a `fails_when` statement; route flat `.planning/phases/` monoliths to `workstream-split`; commit explicit paths atomically and sync `planning/` single-flight to Drive (`rclone check --one-way --size-only` exit `0`).

Open your reply with `Verified against:` listing checked paths, commands, `runtime-identity` version, and short HEAD SHA, then report:
- Pre-flight & upgrade/migration actions completed (or held for approval).
- `W018`/`W028`/`W030`, `state validate --strict` (`valid` + `scope`), `verify-failure-directions`, and Drive parity verdicts.
- Next single prompt ID (`workstream-split`, `dispatch-goal`, `fleet-rotate`, or `debrief`).

Done when: `runtime-identity` and Line-2 upgrade or project-migration checks pass with `valid === true` and `scope === "complete"`, zero `W030` errors, clean `git status --short`, and verified summary under `Verified against:`.
```
