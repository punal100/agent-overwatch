# Rotate Sessions Safely Without Losing Context or Violating ToS

Rotate on hard mechanical cutoffs instead of waiting for a feeling: **`>= 150` minutes** (2.5 h) wall clock, **`>= 800` context items**, **`>= 30` supervisor runs/wakeups**, or **`~200K` active tokens** (monitored via harness context usage before forced compaction) - whichever hits first. `node scripts/agent/overwatch.mjs wakeup --repo . --json` reports `sessionHealth.rotationDue` with the reasons that fired for the mechanical age/items/runs cutoffs, and `node scripts/agent/overwatch.mjs session-record --repo .` merges the telemetry record into `.cache/overwatch-session.json`; a `rotationDue: true` blocks new dispatch until the successor is live.

- **One authority:** A single `Main Coordinator Session` per project owns integration/merge order and the `_handoff/HANDOFF.md` topology, recording active sessions/roles/harnesses/worktrees under `Active Sessions & Harness Topology` and handing the full topology to its successor. Every session still runs its own `2-4` parallel read-only explorer/verifier subagents plus `<= 1` scoped writer per worktree.
- **Operator words gate (Priority #0):** Confirm the newest human directive is recorded verbatim in `docs/reference/requirements/operator-words.md` via `node scripts/agent/record-prompt.mjs` and committed as `docs(requirements): record P<NN> verbatim operator directive`; the file stays strictly human-only (`< 15 KB`) with no AI `/goal` walls or supervisor packets, and the rotation stops if the record is missing, paraphrased, or uncommitted.
- **Drive Freshness Gate:** Compare Drive `INDEX`, the live `code/` copy, and the newest `results/` bundle against local `HEAD`, dispatch the local harness to refresh one-way PC -> Drive (the Web AI never runs the sync itself), and only then rotate.
- **Schedule gate:** a T3 supervision schedule must already live on a **Dedicated T3 Cron Supervisor** thread that rediscovers the orchestrator through `t3_thread_list`. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator; a schedule bound to the rotating thread becomes an orphan after this procedure completes.
- **Explicit `modelSelection` gate:** the successor launch always carries an explicit `modelSelection` from `orchestrator_capabilities`. Bulk workers never inherit the high-tier orchestrator model by omission.

1. Land verified, clean commits (`node scripts/agent/audit-guard.mjs --strict-diff` exits `0`), and stop dispatching new waves once a cutoff has fired.
2. Write a compact (`<= 40` line) `_handoff/HANDOFF.md` with `HEAD`, landed decisions, open metrics, the exact next task, verification commands, the cron thread and schedule ids, and the current topology:
   ```bash
   node scripts/agent/inbox-watchdog.mjs --write-handoff --from handoff-note.md
   ```
3. Launch the successor session using the harness's official interface:
   - **T3 Code cockpit (MCP):** `t3_thread_launch` with `projectId`, a scoped `title`, a self-contained `message` pointing at the handoff, an explicit `modelSelection`, and a fresh `workspaceStrategy` worktree when the tree is shared. Record the new thread id before settling the predecessor (`t3_thread_organize`/`archive`). Then confirm the Dedicated Cron Supervisor rediscovers it on the next tick.
   - **OpenCode Desktop (v2):** The Web Orchestrator (or local operator) invokes single-quoted PowerShell dispatch (`$p = @'...'@; "" | opencode-cli run --auto --title '<STEP>: <goal>' $p`) against OpenCode's shared local service so Markdown inline-code backticks in the bootstrap prompt are never stripped or corrupted.
   - **Antigravity Desktop:** External scripts never call `ConversationService`. Instead, **the outgoing Antigravity session itself** cancels its own background watchdog/timers and invokes `.agents/antigravity-self-rotate.ps1` (or `.sh`) from inside its own shell, passing explicit `projectId` (`$env:ANTIGRAVITY_PROJECT_ID`), a high-reasoning `model` (so it never downgrades to `"flash"`), and a bootstrap prompt starting with `[/goal](slashCommand;goal) <Instructions>` (never plain `/goal <Instructions>`, so Antigravity registers the `/goal` slash command properly; both helper scripts also auto-normalize a leading `/goal`).
4. Verifier gate before resuming: an independent read-only adversarial verifier (`edit: deny`; high-reasoning model for milestone and release audits) re-runs the gates, checks `git diff` for vacuous tests, and reports `PASS`/`BLOCK` with `file:line` evidence. Completion stays blocked while any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker remains in the requirements, `TODO.md`, or the handoff.
5. Watch the first `25 min` of every new lane: a lane with no new commit, message, or log line is inspected, steered once, and relaunched from its last clean commit if the next `25` minutes are also silent.
6. Resume supervision with the generic skill-anchored prompt from `node scripts/agent/overwatch.mjs prompt --kind web-schedule --repo .`, not a hand-written wave prompt.

## Related Guides

- [Set Up a Dedicated T3 Cron Supervisor and Mechanical Self-Rotation](t3-self-rotation-and-cron.md)
- [Schedule Generic Web Supervision Wakeups](web-supervision-schedule.md)
- [Supervise Local Coding Harnesses from a Web AI](supervise-from-web-ai.md)
- [Why Dedicated Cron Threads and Mechanical Rotation Exist](../explanation/why-dedicated-cron-and-rotation.md)
