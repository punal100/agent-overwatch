# status-steer — Interactive Status, Realistic ETAs & Safe Steer

**When to use:** Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to inspect repo HEAD, GSD health, operator-words Drive parity, parallel workstream and GPU saturation, active and completed T3 threads, receive grounded ETAs, and execute safe reversible steers while holding irreversible actions for approval.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror; honor any operator steer note appended after this block.

Run 1-2 batched Windows PowerShell 5.1 calls via `run_command`, keeping diffs and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git & operator-words parity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, active `docs/reference/requirements/operator-words*.md` shards, and Drive parity for `docs/reference/requirements/` when `rclone` count is `0`.
2. GSD health: `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/workstreams/`, active requirements (live `.planning/REQUIREMENTS.md`, else archived milestone requirements), and `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`).
3. Parallel T3 fleet & models: active and completed T3 threads (full untruncated IDs), `t3_queue`, assigned worktrees/workstreams, and `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. Remote GPU/SSH & R&D saturation when active: one batched `ssh` probe per host alias (`nvidia-smi` SM%, live compute PIDs, `/tmp/*gpu*.lock`, disk) and active `exp-` R&D workstreams.

Steering & Safety Rules:
- Execute safe reversible steers when intent is clear: settle completed AI threads promptly by full ID (or suggest `thread-cleanup` when completed threads or merged `W027` worktrees pile up), clear stale `t3_queue` items, keep every dispatched T3 `/goal` strictly under `4,000` chars (`<= 3,600` cap) with verbatim `modelSelection` using `Drive _AI/Prompts/ALL-T3-GOALS.md`, dispatch queued work onto `< 5%` SM idle GPUs or `exp-` R&D tracks, and emit an exact ledger on a tool-call cap. Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session in an isolated worktree when redirecting a busy/wedged thread instead of stacking queued steers.
- On any new operator directive in this turn, record it verbatim into the active `docs/reference/requirements/` shard (rolling to a new active part shard around `14 KB`; archiving solely on explicit operator command), commit atomically, and mirror single-flight to Drive in one compound command.
- Hold `git push`, default-branch merges, release tags, destructive deletes, and paid quota spend for approval.
- Apply the honest `EXTERNAL` guard (gate, reason, exact unblock command, owner; report `software-complete; release blocked on EXTERNAL rows` while open).

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full untruncated T3 thread IDs, then report:
- **Verified Bugs, Gaps & Unverified Items First:** Defects, `stale` verifications, operator-words Drive drift, idle GPUs, completed threads awaiting settlement, and queue/worktree issues before passes.
- **Live Status & Realistic ETAs:** Exact HEAD, milestone/phase, parallel workstreams, GPU/R&D saturation, and grounded ETA ranges.
- **Safe Steers Executed & Approval Holds:** Reversible actions taken plus holds (suggesting `thread-cleanup` when completed threads pile up).

Done when: exact HEAD, GSD health, operator-words Drive parity, workstream/GPU saturation, gaps-first report, ETAs, and steers/holds are reported under `Verified against:`.
```
