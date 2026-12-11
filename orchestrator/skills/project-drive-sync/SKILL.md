---
name: project-drive-sync
description: Stack-agnostic cloud workspace sync procedure for organizing Google Drive project folders, offloading artifacts via gws CLI with zero MCP binary payloads, and inspecting full-resolution visual outputs.
---
# Project Drive Sync (Web Orchestrator Skill)

Standardizes cloud handoffs and zero-MCP-payload visual verification between a Web AI Orchestrator and local PC coding agents.

## Five-Folder Per-Project Layout

Under your root Drive `Projects` folder (`<DRIVE_PROJECTS_FOLDER_ID>`):
1. **`INDEX` (Google Doc):** Single-page map of local repo path, active branch/`HEAD`, milestone status, and links to latest `research/` and `results/`.
2. **`research/` (Web AI write → PC agent read):** Dated briefs and specs (`YYYY-MM-DD-<topic>.md`).
3. **`results/` (PC agent write → Web AI read):** Dated run bundles (`YYYY-MM-DD-<label>/`) containing `summary.md`, JSON benchmarks, and full-resolution visual-audit PNGs.
4. **`data/`:** Heavy datasets, models, media, and distributable builds offloaded from local disks.
5. **`snapshots/`:** Dated read-only milestone archives respecting `.gitignore`.

## Zero-MCP-Payload Visual Verification (`gws drive +upload`)

Never base64-encode or stream images/binaries through Remote MCP tool outputs:
1. From the local artifact directory (`cwd` must contain the file for `gws` path-containment checks), upload directly to Drive:
   ```bash
   gws drive +upload ./<artifact.png> --parent <RESULTS_SUBFOLDER_ID>
   ```
2. Download the uploaded file into the Web AI sandbox (`drive:download_file_content`) and inspect full-resolution pixels directly (`view_file`) before signing off on UI or 3D/vision milestones.
