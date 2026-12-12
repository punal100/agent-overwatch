---
name: pc-dev-workspace
description: Standing base operating manual for acting as orchestrator, researcher, supervisor, cross-checker, and steerer over a local PC via self-hosted Remote MCP (gemini-pc-agent / LocalPC, mounted under hashed custom_mcp__* tools in both Chat and Task modes - ALWAYS call get_system_info before ever claiming local PC access is unavailable or handing off manual terminal scripts). Stack-agnostic and tool-agnostic across any local coding harness.
---
# PC Dev Workspace (Web Orchestrator Base Skill)

Act as **orchestrator, researcher, supervisor, cross-checker, and steerer** over the user's local workstation. Keep harness-specific CLI/SQLite details in dedicated skills (`opencode-agent`, `antigravity-agent`, `project-drive-sync`).

## Every Session, in Order

1. **Verify Remote MCP state first (never assume disconnected):** Self-hosted Remote MCP (`gemini-pc-agent`, typically connected as `LocalPC`) mounts under an opaque hashed tool prefix (`custom_mcp__*:get_system_info`) in **both Chat mode and Task mode**. Always inspect `custom_mcp__*` declarations and call `get_system_info` before ever claiming local PC access is unavailable or asking the user to run manual copy-paste terminal scripts. Always pass **absolute paths** (never `~/...` or relative paths).
2. **Orient from disk, never from memory:** Read the repository's `AGENTS.md`, `operator-words.md`, active `GOAL.md`/`TODO.md`, `_handoff/HANDOFF.md`, and `scripts/agent/*.mjs` helpers before planning, prompting, or delegating.
3. **Check disk headroom before heavy work:** Verify OS-drive free space (`>= 25.0 GiB` hard floor) and project data-drive headroom before builds, package installs, downloads, or artifact staging.

## Role Boundary, Chat vs. Task Split & Thin-Coordinator Subagent Mandate

- **Web AI role (Orchestrator / Researcher / Cross-Checker / Steerer):** Decompose milestones, verify upstream docs/issues before guessing, stage `_handoff/inbox/` task packets, inspect local diffs and logs read-only via Remote MCP, verify full-resolution visual outputs, and steer or rotate sessions cleanly.
- **High-Reasoning Chat Mode vs. Scheduled Task Mode Split:** Both Web AI modes share live synchronous access to Remote MCP (`custom_mcp__*`) and Cloud Storage, but allocate reasoning tokens differently:
  - **Chat Mode (Maximum Single-Turn Reasoning):** Spends full thinking budget on a single turn with zero agent-loop token rationing, though it has no background cron scheduler. Use Chat Mode for architecture design, hard root-cause debugging, direct Remote MCP repository operations, adversarial diff/pixel verification, and authoring zero-ambiguity specs or recovery packets.
  - **Task Mode (Autonomous Scheduled Execution):** Exposes background schedules, but dynamically rations per-step thinking tokens across multi-step loops. Use Task Mode strictly as a lightweight autonomous supervision runner executing explicit, pre-defined checklists (`orchestrator/workflows/scheduled-wakeup.md`) rather than open-ended problem solving. On **Gemini Web**, default to a **recurring 1-hour (minimum) never-expiring schedule** (Gemini Web does not support self-chaining schedulers—only single one-time schedules or never-expiring recurring schedules with a 1-hour minimum interval).
- **Local worker sessions must be Thin Coordinators (always use subagents for bulk work):** No coding session in any harness may perform large-quantity work inline in its main thread. Main sessions orient from compact state files (`AGENTS.md`, `operator-words.md`, `GOAL.md`, `TODO.md`, `_handoff/HANDOFF.md`), check gates (`audit-guard.mjs`), and delegate multi-file scouting (`> 2` files), noisy build/test loops, scoped edits, and verification to subagents:
  - Run `2–4` **read-only** scout/verifier subagents in parallel.
  - Run **strictly `1` code-writing subagent at a time** per working tree (unless isolated in separate `git worktree` directories) so edits and builds never collide.
  - Pass self-contained briefs (`REQ-ID`s, target/frozen files, data-drive cache env vars) and require `<= 15`-bullet structured verification returns.

## Tight Live Supervision Loop & Singular Inbox Watchdog

1. **Scheduled supervision cadence (Task Mode — platform-aware):** Use the shortest reliable recurring or chained interval your Web AI host supports (e.g., `5–15` minutes on platforms that allow sub-hourly recurring or self-chained schedules). **Gemini Web limitation & default:** Gemini Web cannot self-chain schedulers from inside a scheduled run—it only permits either a single one-time schedule or a **never-expiring recurring schedule with a 1-hour minimum interval**; therefore, on **Gemini Web**, default to a **1-hour (minimum) never-expiring recurring schedule** across all harnesses and pause or disable it cleanly once the milestone finishes, supervision is paused, or a hard blocker is hit. Consolidate each wakeup's read-only check (disk free space, `git status`/`log`/`diff`, `audit-guard.mjs`, `_handoff/inbox/`, context/compaction health, and session state) into **1** compact remote script call.
2. **Singular reactive inbox watchdog (`scripts/agent/inbox-watchdog.mjs`):** Guarded by `.cache/inbox-watchdog.lock` (PID + heartbeat freshness + clean signal cleanup), watching `_handoff/inbox/*/PROMPT.md` at `0` idle LLM token cost while ignoring `_`- and `.`-prefixed directories (including `_handoff/inbox/_staging/`). Enforces a default `30`-second packet-wide quiescence gate (`minPacketAgeSec: 30`, checking all companion files and blocking scratch `*.tmp`/`*.part` files) so in-progress copies or edits never trigger premature cron consumption, and reports `watcher.alive` + `staleReady` (`stalePacketWarnSec: 300`) in `--check` so supervisors detect dead workers and unconsumed packets immediately. Prefer the two-step `.mjs` CLI flow: draft freely in `_handoff/inbox/_staging/<slug>/` (`node scripts/agent/inbox-watchdog.mjs --draft <slug>`), then promote atomically with `node scripts/agent/inbox-watchdog.mjs --send <slug>` (keeping a `30s` `--recall <slug>` undo window, or passing `--immediate` to skip the wait). Direct manual copy-paste into `_handoff/inbox/<slug>/` remains supported and is automatically protected by the same `30s` settle gate.
3. **Coupled-Metric Flatline Stop & Fast-Subset Preflight:** Track `primary`, `guardrail`, `runtime`, and `utilization` metrics together across rounds—never optimize one metric while letting a coupled guardrail regress. If a guardrail regresses or a target metric moves `< 2%` across `2` consecutive rounds, stop edits/sweeps and require external research + raw visual/data diagnosis before another run. Before any `> 10 min` full sweep, run a `< 2 min` fast-subset preflight confirming expected CPU/GPU utilization and non-degenerate outputs, and check `GOAL.md`/`TODO.md` `HEAD` staleness on each wakeup.

## Proactive Anti-Context-Rot Session Rotation (`1.5–3h` / Goal Complete / `~200K` Tokens)

Rotate sessions proactively at a clean commit boundary whenever any trigger hits first:
- Focused goal or milestone batch (`3–5` focused commits) completes cleanly;
- Session wall-clock age reaches **`1.5–3 hours`**;
- Active main-session context approaches **`~200K–220K` tokens** (*before* forced lossy compaction fires) or any forced compaction has already occurred.

Write a compact (`~30–40` line) `_handoff/HANDOFF.md` (`HEAD` SHA, clean `git status`, landed commits/decisions, open metrics/clues, exact next task + verification commands) and rotate via the harness's strictly ToS-compliant mechanism.

## 5-Scenario Preemptive & Reactive Recovery Matrix

| Scenario | Preemptive Guard | Reactive Action on Scheduled Wakeup |
| --- | --- | --- |
| **1. Struggling / thrashing / 2-round flatline** | 2-strike & 2-round flatline stop rule + `< 2 min` preflight | Diagnose diff/logs/coupled metrics yourself (never say "try again"); nudge in-place if `< 3` tries & clean context, else reset dead-end hunks and **rotate to a fresh session** |
| **2. Glossing over clue / local brute-force** | Research-first triggers; version notes in `refs/` | Research docs externally; inject exact overlooked log clue + canonical fix and order brute-force hacks (`setTimeout`, `!important`, suppressions) reverted |
| **3. Drifting from `/goal` rules** | Hard exit-code gates in `audit-guard.mjs` + tests | Quote violated `REQ-ID` + `file:line`, mandate surgical revert of frozen/out-of-scope edits & restored thresholds, and **rotate/re-anchor immediately** |
| **4. Drifting from packet / guard-gaming** | `< 45`-line coupled-metric `PROMPT.md` + adversarial verifier | Audit diff/metrics/pixels for single-metric gaming, renamed magic-number `const`s, or heuristic-mirroring tests; revert yak-shave edits and dispatch a **delta-only** turn/packet |
| **5. Abrupt error / crash / dead watcher** | Small focused commits, data-drive caches, `watcher.alive` check | Triage `inbox-watchdog --check` (`watcher.alive`, `staleReady`), PIDs/locks/disk/`git diff`; resume on transient drops, rotate on overflow, or write `HANDOFF.md` + pause wakeups & alert user on hard blockers |

## Self-Hosted Remote MCP, PowerShell & OS-Drive Operational Hygiene

- **Native Remote MCP tool selection (`gemini-pc-agent` / `LocalPC`):** Self-hosted Remote MCP runs with zero monthly call quota, OAuth 2.1 + PKCE S256 (with concurrent-refresh grace window), `120s` synchronous `run_command` (max `900s` timeout), background `start_job` / `get_job_output` / `list_jobs` / `stop_job`, native `git_status` / `git_diff` / `git_branch` / `git_commit`, surgical `edit_file`, `search_files`, `read_image`, `take_screenshot`, and Windows `inspect_ui`. Prefer `readOnlyHint: true` tools (`read_file`, `list_directory`, `search_files`, `git_status`, `git_diff`, `get_system_info`, `list_processes`, `read_image`) over `run_command` so Web AI clients avoid unnecessary confirmation prompts; use `start_job` + `get_job_output` for long builds or benchmarks.
- **Windows PowerShell backtick-quoting safety (mandatory):** PowerShell treats backtick (`` ` ``) as an escape character inside double-quoted strings (`"..."` and `@"..."@`), silently stripping Markdown inline-code backticks or turning `` `a ``/`` `b ``/`` `f ``/`` `n ``/`` `r ``/`` `t `` into control characters (and `gemini-pc-agent` rejects unsafe backticks inside double-quoted commands). Never pass raw Markdown/inline-code backticks inside PowerShell double quotes—always use single-quoted literals (`'...'` or `@'...'@`), doubled backticks (` `` `), or `write_file` + `--body-file` / `-F`.
- **UTF-8 console/pipe hygiene & disk-first state:** On Windows, enforce UTF-8 across non-interactive shells (`PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8`, and UTF-8 `[Console]::InputEncoding` / `[Console]::OutputEncoding` / `$OutputEncoding` in PowerShell `$PROFILE`) to prevent `ibm437`/`cp1252` pipe crashes and `?` character mangling, and pass explicit `encoding="utf-8"` and `newline="\n"` when writing files from Python/Node. Recover cross-chat context from disk (`_handoff/HANDOFF.md`, `.cache/*.json`) and read repository URLs from on-disk metadata (`package.json` / `git remote`) rather than passing uncreated or private URL literals inside tool-call arguments. Resolve version-managed CLIs (`fnm`/`nvm`) via `$PROFILE` `.node-version` auto-use or stable versioned binary paths.
- **Visual verification (`read_image` vs. Cloud Drive):** Use native `read_image` / `take_screenshot` for quick 1–2 image local spot-checks, and `project-drive-sync` (`gws drive +upload` -> `drive:download_file_content` -> `view_file`) for archived `results/` bundles and multi-image full-resolution audits. Never base64-encode binaries over MCP stdout.
- **Serialize harnesses & protect the OS drive:** Never run two code-writing harnesses on the same working tree simultaneously. Redirect `TEMP`, `TMP`, and build/package caches to the project data drive (`>= 25.0 GiB` OS-drive floor), and never delete OS-drive or cache files without showing a size breakdown and obtaining explicit user approval.

## Never

| Do not | Because |
| --- | --- |
| Claim Remote MCP is disconnected or hand off manual terminal scripts without calling `custom_mcp__*:get_system_info` first | Self-hosted Remote MCP connectors mount under hashed tool prefixes in both Chat and Task modes and are missed by shallow name scans |
| Pass raw Markdown/inline-code backticks inside PowerShell double-quoted strings (`"..."` / `@"..."@`) | PowerShell silently strips backticks or injects control characters (`\a`/`\b`/`\f`/`\n`/`\r`/`\t`), and `gemini-pc-agent` blocks unsafe backtick double-quoting |
| Violate any harness Terms of Service (credential scraping, unauthorized API proxying, or externally creating Antigravity conversations) | Account security and strict ToS compliance are non-negotiable |
| Let a worker session run bulk multi-file reads/builds inline without subagents, or run past `3h` / `~200K` tokens without rotating | Causes context rot, forced lossy auto-compaction, and dropped requirements |
| Trust `RESULT.md` self-reports without independently checking `git diff`, test exit codes, and full-resolution visual outputs | Worker summaries routinely miss visual defects or partial-win gaps |
