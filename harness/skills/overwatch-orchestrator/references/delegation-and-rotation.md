# Delegation and Rotation Playbook

Load this reference when a tier must fail over, a queue callback is stale, a scope lock is needed, or a rotation cutoff fires. Keep the main orchestrator thread thin: resolve models with tools, delegate execution, and preserve evidence in the handoff.

## Scope Lock & Event-Driven Subagents

- **Hard single-project scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query inside a single-project chat, including short recovery messages (`"check again"`, `"they stopped"`). Use `allProjects=true` only when the operator explicitly requests a cross-project fleet view.
- **Event-driven `delegate_task`:** prefer in-thread `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) instead of disconnected top-level `t3_thread_launch` plus `sleep`/timer polling (`360s` timers). Keep one writer per worktree and follow `next` on wakeup instead of polling loops.
- **Zero-approval delegation:** omit `runtimeMode` on `delegate_task` and `t3_thread_launch` successors so children inherit full-access with no approval popups; use `role: "review"` + `interactionMode: "plan"` + prompt-level `edit: deny` for read-only verifiers instead of approval prompts; never pass `runtimeMode: "approval-required"` on delegated tasks (use full-access inheritance instead).

## Model Tiers & Provider-Blip Hysteresis

- Resolve every lane tier with `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` and keep the returned `modelSelection` exact. Local overrides live in gitignored `.agent-harness.local.json`.
- The fifth `cron` tier serves routine 20m sweeps from the repository root; reserve high-reasoning / `xhigh` for escalations, visual/UI audits, Diataxis audits, and milestone/release audits.
- Treat `orchestrator_capabilities` as a reachability check instead of using the catalog to choose or infer a provider or model when a tier lookup is available.
- On a transient provider error, capability mismatch, or timeout, confirm the resolved model is listed as reachable, then spend one clean retry on the same lane with the same `modelSelection`.
- Only if that clean retry fails, fail the lane over from `bulk tier` to the `high-reasoning tier` with an explicitly resolved `modelSelection`, and record the verified failure evidence.
- Fail over only the affected lane instead of the whole fleet after one blip, and keep OpenCode providers enabled while resolving tiers from untracked local configuration or T3 settings.
- Record only confirmed error text, timestamps, tier, and the observed retry result in `_handoff/HANDOFF.md`; emit `RESEARCH_NEEDED:` when an outage claim cannot be verified.

## Queue Hygiene Pointer

Follow the sole-owner `t3-code-agent` rules for `mode: "steer"` and `t3_queue` classification and drain: inspect message + `targetRunId`, cancel only verified handled-callback/stale/duplicate entries, promote live follow-ups, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` visible, and clear `session-record --queued-stale 0` only after a genuine drain.

## Rotation Checklist

- Confirm the trigger: runtime `>= 150 min (2.5h)`, items `>= 800`, runs `>= 30`, or early auto-compaction `SESSION_COMPACTED`.
- Stop dispatching new lanes and finish or safely interrupt the current atomic write.
- Commit the clean state and run the required `agent-harness` gates before handoff.
- Write a `<= 40`-line `_handoff/HANDOFF.md` pointer map containing objective, active session topology, verified state, pending follow-ups, and the next action.
- Resolve the successor tier with `node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json` and launch the successor with the returned `modelSelection` verbatim.
- Confirm the successor thread is `running` via `t3_thread_list` and record `session-record --successor-running true` before stopping, settling, or archiving the predecessor (no 0-active-session gap; `SUCCESSOR_NOT_RUNNING` warns).
- Drain stale `t3_queue` callbacks per the sole-owner `t3-code-agent` rules, promote live follow-ups, settle the predecessor, and record the new session telemetry with `session-record`.
- Record rotation evidence in the handoff and rotate immediately after `SESSION_COMPACTED` instead of continuing a compacted thread.
- On a repeated `VIOLATION` across 2 consecutive turns (for example `DRIVE_NON_MARKDOWN_DOC`, `CRON_ROTATION_DUE`, or stale `research/`), record `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED` at streak `>= 2`) and dispatch a bounded cleanup worker instead of re-reporting; on a broken GPU binary halt queued GPU runs immediately and keep the next GPU job pre-staged.
- Quota-lock cleanly to one provider via `node scripts/agent/overwatch.mjs models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` without stray defaults while keeping providers enabled.

## Evidence & Capability Hygiene

- Keep prompts pointer-based: details stay in `.cache/briefs/<lane>.md`, while launch and steer messages stay `< 1,500` chars.
- Keep delta-only supervision replies `<= 12-15` lines, use `Always allow` on Turn 1, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot; require target-host runtime proof (`runtimeProof.hosts`/Compute Lease, GPU/CUDA/TRT utilization, fail closed on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw artifact inspection, and cold-start launchability before milestone/release sign-off.
- Keep `_handoff/HANDOFF.md` compact and link to durable artifacts instead of pasting logs; keep raw `.md` `INDEX.md` + mandatory `docs/` current and verify with `drive-code-sync.mjs --audit-workspace`.
- Treat `DRIVE_CODE_MIDWAVE_LAG` as advisory when clean `< 6h`, escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`.
- Sync the five `overwatch-*` role skills with `agent-overwatch skills sync`, resolve `duplicate-skill-dirs` findings, and run `overwatch.mjs archive` before living docs bloat.
- Report only commands actually run, their exit codes, and artifact paths relative to the repository.
