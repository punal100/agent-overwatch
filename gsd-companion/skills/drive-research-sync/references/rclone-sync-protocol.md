# Single-Flight Additive `rclone` Sync Protocol

1-hop reference for `drive-research-sync`. Use these exact bounded-retry commands, pacing flags, and exclude patterns across Windows PowerShell 5.1 and POSIX shells.

## 1. Windows PowerShell 5.1 Bounded Contention Retry (`10s`, `20s`, `40s`)

Check active `rclone` processes pre-flight; retry up to `3` times with bounded backoff (`10s`, `20s`, `40s`) and exit non-zero with an explicit `DEFERRED_CONTENTION` warning if contention remains unresolved:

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
    echo "DEFERRED_CONTENTION: active rclone process persisted after 3 retries (10s, 20s, 40s)." >&2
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
```

## 3. Exclude Patterns & Code-Side Doc Protection

| Pattern | Purpose |
| --- | --- |
| `.env`, `.env.*`, `*.key`, `*.pem` | Prevent credentials, API tokens, and private keys from leaving the workstation. |
| `node_modules/**`, `.cache/**` | Keep build dependencies and transient scratch outside synced project folders. |
| `/decisions/**`, `/releases/**` | Append on code-side `docs/` syncs so operator-authored Drive decision and release memos stay intact. |

## 4. Atomic `_COMPLETE.json` & Same-Turn Operator-Words Batching

- **Atomic Run Uploads (`results/<run-id>/`):** Copy all payload files and media first; once `rclone copy` exits `0`, write `_COMPLETE.json` locally (`project`, `run_id`, `git_head`, `completed_utc`, `file_count`, `parity_checked: true`) and copy `_COMPLETE.json` alone with the same pacing flags, followed by `rclone check --one-way --size-only`.
- **Same-Turn Operator-Words Compound Flow:** Combine explicit-path `git add docs/reference/requirements/<shard>.md`, `git commit`, bounded contention retry, `rclone copy`, `rclone check --one-way --size-only`, and post-flight count check into one compound command (`;` + `$LASTEXITCODE` on PowerShell 5.1) in the same turn.
- **Parity Report:** Record copied paths, retry count (if any), `rclone check` exit code (`0`), and post-flight active `rclone` count (`0`) under `Verified against:`.
