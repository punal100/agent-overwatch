---
name: project-drive-sync
description: Use when syncing, organizing, or checking a project, dataset, asset, requirement, or status in Google Drive, including casual, leading, or observational prompts on Drive freshness or receipts.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Project Drive Sync (Web Orchestrator Skill)

Drive layout, asset offload, and operator image-paste visual verification; load the standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`).

## Orient & Strict 7-Part Raw `.md` Layout

Search `Projects` (`<DRIVE_PROJECTS_FOLDER_ID>`) first, mirror user grouping, then raw `.md` `INDEX.md` and `docs/`. Keep seven parts per project:

1. `INDEX.md` - raw UTF-8 `.md` `<=1-page pointer map` instead of native Google Docs or narrative logs.
2. `code/` - one-way PC -> Drive git-tracked copy (`git ls-files` whitelist) plus `_DRIVE_SYNC_RECEIPT.json` (`rclone copy --files-from-raw` instead of `rclone sync`).
3. `docs/` - mandatory folder with `docs/releases/*.md` and `docs/decisions/*.md`.
4. `research/<topic>/*.md` - focused subdirs, `<= 25` files each.
5. `results/YYYY-MM-DD-<label>/` - dated bundles with atomic `_COMPLETE.json` strictly LAST.
6. `data/` - heavy assets, shared cross-project datasets in `Projects/_<Shared_Dataset>/` with `schema_version` and `legacy_folder_map`.
7. `snapshots/YYYY-MM-DD-<milestone>/` - immutable dated backups with `_COMPLETE.json` strictly LAST.

Use raw `.md` only for agent docs (`INDEX.md`, `docs/`, `research/`, `results/`) rather than native Google Docs (`.doc`/`.docx`); author via single-flight `rclone copyto` or the harness sync helper. Keep docs under `50 KB` (`51200` B), `INDEX.md` a pointer map, and keep living docs modular (`<=1-page pointer map`, small docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`) with completed sections archived when a living doc nears its configured ceiling.

## Drive Freshness Gate

- Run the read-only workspace audit (`rclone lsjson` only, never writes/moves/deletes) with limits (`--max-doc-bytes 51200`, `--max-dir-files 25`) and advisory default; strict findings: `DRIVE_MISSING_INDEX_MD`, `DRIVE_MISSING_DOCS_FOLDER`, `DRIVE_NON_MARKDOWN_DOC`, `DRIVE_DUPLICATE_STEM_FORMATS`, `DRIVE_DOC_MONOLITH_OR_CATCHALL`, `DRIVE_MISSING_COMPLETE_MARKER`.
- Compare Drive `code/` and `INDEX.md` with local `HEAD <sha>`; refresh one-way on mismatch. Treat `INDEX.md` as stale when older than `24h`, behind `HEAD`, or pointing at a settled or pre-rotation Main Orchestrator thread.
- Verify `code/_DRIVE_SYNC_RECEIPT.json` SHA (`head`) against `git rev-parse HEAD`; surface `DRIVE_CODE_STALE_HEAD`, `DRIVE_CODE_RECEIPT_STALE`, `DRIVE_CODE_DIRTY_SYNC`; keep `DRIVE_CODE_MIDWAVE_LAG` advisory clean `< 6h` (escalating at `>= 6h` / `>= 24h`).
- **Expanded Zero-Parrot Gate:** flag stale raw `.md` `INDEX.md`/`docs/` or stale `code/`, `snapshots/` left empty after major milestones, dirty or unreceipted Drive sync, receipt SHA mismatch, and any strict workspace audit finding as `VIOLATION`; fail closed when refresh cannot complete.
- **Lean Fast-Ship cadence:** keep routine commits/merges on the inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md` check); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates, never as per-commit ceremony. Keep fresh artifacts content-anchored: tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) plus `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256; never walk gitignored paths and never stamp or rely on HEAD SHA alone.

## Transport, Wakeup & Rotation

- `rclone` is primary (flags in [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md)), `gws` fallback only. Resolve the rclone config path from local untracked config (never tracked config); hold the single-flight lock, assert zero active `rclone` processes, run from ONE designated sync host, and use read-only `rclone dedupe --dedupe-mode list` instead of bare `rclone dedupe`. **Full-resolution audits when UI/visual output exists:** local T3/coding agents inspect full-resolution visual artifacts locally and archive the bundle + `summary.md` to Drive `results/`; the Web AI supervisor reads `summary.md` and, when direct image inspection is needed, MUST explicitly name and ask the operator which exact image filename(s)/Drive path(s) to paste into chat - never call disabled `read_image` and never base64-stream binaries over MCP stdout.
- **Column-0 `/goal` on EVERY spawned session:** `t3_thread_launch`, `delegate_task`, rotations, and 15m supervisors start at column 0 with `/goal ` (zero attachments/leading whitespace; pointer `<= 500` chars, `< 4,000` max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or pass `role: "general"` (non-general prepends `Act as the <role> sub-agent...` and breaks `^/goal`), role rules inside `/goal`, `interactionMode: "plan"` for read-only; spawn without column-0 `/goal ` = `VIOLATION`.
- Read `operator-words.md`, `GOAL.md`, `TODO.md`, and `_handoff/HANDOFF.md`; confirm the Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`, root-bound, `projectId`-pinned, `/goal` wakeup, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`) owns the schedule and spend at most one control-plane call. Keep healthy/unchanged wakeups delta-only `<= 12` lines, rotate every 12-15 wakeups via `web-session-handoff`, and resolve `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config (fifth `cron` tier; keep providers enabled, never guess models).
- Spend one research action on a `>= 90`min blocker (`researchStale`). Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED` after the Freshness Gate passes: write `<= 40`-line `_handoff/HANDOFF.md`, launch a successor with explicit `modelSelection`, drain active wave first and confirm successor running via `t3_thread_list` before settle (`SUCCESSOR_NOT_RUNNING`), and run only the milestone/release task-first L3 verifier pass (skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; L3 blocks ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts, never comments or doc phrasing).
- **Anti-drift & launchability:** escalate a repeated `VIOLATION` across 2 consecutive turns (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; upload fresh rendered UI/output artifacts when UI/visual output exists, with real end-to-end startup/execution proof of cold-start launchability before sign-off; keep `<= 12-15`-line replies, `Always allow` Turn 1, `<= 20`-line handoffs, `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers blocking done, `operator-words.md` human-only verbatim, privacy leaks/personal paths out of tracked files, no mid-wave rotation while child workers are running (drain active wave first), zero `Start-Sleep`/`t3_thread_wait` polling loops, and `<=3` disjoint worktrees with single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, and clean `.cache/briefs/` after use.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/drive-layout-and-receipts.md`](references/drive-layout-and-receipts.md) | 7-part layout, read-only audit, receipts, bundles |
| [`references/rclone-errors-and-flags.md`](references/rclone-errors-and-flags.md) | Single-flight, flags, config resolution, errors |
| [`references/wakeup-and-rotation.md`](references/wakeup-and-rotation.md) | Wakeup preconditions, cadence, rotation, scope |
