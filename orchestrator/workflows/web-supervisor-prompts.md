# Lean Web AI Supervisor Prompts (8 Copy-Paste Prompts)

Eight lean, vendor-neutral copy-paste prompts for supervising local coding sessions from a Web AI (**Gemini Web**, **Claude Web**, **ChatGPT Web**) when your standing `@skills` are already loaded. **Primary path:** invoke the `supervisor-workflows` skill ([`../skills/supervisor-workflows/SKILL.md`](../skills/supervisor-workflows/SKILL.md)) by semantic intent so no prompt block is pasted into chat and rots context; route session handoffs directly to `web-session-handoff`. The eight cards below remain the copy-paste fallback for runtimes without skill loading. They complement the full CLI-generated contracts from `node scripts/agent/overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>` and are tuned for Web AIs with tight per-turn step limits: every prompt re-derives state live, preserves `operator-words.md` as human-only authority, steers the active T3 Code main session without spawning colliding duplicates, and enforces adversarial verification. The pack uses a two-tier split: Prompts 5-6 are hardened for `fast/scheduled tier` models with a forced 5-field output checklist, while Prompt 7 is an interactive `high-reasoning tier` deep compliance and omission audit companion; Prompt 8 covers zero-interference harness upgrades.

## Placeholders

Replace only the angle-bracket placeholders inside your live Web AI chat or schedule UI. Keep real connector names, machine-local paths, and live project IDs out of tracked repository files.

| Placeholder | Replace With |
| --- | --- |
| `<REPO_PATH>` | Target repository path or project identifier in your local workspace |
| `<TOPIC / GOAL>` | Specific feature, milestone, bug class, or pre-live-testing focus area |
| `<ver>` | Target `agent-overwatch` version label for your temporary `chore/overwatch-v<ver>` upgrade branch |
| `@<T3_CONNECTOR>` | Mention for your connected T3 Code MCP connector in your Web AI UI |
| `@<REMOTE_MCP_BRIDGE>` | Mention for your connected host-level Remote MCP bridge in your Web AI UI |

## Quick Picker

| # | Prompt | Mode | When to Use | Human-Gate Behavior |
| --- | --- | --- | --- | --- |
| 1 | [Pre-Live-Testing Deep Audit & Edge-Case Kickoff](#1-pre-live-testing-deep-audit--edge-case-kickoff) | Interactive Chat | Research uncovered edge cases, audit bugs/perf/UI-UX, and kick off parallel pre-release hardening with `agent-harness` telemetry and verifier gates | Reports cited web findings first, then steers active main session |
| 2 | [Full Supervision Check (Interactive Standard)](#2-full-supervision-check-interactive-standard) | Interactive Chat | Thorough mid-wave check of live threads, worktrees, rotation cutoffs, stale `t3_queue`, Drive receipt SHA, early compaction, and verifier proof | Reports `Verified against:` + gaps, then steers active main session if needed |
| 3 | [Full Supervision Check (Quick-Ping)](#3-full-supervision-check-quick-ping) | Interactive Fast Check | Low-token mid-run pulse check without dropping live-state, stale-queue, Drive-receipt, or verifier verification | Reports `Verified against:` + gaps and steers if needed |
| 4 | [Manual Web Session Handoff (Lean Pointer-Only)](#4-manual-web-session-handoff-lean-pointer-only) | Interactive Rollover | Closing a long Web AI chat cleanly to open a fresh session with zero stale recaps; use every 12-15 scheduled wakeups to clear template inertia | Flushes durable docs first; incoming session verifies live state and STOPs for your next prompt |
| 5 | [Scheduled Supervision Wakeup (Operator-Gated)](#5-scheduled-supervision-wakeup-operator-gated) | Recurring Web Schedule (`fast/scheduled tier`) | Daytime or active-milestone recurring wakeups (1x hourly max; rotate thread every 12-15 wakeups via Prompt 4 `web-handoff`) that must emit the forced 5-field checklist | Takes one bounded steer; pauses and escalates in reply whenever a real human decision is needed or all gates pass |
| 6 | [Unattended Scheduled Wakeup (Autonomous Decision + T3 Peer Review)](#6-unattended-scheduled-wakeup-autonomous-decision--t3-peer-review) | Overnight / AFK Schedule (`fast/scheduled tier`) | Unattended runs when you cannot answer routine engineering questions in real time (1x hourly max; rotate every 12-15 wakeups via Prompt 4 `web-handoff`) with the forced 5-field checklist | Researches, picks safest reversible option, requires T3 read-only peer review (`edit: deny`), logs rationale/alternatives/rollback, and halts only on hard safety boundaries or verified completion |
| 7 | [High-Reasoning Deep Compliance & Omission Audit](#7-high-reasoning-deep-compliance--omission-audit) | Interactive Chat (`high-reasoning tier`) | Companion audit to scheduled runs: catches omissions from operator words/manifests, missing `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`, dead wiring, mocked default-OFF tests, stale artifacts, and Drive integrity gaps | Reports `Verified against:` + concrete `file:line` gaps first, then steers the active T3 main session with zero duplicate spawns |
| 8 | [Zero-Interference Harness Upgrade](#8-zero-interference-harness-upgrade) | Interactive Chat / Maintenance | Upgrading `agent-overwatch` in an active adopted repo from an isolated `chore/overwatch-v<ver>` worktree without disrupting running sessions or GPU/RAM workloads | Steers the active T3 main session or isolated temp worktree, lands verified commits, prunes the worktree, and refreshes Drive `code/` single-flight |

---

## 1. Pre-Live-Testing Deep Audit & Edge-Case Kickoff

*Interactive Chat Mode - use before Live Testing to research edge cases, cross-check findings with citations, and steer parallel audit/hardening lanes with the full `agent-harness` evidence gates.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

From live state first (no guessing), let's research via web search (official docs, research papers, forums, issue trackers, real-world opinions/discussions), discuss, cross-check, and verify uncovered edge cases and failure-point prevention for <TOPIC / GOAL> - report your cited findings here first, then inform/steer the active T3 Code main session (don't spawn a colliding duplicate). When steering the active T3 Code main session or any active timer-loop thread(s), use `t3_thread_send` with explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.

Every edge case and failure point has to be handled before Live Testing: record this directive verbatim in `operator-words.md` first, run a full supervision check plus adversarial audit (bug hunt, empirical repro, property-based/regression tests, prove/break implicit invariants, hardcodes, no synthetic/mocked proxies), profile/optimize bottlenecks & hardware utilization, and prove first-time-user UI/UX discoverability against real user feedback/forums.

Before declaring any lane ready, prove the `agent-harness` gates from live evidence: before `settle`/archiving/rotating inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as already-handled/stale/duplicate vs live/unhandled - safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, and clear `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md` (`STALE_QUEUE_CALLBACKS` / `queuedStaleCount`), verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (not just `INDEX`; `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), treat early auto-compaction (`SESSION_COMPACTED`) as an immediate rotation trigger, pass the Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check with an independent read-only verifier, and apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`).

Spin up parallel sessions and swarms under the main session (isolated worktrees, explicit `modelSelection` per lane, independent read-only verifier) for all this work.

Sync/reconcile `TODO.md`, `HANDOFF.md`, and docs locally and on Drive, zero drift from operator words, verify assumptions, features, prior audit findings, and catch any silently ignored/deferred requests.
```

---

## 2. Full Supervision Check (Interactive Standard)

*Interactive Chat Mode - use for a full live-state supervision pass covering threads, subagents, worktrees, rotation cutoffs, Drive freshness, stale `t3_queue` callbacks, and verifier evidence.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Full supervision check from live state (no guessing): inspect live T3 threads including child subagents, worktrees, cron/watchdog health, rotation cutoffs, Drive freshness, and `operator-words.md` / `TODO.md` / `HANDOFF.md` drift.

Verify the `agent-harness` checks from live evidence: before `settle`/archiving/rotating inspect `t3_queue` entries (message + `targetRunId`) and safely cancel ONLY verified handled-callback/stale/duplicate callbacks (never blind-cancel all queued entries or live/unhandled/mid-flight work; promote still-needed follow-ups to the live successor; clear `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`; surface `STALE_QUEUE_CALLBACKS` / `queuedStaleCount`); verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (not just `INDEX`; `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`); treat early auto-compaction (`SESSION_COMPACTED`) as an immediate rotation trigger; verify prior audit findings and independent read-only verifier proof (Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check / fresh-binary proof, no mocked/synthetic proxies marked `DONE`); apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`).

Surface any stalled lanes, silently ignored/deferred/blocked items, or broken assumptions - run a quick web search (docs, papers, issues, forums) if any blocker is stuck or unverified.

Report `Verified against:` + concrete status/gaps, then steer the active T3 Code main session if action or local-to-Drive doc sync is needed (don't spawn a colliding duplicate), using `t3_thread_send` with explicit `mode: "steer"` (default `mode: "steer"`) for the active main session or any active timer-loop thread(s) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.
```

---

## 3. Full Supervision Check (Quick-Ping)

*Interactive Fast Mid-Run Check - compact single-paragraph pulse check preserving every live-verification, stale-queue, Drive-receipt, early-compaction, and zero-duplicate safeguard.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Full supervision check from live state (no guessing): inspect live T3 threads + subagents, stalled lanes, rotation cutoffs, early compaction (`SESSION_COMPACTED`), stale `t3_queue` callbacks (`STALE_QUEUE_CALLBACKS`; before `settle`/archiving/rotating inspect `t3_queue` message + `targetRunId` and cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or live/unhandled work; promote still-needed follow-ups; clear `--queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`), Drive receipt `code/_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`, not just `INDEX`), `operator-words.md`/`TODO.md`/`HANDOFF.md` drift, independent read-only verifier proof (Omission Audit / Wiring & Default-Path Check / Fresh-Artifact Check), and any silently ignored/blocked/mocked items (web-search docs/forums/papers if any blocker is stuck). Report `Verified against:` + gaps and steer the active main session or any active timer-loop thread(s) if needed via `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`; `queue`/`restart` only when intentionally queueing/restarting; never `mode: "steer"` on initial `t3_thread_launch`/worker launches), no duplicate spawns.
```

---

## 4. Manual Web Session Handoff (Lean Pointer-Only)

*Interactive Session Rollover - pairs with `@web-session-handoff` (`overwatch.mjs prompt --kind web-handoff`) to flush durable docs first and emit a `<= 20`-line pointer-only handoff prompt. Run it every 12-15 scheduled wakeups to rotate the Web supervision thread and clear template inertia.*

```text
@web-session-handoff @pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Wrapping up to start a fresh session - flush any unsaved decisions, rejected dead ends, and verified research into durable repo/Drive docs first (never put AI prose in `operator-words.md`), then emit a `<= 20`-line pointer-only handoff prompt (Stranger Test: repo/Drive `INDEX`/doc pointers, `<= 5` constraints/dead ends with `WHY`, `KNOWN GAP:` lines - no logs or stale status recaps).

Use this handoff every 12-15 scheduled wakeups to rotate the Web supervision thread and clear template inertia, then re-arm the schedule with Prompt 5 or Prompt 6.

Include the incoming rule: verify live state first (`t3_thread_list(includeSubagents=true)`, Drive `INDEX`, `code/_DRIVE_SYNC_RECEIPT.json` SHA vs `HEAD`, `operator-words.md`, `TODO.md`), start with `Verified against:`, and STOP for my next prompt (never auto-dispatch).

Steer the active main session or any active timer-loop thread(s) with `t3_thread_send` and explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and safely cancel ONLY verified handled-callback/stale/duplicate callbacks; never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, and record evidence in `_handoff/HANDOFF.md`.
```

---

## 5. Scheduled Supervision Wakeup (Operator-Gated)

*Recurring Web Schedule - default scheduled supervision prompt, hardened for `fast/scheduled tier` models (1-hour minimum never-expiring recurring interval on Gemini Web) that advances work in bounded steers, forces the 5-field checklist, and pauses for real human decisions.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Scheduled supervision wakeup for <REPO_PATH> - derive the active wave from live state first (no guessing) and emit the forced 5-field checklist below before any steer. This prompt is hardened for fast/scheduled tier models (`scheduled/fast tier` in telemetry): a missing or empty field is a failed wakeup.

Forced 5-field structured output checklist (emit ALL five fields non-empty on every tick):
1. QUEUE_CLEANUP: before `settle`/archiving/rotating inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work; safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work; promote still-needed follow-ups to the live successor; surface `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
2. DRIVE_RECEIPT: verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (not just `INDEX`); surface `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`.
3. ORCHESTRATOR_GATE: read age/items/runs telemetry (`node scripts/agent/overwatch.mjs wakeup --repo . --json`) AND check early auto-compaction (`SESSION_COMPACTED`); rotate cleanly via `_handoff/HANDOFF.md` if triggered (`>= 150m` age, `>= 800` items, `>= 30` runs, or `SESSION_COMPACTED`); confirm the Dedicated T3 Cron Supervisor is healthy and NEVER run cron on the Main Orchestrator.
4. STALL_&_PARALLEL: surface `>= 25m` stalled workers, then check strict Thin-Coordinator delegation (delegate every implementation/cleanup slice; no solo-coding) and explicit-tier routing (`modelSelection` per lane; mechanical checks on `bulk tier`, visual/UI + doc/Diataxis + milestone/release audits on an independent read-only `high-reasoning tier`; Anti-Substitution for `Blocked` / `PARTIAL` / `STUB` / `DEFERRED`).
5. EXTERNAL_SEARCH: 1 concrete cited search query + source URL for the active wave's hardest risk (Context7, official docs, papers, forums; hourly cadence, stale `>= 90m`), OR explicit `NO_NEW_WAVE_DELTA` ONLY when `HEAD` and all lanes are unchanged since the prior tick.

Operator-gated escalation: take one bounded steering action on the active T3 Code main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting and never `mode: "steer"` for initial `t3_thread_launch`/worker launches (never spawn a colliding duplicate or poll back-to-back); if all gates pass or a real human decision is needed, escalate clearly in this reply, pause and ask the operator, and never report `DONE` while any gap remains. Keep work under isolated parallel worktrees (`<= 1` writer each, explicit `modelSelection`, independent read-only verifier) and sync local-to-Drive docs through the local harness.

Cadence and rotation: run at most 1x hourly max (no staggered multi-slot collisions such as 4x slots within 1-6 minutes), and rotate the Web supervision thread every 12-15 wakeups via Prompt 4 (`web-handoff`): `node scripts/agent/overwatch.mjs prompt --kind web-handoff`.

Return `Verified against:`, all 5 fields non-empty, cited findings (if any), status/gaps (`file:line`), and steered/active T3 thread IDs.
```

---

## 6. Unattended Scheduled Wakeup (Autonomous Decision + T3 Peer Review)

*Overnight / AFK Recurring Schedule - hardened for `fast/scheduled tier` models; use when you are away and cannot supply a real human decision, so the Web AI emits the forced 5-field checklist, makes evidence-backed reversible engineering decisions, and routes them through an independent T3 read-only peer review (`edit: deny`) before landing.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Unattended scheduled supervision wakeup for <REPO_PATH> (operator is away - do not stall on routine engineering decisions). Derive the active wave from live state first (no guessing) and emit the forced 5-field checklist below before any steer. This prompt is hardened for fast/scheduled tier models (`scheduled/fast tier` in telemetry): a missing or empty field is a failed wakeup.

Forced 5-field structured output checklist (emit ALL five fields non-empty on every tick):
1. QUEUE_CLEANUP: before `settle`/archiving/rotating inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work; safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work; promote still-needed follow-ups to the live successor; surface `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
2. DRIVE_RECEIPT: verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (not just `INDEX`); surface `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`.
3. ORCHESTRATOR_GATE: read age/items/runs telemetry (`node scripts/agent/overwatch.mjs wakeup --repo . --json`) AND check early auto-compaction (`SESSION_COMPACTED`); rotate cleanly via `_handoff/HANDOFF.md` if triggered (`>= 150m` age, `>= 800` items, `>= 30` runs, or `SESSION_COMPACTED`); confirm the Dedicated T3 Cron Supervisor is healthy and NEVER run cron on the Main Orchestrator.
4. STALL_&_PARALLEL: surface `>= 25m` stalled workers, then check strict Thin-Coordinator delegation (delegate every implementation/cleanup slice; no solo-coding), explicit-tier routing (`modelSelection` per lane; mechanical checks on `bulk tier`, visual/UI + doc/Diataxis + milestone/release audits on an independent read-only `high-reasoning tier`; Anti-Substitution for `Blocked` / `PARTIAL` / `STUB` / `DEFERRED`), and Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`).
5. EXTERNAL_SEARCH: 1 concrete cited search query + source URL for the active wave's hardest risk (Context7, official docs, papers, forums; hourly cadence, stale `>= 90m`), OR explicit `NO_NEW_WAVE_DELTA` ONLY when `HEAD` and all lanes are unchanged since the prior tick.

Autonomous decision rule: when an ambiguity or engineering choice would normally wait for a human decision, run a focused web search (official docs, research papers, forums, issue trackers, real-world opinions), choose the safest reversible research-backed option consistent with `operator-words.md` (never lower fidelity, never mark synthetic/mocked proxies `DONE`, never run destructive/irreversible actions or touch secrets/billing/remote pushes), and route the decision + rationale + alternatives + rollback path through the active T3 Code main session AND an independent read-only T3 peer-review session (`edit: deny`) to challenge before landing. Log the decision, rationale, alternatives, and rollback in `docs/` and `_handoff/HANDOFF.md` so the operator can audit or override it later (never put AI prose in `operator-words.md`). When steering the active T3 Code main session or any active timer-loop thread(s), use `t3_thread_send` with explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.

Halt only on hard safety boundaries (irreversible/destructive action, missing credentials/billing, or an `operator-words.md` conflict unsolvable without lowering fidelity) or verified completion; keep one bounded steering action per tick (no colliding duplicates or back-to-back polling) under isolated parallel worktrees (`<= 1` writer each, explicit `modelSelection`, independent read-only verifier).

Cadence and rotation: run at most 1x hourly max (no staggered multi-slot collisions such as 4x slots within 1-6 minutes), and rotate the Web supervision thread every 12-15 wakeups via Prompt 4 (`web-handoff`): `node scripts/agent/overwatch.mjs prompt --kind web-handoff`.

Return `Verified against:`, all 5 fields non-empty, autonomous decision(s) taken + T3 peer-review verdict, cited findings, status/gaps (`file:line`), and active T3 thread IDs.
```

---

## 7. High-Reasoning Deep Compliance & Omission Audit

*Prompt 7 - Interactive Chat Mode (`high-reasoning tier`) - dedicated companion to lightweight `fast/scheduled tier` runs (Prompts 5-6) that catches omissions, missing research evidence, dead wiring, mocked opt-in guards, stale artifacts, and Drive integrity gaps.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

High-reasoning tier deep compliance and omission audit for <REPO_PATH> - an interactive companion to lightweight fast/scheduled tier runs (Prompts 5-6). Derive live state first (no guessing) and catch what scheduled ticks gloss over; report `Verified against:` plus concrete `file:line` gaps first, then steer the active T3 Code main session (zero duplicate spawns).

1. Omission Audit: cross-check `docs/reference/requirements/operator-words.md` and pinned version/prerequisite manifests against the active wave's commits, docs, tests, and templates for omissions, not just diff lines (silently deferred/blocked items, missing docs/release/skill sync, dropped invariants).
2. Research evidence: audit recent worker logs/summaries for mandatory `RESEARCH_EVIDENCE` or explicit `RESEARCH_NEEDED:`; flag silent parametric-memory fallback and missing before/after performance measurements on runtime/compute changes.
3. Wiring & fresh artifacts: verify live production wiring (no unmounted/dead/tree-shaken code), at least one non-mocked E2E enablement test for opt-in (`default OFF`) guards, and the Fresh-Artifact Check (tested binaries and artifacts built after the latest patch commit).
4. Drive integrity: verify the live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD`, fail-closed read-only `--check-dedupe` (`rclone dedupe --dedupe-mode list`), atomic `_COMPLETE.json` markers, and immutable milestone `snapshots/`.
5. Steer, don't duplicate: send the concrete gap list and required fixes to the active T3 Code main session (or live worker lanes) without spawning colliding duplicates, using `t3_thread_send` with explicit `mode: "steer"` (default `mode: "steer"`) for the active main session or any active timer-loop thread(s) so the steer lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work; promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`. Confirm `Verified against:` and the three verifier gates (Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check) before reporting complete.
```

---

## 8. Zero-Interference Harness Upgrade

*Prompt 8 - Interactive Chat / Maintenance Mode - copy-paste Web prompt for upgrading `agent-overwatch` in an active adopted repository from an isolated `chore/overwatch-v<ver>` temporary worktree without disrupting running sessions or GPU/RAM workloads.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Zero-interference `agent-overwatch` harness upgrade for <REPO_PATH> from live state (no guessing): inspect `t3_thread_list(includeSubagents=true)` first to map live sessions, subagents, and active worktrees so running sessions and GPU/RAM workloads are never disrupted.

Do not spawn a colliding duplicate session. Steer the active T3 Code main session or any active timer-loop thread(s) with `t3_thread_send` and explicit `mode: "steer"` (default `mode: "steer"`) so the message lands in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches. Steer the active T3 Code main session (or, when isolation is needed, an isolated temporary worktree `chore/overwatch-v<ver>` branched from the active base) to upgrade harness scripts/templates with the existing single-writer discipline (`agent-overwatch upgrade --repo .` dry-run, then `--apply`), preserving `.agent-harness.json`, the managed `AGENTS.md` block, and project-owned rules. Before `settle`/archiving/rotating any thread, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work; safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.

Run the upgrade gates inside that worktree: `node scripts/agent/overwatch.mjs verify --repo . --skip-hooks`, `node scripts/agent/overwatch.mjs audit --repo . --stage all --strict`, and `node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict`. Land clean commits on the upgrade branch, merge through the normal verified path, prune the temporary `chore/overwatch-v<ver>` worktree (`git worktree remove` + `git worktree prune`), and refresh Drive `code/` cleanly via single-flight `drive-code-sync.mjs --check-dedupe --apply` with `--repo . --remote <remote>:<project>/code` (never stack a second sync on the same folder).

Report `Verified against:`, the inspected live sessions/worktrees, upgrade and gate results (`file:line` for any gap), landed commits, worktree prune status, Drive receipt/`code/` SHA vs `HEAD`, and steered/active T3 thread IDs.
```

---

## Unattended Mode Safety Boundaries

Prompt 6 keeps overnight or AFK runs moving without relaxing verification or governance. Use this split to decide whether a choice may proceed autonomously or must halt for the operator:

- **Allowed autonomously (must cite web research + pass independent T3 `edit: deny` peer review + log rationale/alternatives/rollback in `docs/` and `HANDOFF.md`):**
  - Reversible architecture, module layout, data-structure, or algorithm choices consistent with `operator-words.md`.
  - Regression/property-based test design, profiling optimizations with zero fidelity loss, and first-time-user UI/UX polish backed by docs/forum evidence.
  - Worktree lane splits, stalled-lane restarts, mechanical `HANDOFF.md` rotation, 12-15 wakeup `web-handoff` thread rotation, and local-to-Drive doc reconciliation.
- **ALWAYS halts and escalates to the human operator:**
  - Destructive or irreversible actions (deleting user data, dropping branches/tags, `git push --force`, publishing packages or releases, mutating production state).
  - Touching secrets, credentials, OAuth tokens, API keys, or paid billing/wallet actions.
  - Any conflict with `docs/reference/requirements/operator-words.md` that cannot be resolved without waiving a requirement, lowering fidelity, or marking a synthetic/mocked proxy `DONE`.
  - Writing AI-authored prose into `operator-words.md` (that file remains strictly human-only verbatim authority).

## Related Workflows

- [`scheduled-wakeup.md`](scheduled-wakeup.md) - Canonical `overwatch.mjs prompt --kind web-schedule` contract and Dedicated T3 Cron Supervisor arming steps
- [`web-session-handoff.md`](web-session-handoff.md) - Canonical `overwatch.mjs prompt --kind web-handoff` pointer-only handoff template
- [`web-custom-instructions.md`](web-custom-instructions.md) - Drop-in 3-rule vendor-neutral Web AI custom instructions (`overwatch.mjs prompt --kind web-instructions`)
- [`recovery-playbooks.md`](recovery-playbooks.md) - 11-scenario failure, drift, and missed-rotation recovery playbooks
- [`docs/how-to/web-supervisor-prompts.md`](../../docs/how-to/web-supervisor-prompts.md) - How-to guide for selecting, pasting, and running these 8 prompts
