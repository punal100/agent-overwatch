# Supervise Local Coding Harnesses from a Web AI

1. **Import the Orchestrator skills:** Import the four skill files under [`../../orchestrator/skills/`](../../orchestrator/README.md) into your Web AI assistant's Skills Manager (`pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`) and replace `<DRIVE_PROJECTS_FOLDER_ID>` and `<PROVIDER/MODEL#VARIANT>` with your workspace identifiers.
2. **Pin a 1-line Saved Instruction for turn-1 Remote MCP discovery:** Because Web AI routers mount Remote MCP connectors under hashed prefixes (`custom_mcp__*:list_devices`) and only expand full skill bodies after trigger matching, add one standing instruction in your Web AI global settings:
   ```text
   Remote MCP (Desktop Commander) is connected under hashed custom_mcp__* tools in both Chat and Task modes; always call list_devices before ever claiming local PC access is unavailable or handing off manual terminal scripts.
   ```
3. **Configure Remote MCP & Windows UTF-8 shell hygiene once:** Eliminate `Path not allowed` shell fallbacks, repeated Web UI confirmation prompts on read-only checks, 50-line write chunking, and Windows `ibm437`/`cp1252` pipe encoding crashes before starting supervision:
   - Set Remote MCP `allowedDirectories` to your top-level projects root (for example `["/path/to/workspace"]`) while keeping OS system and user-profile credential folders excluded, so `read_file`, `read_multiple_files`, `list_directory`, and `start_search` (`readOnlyHint: true`) execute without confirmation prompts.
   - Raise Remote MCP `fileWriteLineLimit` from `50` to `1000` (`fileReadLineLimit: 1000`).
   - On Windows hosts using `pwsh.exe`, set persistent user environment variables `PYTHONUTF8=1` and `PYTHONIOENCODING=utf-8`, and prepend UTF-8 console/pipe initialization to `$PROFILE` so newly spawned `start_process` child shells never fall back to `ibm437` or `cp1252` before daemon restarts:
     ```powershell
     [Environment]::SetEnvironmentVariable("PYTHONUTF8", "1", "User")
     [Environment]::SetEnvironmentVariable("PYTHONIOENCODING", "utf-8", "User")

     # Prepend to $PROFILE:
     $env:PYTHONUTF8 = "1"
     $env:PYTHONIOENCODING = "utf-8"
     [Console]::InputEncoding  = [System.Text.UTF8Encoding]::new($false)
     [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
     $OutputEncoding           = [System.Text.UTF8Encoding]::new($false)
     ```
4. **Split Chat Mode (deep reasoning) from Task Mode (scheduled wakeups):**
   - Use **Chat Mode** on your highest-reasoning model tier for architecture design, hard debugging, direct Remote MCP repository operations, adversarial `git diff` / pixel audits, and authoring zero-ambiguity `_handoff/inbox/` task packets without agent-loop thinking-token rationing.
   - Use **Task Mode** strictly as the lightweight autonomous cron/watchdog runner: kick off a focused local coding session (via `opencode-cli run` for OpenCode, or a `/goal` bootstrap in Antigravity Desktop) and schedule a one-off wakeup at `now + 5 minutes` using [`../../orchestrator/workflows/scheduled-wakeup.md`](../../orchestrator/workflows/scheduled-wakeup.md).
5. **Verify & stop cleanly:** On each 5-minute wakeup, run one consolidated `< 2.5s` read-only inspection script (using negative tail offsets such as `offset: -40` if polling a longer job via `read_process_output`), cross-check diffs and uploaded Drive `results/` pixels independently, and stop chaining wakeups as soon as the milestone finishes.
