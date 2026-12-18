# Antigravity Thin-Coordinator `/goal` Bootstrap Template

Use `[/goal](slashCommand;goal) <Instructions>` (not plain `/goal <Instructions>`) when handing off or spawning a successor session via `CreateConversation` so Antigravity registers `/goal` as an active slash command instead of literal text. Always invoke `.agents/antigravity-self-rotate.ps1` (or `.sh`) rather than raw `CreateConversation` calls: both helpers auto-normalize a leading `/goal` **and** auto-prepend `[/goal](slashCommand;goal) ` when omitted (pass `-NoGoal` / `--no-goal` only when intentionally opting out).

```text
[/goal](slashCommand;goal) Complete the active milestone in `docs/progress/GOAL.md` and `docs/progress/TODO.md` (using `_handoff/HANDOFF.md` for orientation only - always reload authoritative rules verbatim from `AGENTS.md` and `docs/reference/requirements/operator-words.md`).

Hard Constraints:
1. Thin-Coordinator mode: keep this main conversation lean. Use `scripts/agent/*.mjs` helpers for lookups, and delegate all multi-file scouting (>2 files), code edits, noisy build/test loops, and adversarial diff checks to `invoke_subagent` (2-4 parallel read-only scouts/verifiers; strictly 1 writer subagent at a time).
2. Inside T3 Code use native `t3_thread_send`/`t3_thread_read` and schedules; never arm `inbox-watchdog.mjs --wait` in a T3 thread. For non-T3 legacy inbox wakeup playbooks only, see [`docs/reference/cli/legacy-tools.md`](../../../docs/reference/cli/legacy-tools.md) (LEGACY - Non-T3 Only; banned inside T3 Code).
3. Redirect heavy TEMP/TMP/build caches to `.cache/` on the project data drive and keep OS drive free space >= 25 GiB.
4. Failure discipline: after 2 identical failures or a conflicting/missing requirement, stop blind retries, isolate the root cause from raw logs/docs via a read-only scout subagent, and never weaken thresholds or edit frozen files to force a pass.
5. Anti-context-rot self-rotation: when your focused milestone batch finishes, runtime reaches >= 150 min (2.5h), or active context approaches ~200K tokens (before ~500K compaction), commit cleanly, write `_handoff/HANDOFF.md` directly from raw git/test output, cancel your background watchdog/timers, and invoke `.agents/antigravity-self-rotate.ps1` (or `.sh`) with explicit `projectId`, high-reasoning `model`, and a prompt starting with `[/goal](slashCommand;goal) ` to spawn your successor session.
6. Proof & anti-drift: verify target-host runtime proof (`runtimeProof.hosts`/Compute Lease, GPU/CUDA/TRT utilization, fail closed on silent CPU fallback), never blame footage/datasets/hardware before raw metadata/artifact inspection, and prove cold-start launchability (bootstrap, live server, fresh rendered UI/output uploaded) before sign-off; confirm successor `running` via `t3_thread_list` (`session-record --successor-running true`, `SUCCESSOR_NOT_RUNNING`) before settle, escalate 2-turn `VIOLATION` (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker, and keep `<= 12-15`-line replies with `Always allow` Turn 1 and `<= 20`-line handoffs.

Completion Conditions (Name the Evidence):
Never mark `/goal` completed merely because a single sub-step enters `review` or `_handoff/inbox/` is temporarily empty. Only finish once every required verification command (`audit-guard.mjs`, tests, and milestone gates) has been independently run with exact observed exit codes and metrics reported, or once you have handed off cleanly to a rotated successor session.
```
