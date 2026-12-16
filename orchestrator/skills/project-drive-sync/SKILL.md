---
name: project-drive-sync
description: Use when syncing, organizing, or checking a project, dataset, asset, requirement, or status in Google Drive, including casual, leading, or observational prompts on Drive freshness or receipts.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Project Drive Sync (Web Orchestrator Skill)

Cloud handoffs, heavy-asset offload, and zero-MCP-payload visual verification for Web AI and PC agents. Load standing `Skills` on every wakeup.

## 1. Orient in Drive First

1. Search `Projects` (`<DRIVE_PROJECTS_FOLDER_ID>`) via `drive:search_files` before creating folders; mirror user grouping and never invent category names.
2. Read raw `.md` `INDEX.md` first for local path, active milestone, and latest `research/` / `results/` links.

## 2. Seven-Part Strict Raw `.md` Per-Project Layout

Under the root Drive `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`):

1. **`INDEX.md` (raw UTF-8 `.md`):** strict `<=1-page pointer map` of current identity, branch/`HEAD`, session topology, links only. NEVER a native Google Doc; NEVER append per-turn/per-release narrative logs.
2. **`code/` (one-way PC -> Drive live sync):** continuously updated one-way copy of git-tracked source (`git ls-files` whitelist). Never edit on Drive; local git is the single source of truth, and the local harness refreshes it after milestones/rotations via `drive-code-sync.mjs` (`rclone copy --files-from-raw` default; `gws` fallback only).
3. **`docs/` (mandatory top-level folder):** focused raw `.md` docs including `docs/releases/*.md` and `docs/decisions/*.md`.
4. **`research/<topic>/*.md`:** focused topic subdirs; never flat catch-all dumps (`> 25` files/dir) or `> 50 KB` monolithic docs.
5. **`results/YYYY-MM-DD-<label>/`:** dated run bundles (`summary.md`, JSON benchmarks, full-resolution audit PNGs) with atomic `_COMPLETE.json` uploaded strictly LAST (`--write-complete`).
6. **`data/`:** heavy datasets, models, media, and distributable builds; shared cross-project assets belong under `Projects/_<Shared_Dataset>/` instead of duplicate per-project copies.
7. **`snapshots/YYYY-MM-DD-<milestone>/`:** immutable read-only dated milestone backups with `_COMPLETE.json` strictly LAST; cut one at each major release/milestone closeout so `snapshots/` never stays empty.

## 3. Strict Raw `.md` Standard & Modular Hygiene

- **Raw `.md` only:** ban native Google Docs (`application/vnd.google-apps.document`), `.doc`, `.docx` for agent-consumed text docs (`INDEX.md`, `docs/`, `research/`, `results/`). Author via local single-flight `rclone copyto` / `drive-code-sync.mjs` or raw `.md` upload; never create native Google Docs.
- **Zero split formats:** forbid same-stem Google Doc + `.md` duplicates in one folder or across root/archive split.
- **Anti-bloat:** keep `INDEX.md` a `<=1-page pointer map`; route growth into small docs in `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`. Keep living docs (`_handoff/HANDOFF.md`, `docs/progress/TODO.md`) modular; `audit.maxLivingDocBytes` / `audit.livingDocs` via `overwatch.mjs audit` flags bloat.

## 4. Drive Freshness Gate

Run on every scheduled wakeup and before every session rotation:

- **Read-only workspace audit:** run `node scripts/agent/drive-code-sync.mjs --audit-workspace --remote <remote>:<project> --strict` (advisory default; `--json`; `--fixture <json>` offline; `rclone lsjson` only, never mutates Drive). Findings: `DRIVE_MISSING_INDEX_MD`, `DRIVE_MISSING_DOCS_FOLDER`, `DRIVE_NON_MARKDOWN_DOC`, `DRIVE_DUPLICATE_STEM_FORMATS`, `DRIVE_DOC_MONOLITH_OR_CATCHALL`, `DRIVE_MISSING_COMPLETE_MARKER`.
- Compare Drive `code/` and `INDEX.md` against local `git rev-parse --short HEAD`; on mismatch, dispatch a one-way PC -> Drive refresh before dispatch or rotation.
- Confirm the newest `results/` bundle matches the latest verified run, carries atomic `_COMPLETE.json`, and its `research/` links resolve.
- Treat `INDEX.md` as stale when older than `24h`, behind local `HEAD <sha>`, or still pointing at a settled or pre-rotation Main Orchestrator thread; refresh with `code/`.
- **DRIVE_RECEIPT verification (agent-harness gate):** verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA (`head`) against local `git rev-parse HEAD`, not just `INDEX.md`; surface `DRIVE_CODE_STALE_HEAD`, `DRIVE_CODE_RECEIPT_STALE`, `DRIVE_CODE_DIRTY_SYNC` from `wakeup --json` `report.drive.receipt`; fail closed and dispatch one-way `drive-code-sync.mjs` refresh.
- **Expanded Zero-Parrot Gate:** flag stale `INDEX` or stale `code/`, `snapshots/` left empty after major milestones, dirty or unreceipted Drive sync, receipt SHA mismatch, and any `--audit-workspace --strict` finding directly as `VIOLATION`; fail closed if refresh cannot complete.

## 5. Transport, Wakeup & Rotation Essentials

- **Transport:** `rclone` is primary (flags in [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md)); `gws` CLI fallback only. `rclone sync` is never run against Drive `code/`; uploads use `rclone copy --files-from-raw`. **Full-resolution audits:** The local harness runs the multi-image audit and writes `summary.md`; Web AI spot-checks `1-2` images via native `read_image`, never base64 via MCP.
- **Single-flight:** hold the machine-wide lock, assert zero active `rclone` processes, run one repo at a time, route multi-machine writes through ONE designated sync host. `--check-dedupe` is read-only and aborts with `DRIVE_DUPLICATES_DETECTED`; NEVER run bare `rclone dedupe`. See [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md) for 3-way error classes.
- **Wakeup:** read `operator-words.md`, `GOAL.md`, `TODO.md`, and `_handoff/HANDOFF.md`; confirm the Dedicated T3 Cron Supervisor (`everyMs: 1200000`) owns the schedule; spend at most one control-plane call.
- **Steering and queue hygiene:** steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); never `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating inspect `t3_queue` entries (message + `targetRunId`), classify handled-callback/stale/duplicate vs live/unhandled, cancel ONLY verified handled-callback/stale/duplicate callbacks (never blind-cancel all queued entries or live work), promote still-needed follow-ups, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount`, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- **Research and rotation:** spend one bounded research action per wakeup while the hardest blocker is `>= 90` minutes old (`researchStale`). Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`, whichever hits first, after the Freshness Gate passes. Write a `<= 40`-line `_handoff/HANDOFF.md`, launch the successor with explicit `modelSelection`, and pass `agent-harness` gates plus an independent read-only verifier (`edit: deny`).

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/drive-layout-and-receipts.md`](references/drive-layout-and-receipts.md) | Strict 7-part raw `.md` standard, clean authoring, read-only workspace audit, receipts v1/legacy, bundle completeness, archive naming |
| [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md) | Single-flight, tuned flags, lock safety, 3-way error classification, read-only dedupe |
| [`references/wakeup-and-rotation.md`](references/wakeup-and-rotation.md) | Wakeup preconditions, research cadence, rotation order, watchdog, modelSelection/verifier gates |

## Never

- Never create native Google Docs, `.doc`, or `.docx` for agent-consumed text docs (`INDEX.md`, `docs/`, `research/`, `results/`); never leave `docs/` missing or dump a catch-all research folder or `> 50 KB` monolith.
- Never edit Drive `code/` or `snapshots/` in place; local git is the single source of truth and `snapshots/` stay immutable.
- Never run `drive-code-sync.mjs` Drive -> PC or push a dirty/unreceipted sync; never print, cat, or commit `rclone.conf`, OAuth tokens, or live IDs.
- Never append per-turn or per-release narrative logs to `INDEX.md`; keep it a `<=1-page pointer map` and split growing content into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/`.
- Never run bare `rclone dedupe`; never ignore a stale `INDEX.md`/`code/`/receipt or leave `snapshots/` empty after a major milestone; report `VIOLATION` and fail closed.
