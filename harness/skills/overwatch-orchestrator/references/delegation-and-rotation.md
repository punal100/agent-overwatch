# Delegation and Rotation Playbook

Load this reference when a tier must fail over, a queue callback is stale, a scope lock is needed, or a rotation cutoff fires. Keep the main orchestrator thread thin: resolve models with tools, delegate execution, and preserve evidence in the handoff.

## Scope Lock & Event-Driven Subagents

- **Hard single-project scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query inside a single-project chat, including short recovery messages (`"check again"`, `"they stopped"`). Use `allProjects=true` only when the operator explicitly requests a cross-project fleet view.
- **Event-driven `delegate_task`:** prefer in-thread `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) instead of disconnected top-level `t3_thread_launch` plus `sleep`/timer polling (`360s` timers). Keep one writer per worktree and follow `next` on wakeup instead of polling loops; zero `Start-Sleep`/`t3_thread_wait` polling loops.
- **Zero-approval delegation:** omit `runtimeMode` on `delegate_task` and `t3_thread_launch` successors so children inherit full-access with no approval popups; for read-only verifiers omit `role` (or use `role: "general"`, never a non-general role because it prepends `Act as ...` and breaks column-0 `/goal`), set `interactionMode: "plan"`, and put `edit: deny` plus read-only role rules inside the `/goal` prompt; never pass `runtimeMode: "approval-required"` on delegated tasks.

## Model Tiers & Provider-Blip Hysteresis

- Resolve every lane tier with `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` and keep the returned `modelSelection` exact. Local overrides live in gitignored `.agent-harness.local.json`; never commit model slugs, and fail closed on `MODEL_TIER_UNRESOLVED` or `MODEL_TIER_MISMATCH` from `models --verify`.
- The fifth `cron` tier optionally resolves the Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`) from the repository root; flexible model lock supports 100% bulk tier on supervisor+orchestrator+workers OR high-reasoning tier ONLY on the single supervisor with 100% bulk coding orchestrators/workers; reserve high-reasoning / `xhigh` for escalations, UI/visual reviews, and milestone/release audits when not supervisor-only.
- Treat `orchestrator_capabilities` as a reachability check instead of using the catalog to choose or infer a provider or model when a tier lookup is available.
- On a transient provider error, capability mismatch, or timeout, confirm the resolved model is listed as reachable, then spend one clean retry on the same lane with the same `modelSelection`.
- Only if that clean retry fails, fail the lane over from `bulk tier` to the `high-reasoning tier` with an explicitly resolved `modelSelection`, and record the verified failure evidence.
- Fail over only the affected lane instead of the whole fleet after one blip, and keep providers enabled while resolving tiers from untracked local configuration or T3 settings.
- Record only confirmed error text, timestamps, tier, and the observed retry result in `_handoff/HANDOFF.md`; emit `RESEARCH_NEEDED:` when an outage claim cannot be verified.

## Queue Hygiene Pointer

Follow the sole-owner `t3-code-agent` rules for `mode: "steer"` and `t3_queue` classification and drain: inspect message + `targetRunId`, cancel only verified handled-callback/stale/duplicate entries, promote live follow-ups, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` visible, and clear `session-record --queued-stale 0` only after a genuine drain.

## Worktree Budget & Sequential Integration

- Cap parallel feature worktrees at `<=3` disjoint vertical slices; avoid file-level micro-splits that force glue lanes and add integration overhead.
- Assign single-owner hotspot config files (`package.json`, build configs, schemas, lockfiles) to one slice so merges stay conflict-free.
- Merge dependency-ordered and sequentially: foundation slice first, then rebase and verify dependent slices against the updated base.
- When separate frontend/backend or multiple remote build queues exist, keep their remote build locks separate so parallel builds never contend on one remote lock.
- Clean `.cache/briefs/` after each wave completes or is archived.

## Rotation, Supervisor & Anti-Polling Checklist

- Confirm the trigger only for active sessions: runtime `>= 150` min (2.5h), items `>= 800`, runs `>= 30`, or early auto-compaction `SESSION_COMPACTED`.
- While child workers are running, finish or drain the active wave first; never rotate mid-wave or launch a competing successor while children still hold worktrees.
- Resolve the successor tier with `node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json` and launch the successor with the returned `modelSelection` verbatim.
- Confirm the successor thread is `running` via `t3_thread_list` and record `session-record --successor-running true` before stopping, settling, or archiving the predecessor (no 0-active-session gap; `SUCCESSOR_NOT_RUNNING` warns).
- Drain stale `t3_queue` callbacks per the sole-owner `t3-code-agent` rules, promote live follow-ups, settle the predecessor, and record the new session telemetry with `session-record`.
- Keep the Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`, root-bound `workspaceStrategy: { type: "root" }`, projectId-pinned, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`, zero-sleep, doubt every PASS) on its own thread with `bindToCurrentThread: true` + `freshSession: true` supervisor-only; never bind `freshSession: true` to the Main Orchestrator.
- Record rotation evidence in the handoff and rotate immediately after `SESSION_COMPACTED` instead of continuing a compacted thread.
- On a repeated `VIOLATION` across 2 consecutive turns, record `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED` at streak `>= 2`) and dispatch a bounded cleanup worker instead of re-reporting.
- Quota-lock cleanly to one provider via `node scripts/agent/overwatch.mjs models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` without stray defaults while keeping providers enabled.

## Evidence & Capability Hygiene

- Keep prompts pointer-based: details stay in `.cache/briefs/<lane>.md`, while launch and steer messages stay `< 1,500` chars; clean `.cache/briefs/` after use.
- Keep delta-only supervision replies `<= 12-15` lines, use `Always allow` on Turn 1, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot; `<= 40`-line `_handoff/HANDOFF.md`.
- Inner-loop checks stay `< 5s`: `git diff --check`, privacy scan, targeted tests for touched modules, verbatim `operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only at explicit milestone/release; milestone/release also verifies target-host runtime proof (`runtimeProof.hosts`/Compute Lease, required runtime capability utilization when declared, fail closed on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw artifacts, and cold-start launchability (real end-to-end startup/execution for the project type; fresh UI/output when UI exists).
- Keep `_handoff/HANDOFF.md` compact and link to durable artifacts instead of pasting logs; when project uses Drive/rclone, verify raw `.md` `INDEX.md` + mandatory `docs/` only at milestone/release.
- When project uses Drive/rclone, treat `DRIVE_CODE_MIDWAVE_LAG` as advisory when clean `< 6h`, escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`.
- Sync the five `overwatch-*` role skills with `agent-overwatch skills sync`, resolve `duplicate-skill-dirs` findings, and run `overwatch.mjs archive` before living docs bloat.
- Report only commands actually run, their exit codes, and artifact paths relative to the repository.

## Column-0 /goal and HTTP 530/1033 Recovery
- EVERY spawned session (t3_thread_launch, delegate_task, rotations, 15m supervisors) starts column-0 `/goal ` (zero attachments/leading whitespace/BOM; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit role or pass role: "general" (non-general prepends `Act as ...` and breaks ^/goal), role rules inside /goal, `interactionMode: "plan"` for read-only; spawn without column-0 /goal = VIOLATION.
- After PC reboot/sleep, Cloudflare/T3 Connect relay may return HTTP 530 (Error 1033) while coming up or stay stuck even when local T3 is healthy: wait 30-60s, retry once; if local T3 is up while remote stays 530, restart only the cloudflared tunnel helper.
