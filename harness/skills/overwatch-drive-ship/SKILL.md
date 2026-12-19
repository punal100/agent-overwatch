---
name: overwatch-drive-ship
description: Use when closing out an explicit milestone or release through raw .md Drive sync, completion markers, snapshots, receipts, or sync error triage.
---
# Overwatch Drive Ship

Use only during explicit milestone/release Drive closeout or sync triage. Never run Drive sync or workspace scans in the per-commit/per-merge inner loop; commit ceremony stays local (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`).

## Strict 7-Part Raw `.md` Workspace

- Follow the strict seven-part Drive layout: `INDEX.md` (raw UTF-8 `.md` pointer map), `code/`, mandatory dedicated `docs/` (`docs/releases/*.md`, `docs/decisions/*.md`), focused `research/<topic>/*.md`, dated `results/YYYY-MM-DD-<label>/`, `data/`, and immutable `snapshots/YYYY-MM-DD-<milestone>/`.
- Author agent-consumed text docs (`INDEX.md`, `docs/`, `research/`, `results/`) as raw `.md` only; never create native Google Docs (`application/vnd.google-apps.document`), `.doc`, or `.docx`, and never keep same-stem Google Doc + `.md` sibling duplicates in one folder or a root/archive split. Author with local single-flight `rclone copyto` / `drive-code-sync.mjs` or raw `.md` upload.
- Keep `INDEX.md` a `<=1-page pointer map`; split docs above `50 KB` (`51200` B) and keep each `research/` directory at `<= 25` files instead of a catch-all dump. `code/` and `snapshots/` are never edited in place.

## Milestone/Release Closeout

- Load this skill only when the milestone or release is ready for Drive closeout; routine coding, inner-loop checks, and per-branch merges stay off Drive.
- Run the strictly read-only workspace audit: `node scripts/agent/drive-code-sync.mjs --audit-workspace --remote <remote>:<project> --strict --json` (or `overwatch.mjs sync --audit-workspace ...`; `--fixture <json>` for offline snapshots). It calls only `rclone lsjson` and never mutates Drive; findings are `DRIVE_MISSING_INDEX_MD`, `DRIVE_MISSING_DOCS_FOLDER`, `DRIVE_NON_MARKDOWN_DOC`, `DRIVE_DUPLICATE_STEM_FORMATS`, `DRIVE_DOC_MONOLITH_OR_CATCHALL`, and `DRIVE_MISSING_COMPLETE_MARKER`. The pure helper is `auditDriveWorkspace`.
- Fix raw `.md`/`docs/`/monolith/split-format findings before shipping. When `DRIVE_NON_MARKDOWN_DOC` or any `VIOLATION` repeats across 2 consecutive turns, record `session-record --violation DRIVE_NON_MARKDOWN_DOC` (`VIOLATION_ESCALATION_REQUIRED`) and dispatch a bounded cleanup worker instead of re-reporting.
- Before milestone/release sign-off require end-to-end cold-start launchability proof (real end-to-end startup and execution appropriate to the project type (CLI, library, service, UI, or app); fresh rendered UI/output artifacts when UI/visual output exists), Target-Host Runtime Proof (`runtimeProof.hosts`, required runtime capabilities), and Never-Blame-Input raw artifacts; green unit tests alone do not close the milestone. Keep delta-only reports `<= 12-15` lines, `Always allow` Turn 1, and `<= 20`-line handoffs.
- Confirm the working tree is clean for tracked files before `--apply`, commit intended changes, and confirm `.agent-harness.local.json` is gitignored. Preview first with `drive-code-sync.mjs --repo . --remote <remote>:<project>/code` (dry-run default); apply only after review with `--apply --check-dedupe`.
- Let `--apply` write `.cache/drive-sync-receipt.json` and upload `_DRIVE_SYNC_RECEIPT.json`; confirm receipt `schemaVersion`, `head`, `syncedAt`, and clean status before declaring closeout complete.
- Write bundle completion markers with `--write-complete <dir>` and upload `_COMPLETE.json` last; copy milestone `snapshots/` from clean committed state only. Keep the existing single-flight multi-machine `rclone` lock: see the reference for lock inspection, `--wait-sec`, and active-rclone preflight; never delete a live lock or run two syncs concurrently.
- Integration closeout: confirm `<=3` disjoint worktrees, single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when separate frontend/backend or multiple remote build queues exist, clean `.cache/briefs/`, and fresh green compiled/targeted tests before snapshotting.

## Dedupe & Error Triage

- Use only read-only dedupe: the `--check-dedupe` preflight or explicit `rclone dedupe --dedupe-mode list --dry-run`; never run bare or mutating `rclone dedupe`.
- Classify failures into one of three classes before retrying: quota/rate-limit, auth/config, or transient/network. Match the exact error text and follow the decision matrix in the reference; never merge classes or bare-retry a non-retryable error.
- Preserve receipts and evidence in the handoff; report head, file count, receipt action, and remaining warnings in a `<= 12-15` line delta without credentials or private paths.

## Column-0 /goal Spawn Contract

- EVERY spawned session (`t3_thread_launch`, `delegate_task`, rotations, 15m supervisors) starts column-0 `/goal ` (zero attachments/leading whitespace; pointer `<= 500` chars, `< 4,000` max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or pass `role: "general"` (non-general prepends `Act as ...` and breaks `^/goal`), role rules inside `/goal`, keep `interactionMode: "plan"` for read-only reviewers; spawn without column-0 `/goal ` = `VIOLATION`.

## References

- [`references/drive-error-classification.md`](references/drive-error-classification.md) - Contains the 3-way error decision matrix, sync receipt schema, multi-machine lock safety rules, workspace audit finding notes, and milestone-only cold-start/runtime sign-off reminders; load when a sync fails, an audit finding or receipt/dedupe check needs interpretation, or lock contention must be resolved.
