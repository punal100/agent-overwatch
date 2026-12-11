---
name: project-drive-sync
description: Stack-agnostic cloud workspace sync procedure for organizing Google Drive project folders, offloading artifacts via gws CLI over self-hosted Remote MCP with zero MCP binary payloads, and inspecting full-resolution visual outputs alongside local read_image spot-checks.
---
# Project Drive Sync (Web Orchestrator Skill)

Standardizes cloud handoffs, heavy-asset offloading, and zero-MCP-payload visual verification between a Web AI Orchestrator and local PC coding agents.

## 1. Orient in Drive Before Creating Anything

1. Search the root `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`) via `drive:search_files` before creating any subfolder so project history is never split across duplicates.
2. Mirror the user's top-level grouping on disk (or keep flat under `Projects/`). Never invent domain-specific category names unless the user already uses them.
3. Read the project's `INDEX` doc first if it exists to recover the local path, active milestone, and latest `research/` / `results/` links in one step.

## 2. Five-Folder Per-Project Layout

Under your root Drive `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`):
1. **`INDEX` (Google Doc):** Single-page map of local repo path, stack/toolchain, active branch/`HEAD`, milestone status, and links to latest `research/` and `results/`.
2. **`research/` (Web AI write → PC agent read):** Dated briefs and specs (`YYYY-MM-DD-<topic>.md`).
3. **`results/` (PC agent write → Web AI read):** Dated run bundles (`YYYY-MM-DD-<label>/`) containing `summary.md`, JSON benchmarks, and full-resolution visual-audit PNGs.
4. **`data/`:** Heavy datasets, models, media, and distributable builds offloaded from local disks.
5. **`snapshots/`:** Dated read-only milestone archives (`YYYY-MM-DD-<milestone>`) respecting `.gitignore` and skipping regenerable build/cache directories.

## 3. Visual Verification & Direct PC-to-Drive Transport (`gws` CLI)

Never base64-encode or stream images/binaries through Remote MCP shell stdout, and never assume local Drive desktop mirroring is enabled:

- **Quick local spot-checks (1–2 images during active debugging):** Use self-hosted Remote MCP's native `read_image` / `take_screenshot` tools to inspect local PNG/JPEG/WebP files directly with zero Drive round-trip.
- **Archived `results/` bundles & multi-image full-resolution audits (`gws drive +upload`):**
  1. Run `gws` from the local artifact directory (`cwd` must contain the file for `gws` path-containment checks) via Remote MCP (`run_command` / `start_job`):
     ```bash
     gws drive +upload ./<artifact.png> --parent <RESULTS_SUBFOLDER_ID> [--name <target_filename>]
     ```
  2. Use `--page-all --page-limit <N>` for NDJSON pagination on `gws drive files list`, `--dry-run` to validate destructive calls, and never print raw OAuth tokens/secrets.
  3. Download the uploaded file into the Web AI sandbox (`drive:download_file_content`), inspect full-resolution pixels directly (`view_file`), and link the `results/` bundle in `INDEX`.
- **Windows `gws` troubleshooting:** If `@googleworkspace/cli` auto-install fails with `gws.exe ENOENT` (PowerShell `Expand-Archive` can roll back on antivirus locks while still writing `bin/.version`), extract the release archive directly into `bin/` using `tar.exe -xf`.
- **Archive & naming discipline:** Prefix superseded files with `ARCHIVED-YYYY-MM-DD-` or move to `archive/` rather than overwriting dated artifacts in place; keep live code edits strictly in local git repos, never inside Drive `snapshots/`.
