# fleet-rotate — Rebalance T3 Fleet/GPUs & Rotate Aging Threads

**When to use:** Pure 1-click fleet audit across active T3 Code threads and remote GPU/SSH hosts to harvest findings from settled threads, rotate aging threads with successor confirmation, clear stale `t3_queue` items, and rebalance idle hosts.

```text
@gsd-t3-cockpit

Assume the active locked project and audit all active T3 Code threads and configured remote GPU/SSH hosts.

Fleet Audit, Rotation & Rebalance Steps:
1. **Inspect T3 fleet & queues:** Run one batched Windows PowerShell 5.1 check via `run_command` to inspect `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`), and all active T3 threads (`itemCount`, live status, model tier, assigned worktree, and `t3_queue` items).
2. **Inspect remote GPU/SSH hosts when active:** Run one batched `ssh` probe per configured host alias checking `hostname`, `nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader`, active worker PIDs/lockfiles, and `df -h /`.
3. **Harvest durable findings:** Extract landed commit SHAs, verified artifact paths, open gaps, and `EXTERNAL` rows from settled or aging threads into compact `<= 20`-line summaries reconciled against `.planning/STATE.md` and `git status --short`.
4. **Rotate aging or wedged threads safely (`freshSession != itemCount` & interrupt/force-send):** Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session when redirecting a busy or wedged thread instead of stacking queued steers, keeping every dispatched T3 `/goal` message strictly under `4,000` characters. Because `freshSession: true` resets provider context only while T3 `itemCount` keeps growing, rotate each aging or high-`itemCount` thread cleanly by launching a fresh successor thread first with an explicit `modelSelection` read verbatim from `.agents/local/models.json` (fallback: global `~/.agents/models.json`), fresh `.planning/STATE.md` and `git log --oneline -15` pointers, and the same isolated worktree or workstream; confirm the successor reports `running` before settling the predecessor.
5. **Clear stale queues, apply hysteresis & rebalance idle hosts:** Remove completed or stale `t3_queue` entries, clear orphaned lockfiles solely after confirming zero live worker PIDs, apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` and spend `1` clean retry before failing `bulk` lanes over to `high-reasoning`), and dispatch queued file-disjoint work onto idle hosts or threads while holding `git push`, default-branch merges, release tags, destructive deletes, and paid quota spend for operator approval.

Open your reply with `Verified against:` listing short HEAD SHA, T3 thread IDs, SSH host aliases, and UTC timestamp, then report:
- **T3 Thread Table:** Thread ID, status, `itemCount`, model tier, worktree, and action (`kept`, `harvested`, `rotated` with successor ID, or `settled`).
- **Remote GPU/SSH Table:** Host alias, GPU utilization/VRAM, disk free, lockfile/worker state, and rebalance action.
- **Queue & Blocker Summary:** Stale `t3_queue` entries cleared and any open blockers or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.

Done when: all active T3 threads and remote GPU/SSH hosts are inspected, durable findings are harvested, every rotated successor is confirmed `running` before predecessor settlement, stale `t3_queue` items are cleared, idle hosts are cleanly rebalanced, and full fleet state is reported under `Verified against:`.
```
