# fleet-rotate — Rebalance T3 Fleet/GPUs & Rotate Aging Threads

**When to use:** Pure 1-click fleet audit across active T3 Code threads and remote GPU/SSH hosts to settle completed AI threads promptly, rotate aging threads with `< 3,500`-char successor prompts, clear stale `t3_queue` items, prune merged `W027` worktrees, and saturate idle GPUs and R&D workstreams.

```text
@gsd-t3-cockpit

Assume the active locked project and audit all active/completed T3 Code threads, workstreams, and configured remote GPU/SSH hosts. On a tool-call cap, emit an exact mutation ledger of every already-executed launch, settlement, queue drain, or worktree action.

Fleet Audit, Settling, Rotation & Rebalance Steps:
1. **Inspect fleet, GSD hygiene & queues:** Run one batched Windows PowerShell 5.1 check via `run_command`: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `.agents/local/models.json` (fallback `~/.agents/models.json`), all T3 threads by full untruncated ID (`itemCount`, status, tier, workstream, `t3_queue`), YAML `status:` on `VERIFICATION.md`, and `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides` edits.
2. **Inspect remote GPU/SSH hosts:** Run one batched `ssh` probe per host (`hostname`, `nvidia-smi` SM%/VRAM, compute PIDs `--query-compute-apps=pid,process_name,used_memory`, all `/tmp/*gpu*.lock` files across projects, `df -h /`). Keep LocalPC lightweight; fail over and bootstrap missing tools on an available idle VM when a primary host is offline rather than stalling multi-hour sweeps.
3. **Harvest & settle completed AI threads:** Extract landed SHAs, artifacts, gaps, and `EXTERNAL` rows into `<= 20`-line summaries reconciled against `.planning/STATE.md` and `git status --short`. Soft-settle and archive verified completed/retired AI threads by full ID (preserving operator threads; holding permanent delete for operator UI), drain stale `t3_queue`, and prune solely cleanly merged `W027` worktrees.
4. **Rotate aging/wedged threads (`freshSession != itemCount`):** Interrupt and force-send or launch a fresh file-disjoint T3 session when redirecting a busy/wedged thread instead of stacking passive steers in `t3_queue`, keeping dispatched `/goal` `< 4,000` chars (`<= 3,600` cap) and rotated prompts `< 3,500` chars pointing to disk state. Spawn each successor first with verbatim `modelSelection`, pinned `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + root `.agents/local/` pointer, and `.planning/STATE.md` + `git log --oneline -15` pointers; confirm `running` before settling predecessor.
5. **Hysteresis & zero-idle rebalance:** Clear orphaned `/tmp/*gpu*.lock` solely after confirming zero live compute PIDs across all projects, apply Provider-Blip Hysteresis (`orchestrator_capabilities` + `1` retry before `bulk` -> `high-reasoning`), and dispatch queued work or `exp-` R&D onto `< 5%` SM idle GPUs while holding `git push`, default-branch merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing short HEAD SHA, full thread IDs, SSH aliases, and UTC time, then report:
- **T3 Thread Table:** Full ID, status, `itemCount`, tier, workstream, action (`kept`, `harvested`, `rotated` + successor ID, `settled`), plus mutation ledger on cap.
- **Remote GPU/SSH Table:** Host, SM%/VRAM, live PIDs, locks, disk free, and zero-idle/failover action.
- **Queue, Worktree & Drift Summary:** Drained `t3_queue`, pruned merged `W027` worktrees, `VERIFICATION.md`/config parity, and `EXTERNAL` rows.

Done when: fleet and GPUs are audited, completed AI threads are settled by full ID, rotated successors run (`< 3,500` chars) before settlement, stale `t3_queue` and merged `W027` worktrees are cleared, idle GPUs rebalanced, and state reported under `Verified against:`.
```
