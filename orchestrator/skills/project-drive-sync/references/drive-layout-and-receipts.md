# Drive Layout, Receipts & Bundle Completeness

Owned by `project-drive-sync`. Apply with the standing Skills loaded and heavy Drive workspace scans limited to explicit milestone/release gates.

## Shared Projects and Datasets

- Keep every active project under a top-level `Projects/` folder (`<DRIVE_PROJECTS_FOLDER_ID>`), mirroring the user's grouping on disk; do not invent category folders the user does not use.
- Shared cross-project assets belong under `Projects/_<Shared_Dataset>/` (one `_`-prefixed dataset at a time) instead of duplicate per-project copies; keep `schema_version` and `legacy_folder_map` in the dataset manifest so renames stay traceable.
- Keep `research/` permanent and mirrored: back up supervision research into Drive `research/` and `docs/research/` so it is never stranded only in gitignored `.cache/`.

## Strict 7-Part Raw `.md` Drive Standard

Every project workspace uses seven parts under `Projects/<Project>/`:

1. `INDEX.md` - raw UTF-8 Markdown pointer map (`<=1-page`): identity, active branch/`HEAD`, session topology, links. NEVER a native Google Doc.
2. `code/` - one-way clean git mirror refreshed by the sync helper plus `_DRIVE_SYNC_RECEIPT.json` (`rclone copy --files-from-raw` instead of `rclone sync`); local git remains the single source of truth.
3. `docs/` - mandatory dedicated top-level folder with `docs/releases/*.md` and `docs/decisions/*.md`.
4. `research/<topic>/*.md` - focused topic subdirectories (never a flat catch-all dump or `> 50 KB` monolith).
5. `results/YYYY-MM-DD-<label>/` - run bundle with `summary.md` and `_COMPLETE.json` uploaded strictly last.
6. `data/` - heavy binaries, datasets, models, media, and builds.
7. `snapshots/YYYY-MM-DD-<milestone>/` - immutable dated copies with `_COMPLETE.json` uploaded strictly last.

- **Raw `.md` only:** ban native Google Docs (`application/vnd.google-apps.document`), `.doc`, and `.docx` for agent-consumed project docs (`INDEX.md`, `docs/`, `research/`, `results/`). Author with single-flight `rclone copyto` or raw `.md` upload; never create native Google Docs.
- **Zero split formats:** forbid same-stem Google Doc + `.md` sibling duplicates in one folder or across a root/archive split.
- **Keep docs focused:** split any `.md` doc above `50 KB` (`51200` B) into small single-purpose docs; keep any `research/` directory at or under `25` files in topic subdirectories.
- `INDEX.md` is the editorial pointer map; refresh raw `.md` copies from the repository with `rclone copyto` or the sync helper.

## Read-Only Workspace Hygiene Audit

Run the read-only workspace audit against `<remote>:<project>` with `--max-doc-bytes 51200 --max-dir-files 25 --strict --json`; it calls only `rclone lsjson --recursive` and never writes, moves, or deletes on Drive. Offline fixture mode feeds a `lsjson` snapshot to `auditDriveWorkspace(snapshot, opts)` for tests; keep this audit on milestone/release gates rather than per-commit ceremony (routine inner loop <5s stays `git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`).

Advisory default (exit `0`); strict exits non-zero on findings:

| Code | Meaning |
| --- | --- |
| `DRIVE_MISSING_INDEX_MD` | Root `INDEX.md` missing; distinguishes `INDEX` stored as a native Google Doc or `.doc`/`.docx`. |
| `DRIVE_MISSING_DOCS_FOLDER` | Dedicated top-level `docs/` folder missing or empty shell. |
| `DRIVE_NON_MARKDOWN_DOC` | Native Google Doc (`Size === -1` or `application/vnd.google-apps.document`) or `.doc`/`.docx` in root, `docs/`, `research/`, or `results/`. |
| `DRIVE_DUPLICATE_STEM_FORMATS` | Same-stem `.md` and Google Doc / `.docx` sibling in one folder or across a root/archive split. |
| `DRIVE_DOC_MONOLITH_OR_CATCHALL` | `.md` doc above `maxDocBytes` (`51200` B) or a `research/` directory holding more than `maxDirFiles` (`25`) files. |
| `DRIVE_MISSING_COMPLETE_MARKER` | Non-archive bundle directory under `results/` or `snapshots/` missing `_COMPLETE.json`. |

## Receipt Schema v1 and Legacy Migration

A clean-tree receipt is required before any rotation or handoff. `.cache/drive-sync-receipt.json` (local) and `code/_DRIVE_SYNC_RECEIPT.json` (uploaded) carry schema v1 keys: `schemaVersion`, `syncedAt`, `head` (local `HEAD` SHA), `branch`, `dirty`, `mode`, `remote`, `files`, `bytes`, `skipped`, `skippedByReason`, and `manifestSha256`.

Legacy receipts without `schemaVersion` normalize to v1 on read (missing optional keys default safely), migrate atomically on the next successful sync, and wakeups warn instead of crashing on malformed or partially written receipts. A failed or truncated write preserves previous bytes and never leaves a half-written receipt.

- `_DRIVE_SYNC_RECEIPT.json` is uploaded via `rclone copyto` only after the source copy completes; missing, stale, or mismatched receipt is a `DRIVE_RECEIPT` failure.
- `--allow-dirty` annotates `dirty: true`; `--no-receipt` skips the write explicitly; `--skip-rclone-check` is for offline fixtures only. Dirty tracked files abort with `DIRTY_TREE_ABORT` even under `--force`; never claim `HEAD` parity from uncommitted edits labeled committed `HEAD`. Legacy receipts normalize to v1 while keeping `headSha`/`head` aliases readable.

## Atomic Bundle Markers

- Upload `_COMPLETE.json` strictly LAST on every `results/YYYY-MM-DD-<label>/` bundle and `snapshots/YYYY-MM-DD-<milestone>/` archive; the marker carries file count and checksum set so partial uploads are detectable.
- Run the post-edit checksum finalizer LAST: after writing outputs, recompute hashes and verify `rclone md5sum` reports `0` mismatches before landing `_COMPLETE.json`.
- Treat bundles missing `_COMPLETE.json` as incomplete or aborted until verified; never advertise them in `INDEX.md` as final.
- Snapshots are immutable after completion; never patch a snapshot in place. A correction becomes a new dated snapshot with an `ARCHIVED-YYYY-MM-DD-` predecessor if needed.

## Archive and Naming

- Date-prefix run artifacts (`results/YYYY-MM-DD-<label>/`, `snapshots/YYYY-MM-DD-<milestone>/`) with short, lowercase, hyphenated labels; move superseded docs into `archive/` or add an `ARCHIVED-YYYY-MM-DD-` prefix instead of overwriting.
- Keep `INDEX.md` a `<=1-page pointer map`; route release summaries, decisions, and audits into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/` small docs rather than monolithic narratives or per-turn narrative logs. Archive completed living-doc sections near the configured ceiling.
- **Tiered receipt freshness:** `DRIVE_CODE_MIDWAVE_LAG` is advisory when the receipt is clean and `< 6h` old, escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`; keep rclone config path only in untracked local config.

## Drive Integrity Gates

- Every wakeup checks `INDEX.md` freshness (`24h` mtime or declared timestamp, live `HEAD <sha>`, active session topology), receipt `head` parity, and bundle completeness; heavy workspace scans wait for explicit milestone/release gates.
- Flag stale `INDEX.md`/`code/`, empty `snapshots/` after a major milestone, dirty or unreceipted sync, and unreceipted uploads directly as `VIOLATION`; fail closed on mismatch by pausing dispatch/rotation, refreshing through the local harness, and re-running project gates before resuming.
- Confirm `_COMPLETE.json` exists on the newest `results/` and `snapshots/` bundles; upload the marker last and never leave an empty milestone snapshot directory.
- **Anti-drift escalation:** when the same `VIOLATION` repeats across 2 consecutive turns (for example `DRIVE_NON_MARKDOWN_DOC` or stale `research/`), record it (`VIOLATION_ESCALATION_REQUIRED` at streak `>= 2`) and dispatch a bounded cleanup worker instead of re-reporting. Before milestone/release sign-off require fresh rendered UI/output artifacts uploaded with automated bootstrap and live server proof (cold-start launchability), not just green unit tests; verify target-host runtime proof (`runtimeProof.hosts`, fail closed on `RUNTIME_CPU_FALLBACK`) and Never-Blame-Input raw artifact checks; keep `operator-words.md` human-only verbatim and privacy leaks/personal paths out of tracked files.
