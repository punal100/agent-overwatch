---
name: opencode-agent
description: Web Orchestrator skill for supervising and steering OpenCode Desktop (v2) via its official local shared background service, Thin-Coordinator subagents, WAL-safe CLI inspection, and direct 1.5-3h HANDOFF.md session rotation.
---
# OpenCode Agent (Web Orchestrator Skill)

Tool-specific instructions for **OpenCode Desktop** (v2). Combine with `pc-dev-workspace`.

## Direct Live Dispatch & Session Rotation

OpenCode Desktop runs against an official local shared background service (`opencode service status` → `http://127.0.0.1:<port>`). CLI prompts stream live into the Desktop window without manual copy-paste:

1. **Launch a fresh focused session** from the repository directory (always pipe `"" |` in non-TTY shells so `run` receives immediate stdin EOF):
   ```powershell
   "" | & $cli run -m "<PROVIDER/MODEL#VARIANT>" --auto --title "<STEP-ID>: <short goal>" "<prompt>"
   ```
2. **Steer in-place (`-s <session_id>`)** *only* for `< 3`-strike nudges or transient stream-drop recovery within the same step:
   ```powershell
   "" | & $cli run -s <session_id> -m "<PROVIDER/MODEL#VARIANT>" --auto "<prompt>"
   ```
3. **Direct 1.5–3h / `~200K`-token rotation:** Check live token usage via `& $cli session export <session_id>`. At a verified commit boundary, write `_handoff/HANDOFF.md` (`node scripts/agent/inbox-watchdog.mjs --write-handoff`) and launch a brand-new `--title` session reading `_handoff/HANDOFF.md`. Never reuse `-s <session_id>` after `/goal` rule drift or multi-try context poisoning.

## Subagents & WAL-Safe Live Inspection

- **Thin Coordinator:** Primary `build` delegates scouting to `@explore` (`2–4` parallel), single-writer implementation slices to `@implementer` (or isolated `-w` git worktrees), and adversarial read-only verification (`edit: deny`) to `@verifier`. (Note: OpenCode v2 removed `@scout`.)
- **WAL-safe inspection:** Always inspect live turns via `& $cli session list` and `& $cli session export <session_id>` inside the repo working directory rather than raw `sqlite3 ?mode=ro` on `opencode.db` (because active turns reside in `opencode.db-wal` until checkpointed).
- **Security:** Never read `auth.json` or secret tables (`credential`, `env_secret`, `account`), and never open `opencode.db` read-write.
