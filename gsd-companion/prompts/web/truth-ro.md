# truth-ro — Strict Read-Only Ground-Truth Inventory

**When to use:** Pure 1-click read-only 5-section ground-truth inventory across bugs/gaps, `.planning/` + active `operator-words*.md` shards, T3 fleet/GPUs, docs/tests/Drive parity, and `EXTERNAL` gates while holding all edits, T3 launches, and Drive writes until approved.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep this turn strictly read-only: hold all repository edits, T3 steers or thread launches, queue mutations, and Google Drive writes until explicit operator approval.

Run 1–2 batched Windows PowerShell 5.1 read-only calls via `run_command`, keeping bulk reads and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git & verification artifacts: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, and latest test/verification summaries on disk.
2. GSD & operator requirements: `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), active `docs/reference/requirements/operator-words*.md` shards when present, and `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`.
3. T3 fleet, queues & remote GPUs: active T3 threads, `t3_queue` items, worktree state, and when active one batched `ssh` probe per configured host alias for `nvidia-smi`, disk space, and live workers.
4. Docs, research & read-only Drive parity: canonical docs, `docs/research/README.md`, and read-only `rclone check --one-way --size-only` solely when `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and rclone/SSH exit codes, then deliver this exact 5-section ground-truth inventory:
1. **Verified Bugs, Regressions & Unwired Gaps:** Real runtime, wiring, test, or UI defects and unverified items first.
2. **`.planning/` & `operator-words*.md` Coverage:** Validated vs open vs drifted requirements, `stale` verifications, typed deferrals, and any unaddressed items across active `operator-words*.md` shards.
3. **Active Fleet, Worktrees & GPU Health:** Active T3 threads, `t3_queue` items, worktree cleanliness, and remote GPU/SSH status.
4. **Docs, Tests & Drive Parity:** Test freshness, canonical doc and evergreen `docs/research/` coverage, and read-only Drive parity status.
5. **Open `EXTERNAL` Gates & Recommended Next Actions:** Every open `EXTERNAL` row recording gate, reason, exact unblock command, and owner (reporting `software-complete; release blocked on EXTERNAL rows` when applicable) and prioritized next actions awaiting approval.

Done when: all 5 ground-truth sections are verified from live repo, GSD, fleet, and Drive state with zero repo edits, zero T3 steers/launches, and zero Drive writes under `Verified against:`.
```
