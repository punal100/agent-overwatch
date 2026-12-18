---
name: overwatch-orchestrator
description: Use when coordinating a T3 orchestration thread, dispatching workers, draining stale queue callbacks, or rotating to a successor orchestrator.
---
# Overwatch Orchestrator

Coordinate one repository through the T3 Code control plane while keeping the primary window lean. Delegate execution, let deterministic tools resolve models and tiers, and keep every dispatch pointer-based.

## Execution Rules

- **Hard single-project scope lock:** pass explicit `projectId` to `t3_thread_list(projectId=..., includeSubagents=true)` and every launch/query in a single-project chat, including short recovery messages (`"check again"`, `"they stopped"`). Use `allProjects=true` only when the operator explicitly requests a cross-project fleet view.
- **Thin-Coordinator only:** delegate every implementation and cleanup slice with exactly one writer at a time, multi-file recon that spans more than two files, and adversarial diff checks (`edit: deny`). Keep the orchestrator thread coordination-only.
- **Isolated writers:** launch each writer in its own worktree with explicit Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions (`/goal` where supported); keep one writer per worktree.
- **Event-driven `delegate_task`:** prefer in-thread `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) instead of disconnected top-level `t3_thread_launch` plus `sleep`/timer polling (`360s` timers). Use `t3_thread_wait` once on the latest run, then follow `next` on wakeup instead of polling loops.
- **Zero-approval delegation:** omit `runtimeMode` on `delegate_task` and `t3_thread_launch` successors so children inherit full-access with no approval popups; use `role: "review"` + `interactionMode: "plan"` + prompt-level `edit: deny` for read-only verifiers instead of approval prompts; never pass `runtimeMode: "approval-required"` on delegated tasks (use full-access inheritance instead).
- **Deterministic model resolution:** after every rotation or successor launch, run `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` and pass the returned `modelSelection` object verbatim to `t3_thread_launch`, `delegate_task`, or `schedule_task`. Local overrides live in gitignored `.agent-harness.local.json`; fail closed on `MODEL_TIER_UNRESOLVED`, prefer tool resolution over catalog guessing, and keep OpenCode providers enabled.
- **Capabilities are reachability only:** use `orchestrator_capabilities` solely to confirm the resolved model is currently reachable instead of picking a provider or model.
- **Steering and queue hygiene:** follow the sole-owner [t3-code-agent](../../../orchestrator/skills/t3-code-agent/SKILL.md) rules for `mode: "steer"` and safe `t3_queue` drain, classifying handled-callback/stale/duplicate callbacks before `settle`.
- **Pointer dispatch:** write detailed specs to `.cache/briefs/<lane>.md` and send a `< 1,500`-char pointer that names the owning role skill, target files, invariants, and completion command. Keep launch messages under the same cap.
- **Provider-Blip Hysteresis:** verify reachability and spend one clean retry on the same resolved model before failing a `bulk tier` lane over to the `high-reasoning tier`; record verified failure evidence in `_handoff/HANDOFF.md` instead of unverified outage claims.
- **Capability parity:** keep the five global `overwatch-*` role skills synced via `agent-overwatch skills sync`, resolve `duplicate-skill-dirs` findings, check raw `.md` `INDEX.md` + mandatory `docs/` freshness via `drive-code-sync.mjs --audit-workspace`, and run `overwatch.mjs archive` before living docs bloat.

## Mechanical & Early-Compaction Rotation

Rotate whenever any cutoff fires, whichever comes first: runtime `>= 150 min (2.5h)`, consumed items `>= 800`, completed runs `>= 30`, or early auto-compaction `SESSION_COMPACTED` (from `wakeup --strict` and `session-record --compacted true`).

At rotation, commit atomically, write a `<= 40`-line `_handoff/HANDOFF.md` pointer map (objective, active topology, verified state, pending queue follow-ups, next action), resolve the successor `orchestrator` tier with `overwatch.mjs models --tier orchestrator --json`, launch the successor with that `modelSelection`, then settle the predecessor only after its queue drain. Keep healthy wakeups delta-only (`<= 12` lines) and run Web supervision at `1x/hour` while a 20m T3 Cron Supervisor is active.

## Gates

- Apply `agent-harness` gates before any completion claim: `node scripts/agent/overwatch.mjs verify --repo .`, `audit --stage all --strict`, `doctor --redact-paths --strict`, and an independent read-only `edit: deny` verifier.
- Keep personal paths, provider slugs, hostnames, and private IDs out of tracked files; use generic placeholders instead.

## References

- [`references/delegation-and-rotation.md`](references/delegation-and-rotation.md) - Contains Provider-Blip Hysteresis steps, event-driven subagent and scope-lock details, rotation checklist, and Drive queue summary; load when a tier must fail over, a queue callback is stale, or rotation is due.
