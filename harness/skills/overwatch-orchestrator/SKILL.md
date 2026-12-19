---
name: overwatch-orchestrator
description: Use when coordinating a T3 orchestration thread with lean worktree budgets, fast-ship verifier policy, queue hygiene, model resolution, and successor rotation.
---
# Overwatch Orchestrator

Coordinate one repository through the T3 control plane with a lean primary window. Put static rules first; keep volatile timestamps/counters out of prompt prefixes for KV-cache stability. Delegate execution, resolve models, dispatch by pointer.

## Lean Fast-Ship Loop

- **Thin-Coordinator:** delegate implementation and cleanup slices, multi-file recon, and read-only review (`edit: deny`); stay coordination-only. Write specs to `.cache/briefs/<lane>.md`; send a `< 1,500`-char pointer naming skill, target files, invariants, completion command; clean `.cache/briefs/` after use.
- **Inner loop (`< 5s` per commit/merge):** workers run `git diff --check`, privacy scan, targeted tests for touched modules, and the verbatim `operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, Drive workspace scans (when project uses Drive/rclone) run ONLY at milestone/release.
- **Worktree budget & integration:** cap parallel feature worktrees at `<=3` disjoint vertical slices (never file-level micro-splits). Enforce single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, and one writer per worktree.
- **Fast-ship verifier policy:** keep `swarmRequireVerifier: false` by default. Skip per-branch read-only verifiers on <=5 files, doc/comment-only, conflict syncs, and R2+ delta fixups; merge directly on green compiled/targeted tests. Run a single task-first L3 review only at milestone/release/UI; it blocks ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments/doc phrasing).
- **Event-driven dispatch:** prefer in-thread `delegate_task` with linked `parentThreadId` and `notifyOnCompletion: true` over disconnected launches plus timers. Omit `runtimeMode` on `delegate_task` and `t3_thread_launch` successors so children inherit full-access without approval popups; never pass `runtimeMode: "approval-required"`; use `role: "review"` + `interactionMode: "plan"` + prompt-level `edit: deny` for read-only reviewers. Zero `Start-Sleep`/`t3_thread_wait` polling loops; call `t3_thread_wait` once on the latest run and follow `next` on wakeup.
- **Scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query in a single-project chat; use `allProjects=true` only for an explicit cross-project fleet view.

## Models, Safety & Queue Hygiene

- **Deterministic model resolution:** run `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` and pass `modelSelection` verbatim. Local overrides live in gitignored `.agent-harness.local.json`; fail closed on `MODEL_TIER_UNRESOLVED`; keep providers enabled and never commit model slugs. Quota-lock with `models --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock`.
- **Native `/goal`:** T3 supports `/goal` on OpenCode/Codex/Claude (goal state mirrors into T3 goal bar; one run across `/goal pause`, `/goal resume`, `/goal clear`); prefix `/goal <pointer>` <=500 chars, <4,000 max; Antigravity rotations use `[/goal](slashCommand;goal) <Instructions>`.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` and spend 1 clean retry on the same resolved model before failing a `bulk tier` lane over to the `high-reasoning tier`; record only verified failure evidence in `_handoff/HANDOFF.md`, never unverified outage claims.
- **Operator words & safety:** keep `operator-words.md` human-only (`< 15 KiB`, verbatim via `record-prompt.mjs`, no AI prose) and honor its precedence over project and skill rules. Keep `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers blocking done and require `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`.
- **Steering & queue:** follow the sole-owner `t3-code-agent` skill for `mode: "steer"` and safe `t3_queue` drain. Before `settle`, inspect `t3_queue` (`targetRunId`), cancel only verified handled-callback/stale/duplicate callbacks (never blind-cancel live work), promote live follow-ups, drain `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, then clear `session-record --queued-stale 0`.

## Supervisor, Rotation & Roster Rules

- **Always-ON supervisor:** 15m Single T3-Side Supervisor on a root-bound `projectId`-pinned thread (`everyMs: 900000`, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never on the Main Orchestrator, `ALL_MILESTONES_VERIFIED_IDLE`); route routine ticks to `overwatch-cron-sweep`.
- **No mid-wave rotation:** while child workers are running, drain active wave first. Rotate at `>= 150` min, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`: commit, write `<= 40`-line `_handoff/HANDOFF.md`, resolve successor `orchestrator` tier, launch successor with `modelSelection`, and confirm it `running` via `t3_thread_list` + `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING`) before settling.
- **Violations & delivery:** escalate a repeated `VIOLATION` across 2 consecutive turns via `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker. Keep replies `<= 12-15` lines, use `Always allow` Turn 1, and keep handoffs `<= 20` lines. When project uses Drive/rclone, verify raw `.md` Drive `INDEX.md` + `docs/`; prove declared-host runtime proof (when declared), Never-Blame-Input, and Cold-Start Launchability only at milestone/release.

## References

- [`references/delegation-and-rotation.md`](references/delegation-and-rotation.md) - Scope-lock/event-driven dispatch, Provider-Blip Hysteresis, worktree/merge budget, anti-polling rotation, queue-drain; load on failover, stale callback, or rotation.
