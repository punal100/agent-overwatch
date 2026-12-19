# Remote MCP Profile & Operational Hygiene

Owned by `pc-dev-workspace`. Load the standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) before applying these guardrails.

## 2-Tool Remote MCP Profile

Keep only `run_command` and `write_file` enabled on the self-hosted Remote MCP bridge; leave every other built-in tool denied. `read_image` is disabled/unreliable for delivering images to Web AI clients and is removed from the active profile; keep generic capability wording instead of depending on optional tools. The removed surface includes the job quartet (`start_job`, `get_job_output`, `list_jobs`, `stop_job`), `read_image`, `read_file`, `notify_user`, `git_*`, GUI/mouse/keyboard/window/clipboard, `browser_*`, `obsidian_*`, `agent_bootstrap`/`memory_*`/`prompt_*`, `get_system_info`, `list_directory`, `search_files`, `edit_file`, `list_processes`, `take_screenshot`, and `prevent_sleep`. This removes roughly `95%` of tool-schema bloat and avoids `git_*` single-writer overlap because normal `git` runs locally in the coding harness or inside one batched `run_command`.

- **One batched tool carries orientation and dispatch:** normal `git` read commands run inside the same batched `run_command` (disk, RAM, `git status`/`log`/`diff`, guards, inbox, log tails) alongside harness launches. Long launches are **auto-promoted to tracked background jobs** with a `job_id` and log path (`120s` synchronous cap, `900s` background timeout); keep the returned `job_id`, avoid wait loops, and collect it on the next wakeup. Keep dispatch scratch files in repo-local `.cache/` so workspace path guards never reject a run.
- **Strict 0-1 call-per-turn budget:** `0` remote calls while planning, discussing, or drafting prompts; `1` call to dispatch (`run_command`, then stop); `1` batched `run_command` for a wakeup/status check. Skip standalone `get_system_info` probes, avoid immediate or back-to-back polling, and trust clean `exit_code: 0` output without redundant re-verification.
- **Declared tools live in context:** if the 2-tool profile is declared, use it directly. If no control surface is declared, say so and ask the operator to reconnect or start a new chat; infer connectivity from declared `custom_mcp__*` tools instead of a shallow name scan because connectors mount under hashed prefixes in every mode.
- **Visual inspection workflow when UI/visual output exists:** the local T3/coding agents inspect full-resolution visual artifacts locally and archive bundles + `summary.md` to Drive `results/` (when the project uses Drive); the Web AI supervisor reads `summary.md`. When the Web AI supervisor needs direct image inspection, it MUST explicitly name and ask the operator which exact image filename(s)/Drive path(s) to paste into chat - never call disabled `read_image` and never base64-stream binaries over MCP stdout.
- **`write_file` stages small packets:** use it for one small packet or scratch file in repo-local `.cache/` so shell quoting never mangles Markdown or backticks.
- **Routine inner loop stays <5s:** `git diff --check`, privacy scan, targeted tests for touched modules, and verbatim `operator-words.md` check; heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates.

## Singular Reactive Inbox Watchdog (Opt-In Non-T3 Fallback Only)

When a non-T3 harness opts into `_handoff/inbox/`, keep one reactive inbox watchdog process rather than polling in chat:

- **Lock and watch scope:** guard with `.cache/inbox-watchdog.lock` (PID + heartbeat freshness + clean signal cleanup), watching `_handoff/inbox/*/PROMPT.md` at `0` idle LLM token cost while ignoring `_`- and `.`-prefixed directories (including `_handoff/inbox/_staging/`).
- **Quiescence gate:** enforce a default `30`-second packet-wide quiescence gate (`minPacketAgeSec: 30`, checking all companion files and blocking scratch `*.tmp`/`*.part` files) so in-progress copies or edits never trigger premature cron consumption.
- **Health reporting:** report watcher liveness and stale-ready counts (`stalePacketWarnSec: 300`) so supervisors detect dead workers and unconsumed packets immediately.
- **Two-step staging flow:** draft freely in `_handoff/inbox/_staging/<slug>/`, then promote atomically into `_handoff/inbox/<slug>/` with a `30s` recall undo window (or immediate send); direct manual copy-paste remains supported and is protected by the same `30s` settle gate.

In the T3 cockpit (`cockpit: "t3"`), keep this loop off; use native T3 threads and `schedule_task` instead.

## Windows PowerShell Backtick & UTF-8 Hygiene

- **PowerShell quoting (mandatory):** PowerShell treats the backtick as an escape character inside double-quoted strings (`"..."` and `@"..."@`), silently stripping Markdown inline-code backticks or turning them into control characters. Always pass prompts in single-quoted literals (`'...'`) or single-quoted here-strings (`@'...'@`); prefer single quotes over double-quoted `"..."` or `@"..."@`. When composing files, prefer `write_file` or file/stdin input modes.
- **UTF-8 console/pipe settings:** on Windows hosts using `pwsh.exe`, conditionally set persistent user environment variables `PYTHONUTF8=1` and `PYTHONIOENCODING=utf-8`, and prepend UTF-8 console/pipe initialization to `$PROFILE` so new child shells never fall back to `ibm437` or `cp1252`:
  ```powershell
  [Environment]::SetEnvironmentVariable("PYTHONUTF8", "1", "User")
  [Environment]::SetEnvironmentVariable("PYTHONIOENCODING", "utf-8", "User")
  $env:PYTHONUTF8 = "1"
  $env:PYTHONIOENCODING = "utf-8"
  [Console]::InputEncoding  = [System.Text.UTF8Encoding]::new($false)
  [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  $OutputEncoding           = [System.Text.UTF8Encoding]::new($false)
  ```
  Pass explicit `encoding="utf-8"` and `newline="\n"` when writing files from Python or Node.
- **Disk-first state:** recover cross-chat context from `_handoff/HANDOFF.md` and `.cache/*.json`, and read repository URLs from `package.json` or `git remote` rather than pasting private URL literals into tool arguments. Resolve version-managed CLIs (`fnm`/`nvm`) through `$PROFILE` or stable versioned binary paths.

## OS Drive, Compute Fence & Serialized Harnesses

- Protect OS-drive free space (`>= 25.0 GiB` floor); redirect `TEMP`, `TMP`, and build/package caches to gitignored scratch directories on the project data drive. Pause before deleting OS-drive or cache files until the size breakdown is shown and the operator approves.
- Keep one code-writing harness per working tree; companion lanes stay read-only or use isolated `git worktree` checkouts.
- When two repositories share one workstation's compute, CPU, or disk resources, declare an exclusive compute fence in `_handoff/HANDOFF.md` before dispatching expensive builds, renders, training, or syncs; pause the other project's heavy work and avoid saturating the same shared resource.
- In this area: use only declared `custom_mcp__*` tools, keep `.cache/` scratch files inside the repo, and treat any path-guard rejection as a signal to fix the input rather than probe disabled tools.
