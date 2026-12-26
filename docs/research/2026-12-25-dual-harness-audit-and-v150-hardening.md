# Decisions & Verified Dead Ends — `2026-12-25` Dual-Project Audit & `v1.5.0` Hardening

- **Date (UTC):** `2026-12-25T12:18Z`
- **Companion Research:** [`2026-12-25-dual-harness-forensic-audit.md`](2026-12-25-dual-harness-forensic-audit.md)

## Standing Architecture Decisions

1. **Progressive 3-core Web skill loading:** Load `pc-dev-workspace`, `t3-code-agent`, and `project-drive-sync` on every project turn; load `web-session-handoff` only on `00A`/`00B` and `supervisor-workflows` only on plain-English triggers without a pasted prompt (`~2.1K tok`/turn saved).
2. **`@LocalPC @T3 Code` mandatory on `00A` & emitted `00B` handoffs:** Eliminates Turn-1 missing-connector failures (`"LocalPC Continue"`). Rotate high-tool Web chats proactively at `~15–20` heavy turns.
3. **Hard `<= 1–2` batched `LocalPC` calls/turn + Exact Post-Cap Mutation Ledger:** Bundle local inspections into 1–2 PowerShell 5.1-safe scripts, delegate `> 2`-file edits to T3 workers, and if capped mid-turn emit an exact ledger of executed mutations (never `"0 actions executed"`).
4. **Non-destructive Drive `docs/` mirrors + hardcoded excludes:** Default `docs/` sync to `rclone copy` (or `drive-docs-sync.mjs`), ALWAYS pass `--exclude "/decisions/**" --exclude "/releases/**"` on copy, sync, and `rclone check`, and verify `rclone lsf docs/decisions/` non-empty post-run.
5. **Steer-vs-Spawn + `warn: 800 / drain: 900 / hard-cap: 1,000` + `0 P0 / 0 P1` Immediate Merges:** Spawn fresh file-disjoint worktrees instead of queueing passive steers onto busy workers; enter drain-to-zero at `900` items (and `< 45 min` before `plannedEndUtc` at `>= 850` items); merge immediately once a fresh read-only critic certifies `0 P0 / 0 P1`.
6. **Cross-ledger mechanical parity & always-on gates:** Extend `sync-todo.mjs` to enforce `REQUIREMENTS.md` <-> `TODO.md` <-> `todos/{pending,done}/` <-> `IMPLEMENTATION-STATUS.md` and block silent archival of unchecked `[ ]` requirements; keep `audit-guard.mjs` / `privacy-scan.mjs` always-on across both source and tracked `tests/`; enforce `pre-commit` mojibake/hygiene checks (`install-hooks.mjs`).
7. **High-reasoning hard-domain leads & zero hardware-driven quality compromise:** Assign high-reasoning models to skeptical visual auditors and complex ML/3D/physics leads (bulk models to mechanical subagent swarms); never globally degrade production accuracy/VRAM to fit low-end test hosts.
8. **Authorized Sibling Dataset Producer seam:** Allow `INDEX.md` / `AGENTS.md` to declare an optional sibling dataset producer without loosening single-project `projectId` pinning.

## Verified Dead Ends (Do Not Repeat)

- **Running `rclone sync ./docs` (or `--delete-after`) without `--exclude "/decisions/**" --exclude "/releases/**"`:** Twice wiped Drive-only `docs/decisions/` folders into Drive Trash; verifying with `rclone check --one-way` hid the deletion completely.
- **Unbatched multi-file in-chat edits (`8`–`14` files) & serial 1-by-1 `t3_queue` cancellations:** Produced `92.1%` approval-click storms (`305/331` turns) and exhausted per-turn tool budgets mid-handoff.
- **Waiting for an accidental `0`-child milestone at `>= 1,000` items:** Left a `950`-item orchestrator unrotated at the 8h autonomous cutoff, ballooning to `1,470` items and wedging in empty PTY stalls.
- **Bulk-only leads overnight on hard ML/3D root-cause tracks:** Burned hours in low-signal diagnostic loops and stranded patches in `.cache/` until upgraded to high-reasoning leads.
- **Pasting full `08A`/`08C` workflow templates into `operator-words.md`:** Burned `2.5 KB` per paste of a `< 15 KB` file budget on boilerplate instead of genuine product directives.
- **Disabled-by-default hygiene scripts (`--force` required) and omitted `tests/` privacy scans:** Allowed broken UTF-8 (`?`), unregistered tests, and host-named `tests/` folders to land silently.
