---
name: web-session-handoff
description: Standing Web orchestrator protocol for manual session handoff, continuation, and context rollover between fresh sessions. Flushes durable state into repository and Drive artifacts first, then emits a pointer-only continuation prompt that passes the Stranger Test, and orients the successor from live tools instead of stale prose. Triggers on explicit or casual wrap-up, handoff, continuation, context-rollover, and fresh-session transition prompts such as "wrap up", "hand off", "continue in a new session", "roll over context", and "fresh session", plus any project, dataset, asset, requirement, or status prompt that implies the current session is ending.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Web Session Handoff (Web Orchestrator Skill)

Carry a Web orchestrator session across a manual handoff without losing accepted decisions, rejected dead ends, or verified evidence. The protocol is a **two-artifact split**: durable state that outlives the session, and a short list of pointers that the successor resolves against live tools. A handoff is never a narrative recap of the old conversation.

## When This Applies

- The operator says to wrap up, hand off, continue in a new session, roll over context, or open a fresh session.
- The current session is approaching its rotation cutoffs and its successor must inherit exactly the same work.
- A project, dataset, asset, requirement, or status prompt implies that the current session is ending.

### Context-Rotted Outgoing-Session Escape Hatch

If the outgoing session is already heavily context-rotted (repeated loops, contradictory claims, or lost decisions), skip asking it for a handoff and paste the blank template from [`web-session-handoff.md`](../../workflows/web-session-handoff.md) directly into a fresh session with only `<Project Name>` filled in, then let the successor verify live state and recover from durable artifacts.

## Artifact 1 - Flush Durable State First (Step 1)

Step 1 finishes before any handoff prompt is drafted: flush unsaved decisions first, because unsaved state, rejected dead ends, and verified research all die with the session, and inherited prose is never evidence.

- **Accepted decisions:** record the choice, the date, and the evidence behind it in the owning repository document.
- **Rejected dead ends:** record what was attempted, why it failed, and the smallest reproducer, so the successor never repeats it.
- **Verified research:** record each cited finding with source, version, and confidence in a `research/` note or the owning `docs/` page.
- **Live pointers:** keep the Drive `INDEX` and the active roadmap current, so the pointer list resolves instead of aging.

Rules:

1. Durable repository docs, `research/` notes, and the Drive `INDEX` are the only destinations for flushed state.
2. Never seed AI prose into `docs/reference/requirements/operator-words.md`. That file is human-only Rank-1 authority holding verbatim operator words, never orchestration prose or a handoff packet.
3. Anything still unverified, blocked, or open is written as a `KNOWN GAP:` line in the same durable artifact, never smoothed over with confident prose.

## Artifact 2 - Emit the Pointer-Only Handoff Prompt (Step 2)

The outgoing session emits `<= 20` lines that contain pointers only:

- The generic `<project-id>`, repository paths, the Drive `INDEX` path, and the active document locations the successor must read.
- `<= 5` standing constraints or rejected dead ends, each with an explicit `WHY`.
- One `KNOWN GAP:` line per unverified, blocked, or open item.
- Zero pasted logs, code dumps, transcript excerpts, or cached status prose.

### Stranger Test

A fresh session with zero prior conversation memory must be able to orient solely from the pointers plus live tools. If the successor would need the old transcript to make sense of the pointer list, Step 1 is incomplete and the prompt is rejected.

## Incoming Session Protocol

The successor verifies live state directly instead of trusting the incoming text:

- Live T3 threads including child subagents, through `t3_thread_list(includeSubagents=true)`.
- The Drive `INDEX` and its freshness.
- `docs/reference/requirements/operator-words.md` for the newest operator words.
- `TODO.md` plus active roadmaps for unwired, deferred, or blocked work.

Then:

1. Open the first reply with a 1-line `Verified against:` header naming the exact sources checked.
2. Report any disagreement between the handoff pointers and live state as `VIOLATION` or an explicit `KNOWN GAP:`, never silently.
3. **STOP.** The operator decides the next prompt. Never auto-dispatch, never auto-launch a worker, and never act unasked.

## Generate the Prompt

`node scripts/agent/overwatch.mjs prompt --kind web-handoff` prints the canonical handoff prompt. The copy-paste template and its one-block contract live in [`web-session-handoff.md`](../../workflows/web-session-handoff.md).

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
