# Single-Flight Additive `rclone` Sync & Parity Commands

On-demand reference for `syncing-drive-research`. Use these cross-platform single-flight commands, additive flags, atomic markers, and read-only case-collision checks for every Drive sync.

## 1. Windows PowerShell 5.1 Single-Flight Sync

Verify active `rclone` count equals `0` pre-flight (`3` retries: `10s`, `20s`, `40s`; exit `2` with `DEFERRED_CONTENTION` if busy), copy additively, check parity, and verify post-flight count `0`:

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

$flags = @(
  '--drive-pacer-min-sleep', '100ms',
  '--tpslimit=8',
  '--drive-stop-on-upload-limit',
  '--exclude', '.env', '--exclude', '.env.*', '--exclude', '*.key', '--exclude', '*.pem',
  '--exclude', 'node_modules/**', '--exclude', '.cache/**'
)
# On code-side docs/ syncs, append: '--exclude', '/decisions/**', '--exclude', '/releases/**'

rclone copy '<LOCAL_SRC>' '<REMOTE>:<DRIVE_ROOT>/<project>/<subdir>' @flags
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

rclone check '<LOCAL_SRC>' '<REMOTE>:<DRIVE_ROOT>/<project>/<subdir>' --one-way --size-only `
  --exclude '.env' --exclude '.env.*' --exclude '*.key' --exclude '*.pem' `
  --exclude 'node_modules/**' --exclude '.cache/**'
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$post = @(Get-Process rclone -ErrorAction SilentlyContinue).Count
if ($post -ne 0) { Write-Error "Post-flight rclone count expected 0, observed $post"; exit 3 }
```

## 2. POSIX Shell Equivalent (Linux & macOS)

```sh
delays="10 20 40"
attempt=0
while pgrep -x rclone >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  delay=$(printf '%s\n' $delays | sed -n "${attempt}p")
  if [ -z "$delay" ]; then
    echo "DEFERRED_CONTENTION: active rclone persisted after 3 retries (10s, 20s, 40s)." >&2
    exit 2
  fi
  sleep "$delay"
done

rclone copy '<LOCAL_SRC>' '<REMOTE>:<DRIVE_ROOT>/<project>/<subdir>' \
  --drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit \
  --exclude '.env' --exclude '.env.*' --exclude '*.key' --exclude '*.pem' \
  --exclude 'node_modules/**' --exclude '.cache/**'

rclone check '<LOCAL_SRC>' '<REMOTE>:<DRIVE_ROOT>/<project>/<subdir>' --one-way --size-only \
  --exclude '.env' --exclude '.env.*' --exclude '*.key' --exclude '*.pem' \
  --exclude 'node_modules/**' --exclude '.cache/**'

[ "$(pgrep -xc rclone 2>/dev/null || echo 0)" -eq 0 ] || exit 3
```

## 3. Atomic `_COMPLETE.json` & Same-Turn Directive Sync

- **Atomic Run & Handoff Marker:** For `results/<run-id>/`, `results/e2e-media/<run-id>/`, and `handoffs/<YYYY-MM-DD-session-NN>/`, copy payload files first.
  Once exit `0`, write `_COMPLETE.json` locally (`project`, `run_id` or `session_id`, `git_head`, `completed_utc`, `file_count`, `parity_checked: true`), copy it alone last, and run `rclone check --one-way --size-only`.
- **Same-Turn Operator-Words Batch:** Combine explicit-path `git add docs/reference/requirements/<shard>.md`, `git commit`, bounded-retry `rclone copy`, `rclone check --one-way --size-only`, case-collision check, and post-flight `0` check in one compound command.

## 4. Read-Only Case-Collision & Clean `_AI/` Inspection

Inspect remote `_AI/` and `Projects/<project>/` to surface case-variant duplicate folders or non-runtime clutter in `_AI/` for operator archive approval into `<DRIVE_ROOT>/Projects/agent-overwatch/`:

```powershell
foreach ($remoteDir in @('<REMOTE>:<DRIVE_ROOT>/_AI', '<REMOTE>:<DRIVE_ROOT>/Projects/<project>')) {
  $dirs = @(rclone lsf --dirs-only $remoteDir)
  $dups = $dirs | Group-Object { $_.ToLowerInvariant() } | Where-Object { $_.Count -gt 1 }
  if ($dups) { Write-Output "CASE_COLLISION in $remoteDir -> $($dups.Name -join ', ')" }
}
```

```sh
for d in '<REMOTE>:<DRIVE_ROOT>/_AI' '<REMOTE>:<DRIVE_ROOT>/Projects/<project>'; do
  rclone lsf --dirs-only "$d" | awk '{k=tolower($0); c[k]++; n[k]=n[k]" "$0} END {for (k in c) if (c[k]>1) print "CASE_COLLISION:", n[k]}'
done
```

Confirm live `_AI/` contains only `Skills/`, `Prompts/`, `Templates/`, `Local-Skills/`, and `gdrive-project-schema.md`.
Report copied planes, retry count, `rclone check` exit `0`, collision findings, and post-flight `rclone` count `0` under `Verified against:`.
