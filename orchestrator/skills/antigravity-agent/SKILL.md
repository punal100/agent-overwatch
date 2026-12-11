---
name: antigravity-agent
description: Web Orchestrator skill for read-only supervision of Antigravity Desktop sessions, Thin-Coordinator invoke_subagent enforcement, reactive inbox-watchdog.mjs wakeups, and strictly ToS-compliant in-session self-rotation via Antigravity's built-in conversations skill.
---
# Antigravity Agent (Web Orchestrator Skill)

Tool-specific instructions for **Antigravity Desktop**. Combine with `pc-dev-workspace`.

## Strict Terms-of-Service Boundary & In-Session Self-Rotation

- **External supervisor restrictions (non-negotiable):** Never use `agy -p` or `agy -i` to edit files or delegate execution; never read/scrape `ANTIGRAVITY_CSRF_TOKEN`, `ANTIGRAVITY_LS_ADDRESS`, or OAuth tokens; and never call `ConversationService` from outside Antigravity.
- **Official in-session self-rotation (`builtin/skills/conversations/SKILL.md`):**
  - Inside an active Antigravity session's own shell commands, Antigravity natively provides `ANTIGRAVITY_LS_ADDRESS`, `ANTIGRAVITY_CSRF_TOKEN`, `ANTIGRAVITY_CONVERSATION_ID`, and `ANTIGRAVITY_PROJECT_ID`.
  - When rotating (`1.5–3h`, focused goal complete, or `~200K–220K` tokens before ~500K `SYSTEM:CHECKPOINT` compaction), **the Antigravity session itself** writes `_handoff/HANDOFF.md`, cancels its own watchdog/`schedule` tasks, and runs `.agents/antigravity-self-rotate.ps1` (Windows PowerShell) or `.agents/antigravity-self-rotate.sh` (POSIX) from its own shell, passing:
    - `"projectId"` = `$env:ANTIGRAVITY_PROJECT_ID` / `$ANTIGRAVITY_PROJECT_ID` (required because `ConversationService` does not auto-infer the project);
    - `"model"` = explicit active high-reasoning model ID or `"pro"` (**never omit `"model"`**, which defaults to `"flash"`);
    - `"title"` and `"prompt"` bootstrapping the successor Thin-Coordinator session from `_handoff/HANDOFF.md`.

## Thin Coordinator (`invoke_subagent`) & Reactive Watchdog

- **Subagent delegation:** Main Antigravity sessions delegate all multi-file scouting (`> 2` files), builds/tests, implementation slices, and audits to `invoke_subagent` (steering via `send_message`; `2–4` parallel read-only scouts/verifiers, `1` writer at a time).
- **Reactive inbox wakeup:** Arm one background `run_command` running `node scripts/agent/inbox-watchdog.mjs --wait --timeout-sec 1800` (`0` tokens while idle; ~1–2s `<SYSTEM_MESSAGE>` wakeup on atomic packet arrival) plus at most one hourly `0 * * * *` dead-man's `schedule` fallback.
- **Read-only SQLite audit (`?mode=ro`):** Inspect `conversation_summaries.db` (including `WHERE parent_conversation_id = ?` to confirm subagents are being used) and stream bounded tails of `.system_generated/logs/transcript.jsonl` to monitor `input_tokens + cache_read_tokens` and `SYSTEM:CHECKPOINT` compactions without recursively listing `brain/<id>/`.
