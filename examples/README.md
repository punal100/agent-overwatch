# Example Sets: Choose Your Cockpit

Three ready-to-use starting points. Each set contains a short README, an `AGENTS.md`, a `.agent-harness.json`, and a skill-selection/prompt guide. Copy the set that matches the tools you actually run; do not merge all three.

| Example set | Best for | T3 native messaging/scheduling | Inbox boilerplate | Swarm overlay |
| --- | --- | --- | --- | --- |
| [`theo-t3-recommended/`](theo-t3-recommended/README.md) | Theo T3 Code as the cockpit (**Recommended**) | Yes: threads, worktrees, cross-session messages, scheduled wakeups, PR watches | **Not needed** | Demand-driven, enabled |
| [`single-harness-non-t3/`](single-harness-non-t3/README.md) | One local harness without T3 (OpenCode, Antigravity, or any generic CLI) | No | **Required** | Disabled unless enabled |
| [`combined-harness-non-t3/`](combined-harness-non-t3/README.md) | Two or more non-T3 harnesses, e.g. OpenCode + Antigravity | No | **Required** as the cross-harness bridge | Demand-driven, enabled with ToS separation |

## Recommended: Theo T3 Code

Use [`theo-t3-recommended/`](theo-t3-recommended/README.md) when T3 Code is available. T3 gives the supervisor native threads, server-assigned git worktrees, cross-provider messaging, completion callbacks, context transfer, native schedules, and PR watches. The governance layer stays in `agent-overwatch`: verbatim operator words, single-writer discipline, read-only scouts, verifier gates, privacy scanning, and release checks.

The pure T3 set intentionally has **no blocking `inbox-watchdog.mjs --wait` loop and no `_handoff/inbox/` file-drop polling**. Supervision runs on the root-bound **Always-ON 15m Single T3-Side Skeptical Supervisor** thread (own thread, `everyMs: 900000`, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`): it pins `projectId` in `t3_thread_list(projectId=..., includeSubagents=true)` and `Active Sessions & Harness Topology`, runs one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json` against `_handoff/HANDOFF.md` and the operator words, and ends the tick. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator - that hijacks the live thread and orphans the schedule after rotation. Initialize it via [`init-t3-supervisor`](../orchestrator/skills/supervisor-workflows/references/init-t3-supervisor.md). That replaces the inbox loop for this cockpit.

## Optional Compatibility Boilerplate

`inbox-watchdog.mjs` blocking wait loops and `_handoff/inbox/` atomic packet polling are **optional compatibility features**, preserved for standalone and combined non-T3 harnesses. They are still useful when:

- No T3 MCP/CLI is available, so the Web AI must wake the local harness through a file drop.
- A non-T3 harness (OpenCode, Antigravity, a generic CLI) must receive work from a supervisor that cannot message a thread directly.
- A human wants an auditable on-disk queue even though a native messaging path exists.

They are **not** a requirement of `agent-overwatch`, and a pure T3 workflow should not run them. The base invariants (`operator-words.md`, single-writer-per-worktree, read-only scouts, verifier gate, privacy scan) apply in every set.

## Rules for Every Set

- Replace `<REPO_PATH>`, `<PROJECT_ID>`, `<thread-id>`, `<provider-id>`, and `<model-slug>` with your own values in **untracked** local state. Never commit real environment IDs, T3 Connect URLs, machine hostnames, Drive IDs, or private model/router flags.
- Keep one implementation writer per working tree. Use isolated worktrees for parallel writers, and keep the `2-4` parallel lane floor on multi-file waves with a `25 min` stall watchdog on every lane.
- Pass an explicit `modelSelection` on every `delegate_task`, `t3_thread_launch`, and `schedule_task`; never let a bulk lane inherit the orchestrator's high-tier model.
- Rotate at the mechanical cutoffs (`>= 150` minutes / `>= 800` items / `>= 30` runs / `~200K` tokens), and gate every merge behind an independent read-only adversarial verifier (`edit: deny`).
- Keep Antigravity interactive and single-user; never route automated batch/swarm lanes to it.
- Run `node scripts/agent/overwatch.mjs doctor` after installing the helpers, and the repository gates before every handoff.
- The examples are starting points, not an installer. See [`../docs/tutorials/quickstart.md`](../docs/tutorials/quickstart.md) and the skills under [`../orchestrator/skills/`](../orchestrator/README.md).
- For Web AI supervision, use the progressive-disclosure [`supervisor-workflows`](../orchestrator/skills/supervisor-workflows/SKILL.md) skill (semantic `references/` playbooks, generic `Skills` terminology, version-neutral `agent-harness` gates) as the primary path; runtimes without skill loading can fall back to the copy-paste Web AI supervision prompts (interactive checks, handoffs, operator-gated schedules, and unattended runs with T3 peer review) in [`../orchestrator/workflows/web-supervisor-prompts.md`](../orchestrator/workflows/web-supervisor-prompts.md) and [`../docs/how-to/web-supervisor-prompts.md`](../docs/how-to/web-supervisor-prompts.md). Keep raw `.md` Drive `INDEX.md` (with mandatory `docs/`) and living docs a strict `<=1-page pointer map` with modular subfolder docs (`docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`).
