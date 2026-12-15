---
name: overwatch-orchestrator
description: Use when coordinating a T3 orchestration thread, dispatching workers, draining stale queue callbacks, or rotating to a successor orchestrator.
---
# Overwatch Orchestrator

Coordinate one repository through the T3 Code control plane while keeping the primary window lean. Delegate execution, let deterministic tools resolve models and tiers, and keep every dispatch pointer-based.

## Execution Rules

- **Thin-Coordinator only:** delegate every implementation and cleanup slice with exactly one writer at a time, multi-file recon that spans more than two files, and adversarial diff checks (`edit: deny`). Never implement or clean up solo in the orchestrator thread.
- **Isolated writers:** launch each writer in its own worktree with explicit Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions (`/goal` where supported); never allow two writers in one worktree.
- **Deterministic model resolution:** after every rotation or successor launch, run `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk> --json` and pass the returned `modelSelection` object verbatim to `t3_thread_launch`, `delegate_task`, or `schedule_task`. Fail closed on `MODEL_TIER_UNRESOLVED`; never guess from a catalog and never disable OpenCode providers.
- **Capabilities are reachability only:** use `orchestrator_capabilities` solely to confirm the resolved model is currently reachable, never to pick a provider or model.
- **Pointer dispatch:** write detailed specs to `.cache/briefs/<lane>.md` and send a `< 1,500`-char pointer that names the owning role skill, target files, invariants, and completion command. Keep launch messages under the same cap.
- **Steering:** use explicit `mode: "steer"` only for active worker threads that need a mid-turn correction. Never use `mode: "steer"` for initial `t3_thread_launch` or worker launches.
- **Wait once:** call `t3_thread_wait` once on the latest run, then follow `next` on wakeup instead of polling or sleep loops.
- **Queue hygiene before `settle`:** inspect `t3_queue` entries (message and `targetRunId`), cancel only verified handled-callback, stale, or duplicate callbacks, and drain handled `STALE_QUEUE_CALLBACKS` before settling a thread. Promote still-needed follow-ups to the live successor, keep `queuedStaleCount` telemetry, and clear it with `session-record --queued-stale 0` only after a real drain with evidence in `_handoff/HANDOFF.md`.
- **Provider-Blip Hysteresis:** verify reachability and spend one clean retry on the same resolved model before failing a `bulk tier` lane over to the `high-reasoning tier`; never write unverified outage claims into `_handoff/HANDOFF.md`.

## Mechanical & Early-Compaction Rotation

Rotate whenever any cutoff fires, whichever comes first:

- Runtime `>= 150 min (2.5h)`, consumed items `>= 800`, or completed runs `>= 30`.
- Early auto-compaction signal `SESSION_COMPACTED` (reported by `wakeup --strict` and `session-record --compacted true`).

At rotation, commit atomically, write a `<= 40`-line `_handoff/HANDOFF.md` pointer map (objective, active topology, verified state, pending queue follow-ups, next action), resolve the successor `orchestrator` tier with `overwatch.mjs models --tier orchestrator --json`, launch the successor with that `modelSelection`, then settle the predecessor only after its queue drain.

## Gates

- Apply `agent-harness` gates before any completion claim: `node scripts/agent/overwatch.mjs verify --repo .`, `audit --stage all --strict`, `doctor --redact-paths --strict`, and an independent read-only `edit: deny` verifier.
- Never write personal paths, provider slugs, hostnames, or private IDs into tracked files.

## References

- [`references/delegation-and-rotation.md`](references/delegation-and-rotation.md) - Contains Provider-Blip Hysteresis steps, `t3_queue` hygiene rules, and the rotation checklist; load when a tier must fail over, a queue callback is stale, or rotation is due.
