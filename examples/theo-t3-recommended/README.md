# Theo T3 Code Example Set (Recommended)

Use T3 Code as the cockpit and `agent-overwatch` as the governance layer. Pure T3 means **no blocking inbox watcher and no `_handoff/inbox/` file-drop polling**: threads, worktrees, cross-session messages, and native schedules replace them.

## Files in This Set

| File | Purpose |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Lean standing instructions: T3 thread/worktree workflow, governance helpers, verification gates |
| [`.agent-harness.json`](.agent-harness.json) | T3 auto-detect, demand-driven swarm overlay, ToS guard |
| [`SKILLS.md`](SKILLS.md) | Which orchestrator skills to import and a copy-paste prompt starter |

## Setup

1. Copy this set's `AGENTS.md` and `.agent-harness.json` into your repository root. Merge the JSON keys if you already have a config; do not replace unrelated keys.
2. Install the helpers with `agent-overwatch init` or copy `harness/tools/*.mjs` into `scripts/agent/`.
3. Connect T3 Code through **Settings -> Sharing & access -> Use T3 Code in another app (MCP)**, configure shared MCP servers (such as Context7) inside **T3 Code** (**Settings -> MCP Servers**, using `${ENV_VAR}` or T3 secret storage - never plaintext secrets) because T3 isolates provider userdata (for example, Antigravity `antigravity-acp`) from standalone Antigravity/OpenCode configs, verify the live registry with `t3_mcp_servers_read`, and import the skills listed in [`SKILLS.md`](SKILLS.md) into your Web AI.
4. Run `node scripts/agent/overwatch.mjs doctor --repo .` and `node scripts/agent/overwatch.mjs wakeup --repo . --json` to confirm the T3 probe and repository state.
5. Commit a clean tree before any `workspaceStrategy` worktree launch; T3 does not copy uncommitted edits.

## How Work Flows

- **Launch:** `t3_thread_launch` with a pinned `modelSelection` from `orchestrator_capabilities`, `workspaceStrategy: { type: "worktree", baseRef, branch, startFromOrigin: true }`, and `clientRequestId`.
- **Communicate:** `t3_thread_send` (`auto|queue|steer|restart`), incremental `t3_thread_read`, completion callbacks with `notifyOnCompletion`/`outputSchema`, and `t3_thread_wait(untilDelegatedWorkSettled, untilOutput)`.
- **Schedule:** run supervision from a **Dedicated T3 Cron Supervisor** thread - never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator. Each cron tick rediscovers the orchestrator via `t3_thread_list`, rereads `_handoff/HANDOFF.md` and `operator-words.md`, runs one-shot `overwatch.mjs wakeup --json`, and stops.
- **Rotate mechanically:** at `>= 150` minutes, `>= 800` items, `>= 30` runs, or `~200K` tokens, commit, write a `<= 40`-line handoff, and `t3_thread_launch` a successor with an explicit `modelSelection`.
- **Watch the lanes:** `2-4` disjoint worktrees (`<= 1` writer each), a `25 min` stall watchdog that inspects/steers/relaunches silent workers, and an independent read-only adversarial verifier (`edit: deny`) before every merge.
- **Isolate:** one writer per worktree; read-only scouts; verifier last.
- **Govern:** `record-prompt.mjs` for verbatim operator words, `privacy-scan.mjs` plus `audit-guard.mjs` for tracked-tree hygiene, `swarm-plan.mjs` for a demand-driven roster, `drive-code-sync.mjs` only when the project uses Drive.

## When Not to Use This Set

If T3 is unavailable, or a non-T3 harness must receive work through a file drop, use [`../single-harness-non-t3/`](../single-harness-non-t3/README.md) or [`../combined-harness-non-t3/`](../combined-harness-non-t3/README.md). The inbox watcher and `_handoff/inbox/` packets are preserved there as optional compatibility boilerplate.

See [`../README.md`](../README.md) for the comparison and [`../../orchestrator/skills/t3-code-agent/SKILL.md`](../../orchestrator/skills/t3-code-agent/SKILL.md) for the full cockpit contract.
