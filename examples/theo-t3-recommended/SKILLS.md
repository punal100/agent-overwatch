# Skill Selection & Prompt Starter - T3 Code Set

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
- `supervisor-workflows`: semantic intent routing to the progressive-disclosure references (`pre-live-audit`, `supervision-check`, `research-and-plan`, `hourly-wakeup`, `unattended-wakeup`, `deep-compliance-audit`, `init-t3-supervisor`) using generic `Skills` terminology and version-neutral `agent-harness` gates; session handoffs and 12-15 wakeup rollovers route directly to `web-session-handoff`.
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
T3 Code natively supports /goal on OpenCode, Codex, and Claude: prefix /goal <pointer> (<=500 chars, <4,000 max) with Objective, Target Files, Constraints, Completion Conditions; keep one run across /goal pause, /goal resume, /goal clear. Antigravity uses native /goal <Instructions>; rotations through ConversationService use [/goal](slashCommand;goal) <Instructions>.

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
- Use read-only scouts; keep one writer per worktree. Skip per-branch read-only verifiers on <=5 files, doc/comment-only, conflict syncs, and R2+ fixups; merge on green compiled/targeted tests, with one task-first L3 read-only review (`edit: deny`) at milestone/release/UI blocking ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments/doc phrasing).
- Communicate with t3_thread_send (auto|queue|steer|restart), read incrementally, and use notifyOnCompletion/outputSchema for callbacks.
- Wait once with t3_thread_wait. If it returns `next` on timeout, end the turn and follow it on the next wakeup. Do not poll; zero Start-Sleep/t3_thread_wait polling loops.
- Schedule supervision from one root-bound **Always-ON 15m Single T3-Side Skeptical Supervisor** thread (launched with an explicit `modelSelection`, `workspaceStrategy: { type: "root" }`, pinned `projectId`): `everyMs: 900000` always-ON with `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, flexible model lock (100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers), `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`, zero-sleep; each tick calls `t3_thread_list(projectId=..., includeSubagents=true)`, reads HANDOFF + operator words, runs one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json`, doubts every PASS, steers once when actionable, and ends the turn. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator; never spawn a duplicate. Initialize via `init-t3-supervisor`.
- Apply lean mechanics: inner loop (`<5s`) `git diff --check`, privacy scan, targeted tests, verbatim operator-words check; heavy `audit --strict`, `doctor --strict`, Diataxis, Drive workspace scans only at explicit milestone/release. Worktrees: `<=3` disjoint vertical slices, single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when separate frontend/backend or multiple remote build queues exist, clean `.cache/briefs/`. Rotation at `>= 150` minutes / `>= 800` items / `>= 30` runs / `~200K` tokens / `SESSION_COMPACTED`, but no mid-wave rotation while child workers run (drain active wave first; confirm successor `running` via `--successor-running true` before settle).
- Fresh-artifact proof: content-anchored (`git ls-files` tracked-source mtime <= binary mtime excluding generated build manifests plus `.cache/build-stamp.json` input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA).
- Do not arm inbox-watchdog.mjs --wait or poll _handoff/inbox/ in this T3 set.

Before handoff:
- Inner loop per commit/merge: `git diff --check`, `node scripts/agent/privacy-scan.mjs --repo .`, targeted tests for touched modules, and verbatim `operator-words.md` check.
- Run `npm test`, `npm run audit:docs`, and `npm run pack:check` only at explicit milestone/release (Drive workspace scans also milestone/release only).
- Record fresh-artifact evidence, fast-ship verifier verdict (when applicable), roster, and residual risks in `_handoff/HANDOFF.md` (`<= 40` lines).
- Return <= 15 verified bullets with exact commands and results.
```

## Notes

- Use `swarm-plan.mjs --phase` and `--pressure` from live `t3_environment_read`; do not invent a fixed lane count.
- Antigravity is interactive-only. Never place it in an automated swarm lane.
- Keep live environment links and IDs in untracked `.cache/` or local state, never in this repository.
