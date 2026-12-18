---
name: overwatch-drive-ship
description: Use when closing out a milestone or release through Drive sync, completion markers, snapshots, or sync error triage.
---
# Overwatch Drive Ship

Use only during Drive closeout or sync. Keep the repository clean, receipts fresh, transfers single-flight, and error handling classified.

## Strict 7-Part Raw `.md` Workspace

- Every project workspace follows the strict seven-part Drive layout: `INDEX.md` (raw UTF-8 `.md` pointer map), `code/`, mandatory dedicated `docs/` (`docs/releases/*.md`, `docs/decisions/*.md`), focused `research/<topic>/*.md`, dated `results/YYYY-MM-DD-<label>/`, `data/`, and immutable `snapshots/YYYY-MM-DD-<milestone>/`.
- Raw `.md` only for agent-consumed text docs (`INDEX.md`, `docs/`, `research/`, `results/`): never create native Google Docs (`application/vnd.google-apps.document`), `.doc`, or `.docx`, and never leave same-stem Google Doc + `.md` sibling duplicates in one folder or a root/archive split. Author with local single-flight `rclone copyto` / `drive-code-sync.mjs` or raw `.md` upload.
- Keep `INDEX.md` a `<=1-page pointer map`; split docs above `50 KB` (`51200` B) and keep each `research/` directory at or under `25` files instead of a catch-all dump. `code/` and `snapshots/` are never edited in place.

## Preconditions & Closeout

- Load this skill only when the milestone or slice is ready for Drive closeout; routine coding and verification must not invoke Drive sync.
- Before closeout, run the strictly read-only workspace audit: `node scripts/agent/drive-code-sync.mjs --audit-workspace --remote <remote>:<project> --strict --json` (or `overwatch.mjs sync --audit-workspace ...`; `--fixture <json>` for offline snapshots). It calls only `rclone lsjson` and never mutates Drive; findings are `DRIVE_MISSING_INDEX_MD`, `DRIVE_MISSING_DOCS_FOLDER`, `DRIVE_NON_MARKDOWN_DOC`, `DRIVE_DUPLICATE_STEM_FORMATS`, `DRIVE_DOC_MONOLITH_OR_CATCHALL`, and `DRIVE_MISSING_COMPLETE_MARKER`. Fix raw `.md`/`docs/`/monolith/split-format findings before shipping. When `DRIVE_NON_MARKDOWN_DOC` (or any `VIOLATION`) repeats across 2 consecutive turns, record `session-record --violation DRIVE_NON_MARKDOWN_DOC` (`VIOLATION_ESCALATION_REQUIRED`) and dispatch a bounded cleanup worker instead of re-reporting.
- Before milestone/release sign-off require end-to-end cold-start launchability proof: automated weight/prerequisite bootstrap, live server startup, and fresh rendered UI/output artifacts uploaded (not just green unit tests); verify target-host runtime proof (`runtimeProof.hosts`) and never-blame-input raw artifacts. Keep delta-only replies `<= 12-15` lines with `Always allow` Turn 1 and `<= 20`-line handoffs to prevent `100+`-click approval churn and early context rot.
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

- [`references/drive-error-classification.md`](references/drive-error-classification.md) - Contains the 3-way error decision matrix, sync receipt schema, multi-machine lock safety rules, and workspace hygiene audit finding notes; load when a sync fails, an audit finding or receipt/dedupe check needs interpretation, or lock contention must be resolved.
