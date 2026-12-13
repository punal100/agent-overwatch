# Example Sets: Choose Your Cockpit

Three ready-to-use starting points. Each set contains a short README, an `AGENTS.md`, a `.agent-harness.json`, and a skill-selection/prompt guide. Copy the set that matches the tools you actually run; do not merge all three.

| Example set | Best for | T3 native messaging/scheduling | Inbox boilerplate | Swarm overlay |
| --- | --- | --- | --- | --- |
| [`theo-t3-recommended/`](theo-t3-recommended/README.md) | Theo T3 Code as the cockpit (**Recommended**) | Yes: threads, worktrees, cross-session messages, scheduled wakeups, PR watches | **Not needed** | Demand-driven, enabled |
| [`single-harness-non-t3/`](single-harness-non-t3/README.md) | One local harness without T3 (OpenCode, Antigravity, or any generic CLI) | No | **Required** | Off by default |
| [`combined-harness-non-t3/`](combined-harness-non-t3/README.md) | Two or more non-T3 harnesses, e.g. OpenCode + Antigravity | No | **Required** as the cross-harness bridge | Demand-driven, enabled with ToS separation |

## Recommended: Theo T3 Code

Use [`theo-t3-recommended/`](theo-t3-recommended/README.md) when T3 Code is available. T3 gives the supervisor native threads, server-assigned git worktrees, cross-provider messaging, completion callbacks, context transfer, native schedules, and PR watches. The governance layer stays in `agent-overwatch`: verbatim operator words, single-writer discipline, read-only scouts, verifier gates, privacy scanning, and release checks.

The pure T3 set intentionally has **no blocking `inbox-watchdog.mjs --wait` loop and no `_handoff/inbox/` file-drop polling**. A `schedule_task` with `bindToCurrentThread: true` and `freshSession: true` runs one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json` per wakeup, then reads `_handoff/HANDOFF.md` and the operator words. That replaces the inbox loop for this cockpit.

## Optional Compatibility Boilerplate

`inbox-watchdog.mjs` blocking wait loops and `_handoff/inbox/` atomic packet polling are **optional compatibility features**, preserved for standalone and combined non-T3 harnesses. They are still useful when:

- No T3 MCP/CLI is available, so the Web AI must wake the local harness through a file drop.
- A non-T3 harness (OpenCode, Antigravity, a generic CLI) must receive work from a supervisor that cannot message a thread directly.
- A human wants an auditable on-disk queue even though a native messaging path exists.

They are **not** a requirement of `agent-overwatch`, and a pure T3 workflow should not run them. The base invariants (`operator-words.md`, single-writer-per-worktree, read-only scouts, verifier gate, privacy scan) apply in every set.

## Rules for Every Set

- Replace `<REPO_PATH>`, `<PROJECT_ID>`, `<thread-id>`, `<provider-id>`, and `<model-slug>` with your own values in **untracked** local state. Never commit real environment IDs, T3 Connect URLs, machine hostnames, Drive IDs, or private model/router flags.
- Keep one implementation writer per working tree. Use isolated worktrees for parallel writers.
- Keep Antigravity interactive and single-user; never route automated batch/swarm lanes to it.
- Run `node scripts/agent/overwatch.mjs doctor` after installing the helpers, and the repository gates before every handoff.
- The examples are starting points, not an installer. See [`../docs/tutorials/quickstart.md`](../docs/tutorials/quickstart.md) and the skills under [`../orchestrator/skills/`](../orchestrator/README.md).
