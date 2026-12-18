# Drive Error Classification

Load this reference when a Drive sync fails, a receipt or dedupe check needs interpretation, or lock contention must be resolved. Drive closeout is milestone/release-only; never invoke it in the per-commit inner loop.

## 3-Way Error Decision Matrix

| Class | Tool `errorKind` values | Examples | Retry? | Required response |
| --- | --- | --- | --- | --- |
| Quota / rate-limit | `upload-limit`, `rate-limit` | daily upload cap, storage quota, `userRateLimitExceeded`, `rateLimitExceeded`, HTTP 429 | Only rate-limit after cool-down | Keep single-flight, honor `--drive-stop-on-upload-limit`, wait for quota reset or configure a dedicated OAuth client |
| Auth / config | `auth-expired`, `remote-not-found`, `permission-denied` | expired token, `invalid_grant`, 401, missing remote or config section, 403 permission denied | No | Re-authenticate the remote, verify `--config`, remote name, subdirectory, and folder permissions |
| Transient / network | `network`, `unknown` | DNS failure, TCP reset, timeout, TLS handshake, broken pipe, unrecognized stderr | Bounded retry only | Verify connectivity, inspect raw stderr for `unknown`, then retry single-flight with bounded attempts |

- Never merge classes: a quota or auth error is not a network retry, and a network retry must not loop through a rate limit.
- A 403 `userRateLimitExceeded` is back-pressure, not data corruption; do not force or prune to work around it.
- Keep the raw classification fields (`errorKind`, `retryable`, `advice`) in the failure report without printing credentials.
- Report the outcome as a concise delta report (`<= 12-15` lines): head, file count, receipt action, classified error, and remaining warnings.

## Sync Receipt Schema

Successful non-dry-run syncs write `.cache/drive-sync-receipt.json` locally and upload `_DRIVE_SYNC_RECEIPT.json` to the remote unless `--no-receipt` is passed.

- `schemaVersion`: integer `1`.
- `syncedAt`: ISO timestamp of the sync.
- `head`: commit SHA that was synced.
- `branch`: branch name; `dirty`: boolean snapshot state; `mode`: sync mode.
- `remote`: destination remote and subdirectory.
- `files`: synced file count; `bytes`: total synced bytes.
- `skipped` and `skippedByReason`: skipped count and per-reason map.
- `manifestSha256`: SHA-256 of the sorted newline-joined file list.

Receipt checks:

- Treat a missing receipt as absent, not fresh; a stale head, stale age, dirty sync, or unsupported schema is a blocking warning.
- Legacy receipts with missing or zero `schemaVersion` normalize on read; migrate only when writing a new receipt.
- `_COMPLETE.json` is written atomically with relative file hashes and uploaded last; never upload it before the bundle files complete.

## Dedupe & Lock Safety

- Run dedupe only read-only: `--check-dedupe` uses `rclone dedupe --dedupe-mode list --dry-run` and fails closed on duplicates. Never pass `--apply` or mutating dedupe modes.
- The single-flight lock is a machine-wide lock file with PID, random nonce, heartbeat, and stale-age fallback. Respect `--wait-sec` instead of deleting a live lock.
- Preflight `--apply` for active `rclone` processes; abort on `ACTIVE_RCLONE_RUNNING` unless the operator explicitly overrides with the documented flag.
- Exit codes separate guard refusals (`2`), lock contention or active rclone (`3`), and rclone execution failure (`4`); report the code with the classified error.
- Release locks only through the tool's ownership-checked release path, and clean temp file lists in `finally` on success or failure.
- Milestone `snapshots/` come from clean committed state; never include `.agent-harness.local.json`, caches, credentials, or dirty worktree files.

## Workspace Hygiene Audit Interpretation

`drive-code-sync.mjs --audit-workspace --remote <remote>:<project> [--max-doc-bytes 51200] [--max-dir-files 25] [--strict] [--json] [--fixture <json>]` is strictly read-only (`rclone lsjson --recursive` only) and runs the pure `auditDriveWorkspace(snapshot, opts)` helper. Findings are advisory by default and exit non-zero only under `--strict`; run it at milestone/release closeout only:

- `DRIVE_MISSING_INDEX_MD`: upload a raw UTF-8 `INDEX.md` root pointer map; convert any `INDEX` native Google Doc or `.doc`/`.docx` instead of keeping it.
- `DRIVE_MISSING_DOCS_FOLDER`: create the mandatory top-level `docs/` folder with `docs/releases/*.md` and `docs/decisions/*.md`.
- `DRIVE_NON_MARKDOWN_DOC`: native Google Docs, `.doc`, and `.docx` are forbidden in root, `docs/`, `research/`, and `results/`; re-author as raw `.md`. If the same `VIOLATION` repeats across 2 consecutive turns, record `session-record --violation DRIVE_NON_MARKDOWN_DOC` (`VIOLATION_ESCALATION_REQUIRED` at streak `>= 2`) and dispatch a bounded cleanup worker instead of re-reporting.
- `DRIVE_DUPLICATE_STEM_FORMATS`: convert to raw `.md` and delete the Google Doc / `.docx` duplicate; never keep same-stem `.md` and Google Doc / `.docx` siblings in one folder or a root/archive split.
- `DRIVE_DOC_MONOLITH_OR_CATCHALL`: split `.md` docs above `maxDocBytes` (`51200` B) and `research/` directories above `maxDirFiles` (`25`) files into focused topic docs.
- `DRIVE_MISSING_COMPLETE_MARKER`: write `_COMPLETE.json` strictly last with `--write-complete <dir>` on every non-archive bundle under `results/` or `snapshots/`. Archive bundles (`archive/` or `ARCHIVED-*`) are exempt.
- **Cold-start launchability sign-off:** before milestone/release closure require real end-to-end startup and execution appropriate to the project type (CLI, library, service, UI, or app), plus fresh rendered UI/output artifacts when UI/visual output exists to Drive; green unit tests alone do not close the milestone. When target hosts/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`, required runtime capability utilization when declared) and never-blame-input raw inputs/artifacts/logs inspection; keep replies `<= 12-15` lines with `Always allow` Turn 1 and `<= 20`-line handoffs. Integration closeout also confirms `<=3` disjoint worktrees, single-owner hotspot config files, dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, and clean `.cache/briefs/`.
