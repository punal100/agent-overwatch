# Use Lean Web AI Supervisor Prompts

Pick and run the six lean, vendor-neutral copy-paste prompts stored in [`orchestrator/workflows/web-supervisor-prompts.md`](../../orchestrator/workflows/web-supervisor-prompts.md) when supervising a local T3 Code session from a Web AI (**Gemini Web**, **Claude Web**, or **ChatGPT Web**) with your standing `@skills` already loaded. Keeping all six prompt bodies in that single workflow file avoids duplicate prompt drift while giving you fast interactive checks, clean handoffs, operator-gated schedules, and unattended autonomous runs with T3 peer review.

## Prerequisites

- **Web AI skills loaded:** Import [`pc-dev-workspace`](../../orchestrator/skills/pc-dev-workspace/SKILL.md), [`t3-code-agent`](../../orchestrator/skills/t3-code-agent/SKILL.md), and [`project-drive-sync`](../../orchestrator/skills/project-drive-sync/SKILL.md) (plus [`web-session-handoff`](../../orchestrator/skills/web-session-handoff/SKILL.md) for session rollovers) into your Web AI Skills Manager.
- **Connected control planes:** Your Web AI has mentions for your T3 Code MCP connector (`@<T3_CONNECTOR>`) and optional host-level ultra-minimal Remote MCP bridge (`@<REMOTE_MCP_BRIDGE>`).
- **Adopted local repository:** The target repository runs `agent-overwatch` (`overwatch.mjs audit/verify/doctor/wakeup`), records human directives verbatim in `docs/reference/requirements/operator-words.md`, and runs its **Dedicated T3 Cron Supervisor** at the 20-minute (`everyMs: 1200000`) cadence.

## Quick Picker

Open the canonical prompt directly in [`orchestrator/workflows/web-supervisor-prompts.md`](../../orchestrator/workflows/web-supervisor-prompts.md):

| # | Prompt | Mode | Best For |
| --- | --- | --- | --- |
| 1 | [Pre-Live-Testing Deep Audit & Edge-Case Kickoff](../../orchestrator/workflows/web-supervisor-prompts.md#1-pre-live-testing-deep-audit--edge-case-kickoff) | Interactive Chat | Cited web research on uncovered edge cases + parallel adversarial, performance, and UI/UX audit before live testing |
| 2 | [Full Supervision Check (Interactive Standard)](../../orchestrator/workflows/web-supervisor-prompts.md#2-full-supervision-check-interactive-standard) | Interactive Chat | Complete live-state supervision pass across threads, worktrees, rotation cutoffs, Drive freshness, and verifier proof |
| 3 | [Full Supervision Check (Quick-Ping)](../../orchestrator/workflows/web-supervisor-prompts.md#3-full-supervision-check-quick-ping) | Interactive Fast Check | Short mid-run pulse check when per-turn token and step budgets are tight |
| 4 | [Manual Web Session Handoff (Lean Pointer-Only)](../../orchestrator/workflows/web-supervisor-prompts.md#4-manual-web-session-handoff-lean-pointer-only) | Interactive Rollover | Flushing unsaved decisions/research to durable docs first and emitting a `<= 20`-line pointer-only handoff |
| 5 | [Scheduled Supervision Wakeup (Operator-Gated)](../../orchestrator/workflows/web-supervisor-prompts.md#5-scheduled-supervision-wakeup-operator-gated) | Recurring Web Schedule | Regular recurring wakeups (1x hourly max; 12-15 wakeup `web-handoff` rotation) that emit the forced 5-field checklist, steer the active main session, and escalate whenever a human decision is needed |
| 6 | [Unattended Scheduled Wakeup (Autonomous Decision + T3 Peer Review)](../../orchestrator/workflows/web-supervisor-prompts.md#6-unattended-scheduled-wakeup-autonomous-decision--t3-peer-review) | Overnight / AFK Schedule | Unattended runs (1x hourly max; 12-15 wakeup `web-handoff` rotation) where the Web AI emits the forced 5-field checklist, makes reversible research-backed decisions, and sends them to an independent T3 `edit: deny` peer-review session before landing |

## Procedure

1. **Choose the right mode before pasting:** Use **Prompts 1-4** interactively in chat, **Prompt 5** for recurring schedules while you are available to answer blockers, and **Prompt 6** only for overnight or AFK schedules where you want autonomous reversible engineering decisions checked by a T3 read-only peer reviewer.
2. **Copy the prompt verbatim from the single source of truth:** Open [`orchestrator/workflows/web-supervisor-prompts.md`](../../orchestrator/workflows/web-supervisor-prompts.md) and copy the target `text` block without stripping live-state verification, zero-duplicate steering, or verifier requirements.
3. **Substitute only the live placeholders in your Web AI UI:** Replace `<REPO_PATH>`, `<TOPIC / GOAL>`, `@<T3_CONNECTOR>`, and `@<REMOTE_MCP_BRIDGE>` inside the chat input or schedule editor. Never commit real connector names, machine-local paths, or environment IDs into tracked files.
4. **Run interactive prompts (Prompts 1-4) cleanly:**
   - For **Prompt 1**, review the cited web-research findings in chat first before the supervisor steers the active T3 Code main session into parallel audit/hardening worktrees.
   - For **Prompts 2 and 3**, confirm every reply starts with `Verified against:` backed by live thread/subagent state (`t3_thread_list(includeSubagents=true)`) rather than cached chat assumptions.
   - For **Prompt 4**, verify that unsaved decisions and rejected dead ends were flushed to durable repo/Drive docs (never into `operator-words.md`), then paste the emitted `<= 20`-line pointer prompt into the fresh Web AI session so it verifies live state and stops for your next instruction.
5. **Configure recurring schedules (Prompts 5 and 6):**
   - On **Gemini Web**, arm a recurring **1-hour (minimum interval), never-expiring** schedule with Prompt 5 (operator-gated) or Prompt 6 (unattended).
   - Run at most `1x hourly max` (never 4x staggered slots that collide within 1-6 minutes) and rotate the Web supervision thread every 12-15 wakeups via `web-handoff` (`node scripts/agent/overwatch.mjs prompt --kind web-handoff`) to prevent template inertia.
   - Confirm every scheduled wakeup, especially on `scheduled/fast tier` models, emits the forced 5-field structured checklist non-empty: `QUEUE_CLEANUP` (drain stale `t3_queue` callbacks before `settle`, `STALE_QUEUE_CALLBACKS`), `DRIVE_RECEIPT` (live `code/_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD`, `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), `ORCHESTRATOR_GATE` (telemetry, `SESSION_COMPACTED` early rotation, healthy Dedicated T3 Cron Supervisor, `NEVER run` cron on the Main Orchestrator), `STALL_&_PARALLEL` (`2-4` lanes, `modelSelection`, `25 min` watchdog, strict Thin-Coordinator, Split-by-Audit-Type, Anti-Substitution), and `EXTERNAL_SEARCH` (cited query + source, hourly cadence, stale `>= 90m`) or `NO_NEW_WAVE_DELTA` only when `HEAD` and all lanes are unchanged since the prior tick. A missing field is a failed wakeup.
   - Keep local 20-minute (`everyMs: 1200000`) checks on your **Dedicated T3 Cron Supervisor** thread — never bind a schedule with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator.
6. **Audit autonomous decisions after an unattended run (Prompt 6):**
   - Review the `Verified against:` reply, the autonomous decision(s) taken, and the independent T3 read-only (`edit: deny`) peer-review verdict.
   - Check the durable decision + alternatives + rollback entries recorded in `docs/` and `_handoff/HANDOFF.md` (AI prose is never written into `operator-words.md`).
   - Confirm the run respected [Unattended Mode Safety Boundaries](../../orchestrator/workflows/web-supervisor-prompts.md#unattended-mode-safety-boundaries) (zero destructive actions, zero force-pushes/releases, zero secrets/billing changes, zero fidelity downgrades).
7. **Know when to use CLI-generated prompts instead:** Run `node scripts/agent/overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>` whenever you need a self-contained CLI contract, automated JSON output, or a compact `--brief-out` file-backed pointer (`< 500` chars for `web-instructions`/`web-handoff`/`orchestrator-goal`/`worker-slice`/`adversarial-verifier`; `< 1,500` chars for `web-schedule`/`cron-supervisor`). Use the six lean prompts when your `@skills` are already active in the Web AI and you want concise per-turn prompts.

## Related Guides

- [Lean Web AI Supervisor Prompts (Canonical 6-Prompt Pack)](../../orchestrator/workflows/web-supervisor-prompts.md)
- [Schedule Generic Web Supervision Wakeups](web-supervision-schedule.md)
- [Set Up a Dedicated T3 Cron Supervisor and Mechanical Self-Rotation](t3-self-rotation-and-cron.md)
- [Drop-In Auto-Upgrade Prompts](upgrade-prompts.md)
- [Supervise Local Coding Harnesses from a Web AI](supervise-from-web-ai.md)
- [CLI Tools & Exit Codes Reference](../reference/cli-tools.md)
