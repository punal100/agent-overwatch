# Single-Flight Additive `rclone` Sync Protocol

1-hop reference for `drive-research-sync`. Use these exact bounded-retry commands, case-collision hygiene checks, pacing flags, and exclude patterns across Windows PowerShell 5.1 and POSIX shells.

## 1. Windows PowerShell 5.1 Bounded Contention Retry (`10s`, `20s`, `40s`)

Check active `rclone` processes pre-flight; retry up to `3` times with bounded backoff (`10s`, `20s`, `40s`) and exit non-zero with an explicit `DEFERRED_CONTENTION` warning if contention persists:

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
  '--exclude', '.env', '--exclude', '.env.*', '--exclude', '*.key', '--exclude', '*.pem',
  '--exclude', 'node_modules/**', '--exclude', '.cache/**'
)
# On code-side doc syncs, append: '--exclude', '/decisions/**', '--exclude', '/releases/**'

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

## 3. Drive Case-Collision & Duplicate Hygiene Check (Read-Only)

Google Drive permits multiple folders differing only by capitalization or legacy naming to coexist silently. Run this read-only listing after syncs to detect case-variant or retired duplicate roots and surface them explicitly for operator archive approval:

```powershell
# PowerShell 5.1: detect case-insensitive duplicate folder names under _AI/ and <project>/
foreach ($remoteDir in @('<REMOTE>:<DRIVE_ROOT>/_AI', '<REMOTE>:<DRIVE_ROOT>/<project>')) {
  $dirs = @(rclone lsf --dirs-only $remoteDir)
  $dups = $dirs | Group-Object { $_.ToLowerInvariant() } | Where-Object { $_.Count -gt 1 }
  if ($dups) { Write-Output "CASE_COLLISION in $remoteDir -> $($dups.Name -join ', ')" }
}
```

```sh
# POSIX: detect case-insensitive duplicate folder names under _AI/ and <project>/
for d in '<REMOTE>:<DRIVE_ROOT>/_AI' '<REMOTE>:<DRIVE_ROOT>/<project>'; do
  rclone lsf --dirs-only "$d" | awk '{k=tolower($0); c[k]++; n[k]=n[k]" "$0} END {for (k in c) if (c[k]>1) print "CASE_COLLISION:", n[k]}'
done
```

## 4. Exclude Patterns, Full-Parity Scope & Atomic `_COMPLETE.json`

| Pattern / Plane | Purpose |
| --- | --- |
| `.env`, `.env.*`, `*.key`, `*.pem` | Prevent credentials, API tokens, and private keys from leaving the workstation. |
| `node_modules/**`, `.cache/**` | Keep build dependencies and transient scratch outside synced project folders. |
| `/decisions/**`, `/releases/**` | Append on code-side `docs/` syncs so operator-authored Drive memos stay intact. |
| `INDEX.md`, `planning/`, `docs/`, `results/e2e-media/`, `data/` | Full project Drive parity planes (plus release `INDEX.md` and release tarball in `data/` on release bumps). |

- **Atomic Run Uploads (`results/<run-id>/` & `results/e2e-media/<run-id>/`):** Copy all payload files first; once `rclone copy` exits `0`, write `_COMPLETE.json` locally (`project`, `run_id`, `git_head`, `completed_utc`, `file_count`, `parity_checked: true`) and copy `_COMPLETE.json` alone with the same pacing flags, followed by `rclone check --one-way --size-only`.
- **Same-Turn Operator-Words Batching:** Combine explicit-path `git add docs/reference/requirements/<shard>.md`, `git commit`, bounded contention retry, `rclone copy`, `rclone check --one-way --size-only`, case-collision check, and post-flight count check into one compound command (`;` + `$LASTEXITCODE` on PowerShell 5.1).
- **Parity Report:** Record copied planes, retry count, `rclone check` exit code (`0`), case-collision findings (if any), and post-flight active `rclone` count (`0`) under `Verified against:`.
