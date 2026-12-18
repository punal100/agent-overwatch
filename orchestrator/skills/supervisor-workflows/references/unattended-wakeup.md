# Unattended Scheduled Wakeup

Load the standing Skills and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules.

Emit all five fields non-empty by name; keep healthy ticks delta-only `<= 12-15` lines:

- `QUEUE_CLEANUP`: follow sole-owner `t3-code-agent` `t3_queue` drain rules; keep `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, clear stale telemetry only after genuine drain evidence in `_handoff/HANDOFF.md`, cancel ONLY verified handled-callback/stale/duplicate entries (never blind-cancel live work).
- `DRIVE_RECEIPT`: verify raw `.md` `INDEX.md`, `docs/`, and `code/_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD`; treat `DRIVE_CODE_MIDWAVE_LAG` (clean `< 6h`) as advisory, escalating to `DRIVE_CODE_STALE_HEAD` (`>= 6h`) and `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`). Keep heavy Drive workspace scans for explicit milestone/release gates.
- `ORCHESTRATOR_GATE`: check rotation cutoffs plus `SESSION_COMPACTED`, frozen local telemetry suppression (ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` when no session is active), `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config (keep providers enabled, never guess models), and Dedicated T3 Cron Supervisor (`everyMs: 1200000`, 20m cron OFF by default: opt-in unattended/overnight only, never auto-schedule) off the Main Orchestrator.
- `STALL_&_PARALLEL`: check worktree budget <=3 disjoint domain/vertical slices with single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, clean `.cache/briefs/`, explicit `modelSelection`, event-driven `delegate_task` (`parentThreadId` + callbacks vs polling loops and zero `Start-Sleep`/`t3_thread_wait` polling loops), `25 min` watchdog, and Anti-Substitution.
- `EXTERNAL_SEARCH`: spend one bounded cited search on a `>= 90` minute blocker (`researchStale`); use `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged.

Lean Fast-Ship verification and safety:

- Routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md` check); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates.
- Skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests. Single task-first L3 milestone/release/UI pass blocks ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- Fresh-Artifact Check stays content-anchored: never walk gitignored paths and never stamp or rely on HEAD SHA alone; combine tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) with `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND the produced artifact SHA-256.
- No mid-wave rotation while child workers are running: drain active wave first, confirm successor running via `t3_thread_list` before settle (`SUCCESSOR_NOT_RUNNING`); keep cutoffs at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`; keep static rules first at the top of prompts/templates and volatile timestamps/counters out of prompt prefixes (KV-cache prefix stability).
- Keep `Always allow` Turn 1 + `<= 20`-line handoffs, keep privacy leaks/personal paths out of tracked files, and apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before `bulk tier` fails over to `high-reasoning tier`).

Autonomous decision rule:

- Research options, choose the safest reversible path, record rationale/alternatives/rollback in durable `docs/` and `_handoff/HANDOFF.md`, and keep AI prose out of `operator-words.md` (human-only verbatim precedence).
- Require an independent read-only T3 peer-review session (`edit: deny`) for autonomous decisions, keep the main session a Thin Coordinator, and mark mocked or synthetic proxies `PARTIAL` instead of `DONE`; treat Blocked/PARTIAL/STUB/DEFERRED markers as blocking done.
- Halt on hard safety boundaries: destructive/irreversible actions, force-push or release publication, secrets, billing, or remote push-setting changes.
- Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to `high-reasoning tier`.
- Run Web supervision at `1x/hour` while an opt-in 20m T3 Cron Supervisor is active; rotate every 12-15 wakeups via `web-session-handoff` into a brand-new session.
- Pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` in a single-project chat even on short recovery messages; use `allProjects=true` only for an explicit fleet view. Open with `Verified against:` and live evidence; confirm successor running via `t3_thread_list` before settle; escalate 2-turn `VIOLATION` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; verify target-host runtime proof + never-blame-input + cold-start launchability on release claims.
