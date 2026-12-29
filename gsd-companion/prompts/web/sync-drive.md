# sync-drive — Single-Flight Additive Google Drive Mirror & Parity Check

**When to use:** Mirroring project planning, docs, handoffs, or E2E media additively to Google Drive with single-flight `rclone` retries, runtime-only `_AI/` checks, and one-way size parity verification (edit Line 2).

```text
@LocalPC @syncing-drive-research
Scope: [DOCS_RESEARCH_REQUIREMENTS_OR_ALL]

Assume the locked project and follow `syncing-drive-research` (`references/rclone-sync.md`). Mirror Line-2 Scope additively to Google Drive.

1. **Pre-Flight Single-Flight Check:** Confirm active `rclone` process count equals `0`, retrying up to `3` times (`10s`, `20s`, `40s`) and stopping with `DEFERRED_CONTENTION` if contention persists.
2. **Additive Copy & Marker Order:** Run `rclone copy` with pacing flags (`--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit`) and secret excludes (`.env`, `*.key`, `*.pem`, `node_modules/**`, `.cache/**`).
3. **Atomic Marker & Parity:** Copy `_COMPLETE.json` strictly last for `results/` and `handoffs/`, run `rclone check --one-way --size-only` (`0` diffs), inspect `rclone lsf --dirs-only` for duplicate casings or `_AI/` clutter, and verify `rclone` count `0`.

Open with `Verified against:` (copied planes, retry count, parity exit `0`, collision findings, post-flight count `0`, short `HEAD` SHA).

Done when: all target planes mirror additively with `0` parity diffs and `0` active `rclone` processes under `Verified against:`.
```
