# status-steer — Interactive Status, Realistic ETAs & Safe Steer

**When to use:** Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to inspect repo HEAD, GSD health, active T3 threads/queues/worktrees, and remote GPUs, receive grounded ETAs, and execute safe reversible steers while holding irreversible actions for approval.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror; honor any operator steer note appended after this block.

Run 1–2 batched Windows PowerShell 5.1 calls via `run_command`, keeping heavy diffs and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git state: `git branch --show-current`, `git status --short`, `git log --oneline -15`, and `git worktree list`.
2. GSD state & health: `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), and `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`.
3. T3 Code fleet & models: active T3 threads, `t3_queue` items, assigned worktrees, and gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`).
4. Remote GPU/SSH fleet when active: one batched `ssh` probe per configured host alias for `nvidia-smi`, disk space, and live workers.

Steering & Safety Rules:
- Execute safe reversible steers directly when operator intent is clear: clear completed or stale `t3_queue` entries, keep every dispatched T3 `/goal` message strictly under `4,000` characters with an explicit `modelSelection` read verbatim from `.agents/local/models.json` (fallback: global `~/.agents/models.json`) using templates from `Drive _AI/Prompts/ALL-T3-GOALS.md`, and emit an exact ledger of executed mutations if a tool-call cap hits. Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session in an isolated worktree when redirecting a busy or wedged thread instead of stacking queued steers.
- Hold `git push`, merges to the default branch, release tags, destructive deletes, and paid quota spend for explicit operator approval.
- Apply the honest `EXTERNAL` guard: record gate, reason, exact unblock command, and owner, and report `software-complete; release blocked on EXTERNAL rows` while any `EXTERNAL` row remains open.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and active T3 thread IDs, then report:
- **Verified Bugs, Gaps & Unverified Items First:** Real defects, `stale` verifications, queue/worktree issues, and unverified claims before listing passes.
- **Live Status & Realistic ETAs:** Exact HEAD, active milestone/phase, T3 thread progress, GPU/SSH status, and grounded ETA ranges with unknowns marked explicitly.
- **Safe Steers Executed & Approval Holds:** Reversible actions already executed plus any irreversible or paid actions waiting for approval.

Done when: exact HEAD, GSD health, T3 fleet/queue/worktree/GPU status, verified gaps-first report, realistic ETAs, and executed safe steers or approval holds are reported under `Verified against:`.
```
