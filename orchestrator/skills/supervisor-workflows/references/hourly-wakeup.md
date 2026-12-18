# Scheduled Wakeup (Operator-Gated)

Load the standing Skills and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules.

Emit all five fields non-empty by name:

- `QUEUE_CLEANUP`: follow sole-owner `t3-code-agent` `t3_queue` drain rules; keep `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, clear stale telemetry only after genuine drain evidence in `_handoff/HANDOFF.md`, cancel ONLY verified handled-callback/stale/duplicate entries (never blind-cancel live work).
- `DRIVE_RECEIPT`: verify raw `.md` `INDEX.md`, `docs/`, and `code/_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD`; treat `DRIVE_CODE_MIDWAVE_LAG` (clean `< 6h`) as advisory, escalating to `DRIVE_CODE_STALE_HEAD` (`>= 6h`) and `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`). Keep heavy Drive workspace scans for explicit milestone/release gates.
- `ORCHESTRATOR_GATE`: check single-plane telemetry, `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config (keep providers enabled, never guess models), frozen local telemetry suppression (ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` when no session is active), `SESSION_COMPACTED`, and Dedicated T3 Cron Supervisor (`everyMs: 1200000`, 20m cron OFF by default: opt-in unattended/overnight only, never auto-schedule) off the Main Orchestrator.
- `STALL_&_PARALLEL`: check worktree budget <=3 disjoint domain/vertical slices with single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, clean `.cache/briefs/`, explicit `modelSelection`, event-driven `delegate_task` (`parentThreadId` + callbacks vs polling loops and zero `Start-Sleep`/`t3_thread_wait` polling loops), `25 min` watchdog, and Anti-Substitution.
- `EXTERNAL_SEARCH`: spend one bounded cited search on a `>= 90` minute blocker (`researchStale`); use `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged; default healthy ticks to delta-only `<= 12-15` lines.

Lean Fast-Ship verification and safety:

- Routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md` check); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates.
- Skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests. Single task-first L3 milestone/release/UI pass blocks ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- Fresh-Artifact Check stays content-anchored: never walk gitignored paths and never stamp or rely on HEAD SHA alone; combine tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) with `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND the produced artifact SHA-256.
- No mid-wave rotation while child workers are running: drain active wave first, confirm successor running via `t3_thread_list` before settle (`SUCCESSOR_NOT_RUNNING`); keep cutoffs at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`. Escalate same `VIOLATION` across 2 consecutive turns (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; quota-lock one provider while keeping providers enabled.
- Verify target-host runtime proof (`runtimeProof.hosts` required runtime capability utilization when declared, fail closed on `RUNTIME_CPU_FALLBACK`), never-blame-input raw artifacts, cold-start launchability (real end-to-end startup/execution for the project type; fresh UI/output when UI exists), and Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before `bulk tier` fails over to `high-reasoning tier`); keep `Always allow` Turn 1 + `<= 20`-line handoffs and keep privacy leaks/personal paths out of tracked files.

Cadence and escalation:

- Run Web supervision at `1x/hour` while an opt-in 20m T3 Cron Supervisor is active instead of `4x` staggered slots every `15m`; rotate the Web session every 12-15 wakeups via `web-session-handoff` into a brand-new session.
- Pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` in a single-project chat even on short recovery messages; use `allProjects=true` only for an explicit fleet view.
- Keep static rules first at the top of prompts/templates and volatile timestamps/counters out of prompt prefixes (KV-cache prefix stability); spend at most one bounded steer per tick, pause for genuine human decisions, keep milestones open while Blocked/PARTIAL/STUB/DEFERRED gaps remain, and report `Verified against:` plus live evidence.
