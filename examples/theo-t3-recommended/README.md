# Theo T3 Code Example Set (Recommended)

Use T3 Code as the cockpit and `agent-overwatch` as the governance layer. Pure T3 means **no blocking inbox watcher and no `_handoff/inbox/` file-drop polling**: threads, worktrees, cross-session messages, and native schedules replace them.

## Files in This Set

| File | Purpose |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Lean Fast-Ship standing instructions: inner loop, verifier policy, worktree budget, always-ON 15m supervisor, governance helpers |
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
- **Schedule:** one root-bound **Always-ON 15m Single T3-Side Skeptical Supervisor** thread runs continuously at 15 minutes (`everyMs: 900000`) with `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, and flexible model lock (100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers) - never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator. Each tick pins `projectId` in `t3_thread_list(projectId=..., includeSubagents=true)`, rereads `_handoff/HANDOFF.md` and `operator-words.md`, runs one-shot `overwatch.mjs wakeup --json`, doubts every PASS, steers the single active Main Orchestrator with `mode: "steer"` only when actionable, and reports `ALL_MILESTONES_VERIFIED_IDLE` when all milestones verify green. Initialize via `init-t3-supervisor`.
- **Rotate safely:** at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`, drain the active wave first (no mid-wave rotation while child workers run), commit, write a `<= 40`-line handoff, and `t3_thread_launch` a successor with an explicit `modelSelection`; confirm it is `running` before settle (`--successor-running true`). Zero `Start-Sleep`/`t3_thread_wait` polling loops.
- **Watch the lanes:** cap parallel feature worktrees at `<=3` disjoint vertical slices with one writer per worktree, single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when separate frontend/backend or multiple remote build queues exist, and clean `.cache/briefs/`.
- **Fast-ship verification:** each commit/merge runs the `<5s` inner loop (`git diff --check`, privacy scan, targeted tests for touched modules, verbatim `operator-words.md` check); skip per-branch verifiers on <=5 files, doc/comment-only, conflict syncs, R2+ fixups and merge on green compiled/targeted tests. Single task-first L3 review (`edit: deny`) at milestone/release/UI blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments/doc phrasing). Heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only at explicit milestone/release.
- **Isolate:** one writer per worktree; read-only scouts; fresh-artifact proof is content-anchored (`git ls-files` tracked mtime <= binary mtime plus `.cache/build-stamp.json` input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA).
- **Govern:** `record-prompt.mjs` for verbatim human-only operator words (`< 15 KiB`, no AI prose), `privacy-scan.mjs` plus `audit-guard.mjs` for tracked-tree hygiene, `swarm-plan.mjs` for a demand-driven roster, `drive-code-sync.mjs` only at milestone/release closeout when the project uses Drive.

## When Not to Use This Set

If T3 is unavailable, or a non-T3 harness must receive work through a file drop, use [`../single-harness-non-t3/`](../single-harness-non-t3/README.md) or [`../combined-harness-non-t3/`](../combined-harness-non-t3/README.md). The inbox watcher and `_handoff/inbox/` packets are preserved there as optional compatibility boilerplate.

See [`../README.md`](../README.md) for the comparison and [`../../orchestrator/skills/t3-code-agent/SKILL.md`](../../orchestrator/skills/t3-code-agent/SKILL.md) for the full cockpit contract.
