# Skill Selection & Prompt Starter - Standalone Set

## Pick One Harness Skill

| Your harness | Import these skills | Notes |
| --- | --- | --- |
| OpenCode Desktop | [`pc-dev-workspace`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) + [`opencode-agent`](../../orchestrator/skills/opencode-agent/SKILL.md) | Use `opencode-ctl.mjs --transport auto|http|cli`; direct daemon control |
| Antigravity Desktop | [`pc-dev-workspace`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) + [`antigravity-agent`](../../orchestrator/skills/antigravity-agent/SKILL.md) | Interactive/single-user only; in-session self-rotation |
| Generic CLI harness | [`pc-dev-workspace`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) + the matching adapter under [`harness/adapters/generic/`](../../harness/adapters/generic/) | Same inbox, writer, verifier, and privacy rules |
| Any set with Drive | add [`project-drive-sync`](../../orchestrator/skills/project-drive-sync/SKILL.md) | Only if the project uses the strict seven-part raw `.md` Drive layout |

Do **not** import `t3-code-agent` for this set unless you actually connect T3. It would add a control plane that the standalone inbox does not need.

## What Each Skill Owns

- `pc-dev-workspace`: host-level Remote MCP discipline, one-plane budget, disk/git checks, rotation, recovery.
- `opencode-agent`: OpenCode daemon routes, `opencode api`, transport fallback, scoped interrupts, model pinning.
- `antigravity-agent`: read-only telemetry, ToS boundary, and the only allowed self-rotation path.
- `project-drive-sync`: one-way `code/` sync and freshness gates.

## Prompt Starter (Copy-Paste)

```text
Per-session /goal (mandatory)
- Objective: <GOAL>
- Target Worktree/Files: <WORKTREE_OR_PATHS>
- Hard Constraints: <CONSTRAINTS>
- Completion Evidence: <COMMANDS_OR_CHECKS_THAT_MUST_PASS>
Use native /goal <Instructions> for Antigravity, [/goal](slashCommand;goal) <Instructions> when rotating through ConversationService, and this structured Session /goal block for OpenCode or any harness that does not expand a leading /goal.

Use @pc-dev-workspace and @<opencode-agent|antigravity-agent|generic-harness-skill>.

Repository: <REPO_PATH>
Harness: <OpenCode|Antigravity|generic CLI>
Scope: <ONE-OR-TWO-SENTENCES>

Before editing:
1. Read AGENTS.md, operator-words.md, _handoff/HANDOFF.md, and any active GOAL.md/TODO.md.
2. Run `node scripts/agent/inbox-watchdog.mjs --check` and read the ready packet.
3. Record any new human directive verbatim with record-prompt.mjs; record the numbered /goal with record-prompt.mjs --kind goal.
4. Do not mark /goal complete until every completion-evidence command exits 0.

Execution:
- Keep one writer in this worktree; use read-only scouts and an edit: deny verifier.
- For OpenCode, use `opencode-ctl.mjs` with an explicit repo scope and pinned model; for Antigravity, stay in one interactive conversation and never automate a batch.
- Write scratch files under .cache/ and dispatch long builds as one tracked background job; do not poll it back-to-back.
- Write RESULT.md only after the completion-evidence commands exit 0.

Before handoff:
- Run npm test, npm run audit:docs, node scripts/agent/privacy-scan.mjs --repo ., and npm run pack:check.
- Archive the inbox packet and update _handoff/HANDOFF.md with evidence and residual risks.
- Return <= 15 verified bullets with exact commands and results.
```

## Notes

- Arm **one** `inbox-watchdog.mjs --wait` watcher for unattended reactive wakeups. Do not run a polling loop beside it.
- Antigravity is never an automated swarm or batch lane.
- Keep live paths and IDs in untracked local state; use placeholders in this repository.
