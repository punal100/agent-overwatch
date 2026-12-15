# Drive Layout, Receipts & Bundle Completeness

Owned by `project-drive-sync`. Apply with the standing `Skills` and `agent-harness` gates loaded.

## Shared Projects and Datasets

- Keep every active project under a top-level `Projects/` folder (`<DRIVE_PROJECTS_FOLDER_ID>`), and mirror the user's grouping on disk. Do not invent category folders the user does not use.
- Shared cross-project assets belong under `Projects/_<Shared_Dataset>/` (one `_`-prefixed dataset at a time) instead of duplicate per-project copies. Keep `schema_version` and a `legacy_folder_map` in the dataset manifest so renames stay traceable.
- Keep `research/` permanent and mirrored: back up supervision research into Drive `research/` and `docs/research/` so it is never stranded only in gitignored `.cache/`.

## Google Doc vs. Raw Markdown Convention

- **Google Doc vs. Raw Markdown Convention:** `INDEX`, `README`, research briefs, and run summaries are native Google Docs (human-authorized edits, no merge conflicts). Code, configs, gate scripts, and canonical specs are raw `.md` files copied from git-tracked source. Never create duplicate same-name Google Doc + `.md` siblings in one folder; pick one canonical form per artifact.
- Use `INDEX` as an editorial pointer map that can be edited in place by the human; raw `.md` copies are refreshed by `rclone copyto` from the repository.

## Receipt Schema v1 and Legacy Migration

A clean-tree receipt is required before any rotation or handoff. `.cache/drive-sync-receipt.json` (local) and `code/_DRIVE_SYNC_RECEIPT.json` (uploaded) must carry schema v1 keys:

- `schemaVersion`, `syncedAt`, and `head` (the local `HEAD` SHA the upload represents).
- `branch`, `dirty`, `mode`, and `remote` describing the exact sync invocation.
- `files`, `bytes`, `skipped`, `skippedByReason`, `manifestSha256`, and `syncedAt` for auditability.

Legacy receipts without `schemaVersion` normalize to a v1 shape on read (missing optional keys default safely), migrate atomically on the next successful sync, and `wakeup --json` warns instead of crashing on a malformed or partially written receipt. A failed or truncated write preserves the previous bytes and never leaves a half-written receipt.

- `_DRIVE_SYNC_RECEIPT.json` is uploaded via `rclone copyto` only after the source copy completes. A missing, stale, or mismatched receipt is a `DRIVE_RECEIPT` failure.
- `--allow-dirty` annotates `dirty: true`; `--no-receipt` skips the write explicitly; `--skip-rclone-check` is for offline fixtures only. Dirty tracked files abort with `DIRTY_TREE_ABORT` even under `--force`; never claim `HEAD` parity from uncommitted edits labeled as committed `HEAD`. Legacy receipts normalize to v1 while keeping the previous `headSha`/`head` aliases readable.

## Atomic Bundle Markers

- Upload `_COMPLETE.json` strictly LAST on every `results/YYYY-MM-DD-<label>/` bundle and `snapshots/YYYY-MM-DD-<milestone>/` archive via `--write-complete <dir>`. The marker carries the file count and checksum set so a partial upload is detectable.
- Run the post-edit checksum finalizer LAST: after writing outputs, recompute hashes and verify `rclone md5sum` reports `0` mismatches before landing `_COMPLETE.json`.
- Treat any bundle missing `_COMPLETE.json` as incomplete or aborted until verified; never advertise it in `INDEX` as final.
- Snapshots are immutable after completion; never patch a snapshot in place. A correction becomes a new dated snapshot with an `ARCHIVED-YYYY-MM-DD-` predecessor if needed.

## Archive and Naming

- Date-prefix run artifacts (`results/YYYY-MM-DD-<label>/`, `snapshots/YYYY-MM-DD-<milestone>/`) and keep labels short, lowercase, and hyphenated.
- Move superseded docs into `archive/` or add an `ARCHIVED-YYYY-MM-DD-` prefix instead of overwriting them.
- Keep `INDEX` a `<=1-page pointer map`; route release summaries, decisions, and audits into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/` small single-purpose docs rather than one monolithic narrative.

## Drive Integrity Gates

- Every wakeup checks `INDEX` freshness (`24h` mtime or declared timestamp, live `HEAD <sha>`, and active session topology), receipt `head` parity, and bundle completeness.
- Flag stale `INDEX` or stale `code/`, empty `snapshots/` after a major milestone, dirty or unreceipted sync, and unreceipted uploads directly as `VIOLATION`.
- Fail closed on a mismatch: pause dispatch/rotation, refresh through the local harness, and re-run `agent-harness` gates before resuming.
- Confirm `_COMPLETE.json` exists on the newest `results/` and `snapshots/` bundles; upload the marker last and never leave an empty milestone snapshot directory.
