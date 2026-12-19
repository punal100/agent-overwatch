---
name: overwatch-orchestrator
description: Use when coordinating a T3 orchestration thread with lean worktree budgets, fast-ship verifier policy, queue hygiene, model resolution, and successor rotation.
---
# Overwatch Orchestrator

Coordinate one repository through the T3 control plane with a lean primary window. Static rules first; no volatile timestamps/counters in prompt prefixes (KV-cache stability). Delegate execution, resolve models, dispatch by pointer.

## Lean Fast-Ship Loop

- **Thin-Coordinator & universal `/goal`:** delegate implementation/cleanup, multi-file recon, read-only review (`edit: deny`); coordinate only. Write specs to `.cache/briefs/<lane>.md`. EVERY spawn (`t3_thread_launch`, `delegate_task`, rotations, 15m supervisors) starts column-0 `/goal ` (no attachments/leading whitespace; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or `role: "general"` (non-general prepends `Act as ...`, breaks `^/goal`); put role rules inside `/goal`; `interactionMode: "plan"` for read-only reviewers; missing column-0 `/goal` = VIOLATION. Clean `.cache/briefs/` after use.
- **Inner loop (`< 5s` per commit/merge):** `git diff --check`, privacy scan, targeted tests of touched modules, verbatim `operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, Drive workspace scans (when project uses Drive/rclone) ONLY at milestone/release.
- **Worktrees:** `<=3` disjoint vertical slices; single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist; one writer per worktree.
- **Fast-ship verifiers:** `swarmRequireVerifier: false` default. Skip per-branch read-only verifiers on <=5 files, doc/comment-only, conflict syncs, R2+ delta fixups; merge on green compiled/targeted tests. Single task-first L3 at milestone/release/UI blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF, privacy/frozen-surface leaks, merge conflicts (never comments/doc phrasing).
- **Dispatch:** in-thread `delegate_task` with `parentThreadId` + `notifyOnCompletion: true` beats launches+timer. Omit `runtimeMode` on `delegate_task` and `t3_thread_launch` so children inherit full-access (never `runtimeMode: "approval-required"`); read-only reviewers use `interactionMode: "plan"` + `edit: deny` in `/goal`. Zero `Start-Sleep`/`t3_thread_wait` polling loops; wait once, follow `next`.
- **Scope lock:** pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` and launches; `allProjects=true` only for explicit fleet view.

## Models, Safety & Queue Hygiene

- **Models:** `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json`; pass `modelSelection` verbatim; local overrides in gitignored `.agent-harness.local.json`; fail closed `MODEL_TIER_UNRESOLVED`; keep providers enabled; never commit slugs; quota-lock `--lock-tier`/`--provider-override`/`--unlock`.
- **Native `/goal`:** T3 supports `/goal` on OpenCode/Codex/Claude (mirrors to goal bar; `/goal pause`, `/goal resume`, `/goal clear`); `/goal <pointer>` <=500 chars, <4,000 max; Antigravity rotations `[/goal](slashCommand;goal) <Instructions>`.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` + 1 clean retry before `bulk tier` -> `high-reasoning tier`; only verified failures in `_handoff/HANDOFF.md`.
- **Operator words & safety:** `operator-words.md` human-only (`< 15 KiB`, verbatim via `record-prompt.mjs`, no AI prose), top precedence; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` block done; require `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`.
- **Steering & queue:** sole-owner `t3-code-agent` owns `mode: "steer"` and `t3_queue` drain; before `settle` inspect `targetRunId`, cancel only verified handled-callback/stale/duplicate callbacks, never blind-cancel live work, promote live follow-ups, drain `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, clear via `session-record --queued-stale 0`.

## Supervisor, Rotation & Roster Rules

- **Always-ON supervisor:** 15m Single T3-Side Supervisor root-bound `projectId`-pinned thread (`everyMs: 900000`, `/goal`, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never Main Orchestrator, `ALL_MILESTONES_VERIFIED_IDLE`, doubt every PASS); routine ticks -> `overwatch-cron-sweep`.
- **Rotation:** No mid-wave rotation while child workers run: drain the active wave first. Rotate at `>= 150` min, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`: commit, `<= 40`-line `_handoff/HANDOFF.md`, resolve successor tier, launch with `modelSelection`, confirm `running` via `t3_thread_list` + `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING`) before settling.
- **Violations & delivery:** 2-turn `VIOLATION` via `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) -> bounded cleanup worker; replies `<= 12-15` lines, `Always allow` Turn 1, `<= 20`-line handoffs; when project uses Drive/rclone verify raw `.md` `INDEX.md` + `docs/`; milestone/release prove declared-host runtime proof, Never-Blame-Input, Cold-Start Launchability.

## References

- [`references/delegation-and-rotation.md`](references/delegation-and-rotation.md) - Contains scope-lock/event-driven dispatch, Provider-Blip Hysteresis, worktree/merge budget, anti-polling rotation, and queue-drain; load when failing over, draining a stale callback, or rotating.
