# 5-Scenario Preemptive & Reactive Recovery Playbooks

Concrete steering templates for the Web AI Orchestrator when a scheduled supervision wakeup detects trouble.

## Scenario 1 — Session Is Struggling / Thrashing (2+ Identical Failures or 2-Round Metric Flatline)

- **When `< 3` tries & clean context (`< 120K` tokens) — In-Place Unblock:**
  ```text
  STOP blind retries or full sweeps on `<target>`. Root-cause diagnosis from your failing diff, coupled metrics, and error log:
  - Cause: `<exact API/type/config root cause or 2-round flatline/guardrail regression>`
  - Action: Run `git checkout -- <dead_end_files>`, research upstream docs / inspect raw data & visual outputs before editing, delegate a single-writer subagent to apply `<verified fix>`, and run a `< 2 min` fast-subset + hardware-utilization preflight before any full sweep.
  ```
- **When `>= 3` tries, `>= 2` flatline rounds, or poisoned stack-trace context — Clean Session Reset:**
  Discard broken uncommitted hunks, write a 25-line `_handoff/HANDOFF.md` recording coupled-metric deltas, ruled-out paths, and the verified fix path, and rotate immediately to a fresh session.

## Scenario 2 — Close to Answer, Glossing Over Clue & Brute-Forcing Locally

```text
Pause local trial-and-error on `<module>`. Look at `<exact warning/line>` in your own output:
- Upstream documentation (`<library>@<version>`): `<1-2 sentence verified rule & link>`
- Revert temporary workarounds (`setTimeout` / `!important` / lint suppression) in `<file:line>` and apply `<canonical fix>`.
```

## Scenario 3 — Drifting from `/goal` Requirements or Frozen Boundaries

```text
COURSE CORRECTION (P0): Your current diff violates `<REQ-ID>` (`<one-line requirement meaning>`) at `<file:line>`.
1. Immediately revert out-of-scope / frozen-file changes (`git checkout -- <files>`) and restore unmodified test thresholds.
2. Run `node scripts/agent/audit-guard.mjs --strict-diff` and confirm exit code 0.
3. Write `_handoff/HANDOFF.md` and rotate to a fresh Thin-Coordinator session so prior shortcut assumptions do not persist.
```

## Scenario 4 — Drifting from Last Prompt / Handoff Packet (Partial Win, Guard-Gaming, or Yak-Shave)

```text
Packet `<YYYY-MM-DD-NN-slug>` is NOT complete yet - independent audit found:
- Unclosed criterion / coupled guardrail regression: `<missing metric / visual defect / unrun command>`
- Guard-gaming or out-of-scope edits to revert/stash: `<files, renamed magic-number consts, or heuristic-only tests>`
Stay strictly within `<target files>`, close the remaining criterion via a single-writer subagent, re-verify coupled metrics + end-to-end invariants with a read-only verifier subagent, and only then update `RESULT.md`.
```

## Scenario 5 — Abrupt Error, Crash, or Dead Watchdog Stopping Work

1. **Triage first (read-only, exactly one batched `run_command`):** Fold `node scripts/agent/inbox-watchdog.mjs --check` (`watcher.alive` and `staleReady.watcherMissing`), running processes (wedged build/test PIDs), system and project drive free space, `git status`, `git diff`, and the last harness log error into the single batched check. Do not spend separate `get_system_info` or polling calls.
2. **Dead watcher with stale inbox packet (`watcher.alive: false` and `staleReady.count > 0`):** Confirm whether the worker session exited cleanly or stalled; if stalled/dead, write `_handoff/HANDOFF.md`, alert the operator (or dispatch a fresh OpenCode session), and re-arm `inbox-watchdog.mjs --wait`.
3. **Transient stream/API drop with valid partial diff:** Resume in-place summarizing the exact uncommitted files already on disk so work finishes without duplicating edits.
4. **Context overflow or corrupted tool loop:** Clean orphaned child test/build PIDs, preserve valid diff (or reset half-written file), write `_handoff/HANDOFF.md`, and start a fresh session.
5. **Hard external blocker (expired auth, provider outage, disk floor hit, dead UI host):** Write `_handoff/HANDOFF.md`, **pause or disable the recurring supervision schedule** (on Gemini Web, the recurring 1-hour schedule; or stop chaining on platforms that self-chain), and send the operator a 2-line actionable alert.
6. **Colliding duplicate session from a timed-out wrapper (`opencode api GET /api/session/active` shows two turns for the same step):** Interrupt the stale one first with `opencode api POST /api/session/<id>/interrupt` (legacy v1 `/session/...` and `/abort` answer with HTML or `HTTP 405`), verify it actually stopped, and only then dispatch the replacement through the durable inbox (`POST /api/session` then `POST /api/session/<id>/prompt`). Kill orphaned child PIDs only if the subprocess survives the interrupt - never as the opening move.

## Cross-Cutting Pre-Rotation Gates

Before dispatching work or rotating a session, confirm all four gates:

1. **Operator words freshness (initial + in-between):** `docs/reference/requirements/operator-words.md` holds every genuine human directive verbatim - the initial prompt AND all substantive in-between follow-ups, corrections, `/btw` notes, and refinements (recorded via `node scripts/agent/record-prompt.mjs`) - and the newest commit is `docs(requirements): record P<NN> verbatim operator directive`; never rotate over a missing, paraphrased, or uncommitted requirement. Older completed/superseded entries must be moved verbatim into `operator-words-archive/` when the active file nears its 15 KB cap; never trim or delete operator wording.
2. **Drive freshness:** Drive `INDEX`, the live `code/` copy, and the newest `results/` bundle match local `HEAD`; dispatch the local harness refresh (`rclone sync` for `code/` and `rclone copy` for `results/`/`data/`/`snapshots/` as primary; `gws` CLI fallback only when `rclone` or the remote is unavailable) before dispatch or rotation, since the Web AI never runs the sync itself. Keep the sync **single-flight**: verify zero active `rclone` processes, run one repo at a time sequentially with `--transfers 4 --checkers 8 --fast-list`, and treat `403 userRateLimitExceeded` as Drive back-pressure rather than corruption.
3. **Active Sessions topology:** `_handoff/HANDOFF.md` lists every active session, role, harness, and worktree under `Active Sessions & Harness Topology`, `/api/session/active` shows no colliding duplicate for the current step, and no two writers share a working tree (use read-only companion lanes or isolated `git worktree` checkouts).
4. **Ultra-minimal supervision budget:** the declared tools match the ultra-minimal 3-tool profile (`run_command`, `read_image`, `write_file`), the job quartet (`start_job`, `get_job_output`, `list_jobs`, `stop_job`), `read_file`, `notify_user`, `git_*`/GUI/browser/Obsidian/redundant OS tools are disabled, and the turn will spend at most `1` call - a single batched `run_command` that folds checks, git/log reads, and any harness launch (auto-promoted into a tracked background job with a `job_id` and log path); no standalone `get_system_info` probe, no immediate or back-to-back polling, and dispatch scratch files live in repo-local `.cache/`.
