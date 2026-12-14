---
name: project-drive-sync
description: Stack-agnostic cloud workspace sync procedure for organizing Google Drive project folders into a six-part layout (INDEX, research/, results/, data/, one-way live code/, immutable snapshots/), using rclone as the primary PC-to-Drive transport (gws CLI strictly fallback) with zero MCP binary payloads, enforcing a Drive Freshness Gate, routing full-resolution visual audits to the local harness, and keeping Web AI read_image checks to 1-2 spot-check images. Also triggers on casual, leading, or observational project, dataset, asset, requirement, and status prompts without explicit mentions ("should we / shouldn't we", "could we / can we / can't we", "is it / is X", "i assume...", "wait so...", "did you...", "why is...", "which is better", "seems like / looks idle / i noticed", "question...", "..., yes?"), not only formal scheduled wakeups or sync turns.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Project Drive Sync (Web Orchestrator Skill)

Standardizes cloud handoffs, heavy-asset offloading, and zero-MCP-payload visual verification between a Web AI Orchestrator and local PC coding agents.

## 1. Orient in Drive Before Creating Anything

1. Search the root `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`) via `drive:search_files` before creating any subfolder so project history is never split across duplicates.
2. Mirror the user's top-level grouping on disk (or keep flat under `Projects/`). Never invent domain-specific category names unless the user already uses them.
3. Read the project's `INDEX` doc first if it exists to recover the local path, active milestone, and latest `research/` / `results/` links in one step.

## 2. Six-Part Per-Project Layout

Under your root Drive `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`):
1. **`INDEX` (Google Doc):** Single-page map of local repo path, stack/toolchain, active branch/`HEAD`, milestone status, active sessions/topology, and links to latest `research/`, `results/`, live `code/`, and immutable `snapshots/`.
2. **`research/` (Web AI write -> PC agent read):** Dated briefs and specs (`YYYY-MM-DD-<topic>.md`).
3. **`results/` (PC agent write -> Web AI read):** Dated run bundles (`YYYY-MM-DD-<label>/`) containing `summary.md`, JSON benchmarks, and full-resolution visual-audit PNGs.
4. **`data/`:** Heavy datasets, models, media, and distributable builds offloaded from local disks.
5. **`code/` (One-Way PC -> Drive Live Sync):** One continuously updated, one-way copy of the **git-tracked** repository source (`git ls-files` is the whitelist). Never edit it on Drive. Local git remains the single source of truth, and the local coding harness refreshes this copy after milestones and session rotations with `scripts/agent/drive-code-sync.mjs` (`rclone copy --files-from-raw` by default; `gws` sync is fallback only when `rclone` or the remote is unavailable/unconfigured).
6. **`snapshots/` (Immutable):** Immutable read-only dated milestone backups (`YYYY-MM-DD-<milestone>`) respecting `.gitignore` and skipping regenerable build/cache directories; never edited in place.

## 3. Drive Freshness Gate

Run this gate on every scheduled wakeup and before every session rotation so `INDEX`, `code/`, and the latest `results/` never go stale:

- Compare Drive `code/` and `INDEX` against local `git rev-parse --short HEAD`; if they disagree, dispatch the local harness to refresh one-way PC -> Drive before dispatching new work or rotating.
- Confirm the newest `results/` bundle matches the latest verified run and that `research/` links still resolve; refresh stale artifacts instead of steering on them.
- The local harness refreshes `code/` with `scripts/agent/drive-code-sync.mjs` (a strict `git ls-files` whitelist, one-way PC -> Drive only; Drive edits are never pulled back into local git); use the `gws` sync workflow only as fallback when `rclone` or the remote is unavailable/unconfigured.
- **INDEX freshness:** `wakeup` warns when `INDEX` is older than `24h` by mtime or by its declared `Last updated` timestamp. Prefer an explicit `HEAD <sha>` line and refresh it in the same commit wave as `code/`, so a supervisor never reads a stale index.
- Fail closed: if a refresh cannot complete, report the stale state, pause dispatch/rotation, and escalate to the operator.

## 4. PC-to-Drive Transport: `rclone` Primary, `gws` Fallback

Never base64-encode or stream images/binaries through Remote MCP shell stdout, and never assume local Drive desktop mirroring is enabled:

- **Quick local spot-checks (`1-2` images during active debugging):** Use the self-hosted Remote MCP's native `read_image` tool to inspect local PNG/JPEG/WebP files directly with zero Drive round-trip (screen capture is outside the ultra-minimal 3-tool profile and stays disabled).
- **Remote discovery (read-only):** Run `rclone listremotes` to confirm the configured Drive remote; never print, cat, or commit `rclone.conf` or OAuth tokens. If no remote is configured, report the blocker instead of silently switching transports.
- **Live `code/` sync (`drive-code-sync.mjs` primary):** From the local repo root run `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code --apply`. The tool uses `git ls-files` as a strict whitelist, filters secrets/binaries/build outputs in JS, writes a validated UTF-8 no-BOM list, and invokes `rclone copy --files-from-raw` by default. A destructive `rclone sync`/`--delete-excluded` mirror is opt-in as `--prune-remote` and preflight-guarded. Never run it Drive -> PC; local git stays authoritative.
- **`results/`, `data/`, `snapshots/` (`rclone copy` primary):** Use `rclone copy <artifact-or-dir> <remote>:<project>/<results|data|snapshots>/...` for dated uploads and offloads. `snapshots/` are copied once (`rclone copy`, never `sync`/delete) and stay immutable.
- **Full-resolution audits:** The local harness runs the multi-image audit and writes `summary.md`; the Web AI may fetch `1-2` images for a spot-check with `rclone copy <remote>:<project>/results/... .` (or `gws` fallback where configured) and links the bundle in `INDEX`.
- **`gws` CLI — fallback only:** Use `gws` solely when `rclone` or the configured remote is unavailable/unconfigured, or for Drive/Docs API metadata operations (`gws drive files list`, sharing/permission metadata). Fallback upload example from the local artifact directory (`cwd` must contain the file for `gws` path-containment checks):
  ```bash
  gws drive +upload ./<artifact.png> --parent <RESULTS_SUBFOLDER_ID> [--name <target_filename>]
  ```
  Use `--page-all --page-limit <N>` for NDJSON pagination on `gws drive files list`, `--dry-run` to validate destructive calls, and never print raw OAuth tokens/secrets.
- **Windows `gws` troubleshooting:** If `@googleworkspace/cli` auto-install fails with `gws.exe ENOENT` (PowerShell `Expand-Archive` can roll back on antivirus locks while still writing `bin/.version`), extract the release archive directly into `bin/` using `tar.exe -xf`.
- **Archive & naming discipline:** Prefix superseded files with `ARCHIVED-YYYY-MM-DD-` or move to `archive/` rather than overwriting dated artifacts in place; keep live code edits strictly in local git repos, never inside Drive `code/` or `snapshots/`.

### Single-Flight `rclone` Sync (Mandatory)

Google Drive throttles sustained writes to roughly `2-3` files/sec, so two concurrent `rclone` runs into the same Drive folder produce `HTTP 403 userRateLimitExceeded` stalls, retry storms, and duplicate uploads that look exactly like corruption.

- **Take the machine-wide lock:** `drive-code-sync.mjs` holds an OS-temp lock with stale-PID takeover and `--wait-sec` queueing, so repositories on the same workstation cannot sync into Drive at the same time. As a belt-and-braces pre-flight check, assert **zero active `rclone` processes** before starting and never run a second transfer "alongside" a live one.
- **Sync repositories sequentially, one at a time**, confirming `rclone size` for one project before starting the next; never fan out parallel per-repo syncs.
- **Tune for the Drive write cap:** `--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8`. Do not add `--no-traverse` for repo-scale lists (one API call per file) and do not combine `--files-from-raw` with `--exclude` (filters are ignored).
- **Guard the whitelist:** the tool aborts on an empty list (`EMPTY_LIST_ABORT`, never forceable), fewer than `--min-files 10`, a >50% shrink versus the previous run, or payloads above `--max-mib 250`. `--prune-remote` is opt-in and only proceeds after a dry-run `Deleted:` preflight within `--max-delete-pct 5`.
- **Resolve the config explicitly:** `--config <path>` wins, otherwise the tool passes the first discovered `rclone.conf` (`%APPDATA%` on Windows, then `%XDG_CONFIG_HOME%`, then `~/.config`, then `~/.rclone.conf`) and aborts on ambiguity. Never print, cat, or commit that file or its OAuth tokens. Recommend a dedicated Google Drive client ID because rclone's shared client ID is rate-limited and being retired.
- **Guard mutations before `--apply`:** dirty tracked files abort with `DIRTY_TREE_ABORT` unless `--allow-dirty` is explicit (`--force` never bypasses it); plan-only shows `git` metadata plus `dirtyWarning`. Case-only collisions abort with `CASE_COLLISION_ABORT`, and case-only renames from the previous synced `paths` emit `CASE_RENAME_DRIFT` in `copy` mode advising `--prune-remote`. Submodules (`160000`) and symlinks (`120000`) are skipped with `skippedByReason` and `submodules` counts. `--check-dedupe` runs read-only `rclone dedupe --dedupe-mode list --dry-run` before `--apply` and aborts with `DRIVE_DUPLICATES_DETECTED`.
- **Single-flight + crash-safe lock:** the machine-wide lock stores a random `nonce` and `heartbeatMs`, has a `maxAgeMs` staleness fallback, verifies ownership on release, and cleans up the lock + temp list on `SIGINT`/`SIGTERM`. `--apply` also checks for active `rclone` processes (`tasklist`/`pgrep`) and aborts with `ACTIVE_RCLONE_RUNNING` unless `--skip-rclone-check` is passed.
- **Provenance receipt:** a successful non-dry-run sync atomically writes `.cache/drive-sync-receipt.json` and uploads `_DRIVE_SYNC_RECEIPT.json` via `rclone copyto` unless `--no-receipt` is set. `overwatch.mjs wakeup` folds the local receipt into `report.drive.receipt` and emits `DRIVE_CODE_STALE_HEAD`, `DRIVE_CODE_RECEIPT_STALE`, and `DRIVE_CODE_DIRTY_SYNC` so the Freshness Gate can fail closed on a stale or dirty handoff.
- **Atomic bundle completion:** `--write-complete <dir>` writes `<dir>/_COMPLETE.json` with SHA-256 file hashes using forward-slash relative paths only (excluding `_COMPLETE.json`, dotfiles, and temp files); combined with `--remote` and `--apply` it uploads the bundle excluding `_COMPLETE.json` first and uploads `_COMPLETE.json` last via `rclone copyto`.
- **Treat `403 userRateLimitExceeded` as back-pressure, not corruption:** stop the run, keep single-flight, and retry after a cool-down rather than adding workers or deleting the partial destination. `--drive-stop-on-upload-limit` is on by default (`--no-stop-on-upload-limit` opts out), and failures classify `errorKind` / `retryable` / `advice` across `upload-limit`, `rate-limit`, `auth-expired`, `remote-not-found`, `permission-denied`, `network`, and `unknown`.

## 7. Wakeup Preconditions, Research Cadence & Rotation (v1.3.3)

Every scheduled supervision wakeup runs the three standing Web skills together - `pc-dev-workspace` (budget and cockpit precedence), `t3-code-agent` (thread/cron control), and this Drive skill (Freshness Gate and single-flight transport). A wakeup that loads only one of them is defective; generate the generic prompt with `node scripts/agent/overwatch.mjs prompt --kind web-schedule` rather than hand-writing a wave-specific one.

- **Dedicated T3 Cron Supervisor:** the supervision schedule lives on its own cron thread and discovers the live orchestrator through `t3_thread_list` plus `Active Sessions & Harness Topology` in `_handoff/HANDOFF.md`. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` from the Main Orchestrator - that hijacks the working thread and orphans the schedule after rotation.
- **Hourly live research:** while the hardest blocker is `>= 90` minutes old (`researchStale`), spend one bounded research action per wakeup on primary docs, papers, forums, or Context7, and record the cited finding. Do not let a Drive or sync blocker age on undifferentiated retries.
- **Mechanical rotation cutoffs:** `>= 150` minutes, `>= 800` items, `>= 30` supervisor runs, or `~200K` tokens, whichever hits first. Rotate only after the Drive Freshness Gate passes, and write a `<= 40`-line `_handoff/HANDOFF.md` with the new thread id.
- **Explicit `modelSelection`:** every `delegate_task`, `t3_thread_launch`, and `schedule_task` passes an explicit `modelSelection` resolved from `orchestrator_capabilities`; never let a bulk worker inherit the orchestrator's high-tier model.
- **`25 min` stall watchdog:** a lane with no new commit, upload, or log line for `25` minutes gets inspected, steered once, and relaunched from its last clean commit if the next `25` minutes are also silent. Multi-file waves keep the `2-4` parallel worktree floor with `<= 1` writer per worktree.
- **Independent adversarial verifier & Zero-Silent-Block:** a read-only verifier (`edit: deny`) gates every merge, escalating to a high-reasoning model for milestone and release audits, and completion stays blocked while any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker remains unreported by `requirementBlockAudit` in the requirements, `TODO.md`, or the handoff.
- **Anti-Substitution Fidelity Gate:** never accept a lower-fidelity proxy (procedural render, placeholder asset, mocked service, trimmed dataset, or synthetic fixture) as `DONE`. Mark it `PARTIAL`, name the exact substitution, and keep the milestone blocked until the operator signs off.
- **Payload & compaction caps:** keep every `t3_thread_launch`, `t3_thread_send`, `delegate_task`, and `schedule_task` message `< 1,500` chars, stage detailed specs in `.cache/briefs/<lane>.md` with a `<= 500`-char `/goal` pointer, emit at most `1-2` T3 MCP calls per planner step, and rotate before auto-compaction instead of bare-retrying a batched `400` turn.
