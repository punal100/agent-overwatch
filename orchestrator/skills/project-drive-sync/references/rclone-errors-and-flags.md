# Rclone Transport, Flags & Error Classification

Owned by `project-drive-sync`. Apply with the standing Skills loaded and single-flight discipline.

## Single-Flight Transport

- **Remote discovery (read-only):** run `rclone listremotes`; never print, cat, or commit `rclone.conf` or OAuth tokens.
- **Single-flight lock:** the sync helper takes a machine-wide lock in the OS temp directory keyed by the canonical remote path, writes its PID/start time, and treats a live owner as `ACTIVE_RCLONE_RUNNING`. Never bypass the lock with a second manual `rclone` call.
- **Pre-flight process check:** assert zero active `rclone` processes before starting; one repo at a time, sequentially - never parallel uploads. On multiple workstations or nodes, route every write through ONE designated sync host and disable Drive writes on the others.
- **Skip and stop controls:** `--skip-rclone-check` is only for offline fixtures/tests and must never be used in production. `--drive-stop-on-upload-limit` (the default for one-way code sync) stops at the first upload-limit response instead of grinding. `--no-stop-on-upload-limit` is an explicit opt-out for small bounded uploads.
- **Read-only duplicate preflight:** the sync helper checks duplicates with `rclone dedupe --dedupe-mode list` and aborts with `DRIVE_DUPLICATES_DETECTED` before any upload or mutation. Never run bare `rclone dedupe`; a mutating mode requires `--dry-run` review and explicit operator confirmation.
- **Flag allowlist:** only pass documented flags; the sync helper rejects unknown flags and traversal outside the repo.

## Read-Only Workspace Audit Transport

- Workspace audit calls only `rclone lsjson --recursive <remote>` (with `--config` when resolved) and never writes, moves, or deletes anything on Drive; keep it read-only and run it only on explicit milestone/release gates rather than per-commit ceremony (routine inner loop <5s stays `git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`).
- Offline tests can feed an rclone `lsjson` snapshot array through the pure `auditDriveWorkspace(snapshot, opts)` helper; findings are advisory by default and strict mode exits non-zero on any finding.
- Author raw `.md` project docs with local single-flight `rclone copyto` or raw `.md` upload; never create native Google Docs, `.doc`, or `.docx` for `INDEX.md`, `docs/`, `research/`, or `results/`.

## Whitelist & Config Guards

- **Guard the whitelist:** abort on an empty list (`EMPTY_LIST_ABORT`, never forceable), fewer than `--min-files 10`, a `>50%` shrink versus the previous run, or payloads above `--max-mib 250`. `--prune-remote` is opt-in and only proceeds after a dry-run `Deleted:` preflight within `--max-delete-pct 5`.
- **Resolve the config explicitly:** `--config <path>` wins, then `RCLONE_CONFIG`, then local-only `rcloneConfigPath` in untracked local config (never tracked config), then the first discovered `rclone.conf` (`%APPDATA%` on Windows, then `%XDG_CONFIG_HOME%`, then `~/.config`, then `~/.rclone.conf`), aborting on ambiguity. Never print, cat, or commit that file or its OAuth tokens. Recommend a dedicated Google Drive client ID because rclone's shared client ID is rate-limited and being retired.
- **`gws` CLI fallback only:** use `gws` solely when `rclone` or the configured remote is unavailable/unconfigured, or for Drive/Docs API metadata operations (`gws drive files list`, sharing/permission metadata). Fallback upload example from the local artifact directory (`cwd` must contain the file for `gws` path-containment checks):
  ```bash
  gws drive +upload ./<artifact.png> --parent <RESULTS_SUBFOLDER_ID> [--name <target_filename>]
  ```
  Use `--page-all --page-limit <N>` for NDJSON pagination on `gws drive files list`, `--dry-run` to validate destructive calls, and never print raw OAuth tokens/secrets.
- **Windows `gws` troubleshooting:** if `@googleworkspace/cli` auto-install fails with `gws.exe ENOENT` (PowerShell `Expand-Archive` can roll back on antivirus locks while still writing `bin/.version`), extract the release archive directly into `bin/` using `tar.exe -xf`.

## Tuned Flags

Use these for Google Drive uploads unless the environment documents a different pacer:

```text
--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit
```

- `--transfers 3 --checkers 6` keep request concurrency under Drive's practical ceiling.
- `--fast-list` avoids repeated directory listings on large trees.
- `--drive-pacer-min-sleep 100ms` spaces writes so the Drive API does not reject bursts.
- `--tpslimit=8` caps API transactions.
- `--drive-stop-on-upload-limit` stops immediately at the per-user upload cap instead of retrying forever.

## Case, Submodule & Manifest Safety

- `CASE_COLLISION_ABORT` and `CASE_RENAME_DRIFT` protect case-insensitive filesystems; normalize and verify paths before copying.
- `submodule` entries in the git whitelist are expanded or skipped explicitly; never follow a nested repository silently.
- `skippedByReason` records every skipped file (secrets, untracked, ignored, oversized) so drift is visible.
- Build the upload manifest from `git ls-files` (whitelist), write it as validated UTF-8 without a BOM, and pass it with `rclone copy --files-from-raw`.
- `--prune-remote` is opt-in and preflight-guarded; never let an empty or shrinking list delete remote content.

## 3-Way Error Classification

Never treat all Drive failures as one class:

| Class | Signal | Action |
| --- | --- | --- |
| Shared-quota rate limit | `rateLimitExceeded` | Rotate to a dedicated personal OAuth `client_id`; do not retry the same app quota blindly. |
| Per-user cap / back-pressure | `userRateLimitExceeded`, `403`, `750 GB/day` cap | Stop via `--drive-stop-on-upload-limit`, cool down single-flight, and retry on a later wakeup; do not stack a second sync. |
| Auth expiry / revocation | `invalid_grant` | Escalate `rclone config reconnect`; a dedicated personal OAuth `client_id` avoids a 7-day Testing-mode refresh expiry. |

- `rclone` transparently retries transient transport errors but not per-user upload caps; the ~`5%` `403 userRateLimitExceeded` pressure from concurrent uploads must be avoided by single-flight pacing.
- Treat `403 userRateLimitExceeded` as back-pressure rather than corruption; verify checksums after the cooldown.
- Never print, cat, or commit `rclone.conf`, OAuth tokens, or client secrets.
- NEVER run bare `rclone dedupe`; audit drift with read-only `rclone dedupe --dedupe-mode list <remote:path>` only.
- Record the exact error class, retry decision, and next action in `_handoff/HANDOFF.md`; keep the machine-wide lock and single-flight rule intact.
- Wakeup telemetry exposes lock and receipt state; a live lock or stale receipt blocks dispatch and rotation until cleared, with `DRIVE_CODE_MIDWAVE_LAG` advisory when clean `< 6h`, `DRIVE_CODE_STALE_HEAD` at `>= 6h`, and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`.
