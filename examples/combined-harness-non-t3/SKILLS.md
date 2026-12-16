# Skill Selection & Prompt Starter — Combined Non-T3 Set

## Import These Skills

| Skill | Status | Why |
| --- | --- | --- |
| [`pc-dev-workspace`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) | **Required** | Host-level discipline, one-plane budget, inbox wakeups, rotation, recovery |
| [`opencode-agent`](../../orchestrator/skills/opencode-agent/SKILL.md) | **Required** | Automated lanes, repo-scoped daemon control, transport fallback, model pinning |
| [`antigravity-agent`](../../orchestrator/skills/antigravity-agent/SKILL.md) | **Required** | Interactive-only boundary, read-only telemetry, in-session self-rotation |
| [`project-drive-sync`](../../orchestrator/skills/project-drive-sync/SKILL.md) | Optional | Only when the project uses the strict seven-part raw `.md` Drive layout |

Do **not** import `t3-code-agent` unless T3 is actually connected; this set does not use native T3 messaging or scheduling.

## ToS Routing Matrix

| Lane | Harness | Rule |
| --- | --- | --- |
| Automated implementers, scouts, verifiers | OpenCode / API-backed | Allowed; keep one writer per worktree |
| Interactive UI validation and visual judgment | Antigravity | Allowed; one human-driven conversation at a time |
| Batch or parallel Antigravity work | Antigravity | Forbidden |
| External automation of Antigravity conversations | Any | Forbidden |

`swarmInteractiveOnlyProviders: ["antigravity"]` makes the planner fail closed on a violating roster. Never bypass it by editing the plan by hand.

## Prompt Starter (Copy-Paste)

```text
Per-session /goal (mandatory)
- Objective: <GOAL>
- Target Worktree/Files: <WORKTREE_OR_PATHS>
- Hard Constraints: <CONSTRAINTS>
- Completion Evidence: <COMMANDS_OR_CHECKS_THAT_MUST_PASS>
Use native /goal <Instructions> for Antigravity, [/goal](slashCommand;goal) <Instructions> when rotating through ConversationService, and this structured Session /goal block for OpenCode or any harness that does not expand a leading /goal.

Use @pc-dev-workspace, @opencode-agent, and @antigravity-agent.

Repository: <REPO_PATH>
Scope: <ONE-OR-TWO-SENTENCES>

Before editing:
1. Read AGENTS.md, operator-words.md, _handoff/HANDOFF.md, and any active GOAL.md/TODO.md.
2. Run `node scripts/agent/inbox-watchdog.mjs --check` and read the ready packet, including its target-harness line.
3. Record any new human directive verbatim with record-prompt.mjs; record the numbered /goal with record-prompt.mjs --kind goal.
4. Do not mark /goal complete until every completion-evidence command exits 0.

Routing:
- OpenCode owns automated implementation, read-only scouts, and the edit: deny verifier.
- Antigravity owns interactive UI/visual checks only; one human-driven conversation, never a batch or parallel lane.
- If a packet asks Antigravity to automate or fan out, reject and reroute it to OpenCode.
- Keep one implementation writer per worktree; parallel writers use isolated git worktrees.

Execution:
- Pin and verify every model. Use `opencode-ctl.mjs --transport auto|http|cli` with an explicit repo scope.
- Write scratch files under .cache/; dispatch long builds as one tracked background job; do not poll it back-to-back.
- Write RESULT.md only after the completion-evidence commands exit 0.

Before handoff:
- Run npm test, npm run audit:docs, node scripts/agent/privacy-scan.mjs --repo ., and npm run pack:check.
- Archive the inbox packet and update _handoff/HANDOFF.md with the verifier verdict, ToS decisions, and residual risks.
- Return <= 15 verified bullets with exact commands and results.
```

## Notes

- Arm **one** `inbox-watchdog.mjs --wait` watcher; never add a polling loop beside it.
- Antigravity is interactive/single-user only; `conversations` self-rotation is its only rotation mechanism.
- Keep live IDs, links, and paths in untracked local state; use placeholders in this repository.
