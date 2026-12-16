# Skill Selection & Prompt Starter — T3 Code Set

## Import These Skills

| Skill | Status | Why |
| --- | --- | --- |
| [`t3-code-agent`](../../orchestrator/skills/t3-code-agent/SKILL.md) | **Required** | OAuth MCP setup, thread/worktree launch, wait/read discipline, cross-session messaging, scheduling, access scopes, privacy rules |
| [`pc-dev-workspace`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) | **Required (host-level only)** | Cockpit precedence, one-plane budget, host diagnostics, Drive/process operations outside T3 |
| [`project-drive-sync`](../../orchestrator/skills/project-drive-sync/SKILL.md) | Optional | Only when the repository uses the strict seven-part raw `.md` Drive layout (`INDEX.md`, `code/`, `docs/`, `research/`, `results/`, `data/`, `snapshots/`) |
| [`supervisor-workflows`](../../orchestrator/skills/supervisor-workflows/SKILL.md) | **Recommended primary path** | Semantic supervisor routing into lean `references/` playbooks instead of pasting prompt blocks; routes session handoffs directly to `web-session-handoff` |
| [`web-session-handoff`](../../orchestrator/skills/web-session-handoff/SKILL.md) | Optional | Pointer-only manual session handoff: flush durable state first, then `<= 20` continuation lines |

Do **not** import `opencode-agent` or `antigravity-agent` as control planes for this set. T3 owns thread lifecycle; if you also run a direct local daemon, switch to the standalone set or read the OpenCode transport section without letting both planes act on one worktree.

## What Each Skill Owns

- `t3-code-agent`: **how** to launch, message, wait, read, interrupt, schedule, and verify T3 threads/worktrees. It also states the external-client tool boundary and the access-scope rules.
- `pc-dev-workspace`: **when** to use T3 versus host-level Remote MCP versus a harness-native CLI, plus the batched-command and evidence rules.
- `project-drive-sync`: one-way `code/` sync and Drive freshness checks, if applicable, plus read-only dedupe and receipt schema migration.
- `supervisor-workflows`: semantic intent routing to the progressive-disclosure references (`pre-live-audit`, `supervision-check`, `research-and-plan`, `hourly-wakeup`, `unattended-wakeup`, `deep-compliance-audit`, `harness-upgrade`) using generic `Skills` terminology and version-neutral `agent-harness` gates; session handoffs and 12-15 wakeup rollovers route directly to `web-session-handoff`.
- `web-session-handoff`: pointer-only manual session handoff protocol and durable-state flush checklist.

## Prompt Starter (Copy-Paste)

Replace the angle-bracket placeholders and keep live IDs out of tracked files.

Invoke the [`supervisor-workflows`](../../orchestrator/skills/supervisor-workflows/SKILL.md) skill by semantic intent as the primary path (session handoffs route directly to [`web-session-handoff`](../../orchestrator/skills/web-session-handoff/SKILL.md)); runtimes without skill loading can fall back to the 21-prompt lean `@skill` catalog and slim semantic-slug fallback cards (interactive checks, handoffs, operator-gated schedules, unattended runs with T3 peer review, high-reasoning deep compliance and omission audit, and zero-interference `chore/overwatch-v<ver>` harness upgrades), see [`orchestrator/workflows/web-supervisor-prompts.md`](../../orchestrator/workflows/web-supervisor-prompts.md).

```text
Per-session /goal (mandatory)
- Objective: <GOAL>
- Target Worktree/Files: <WORKTREE_OR_PATHS>
- Hard Constraints: <CONSTRAINTS>
- Completion Evidence: <COMMANDS_OR_CHECKS_THAT_MUST_PASS>
Use native /goal <Instructions> for Antigravity, [/goal](slashCommand;goal) <Instructions> when rotating through ConversationService, and this structured Session /goal block for OpenCode or any provider that does not expand a leading /goal.

Use @t3-code-agent as the cockpit and @pc-dev-workspace for host-level operations only.

Repository: <REPO_PATH>
Scope: <ONE-OR-TWO-SENTENCES>

Before editing:
1. Read AGENTS.md, docs/reference/requirements/operator-words.md, and _handoff/HANDOFF.md.
2. Confirm T3 MCP tools are declared and report the projectId, modelSelection, and workspace strategy you will use.
3. Record any new human directive verbatim with record-prompt.mjs; record the numbered /goal with record-prompt.mjs --kind goal.
4. Do not mark /goal complete until every completion-evidence command exits 0.

Execution:
- Launch one thread per scoped task with t3_thread_launch, clientRequestId, and a pinned modelSelection from orchestrator_capabilities.
- Commit first, then use workspaceStrategy { type: "worktree", baseRef: "<origin/main>", startFromOrigin: true } for implementation lanes.
- Use read-only scouts and one verifier; never let two writers share a worktree.
- Communicate with t3_thread_send (auto|queue|steer|restart), read incrementally, and use notifyOnCompletion/outputSchema for callbacks.
- Wait once with t3_thread_wait. If it returns `next` on timeout, end the turn and follow it on the next wakeup. Do not poll.
- Schedule supervision from a Dedicated T3 Cron Supervisor thread (launched with an explicit `modelSelection`): each tick calls `t3_thread_list`, reads HANDOFF + operator words, runs one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json`, and stops. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator.
- Apply the mechanical gates: rotation at `>= 150` minutes / `>= 800` items / `>= 30` runs / `~200K` tokens, a `25 min` stall watchdog per lane, the `2-4` parallel worktree floor with `<= 1` writer per worktree, and an independent read-only adversarial verifier (`edit: deny`) before merges.
- Do not arm inbox-watchdog.mjs --wait or poll _handoff/inbox/ in this T3 set.

Before handoff:
- Run npm test, npm run audit:docs, node scripts/agent/privacy-scan.mjs --repo ., and npm run pack:check.
- Record the verifier verdict, roster, and residual risks in _handoff/HANDOFF.md.
- Return <= 15 verified bullets with exact commands and results.
```

## Notes

- Use `swarm-plan.mjs --phase` and `--pressure` from live `t3_environment_read`; do not invent a fixed lane count.
- Antigravity is interactive-only. Never place it in an automated swarm lane.
- Keep live environment links and IDs in untracked `.cache/` or local state, never in this repository.
