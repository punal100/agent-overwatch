# 11-Scenario Preemptive & Reactive Recovery Playbooks

Concrete steering templates for the Web AI Orchestrator when a scheduled supervision wakeup detects trouble.

## Lean Fast-Ship Mode (Preventive & Verifier Policy)

- **Routine inner loop <5s:** on routine commits/merges run `git diff --check`, privacy scan, targeted tests for touched modules, and verbatim `docs/reference/requirements/operator-words.md` check; heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans (when project uses Drive/rclone) run only on explicit milestone/release gates.
- **Fast-ship verifier policy:** skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests. When a milestone/release/UI verifier runs, it is ONE task-first L3 pass with a strict stopping rule blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- **Content-anchored fresh artifacts:** never walk gitignored paths and never stamp or rely on HEAD SHA alone; combine tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) with `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND the produced artifact SHA-256.
- **Supervisor, rotation and anti-polling:** Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`, continuous always-ON with no fixed expiry unless the operator adds one): one root-bound `projectId`-pinned thread per project (`workspaceStrategy: { type: "root" }`), `/goal` wakeup prompt, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only (never on Main Orchestrator), flexible model lock (100% bulk across all lanes OR high-reasoning tier ONLY on the single supervisor with 100% bulk coding orchestrators/workers), anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`, zero `Start-Sleep` / `t3_thread_wait` polling loops. Ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` from frozen local telemetry when no session is active. No mid-wave rotation while child workers are running: drain active wave first, confirm successor running before settle.
- **Worktree and integration budget:** cap parallel feature worktrees at <=3 disjoint domain/vertical slices (never file-level micro-splits); single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist; clean `.cache/briefs/` after use.
- **KV-cache prefix stability:** keep static rules first at the top of prompts and templates, and keep volatile timestamps/counters out of prompt prefixes.

## Scenario 1 - Session Is Struggling / Thrashing (2+ Identical Failures or 2-Round Metric Flatline)

- **When `< 3` tries & clean context (`< 120K` tokens) - In-Place Unblock:**
  ```text
  STOP blind retries or full sweeps on `<target>`. Root-cause diagnosis from your failing diff, coupled metrics, and error log:
  - Cause: `<exact API/type/config root cause or 2-round flatline/guardrail regression>`
  - Action: Run `git checkout -- <dead_end_files>`, research upstream docs / inspect raw data & visual outputs before editing, delegate a single-writer subagent to apply `<verified fix>`, and, when running long sweeps `> 10 min`, run a `< 2 min` fast-subset utilization preflight; when optimizing measurable metrics, stop on coupled-metric flatline (`< 2%` movement over 2 rounds).
  ```
- **When `>= 3` tries, `>= 2` flatline rounds, or poisoned stack-trace context - Clean Session Reset:**
  Discard broken uncommitted hunks, write a 25-line `_handoff/HANDOFF.md` recording coupled-metric deltas, ruled-out paths, and the verified fix path, and rotate immediately to a fresh session.

## Scenario 2 - Close to Answer, Glossing Over Clue & Brute-Forcing Locally

```text
Pause local trial-and-error on `<module>`. Look at `<exact warning/line>` in your own output:
- Upstream documentation (`<library>@<version>`): `<1-2 sentence verified rule & link>`
- Revert temporary workarounds (`setTimeout` / `!important` / lint suppression) in `<file:line>` and apply `<canonical fix>`.
```

## Scenario 3 - Drifting from `/goal` Requirements or Frozen Boundaries

```text
COURSE CORRECTION (P0): Your current diff violates `<REQ-ID>` (`<one-line requirement meaning>`) at `<file:line>`.
1. Immediately revert out-of-scope / frozen-file changes (`git checkout -- <files>`) and restore unmodified test thresholds.
2. Run `node scripts/agent/audit-guard.mjs --strict-diff` and confirm exit code 0.
3. Write `_handoff/HANDOFF.md` and rotate to a fresh Thin-Coordinator session so prior shortcut assumptions do not persist.
```

## Scenario 4 - Drifting from Last Prompt / Handoff Packet (Partial Win, Guard-Gaming, or Yak-Shave)

```text
Packet `<YYYY-MM-DD-NN-slug>` is NOT complete yet - independent audit found:
- Unclosed criterion / coupled guardrail regression: `<missing metric / visual defect / unrun command>`
- Guard-gaming or out-of-scope edits to revert/stash: `<files, renamed magic-number consts, or heuristic-only tests>`
Stay strictly within `<target files>`, close the remaining criterion via a single-writer subagent, re-verify coupled metrics + end-to-end invariants with a read-only verifier subagent, and only then update `RESULT.md`.
```

## Scenario 5 - Abrupt Error, Crash, or Dead Watchdog Stopping Work

1. **T3 cockpit branch (when declared):** read the thread and `t3_environment_read` pressure first; follow sole-owner `t3-code-agent` steer rules for the active timer-loop thread(s) or active main session, interrupt with `t3_thread_interrupt`, and escalate to `t3_thread_force_stop` only on explicit operator request. Do not PID-hunt while the thread API answers.
2. **Triage first (read-only, exactly one batched `run_command`):** Inside T3 Code, fold `node scripts/agent/overwatch.mjs wakeup --repo . --json`, running processes (wedged build/test PIDs), system and project drive free space, `git status`, `git diff`, and the last harness log error into the single batched check. Do not spend separate `get_system_info` or polling calls. Non-T3 legacy `inbox-watchdog.mjs --check` (`watcher.alive`, `staleReady.watcherMissing`) diagnostics are quarantined in [`docs/reference/cli/legacy-tools.md`](../../docs/reference/cli/legacy-tools.md) (**LEGACY - Non-T3 Only; banned inside T3 Code**).
3. **Dead watcher with stale inbox packet (non-T3 legacy only; see [`legacy-tools.md`](../../docs/reference/cli/legacy-tools.md)):** Outside T3 Code only, confirm whether the worker session exited cleanly or stalled (`watcher.alive: false` and `staleReady.count > 0`); if stalled/dead, write `_handoff/HANDOFF.md`, alert the operator, and follow the legacy `inbox-watchdog.mjs --wait` playbook in `legacy-tools.md`. Inside T3 Code, launch a replacement with `t3_thread_launch` and never arm `--wait`.
4. **Transient stream/API drop with valid partial diff:** Resume in-place summarizing the exact uncommitted files already on disk so work finishes without duplicating edits.
5. **Context overflow or corrupted tool loop:** Clean orphaned child test/build PIDs, preserve valid diff (or reset half-written file), write `_handoff/HANDOFF.md`, and start a fresh session.
6. **Hard external blocker (expired auth, provider outage, disk floor hit, dead UI host):** Write `_handoff/HANDOFF.md`, **pause or disable the recurring supervision schedule** (on Gemini Web, the recurring 1-hour schedule; or stop chaining on platforms that self-chain), and send the operator a 2-line actionable alert.
7. **Colliding duplicate session from a timed-out wrapper (LEGACY - Non-T3 OpenCode only; banned inside T3 Code; see [`legacy-tools.md`](../../docs/reference/cli/legacy-tools.md)):** Inside T3 Code use `t3_thread_list` plus `t3_thread_interrupt` and relaunch with `t3_thread_launch`. Outside T3 only, when `opencode api GET /api/session/active` shows two turns for the same step, interrupt the stale one first with `opencode api POST /api/session/<id>/interrupt` (legacy v1 `/session/...` and `/abort` answer with HTML or `HTTP 405`), verify it actually stopped, and only then dispatch the replacement through the durable inbox (`POST /api/session` then `POST /api/session/<id>/prompt`). Kill orphaned child PIDs only if the subprocess survives the interrupt - never as the opening move.

## Scenario 6 - Cross-Project Interrupt or Duplicate Writer

```text
@<opencode-agent|antigravity-agent> Scenario 6 recovery:
0. If T3 MCP is available, compare `t3_thread_list` with `git worktree list`, interrupt only the
   duplicate thread (`t3_thread_interrupt`), and reconcile its server-assigned worktree before
   relaunching. Inside T3 Code never run direct-daemon `opencode-ctl.mjs`.
1. **LEGACY - Non-T3 Only; banned inside T3 Code (see [`docs/reference/cli/legacy-tools.md`](../../docs/reference/cli/legacy-tools.md)):** for a direct local OpenCode daemon only, prove the session belongs to <repo> before touching it. Run
   `node scripts/agent/opencode-ctl.mjs active --repo <repo>`; an empty result is
   liveness=unknown, not idle, because /api/session/active is daemon-scoped.
2. If duplicate writers share one worktree, run
   `node scripts/agent/opencode-ctl.mjs dedup --repo <repo>` (dry run), confirm the
   keeper, then add `--apply` to interrupt only the duplicates.
3. To replace a writer, run `spawn --repo <repo> --dir <abs-worktree> --model <provider/model#variant>`.
   Never omit --dir, never target the home directory or a filesystem root, and always
   pass a model so OpenCode cannot store a silent catalog default.
4. If spawn prints DIR_DRIFT or MODEL_DRIFT, stop and report the returned directory/model;
   do not move the session in the hot path. If it prints MODEL_UNPINNED, re-spawn pinned.
5. Permissions: `approve-safe --repo <repo>` is a dry run. Use `--apply` only for the
   narrow read/test/git allowlist in a repository you own; credential, destructive,
   traversal, and out-of-repo requests stay blocked.
```
## Scenario 7 - Silent Fidelity Substitution or Stale Handoff

```text
@<opencode-agent|antigravity-agent> Scenario 7 recovery:
1. Compare the requested deliverable against the produced artifact. If a lower-fidelity
   proxy was substituted (mock, synthetic stand-in, mocked service, trimmed
   dataset, synthetic fixture, degraded fallback), mark the step PARTIAL, name the exact
   substitution, and keep it blocked until the operator signs off. Never mark DONE.
2. When project uses Drive/rclone, refresh Drive one-way PC -> Drive with
   `node scripts/agent/drive-code-sync.mjs --repo <repo> --remote <remote>:<project>/code --apply`.
   It is a strict git-whitelist copy; `--prune-remote` is opt-in and preflight-guarded, and the
   raw `.md` `INDEX.md` plus mandatory `docs/` stay the canonical pointer layout.
3. Run `node scripts/agent/overwatch.mjs wakeup --repo <repo>` and confirm the raw `.md`
   `INDEX.md` line is not STALE (mtime and declared Last updated, 24h default). Refresh
   `INDEX.md` with the current HEAD, run the read-only `drive-code-sync.mjs --audit-workspace`,
   treat `DRIVE_CODE_MIDWAVE_LAG` as advisory for clean receipts behind `HEAD`, and resolve
   `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE` before any supervisor reads Drive.
4. Re-verify the real artifact, attach the verification evidence, and only then close.
```

## Scenario 8 - Missed Rotation, Hijacked Thread, or Orphaned Schedule

```text
@<orchestrator> Supervision invariant breach on `<project>`:
- Symptom: `<no rotation beyond the cutoff | wakeup posted into the live orchestrator thread | schedule still firing at a settled thread>`
1. Read `wakeup --json` `sessionHealth` (`rotationDue`, `rotationReasons[]`) and `requirementBlockAudit` before touching anything.
2. If cutoff fired (`>= 150` min / `>= 800` items / `>= 30` runs / `~200K` tokens / `SESSION_COMPACTED`), stop dispatch, drain active wave (no mid-wave rotation while child workers run), commit, write `<= 40`-line `_handoff/HANDOFF.md`, launch successor with explicit `modelSelection` from `orchestrator_capabilities`, confirm the successor `running` via `t3_thread_list`, record `session-record --successor-running true` before settle (`SUCCESSOR_NOT_RUNNING`); never rotate over uncommitted work.
3. If a wakeup landed in the live thread, stop that stray schedule (`delete_scheduled_task` or `enabled: false`) and move the 15m schedule to the root-bound **Always-ON Single T3-Side Supervisor** thread (`/goal` wakeup, `bindToCurrentThread: true` + `freshSession: true` supervisor-only); never re-arm on the Main Orchestrator.
4. If the schedule survived a rotation, re-point it: the supervisor rediscovers the successor via `t3_thread_list(projectId=..., includeSubagents=true)` + `Active Sessions & Harness Topology`; record the new orchestrator and supervisor task ids.
5. Re-check the `25 min` stall watchdog on every lane: inspect, steer once per sole-owner `t3-code-agent` steer rules, relaunch from the last clean commit. Never leave a silent lane wedged for the rest of the wave.
6. Only after the successor is live, the schedule is re-pointed, and the verifier reports `PASS` may you resume normal supervision.
```

## Scenario 9 - Early Auto-Compaction (`SESSION_COMPACTED`)

```text
- Symptom: `wakeup --json` reports `sessionHealth.compacted: true` (`SESSION_COMPACTED`) or `rotationReasons[]` contains `compaction` even while age < 150m, items < 800, and runs < 30.
1. Treat `SESSION_COMPACTED` as an immediate hard stop, not a warning to defer: `wakeup --strict` exits `1` while the session is compacted.
2. Stop dispatching new lanes, drain active wave first (no mid-wave rotation while child workers are running), commit the current atomic write cleanly with all gates green, and record the incident with `node scripts/agent/overwatch.mjs session-record --repo . --compacted true --queued-stale <n>`.
3. Write a `<= 40`-line `_handoff/HANDOFF.md`, launch the successor with `t3_thread_launch` and an explicit `modelSelection` from `orchestrator_capabilities`, confirm the successor is `running` via `t3_thread_list` before settling the predecessor, and start the successor telemetry fresh (`session-record --repo . --reset` or `--compacted false --queued-stale 0`).
4. Never continue a compacted thread, never bare-retry a failed batched `400` turn, and never wait for the mechanical age/items/runs cutoffs to expire before rotating.
```

## Scenario 10 - Stale `t3_queue` Callbacks Before `settle` (`STALE_QUEUE_CALLBACKS`)

```text
- Symptom: `wakeup --json` reports `sessionHealth.queuedStaleCount > 0` (`STALE_QUEUE_CALLBACKS` warning) or `t3_queue` still holds queued callbacks aimed at a finishing or rotating worker thread.
1. Follow sole-owner `t3-code-agent` steer and safe `t3_queue` drain rules before `settle`/archiving/rotating any thread.
2. Keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry visible and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
3. Steer the active main session or any active timer-loop thread(s) via `t3_thread_send` only through the sole-owner `t3-code-agent` rules.
```

## Scenario 11 - Provider-Blip Hysteresis

```text
- Symptom: a bulk-tier provider call fails transiently, times out, or returns a capability mismatch during a wave.
1. Verify `orchestrator_capabilities` first to confirm the pinned provider/model is still listed; never invent a provider/model or silently switch on a single error.
2. Spend 1 clean retry on the same `bulk tier` lane with the verified `modelSelection` before considering any failover.
3. Only if that clean retry also fails, fail the lane over from the `bulk tier` to the `high-reasoning tier` with an explicit `modelSelection` and record the evidence.
4. Never write unverified transient outage claims into `_handoff/HANDOFF.md` and never reroute the whole fleet after one blip; keep hysteresis between the blip and any durable routing change.
```

## Cross-Cutting Pre-Rotation Gates

Before dispatching work or rotating a session, confirm all four gates below, then the two standing-Skills and research gates (5 and 6), plus the overlay roster gate when `swarmEnabled` is true:

1. **Operator words freshness (initial + in-between):** `docs/reference/requirements/operator-words.md` holds every genuine human directive verbatim - the initial prompt AND all substantive in-between follow-ups, corrections, `/btw` notes, and refinements (recorded via `node scripts/agent/record-prompt.mjs`) - and the newest commit is `docs(requirements): record P<NN> verbatim operator directive`; never rotate over a missing, paraphrased, or uncommitted requirement. Older completed/superseded entries must be moved verbatim into `operator-words-archive/` when the active file nears its 15 KB cap; never trim or delete operator wording.
2. **Drive freshness (when project uses Drive/rclone):** raw `.md` `INDEX.md` (with mandatory `docs/`), the live `code/` copy, and the newest `results/` bundle match local `HEAD`; dispatch the local harness refresh (`node scripts/agent/drive-code-sync.mjs --repo <repo> --remote <remote>:<project>/code --apply` for `code/`, run the read-only `drive-code-sync.mjs --audit-workspace --strict` for workspace layout, and use `rclone copy` for `results/`/`data/`/`snapshots/` as primary; `gws` CLI fallback only when `rclone` or the remote is unavailable) before dispatch or rotation, since the Web AI never runs the sync itself. Keep the sync **single-flight via the machine-wide lock**: run one repo at a time sequentially with `--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8`, never let an empty/shrinking list prune the remote (`--prune-remote` is opt-in and preflight-guarded), and treat `403 userRateLimitExceeded` as Drive back-pressure rather than corruption. `overwatch.mjs wakeup` reports `INDEX.md` as STALE after `24h` by mtime or declared timestamp, flags `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE` for stale receipts, and keeps `DRIVE_CODE_MIDWAVE_LAG` as an advisory for clean receipts behind `HEAD`.
3. **Active Sessions topology:** `_handoff/HANDOFF.md` lists every active session, role, harness, and worktree under `Active Sessions & Harness Topology`; with T3 MCP, `t3_thread_list` plus `t3_worktree_list` (explicit `threadId`) and `git worktree list` show no duplicate writer or stale worktree claim; without T3, the non-T3 legacy `opencode-ctl.mjs active --repo <repo>` check (quarantined in [`docs/reference/cli/legacy-tools.md`](../../docs/reference/cli/legacy-tools.md)) shows no colliding duplicate for the current step (an empty result is `liveness=unknown`, never idle); no two writers share a working tree (use read-only companion lanes or isolated `git worktree` checkouts). Sync the five global `overwatch-*` role skills (`overwatch-orchestrator`, `overwatch-worker`, `overwatch-verifier`, `overwatch-cron-sweep`, `overwatch-drive-ship`) with `agent-overwatch skills sync --apply` and keep `duplicate-skill-dirs` clean.
4. **2-tool Remote MCP supervision budget:** declared tools match the standard 2-tool Remote MCP profile (`run_command`, `write_file`); `read_image` is disabled/unreliable and not expected, job quartet (`start_job`, `get_job_output`, `list_jobs`, `stop_job`), `read_file`, `notify_user`, `git_*`/GUI/browser/Obsidian/redundant OS tools disabled, and the turn spends at most `1` call - a single batched `run_command` that folds checks, git/log reads, and any harness launch (auto-promoted into a tracked background job with a `job_id` and log path); no standalone `get_system_info` probe, no immediate or back-to-back polling, and dispatch scratch files live in repo-local `.cache/`. Visual artifacts: local T3/coding agents inspect full-resolution images locally and archive bundles + `summary.md` to Drive `results/` (when project uses Drive); when the Web AI supervisor needs direct image inspection it MUST explicitly name and ask the operator which exact image filename(s)/Drive path(s) to paste into chat - never call disabled `read_image` and never base64-stream binaries over MCP stdout.
5. **Standing Skills and role skills:** every wakeup loads all five standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) before its first tool call, and the prompt comes from `overwatch.mjs prompt --kind web-schedule` rather than a hand-written wave prompt. A wakeup that skips a skill is a defect - restart it with the generated prompt. Prefer the semantic `supervisor-workflows` playbooks; the lean fallback cards remain the fallback, and the five global `overwatch-*` role skills stay synced with `agent-overwatch skills sync --apply` (`duplicate-skill-dirs` clean).
6. **Research cadence and mechanical cutoffs:** if the hardest blocker is `>= 90` minutes old (`researchStale`), the wakeup spends one bounded research action (web/primary docs/papers/forums/Context7) and records the cited finding. Rotation fires at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` active tokens, or `SESSION_COMPACTED`; ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` from frozen local telemetry when no session is active; the `25 min` stall watchdog governs every lane; cap parallel feature worktrees at <=3 disjoint domain/vertical slices with single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, and clean `.cache/briefs/` after use; resolve every `delegate_task`, `t3_thread_launch`, and `schedule_task` `modelSelection` via `node scripts/agent/overwatch.mjs models --tier <tier>` (including `cron`; local overrides in `.agent-harness.local.json`), prefer event-driven `delegate_task` over disconnected top-level `t3_thread_launch` plus sleep timers or `Start-Sleep`/`t3_thread_wait` polling loops. Lean Fast-Ship: routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim operator-words); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans (when project uses Drive/rclone) only on explicit milestone/release gates; skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups and merge on green compiled/targeted tests; run ONE task-first L3 milestone/release/UI pass (`edit: deny`, `high-reasoning tier`) blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing); verify content-anchored fresh artifacts (tracked-source mtime <= binary mtime via `git ls-files` excluding generated build manifests plus `.cache/build-stamp.json` input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA). Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`, root-bound, `projectId`-pinned, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never on Main Orchestrator, anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`, zero `Start-Sleep`/`t3_thread_wait` loops); no mid-wave rotation while child workers are running: drain active wave first, confirm successor running via `t3_thread_list` before settle; run scheduled Web supervision at `1x/hour` beside the Always-ON 15m Single T3-Side Supervisor; keep static rules first with volatile timestamps/counters out of prompt prefixes (KV-cache); emit delta-only output (`<= 12` lines when healthy), archive living docs via `node scripts/agent/overwatch.mjs archive`, when the project uses Drive/rclone, audit Drive read-only on milestone/release gates, and keep `DRIVE_CODE_MIDWAVE_LAG` advisory while resolving `DRIVE_CODE_STALE_HEAD`. `wakeup --json` `sessionHealth.rotationDue` and `requirementBlockAudit` are blocking preconditions, and any `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` marker keeps completion blocked.

**Overlay roster gate (only when `swarmEnabled`):** `swarm-plan.mjs` emits a roster for the current `--phase active|feature-complete|turn-end` and `--pressure none|elevated|severe`; concurrency follows independent demand (task lanes, feature-completion audits, end-of-turn verification/research bursts) and is throttled only by live machine pressure, provider rate limits, or an optional numeric operator cap - never a fixed lane count; every implementer has a unique worktree, a verifier lane gates merges, and every automated lane uses an OpenCode/API-backed provider. Antigravity is rejected from batch/swarm roles; fail closed with `SWARM_TOS_VIOLATION` rather than substituting silently.

## Payload, Compaction & Brief Caps

- **File-backed briefs:** put every detailed worker/verifier spec in gitignored `.cache/briefs/<lane>.md`; the launch carries only a `<= 500`-char `/goal` pointer. Generate with `overwatch.mjs prompt --kind <role> --brief-out .cache/briefs/<lane>.md` (writes the full brief and prints the pointer; optionally pass `--pointer`, which requires `--brief-out`) instead of pasting a long prompt wall.
- **Strict payload caps:** keep every `t3_thread_launch`, `t3_thread_send`, `delegate_task`, and `schedule_task` message `< 1,500` chars, and every `/goal` objective `< 4,000` chars (OpenCode rejects longer objectives at `itemCount: 4`). Emit at most `1-2` T3 MCP calls per planner step.
- **Verified failure modes:** Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails mid-stream with `400 INVALID_ARGUMENT` on args around `5,000-11,000` chars (~`2%`, versus `0/1,089` failures under `5,000` chars) and becomes ~`6%` sticky after auto-compaction on batched `t3-code` calls (`0/745` on never-compacted threads; upstream `pingdotgg/t3code#51506` and `#53720`).
- **Sticky post-compaction recovery:** rotate proactively before auto-compaction. Never bare-retry a failed batched `400` turn - advance state with exactly `1` single non-batched call (for example one `t3_thread_read`) or rotate cleanly into a fresh session, and record the incident in `_handoff/HANDOFF.md`.
- **Anti-Substitution Fidelity Gate:** a mock, stub, synthetic stand-in, trimmed or synthetic data, or degraded fallback is `PARTIAL`, never `DONE`, and remains blocked until the operator explicitly signs off. Name the exact substitution and its `file:line` in the wakeup report.
- **Zero-Silent-Block Gate:** every `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker from the requirement rows, `TODO.md`, or `_handoff/HANDOFF.md` must appear in `wakeup --json` `requirementBlockAudit` and in the completion report; hiding or deleting a marker to clear the gate is a hard `BLOCK`.
- **Anti-drift, proof & reply gates:** escalate the same `VIOLATION` across 2 consecutive turns (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED` at streak `>= 2`) to a bounded cleanup worker; quota-lock via `overwatch.mjs models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` keeping providers enabled; confirm successor `running` via `t3_thread_list` (`session-record --successor-running true`, `SUCCESSOR_NOT_RUNNING`) before stopping, settling, or archiving; on a broken build cancel queued runs and keep the next job pre-staged; when hosts/accelerators/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`/Compute Lease, linked required runtime capabilities, non-zero utilization when accelerator required, fail closed on `RUNTIME_CPU_FALLBACK`), never-blame-input raw inputs/artifacts/logs inspection, and cold-start launchability (real end-to-end startup and execution appropriate to the project type: CLI, library, service, UI, or app; fresh rendered UI/output when UI/visual output exists) before milestone/release sign-off; keep delta-only replies `<= 12-15` lines with `Always allow` Turn 1 and `<= 20`-line handoffs.
