# Rotate Sessions Safely Without Losing Context or Violating ToS

Rotate proactively when a focused milestone completes, session age reaches **1.5–3 hours**, or active context approaches **~200K tokens** (before forced compaction fires):

1. Commit verified changes atomically (`node scripts/agent/audit-guard.mjs --strict-diff` exits `0`).
2. Write a compact (`<= 60` line) `_handoff/HANDOFF.md`:
   ```bash
   node scripts/agent/inbox-watchdog.mjs --write-handoff --from handoff-note.md
   ```
3. Launch the successor session using the harness's official interface:
   - **OpenCode Desktop (v2):** The Web Orchestrator (or local operator) invokes `"" | opencode-cli run --auto --title "<STEP>: <goal>" "<bootstrap reading _handoff/HANDOFF.md>"` against OpenCode's shared local service.
   - **Antigravity Desktop:** External scripts never call `ConversationService`. Instead, **the outgoing Antigravity session itself** cancels its own background watchdog/timers and invokes `.agents/antigravity-self-rotate.ps1` (or `.sh`) from inside its own shell, passing explicit `projectId` (`$env:ANTIGRAVITY_PROJECT_ID`) and high-reasoning `model` so it never downgrades to `"flash"`.
