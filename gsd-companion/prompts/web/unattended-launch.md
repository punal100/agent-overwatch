# unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch

**When to use:** Running a pre-flight sweep and launching a parallel multi-workstream unattended autonomous T3 Code fleet (edit only Line 2 `Window:`, `Mode:`, and `Focus:` -- choosing `plan-first` to pause for `go` or `direct` to launch immediately).

```text
@gsd-t3-cockpit @drive-research-sync
Window: [DURATION] | Mode: [plan-first | direct] | Focus: [SCOPE]

Assume the active locked project and Drive mirror; ground in `AGENTS.md` and `.agents/local/checklist.md`. Apply Line-2 window, mode (`plan-first` pauses for `go`; `direct` launches immediately), and focus using `Drive _AI/Prompts/ALL-T3-GOALS.md`. Emit an exact mutation ledger on a tool-call cap.

Pre-Flight Sweep & Parallel Launch Steps:
1. **Clean root tree, settling & queues:** Run 1 batched PowerShell 5.1 check (`run_command`): clean root `git status --short`, `git branch --show-current`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, T3 threads (full IDs), and `t3_queue`. Clear stale `t3_queue`, settle completed AI threads, and prune merged `W027` worktrees preserving active worktrees.
2. **GSD health, GPU probes & headroom:** Check `.planning/{STATE,ROADMAP}.md`, active reqs (live `.planning/REQUIREMENTS.md`, else archived milestone reqs), `gsd-tools.cjs` (`state.validate --strict` verifying `valid === true` + `scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`), YAML `status:` on `VERIFICATION.md`, `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity, free disk/RAM, `rclone` count `0`, and 1 `ssh` probe/GPU host (`nvidia-smi` SM%+PIDs, `/tmp/*gpu*.lock`, `df -h /`). Keep LocalPC lightweight by offloading heavy builds/sweeps to remote VMs (fail over to an idle VM if primary is offline).
3. **Parallel `/gsd-workstreams` & zero-idle saturation:** Split via `/gsd-mvp-phase` and pre-create `/gsd-workstreams` on `main` before forking 1 T3 worktree/stream (Coordinator on `main` + disjoint streams + remote GPU if `< 5%` SM + `exp-` R&D via `goal-research-exp` + fresh RO Verifiers). Gitignore `.planning/active-workstream`, assign disjoint phase bands, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, keep root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned (`workflow.use_worktrees: false`; `--no-transition` on parallel branches; `workstream.complete` on default branch post-merge), scratch in `.cache/`, pass root `.agents/local/` pointers + verbatim `modelSelection` (`.agents/local/models.json` or `~/.agents/models.json`).
4. **Mode gate, dispatch & unstick:** `plan-first` presents fleet manifest and pauses for `go`; `direct` (or post-`go`) dispatches column-0 `/goal ` threads `< 4,000` chars (`<= 3,600` cap) confirming `running`; interrupt and force-send or launch a fresh file-disjoint worktree session instead of stacking `t3_queue`.
5. **Optional watchdog:** If requested, arm 1 root-bound watchdog (`< 3,500` chars pointing to disk state) expiring at window end; hold `git push`, default-branch merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, disk/RAM/GPU/PID headroom, and full thread IDs, then report pre-flight (`valid` + `scope`), fleet table, mutation ledger on cap, watchdog ID/expiry, and return step (`debrief` first to set recurring schedules `enabled: false`).

Done when: pre-flight (`valid === true` + `scope === "complete"`) passes, workstreams exist on `main`, disjoint coding/GPU/R&D T3 `/goal` threads with explicit `modelSelection` are staged (`plan-first`) or `running` (`direct`), watchdog `< 3,500` chars, and `debrief` return step reported under `Verified against:`.
```
