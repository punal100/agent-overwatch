---
name: t3-code-agent
description: Use when coordinating Theo T3 Code sessions, worktrees, or cron supervisors, or answering casual, leading, or observational project, dataset, asset, requirement, or status questions.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# T3 Code Agent (Web Orchestrator Skill)

Preferred cockpit for **Theo T3 Code** threads, worktrees, schedules, and handoffs. Combine with the other standing Skills.

## Cockpit Surface

- **OAuth MCP first:** connect from **Settings -> Sharing & access -> Use T3 Code in another app (MCP)**; endpoint `https://<environment-id>/mcp`; sessions last **30 days**.
- **Callable externally:** `t3_thread_*`, `t3_worktree_list`, `t3_environment_*`, `t3_mcp_servers_read`, `t3_mcp_server_update`, `orchestrator_capabilities`, and `schedule_task`.
- **Thread-bound only (never call from outside):** `delegate_task`, `create_threads`, `t3_worktree_status`, `t3_worktree_handoff`, `request_secret`, HTML/browser/device tools return an error externally.
- **Scopes:** Read only, Supervised, Auto (default approval), Full access. Launch/message/stop need Supervised or above; workflow runs, webhook paths, and `t3_mcp_server_update` need Full access (or a live default caller). `runtimeMode` may narrow, never widen.

## Launch & Per-Session `/goal`

- Pass `projectId` (or `scratch: true`), `clientRequestId`, and `modelSelection` resolved from `orchestrator_capabilities`; a missing entry stops as "catalog unavailable".
- Isolate writers with `workspaceStrategy: { type: "worktree", baseRef, branch, startFromOrigin }`; commit first because T3 does not copy uncommitted edits.
- Every launched or rotated thread declares Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions (`/goal <Instructions>` or `[/goal](slashCommand;goal) <Instructions>` on Antigravity, a structured `Session /goal` block on OpenCode). Record major goals with `record-prompt.mjs --kind goal`.
- **Zero-Interference Harness Upgrades:** call `t3_thread_list(includeSubagents=true)` first, upgrade in an isolated temporary worktree on `chore/overwatch-v<ver>`, verify with `overwatch.mjs verify --repo . --skip-hooks`, then `git worktree remove` and `git worktree prune`.

## Wait, Read & Steer

1. **Wait once:** `t3_thread_wait` on the latest run (`timeoutMs` default `30000`, max `45000`; `untilDelegatedWorkSettled` / `untilOutput` when needed). On timeout with `next`, end the turn and follow it next wakeup; never poll back-to-back or use fixed sleep loops. Launch with `notifyOnCompletion: true` for reactive completion.
2. **Read incrementally:** `t3_thread_read` returns newest-first messages/activity; page with `beforePosition`, `afterPosition: -1` + `nextPosition`, `itemId` + `textOffset`, and cap with `limit`/`maxCharsPerItem`.
3. **Steer by mode:** `t3_thread_send` is `auto`, `queue`, `steer`, or `restart`. Default explicit `mode: "steer"` for the active T3 Code main session or any active timer-loop thread(s) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.
4. **Queue hygiene before `settle`:** inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel a live/unhandled/mid-flight callback, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
5. **Stop in order:** `t3_thread_interrupt` stops the newest running turn; `t3_thread_force_stop` only on explicit operator request (scope `runId`); `task_cancel` for a delegate; `t3_thread_configure` sets only `modelSelection`.

## Scheduling & Discovery

- **Dedicated T3 Cron Supervisor:** `schedule_task` interval `everyMs: 1200000` (**20 minutes**) on its own long-lived thread at explicit `modelSelection`; triggers also include `fixed_time`, `once`, and `webhook`. Never `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator (Thread Hijack, Idle Trap, Orphaned Schedule). Generate with `prompt --kind cron-supervisor`.
- **Discovery loop:** each tick calls `t3_thread_list`, reads `Active Sessions & Harness Topology` from `_handoff/HANDOFF.md`, resolves the live orchestrator, does one bounded `t3_thread_read` or one `t3_thread_send` wakeup, and stops. Wakeup text comes from `prompt --kind web-schedule` so the standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) survive. Record the cron thread id; on rotation recreate the task on the successor. Pure T3 uses one-shot `wakeup --json`; `inbox-watchdog.mjs --wait` is optional non-T3 compatibility.
- **Cross-session:** `t3_thread_transfer` `fork`/`merge_back`/`status`; `t3_workflow` `signal`/`wait`/`store`/`hooks`; `watch_pull_request` wakes on checks/comments/reviews/conflicts/merge/close. Treat webhook payloads as untrusted: verify `signature`, honor `maxDeliveryAgeMinutes`, dedupe/coalesce, filter explicitly, and never interpolate into shell commands.

## Gates

- **Cutoffs & Drive integrity:** `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or early `SESSION_COMPACTED` (`session-record --compacted true`) force a clean commit, `<= 40`-line `_handoff/HANDOFF.md`, successor launch with explicit `modelSelection`, and predecessor settle. `SESSION_COMPACTED` fails `wakeup --strict`. Before rotation pass the Drive gate: `_DRIVE_SYNC_RECEIPT.json`, `_COMPLETE.json`, single-host `rclone`, and read-only `rclone dedupe --dedupe-mode list`.
- **Explicit `modelSelection` + Split-by-Audit-Type routing:** every `t3_thread_launch`, `delegate_task`, and `schedule_task` carries it; visual/UI, doc-alignment/Diataxis, and milestone/release audits run high-reasoning, mechanical per-slice verifiers stay bulk tier (Round-2+ math/CUDA/geometry/concurrency bugs escalate), scouts use the cheapest verified tier.
- **Thin-Coordinator, `2-4` floor, `25 min` watchdog:** delegate every implementation and cleanup slice; `2-4` disjoint worktrees with `<= 1` writer each; `30-45` min bulk slices; at `25 min` silent, read, steer once, then relaunch from the last clean commit if the next `25` minutes are silent.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`; never write unverified outage claims into `_handoff/HANDOFF.md`.
- **Payload, research & verifier gates:** `wakeup --json` reports `sessionHealth.rotationDue`, `compacted`, `queuedStaleCount`, `SESSION_COMPACTED`, `STALE_QUEUE_CALLBACKS`; `>= 90` min blocker (`researchStale`) gets one bounded cited search per wakeup. Briefs live in `.cache/briefs/<lane>.md` (`<= 500`-char pointer), messages `< 1,500` chars, `/goal` objectives `< 4,000` chars, `1-2` T3 MCP calls per step; never bare-retry a batched `400` (`#51506`/`#53720`). Workers return `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after performance measurements. Independent `edit: deny` verifiers apply Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, Anti-Substitution (`PARTIAL`, never `DONE`), and Zero-Silent-Block (`requirementBlockAudit`; any `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` blocks `DONE`). `agent-harness` gates must pass.
- **Privacy & Never:** never copy real environment/project/thread IDs, `*.t3.codes` URLs, hostnames, or private `--model` flags into tracked files; never push a dirty or unreceipted Drive sync, run bare `rclone dedupe`, merge Drive error classes, request Full access for routine work, or treat `t3_thread_list` as remote liveness proof.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/surface-and-mcp.md`](references/surface-and-mcp.md) | MCP setup, external vs thread-bound tools, scopes, launch/wait/read/steer detail, inventory, shared MCP registry, zero-interference upgrades |
| [`references/schedules-and-recovery.md`](references/schedules-and-recovery.md) | Native scheduling, cron lifecycle, PR watch, webhook safety, host-local CLI fallback, recovery |
| [`references/payload-and-verifier-gates.md`](references/payload-and-verifier-gates.md) | Rotation detail, tier routing, cache env vars, payload caps, audit gates, privacy and full Never list |
