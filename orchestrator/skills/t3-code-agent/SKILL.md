---
name: t3-code-agent
description: Use when coordinating Theo T3 Code sessions, worktrees, or cron supervisors, or answering casual, leading, or observational project, dataset, asset, requirement, or status questions.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# T3 Code Agent (Web Orchestrator Skill)

Use with standing Skills; see [`references/surface-and-mcp.md`](references/surface-and-mcp.md) for MCP surface and scopes.

## Scope Lock, Launch & Event-Driven Delegation

- **Hard single-project scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query in a single-project chat, including short recovery messages. Use `allProjects=true` only for an explicit cross-project fleet view.
- **Launch and `/goal`:** pass `projectId` (or `scratch: true`), `clientRequestId`, and `modelSelection` from `orchestrator_capabilities`; isolate writers in a committed `worktree`; declare Objective, Target Files, Constraints, Evidence-Backed Completion Conditions in `/goal`.
- **Event-driven `delegate_task`:** prefer in-thread `delegate_task` (`parentThreadId`, `notifyOnCompletion: true` callbacks) over `t3_thread_launch` + `sleep`/timer polling; one writer/worktree. Omit `runtimeMode` on `delegate_task`/`t3_thread_launch` successors (inherit full-access, no approval popups); read-only verifiers use `role: "review"`, `interactionMode: "plan"`, `edit: deny`; never pass `approval-required` on delegated tasks.

## Wait, Read, Steer & Queue Hygiene (Sole Owner)

1. **Wait and read:** call `t3_thread_wait` once and follow `next` on wakeup instead of polling; page `t3_thread_read` with `beforePosition`/`nextPosition`, `itemId` + `textOffset`, and `maxCharsPerItem`.
2. **Steer by mode:** `t3_thread_send` modes `auto`, `queue`, `steer`, `restart`. Default `mode: "steer"` for the active T3 Code main session or active timer-loop thread(s) to land in the active turn; keep `queue`/`restart` for intentional queue/restart, and reserve `mode: "steer"` for existing threads (not initial `t3_thread_launch`/worker launches). `freshContext: true` starts a new provider session and never steers.
3. **Queue hygiene before `settle`:** inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel a live/unhandled/mid-flight callback, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
4. **Stop in order:** `t3_thread_interrupt` stops the newest running turn; `t3_thread_force_stop` only on explicit operator request (scope `runId`); `task_cancel` for a delegate.

## Five-Tier Model Resolution

- **Five model tiers:** resolve `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json`, pass `modelSelection` verbatim; local overrides in `.agent-harness.local.json`. Quota-lock: `models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock`, keeping providers enabled. Reserve `cron` for 20m root sweeps and high-reasoning/`xhigh` for escalations, visual/UI, Diataxis, release audits.

## Gates

- **Rotation and Drive:** rotate at `>= 150`, `>= 800`, `>= 30`, `~200K`, or `SESSION_COMPACTED`. Keep raw `.md` `INDEX.md` + `docs/` (`drive-code-sync.mjs --audit-workspace`); `DRIVE_CODE_MIDWAVE_LAG` (`< 6h` clean), `DRIVE_CODE_STALE_HEAD` (`>= 6h`), `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`).
- **Routing and verifiers:** every launch/`schedule_task` carries explicit `modelSelection`; visual/UI, Diataxis, and release audits use Read-Only high-reasoning auditors; mechanical verifiers stay bulk tier. Verify `orchestrator_capabilities` with one clean retry before `bulk tier` fails over to `high-reasoning tier`. Use `2-4` worktrees with `<= 1` writer each and a `25 min` watchdog; `edit: deny` verifiers apply Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, Anti-Substitution, and Zero-Silent-Block. Confirm successor `running` via `t3_thread_list` (`session-record --successor-running true`) before settle; escalate repeated `VIOLATION` on 2 turns (`session-record --violation <code>`).
- **Payload and docs:** run `overwatch.mjs archive`, sync five `overwatch-*` skills via `skills sync`, resolve `duplicate-skill-dirs`; payload caps in [`references/payload-and-verifier-gates.md`](references/payload-and-verifier-gates.md).

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/surface-and-mcp.md`](references/surface-and-mcp.md) | MCP, tools, scopes, steer/queue, shared MCP |
| [`references/schedules-and-recovery.md`](references/schedules-and-recovery.md) | Scheduling, cron tier/rotation, webhooks |
| [`references/payload-and-verifier-gates.md`](references/payload-and-verifier-gates.md) | Rotation, tiers, cache env, payload caps, gates |
