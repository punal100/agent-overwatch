---
name: supervisor-workflows
description: Use when running a supervisor workflow by semantic intent - pre-live audit, supervision check, research and plan, wakeup, compliance audit, or harness upgrade - instead of pasting a prompt block.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Supervisor Workflows (Web Orchestrator Skill)

Route a supervisor request by semantic intent instead of pasting a multi-KB prompt. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) plus the five synced `overwatch-*` T3 role skills, then load only the playbook reference for the current intent.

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

Route session handoffs and the 12-15 wakeup rollover directly to the `web-session-handoff` skill at [`../web-session-handoff/SKILL.md`](../web-session-handoff/SKILL.md), opening a brand-new session for every handoff instead of wrapping the protocol in a duplicate playbook.

## Non-Negotiable Gates

- Open every report with a 1-line `Verified against:` header backed by live evidence, and keep healthy/unchanged wakeups to a compact delta-only `<= 12` lines.
- Bind every single-project supervision chat to one explicit `projectId` in `t3_thread_list(projectId=..., includeSubagents=true)` even on short recovery messages (`"check again"`, `"they stopped"`); use `allProjects=true` only for an explicit cross-project fleet view.
- Prefer event-driven `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) over disconnected `t3_thread_launch` plus `sleep`/timer polling (`360s` timers), and keep each thread on explicit Completion Conditions plus `agent-harness` gates.
- Resolve every `delegate_task`, `t3_thread_launch`, and `schedule_task` `modelSelection` with `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` and local `.agent-harness.local.json` overrides; the `cron` tier serves routine 20m sweeps while high-reasoning/`xhigh` covers escalations, visual/UI, Diataxis, and release audits.
- Follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` drain; keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry and clear with `session-record --queued-stale 0` only after evidence in `_handoff/HANDOFF.md`.
- Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or early `SESSION_COMPACTED`, whichever hits first; run Web supervision at `1x/hour` while a 20m T3 Cron Supervisor is active instead of `4x` staggered slots every `15m`.
- Keep raw `.md` `INDEX.md` + mandatory `docs/` fresh with `drive-code-sync.mjs --audit-workspace`; treat `DRIVE_CODE_MIDWAVE_LAG` as advisory when clean `< 6h`, escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`.
- Keep worker prompts in `.cache/briefs/<lane>.md` with a `<= 500`-char pointer and launch messages `< 1,500` chars; run `overwatch.mjs archive` before living-doc bloat, sync `overwatch-*` role skills with `agent-overwatch skills sync`, resolve `duplicate-skill-dirs`, and keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, and raw `.md` `INDEX.md` modular pointer maps with `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/` instead of narrative logs.
- Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before moving `bulk tier` work to the `high-reasoning tier`; require independent read-only `edit: deny` verifier evidence for completion claims.

## Legacy Fallback

Runtimes without skill loading can copy lean prompt cards from [`../../workflows/web-supervisor-prompts.md`](../../workflows/web-supervisor-prompts.md); semantic playbooks above are primary, cards a fallback.
