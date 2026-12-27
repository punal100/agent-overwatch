# drive-sync — GSD-Aligned Google Drive Mirror & Parity Check

**When to use:** Mirroring `.planning/`, multi-part active `docs/reference/requirements/` (`operator-words*.md`), evergreen `docs/research/`, and run `results/` to the canonical Google Drive project tree in single-flight additive mode (edit only Line 2 `Scope:` to `all`, `planning`, `research`, `requirements`, or `results`).

```text
@drive-research-sync
Scope: [all | planning | research | requirements | results]

Assume the active locked project and align every destination path under its Google Drive mirror with `Drive _AI/gdrive-project-schema.md` for the Line-2 scope, batching transfer and parity steps into minimal compound Windows PowerShell 5.1 commands to preserve Web tool-call budget. On a tool-call cap, emit an exact mutation ledger of already-executed copies and parity checks.

Single-Flight Additive Procedure (Windows PowerShell 5.1):
1. **Pre-flight single-flight gate:** Check `(Get-Process rclone -ErrorAction SilentlyContinue).Count`. Proceed solely when count equals `0`.
2. **Additive copy with Drive pacing flags:** Run `rclone copy` using `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit`, excluding `.env`, `.env.*`, `*.key`, `*.pem`, `node_modules/**`, `.cache/**`, plus `/decisions/**` and `/releases/**` on code-side doc syncs so operator-authored Drive decision and release memos remain untouched. Keep every transfer strictly additive (`rclone copy` only) so existing Drive history remains intact:
   - Mirror `.planning/` to the project's Drive `planning/` folder when scope includes `planning` or `all`.
   - Mirror `docs/reference/requirements/` (multi-part active `operator-words*.md` shards rolled around `14 KB` plus operator-explicit-only `operator-words-archive/`) to the project's Drive `docs/reference/requirements/` folder when scope includes `requirements` or `all`.
   - Mirror `docs/research/` to the project's Drive `docs/research/` folder (evergreen, permanently retained) when scope includes `research` or `all`.
   - For any run bundle copied into a Drive `results/` run folder when scope includes `results` or `all`, copy all payload artifacts first, then write and copy `_COMPLETE.json` LAST as the atomic readiness marker.
3. **Update project card:** Refresh the project's Drive `INDEX.md` with current branch, short HEAD SHA, active milestone, and UTC sync timestamp.
4. **One-way parity check:** Run `rclone check --one-way --size-only` for every copied local-to-Drive tree pair in the same compound call and confirm exit code `0` (`0` differences).
5. **Post-flight single-flight gate:** Confirm `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing remote paths, rclone exit codes, and short HEAD SHA, then report copied directories, file counts, parity check exit codes, and `_COMPLETE.json` status.

Done when: all requested trees (including `docs/reference/requirements/` when in scope) match `Drive _AI/gdrive-project-schema.md`, `rclone check --one-way --size-only` exits `0` for every tree, `_COMPLETE.json` is confirmed last for any `results/` upload, post-flight `rclone` count equals `0`, and results are reported under `Verified against:`.
```
