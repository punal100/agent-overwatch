# Drive Layout, Receipts & Bundle Completeness

Owned by `project-drive-sync`. Apply with the standing `Skills` and `agent-harness` gates loaded.

## Shared Projects and Datasets

- Keep every active project under a top-level `Projects/` folder (`<DRIVE_PROJECTS_FOLDER_ID>`), and mirror the user's grouping on disk. Do not invent category folders the user does not use.
- Shared cross-project assets belong under `Projects/_<Shared_Dataset>/` (one `_`-prefixed dataset at a time) instead of duplicate per-project copies. Keep `schema_version` and a `legacy_folder_map` in the dataset manifest so renames stay traceable.
- Keep `research/` permanent and mirrored: back up supervision research into Drive `research/` and `docs/research/` so it is never stranded only in gitignored `.cache/`.

## Strict 7-Part Raw `.md` Drive Standard

Every project workspace uses seven parts under `Projects/<Project>/`:

1. `INDEX.md` - raw UTF-8 Markdown pointer map (`<=1-page`): identity, active branch/`HEAD`, session topology, links. NEVER a native Google Doc.
2. `code/` - one-way clean git mirror refreshed by `drive-code-sync.mjs` plus `_DRIVE_SYNC_RECEIPT.json` (`rclone copy --files-from-raw` instead of `rclone sync`); local git remains the single source of truth.
3. `docs/` - mandatory dedicated top-level folder with `docs/releases/*.md` and `docs/decisions/*.md`.
4. `research/<topic>/*.md` - focused topic subdirectories (never a flat catch-all dump or a `> 50 KB` monolith).
5. `results/YYYY-MM-DD-<label>/` - run bundle with `summary.md` and `_COMPLETE.json` uploaded strictly last.
6. `data/` - heavy binaries, datasets, models, media, and builds.
7. `snapshots/YYYY-MM-DD-<milestone>/` - immutable dated copies with `_COMPLETE.json` uploaded strictly last.

- **Raw `.md` only:** ban native Google Docs (`application/vnd.google-apps.document`), `.doc`, and `.docx` for agent-consumed project text docs (`INDEX.md`, `docs/`, `research/`, `results/`). Author with local single-flight `rclone copyto` / `drive-code-sync.mjs` or raw `.md` file upload; never create native Google Docs.
- **Zero split formats:** forbid same-stem Google Doc + `.md` sibling duplicates in the same folder and across a root/archive split.
- **Keep docs focused:** split any `.md` doc above `50 KB` (`51200` B) into small single-purpose docs; keep any `research/` directory at or under `25` files in topic subdirectories instead of a catch-all folder.
- `INDEX.md` is the editorial pointer map; refresh raw `.md` copies from the repository with `rclone copyto` or `drive-code-sync.mjs`.

## Read-Only Workspace Hygiene Audit

Run `node scripts/agent/drive-code-sync.mjs --audit-workspace --remote <remote>:<project> [--max-doc-bytes 51200] [--max-dir-files 25] [--strict] [--json] [--fixture <json>]` (or `overwatch.mjs sync --audit-workspace ...`). The audit is strictly read-only: it calls only `rclone lsjson --recursive` and never writes, moves, or deletes anything on Drive. `--fixture <json>` feeds an offline rclone `lsjson` snapshot to the same pure `auditDriveWorkspace(snapshot, opts)` helper for deterministic tests.

Findings are advisory by default (exit `0`, list reported); `--strict` exits non-zero on any finding:

| Code | Meaning |
| --- | --- |
| `DRIVE_MISSING_INDEX_MD` | Root `INDEX.md` missing; distinguishes `INDEX` stored as a native Google Doc or `.doc`/`.docx`. |
| `DRIVE_MISSING_DOCS_FOLDER` | Dedicated top-level `docs/` folder missing or an empty shell. |
| `DRIVE_NON_MARKDOWN_DOC` | Native Google Doc (`Size === -1` or `application/vnd.google-apps.document`) or `.doc`/`.docx` in root, `docs/`, `research/`, or `results/`. |
| `DRIVE_DUPLICATE_STEM_FORMATS` | Same-stem `.md` and Google Doc / `.docx` sibling in one folder or across a root/archive split. |
| `DRIVE_DOC_MONOLITH_OR_CATCHALL` | `.md` doc above `maxDocBytes` (`51200` B) or a `research/` directory holding more than `maxDirFiles` (`25`) files. |
| `DRIVE_MISSING_COMPLETE_MARKER` | Non-archive bundle directory under `results/` or `snapshots/` missing `_COMPLETE.json`. |

## Receipt Schema v1 and Legacy Migration

A clean-tree receipt is required before any rotation or handoff. `.cache/drive-sync-receipt.json` (local) and `code/_DRIVE_SYNC_RECEIPT.json` (uploaded) must carry schema v1 keys:

- `schemaVersion`, `syncedAt`, and `head` (the local `HEAD` SHA the upload represents).
- `branch`, `dirty`, `mode`, and `remote` describing the exact sync invocation.
- `files`, `bytes`, `skipped`, `skippedByReason`, and `manifestSha256` for auditability.

Legacy receipts without `schemaVersion` normalize to a v1 shape on read (missing optional keys default safely), migrate atomically on the next successful sync, and `wakeup --json` warns instead of crashing on a malformed or partially written receipt. A failed or truncated write preserves the previous bytes and never leaves a half-written receipt.

- `_DRIVE_SYNC_RECEIPT.json` is uploaded via `rclone copyto` only after the source copy completes. A missing, stale, or mismatched receipt is a `DRIVE_RECEIPT` failure.
- `--allow-dirty` annotates `dirty: true`; `--no-receipt` skips the write explicitly; `--skip-rclone-check` is for offline fixtures only. Dirty tracked files abort with `DIRTY_TREE_ABORT` even under `--force`; never claim `HEAD` parity from uncommitted edits labeled as committed `HEAD`. Legacy receipts normalize to v1 while keeping the previous `headSha`/`head` aliases readable.

## Atomic Bundle Markers

- Upload `_COMPLETE.json` strictly LAST on every `results/YYYY-MM-DD-<label>/` bundle and `snapshots/YYYY-MM-DD-<milestone>/` archive via `--write-complete <dir>`. The marker carries the file count and checksum set so a partial upload is detectable.
- Run the post-edit checksum finalizer LAST: after writing outputs, recompute hashes and verify `rclone md5sum` reports `0` mismatches before landing `_COMPLETE.json`.
- Treat any bundle missing `_COMPLETE.json` as incomplete or aborted until verified; never advertise it in `INDEX.md` as final.
- Snapshots are immutable after completion; never patch a snapshot in place. A correction becomes a new dated snapshot with an `ARCHIVED-YYYY-MM-DD-` predecessor if needed.

## Archive and Naming

- Date-prefix run artifacts (`results/YYYY-MM-DD-<label>/`, `snapshots/YYYY-MM-DD-<milestone>/`) and keep labels short, lowercase, and hyphenated.
- Move superseded docs into `archive/` or add an `ARCHIVED-YYYY-MM-DD-` prefix instead of overwriting them.
- Keep `INDEX.md` a `<=1-page pointer map`; route release summaries, decisions, and audits into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/` small single-purpose docs rather than one monolithic narrative or per-turn `narrative logs`. Keep living docs modular; `audit.maxLivingDocBytes` / `audit.livingDocs` plus `overwatch.mjs archive` prevent bloat.
- **Tiered receipt freshness:** treat `DRIVE_CODE_MIDWAVE_LAG` as advisory when the receipt is clean and `< 6h` old, escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`; keep `rcloneConfigPath` only in untracked `.agent-harness.local.json`.

## Drive Integrity Gates

- Every wakeup checks `INDEX.md` freshness (`24h` mtime or declared timestamp, live `HEAD <sha>`, and active session topology), receipt `head` parity, and bundle completeness.
- Flag stale `INDEX.md` or stale `code/`, empty `snapshots/` after a major milestone, dirty or unreceipted sync, and unreceipted uploads directly as `VIOLATION`.
- Fail closed on a mismatch: pause dispatch/rotation, refresh through the local harness, and re-run `agent-harness` gates before resuming.
- Confirm `_COMPLETE.json` exists on the newest `results/` and `snapshots/` bundles; upload the marker last and never leave an empty milestone snapshot directory.
- **Anti-drift escalation:** when the same `VIOLATION` repeats across 2 consecutive turns (for example `DRIVE_NON_MARKDOWN_DOC` or stale `research/`), record `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED` at streak `>= 2`) and dispatch a bounded cleanup worker instead of re-reporting. Before milestone/release sign-off require fresh rendered UI/output artifacts uploaded along with automated bootstrap and live server proof (cold-start launchability), not just green unit tests.
