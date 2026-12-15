---
name: supervisor-workflows
description: Use when running a Web AI supervisor workflow by semantic intent - pre-live audit, supervision check, research and plan, wakeup, compliance audit, or harness upgrade - instead of pasting a prompt block.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Supervisor Workflows (Web Orchestrator Skill)

Route a supervisor request by intent instead of pasting a multi-KB prompt. Each playbook below is one small reference file, loaded only when that intent applies, so the standing Skills stay lean and the prompt never rots in chat.

## Required Skills

Load these standing Skills first, then load only the playbook reference for the current intent:

- `pc-dev-workspace` - workspace health, cockpit precedence, budgets, and Thin-Coordinator rules.
- `t3-code-agent` - T3 thread, worktree, queue, and schedule control.
- `project-drive-sync` - Drive layout, freshness gate, and single-flight transport.
- `supervisor-workflows` - this semantic router.

## Semantic Routing

| Intent | Playbook | Typical trigger |
| --- | --- | --- |
| Deep pre-live audit and edge-case kickoff | [`references/pre-live-audit.md`](references/pre-live-audit.md) | Before live testing; research and audit a milestone |
| Full supervision check | [`references/supervision-check.md`](references/supervision-check.md) | Standard or quick-ping status pass over live threads |
| Research and plan | [`references/research-and-plan.md`](references/research-and-plan.md) | Unverified APIs, blockers, or an architecture decision |
| Scheduled wakeup (operator-gated) | [`references/hourly-wakeup.md`](references/hourly-wakeup.md) | Recurring tick while the operator can answer |
| Unattended wakeup | [`references/unattended-wakeup.md`](references/unattended-wakeup.md) | Recurring tick while the operator is away |
| Deep compliance and omission audit | [`references/deep-compliance-audit.md`](references/deep-compliance-audit.md) | Milestone or release audit on the high-reasoning tier |
| Zero-interference harness upgrade | [`references/harness-upgrade.md`](references/harness-upgrade.md) | Upgrade `agent-overwatch` in an active repository |

Route session handoffs and the 12-15 wakeup rollover directly to the `web-session-handoff` skill at [`../web-session-handoff/SKILL.md`](../web-session-handoff/SKILL.md). Do not wrap the handoff protocol in a duplicate playbook.

## Non-Negotiable Gates

- Open every report with a 1-line `Verified against:` header backed by live repo, Drive, or tool evidence.
- Apply `agent-harness` gates before any completion claim: audit, verify, doctor, tests, and an independent read-only adversarial verifier (`edit: deny`).
- Steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); use `queue`/`restart` only when intentionally queueing or restarting, and never `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate vs live/unhandled. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or live/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- Every `delegate_task`, `t3_thread_launch`, and `schedule_task` carries an explicit `modelSelection` from `orchestrator_capabilities`; never infer a provider or model.
- Rotate on `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or early `SESSION_COMPACTED`, whichever hits first.
- Keep worker prompts in `.cache/briefs/<lane>.md` with a `<= 500`-char pointer and every launch message `< 1,500` chars.
- Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before moving `bulk tier` work to the `high-reasoning tier`.

## Modular Docs

Keep `_handoff/HANDOFF.md`, `TODO.md`, and the Drive `INDEX` as `<=1-page pointer map` documents. Route growing history into small single-purpose docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/`; never append per-turn/per-release narrative logs to one monolithic doc. `overwatch.mjs audit` enforces `audit.maxLivingDocBytes` and `audit.livingDocs` as a living-doc bloat guard.

## Legacy Fallback

Runtimes without skill loading can copy the eight prompt cards from [`../../workflows/web-supervisor-prompts.md`](../../workflows/web-supervisor-prompts.md). The semantic playbooks above are the primary path; the cards exist only as a fallback.
