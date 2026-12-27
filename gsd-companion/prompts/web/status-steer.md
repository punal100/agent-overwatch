# status-steer — Interactive Status, Realistic ETAs & Safe Steer

**When to use:** Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to inspect repo HEAD, GSD health, operator-words Drive parity, parallel workstream and GPU saturation, active and completed T3 threads, receive grounded ETAs, and execute safe reversible steers while holding irreversible actions for approval.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and Drive mirror; ground every action in repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, and formal `@opengsd/gsd-core` entry points inside owning `/gsd-workstreams`, honoring any steer note below.

Run 1-2 batched PowerShell 5.1 calls (`run_command`, `<= 20`-line Thin-Coordinator summaries) to inspect:
1. Git, repo rules & operator-words parity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, active `docs/reference/requirements/operator-words*.md` shards, and Drive parity when `rclone` count is `0`.
2. GSD health: `.planning/{STATE,ROADMAP}.md`, `.planning/workstreams/`, active reqs (live `.planning/REQUIREMENTS.md`, else archived milestone reqs), YAML `status:` on `VERIFICATION.md` (`stale`/`human_needed` -> `/gsd-verify-work`; `missing` -> `/gsd-execute-phase`), and `gsd-tools.cjs` (`state.validate --strict` verifying `valid === true` + `scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`).
3. Parallel T3 fleet & models: active/completed T3 threads (full IDs), `t3_queue`, worktrees/workstreams, and `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. Remote GPU/SSH & R&D saturation when active: 1 batched `ssh` probe per host (`nvidia-smi` SM%, live PIDs, `/tmp/*gpu*.lock`, disk), `exp-` R&D tracks, keeping LocalPC lightweight by offloading heavy builds/sweeps to remote VMs (fail over to an idle VM if primary is offline) and scratch in `.cache/`.

Steering & Safety Rules:
- Execute safe reversible steers when intent is clear: pin `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, and space-form `--ws` on steers; settle completed AI threads promptly by full ID (or suggest `thread-cleanup`); clear stale `t3_queue`; keep dispatched `/goal` `< 4,000` chars (`<= 3,600` cap) with verbatim `modelSelection` using `Drive _AI/Prompts/ALL-T3-GOALS.md`; dispatch queued work onto `< 5%` SM idle GPUs or `exp-` tracks; emit an exact mutation ledger on a tool-call cap. Interrupt and force-send or launch a fresh file-disjoint worktree session on busy/wedged threads instead of stacking `t3_queue`.
- Record any new operator directive verbatim into active `docs/reference/requirements/operator-words*.md` (rolling around `14 KB`; archiving solely on explicit command), committing and mirroring single-flight to Drive in 1 compound command same turn.
- Hold `git push`, default-branch merges, tags, deletes, and paid spend for approval; apply honest `EXTERNAL` guard (`software-complete; release blocked on EXTERNAL rows` while open).

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full T3 IDs, then report bugs/gaps/unverified items first (`stale`/`missing`, Drive drift, idle GPUs, completed threads, queues), live status + realistic ETAs, and safe steers executed vs holds (`approve-exec` or `thread-cleanup` when ready).

Done when: HEAD, `AGENTS.md`/GSD health (`valid` + `scope`), Drive parity, workstream/GPU saturation, gaps-first report, ETAs, and steers/holds are reported under `Verified against:`.
```
