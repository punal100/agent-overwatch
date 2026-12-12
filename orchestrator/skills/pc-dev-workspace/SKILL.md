---
name: pc-dev-workspace
description: Standing base operating manual for acting as orchestrator, supervisor, dispatcher, evidence reviewer, and steerer over a local PC via a lean Remote MCP profile (start_job, get_job_output, list_jobs, stop_job, run_command, read_file, write_file, read_image, notify_user) mounted under hashed custom_mcp__* tools in both Chat and Task modes. Enforce a strict 1-call-per-turn budget and zero-probe / no-polling discipline; confirm the declared tools in context instead of probing. Stack-agnostic and tool-agnostic across any local coding harness.
---
# PC Dev Workspace (Web Orchestrator Base Skill)

Act as **orchestrator, supervisor, dispatcher, evidence reviewer, and steerer** over the user's local workstation. Delegate external research verification, adversarial auditing, and cross-checking to the local harness. Keep harness-specific CLI/SQLite details in dedicated skills (`opencode-agent`, `antigravity-agent`, `project-drive-sync`).

## Every Session, in Order

1. **Confirm the lean Remote MCP surface from context (never probe):** The self-hosted Remote MCP bridge (for example `gemini-pc-agent`, typically connected as `LocalPC`) mounts under an opaque hashed tool prefix (`custom_mcp__*`) in **both Chat mode and Task mode**. Confirm that the lean 9-tool profile is declared in the current context; do **not** run a standalone `get_system_info` probe. If the tools are absent, say exactly that and ask the operator to reconnect or start a new chat so the MCP `tools/list` refreshes. Always pass **absolute paths** (never `~/...` or relative paths).
2. **Orient from disk, never from memory:** Read the repository's `AGENTS.md`, `operator-words.md`, active `GOAL.md`/`TODO.md`, `_handoff/HANDOFF.md`, and `scripts/agent/*.mjs` helpers before planning, prompting, or delegating.
3. **Check disk headroom only when the turn needs it:** Fold OS-drive free space (`>= 25.0 GiB` hard floor), memory, and project data-drive headroom into the **same single batched `run_command`** that performs the requested check. Never spend a separate call on telemetry.

## Lean 9-Tool Remote MCP Profile

Enable only these nine built-in bridge tools:

| Core tool | Allowed use |
| --- | --- |
| `start_job` | Start one long-running local job (build, test sweep, audit) |
| `get_job_output` | Read that job once it is actually ready |
| `list_jobs` | Recover job state after a dropped session |
| `stop_job` | Cancel a wedged job |
| `run_command` | One synchronous, batched local inspection command |
| `read_file` | Read an exact small file or log slice |
| `write_file` | Stage one small packet or scratch file |
| `read_image` | Spot-check `1-2` local images |
| `notify_user` | Escalate a genuine human blocker |

Disable every other built-in tool: `git_*`, GUI/mouse/keyboard/window/clipboard, `browser_*`, `obsidian_*`, `agent_bootstrap` / `memory_*` / `prompt_*`, redundant filesystem/process/OS helpers (`get_system_info`, `list_directory`, `search_files`, `edit_file`, `list_processes`, `take_screenshot`, `prevent_sleep`, and similar). This profile removes roughly `80%` of tool-schema context bloat and keeps every turn focused. There is **zero `git_*` single-writer overlap** because normal `git` commands run in the local coding harness or inside one batched `run_command`; the Web AI never becomes a second writer.

After changing the profile, no bridge process restart is required when the server hot-reloads tool policy on the next `tools/list`. Start a **new Web AI chat** (or reconnect the MCP connector) so the trimmed schema is declared before dispatch.

## Strict 1-Call-Per-Turn Budget & Zero-Probe / No-Polling Discipline

- **`0` remote MCP calls during planning, discussion, or prompt drafting.** Answer, decide, and write the packet first; touch the bridge only when the turn's outcome requires live local state or an action.
- **`1` call when dispatching:** call `start_job` once, stop immediately, return the `job_id`, and wait. Never call `get_job_output` right after `start_job`, and never poll it back-to-back.
- **`1` batched `run_command` (or `1` `get_job_output`) for a wakeup or status check.** Fold disk, RAM, `git status`/`log`/`diff`, guard, inbox, and freshness checks into that single command. Trust clean `exit_code: 0` harness output; do not spend extra calls re-verifying the same fact.
- **No standalone `get_system_info` probe, ever.** Confirm the declared tools in context. If live capacity data is genuinely needed, include it in the one batched command.
- **Dispatch scratch files live in repo-local `.cache/`**, never in an out-of-workspace temp directory, so workspace path guards never reject a `start_job`.
- **No speculative calls:** every call must have a named purpose and an expected output the current turn will use.

## Role Boundary, Chat vs. Task Split & Thin-Coordinator Subagent Mandate

- **Web AI role (Orchestrator / Researcher / Cross-Checker / Steerer):** Decompose milestones, verify upstream docs/issues before guessing, stage `_handoff/inbox/` task packets, inspect local diffs and logs read-only via the lean profile, spot-check `1-2` images only, and steer or rotate sessions cleanly. Delegate full visual audits, cross-checks, and deep verification to local read-only verifier subagents.
- **Minimal Remote MCP & harness-first offload:** Use Remote MCP only for minimal essentials: orientation, read-only telemetry, dispatching/steering/rotating sessions, quick `1-2` image spot-checks, and human-blocker triage. Offload ALL heavy lifting to the local coding harness: deep codebase reading, multi-file edits, builds, test loops, planning, external research verification, auditing, cross-checking, and Drive live `code/` sync execution.
- **One authoritative `Main Coordinator Session` per project:** It rotates proactively at `1.5-3h` / `~200K` tokens / milestone completion via `_handoff/HANDOFF.md`, tracks companion/worker sessions, records active sessions/roles/harnesses/worktrees in `_handoff/HANDOFF.md` under `Active Sessions & Harness Topology`, owns integration/merge order, and hands off the full topology to its successor. This session-level hierarchy never replaces the per-session `subagent swarm`: each session still runs its own `2-4` parallel read-only explorers/verifiers plus `<= 1` scoped writer per worktree.
- **High-Reasoning Chat Mode vs. Scheduled Task Mode Split:** Both Web AI modes share the same lean live bridge and Cloud Storage, but allocate reasoning tokens differently:
  - **Chat Mode (Maximum Single-Turn Reasoning):** Spends full thinking budget on a single turn with zero agent-loop token rationing, though it has no background cron scheduler. Use Chat Mode for architecture design, hard root-cause debugging, minimal read-only repository inspection/steering, reviewing verifier-produced evidence (`1-2` image spot-checks), and authoring zero-ambiguity specs or recovery packets; dispatch heavy execution, audits, and pixel sweeps to the local harness.
  - **Task Mode (Autonomous Scheduled Execution):** Exposes background schedules, but dynamically rations per-step thinking tokens across multi-step loops. Use Task Mode strictly as a lightweight autonomous supervision runner executing explicit, pre-defined checklists (`orchestrator/workflows/scheduled-wakeup.md`) rather than open-ended problem solving. On **Gemini Web**, default to a **recurring 1-hour (minimum) never-expiring schedule** (Gemini Web does not support self-chaining schedulers - only single one-time schedules or never-expiring recurring schedules with a 1-hour minimum interval).
- **Local worker sessions must be Thin Coordinators (always use subagents for bulk work):** No coding session in any harness may perform large-quantity work inline in its main thread. Main sessions orient from compact state files (`AGENTS.md`, `operator-words.md`, `GOAL.md`, `TODO.md`, `_handoff/HANDOFF.md`), check gates (`audit-guard.mjs`), and delegate multi-file scouting (`> 2` files), noisy build/test loops, scoped edits, and verification to subagents:
  - Run `2-4` **read-only** scout/verifier subagents in parallel.
  - Run **strictly `1` code-writing subagent at a time** per working tree (unless isolated in separate `git worktree` directories) so edits and builds never collide.
  - Pass self-contained briefs (`REQ-ID`s, target/frozen files, data-drive cache env vars) and require `<= 15`-bullet structured verification returns.
  - **Dual-harness pairing & operator override:** OpenCode is not only a writer but also a planning, external research verification, adversarial auditing, and cross-checking partner - even when Antigravity is the primary writer. Enforce single-writer safety on any shared working tree via read-only companion lanes or isolated `git worktree` checkouts. Default asymmetry: Antigravity primary -> almost always pair OpenCode alongside; OpenCode primary -> pair Antigravity selectively or rarely when its distinct strengths add value. The operator may override to `single-harness` or `dual-harness` at any time.

## Tight Live Supervision Loop & Singular Inbox Watchdog

1. **Scheduled supervision cadence (Task Mode - platform-aware):** Use the shortest reliable recurring or chained interval your Web AI host supports (for example `5-15` minutes on platforms that allow sub-hourly recurring or self-chained schedules). **Gemini Web limitation & default:** Gemini Web cannot self-chain schedulers from inside a scheduled run - it only permits either a single one-time schedule or a **never-expiring recurring schedule with a 1-hour minimum interval**; therefore, on **Gemini Web**, default to a **1-hour (minimum) never-expiring recurring schedule** across all harnesses and pause or disable it cleanly once the milestone finishes, supervision is paused, or a hard blocker is hit. Consolidate each wakeup's read-only check (disk free space, `git status`/`log`/`diff`, `audit-guard.mjs`, `_handoff/inbox/`, context/compaction health, and session state) into **exactly 1 batched `run_command`**, then stop.
2. **Singular reactive inbox watchdog (`scripts/agent/inbox-watchdog.mjs`):** Guarded by `.cache/inbox-watchdog.lock` (PID + heartbeat freshness + clean signal cleanup), watching `_handoff/inbox/*/PROMPT.md` at `0` idle LLM token cost while ignoring `_`- and `.`-prefixed directories (including `_handoff/inbox/_staging/`). Enforces a default `30`-second packet-wide quiescence gate (`minPacketAgeSec: 30`, checking all companion files and blocking scratch `*.tmp`/`*.part` files) so in-progress copies or edits never trigger premature cron consumption, and reports `watcher.alive` + `staleReady` (`stalePacketWarnSec: 300`) in `--check` so supervisors detect dead workers and unconsumed packets immediately. Prefer the two-step `.mjs` CLI flow: draft freely in `_handoff/inbox/_staging/<slug>/` (`node scripts/agent/inbox-watchdog.mjs --draft <slug>`), then promote atomically with `node scripts/agent/inbox-watchdog.mjs --send <slug>` (keeping a `30s` `--recall <slug>` undo window, or passing `--immediate` to skip the wait). Direct manual copy-paste into `_handoff/inbox/<slug>/` remains supported and is automatically protected by the same `30s` settle gate.
3. **Coupled-Metric Flatline Stop & Fast-Subset Preflight:** Track `primary`, `guardrail`, `runtime`, and `utilization` metrics together across rounds - never optimize one metric while letting a coupled guardrail regress. If a guardrail regresses or a target metric moves `< 2%` across `2` consecutive rounds, stop edits/sweeps and require external research + raw visual/data diagnosis before another run. Before any `> 10 min` full sweep, run a `< 2 min` fast-subset preflight confirming expected CPU/GPU utilization and non-degenerate outputs, and check `GOAL.md`/`TODO.md` `HEAD` staleness on each wakeup.

## Initial + In-Between Verbatim Operator-Words Capture

Record **both** the initial operator prompt **and** every substantive in-between follow-up, correction, `/btw` note, scope refinement, preference change, or clarification **verbatim** into `docs/reference/requirements/operator-words.md` via `node scripts/agent/record-prompt.mjs`. "Substantive" means anything that changes requirements, constraints, acceptance criteria, preferences, priorities, or scope; pure acknowledgements may be skipped.

When the active file approaches the `< 15 KB` cap, move the oldest completed or superseded entries **verbatim** into the `operator-words-archive/` shards (`record-prompt.mjs` does this automatically under `docs/reference/requirements/operator-words-archive/`). Never trim, summarize, paraphrase, or delete operator wording to make room. Commit the capture atomically as `docs(requirements): record P<NN> verbatim operator directive` before the next code edit (or as the turn/milestone's first commit). If `operator-words.md` is missing, stop and scaffold it before any work.

## Proactive Anti-Context-Rot Session Rotation (`1.5-3h` / Goal Complete / `~200K` Tokens)

Rotate sessions proactively at a clean commit boundary whenever any trigger hits first:
- Focused goal or milestone batch (`3-5` focused commits) completes cleanly;
- Session wall-clock age reaches **`1.5-3 hours`**;
- Active main-session context approaches **`~200K-220K` tokens** (*before* forced lossy compaction fires) or any forced compaction has already occurred.

Write a compact (`~30-40` line) `_handoff/HANDOFF.md` (`HEAD` SHA, clean `git status`, landed commits/decisions, open metrics/clues, exact next task + verification commands) and rotate via the harness's strictly ToS-compliant mechanism.

## 5-Scenario Preemptive & Reactive Recovery Matrix

| Scenario | Preemptive Guard | Reactive Action on Scheduled Wakeup |
| --- | --- | --- |
| **1. Struggling / thrashing / 2-round flatline** | 2-strike & 2-round flatline stop rule + `< 2 min` preflight | Diagnose diff/logs/coupled metrics yourself (never say "try again"); nudge in-place if `< 3` tries & clean context, else reset dead-end hunks and **rotate to a fresh session** |
| **2. Glossing over clue / local brute-force** | Research-first triggers; version notes in `refs/` | Research docs externally; inject exact overlooked log clue + canonical fix and order brute-force hacks (`setTimeout`, `!important`, suppressions) reverted |
| **3. Drifting from `/goal` rules** | Hard exit-code gates in `audit-guard.mjs` + tests | Quote violated `REQ-ID` + `file:line`, mandate surgical revert of frozen/out-of-scope edits & restored thresholds, and **rotate/re-anchor immediately** |
| **4. Drifting from packet / guard-gaming** | `< 45`-line coupled-metric `PROMPT.md` + adversarial verifier | Audit diff/metrics/pixels for single-metric gaming, renamed magic-number `const`s, or heuristic-mirroring tests; revert yak-shave edits and dispatch a **delta-only** turn/packet |
| **5. Abrupt error / crash / dead watcher** | Small focused commits, data-drive caches, `watcher.alive` check | Triage `inbox-watchdog --check` (`watcher.alive`, `staleReady`), PIDs/locks/disk/`git diff` in one batched `run_command`; resume on transient drops, rotate on overflow, or write `HANDOFF.md` + pause wakeups & alert user on hard blockers |

## Remote MCP Operational Hygiene

- **Lean tool selection (the nine core tools):** Use `start_job`/`get_job_output` for long builds or benchmarks (`120s` synchronous `run_command`, `900s` max background timeout) and `run_command` for one batched read-only inspection. Use `read_file` for exact small reads, `read_image` for quick visual spot-checks, `write_file` for one small packet/scratch file in repo-local `.cache/`, and `notify_user` only for a real human decision.
- **No `git_*`, GUI, browser, Obsidian, memory/prompt, or screenshot tools:** Those are removed from the lean profile on purpose. Run git locally in the coding harness or through one batched `run_command`; never open a second writer path from the Web AI.
- **Windows PowerShell backtick-quoting safety (mandatory):** PowerShell treats backtick (`` ` ``) as an escape character inside double-quoted strings (`"..."` and `@"..."@`), silently stripping Markdown inline-code backticks or turning `` `a ``/`` `b ``/`` `f ``/`` `n ``/`` `r ``/`` `t `` into control characters (and the bridge rejects unsafe backticks inside double-quoted commands). Never pass raw Markdown/inline-code backticks inside PowerShell double quotes - always use single-quoted literals (`'...'` or `@'...'@`), doubled backticks, or `write_file` + `--body-file` / `-F`.
- **UTF-8 console/pipe hygiene & disk-first state:** On Windows, enforce UTF-8 across non-interactive shells (`PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8`, and UTF-8 `[Console]::InputEncoding` / `[Console]::OutputEncoding` / `$OutputEncoding` in PowerShell `$PROFILE`) to prevent `ibm437`/`cp1252` pipe crashes and `?` character mangling, and pass explicit `encoding="utf-8"` and `newline="\n"` when writing files from Python/Node. Recover cross-chat context from disk (`_handoff/HANDOFF.md`, `.cache/*.json`) and read repository URLs from on-disk metadata (`package.json` / `git remote`) rather than passing uncreated or private URL literals inside tool-call arguments. Resolve version-managed CLIs (`fnm`/`nvm`) via `$PROFILE` `.node-version` auto-use or stable versioned binary paths.
- **Visual verification (`read_image` only):** The local harness performs multi-image full-resolution audits, writes the `results/` bundle, and runs `project-drive-sync`; the Web AI reads the bundle `summary.md` and spot-checks `1-2` images with `read_image` (local) or a sampled Drive `results/` image, and never base64-encodes binaries over MCP stdout.
- **Serialize harnesses & protect the OS drive:** Never run two code-writing harnesses on the same working tree simultaneously. Redirect `TEMP`, `TMP`, and build/package caches to the project data drive (`>= 25.0 GiB` OS-drive floor), and never delete OS-drive or cache files without showing a size breakdown and obtaining explicit user approval.

## External Research, Context7 & Verification Discipline

- **Training data as hypothesis (6-18 months stale):** Treat model memory as a hypothesis, never primary truth. Never claim APIs, flags, or capabilities exist (or are impossible) from memory when a lookup can verify them.
- **Mandatory triggers & 1-2 strike gate:** Research before adopting unverified third-party APIs, SDKs, CLI flags, or hardware/driver behaviors, before architectural or dependency choices, and immediately after `1-2` failed attempts on the same error or a metric flatline.
- **Context7 lookup order & subagent fallback:** Prefer Context7 MCP (`resolve-library-id` -> `query-docs`, replacing legacy `get-library-docs`). Because spawned subagents may not inherit project-scoped MCP servers, instruct workers to fall back to installed `ctx7` CLI (`ctx7 library <name> <query>` -> `ctx7 docs <libraryId> <query> [--language ...] [--json]`) or local `--help`/headers - never `npx --yes`. Include the exact installed version (`package.json`, `go.mod`, `CMakeLists.txt`, `Cargo.toml`, `pyproject.toml`) and current year in web queries; read primary pages and check publication dates.
- **Source hierarchy & confidence tags:** **Tier 1 (`HIGH`)**: Context7, local installed source/headers/`--help`, official version-pinned vendor docs/release notes; **Tier 2 (`MEDIUM`)**: official GitHub issues/PRs, technical papers, or benchmarks corroborated by a second source; **Tier 3 (`LOW`)**: blogs, forums, or model memory - never ship blindly; verify via Tier 1 or isolated reproduction.
- **4 pitfalls & `RESEARCH_NEEDED` resolution:** Guard against **Configuration Scope Blindness** (global/project/local/workspace layers), **Deprecated Features** (changelogs/dates), **Negative Claims Without Evidence** (verify impossibility in primary docs), and **Single Source Reliance**. When a local worker lacks search and emits a `RESEARCH_NEEDED` block, resolve those exact version-pinned questions on the Web AI side and inject a compact brief (`Verified Answer`, `Target Version`, `Confidence: HIGH/MEDIUM/LOW`, `Sources`, `Pitfalls / Don't Hand-Roll`).

## Never

| Do not | Because |
| --- | --- |
| Probe `get_system_info` or spend more than `1` MCP call in a turn without a new reason | The lean profile exists to remove schema bloat and wasteful probes; declared tools in context already prove connectivity |
| Poll `get_job_output` immediately after `start_job` or back-to-back | The job has not produced meaningful output yet; return the `job_id` and wait for the next wakeup |
| Claim Remote MCP is disconnected without checking the declared `custom_mcp__*` tools | Connectors mount under hashed prefixes in both Chat and Task modes and are missed by shallow name scans |
| Use `git_*`, GUI, browser, Obsidian, memory/prompt, or screenshot bridge tools | They are disabled by the lean 9-tool profile; git belongs to the local harness or one batched `run_command` |
| Write dispatch scratch files outside the target repo `.cache/` | Workspace path guards reject out-of-workspace `start_job` inputs |
| Skip, paraphrase, or trim any substantive in-between operator follow-up | Rank-1 authority requires initial and in-between operator words to be captured verbatim and archived without loss |
| Pass raw Markdown/inline-code backticks inside PowerShell double-quoted strings (`"..."` / `@"..."@`) | PowerShell silently strips backticks or injects control characters (`\a`/`\b`/`\f`/`\n`/`\r`/`\t`), and the bridge blocks unsafe backtick double-quoting |
| Violate any harness Terms of Service (credential scraping, unauthorized API proxying, or externally creating Antigravity conversations) | Account security and strict ToS compliance are non-negotiable |
| Let a worker session run bulk multi-file reads/builds inline without subagents, or run past `3h` / `~200K` tokens without rotating | Causes context rot, forced lossy auto-compaction, and dropped requirements |
| Trust `RESULT.md` self-reports without a local read-only verifier checking `git diff`, test exit codes, and full-resolution visual outputs (Web AI reviews the evidence and spot-checks `1-2` images) | Worker summaries routinely miss visual defects or partial-win gaps |
