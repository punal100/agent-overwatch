# Combined Non-T3 Harnesses (OpenCode + Antigravity)

Use this set when two or more local harnesses run without T3 Code, for example OpenCode for automated implementation and Antigravity for interactive UI judgment. The inbox is the **cross-harness bridge** and is required here. Automated parallel work stays on OpenCode/API-backed providers; Antigravity stays single-user and interactive.

## Files in This Set

| File | Purpose |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Cross-harness packet bridge, single-writer rules, ToS routing, recovery and gates |
| [`.agent-harness.json`](.agent-harness.json) | T3 off, OpenCode transport auto, demand-driven swarm with Antigravity excluded from automation |
| [`SKILLS.md`](SKILLS.md) | Import list, ToS matrix, and a copy-paste prompt starter |

## Setup

1. Copy `AGENTS.md` and `.agent-harness.json` into your repository root; merge keys if a config already exists.
2. Install the helpers with `agent-overwatch init --cockpit all` (omitting `--cockpit` also reads `cockpit` from an existing `.agent-harness.json`), or copy `harness/tools/*.mjs` into `scripts/agent/`.
3. Import `pc-dev-workspace`, `opencode-agent`, and `antigravity-agent` into your Web AI; add `project-drive-sync` only if the project uses Drive.
4. Run `node scripts/agent/overwatch.mjs doctor --repo .`, `node scripts/agent/overwatch.mjs verify --repo .`, and `node scripts/agent/overwatch.mjs wakeup --repo . --json`.
5. Arm exactly one reactive watcher: `node scripts/agent/inbox-watchdog.mjs --wait`.

## How Work Flows

- The supervisor writes an atomic packet in `_handoff/inbox/<task-id>/` with a **target harness** line (`opencode`, `antigravity`, or a read-only scout role) and the acceptance commands.
- OpenCode consumes automated implementation/scout/verifier packets through its repo-scoped daemon control.
- Antigravity consumes only interactive, human-attended packets. It is never a batch or swarm lane.
- One implementation writer per worktree. Parallel writers use isolated `git worktree` checkouts.
- A verifier (`edit: deny`) checks the diff, tests, and fidelity before the packet is archived and the handoff updated.

## ToS Separation (Hard Rule)

| Work | Harness | Allowed? |
| --- | --- | --- |
| Automated implementers, scouts, verifiers | OpenCode or another API-backed provider | Yes |
| Interactive UI validation, visual judgment, human-driven exploration | Antigravity, one conversation at a time | Yes |
| Batch or parallel Antigravity lanes | Antigravity | **Never** |
| External automation of Antigravity conversations | Any | **Never** |

`swarmInteractiveOnlyProviders: ["antigravity"]` enforces the same rule in the planner: an Antigravity implementer/scout/verifier lane fails closed with `SWARM_TOS_VIOLATION`.

If T3 becomes available, switch to [`../theo-t3-recommended/`](../theo-t3-recommended/README.md). Native T3 threads and schedules replace the inbox loop for that cockpit.

See [`../README.md`](../README.md) for the comparison and [`../../orchestrator/skills/pc-dev-workspace/SKILL.md`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) for the base operating manual.
