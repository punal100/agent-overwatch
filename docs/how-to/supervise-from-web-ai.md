# Supervise Local Coding Harnesses from a Web AI

1. **Import the Orchestrator skills:** Import the four skill files under [`../../orchestrator/skills/`](../../orchestrator/README.md) into your Web AI assistant's Skills Manager (`pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`) and replace `<DRIVE_PROJECTS_FOLDER_ID>` and `<PROVIDER/MODEL#VARIANT>` with your workspace identifiers.
2. **Pin a 1-line Saved Instruction for turn-1 Remote MCP discovery:** Because Web AI routers mount Remote MCP connectors under hashed prefixes (`custom_mcp__*:list_devices`) and only expand full skill bodies after trigger matching, add one standing instruction in your Web AI global settings:
   ```text
   Remote MCP (Desktop Commander) is connected under hashed custom_mcp__* tools in both Chat and Task modes; always call list_devices before ever claiming local PC access is unavailable or handing off manual terminal scripts.
   ```
3. **Split Chat Mode (deep reasoning) from Task Mode (scheduled wakeups):**
   - Use **Chat Mode** on your highest-reasoning model tier for architecture design, hard debugging, direct Remote MCP repository operations, adversarial `git diff` / pixel audits, and authoring zero-ambiguity `_handoff/inbox/` task packets without agent-loop thinking-token rationing.
   - Use **Task Mode** strictly as the lightweight autonomous cron/watchdog runner: kick off a focused local coding session (via `opencode-cli run` for OpenCode, or a `/goal` bootstrap in Antigravity Desktop) and schedule a one-off wakeup at `now + 5 minutes` using [`../../orchestrator/workflows/scheduled-wakeup.md`](../../orchestrator/workflows/scheduled-wakeup.md).
4. **Verify & stop cleanly:** On each 5-minute wakeup, run one consolidated read-only inspection script, cross-check diffs and uploaded Drive `results/` pixels independently, and stop chaining wakeups as soon as the milestone finishes.
