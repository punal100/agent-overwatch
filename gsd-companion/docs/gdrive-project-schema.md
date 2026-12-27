# Google Drive Project Schema & Single-Flight Sync

Canonical Google Drive layout for repositories running `@opengsd/gsd-core`, paired with a single-flight, additive-only `rclone` workflow.

## Shared Workspace Root (`_AI/`)

Keep companion Web assets in a dedicated shared folder alongside per-project folders:

```text
<DRIVE_ROOT>/
|-- _AI/
|   |-- Web-Skills/                # 1:1 mirror of agent-harness/web-skills/
|   |-- Prompts/                   # 1:1 mirror of agent-harness/prompts/ (INDEX.md, ALL-WEB-PROMPTS.md [16], ALL-T3-GOALS.md [7], web/, t3/)
|   |-- templates/                 # 1:1 mirror of agent-harness/templates/
|   |-- DO-AND-DONT.md             # 1:1 mirror of agent-harness/DO-AND-DONT.md
|   |-- gdrive-project-schema.md   # 1:1 mirror of agent-harness/docs/gdrive-project-schema.md
|   `-- README.md                  # 1:1 mirror of agent-harness/README.md
`-- <project>/                     # One canonical folder per repository
```

For standing prompt-design, multi-workstream T3 lifecycle, verification, and Drive hygiene rules, see [`DO-AND-DONT.md`](../DO-AND-DONT.md).

## Canonical Per-Project Layout

Mirror each active repository under `<DRIVE_ROOT>/<project>/` using this exact folder tree:

```text
<DRIVE_ROOT>/<project>/
|-- INDEX.md                       # Entry card: purpose, active milestone, HEAD SHA, sync timestamp, key links
|-- planning/                      # 1:1 mirror of repo .planning/ (STATE, ROADMAP, REQUIREMENTS, phases, workstreams, milestones, ui-reviews/*.md)
|-- docs/
|   |-- reference/
|   |   `-- requirements/          # 1:1 mirror of multi-part active operator-words*.md shards (+ operator-explicit-only operator-words-archive/)
|   `-- research/                  # 1:1 mirror of repo docs/research/ (evergreen dated YYYY-MM-DD-<topic>.md + README.md; permanently retained)
|-- results/
|   `-- <run-id>/                  # Benchmarks, verification bundles, UI screenshot captures; _COMPLETE.json copied LAST
|-- snapshots/                     # Milestone release archives, tagged checkpoints, export bundles
|-- data/                          # Datasets, fixtures, and large reference corpora kept untracked
`-- archive/                       # Superseded non-research files rotated from active folders
```

### Folder Rules

- **`INDEX.md`:** Keep concise (`<= 40` lines). Update HEAD commit, active milestone, phase status, and UTC sync timestamp after each sync.
- **`planning/`:** Mirror `.planning/` Markdown and JSON artifacts 1:1. Keep transient screenshot binaries untracked in `.cache/` locally or under `results/` on Drive.
- **`docs/reference/requirements/`:** Mirror active verbatim operator directives 1:1. Roll `operator-words.md` into new active part shards (`operator-words-part-2.md`, `operator-words-part-3.md`, ...) whenever an active shard nears `14 KB`; move entries into `operator-words-archive/` strictly on explicit operator command (zero automatic archiving). Whenever operator words change, batch explicit-path git commit + single-flight `rclone copy` + `rclone check` in the same turn.
- **`docs/research/`:** Treat every dated research report and `docs/research/README.md` as evergreen institutional memory. Retain `docs/research/` permanently in place across every milestone close and cleanup cycle.
- **`results/<run-id>/`:** Upload all payload files first, then write and copy `_COMPLETE.json` as the final file. Downstream readers treat `_COMPLETE.json` as the atomic readiness marker.
- **`snapshots/`, `data/`, `archive/`:** Store immutable release exports in `snapshots/`, untracked bulk inputs in `data/`, and retired non-research working files in `archive/`.

### `_COMPLETE.json` Schema

Write a compact JSON manifest before copying it last into `results/<run-id>/`:

```json
{
  "project": "<project>",
  "run_id": "YYYY-MM-DD-<scope>",
  "git_head": "<short-sha>",
  "completed_utc": "YYYY-MM-DDTHH:MM:SSZ",
  "file_count": 12,
  "parity_checked": true
}
```

## Single-Flight Additive `rclone` Workflow

Run all Drive transfers from Windows PowerShell 5.1 using one active `rclone` process at a time:

1. **Pre-flight lock check:** Confirm zero running `rclone` instances before starting:
   ```powershell
   $running = @(Get-Process rclone -ErrorAction SilentlyContinue).Count
   if ($running -ne 0) { throw "Active rclone process detected ($running). Wait for completion." }
   ```
2. **Additive transfer with rate-limit protection:** Use `rclone copy` with conservative Drive pacing flags (append `'--exclude', '/decisions/**', '--exclude', '/releases/**'` on code-side doc syncs so operator-authored Drive decision and release memos stay intact):
   ```powershell
   $flags = @(
     '--drive-pacer-min-sleep', '100ms',
     '--tpslimit=8',
     '--drive-stop-on-upload-limit',
     '--exclude', '.env',
     '--exclude', '.env.*',
     '--exclude', '*.key',
     '--exclude', '*.pem',
     '--exclude', 'node_modules/**',
     '--exclude', '.cache/**'
   )
   # On code-side doc syncs, also append: '--exclude', '/decisions/**', '--exclude', '/releases/**'
   rclone copy '<LOCAL_SRC>' '<REMOTE>:<DRIVE_ROOT>/<project>/<subdir>' @flags
   ```
3. **Same-turn batched operator-words sync:** Combine explicit-path `git add`, `git commit`, single-flight `rclone copy` for `docs/reference/requirements/`, and `rclone check --one-way --size-only` into one compound PowerShell 5.1 call (`;` + `$LASTEXITCODE` checks) to preserve Web tool-call budget.
4. **Atomic marker (for `results/<run-id>/`):** After payload copy exits `0`, write `_COMPLETE.json` locally and copy it alone with the same `$flags`.
5. **One-way parity check:** Verify every uploaded file matches size on Drive:
   ```powershell
   rclone check '<LOCAL_SRC>' '<REMOTE>:<DRIVE_ROOT>/<project>/<subdir>' --one-way --size-only --exclude '.env' --exclude '.env.*' --exclude 'node_modules/**' --exclude '.cache/**'
   ```
6. **Post-flight lock check:** Confirm `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0` and report copied trees, parity exit codes (`0`), and `_COMPLETE.json` confirmation.

Never run destructive Drive commands (`rclone sync`, `rclone delete`, `rclone purge`) or upload `.env` files, API keys, tokens, or SSH private keys to Google Drive.
