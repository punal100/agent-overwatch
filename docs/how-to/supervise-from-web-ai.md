# Supervise Local Coding Harnesses from a Web AI

1. **Import the Orchestrator skills:** Import the four skill files under [`../../orchestrator/skills/`](../../orchestrator/README.md) into your Web AI assistant's Skills Manager (`pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`) and replace `<DRIVE_PROJECTS_FOLDER_ID>` and `<PROVIDER/MODEL#VARIANT>` with your workspace identifiers.
2. **Pin a 1-line Saved Instruction for turn-1 Remote MCP discovery:** Because Web AI routers mount custom Remote MCP connectors under hashed prefixes (`custom_mcp__*:get_system_info`) and only expand full skill bodies after trigger matching, add one standing instruction in your Web AI global settings:
   ```text
   Self-hosted Remote MCP (LocalPC / gemini-pc-agent) is connected under hashed custom_mcp__* tools in both Chat and Task modes; always call get_system_info before ever claiming local PC access is unavailable or handing off manual terminal scripts.
   ```
3. **Configure self-hosted Remote MCP (`gemini-pc-agent`) & Windows shell hygiene once:** Eliminate unnecessary Web UI confirmation prompts, token-refresh disconnects, PowerShell backtick corruption, and Windows `ibm437`/`cp1252` pipe encoding crashes before starting supervision:
   - Scope `security.access_scope.allowed_projects` to your top-level projects root (keeping OS system files and user-profile credential folders excluded) and run with default OAuth 2.1 + PKCE S256 (`auth.mode = "oauth"` with `auth.oauth_refresh_grace_seconds = 60` so parallel cloud refreshes never trigger spurious replay revocations).
   - Prefer `readOnlyHint: true` tools (`read_file`, `list_directory`, `search_files`, `git_status`, `git_diff`, `get_system_info`, `list_processes`, `read_image`) over `run_command` so Web AI clients avoid confirmation prompts, and use `start_job` + `get_job_output` for long builds or benchmarks (`120s` sync `run_command` / `900s` background timeout, zero monthly call quota).
   - **Windows PowerShell backtick-quoting safety:** Always wrap prompts or command strings containing Markdown inline-code backticks in single-quoted literals (`'...'` or `@'...'@`), never double-quoted `"..."` / `@"..."@`.
   - On Windows hosts using `pwsh.exe`, set persistent user environment variables `PYTHONUTF8=1` and `PYTHONIOENCODING=utf-8`, and prepend UTF-8 console/pipe initialization to `$PROFILE` so newly spawned child shells never fall back to `ibm437` or `cp1252`:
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
   - Use **Task Mode** strictly as the lightweight autonomous cron/watchdog runner: kick off a focused local coding session (via `opencode-cli run` for OpenCode, or a `/goal` bootstrap in Antigravity Desktop) and attach a supervision schedule using [`../../orchestrator/workflows/scheduled-wakeup.md`](../../orchestrator/workflows/scheduled-wakeup.md). **Gemini Web limitation:** Gemini Web cannot self-chain schedulers—it only supports either a single one-time schedule or a **never-expiring recurring schedule with a 1-hour minimum interval**, so default to a recurring 1-hour never-expiring schedule on Gemini Web (use shorter 5–15 minute intervals only on platforms that natively support sub-hourly recurring or self-chained schedules).
5. **Verify & stop cleanly:** On each scheduled wakeup, run one consolidated read-only inspection script via `run_command` (or `start_job` + `get_job_output` for long runs), inspect local screenshots with `read_image` and archived Drive `results/` full-res pixels via `gws drive +upload` + `view_file`, and pause or disable the active supervision schedule cleanly as soon as the milestone finishes.
