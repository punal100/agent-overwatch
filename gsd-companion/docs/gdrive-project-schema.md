# Google Drive Project Schema & Single-Flight Sync

Canonical Google Drive layout for repositories running `@opengsd/gsd-core`, paired with a cross-platform single-flight, `3x` bounded-retry, additive-only `rclone` workflow and read-only case-collision checks.

## Shared Runtime Root (`_AI/`) vs. Maintainer Project Space

Keep live `_AI/` strictly runtime-only alongside per-project folders. House all development, maintainer, research, and archive assets (`authoring-guide.md`, maintainer `README.md`, `_archive/`, audits, and notes) strictly under `<DRIVE_ROOT>/Projects/agent-overwatch/` so live `_AI/` stays free of non-runtime clutter:

```text
<DRIVE_ROOT>/
|-- _AI/                           # Strictly runtime-only (0 _archive/, 0 authoring-guide.md, 0 maintainer README.md)
|   |-- Skills/                    # 1:1 mirror of gsd-companion/skills/ (SKILL.md + 1-hop references/)
|   |-- Prompts/                   # 1:1 mirror of gsd-companion/prompts/ (INDEX.md, ALL-WEB-PROMPTS.md [24], ALL-T3-GOALS.md [10], web/, t3/)
|   |-- Templates/                 # 1:1 mirror of gsd-companion/templates/ (AGENTS.md, checklist.md, models.json, planning-config.json, profiles/, testing-and-verification/)
|   |-- Local-Skills/              # 1:1 mirror of gsd-companion/local-skills/ (orchestrating-gsd/, verifying-live-ui/, improving-autonomously/)
|   `-- gdrive-project-schema.md   # 1:1 mirror of gsd-companion/docs/gdrive-project-schema.md
`-- Projects/
    |-- agent-overwatch/           # Maintainer/dev/research/archive assets (authoring-guide.md, maintainer README.md, archives)
    `-- <project>/                 # One canonical folder per repository
```

For standing authoring and operating guidance in the maintainer repo, see [`authoring-guide.md`](authoring-guide.md) (mirrored strictly under `<DRIVE_ROOT>/Projects/agent-overwatch/`, outside live `_AI/`). For full cross-platform `rclone` scripts (Windows PowerShell 5.1 and POSIX shells) and case-collision detection commands, see [`skills/syncing-drive-research/references/rclone-sync.md`](../skills/syncing-drive-research/references/rclone-sync.md).

## Canonical Per-Project Layout (`<DRIVE_ROOT>/Projects/<project>/`)

Mirror every active project plane using this exact folder tree so Web supervisors and local sessions always read current manifests and synchronized planning/result trees:

```text
<DRIVE_ROOT>/Projects/<project>/
|-- INDEX.md                       # Entry card: purpose, active milestone, release, HEAD SHA, sync timestamp, key links
|-- planning/                      # 1:1 mirror of repo .planning/ (STATE, ROADMAP, REQUIREMENTS, phases, workstreams, milestones)
|-- docs/
|   |-- audits/
|   |   `-- ui-reviews/            # 1:1 mirror of tracked docs/audits/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS,REQUIREMENTS-AUDIT,BACKLOG}.md
|   |-- reference/
|   |   |-- standing-checklist.md  # Optional tracked standing checklist mirror (outside canonical .planning/ root)
|   |   `-- requirements/          # 1:1 mirror of active operator-words*.md shards (+ manual-only operator-words-archive/)
|   `-- research/                  # 1:1 mirror of repo docs/research/ (evergreen dated YYYY-MM-DD-<topic>.md + README.md; permanently retained)
|-- handoffs/
|   `-- <YYYY-MM-DD-session-NN>/   # Secret-scrubbed 5-file Web-session handoff context dumps mirrored from .cache/handoffs/ (_COMPLETE.json LAST)
|-- results/
|   |-- e2e-media/<run-id>/        # Archived E2E screenshot/video bundles mirrored from .cache/e2e-media/<run-id>/ (_COMPLETE.json LAST)
|   `-- <run-id>/                  # Benchmarks and verification bundles (_COMPLETE.json copied LAST)
|-- snapshots/                     # Milestone release archives, tagged checkpoints, export bundles
|-- data/                          # Current release tarballs, datasets, fixtures, and large reference corpora kept untracked
`-- archive/                       # Superseded non-research files rotated from active folders strictly on explicit operator approval
```

### Folder Rules & Atomic `_COMPLETE.json`

- **`INDEX.md`:** Keep concise (`<= 40` lines). Refresh branch, short `HEAD` SHA, active milestone, release, phase status, and UTC sync timestamp after every sync and release.
- **`planning/`:** Mirror canonical `.planning/` Markdown and JSON artifacts 1:1 (tracked UI reports live in `docs/audits/ui-reviews/` while `.planning/ui-reviews/` stays gitignored scratch).
- **`.cache/e2e-media/<run-id>/` vs. Drive `results/e2e-media/<run-id>/`:** Keep live screenshots, `2x`-`4x` crops, DOM snapshots, and recordings untracked inside `.cache/e2e-media/<run-id>/` (`--exclude .cache/**`), mirroring verified bundles explicitly with `_COMPLETE.json` copied last.
- **`docs/reference/requirements/`:** Mirror active verbatim `operator-words*.md` shards (`< 14 KB`, manual archive only). Batch explicit-path git commit + bounded-retry `rclone copy` + `rclone check` in the same turn.
- **`docs/research/`:** Retain all dated research reports and `docs/research/README.md` permanently across every milestone cleanup.
- **`handoffs/<YYYY-MM-DD-session-NN>/`:** Additive mirror of the 5 secret-scrubbed handoff files (`00-index-and-resume.md`, `01-git-and-gsd-state.md`, `02-directives-and-gates.md`, `03-active-fleet-and-infra.md`, `04-verify-and-next-actions.md`) from gitignored `.cache/handoffs/<YYYY-MM-DD-session-NN>/` with `_COMPLETE.json` copied strictly last.

```json
{
  "project": "<project>",
  "run_id": "YYYY-MM-DD-<scope>",
  "git_head": "<short-sha>",
  "completed_utc": "YYYY-MM-DDTHH:MM:SSZ",
  "file_count": 5,
  "parity_checked": true
}
```

## Single-Flight `3x` Bounded-Retry Additive `rclone` & Case-Collision Workflow

1. **Pre-flight lock check (`10s`, `20s`, `40s`):** Verify active `rclone` count equals `0` (retrying `3x`, exiting `2` with `DEFERRED_CONTENTION` if contention persists):
   ```powershell
   $delays = @(10, 20, 40)
   $attempt = 0
   while (@(Get-Process rclone -ErrorAction SilentlyContinue).Count -gt 0) {
     if ($attempt -ge $delays.Count) {
       Write-Error "DEFERRED_CONTENTION: active rclone persisted after 3 retries (10s, 20s, 40s)."
       exit 2
     }
     Start-Sleep -Seconds $delays[$attempt]
     $attempt += 1
   }
   ```
2. **Additive transfer:** Run `rclone copy` with `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit` and excludes `.env`, `.env.*`, `*.key`, `*.pem`, `node_modules/**`, `.cache/**` (plus `/decisions/**` and `/releases/**` on code-side `docs/` syncs).
3. **Atomic marker:** For `results/` and `handoffs/`, copy payload files first, then write and copy `_COMPLETE.json` alone as the final file.
4. **One-way parity & case-collision check:** Run `rclone check --one-way --size-only` (`0` diffs, exit `0`) and read-only `rclone lsf --dirs-only` on `_AI/` and `Projects/<project>/` to surface duplicate folder casings or non-runtime clutter in `_AI/` for operator archive approval.
5. **Post-flight check:** Confirm active `rclone` count returns to `0`.

Never run destructive Drive commands (`rclone sync`, `rclone delete`, `rclone purge`) or upload `.env` files, API keys, tokens, or private keys to Google Drive.
