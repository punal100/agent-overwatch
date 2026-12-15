---
name: project-drive-sync
description: Use when syncing, organizing, or checking a project, dataset, asset, requirement, or status in Google Drive, including casual, leading, or observational prompts on Drive freshness or receipts.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Project Drive Sync (Web Orchestrator Skill)

Standardizes cloud handoffs, heavy-asset offloading, and zero-MCP-payload visual verification between a Web AI orchestrator and local PC coding agents. Load the standing `Skills` on every wakeup.

## 1. Orient in Drive Before Creating Anything

1. Search the root `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`) via `drive:search_files` before creating any subfolder so project history is never split across duplicates.
2. Mirror the user's top-level grouping on disk (or keep flat under `Projects/`). Never invent domain-specific category names unless the user already uses them.
3. Read the project's `INDEX` doc first if it exists to recover the local path, active milestone, and latest `research/` / `results/` links in one step.

## 2. Six-Part Per-Project Layout

Under the root Drive `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`):

1. **`INDEX` (Google Doc):** strict `<=1-page pointer map` of current identity, active branch/`HEAD`, active session topology, and links only. NEVER append per-turn/per-release narrative logs into `INDEX`.
2. **`research/` (Web AI write -> PC agent read):** dated briefs and specs (`research/<topic>/` or `YYYY-MM-DD-<topic>.md`). Back up permanent supervision research into Drive `research/` and `docs/research/` so nothing is stranded only in gitignored `.cache/`.
3. **`results/` (PC agent write -> Web AI read):** dated run bundles (`results/YYYY-MM-DD-<label>/`) containing `summary.md`, JSON benchmarks, and full-resolution visual-audit PNGs.
4. **`data/`:** heavy datasets, models, media, and distributable builds; shared cross-project assets belong under `Projects/_<Shared_Dataset>/` instead of duplicate per-project copies.
5. **`code/` (One-Way PC -> Drive Live Sync):** one continuously updated, one-way copy of the **git-tracked** repository source (`git ls-files` is the whitelist). Never edit it on Drive. Local git remains the single source of truth; the local coding harness refreshes this copy after milestones and session rotations with `scripts/agent/drive-code-sync.mjs` (`rclone copy --files-from-raw` by default; `gws` is fallback only).
6. **`snapshots/` (Immutable):** immutable read-only dated milestone backups (`snapshots/YYYY-MM-DD-<milestone>/`); cut one at every major release or milestone closeout so `snapshots/` does not silently stay empty.

## 3. Modular Drive Hygiene & Anti-Bloat

- Keep `INDEX` a strict `<=1-page pointer map`: current identity, active branch/`HEAD`, active session topology, and links only. NEVER append per-turn/per-release narrative logs to `INDEX` or one monolithic doc.
- Route growing history, release summaries, decisions, audits, and multi-topic briefs into small single-purpose docs in dedicated Drive subfolders: `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/`. Rewriting one giant doc every turn creates context rot; split or archive instead.
- Keep repository living docs modular too (`_handoff/HANDOFF.md`, `docs/progress/TODO.md`); `audit.maxLivingDocBytes` / `audit.livingDocs` via `overwatch.mjs audit` flags any living doc over its configured cap.

## 4. Drive Freshness Gate

Run on every scheduled wakeup and before every session rotation:

- Compare Drive `code/` and `INDEX` against local `git rev-parse --short HEAD`; if they disagree, dispatch a one-way PC -> Drive refresh before dispatch or rotation.
- Confirm the newest `results/` bundle matches the latest verified run, carries an atomic `_COMPLETE.json` uploaded strictly LAST (`--write-complete`), and its `research/` links resolve.
- Treat `INDEX` as stale when older than `24h`, behind local `HEAD <sha>`, or still pointing at a settled or pre-rotation Main Orchestrator thread; refresh it with `code/`.
- **DRIVE_RECEIPT verification (agent-harness gate):** on every wakeup verify the live `code/_DRIVE_SYNC_RECEIPT.json` SHA (`head`) against local `git rev-parse HEAD`, not just the `INDEX` summary; surface `DRIVE_CODE_STALE_HEAD` and `DRIVE_CODE_RECEIPT_STALE` from `wakeup --json` `report.drive.receipt` (plus `DRIVE_CODE_DIRTY_SYNC` for dirty receipts), fail closed on a mismatch, and dispatch a one-way `drive-code-sync.mjs` refresh before dispatch or rotation.
- **Expanded Zero-Parrot Gate:** flag stale `INDEX` or stale `code/`, `snapshots/` left empty after major milestones, any dirty or unreceipted Drive sync, and any receipt SHA that disagrees with local `HEAD` directly as `VIOLATION` - never rationalize them away. Fail closed if a refresh cannot complete.

## 5. Transport, Wakeup & Rotation Essentials

- **Transport:** `rclone` is primary (tuned flags live in [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md)); `gws` CLI is fallback only. `rclone sync` is never run against Drive `code/`; uploads use `rclone copy --files-from-raw`. **Full-resolution audits:** The local harness runs the multi-image audit and writes `summary.md`; the Web AI spot-checks `1-2` images via native `read_image`, never base64-encoding binaries through MCP.
- **Single-flight:** take the machine-wide lock held by `drive-code-sync.mjs`, assert zero active `rclone` processes, run one repo at a time, and route multi-machine writes through ONE designated sync host. `--check-dedupe` uses read-only `rclone dedupe --dedupe-mode list` and aborts with `DRIVE_DUPLICATES_DETECTED`; NEVER run bare `rclone dedupe`. 3-way errors: `rateLimitExceeded` (dedicated personal OAuth `client_id`), `userRateLimitExceeded` / `750 GB/day` (cool down, stop-on-limit), `invalid_grant` (`rclone config reconnect`).
- **Wakeup:** read `operator-words.md`, `GOAL.md`, `TODO.md`, and `_handoff/HANDOFF.md`; confirm the Dedicated T3 Cron Supervisor (`everyMs: 1200000`) owns the schedule; spend at most one control-plane call.
- **Steering and queue hygiene:** steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); never `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`), classify callbacks as handled-callback/stale/duplicate vs live/unhandled, cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or live/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- **Research and rotation:** while the hardest blocker is `>= 90` minutes old (`researchStale`), spend one bounded research action per wakeup. Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`, whichever hits first, after the Freshness Gate passes. Write a `<= 40`-line `_handoff/HANDOFF.md`, launch the successor with explicit `modelSelection`, and pass `agent-harness` gates plus an independent read-only verifier (`edit: deny`).

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/drive-layout-and-receipts.md`](references/drive-layout-and-receipts.md) | Shared datasets, Google Doc vs raw Markdown, receipt schema v1/legacy migration, bundle completeness, archive naming |
| [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md) | Full single-flight protocol, tuned flags, lock/provenance, 3-way error classification, read-only dedupe |
| [`references/wakeup-and-rotation.md`](references/wakeup-and-rotation.md) | Wakeup preconditions, research cadence, rotation order, stall watchdog, modelSelection and verifier gates |

## Never

- Never edit Drive `code/` or `snapshots/` in place; local git is the single source of truth and `snapshots/` stay immutable.
- Never run `drive-code-sync.mjs` Drive -> PC or push a dirty/unreceipted sync.
- Never append per-turn or per-release narrative logs to `INDEX`; keep it a `<=1-page pointer map` and split growing content into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/`.
- Never print, cat, or commit `rclone.conf`, OAuth tokens, or live IDs.
- Never run bare `rclone dedupe`; use `rclone dedupe --dedupe-mode list` unless the operator confirmed a reviewed mutating mode.
- Never ignore a stale `INDEX`/`code/`/receipt or leave `snapshots/` empty after a major milestone; report `VIOLATION` and fail closed.
