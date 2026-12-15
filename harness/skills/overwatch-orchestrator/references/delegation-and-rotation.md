# Delegation and Rotation Playbook

Load this reference when a tier must fail over, a queue callback is stale, or a rotation cutoff fires. Keep the main orchestrator thread thin: resolve models with tools, delegate execution, and preserve evidence in the handoff.

## Provider-Blip Hysteresis

- Treat `orchestrator_capabilities` as a reachability check only. Never use the catalog to choose or infer a provider or model when a tier lookup is available.
- Resolve the lane tier with `node scripts/agent/overwatch.mjs models --repo . --tier <tier> --json` and keep the returned `modelSelection` exact.
- On a transient provider error, capability mismatch, or timeout, confirm the resolved model is listed as reachable, then spend one clean retry on the same lane with the same `modelSelection`.
- Only if that clean retry fails, fail the lane over from `bulk tier` to the `high-reasoning tier` with an explicitly resolved `modelSelection`, and record the verified failure evidence.
- Never fail over the whole fleet after one blip. Never disable OpenCode providers; resolve tiers from untracked local configuration or T3 settings instead.
- Never write unverified outage claims into `_handoff/HANDOFF.md`. Record only confirmed error text, timestamps, tier, and the observed retry result.

## `t3_queue` Hygiene

- Before `settle`, archiving, or rotating any thread, read every queued entry with `t3_queue`, including its message and `targetRunId`.
- Classify each entry as handled-callback, stale, or duplicate when its target run is already settled or completed, or the callback was already processed. Classify it as live or unhandled when work is still pending or mid-flight.
- Cancel only verified handled-callback, stale, or duplicate entries. Never blind-cancel the whole queue and never cancel live or unhandled work.
- Promote or forward still-needed follow-ups to the live successor or active run before settling the old thread. Never settle a thread while stale callbacks remain queued to it.
- Keep `STALE_QUEUE_CALLBACKS` and `queuedStaleCount` telemetry visible in the wakeup report.
- Clear the count with `node scripts/agent/overwatch.mjs session-record --repo . --queued-stale 0` only after a genuine drain, and record what was cancelled versus promoted in `_handoff/HANDOFF.md`.

## Rotation Checklist

- Confirm the trigger: runtime `>= 150 min (2.5h)`, items `>= 800`, runs `>= 30`, or early auto-compaction `SESSION_COMPACTED`.
- Stop dispatching new lanes and finish or safely interrupt the current atomic write.
- Commit the clean state and run the required `agent-harness` gates before handoff.
- Write a `<= 40`-line `_handoff/HANDOFF.md` pointer map containing objective, active session topology, verified state, pending follow-ups, and the next action.
- Resolve the successor tier with `node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json` and launch the successor with the returned `modelSelection` verbatim.
- Drain stale `t3_queue` callbacks, promote live follow-ups, settle the predecessor, and record the new session telemetry with `session-record`.
- Record rotation evidence in the handoff and never continue a compacted thread or wait for a later cutoff after `SESSION_COMPACTED`.

## Evidence Hygiene

- Keep prompts pointer-based: details stay in `.cache/briefs/<lane>.md`, while launch and steer messages stay `< 1,500` chars.
- Keep `_handoff/HANDOFF.md` compact and link to durable artifacts instead of pasting logs.
- Report only commands actually run, their exit codes, and artifact paths relative to the repository.
