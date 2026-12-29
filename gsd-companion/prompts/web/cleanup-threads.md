# cleanup-threads — Settle Completed Threads & Prune Merged Worktrees

**When to use:** Auditing completed or retired AI-owned T3 Code threads, disabling schedules before settling, pruning merged worktrees and branches, and keeping active directives synced to Drive (edit Line 2).

```text
@LocalPC @T3 Code @supervising-cockpit @syncing-drive-research
Scope: [ALL_SETTLED_OR_FILTER]

Assume the locked project and follow `supervising-cockpit` and `syncing-drive-research`. Clean up threads matching Line-2 Scope.

1. **Audit Threads & Worktrees:** Inspect `t3_thread_list`, active schedules, `t3_queue`, `git worktree list`, and `git branch --merged` to verify every target thread's commits are landed or cleanly superseded on disk.
2. **Teardown & Settle:** Disable or retarget every schedule bound to a retiring thread BEFORE settling it (`0` leftover wakeups), drain stale `t3_queue` items, and keep `.agents/local/checklist.md` (`<= 16 KB`/shard) untouched.
3. **Prune & Mirror:** Prune clean retired worktrees and merged branches while keeping active worktrees intact; if active `operator-words*.md` shards changed, mirror additively via `rclone copy` + `rclone check --one-way --size-only`.

Open with `Verified against:` (settled full thread IDs, pruned worktrees/branches, schedule count, short `HEAD` SHA).

Done when: target threads are settled with schedules disabled first, merged worktrees pruned, and clean state verified under `Verified against:`.
```
