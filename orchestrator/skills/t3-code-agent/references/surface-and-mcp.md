# T3 Surface, MCP & Access Control

Owned by `t3-code-agent`. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) before using this surface.

## OAuth MCP Setup

- Connect from **Settings -> Sharing & access -> Use T3 Code in another app (MCP)**; the endpoint is the environment address plus `/mcp` (`https://<environment-id>/mcp`). A sign-in lasts **30 days**; revoke individual clients in **Settings -> Sharing & access**.
- The server advertises OAuth discovery at `/.well-known/oauth-protected-resource` and Dynamic Client Registration at `/.well-known/oauth-authorization-server`. Clients that support remote MCP use the advertised metadata instead of manually configuring the URL.
- The tool list depends on the linked machine's capabilities and granted scope. Use `t3_environment_links` to enumerate linked environments and `t3_environment_read` for their capabilities.

## External vs Thread-Bound Tools

- **External orchestrator surface:** `t3_thread_launch`, `t3_thread_send`, `t3_thread_read`, `t3_thread_wait`, `t3_thread_list`, `t3_thread_interrupt`, `t3_thread_force_stop`, `t3_thread_configure`, `t3_worktree_list`, `t3_environment_read`, `t3_environment_links`, `t3_mcp_servers_read`, `t3_mcp_server_update`, `orchestrator_capabilities`, and `schedule_task`.
- **Thread-bound only (never call from an outside agent):** `delegate_task`, `create_threads`, `t3_worktree_status`, and `t3_worktree_handoff` act *as* a T3 thread and return an error from external clients. The same restriction covers `request_secret`, rendered HTML, browser preview, and device tools.
- **Host-local `t3` CLI fallback:** only on the machine running the environment, and only when MCP tools are not declared or a host script needs the same control. It has no OAuth, cannot reach linked machines, and must never be mixed with an MCP action in the same wakeup turn.

## Access Scopes

| Scope | Allows | Use for |
| --- | --- | --- |
| **Read only** | Read projects, threads, providers, and models | Inventory, audits, evidence review |
| **Supervised** | Start, message, stop, and steer threads; child threads cannot exceed the approved mode | Normal cockpit work |
| **Auto** (default when approving without a code) | Same control as Supervised | Routine launch/steer |
| **Full access** | Adds workflow runs, webhook paths, and all threads | Deliberate admin, not routine supervision |

Launching, messaging, and stopping require **Supervised or above**. Workflow start/answer/resume/cancel, webhook-path reads, and `t3_mcp_server_update` require **Full access** (or a live default caller for `t3_mcp_server_update`), while `t3_mcp_servers_read` works in Read-only and Supervised scopes. A thread cannot run with more permissions than its approval mode; `runtimeMode` on `t3_thread_launch` may narrow, never widen. Links expire after 30 days of inactivity; do not treat an unreachable machine as idle.

## Launch, Worktree Isolation & Per-Session `/goal`

- **Pin the project and model:** pass `projectId` (or `scratch: true`); call `orchestrator_capabilities` first and pass `modelSelection: { instanceId, model, options? }` from that live catalog. Treat an absent entry as "catalog unavailable", never invent a provider/model.
- **Idempotency and worktrees:** pass `clientRequestId`; `workspaceStrategy: { type: "worktree", baseRef, branch, startFromOrigin }` creates isolated worktrees. Independently published work starts from the remote default branch with `startFromOrigin: true`; unpublished stacked work uses the local base. `root` and `existing_worktree` are the other discriminants. There is no `t3_worktree_create`; commit before launching because T3 does not copy uncommitted edits. Before milestone/release sign-off require cold-start launchability proof (automated weight/prerequisite bootstrap, live server startup, fresh rendered UI/output artifacts uploaded) instead of green unit tests alone; verify target-host runtime proof (`runtimeProof.hosts` compute lease, linked GPU/CUDA/TRT + non-zero utilization, fail closed on silent CPU fallback) and never-blame-input raw artifact inspection.
- **Per-session `/goal`:** every launched or rotated thread declares Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions before its first tool call. Antigravity uses native `/goal <Instructions>` (or `[/goal](slashCommand;goal) <Instructions>` when rotating through `ConversationService`); OpenCode and providers that do not expand `/goal` use an explicit structured `Session /goal` block. Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`. Never mark complete before verification exits `0`.

## Wait, Read, Steer & Queue (Sole Owner)

- **Event-driven `delegate_task`:** inside a T3 thread prefer `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) over disconnected top-level `t3_thread_launch` plus `sleep`/timer polling (`360s` timers). Use `delegate_task` for in-thread child work and keep one writer per worktree; wait once and follow `next` instead of spinning.
- **Zero-approval delegation:** omit `runtimeMode` on `delegate_task` and `t3_thread_launch` successors so children inherit full-access with no approval popups; use `role: "review"` + `interactionMode: "plan"` + prompt-level `edit: deny` for read-only verifiers instead of approval prompts; never pass `runtimeMode: "approval-required"` on delegated tasks (use full-access inheritance instead).
1. **Launch, then wait once:** `t3_thread_wait` with no `runId` waits on the latest run; `timeoutMs` defaults to `30000` and caps at `45000`. Use `untilDelegatedWorkSettled` when child work must finish, and `untilOutput` for structured output.
2. **Follow `next`, never spin:** on timeout with `next`, end the turn and follow it on the next wakeup. Without `next`, call `t3_thread_wait` again only when the current turn genuinely needs the result; never poll back-to-back and never run fixed sleep loops. Launch helpers with `notifyOnCompletion: true` (and `outputSchema` when needed) so completion wakes the caller reactively.
3. **Read incrementally:** `t3_thread_read` returns newest-first `messages` (or `activity`). Page with `beforePosition`, `afterPosition: -1` + `nextPosition`, and `itemId` + `textOffset`; cap payloads with `limit` and `maxCharsPerItem`.
4. **Steer by mode:** `t3_thread_send` is `auto`, `queue`, `steer`, or `restart`. For the active T3 Code main session or any active timer-loop thread(s), default to explicit `mode: "steer"` so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches. `freshContext: true` starts a new provider session and never steers.
5. **Queue hygiene before `settle`:** inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel a live/unhandled/mid-flight callback, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`. Confirm any successor thread is `running` via `t3_thread_list` and record `session-record --successor-running true` before settle/archive (`SUCCESSOR_NOT_RUNNING`), and escalate a same `VIOLATION` across 2 consecutive turns via `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker. Keep supervision replies `<= 12-15` lines with `Always allow` Turn 1 and `<= 20`-line handoffs.
6. **Stop in order:** `t3_thread_interrupt` stops the newest running turn and is a no-op when idle; escalate to `t3_thread_force_stop` only on an explicit operator request (scope it with `runId`), because it can kill the thread's agent process. For a delegate, use `task_cancel`. `t3_thread_configure` sets only `modelSelection`; it never escalates access.

## Inventory, Environment & Shared MCP

- **Hard single-project scope lock:** in a single-project supervision chat, pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query, including short recovery messages (`"check again"`, `"they stopped"`); use `allProjects=true` only when the operator explicitly requests a cross-project fleet view.
- **Inventory:** `t3_thread_list` needs an explicit `projectId` or `allProjects: true`; filter by `statuses`, `titleContains`, `settled`, and page with `cursor`. `t3_worktree_list` requires an explicit `threadId` for a supervisor; cross-check `git worktree list` before declaring topology.
- **Machine load:** `t3_environment_read` returns platform, preferences, and `machine` pressure (`memory`/`cpu`/`io`/`disk`); place new work on the least loaded machine that can run the pinned provider.
- **Capabilities:** `orchestrator_capabilities` lists provider instances, models, options, runtime modes, and features (`scheduledTasks`, `batchThreadCreation`, `incrementalThreadRead`, `maxBatchThreads`); call it before `t3_thread_launch`, `t3_thread_configure`, or `delegate_task`.
- **Shared MCP registry and free-only hierarchy:** call `t3_mcp_servers_read` (environment-wide or per `projectId`) early to catch an empty T3 MCP registry before research/audit lanes expect shared docs/search MCPs. Prefer the `context7` MCP server (Context7 `resolve-library-id` -> `query-docs`) -> free-only search/fetch MCP; ban autonomous paid automation, billing/wallet, or monitor MCP tools, and favor minimal free-only tool surfaces over 40+ tool bloat.
- **Provider userdata isolation:** T3 Code isolates provider userdata (for example, `antigravity-acp`), so a provider's own login or private skills do not imply a shared MCP registry. Configure shared MCP servers inside T3 Code (**Settings -> MCP Servers** or `t3_mcp_server_update`, using `${ENV_VAR}` or T3 secret storage, never plaintext secrets).
- **Privacy:** never copy real environment IDs, project IDs, thread links, `*.t3.codes` URLs, machine hostnames, or private `--model` flags into tracked files; use `<environment-id>`, `<project-id>`, `<thread-id>`, `<provider-instance>`, and `provider/model#variant` placeholders.

## Zero-Interference Harness Upgrades

Call `t3_thread_list(includeSubagents=true)` first, execute and commit the upgrade inside an isolated temporary worktree on branch `chore/overwatch-v<ver>`, verify with `node scripts/agent/overwatch.mjs verify --repo . --skip-hooks`, then prune the temporary worktree (`git worktree remove` + `git worktree prune`). Active root trees and heavy GPU/RAM workloads are never disrupted.
