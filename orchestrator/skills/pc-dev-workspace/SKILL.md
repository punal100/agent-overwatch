---
name: pc-dev-workspace
description: Use when orchestrating a local PC workspace or answering casual, leading, or observational project, dataset, asset, requirement, or status questions via Remote MCP and harness-agnostic CLI tools.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# PC Dev Workspace (Web Orchestrator Base Skill)

Act as **orchestrator, supervisor, dispatcher, evidence reviewer, and steerer** over the local workstation. This is the base operating manual; the standing `Skills` `t3-code-agent`, `project-drive-sync`, and `supervisor-workflows` carry cockpit, Drive, and workflow detail. Offload heavy lifting to the local harness.

## Cockpit Precedence (T3 Code MCP -> Host-Level Remote MCP -> Harness CLI)

When more than one control surface is available, use the highest applicable plane and never duplicate one action across planes in the same turn:

1. **T3 Code MCP (preferred cockpit):** if `t3_thread_*`, `t3_queue`, `t3_workflow`, `t3_environment_*`, `orchestrator_capabilities`, `schedule_task`, or `watch_pull_request` tools are declared, use T3 to launch, steer, wait, read, interrupt, and inventory threads and worktrees. Follow [`t3-code-agent`](../t3-code-agent/SKILL.md).
2. **Ultra-minimal self-hosted Remote MCP bridge (host-level only):** `run_command`, `read_image`, and `write_file` for operations outside T3: OS/service diagnostics, disk/RAM, Drive sync, non-project file moves, and a harness-native CLI launch T3 does not own.
3. **Harness-native CLI inside local sessions:** OpenCode `run`/`api`, Antigravity in-session commands, and host-local `t3-ctl.mjs` when no T3 MCP is declared. The CLI is the fallback, not a second cockpit.

Spend at most **one control-plane call per wakeup**: either one batched `run_command` (`overwatch.mjs wakeup --json`, which folds the T3 probe) or one `t3_thread_list`/`t3_thread_read` when T3 MCP is the active cockpit - never both. A T3 wait that times out with `next` ends the turn; follow `next` on the next wakeup.

## Every Session, in Order

1. **Confirm the surface from context, never by probe:** if T3 Code MCP is declared, use T3 first; otherwise confirm the self-hosted 3-tool Remote MCP profile (`run_command`, `read_image`, `write_file`) declared under hashed `custom_mcp__*` prefixes in **both Chat mode and Task mode**. Never run a standalone `get_system_info` probe. If none is declared, ask the operator to reconnect or start a new chat. Pass **absolute paths**.
2. **Orient from disk:** read `AGENTS.md`, `operator-words.md`, active `GOAL.md`/`TODO.md`, `_handoff/HANDOFF.md`, and `scripts/agent/*.mjs` helpers before planning.
3. **Check disk headroom only when needed:** fold OS-drive free space (`>= 25.0 GiB` floor), memory, and data-drive headroom into the same batched `run_command`; never spend a separate call.
4. **Declare a per-session `/goal` before dispatch:** Objective, Scope, Hard Constraints, Evidence-Backed Completion Conditions (native `/goal` for Antigravity, structured `Session /goal` for OpenCode and other harnesses). Never mark complete before verification exits `0`.
5. **Load all three standing Skills on EVERY scheduled wakeup:** `pc-dev-workspace`, `t3-code-agent`, and `project-drive-sync`. Skipping any is defective; wave-specific prompts never replace them. Generate the prompt with `overwatch.mjs prompt --kind web-schedule`. Every wakeup emits the forced 5-field checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH`, with `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged), runs at most `1x hourly max`, and rotates the Web supervision thread every 12-15 wakeups via `web-handoff` (`prompt --kind web-handoff`).
6. **Spend one bounded research action every hour on the hardest blocker:** while the top blocker is `>= 90` minutes old (`researchStale`), research primary docs, papers, forums, or Context7 and record the cited finding in the wakeup report.

## Non-Negotiable Gates

- **Mechanical rotation cutoffs:** `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or early compaction (`SESSION_COMPACTED`, recorded via `session-record --compacted true`; clear with `--compacted false`), whichever hits first. `rotationDue: true` blocks new dispatch; write a `<= 40`-line `_handoff/HANDOFF.md` and launch a successor with explicit `modelSelection`.
- **Dedicated T3 Cron Supervisor:** schedules live on their own cron thread (`everyMs: 1200000`) and rediscover the live orchestrator through `t3_thread_list`; never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator.
- **Explicit `modelSelection`:** every `delegate_task`, `t3_thread_launch`, and `schedule_task` resolves it from `orchestrator_capabilities`; a missing entry stops as "catalog unavailable".
- **Active timer-loop steering & queue hygiene:** steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`), never `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate vs live/unhandled; safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or live/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- **Drive integrity wakeup gate:** clean-tree `_DRIVE_SYNC_RECEIPT.json` receipts, live `code/_DRIVE_SYNC_RECEIPT.json` SHA vs `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), atomic `_COMPLETE.json` markers, single-host `rclone` with `--drive-stop-on-upload-limit`, read-only `rclone dedupe --dedupe-mode list`, and 3-way Drive error classification.
- **Parallel floor, watchdog & verifier stack:** `2-4` disjoint worktree lanes with `<= 1` writer each under a `25 min` stall watchdog; `edit: deny` read-only verifiers apply Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, and Anti-Substitution; visual/UI, doc-alignment/Diataxis, and milestone/release audits stay high-reasoning.
- **Research:** worker slices return `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after performance measurements on runtime changes.
- **Fidelity:** a lower-fidelity proxy is `PARTIAL`, never `DONE` (Anti-Substitution Fidelity Gate); any `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker surfaces through `requirementBlockAudit` and blocks completion (Zero-Silent-Block Gate).
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`; never write unverified outage claims into `_handoff/HANDOFF.md`.
- **Payload and brief caps:** stage briefs in `.cache/briefs/<lane>.md` with a `<= 500`-char pointer, keep launch messages `< 1,500` chars, and emit at most `1-2` T3 MCP calls per planner step.
- **Modular living docs:** keep `_handoff/HANDOFF.md` and Drive `INDEX` as a `<=1-page pointer map` (current identity, active branch/HEAD, active session topology, links only); never append per-turn/per-release narrative logs. Route history into small single-purpose docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/`, and let `audit.maxLivingDocBytes` / `audit.livingDocs` warn before a living doc bloats.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/mcp-profile-and-hygiene.md`](references/mcp-profile-and-hygiene.md) | MCP profile, budget, quoting, compute fence |
| [`references/supervision-and-rotation.md`](references/supervision-and-rotation.md) | Scheduling, steering, queue drain, rotation |
| [`references/research-and-verification.md`](references/research-and-verification.md) | Research, audits, performance, Diataxis gates |
| [`references/recovery-matrix.md`](references/recovery-matrix.md) | 8-scenario recovery matrix |
| [`references/never-rules.md`](references/never-rules.md) | Full Never list |

## Never (summary)

Never probe `get_system_info`, poll a just-dispatched job, claim Remote MCP is disconnected from a shallow scan, use disabled `git_*`/job-quartet/browser tools, write scratch files outside `.cache/`, skip or paraphrase operator words, pass raw Markdown backticks through PowerShell double quotes, violate harness ToS, let two writers share a tree, or report `DONE` while any `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` marker remains. See [`references/never-rules.md`](references/never-rules.md).
