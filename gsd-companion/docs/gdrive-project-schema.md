# Google Drive Project Schema & Single-Flight Sync

Canonical Google Drive layout for repositories running `@opengsd/gsd-core`, paired with a cross-platform single-flight, `3x` bounded-retry, additive-only `rclone` workflow.

## Shared Workspace Root (`_AI/`)

Keep companion assets in a dedicated shared folder alongside per-project folders (accessible to Web supervisors over a 2-tool remote bridge such as `@LocalPC` and Drive connectors):

```text
<DRIVE_ROOT>/
|-- _AI/
|   |-- Skills/                    # 1:1 mirror of agent-harness/skills/ (SKILL.md + 1-hop references/)
|   |-- Prompts/                   # 1:1 mirror of agent-harness/prompts/ (INDEX.md, ALL-WEB-PROMPTS.md [22], ALL-T3-GOALS.md [9], web/, t3/)
|   |-- templates/                 # 1:1 mirror of agent-harness/templates/ (AGENTS.md, checklist.md, models.json, planning-config.json, profiles/, testing-and-verification/)
|   |-- local-skill/               # 1:1 mirror of agent-harness/local-skill/ (gsd-local-orchestrator/, gsd-e2e-human-verifier/)
|   |-- DO-AND-DONT.md             # 1:1 mirror of agent-harness/DO-AND-DONT.md
|   |-- gdrive-project-schema.md   # 1:1 mirror of agent-harness/docs/gdrive-project-schema.md
|   `-- README.md                  # 1:1 mirror of agent-harness/README.md
`-- <project>/                     # One canonical folder per repository
```

For standing prompt-design, multi-workstream T3 lifecycle, verification, and Drive hygiene rules, see [`DO-AND-DONT.md`](../DO-AND-DONT.md). For full cross-platform `rclone` scripts (Windows PowerShell 5.1 and POSIX shells), see [`skills/drive-research-sync/references/rclone-sync-protocol.md`](../skills/drive-research-sync/references/rclone-sync-protocol.md).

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
|   `-- <run-id>/                  # Benchmarks, verification bundles, archived E2E media bundles; _COMPLETE.json copied LAST
|-- snapshots/                     # Milestone release archives, tagged checkpoints, export bundles
|-- data/                          # Datasets, fixtures, and large reference corpora kept untracked
`-- archive/                       # Superseded non-research files rotated from active folders
```

### Folder Rules & Local `.cache/e2e-media/` Boundary

- **`INDEX.md`:** Keep concise (`<= 40` lines). Update branch, short HEAD SHA, active milestone, phase status, and UTC sync timestamp after each sync.
- **`planning/`:** Mirror `.planning/` Markdown and JSON artifacts 1:1 (including tracked `.planning/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS,REQUIREMENTS-AUDIT,BACKLOG}.md` with 10-method micro-UX Binary Oracles).
- **Local `.cache/e2e-media/<run-id>/` vs Drive `results/`:** Keep live screenshots, `2x`-`4x` crops, DOM snapshots, and E2E video recordings untracked inside local `.cache/e2e-media/<run-id>/` so operators can open captures immediately without bloating git history (excluded automatically by `--exclude .cache/**`). When preserving an archived E2E media or benchmark bundle on Drive, copy it explicitly from `.cache/e2e-media/<run-id>/` into `<DRIVE_ROOT>/<project>/results/<run-id>/` and copy `_COMPLETE.json` strictly LAST.
- **`docs/reference/requirements/`:** Mirror active verbatim operator directives 1:1. Roll active `operator-words*.md` shards (`operator-words-part-2.md`, `operator-words-part-3.md`, ...) around `< 14 KB`; move entries into `operator-words-archive/` strictly on explicit operator command (zero automatic archiving). Whenever operator words change, batch explicit-path git commit + bounded-retry `rclone copy` + `rclone check` in the same turn.
- **`docs/research/`:** Treat every dated research report and `docs/research/README.md` as evergreen institutional memory. Retain `docs/research/` permanently across every milestone close and cleanup cycle.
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

## Single-Flight `3x` Bounded-Retry Additive `rclone` Workflow

Run all Drive transfers using one active `rclone` process at a time (PowerShell 5.1 snippet below; see [`rclone-sync-protocol.md`](../skills/drive-research-sync/references/rclone-sync-protocol.md) for the identical POSIX shell workflow):

1. **Pre-flight lock check with `3x` bounded contention retry (`10s`, `20s`, `40s`):** Retry up to `3` times if another `rclone` process is active; exit non-zero with an explicit `DEFERRED_CONTENTION` warning if contention persists (zero silent skips):
   ```powershell
   $delays = @(10, 20, 40)
   $attempt = 0
   while (@(Get-Process rclone -ErrorAction SilentlyContinue).Count -gt 0) {
     if ($attempt -ge $delays.Count) {
       Write-Error "DEFERRED_CONTENTION: active rclone process persisted after 3 retries (10s, 20s, 40s)."
       exit 2
     }
     Start-Sleep -Seconds $delays[$attempt]
     $attempt += 1
   }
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
3. **Same-turn batched operator-words sync:** Combine explicit-path `git add`, `git commit`, bounded contention retry, `rclone copy` for `docs/reference/requirements/`, and `rclone check --one-way --size-only` into one compound command in the same turn.
4. **Atomic marker (for `results/<run-id>/`):** After payload copy exits `0`, write `_COMPLETE.json` locally and copy it alone with the same `$flags`.
5. **One-way parity check:** Verify every uploaded file matches size on Drive (`0` diffs, exit `0`):
   ```powershell
   rclone check '<LOCAL_SRC>' '<REMOTE>:<DRIVE_ROOT>/<project>/<subdir>' --one-way --size-only --exclude '.env' --exclude '.env.*' --exclude '*.key' --exclude '*.pem' --exclude 'node_modules/**' --exclude '.cache/**'
   ```
6. **Post-flight lock check:** Confirm active `rclone` count equals `0` and report copied trees, retry count, parity exit codes (`0`), and `_COMPLETE.json` confirmation.

Never run destructive Drive commands (`rclone sync`, `rclone delete`, `rclone purge`) or upload `.env` files, API keys, tokens, or private keys to Google Drive.
