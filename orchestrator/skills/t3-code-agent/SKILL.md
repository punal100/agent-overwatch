---
name: t3-code-agent
description: Use when coordinating Theo T3 Code sessions, worktrees, or cron supervisors, or answering casual, leading, or observational project, dataset, asset, requirement, or status questions.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# T3 Code Agent (Web Orchestrator Skill)

Use with standing Skills; load [`references/surface-and-mcp.md`](references/surface-and-mcp.md) for MCP surface and scopes.

## Scope Lock, Launch & Event-Driven Delegation

- **Hard single-project scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query in a single-project chat, including short recovery messages. Use `allProjects=true` only for an explicit cross-project fleet view.
- **Launch and `/goal`:** pass `projectId` (or `scratch: true`), `clientRequestId`, and `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config; isolate writers in a committed `worktree`. T3 Code natively supports `/goal` on OpenCode, Codex, and Claude (mirroring OpenCode goal state into T3 Code's goal bar; one run stays open across continuations with `/goal pause`, `/goal resume`, and `/goal clear`). Prefix `/goal <pointer>` (<=500-char pointer, <4,000 max) containing Objective, Target Files, Constraints, and Evidence-Backed Completion Conditions on T3/OpenCode launches; Antigravity rotations use `[/goal](slashCommand;goal) <Instructions>`. Omit `runtimeMode` on `delegate_task`/`t3_thread_launch` successors so children inherit full-access without approval popups; never pass `runtimeMode: "approval-required"` on delegated tasks.
- **Event-driven `delegate_task`:** prefer in-thread `delegate_task` (`parentThreadId`, `notifyOnCompletion: true` callbacks) over `t3_thread_launch` plus sleep timers or polling loops; one writer/worktree; read-only verifiers use `role: "review"`, `interactionMode: "plan"`, `edit: deny`. Zero `Start-Sleep` / `t3_thread_wait` polling loops.
- **Worktree budget and integration:** cap parallel feature worktrees at <=3 disjoint domain/vertical slices (never file-level micro-splits); single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist; clean `.cache/briefs/` after use.

## Wait, Read, Steer & Queue Hygiene (Sole Owner)

1. **Wait and read:** call `t3_thread_wait` once and follow `next` on wakeup; page `t3_thread_read` with `beforePosition`/`nextPosition`, `itemId` + `textOffset`, and `maxCharsPerItem`.
2. **Steer by mode:** `t3_thread_send` modes `auto`, `queue`, `steer`, `restart`. Default `mode: "steer"` for the active T3 Code main session or active timer-loop thread(s) to land in the active turn; keep `queue`/`restart` for intentional queue/restart, and reserve `mode: "steer"` for existing threads (not initial `t3_thread_launch`/worker launches). `freshContext: true` starts a new provider session and never steers.
3. **Queue hygiene before `settle`:** inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or live/unhandled/mid-flight callbacks, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear stale telemetry only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
4. **Stop in order:** `t3_thread_interrupt` stops the newest running turn; `t3_thread_force_stop` only on explicit operator request (scope `runId`); `task_cancel` for a delegate.

## Model Selection & Provider Hygiene

- **Explicit `modelSelection` on every launch:** resolve from live `orchestrator_capabilities` or local gitignored model-tier config; treat a missing catalog entry as "catalog unavailable" rather than guessing a provider/model. Never disable model providers; quota-lock one provider while keeping providers enabled. Reserve `cron` for opt-in 20m sweeps and high-reasoning/`xhigh` for escalations, visual/UI, Diataxis, and release audits.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` and spend one clean retry before `bulk tier` lanes fail over to the `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`.

## Lean Fast-Ship Gates

- **Sub-5s inner loop:** routine commits/merges run `git diff --check`, privacy scan, targeted tests for touched modules, and verbatim `operator-words.md` check; heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates.
- **Fast-ship verifiers:** skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests. When a milestone/release/UI verifier runs, it is ONE task-first L3 pass that blocks ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- **Fresh artifacts:** never walk gitignored paths and never stamp or rely on HEAD SHA alone; combine tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) with `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND the produced artifact SHA-256.
- **KV-cache prefix stability:** keep static rules first at the top of prompts/templates and keep volatile timestamps/counters out of prompt prefixes.
- **Cron and rotation:** Dedicated 20m cron OFF by default (opt-in unattended/overnight only; never auto-schedule) and never bound to the Main Orchestrator. Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`; no mid-wave rotation while child workers are running: drain active wave first, confirm successor running via `t3_thread_list` before settle (`SUCCESSOR_NOT_RUNNING`). Ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` warnings from frozen local telemetry when no session is active.
- **Drive and blockers (Drive rules when project uses Drive/rclone):** keep raw `.md` `INDEX.md` + mandatory `docs/` current with read-only workspace audits; `DRIVE_CODE_MIDWAVE_LAG` (clean `< 6h`) is advisory, `DRIVE_CODE_STALE_HEAD` (`>= 6h`) and `DRIVE_CODE_RECEIPT_STALE` (`>= 24h`) block rotation; use read-only `rclone dedupe --dedupe-mode list` instead of bare `rclone dedupe`. Treat `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers as blocking done (Anti-Substitution: mocked proxies stay `PARTIAL`); escalate 2-turn `VIOLATION` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; keep delta-only `<= 12-15`-line replies, `Always allow` Turn 1, and `<= 20`-line handoffs.
- **Payload and docs:** stage specs in `.cache/briefs/<lane>.md` (`<= 500`-char pointer), launch messages `< 1,500` chars, `1-2` T3 MCP calls/step; keep `operator-words.md` human-only verbatim and privacy leaks/personal paths out of tracked files. Keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, raw `.md` `INDEX.md` as `<=1-page pointer map` docs with history under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/surface-and-mcp.md`](references/surface-and-mcp.md) | MCP, tools, scopes, steer/queue, shared MCP |
| [`references/schedules-and-recovery.md`](references/schedules-and-recovery.md) | Scheduling, cron tier/rotation, webhooks, recovery |
| [`references/payload-and-verifier-gates.md`](references/payload-and-verifier-gates.md) | Rotation, tiers, cache env, payload caps, gates |
