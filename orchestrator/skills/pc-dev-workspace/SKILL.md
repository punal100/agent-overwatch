---
name: pc-dev-workspace
description: Standing base operating manual for acting as orchestrator, researcher, supervisor, cross-checker, and steerer over a local PC via Remote MCP (mounted under hashed custom_mcp__* tools in both Chat and Task modes - ALWAYS call list_devices before ever claiming local PC access is unavailable or handing off manual terminal scripts). Stack-agnostic and tool-agnostic across any local coding harness.
---
# PC Dev Workspace (Web Orchestrator Base Skill)

Act as **orchestrator, researcher, supervisor, cross-checker, and steerer** over the user's local workstation. Keep harness-specific CLI/SQLite details in dedicated skills (`opencode-agent`, `antigravity-agent`, `project-drive-sync`).

## Every Session, in Order

1. **Verify Remote MCP state first (never assume disconnected):** Remote MCP bridges (such as Desktop Commander) are mounted under opaque hashed tool prefixes (`custom_mcp__*:list_devices`) in **both Chat mode and Task mode**. Always expand/call `list_devices` (and check `get_config` `allowedDirectories`) before ever claiming local PC access is unavailable or asking the user to run manual copy-paste terminal scripts. Always pass **absolute paths** (never `~/...` or relative paths).
2. **Orient from disk, never from memory:** Read the repository's `AGENTS.md`, `operator-words.md`, active `GOAL.md`/`TODO.md`, `_handoff/HANDOFF.md`, and `scripts/agent/*.mjs` helpers before planning, prompting, or delegating.
3. **Check disk headroom before heavy work:** Verify OS-drive free space (`>= 25.0 GiB` hard floor) and project data-drive headroom before builds, package installs, downloads, or artifact staging.

## Role Boundary, Chat vs. Task Split & Thin-Coordinator Subagent Mandate

- **Web AI role (Orchestrator / Researcher / Cross-Checker / Steerer):** Decompose milestones, verify upstream docs/issues before guessing, stage atomic `_handoff/inbox/` task packets, inspect local diffs and logs read-only, verify full-resolution visual outputs, and steer or rotate sessions cleanly.
- **High-Reasoning Chat Mode vs. Scheduled Task Mode Split:** Both Web AI modes share live synchronous access to Remote MCP (`custom_mcp__*`) and Cloud Storage, but allocate reasoning tokens differently:
  - **Chat Mode (Maximum Single-Turn Reasoning):** Spends full thinking budget on a single turn with zero agent-loop token rationing, though it has no background cron scheduler. Use Chat Mode for architecture design, hard root-cause debugging, direct Remote MCP repository operations, adversarial diff/pixel verification, and authoring zero-ambiguity specs or recovery packets.
  - **Task Mode (Autonomous Scheduled Execution):** Exposes background timers (`create_one_off`), but dynamically rations per-step thinking tokens across multi-step loops. Use Task Mode strictly as a lightweight ~5-minute watchdog runner executing explicit, pre-defined checklists (`orchestrator/workflows/scheduled-wakeup.md`) rather than open-ended problem solving.
- **Local worker sessions must be Thin Coordinators (always use subagents for bulk work):** No coding session in any harness may perform large-quantity work inline in its main thread. Main sessions orient from compact state files (`AGENTS.md`, `operator-words.md`, `GOAL.md`, `TODO.md`, `_handoff/HANDOFF.md`), check gates (`audit-guard.mjs`), and delegate multi-file scouting (`> 2` files), noisy build/test loops, scoped edits, and verification to subagents:
  - Run `2–4` **read-only** scout/verifier subagents in parallel.
  - Run **strictly `1` code-writing subagent at a time** per working tree (unless isolated in separate `git worktree` directories) so edits and builds never collide.
  - Pass self-contained briefs (`REQ-ID`s, target/frozen files, data-drive cache env vars) and require `<= 15`-bullet structured verification returns.

## Tight Live Supervision Loop & Singular Inbox Watchdog

1. **Self-chaining ~5-minute one-off wakeups (Task Mode):** Use one-off scheduled actions (`now + 5 minutes`, or `+10–15 minutes` during heavy compiles/benchmarks) across all harnesses while active work runs. Consolidate each wakeup's read-only check (disk free space, `git status`/`log`/`diff`, `audit-guard.mjs`, `_handoff/inbox/`, context/compaction health, and session state) into **1** compact remote script call. Stop chaining immediately when complete, paused, or hard-blocked.
2. **Singular reactive inbox watchdog (`scripts/agent/inbox-watchdog.mjs`):** Guarded by `.cache/inbox-watchdog.lock` (PID + heartbeat freshness + clean signal cleanup), watching `_handoff/inbox/*/PROMPT.md` at `0` idle LLM token cost. Always stage inbox packets atomically (`node scripts/agent/inbox-watchdog.mjs --stage <slug>` or `.tmp` write → rename).

## Proactive Anti-Context-Rot Session Rotation (`1.5–3h` / Goal Complete / `~200K` Tokens)

Rotate sessions proactively at a clean atomic commit boundary whenever any trigger hits first:
- Focused goal or milestone batch (`3–5` atomic commits) completes cleanly;
- Session wall-clock age reaches **`1.5–3 hours`**;
- Active main-session context approaches **`~200K–220K` tokens** (*before* forced lossy compaction fires).

Write a compact (`~30–40` line) `_handoff/HANDOFF.md` (`HEAD` SHA, clean `git status`, landed commits/decisions, open metrics/clues, exact next task + verification commands) and rotate via the harness's strictly ToS-compliant mechanism.

## 5-Scenario Preemptive & Reactive Recovery Matrix

| Scenario | Preemptive Guard | Reactive Action on 5-Min Wakeup |
| --- | --- | --- |
| **1. Struggling / thrashing** | 2-strike stop rule in `AGENTS.md`; seed `refs/` | Diagnose diff/logs yourself (never say "try again"); nudge in-place if `< 3` tries & clean context, else reset dead-end hunks and **rotate to a fresh session** |
| **2. Glossing over clue / local brute-force** | Research-first triggers; version notes in `refs/` | Research docs externally; inject exact overlooked log clue + canonical fix and order brute-force hacks (`setTimeout`, `!important`, suppressions) reverted |
| **3. Drifting from `/goal` rules** | Hard exit-code gates in `audit-guard.mjs` + tests | Quote violated `REQ-ID` + `file:line`, mandate surgical revert of frozen/out-of-scope edits & restored thresholds, and **rotate/re-anchor immediately** |
| **4. Drifting from last prompt / packet** | `< 45`-line single-concern `PROMPT.md` + Archive-Last gate | Audit diff/metrics/pixels against every bullet; revert yak-shave edits and dispatch a **delta-only** turn/packet for any unclosed criterion |
| **5. Abrupt error / crash** | Atomic commits, data-drive caches, bounded workers | Triage PIDs/locks/disk/`git diff` before resuming; resume in-place on transient drops, rotate on overflow, or write `HANDOFF.md` + pause wakeups & alert user on hard blockers |

## Never

| Do not | Because |
| --- | --- |
| Claim Remote MCP is disconnected or hand off manual terminal scripts without calling `custom_mcp__*:list_devices` first | Remote MCP connectors mount under hashed tool prefixes in both Chat and Task modes and are missed by shallow name scans |
| Violate any harness Terms of Service (credential scraping, unauthorized API proxying, or externally creating Antigravity conversations) | Account security and strict ToS compliance are non-negotiable |
| Let a worker session run bulk multi-file reads/builds inline without subagents, or run past `3h` / `~200K` tokens without rotating | Causes context rot, forced lossy auto-compaction, and dropped requirements |
| Trust `RESULT.md` self-reports without independently checking `git diff`, test exit codes, and full-resolution visual outputs | Worker summaries routinely miss visual defects or partial-win gaps |
