---
name: project-drive-sync
description: Use when syncing, organizing, or checking a project, dataset, asset, requirement, or status in Google Drive, including casual, leading, or observational prompts on Drive freshness or receipts.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Project Drive Sync (Web Orchestrator Skill)

Drive layout, asset offload, and zero-MCP visual verification; load standing `Skills` on every wakeup.

## Orient & Strict 7-Part Raw `.md` Layout

Search `Projects` (`<DRIVE_PROJECTS_FOLDER_ID>`) first, mirror user grouping, then raw `.md` `INDEX.md` and `docs/`. Keep seven parts per project:

1. `INDEX.md` - raw UTF-8 `.md` `<=1-page pointer map` instead of native Google Docs or narrative logs.
2. `code/` - one-way PC -> Drive git-tracked copy (`git ls-files` whitelist) via `drive-code-sync.mjs`.
3. `docs/` - mandatory folder with `docs/releases/*.md` and `docs/decisions/*.md`.
4. `research/<topic>/*.md` - focused subdirs, `<= 25` files each.
5. `results/YYYY-MM-DD-<label>/` - dated bundles with atomic `_COMPLETE.json` strictly LAST.
6. `data/` - heavy assets, shared cross-project datasets in `Projects/_<Shared_Dataset>/` with `schema_version` and `legacy_folder_map`.
7. `snapshots/YYYY-MM-DD-<milestone>/` - immutable dated backups with `_COMPLETE.json` strictly LAST.

Use raw `.md` only for agent docs (`INDEX.md`, `docs/`, `research/`, `results/`) rather than native Google Docs (`.doc`/`.docx`); author via single-flight `rclone copyto` / `drive-code-sync.mjs`. Keep docs under `50 KB` (`51200` B), `INDEX.md` a pointer map, and run `overwatch.mjs archive` before living-doc (`maxLivingDocBytes`, `livingDocs`) bloat.

## Drive Freshness Gate

- Run `node scripts/agent/drive-code-sync.mjs --audit-workspace --remote <remote>:<project> --strict` (read-only `rclone lsjson`). Findings: `DRIVE_MISSING_INDEX_MD`, `DRIVE_MISSING_DOCS_FOLDER`, `DRIVE_NON_MARKDOWN_DOC`, `DRIVE_DUPLICATE_STEM_FORMATS`, `DRIVE_DOC_MONOLITH_OR_CATCHALL`, `DRIVE_MISSING_COMPLETE_MARKER`.
- Compare Drive `code/` and `INDEX.md` with local `HEAD <sha>`; refresh one-way on mismatch. Treat `INDEX.md` as stale when older than `24h`, behind `HEAD`, or pointing at a settled or pre-rotation Main Orchestrator thread.
- Verify `code/_DRIVE_SYNC_RECEIPT.json` SHA (`head`) against `git rev-parse HEAD`; surface `DRIVE_CODE_STALE_HEAD`, `DRIVE_CODE_RECEIPT_STALE`, `DRIVE_CODE_DIRTY_SYNC` from `wakeup --json` `report.drive.receipt` (`agent-harness` gate); keep `DRIVE_CODE_MIDWAVE_LAG` advisory clean `< 6h` (escalating at `>= 6h` / `>= 24h`).
- **Expanded Zero-Parrot Gate:** flag stale raw `.md` `INDEX.md`/`docs/` or stale `code/`, `snapshots/` left empty after major milestones, dirty or unreceipted Drive sync, receipt SHA mismatch, and any `--audit-workspace --strict` finding as `VIOLATION`; fail closed when refresh cannot complete.

## Transport, Wakeup & Rotation

- `rclone` is primary (flags in [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md)), `gws` fallback only. Resolve `rcloneConfigPath` from local `.agent-harness.local.json` instead of tracked `.agent-harness.json`; hold the single-flight lock, assert zero active `rclone` processes, run from ONE designated sync host, and use read-only `--check-dedupe` instead of bare `rclone dedupe`. **Full-resolution audits:** The local harness runs the multi-image audit and writes `summary.md`; spot-check `1-2` images via `read_image`.
- Read `operator-words.md`, `GOAL.md`, `TODO.md`, and `_handoff/HANDOFF.md`; confirm the Dedicated T3 Cron Supervisor (`everyMs: 1200000`) owns the schedule and spend at most one control-plane call. Keep healthy/unchanged wakeups delta-only `<= 12` lines, rotate every 12-15 wakeups via `web-handoff`, and resolve models via `overwatch.mjs models --repo . --tier <tier> --json` (5 tiers incl `cron`, `.agent-harness.local.json`).
- Spend one research action on a `>= 90`min blocker (`researchStale`). Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED` after Freshness Gate passes: write `<= 40`-line `_handoff/HANDOFF.md`, launch a successor with `modelSelection`, confirm it is `running` via `t3_thread_list` (`session-record --successor-running true`) before settle, and pass `agent-harness` gates plus an `edit: deny` verifier.
- **Anti-drift & launchability:** repeated `VIOLATION` across 2 turns (`DRIVE_NON_MARKDOWN_DOC` etc.) -> `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) + bounded cleanup worker; fresh rendered UI/output artifacts uploaded with bootstrap + live server prove cold-start launchability before sign-off; `<= 12-15`-line replies, `Always allow` Turn 1, `<= 20`-line handoffs.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/drive-layout-and-receipts.md`](references/drive-layout-and-receipts.md) | 7-part layout, audit, receipts, bundles |
| [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md) | Single-flight, flags, rcloneConfigPath, errors |
| [`references/wakeup-and-rotation.md`](references/wakeup-and-rotation.md) | Wakeup preconditions, cadence, rotation, scope |
