# Wakeup Preconditions, Research Cadence & Rotation

Owned by `project-drive-sync`. Apply with the standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) loaded.

## Wakeup Preconditions

1. Read `operator-words.md`, `GOAL.md`, `TODO.md`, and `_handoff/HANDOFF.md` first; keep `operator-words.md` human-only verbatim with highest precedence and AI prose out of it.
2. Pass the Drive Freshness Gate: raw `.md` `INDEX.md` + mandatory `docs/` freshness (`24h` or declared timestamp, read-only workspace audit on milestone/release gates), live `code/` matching local `HEAD <sha>`, newest `results/` bundle complete, `snapshots/` populated after the latest milestone.
3. Verify `code/_DRIVE_SYNC_RECEIPT.json` `head` against `git rev-parse HEAD` and surface `DRIVE_CODE_MIDWAVE_LAG` (advisory when clean `< 6h`) / `DRIVE_CODE_STALE_HEAD` (`>= 6h`) / `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`) / `DRIVE_CODE_DIRTY_SYNC`.
4. Confirm the opt-in Dedicated T3 Cron Supervisor owns the schedule when enabled (`everyMs: 1200000`; 20m cron OFF by default: opt-in unattended/overnight only, never auto-schedule) with `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config (fifth `cron` tier; keep providers enabled, never guess models), and the Main Orchestrator never binds `bindToCurrentThread: true` + `freshSession: true`.
5. Spend at most one control-plane call per tick, keep healthy wakeups delta-only `<= 12-15` lines with `Always allow` Turn 1 + `<= 20`-line handoffs, then follow `next`; zero `Start-Sleep` / `t3_thread_wait` polling loops.

## Research Cadence

- While the hardest blocker is `>= 90` minutes old (`researchStale`), spend one bounded research action per wakeup on primary docs, papers, forums, or Context7 and record cited findings. Ignore false-positive `RESEARCH_STALE`/`SESSION_ROTATION_REQUIRED` from frozen local telemetry when no session is active (`sessionActive: false`).
- Worker slices return `RESEARCH_EVIDENCE` or an explicit `RESEARCH_NEEDED:` block; runtime/compute changes include before/after performance measurements. If research tools are unavailable, never fabricate a source; emit `RESEARCH_NEEDED` questions for the orchestrator side.

## Mechanical Rotation

- Cutoffs: `>= 150` minutes, `>= 800` items, `>= 30` supervisor runs, `~200K` tokens, or early `SESSION_COMPACTED`, whichever hits first.
- Rotate only after the Drive Freshness Gate passes and the current atomic write is committed cleanly.
- Write a `<= 40`-line `_handoff/HANDOFF.md` with `HEAD`, landed commits, open metrics, exact next task, verification commands, cron thread id, schedule id, and `Active Sessions & Harness Topology`; clean `.cache/briefs/` after use.
- **No mid-wave rotation while child workers are running:** drain active wave first; then `t3_thread_launch` the successor with explicit `modelSelection`, confirm it is `running` via `t3_thread_list` before stopping/settling/archiving the predecessor (`SUCCESSOR_NOT_RUNNING`; no 0-active-session gap), draining `t3_queue` first.
- Record the successor id before dispatching new work; the cron rediscovers it through `t3_thread_list` on the next tick. Escalate a repeated `VIOLATION` across 2 consecutive turns (for example `DRIVE_NON_MARKDOWN_DOC`, stale `research/`) with `VIOLATION_ESCALATION_REQUIRED` to a bounded cleanup worker instead of re-reporting; quota-lock one provider while keeping providers enabled.
- **Lean Fast-Ship gate placement:** routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim operator-words); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans only on explicit milestone/release gates. Skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests and run ONE task-first L3 milestone/release/UI pass blocking ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- Keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, raw `.md` `INDEX.md` as `<=1-page pointer map` docs with history under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`; keep static rules first at the top of prompts/templates and volatile timestamps/counters out of prompt prefixes (KV-cache prefix stability).

## Steering, Scope & Queue Pointer

- Follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` classification/drain, including `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` and clearing stale telemetry only after genuine drain evidence in `_handoff/HANDOFF.md` (never blind-cancel live/unhandled callbacks).
- **Hard single-project scope lock:** pin explicit `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` and every launch/query in a single-project chat, including short recovery messages (`"check again"`, `"they stopped"`); use `allProjects=true` only for an explicit cross-project fleet view.
- **Event-driven delegation:** prefer in-thread `delegate_task` with linked `parentThreadId` and completion callbacks (`notifyOnCompletion: true`) instead of disconnected `t3_thread_launch` plus sleep/timer polling (`360s` timers); keep one writer per worktree and cap parallel feature worktrees at <=3 disjoint domain/vertical slices (never file-level micro-splits) with single-owner hotspot config files (`package.json`, `CMakeLists.txt`, schemas), dependency-ordered sequential merges, and separate frontend/backend remote build locks.
- Keep duplicate skill directories at zero, archive completed living-doc sections before bloat, and recommend `1x/hour` Web cadence while an opt-in 20m T3 Cron Supervisor is active instead of `4x` staggered slots every `15m`.

## Gates

- **Payload & compaction caps:** keep launch/steer/delegate/schedule messages `< 1,500` chars, stage detailed specs in `.cache/briefs/<lane>.md` with a `<= 500`-char `/goal` pointer, emit at most `1-2` T3 MCP calls per planner step, rotate before auto-compaction instead of bare-retrying a batched `400` turn (`#51506`/`#53720`; Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails with `400 INVALID_ARGUMENT` on `5,000-11,000`-char args); keep `/goal` objectives `< 4,000` chars.
- **Fidelity and blocker gates:** independent read-only verifiers (`edit: deny`) apply Anti-Substitution (lower-fidelity proxy is `PARTIAL`, never `DONE`) and Zero-Silent-Block (any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker blocks completion).
- **Project gates:** verification commands, audit, and doctor checks must pass before milestone/release sign-off; keep the routine inner loop <5s and heavy audit/doctor/Diataxis/Drive workspace scans only on explicit milestone/release gates; keep privacy leaks/personal paths out of tracked files.
- **Milestone/release verification:** one independent read-only task-first L3 pass (`edit: deny`) applies Omission Audit, Wiring & Default-Path Check, content-anchored Fresh-Artifact Check (tracked-source mtime <= binary mtime via `git ls-files` excluding generated build manifests plus `.cache/build-stamp.json` input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA), Anti-Substitution, Zero-Silent-Block, Target-Host Runtime Proof (`runtimeProof.hosts`, GPU/CUDA/TRT + non-zero utilization, fail closed on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw artifact inspection, and Cold-Start Launchability (bootstrap + live server + fresh rendered UI/output artifacts uploaded before sign-off; never just green unit tests).
- `<=3` disjoint worktrees with single-owner hotspot config files (`package.json`, `CMakeLists.txt`, schemas) and `<= 1` writer each, dependency-ordered sequential merges, separate frontend/backend remote build locks, `25 min` stall watchdog, explicit `modelSelection` on every launch, and Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before any `bulk tier` to `high-reasoning tier` failover), keeping providers enabled and never guessing models.
