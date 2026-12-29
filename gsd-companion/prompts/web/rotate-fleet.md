# rotate-fleet — Rotate Aging Threads & Rebalance Global T3 Fleet

**When to use:** Pure 1-click fleet maintenance to rotate threads nearing `750` items (`< 900` cap), disable or retarget schedules before settling, clear stale queues, and verify global session caps.

```text
@LocalPC @T3 Code @supervising-cockpit

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Audit and rebalance the active T3 Code fleet cleanly.

1. **Global Fleet & Cap Check:** Inspect `t3_thread_list` across ALL active repos (full IDs, item counts, tier/model, `t3_queue`, active schedules) and `git worktree list`, verifying `maxActiveFrontierSessions: 1` holds globally.
2. **Rotate Aging Threads (`>= 750` items):** Launch a fresh successor with a concise column-0 `/goal ` prompt (`<= 2,400` chars) pointing to on-disk `.planning/STATE.md` and current `HEAD`; confirm successor enters `running`.
3. **Teardown Before Settle:** Disable or retarget attached schedules AND broadcast replacement IDs BEFORE settling predecessors (`0` leftover wakeups), drain stale `t3_queue`, and prune merged worktrees and branches.

Open with `Verified against:` (global frontier count, old -> new full thread IDs, schedule states, short `HEAD` SHA) and confirm clean `t3_queue`.

Done when: aging threads are rotated cleanly, schedules are retargeted or disabled before settling, global session caps hold, and receipts appear under `Verified against:`.
```
