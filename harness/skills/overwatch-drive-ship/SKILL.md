---
name: overwatch-drive-ship
description: Use when closing out a milestone or release through Drive sync, completion markers, snapshots, or sync error triage.
---
# Overwatch Drive Ship

Use only during Drive closeout or sync. Keep the repository clean, receipts fresh, transfers single-flight, and error handling classified.

## Preconditions & Closeout

- Load this skill only when the milestone or slice is ready for Drive closeout; routine coding and verification must not invoke Drive sync.
- Confirm the working tree is clean for tracked files before `--apply`, commit all intended changes, and confirm `.agent-harness.local.json` is gitignored and untracked. Never add it or any local override to the sync set; the tool's git-whitelist and exclusion guards must keep it out of Drive mirrors.
- Preview first with `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code` (dry-run default). Apply only after reviewing the plan: `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code --apply --check-dedupe`.
- Let `--apply` write `.cache/drive-sync-receipt.json` and upload `_DRIVE_SYNC_RECEIPT.json`; confirm the receipt `schemaVersion`, `head`, `syncedAt`, and clean status before declaring closeout complete.
- When a bundle directory is complete, write its marker with `node scripts/agent/drive-code-sync.mjs --write-complete <dir>` and upload it last. Copy completed milestone `snapshots/` from clean, committed state only; never sync partial or dirty folders.
- Keep the existing single-flight multi-machine `rclone` lock: see `references/drive-error-classification.md` for lock inspection, `--wait-sec`, and active-rclone preflight. Never delete a live lock or run two syncs concurrently.

## Dedupe & Error Triage

- Use only read-only dedupe: the `--check-dedupe` preflight or explicit `rclone dedupe --dedupe-mode list --dry-run`; never run bare or mutating `rclone dedupe`.
- Classify failures into one of three classes before retrying: quota/rate-limit, auth/config, or transient/network. Match the exact error text and follow the decision matrix in the reference; never merge classes or bare-retry a non-retryable error.
- Preserve receipts and evidence in the handoff; report head, file count, receipt action, and any remaining warning without exposing credentials or private paths.

## References

- [`references/drive-error-classification.md`](references/drive-error-classification.md) - Contains the 3-way error decision matrix, sync receipt schema, and multi-machine lock safety rules; load when a sync fails, a receipt or dedupe check needs interpretation, or lock contention must be resolved.
