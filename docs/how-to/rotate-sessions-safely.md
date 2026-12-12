# Rotate Sessions Safely Without Losing Context or Violating ToS

Rotate proactively when a focused milestone completes, session age reaches **1.5–3 hours**, or active context approaches **~200K tokens** (before forced compaction fires):

- **One authority:** A single `Main Coordinator Session` per project owns integration/merge order and the `_handoff/HANDOFF.md` topology, recording active sessions/roles/harnesses/worktrees under `Active Sessions & Harness Topology` and handing the full topology to its successor. Every session still runs its own `2-4` parallel read-only explorer/verifier subagents plus `<= 1` scoped writer per worktree.
- **Operator words gate (Priority #0):** Confirm the newest human directive is recorded verbatim in `docs/reference/requirements/operator-words.md` via `node scripts/agent/record-prompt.mjs` and committed as `docs(requirements): record P<NN> verbatim operator directive`; the file stays strictly human-only (`< 15 KB`) with no AI `/goal` walls or supervisor packets, and the rotation stops if the record is missing, paraphrased, or uncommitted.
- **Drive Freshness Gate:** Compare Drive `INDEX`, the live `code/` copy, and the newest `results/` bundle against local `HEAD`, dispatch the local harness to refresh one-way PC -> Drive (the Web AI never runs the sync itself), and only then rotate.

1. Land verified, clean commits (`node scripts/agent/audit-guard.mjs --strict-diff` exits `0`).
2. Write a compact (`<= 60` line) `_handoff/HANDOFF.md`:
   ```bash
   node scripts/agent/inbox-watchdog.mjs --write-handoff --from handoff-note.md
   ```
3. Launch the successor session using the harness's official interface:
   - **OpenCode Desktop (v2):** The Web Orchestrator (or local operator) invokes single-quoted PowerShell dispatch (`$p = @'...'@; "" | opencode-cli run --auto --title '<STEP>: <goal>' $p`) against OpenCode's shared local service so Markdown inline-code backticks in the bootstrap prompt are never stripped or corrupted.
   - **Antigravity Desktop:** External scripts never call `ConversationService`. Instead, **the outgoing Antigravity session itself** cancels its own background watchdog/timers and invokes `.agents/antigravity-self-rotate.ps1` (or `.sh`) from inside its own shell, passing explicit `projectId` (`$env:ANTIGRAVITY_PROJECT_ID`), high-reasoning `model` (so it never downgrades to `"flash"`), and a bootstrap prompt starting with `[/goal](slashCommand;goal) <Instructions>` (never plain `/goal <Instructions>`, so Antigravity registers the `/goal` slash command properly; both helper scripts also auto-normalize a leading `/goal`).
