# drive-sync — GSD-Aligned Google Drive Mirror & Parity Check

**When to use:** Mirroring `.planning/`, evergreen `docs/research/`, and run `results/` to the canonical Google Drive project tree in single-flight additive mode (edit only Line 2 `Scope:` to `all`, `planning`, `research`, or `results`).

```text
@drive-research-sync
Scope: [all | planning | research | results]

Assume the active locked project and align every destination path under its Google Drive mirror with `Drive _AI/gdrive-project-schema.md` for the Line-2 scope.

Single-Flight Additive Procedure (Windows PowerShell 5.1):
1. **Pre-flight single-flight gate:** Check `(Get-Process rclone -ErrorAction SilentlyContinue).Count`. Proceed solely when count equals `0`.
2. **Additive copy with Drive pacing flags:** Run `rclone copy` using `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit`, excluding `.env`, `.env.*`, `*.key`, `*.pem`, `node_modules/**`, and `.cache/**`. Keep every transfer strictly additive (`rclone copy` only) so existing Drive history remains intact:
   - Mirror `.planning/` to the project's Drive `planning/` folder when scope includes `planning` or `all`.
   - Mirror `docs/research/` to the project's Drive `docs/research/` folder (evergreen, permanently retained) when scope includes `research` or `all`.
   - For any run bundle copied into a Drive `results/` run folder when scope includes `results` or `all`, copy all payload artifacts first, then write and copy `_COMPLETE.json` LAST as the atomic readiness marker.
3. **Update project card:** Refresh the project's Drive `INDEX.md` with current branch, short HEAD SHA, active milestone, and UTC sync timestamp.
4. **One-way parity check:** Run `rclone check --one-way --size-only` for every copied local-to-Drive tree pair and confirm exit code `0` (`0` differences).
5. **Post-flight single-flight gate:** Confirm `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing remote paths, rclone exit codes, and short HEAD SHA, then report copied directories, file counts, parity check exit codes, and `_COMPLETE.json` status.

Done when: all requested trees match `Drive _AI/gdrive-project-schema.md`, `rclone check --one-way --size-only` exits `0` for every tree, `_COMPLETE.json` is confirmed last for any `results/` upload, post-flight `rclone` count equals `0`, and results are reported under `Verified against:`.
```
