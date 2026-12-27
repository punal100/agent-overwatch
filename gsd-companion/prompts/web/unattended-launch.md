# unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch

**When to use:** Running a pre-flight sweep and launching a parallel multi-workstream unattended autonomous T3 Code fleet (edit only Line 2 `Window:`, `Mode:`, and `Focus:` -- choosing `plan-first` to pause for `go` or `direct` to launch immediately).

```text
@gsd-t3-cockpit @drive-research-sync
Window: [DURATION] | Mode: [plan-first | direct] | Focus: [SCOPE]

Assume the active locked project and Drive mirror. Apply Line-2 window, mode (`plan-first` holds launches/schedules until `go`; `direct` runs pre-flight and launches immediately), and focus using `Drive _AI/Prompts/ALL-T3-GOALS.md`.

Pre-Flight Sweep & Parallel Multi-Workstream Launch Steps:
1. **Clean root tree, settling & queues:** Run one batched Windows PowerShell 5.1 check via `run_command` verifying clean root `git status --short`, `git branch --show-current`, `git log --oneline -15`, `git worktree list`, T3 threads (full IDs), and `t3_queue`. Clear stale `t3_queue`, settle completed AI threads, and prune cleanly merged `W027` worktrees while keeping active worktrees intact.
2. **GSD health, GPU probes & headroom:** Verify `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirements (live `.planning/REQUIREMENTS.md`, else archived milestone reqs), `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`), YAML `status:` on `VERIFICATION.md`, `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity, free disk/RAM, `rclone` count `0`, and one batched `ssh` probe per GPU host (`nvidia-smi` SM% + PIDs, `/tmp/*gpu*.lock`, `df -h /`). Keep LocalPC lightweight by offloading heavy builds/sweeps to VMs (fail over to an idle VM if primary is offline).
3. **Default parallel `/gsd-workstreams` & zero-idle saturation:** Split tracks via `/gsd-mvp-phase` and pre-create `/gsd-workstreams` on `main` before forking 1 isolated T3 worktree per stream (Coordinator on `main` + disjoint stream tracks + remote GPU track when `< 5%` SM is idle + concurrent `exp-` R&D track via `goal-research-exp` + fresh RO Verifiers). Gitignore `.planning/active-workstream`, assign disjoint phase bands, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, keep root `.planning/` Coordinator-owned (`workflow.use_worktrees: false`; stream `config.json`), confine scratch to `.cache/`, and pass root `.agents/local/` pointers plus verbatim `modelSelection` from `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. **Mode gate & dispatch:** In `plan-first` mode, present the fleet manifest and pause for `go`. In `direct` mode or after `go`, dispatch column-0 `/goal ` threads strictly `< 4,000` chars (`<= 3,600` cap) and confirm each reports `running`.
5. **Optional watchdog:** When requested, arm one root-bound watchdog with a `< 3,500`-char prompt pointing to disk state expiring at window end; hold `git push`, default-branch merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, disk/RAM/GPU/PID headroom, and full thread IDs, then report:
- Pre-flight verdicts (root tree, settled threads, `t3_queue`, GSD health, GPU/host headroom).
- Fleet table (full ID, harness, `modelSelection`, template, workstream/worktree, phase band, scope).
- Watchdog ID/expiry if requested, plus return step: run `debrief` on return to set recurring schedules `enabled: false` first.

Done when: pre-flight passes, workstreams exist on `main`, disjoint coding/GPU/R&D T3 `/goal` threads with explicit `modelSelection` are staged (`plan-first`) or `running` (`direct`), any watchdog stays `< 3,500` chars, and `debrief` return step is reported under `Verified against:`.
```
