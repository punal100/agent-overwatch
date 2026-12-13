# Skill Selection & Prompt Starter — T3 Code Set

## Import These Skills

| Skill | Status | Why |
| --- | --- | --- |
| [`t3-code-agent`](../../orchestrator/skills/t3-code-agent/SKILL.md) | **Required** | OAuth MCP setup, thread/worktree launch, wait/read discipline, cross-session messaging, scheduling, access scopes, privacy rules |
| [`pc-dev-workspace`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) | **Required (host-level only)** | Cockpit precedence, one-plane budget, host diagnostics, Drive/process operations outside T3 |
| [`project-drive-sync`](../../orchestrator/skills/project-drive-sync/SKILL.md) | Optional | Only when the repository uses the six-part Drive layout |

Do **not** import `opencode-agent` or `antigravity-agent` as control planes for this set. T3 owns thread lifecycle; if you also run a direct local daemon, switch to the standalone set or read the OpenCode transport section without letting both planes act on one worktree.

## What Each Skill Owns

- `t3-code-agent`: **how** to launch, message, wait, read, interrupt, schedule, and verify T3 threads/worktrees. It also states the external-client tool boundary and the access-scope rules.
- `pc-dev-workspace`: **when** to use T3 versus host-level Remote MCP versus a harness-native CLI, plus the batched-command and evidence rules.
- `project-drive-sync`: one-way `code/` sync and Drive freshness checks, if applicable.

## Prompt Starter (Copy-Paste)

Replace the angle-bracket placeholders and keep live IDs out of tracked files.

```text
Use @t3-code-agent as the cockpit and @pc-dev-workspace for host-level operations only.

Repository: <REPO_PATH>
Goal: <GOAL>
Scope: <ONE-OR-TWO-SENTENCES>
Constraints: <CONSTRAINTS>
Acceptance: <COMMANDS_OR_CHECKS_THAT_MUST_PASS>

Before editing:
1. Read AGENTS.md, docs/reference/requirements/operator-words.md, and _handoff/HANDOFF.md.
2. Confirm T3 MCP tools are declared and report the projectId, modelSelection, and workspace strategy you will use.
3. Record any new human directive verbatim with record-prompt.mjs.

Execution:
- Launch one thread per scoped task with t3_thread_launch, clientRequestId, and a pinned modelSelection from orchestrator_capabilities.
- Commit first, then use workspaceStrategy { type: "worktree", baseRef: "<origin/main>", startFromOrigin: true } for implementation lanes.
- Use read-only scouts and one verifier; never let two writers share a worktree.
- Communicate with t3_thread_send (auto|queue|steer|restart), read incrementally, and use notifyOnCompletion/outputSchema for callbacks.
- Wait once with t3_thread_wait. If it returns next on timeout, end the turn and follow next next wakeup. Do not poll.
- Schedule supervision with schedule_task (bindToCurrentThread: true, freshSession: true); each run reads HANDOFF + operator words, runs one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json`, and stops.
- Do not arm inbox-watchdog.mjs --wait or poll _handoff/inbox/ in this T3 set.

Before handoff:
- Run npm test, npm run audit:docs, node harness/tools/privacy-scan.mjs --repo ., and npm run pack:check.
- Record the verifier verdict, roster, and residual risks in _handoff/HANDOFF.md.
- Return <= 15 verified bullets with exact commands and results.
```

## Notes

- Use `swarm-plan.mjs --phase` and `--pressure` from live `t3_environment_read`; do not invent a fixed lane count.
- Antigravity is interactive-only. Never place it in an automated swarm lane.
- Keep live environment links and IDs in untracked `.cache/` or local state, never in this repository.
