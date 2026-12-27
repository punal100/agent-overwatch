# truth-ro — Strict Read-Only Ground-Truth Inventory

**When to use:** Pure 1-click read-only 5-section ground-truth inventory across bugs/gaps, `.planning/` + active `operator-words*.md` shards, T3 fleet/GPUs, docs/tests/Drive parity, and `EXTERNAL` gates while holding all edits, T3 launches, and Drive writes until approved.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep this turn strictly read-only: hold all repository edits, T3 steers or thread launches, queue mutations, and Google Drive writes until explicit operator approval.

Run 1-2 batched Windows PowerShell 5.1 read-only calls via `run_command`, keeping bulk reads and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git, repo rules & verification artifacts: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, gitignored `.agents/local/checklist.md`, and latest test/verification summaries on disk (including valid YAML `status:` on `VERIFICATION.md`).
2. GSD & operator requirements: `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/workstreams/`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else archived milestone requirements), active `docs/reference/requirements/operator-words*.md` shards when present, and `gsd-tools.cjs` (`state.validate --strict` verifying BOTH `valid === true` AND `scope === "complete"`, `validate consistency`, `validate health`, `audit-open`, `init manager`).
3. T3 fleet, queues & remote GPUs: active and completed/rotated T3 threads by full untruncated ID, user-owned T3 threads for unrecorded operator directives, `t3_queue` items, worktree state, and when active one batched `ssh` probe per host alias for `nvidia-smi` SM%/live compute PIDs, all `/tmp/*gpu*.lock` files, disk space, and live workers.
4. Docs, research & read-only Drive parity: canonical docs, `docs/research/README.md`, and read-only `rclone check --one-way --size-only` solely when `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, full untruncated thread IDs, and rclone/SSH exit codes, then deliver this exact 5-section ground-truth inventory:
1. **Verified Bugs, Regressions & Unwired Gaps:** Real runtime, wiring, test, or UI defects and unverified items first (downgrading hollow passes, mocked-only checks, ungraduated `.cache/` tests, or unwired `tests/*` suites to open gaps).
2. **`.planning/` & `operator-words*.md` Coverage:** Validated vs open vs drifted requirements, `state.validate --strict` (`valid` + `scope`), YAML `status:` (`stale`/`human_needed` -> `/gsd-verify-work` vs `missing` -> `/gsd-execute-phase`), typed deferrals, and any unaddressed items across active `operator-words*.md` shards.
3. **Active Fleet, Worktrees & GPU Health:** Active and completed/rotated T3 threads (full IDs), `t3_queue` items, worktree cleanliness, and remote GPU PIDs/locks/SSH status.
4. **Docs, Tests & Drive Parity:** Test freshness, canonical doc and evergreen `docs/research/` coverage, and read-only Drive parity status.
5. **Open `EXTERNAL` Gates & Recommended Next Actions:** Every open `EXTERNAL` row recording gate, reason, exact unblock command, and owner (reporting `software-complete; release blocked on EXTERNAL rows` when applicable) and prioritized next actions awaiting approval (`test-cache-audit`, `fresh-pc-readiness`, `code-cleanup`, or `approve-exec`).

Done when: all 5 ground-truth sections are verified from live repo, `AGENTS.md`, GSD (`valid` + `scope`), fleet/GPU PIDs, and Drive state with zero repo edits, zero T3 steers/launches, and zero Drive writes under `Verified against:`.
```
