# Handoff Protocol & Never Rules

Owned by `web-session-handoff`. Load the standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) alongside it and verify with lean project gates before declaring the successor oriented.

- **Brand-new session requirement:** every handoff opens a brand-new session; use a fresh session instead of pasting a cold-start handoff into an existing long session.
- **Model tiers:** the successor resolves `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config; keep providers enabled and never guess models.

## Durable-State Destinations

- Accepted decisions go into the owning repository document with date and evidence; do not leave them in transient conversation prose.
- Rejected dead ends record what was attempted, why it failed, and the smallest reproducer so the successor never wastes a cycle repeating them.
- Verified research records each cited finding with source, version, and confidence in a `research/` note or the owning `docs/` page.
- Live pointers keep raw `.md` `INDEX.md` (a `<=1-page pointer map`), the mandatory `docs/` folder, and the active roadmap current; route release/decision history into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/` small docs rather than bloating `INDEX.md`.
- Never seed AI prose into `docs/reference/requirements/operator-words.md`; it stays human-only Rank-1 authority holding verbatim operator words.
- Record any unverified, blocked, or open item as an explicit `KNOWN GAP:` line in the durable artifact; clean `.cache/briefs/` after use.

## Pointer Budget & Stranger Test

- Emit `<= 20` lines: generic `<project-id>`, repository paths, the raw `.md` `INDEX.md` path, mandatory `docs/` paths, and active document locations.
- Keep to `<= 5` standing constraints or rejected dead ends, each with an explicit `WHY`.
- One `KNOWN GAP:` line per unverified, blocked, or open item; zero pasted logs, code dumps, transcript excerpts, or cached status prose.
- **Approval & reply friction:** keep delta-only replies `<= 12-15` lines, use `Always allow` on Turn 2, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot.
- **Successor-before-settle:** drain active wave first, then confirm the successor is `running` via `t3_thread_list` (`SUCCESSOR_NOT_RUNNING`) before stopping, settling, or archiving (no 0-active-session gap); escalate a repeated `VIOLATION` on 2 consecutive turns (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker.
- A fresh session with zero prior conversation memory must orient solely from pointers plus live tools; if it needs the old transcript, Step 1 is incomplete and the pointer prompt is rejected.

## Incoming Verification & Stop

- **Turn-2 MCP activation:** When Web MCP connectors activate starting on Turn 2 of a fresh session, bind project scope and handoff pointers on Turn 1, then run the live MCP checks below and open with `Verified against:` on Turn 2.
- Verify live state directly: `t3_thread_list(includeSubagents=true)`, raw `.md` `INDEX.md`, mandatory `docs/`, `docs/reference/requirements/operator-words.md`, and `TODO.md` plus active roadmaps.
- Open the first reply with a 1-line `Verified against:` header naming exact sources checked.
- Report disagreements between pointers and live state as `VIOLATION` or explicit `KNOWN GAP:`, never silently.
- **STOP** after reporting. The operator decides the next prompt; never auto-dispatch, auto-launch a worker, or act unasked.

## Never

| Do not | Because |
| --- | --- |
| Paste logs, code dumps, or a narrative recap into the handoff prompt | The successor inherits stale claims and stops verifying live state |
| Seed AI-written prose into `docs/reference/requirements/operator-words.md` | Rank-1 authority must stay verbatim operator wording |
| Skip Step 1 because the pointer prompt "already explains it" | Unflushed decisions and rejected dead ends are lost at the session boundary |
| Exceed `<= 20` pointer lines or `<= 5` constraints/dead ends with `WHY` | Long handoffs recreate the context rot they were meant to prevent; pair with `Always allow` Turn 2 and `<= 12-15`-line replies to avoid `100+`-click approval churn |
| Let the successor act on the handoff without a `Verified against:` header | Unverified continuation is indistinguishable from parroted memory |
| Auto-dispatch or auto-launch the next slice from the successor | The operator owns the next prompt; a handoff is a pause, not a command |
| Mix a recurring supervision loop (the periodic Web supervision prompt kind) into a manual `web-handoff` prompt | Recurring supervision loops have their own dedicated prompt and lifecycle; a manual handoff is a one-shot pause for the operator, and mixing the two breaks both contracts |
| Append per-turn or per-release narrative logs to `INDEX.md` | `INDEX.md` is a `<=1-page pointer map` of current identity, active branch/HEAD, session topology, and links only; bloated indexes rot context |

## Gate Notes

- Copy the one-block handoff template from [`../../../workflows/web-session-handoff.md`](../../../workflows/web-session-handoff.md) for a blank start; keep the outgoing session focused on flushing state before drafting.
- Confirm lean project gates and a fresh `Verified against:` check before declaring the successor oriented; keep the routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim operator-words) and reserve heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans for explicit milestone/release gates.
- Keep fresh artifacts content-anchored when handing off build proof: tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) plus `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256; never walk gitignored paths and never stamp or rely on HEAD SHA alone.
- For retiring `t3_queue` callbacks and `mode: "steer"`, follow the sole-owner `t3-code-agent` classification and drain rules instead of duplicating them here; keep `STALE_QUEUE_CALLBACKS` telemetry visible and avoid mid-wave rotation while child workers are running (drain active wave first).
- Keep `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers visible as `KNOWN GAP:` lines so completion stays blocked, and keep privacy leaks/personal paths out of tracked files.
