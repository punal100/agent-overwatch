# unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch

**When to use:** Running a pre-flight sweep and launching an unattended autonomous T3 Code window (edit only Line 2 `Window:`, `Mode:`, and `Focus:` — for instance `overnight 6h` or `until 08:00 local`, choosing `plan-first` to pause for `go` or `direct` to launch immediately).

```text
@gsd-t3-cockpit @drive-research-sync
Window: [DURATION] | Mode: [plan-first | direct] | Focus: [SCOPE]

Assume the active locked project and its Google Drive mirror. Apply the Line-2 window, launch mode (`plan-first` holds all T3 launches and schedules until the operator replies `go`; `direct` executes pre-flight and launches immediately), and target focus using templates from `Drive _AI/Prompts/ALL-T3-GOALS.md`.

Pre-Flight Sweep & Launch Steps:
1. **Clean root tree & queue hygiene:** Run one batched Windows PowerShell 5.1 check via `run_command` to verify clean root `git status --short`, `git branch --show-current`, `git log --oneline -15`, `git worktree list`, active T3 threads, and `t3_queue` (clearing completed or stale queued entries).
2. **GSD health & resource headroom:** Verify `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirements (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`, plus free local disk/RAM, `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`, and when remote GPUs are used one batched `ssh` probe per configured host alias for `nvidia-smi` and `df -h /`.
3. **Explicit models & file-disjoint isolation:** Read exact `modelSelection` strings verbatim from gitignored `.agents/local/models.json` (falling back to global `~/.agents/models.json`). Partition concurrent goals onto strictly file-disjoint worktrees or GSD workstreams using `--ws`.
4. **Mode gate & dispatch:** In `plan-first` mode, present the complete launch manifest and pause until the operator replies `go`. In `direct` mode or after `go`, dispatch each T3 `/goal` thread from `Drive _AI/Prompts/ALL-T3-GOALS.md` with column-0 `/goal ` on Line 1 and confirm every launched thread reports `running`.
5. **Optional root-bound watchdog:** When the operator requests a watchdog, arm one opt-in root-bound scheduled watchdog expiring at the end of the Line-2 window; hold `git push`, merges to the default branch, release tags, destructive deletes, and paid quota spend for operator approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, disk/RAM/GPU headroom, and T3 thread IDs, then report:
- Pre-flight verdicts for clean root tree, cleared `t3_queue`, GSD health, and disk/RAM/GPU headroom.
- Exact active or staged T3 thread IDs, harnesses, verbatim `modelSelection`, templates, worktrees/workstreams, and disjoint scopes.
- Armed watchdog schedule ID and window expiry when requested, plus the return command: run `debrief` on return to switch recurring schedules to `enabled: false` first and audit landed commits.

Done when: pre-flight sweep passes cleanly, file-disjoint T3 `/goal` threads with explicit `modelSelection` are staged for `go` (`plan-first`) or confirmed `running` (`direct`), any opt-in watchdog expiry is confirmed, and the return `debrief` command is reported under `Verified against:`.
```
