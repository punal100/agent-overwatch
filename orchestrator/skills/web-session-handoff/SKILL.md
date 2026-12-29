---
name: web-session-handoff
description: Use for manual handoff, continuation, context rollover, or a fresh session ("wrap up", "hand off", "continue in a new session", "roll over context") to flush durable state and emit a Stranger-Test pointer prompt.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Web Session Handoff (Web Orchestrator Skill)

Carry a session across a manual handoff without losing accepted decisions, rejected dead ends, or verified evidence. Use a **two-artifact split**: durable state plus a short pointer list resolved against live tools instead of a narrative recap.

## When This Applies

- The operator says to wrap up, hand off, continue in a new session, roll over context, or open a fresh session.
- The session approaches rotation cutoffs and its successor inherits the same work.
- A project, dataset, asset, requirement, or status prompt implies the current session is ending.
- **Brand-new session:** every handoff opens a brand-new session; use a fresh session instead of pasting a cold-start handoff into an existing long session.

### Context-Rotted Outgoing-Session Escape Hatch

If the outgoing session is already context-rotted (repeated loops, contradictory claims, or lost decisions), skip asking it for a handoff and paste the blank template from [`web-session-handoff.md`](../../workflows/web-session-handoff.md) directly into a fresh session with only `<Project Name>` filled in, then have the successor verify live state and recover from durable artifacts.

## Artifact 1 - Flush Durable State First (Step 1)

Finish Step 1 before drafting any handoff prompt: flush unsaved decisions first, because unsaved state, rejected dead ends, and verified research all die with the session, and inherited prose is never evidence.

- **Accepted decisions:** record the choice, date, and evidence in the owning repository document.
- **Rejected dead ends:** record what was attempted, why it failed, and the smallest reproducer so the successor avoids repeating it.
- **Verified research:** record each cited finding with source, version, and confidence in a `research/` note or the owning `docs/` page.
- **Live pointers:** keep the raw `.md` `INDEX.md`, mandatory `docs/` folder, and active roadmap current (replacing the legacy Drive `INDEX`), so each pointer resolves instead of aging.
- **Model tiers:** point the successor at live `orchestrator_capabilities` or local gitignored model-tier config so it resolves `modelSelection` without guessing models and keeps providers enabled.
- **Lean hygiene:** clean `.cache/briefs/` after use and keep routine commits on the inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md` check) while heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans stay reserved for explicit milestone/release gates.

Rules:

1. Durable repository docs, `research/` notes, and the raw `.md` `INDEX.md` are the only destinations for flushed state.
2. Never seed AI prose into `docs/reference/requirements/operator-words.md`. That file is human-only Rank-1 authority holding verbatim operator words, never orchestration prose or a handoff packet.
3. Write anything unverified, blocked, or open as a `KNOWN GAP:` line in the same durable artifact, never smoothed over with confident prose.

## Artifact 2 - Emit the Pointer-Only Handoff Prompt (Step 2)

The outgoing session emits `<= 20` pointer-only lines:

- The generic `<project-id>`, repository paths, the raw `.md` `INDEX.md` path, mandatory `docs/`, and active document locations the successor reads.
- `<= 5` standing constraints or rejected dead ends, each with an explicit `WHY`.
- One `KNOWN GAP:` line per unverified, blocked, or open item.
- Zero pasted logs, code dumps, transcript excerpts, or cached status prose.
- Reply and approval budget: keep delta-only replies `<= 12-15` lines, use `Always allow` on Turn 2, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot.

### Stranger Test

A fresh session with zero prior conversation memory must orient solely from pointers plus live tools; needing the old transcript means Step 1 is incomplete and the prompt is rejected.

## Incoming Session Protocol

The successor verifies live state directly instead of trusting incoming text:

- **Two-turn fresh-session MCP activation:** When Web MCP connectors activate starting on Turn 2, use Turn 1 to lock project scope and handoff pointers, then run the live MCP verification checks below and open with `Verified against:` on Turn 2.
- Live T3 threads including child subagents, through `t3_thread_list(includeSubagents=true)`.
- The raw `.md` `INDEX.md`, mandatory `docs/`, and their freshness.
- `docs/reference/requirements/operator-words.md` for the newest operator words.
- `TODO.md` plus active roadmaps for unwired, deferred, or blocked work.

Then:

1. Open the first reply with a 1-line `Verified against:` header naming the exact sources checked.
2. Report any disagreement between handoff pointers and live state as `VIOLATION` or an explicit `KNOWN GAP:`, never silently.
3. **STOP.** The operator decides the next prompt. Never auto-dispatch, never auto-launch a worker, and never act unasked.

## Template & Reference

Use the vendor-neutral one-block template in [`web-session-handoff.md`](../../workflows/web-session-handoff.md); details and the Never table live in [`references/handoff-protocol.md`](references/handoff-protocol.md).

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/handoff-protocol.md`](references/handoff-protocol.md) | Destinations, budgets, Stranger Test, incoming verification, Never table |
