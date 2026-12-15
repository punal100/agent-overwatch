# Lean Web AI Supervisor Prompts (6 Copy-Paste Prompts)

Six lean, vendor-neutral copy-paste prompts for supervising local coding sessions from a Web AI (**Gemini Web**, **Claude Web**, **ChatGPT Web**) when your standing `@skills` are already loaded. They complement the full CLI-generated contracts from `node scripts/agent/overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>` and are tuned for Web AIs with tight per-turn step limits: every prompt re-derives state live, preserves `operator-words.md` as human-only authority, steers the active T3 Code main session without spawning colliding duplicates, and enforces adversarial verification.

## Placeholders

Replace only the angle-bracket placeholders inside your live Web AI chat or schedule UI. Keep real connector names, machine-local paths, and live project IDs out of tracked repository files.

| Placeholder | Replace With |
| --- | --- |
| `<REPO_PATH>` | Target repository path or project identifier in your local workspace |
| `<TOPIC / GOAL>` | Specific feature, milestone, bug class, or pre-live-testing focus area |
| `@<T3_CONNECTOR>` | Mention for your connected T3 Code MCP connector in your Web AI UI |
| `@<REMOTE_MCP_BRIDGE>` | Mention for your connected host-level Remote MCP bridge in your Web AI UI |

## Quick Picker

| # | Prompt | Mode | When to Use | Human-Gate Behavior |
| --- | --- | --- | --- | --- |
| 1 | [Pre-Live-Testing Deep Audit & Edge-Case Kickoff](#1-pre-live-testing-deep-audit--edge-case-kickoff) | Interactive Chat | Research uncovered edge cases, audit bugs/perf/UI-UX, and kick off parallel pre-release hardening | Reports cited web findings first, then steers active main session |
| 2 | [Full Supervision Check (Interactive Standard)](#2-full-supervision-check-interactive-standard) | Interactive Chat | Thorough mid-wave check of live threads, worktrees, rotation cutoffs, Drive sync, and verifier proof | Reports `Verified against:` + gaps, then steers active main session if needed |
| 3 | [Full Supervision Check (Quick-Ping)](#3-full-supervision-check-quick-ping) | Interactive Fast Check | Low-token mid-run pulse check without dropping live-state verification | Reports `Verified against:` + gaps and steers if needed |
| 4 | [Manual Web Session Handoff (Lean Pointer-Only)](#4-manual-web-session-handoff-lean-pointer-only) | Interactive Rollover | Closing a long Web AI chat cleanly to open a fresh session with zero stale recaps | Flushes durable docs first; incoming session verifies live state and STOPs for your next prompt |
| 5 | [Scheduled Supervision Wakeup (Operator-Gated)](#5-scheduled-supervision-wakeup-operator-gated) | Recurring Web Schedule | Daytime or active-milestone recurring wakeups (1x hourly max; 1-hour recurring floor on Gemini Web; rotate thread every 12-15 wakeups via `web-handoff`) | Takes one bounded steer; escalates in reply whenever a real human decision is needed or all gates pass |
| 6 | [Unattended Scheduled Wakeup (Autonomous Decision + T3 Peer Review)](#6-unattended-scheduled-wakeup-autonomous-decision--t3-peer-review) | Overnight / AFK Schedule | Unattended runs when you cannot answer routine engineering questions in real time (1x hourly max; rotate thread every 12-15 wakeups via `web-handoff`) | Researches, picks safest reversible option, requires T3 read-only peer review (`edit: deny`), and halts only on hard safety boundaries or completion |

---

## 1. Pre-Live-Testing Deep Audit & Edge-Case Kickoff

*Interactive Chat Mode — use before Live Testing to research edge cases, cross-check findings with citations, and steer parallel audit/hardening lanes.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

From live state first (no guessing), let's research via web search (official docs, research papers, forums, issue trackers, real-world opinions/discussions), discuss, cross-check, and verify uncovered edge cases and failure-point prevention for <TOPIC / GOAL> — report your cited findings here first, then inform/steer the active T3 Code main session (don't spawn a colliding duplicate).

Every edge case and failure point has to be handled before Live Testing: record this directive verbatim in `operator-words.md` first, run a full supervision check plus adversarial audit (bug hunt, empirical repro, property-based/regression tests, prove/break implicit invariants, hardcodes, no synthetic/mocked proxies), profile/optimize bottlenecks & hardware utilization, and prove first-time-user UI/UX discoverability against real user feedback/forums.

Spin up parallel sessions and swarms under the main session (isolated worktrees, explicit models, independent read-only verifier) for all this work.

Sync/reconcile `TODO.md`, `HANDOFF.md`, and docs locally and on Drive, zero drift from operator words, verify assumptions, features, prior audit findings, and catch any silently ignored/deferred requests.
```

---

## 2. Full Supervision Check (Interactive Standard)

*Interactive Chat Mode — use for a full live-state supervision pass covering threads, subagents, worktrees, rotation cutoffs, Drive freshness, and verifier evidence.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Full supervision check from live state (no guessing): inspect live T3 threads including child subagents, worktrees, cron/watchdog health, rotation cutoffs, Drive freshness, and `operator-words.md` / `TODO.md` / `HANDOFF.md` drift.

Verify prior audit findings, independent read-only verifier evidence (no mocked/synthetic proxies marked `DONE`), and surface any stalled lanes, silently ignored/deferred/blocked items, or broken assumptions — run a quick web search (docs, papers, issues, forums) if any blocker is stuck or unverified.

Report `Verified against:` + concrete status/gaps, then steer the active T3 Code main session if action or local↔Drive doc sync is needed (don't spawn a colliding duplicate).
```

---

## 3. Full Supervision Check (Quick-Ping)

*Interactive Fast Mid-Run Check — compact single-paragraph pulse check preserving every live-verification and zero-duplicate safeguard.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Full supervision check from live state (no guessing): check live T3 threads + subagents, stalled lanes, rotation cutoffs, Drive freshness, `operator-words.md`/`TODO.md`/`HANDOFF.md` drift, read-only verifier proof, and any silently ignored/blocked/mocked items (web-search docs/forums/papers if any blocker is stuck). Report `Verified against:` + gaps and steer the active main session if needed (no duplicate spawns).
```

---

## 4. Manual Web Session Handoff (Lean Pointer-Only)

*Interactive Session Rollover — pairs with `@web-session-handoff` (`overwatch.mjs prompt --kind web-handoff`) to flush durable docs first and emit a `<= 20`-line pointer-only handoff prompt.*

```text
@web-session-handoff @pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Wrapping up to start a fresh session — flush any unsaved decisions, rejected dead ends, and verified research into durable repo/Drive docs first (never put AI prose in `operator-words.md`), then emit a `<= 20`-line pointer-only handoff prompt (Stranger Test: repo/Drive `INDEX`/doc pointers, `<= 5` constraints/dead ends with `WHY`, `KNOWN GAP:` lines — no logs or stale status recaps).

Include the incoming rule: verify live state first (`t3_thread_list(includeSubagents=true)`, Drive `INDEX`, `operator-words.md`, `TODO.md`), start with `Verified against:`, and STOP for my next prompt (never auto-dispatch).
```

---

## 5. Scheduled Supervision Wakeup (Operator-Gated)

*Recurring Web Schedule — default scheduled supervision prompt (1-hour minimum never-expiring recurring interval on Gemini Web) that advances work in bounded steers and pauses for real human decisions.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Scheduled supervision wakeup for <REPO_PATH> — derive the active wave from live state first (no guessing): inspect live T3 threads including child subagents, worktrees, cron/watchdog health, mechanical rotation cutoffs, Drive freshness, and `operator-words.md` / `GOAL.md` / `TODO.md` / `HANDOFF.md` drift.

Verify assumptions, prior audit findings, and any stalled lanes or silently ignored / `Blocked` / `PARTIAL` / `STUB` / `DEFERRED` items. If any blocker is stuck, unverified, or needs deeper edge-case coverage, run a focused web search (official docs, research papers, forums, issue trackers, real-world opinions) and report your cited findings first.

Take one bounded action to inform/steer the active T3 Code main session (never spawn a colliding duplicate or poll back-to-back), keeping work under isolated parallel worktrees (`<= 1` writer each, explicit models, independent read-only verifier) and enforcing: adversarial audit (`overwatch.mjs audit/verify/doctor/wakeup`, bug hunt, empirical repro, property-based/regression tests, prove/break implicit invariants, hardcodes, no synthetic/mocked proxies marked `DONE`), bottleneck profiling & hardware utilization (zero fidelity loss), first-time-user UI/UX discoverability (forum/issue proof + `read_image` spot-checks), and local ↔ Drive doc sync via the local harness.

If a rotation cutoff fired (including early auto-compaction `SESSION_COMPACTED`), trigger a clean `HANDOFF.md` rotation; if all gates pass or a real human decision is needed, escalate clearly in this reply so I can pause the schedule (never report `DONE` while any gap remains). Return `Verified against:`, cited findings (if any), status/gaps (`file:line`), and steered/active T3 thread IDs.

Required forced 5-field structured output checklist (emit EVERY field non-empty on every wakeup, especially on `scheduled/fast tier` models; a missing field is a failed wakeup):
- `QUEUE_CLEANUP`: inspect and cancel stale `t3_queue` callbacks before `settle`; surface `STALE_QUEUE_CALLBACKS` / `queuedStaleCount`.
- `DRIVE_RECEIPT`: verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD`, not just `INDEX`; surface `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`.
- `ORCHESTRATOR_GATE`: single-plane T3 telemetry (`node scripts/agent/overwatch.mjs wakeup --repo . --json`); check age `>= 150m` / `>= 800` items / `>= 30` runs AND early auto-compaction (`SESSION_COMPACTED`) -> rotate via `_handoff/HANDOFF.md` if triggered; confirm the Dedicated T3 Cron Supervisor is healthy and `NEVER run` cron on the Main Orchestrator.
- `STALL_&_PARALLEL`: `2-4` isolated lanes with explicit `modelSelection`, the `25 min` stall watchdog (`>= 25m` silent lanes), strict Thin-Coordinator delegation (delegate every implementation and cleanup slice; never solo-code), Split-by-Audit-Type verifier routing (`bulk tier` mechanical checks escalating Round-2+ math/CUDA/geometry/concurrency bugs vs independent Read-Only `high-reasoning tier` for visual/UI, doc-alignment/Diataxis, and milestone/release audits), and Anti-Substitution (`Blocked` / `PARTIAL` / `STUB` / `DEFERRED` surfaced, never `DONE`).
- `EXTERNAL_SEARCH`: 1 concrete cited web/docs search query + source (Context7, official docs, papers, forums; hourly cadence, stale `>= 90m`) for the active slice's risk, OR explicit `NO_NEW_WAVE_DELTA` ONLY when `HEAD` and all lanes are unchanged since the prior tick.

Cadence and template inertia: run at most `1x hourly max` (never 4x staggered slots that collide within 1-6 minutes), and rotate the Web supervision thread every 12-15 wakeups via `web-handoff` (`node scripts/agent/overwatch.mjs prompt --kind web-handoff`) so the standing prompt never ossifies.
```

---

## 6. Unattended Scheduled Wakeup (Autonomous Decision + T3 Peer Review)

*Overnight / AFK Recurring Schedule — use when you are away and cannot supply a real human decision, so the Web AI makes evidence-backed reversible engineering decisions and routes them through an independent T3 read-only peer review (`edit: deny`) before landing.*

```text
@pc-dev-workspace @t3-code-agent @project-drive-sync @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE>

Unattended scheduled supervision wakeup for <REPO_PATH> (operator is away — do not stall on routine engineering decisions). Derive the active wave from live state first (no guessing): inspect live T3 threads including child subagents, worktrees, cron/watchdog health, mechanical rotation cutoffs, Drive freshness, and `operator-words.md` / `GOAL.md` / `TODO.md` / `HANDOFF.md` drift, verifying prior audit findings and surfacing any stalled lanes or silently ignored / `Blocked` / `PARTIAL` / `STUB` / `DEFERRED` items.

When an ambiguity or engineering choice would normally wait for a human decision, run a focused web search (official docs, research papers, forums, issue trackers, real-world opinions), choose the safest reversible evidence-backed option consistent with `operator-words.md` (never lower fidelity, never mark synthetic/mocked proxies `DONE`, never run destructive/irreversible actions or touch secrets/billing/remote pushes), and hand the decision + rationale + alternatives + rollback path to both the active T3 Code main session and an independent read-only peer-review session (`edit: deny`) to challenge before landing. Record the decision in `docs/` and `HANDOFF.md` so the operator can audit or override it later (never put AI prose in `operator-words.md`).

Keep work advancing in one bounded steer (no colliding duplicates or back-to-back polling) under isolated parallel worktrees (`<= 1` writer each, explicit models, independent read-only verifier) enforcing adversarial audit (`overwatch.mjs audit/verify/doctor/wakeup`, bug hunt, empirical repro, property-based/regression tests, prove/break implicit invariants, hardcodes), bottleneck profiling & hardware utilization (zero fidelity loss), first-time-user UI/UX discoverability (forum/issue proof + `read_image` spot-checks), and local ↔ Drive doc sync via the local harness.

Trigger a clean `HANDOFF.md` rotation if a cutoff fired (including early auto-compaction `SESSION_COMPACTED`), and stop/escalate only on hard safety boundaries (irreversible/destructive action, missing credentials/billing, or an `operator-words.md` conflict unsolvable without lowering fidelity) or when all gates genuinely pass. Return `Verified against:`, autonomous decision(s) taken + T3 peer-review verdict, cited findings, status/gaps (`file:line`), and active T3 thread IDs.

Required forced 5-field structured output checklist (emit EVERY field non-empty on every wakeup, especially on `scheduled/fast tier` models; a missing field is a failed wakeup):
- `QUEUE_CLEANUP`: inspect and cancel stale `t3_queue` callbacks before `settle`; surface `STALE_QUEUE_CALLBACKS` / `queuedStaleCount`.
- `DRIVE_RECEIPT`: verify live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD`, not just `INDEX`; surface `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`.
- `ORCHESTRATOR_GATE`: single-plane T3 telemetry (`node scripts/agent/overwatch.mjs wakeup --repo . --json`); check age `>= 150m` / `>= 800` items / `>= 30` runs AND early auto-compaction (`SESSION_COMPACTED`) -> rotate via `_handoff/HANDOFF.md` if triggered; confirm the Dedicated T3 Cron Supervisor is healthy and `NEVER run` cron on the Main Orchestrator.
- `STALL_&_PARALLEL`: `2-4` isolated lanes with explicit `modelSelection`, the `25 min` stall watchdog (`>= 25m` silent lanes), strict Thin-Coordinator delegation (delegate every implementation and cleanup slice; never solo-code), Split-by-Audit-Type verifier routing (`bulk tier` mechanical checks escalating Round-2+ math/CUDA/geometry/concurrency bugs vs independent Read-Only `high-reasoning tier` for visual/UI, doc-alignment/Diataxis, and milestone/release audits), and Anti-Substitution (`Blocked` / `PARTIAL` / `STUB` / `DEFERRED` surfaced, never `DONE`).
- `EXTERNAL_SEARCH`: 1 concrete cited web/docs search query + source (Context7, official docs, papers, forums; hourly cadence, stale `>= 90m`) for the active slice's risk, OR explicit `NO_NEW_WAVE_DELTA` ONLY when `HEAD` and all lanes are unchanged since the prior tick.

Cadence and template inertia: run at most `1x hourly max` (never 4x staggered slots that collide within 1-6 minutes), and rotate the Web supervision thread every 12-15 wakeups via `web-handoff` (`node scripts/agent/overwatch.mjs prompt --kind web-handoff`) so the standing prompt never ossifies.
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

- [`scheduled-wakeup.md`](scheduled-wakeup.md) — Canonical `overwatch.mjs prompt --kind web-schedule` contract and Dedicated T3 Cron Supervisor arming steps
- [`web-session-handoff.md`](web-session-handoff.md) — Canonical `overwatch.mjs prompt --kind web-handoff` pointer-only handoff template
- [`web-custom-instructions.md`](web-custom-instructions.md) — Drop-in 3-rule vendor-neutral Web AI custom instructions (`overwatch.mjs prompt --kind web-instructions`)
- [`recovery-playbooks.md`](recovery-playbooks.md) — 11-scenario failure, drift, and missed-rotation recovery playbooks
- [`docs/how-to/web-supervisor-prompts.md`](../../docs/how-to/web-supervisor-prompts.md) — How-to guide for selecting, pasting, and running these 6 prompts
