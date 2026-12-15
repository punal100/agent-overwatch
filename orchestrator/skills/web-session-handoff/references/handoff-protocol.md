# Handoff Protocol & Never Rules

Owned by `web-session-handoff`. Load the `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) alongside it and verify with `agent-harness` gates before declaring the successor oriented.

## Durable-State Destinations

- Accepted decisions go into the owning repository document with date and evidence; do not leave them in transient conversation prose.
- Rejected dead ends record what was attempted, why it failed, and the smallest reproducer so the successor never wastes a cycle repeating them.
- Verified research records each cited finding with source, version, and confidence in a `research/` note or the owning `docs/` page.
- Live pointers keep Drive `INDEX` (a `<=1-page pointer map`) and the active roadmap current; route release/decision history into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/` small docs rather than bloating `INDEX`.
- Never seed AI prose into `docs/reference/requirements/operator-words.md`; it stays human-only Rank-1 authority holding verbatim operator words.
- Record any unverified, blocked, or open item as an explicit `KNOWN GAP:` line in the durable artifact.

## Pointer Budget & Stranger Test

- Emit `<= 20` lines: generic `<project-id>`, repository paths, the Drive `INDEX` path, and active document locations.
- Keep to `<= 5` standing constraints or rejected dead ends, each with an explicit `WHY`.
- One `KNOWN GAP:` line per unverified, blocked, or open item; zero pasted logs, code dumps, transcript excerpts, or cached status prose.
- A fresh session with zero prior conversation memory must orient solely from these pointers plus live tools; if it would need the old transcript, Step 1 is incomplete and the pointer prompt is rejected.

## Incoming Verification & Stop

- Verify live state directly: `t3_thread_list(includeSubagents=true)`, the Drive `INDEX`, `docs/reference/requirements/operator-words.md`, and `TODO.md` plus active roadmaps.
- Open the first reply with a 1-line `Verified against:` header naming exact sources checked.
- Report disagreements between pointers and live state as `VIOLATION` or explicit `KNOWN GAP:`, never silently.
- **STOP** after reporting. The operator decides the next prompt; never auto-dispatch, auto-launch a worker, or act unasked.

## Never

| Do not | Because |
| --- | --- |
| Paste logs, code dumps, or a narrative recap into the handoff prompt | The successor inherits stale claims and stops verifying live state |
| Seed AI-written prose into `docs/reference/requirements/operator-words.md` | Rank-1 authority must stay verbatim operator wording |
| Skip Step 1 because the pointer prompt "already explains it" | Unflushed decisions and rejected dead ends are lost at the session boundary |
| Exceed `<= 20` pointer lines or `<= 5` constraints/dead ends with `WHY` | Long handoffs recreate the context rot they were meant to prevent |
| Let the successor act on the handoff without a `Verified against:` header | Unverified continuation is indistinguishable from parroted memory |
| Auto-dispatch or auto-launch the next slice from the successor | The operator owns the next prompt; a handoff is a pause, not a command |
| Mix a recurring supervision loop (the periodic Web supervision prompt kind) into a manual `web-handoff` prompt | Recurring supervision loops have their own dedicated prompt and lifecycle; a manual handoff is a one-shot pause for the operator, and mixing the two breaks both contracts |
| Append per-turn or per-release narrative logs to Drive `INDEX` | `INDEX` is a `<=1-page pointer map` of current identity, active branch/HEAD, session topology, and links only; bloated indexes rot context |

## Gate Notes

- Use `node scripts/agent/overwatch.mjs prompt --kind web-handoff` to print the canonical pointer prompt; copy the one-block template in [`../../../workflows/web-session-handoff.md`](../../../workflows/web-session-handoff.md) for a blank start.
- Confirm `agent-harness` gates and a fresh `Verified against:` check before declaring the successor oriented.
- If `t3_queue` holds callbacks for a retiring thread, inspect message + `targetRunId`, cancel ONLY verified handled-callback/stale/duplicate callbacks after a genuine drain, promote still-needed follow-ups to the live successor, and keep `STALE_QUEUE_CALLBACKS` telemetry.
