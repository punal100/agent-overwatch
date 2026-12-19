---
name: supervisor-workflows
description: Use when running supervisor workflows by semantic intent - pre-live audit, supervision check, research and plan, scheduled/unattended wakeup, deep compliance audit, or init/initialize the Always-ON 15m T3-side supervisor.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# Supervisor Workflows (Web Orchestrator Skill)

Route a supervisor request by semantic intent instead of pasting a multi-KB prompt. Load the standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`), then load only the playbook reference for the current intent.

## Semantic Routing

| Intent | Playbook | Typical trigger |
| --- | --- | --- |
| Deep pre-live audit and edge-case kickoff | [`references/pre-live-audit.md`](references/pre-live-audit.md) | Before live testing; research and audit a milestone |
| Full supervision check | [`references/supervision-check.md`](references/supervision-check.md) | Standard or quick-ping status pass over live threads |
| Research and plan | [`references/research-and-plan.md`](references/research-and-plan.md) | Unverified APIs, blockers, or an architecture decision |
| Scheduled wakeup (operator-gated) | [`references/hourly-wakeup.md`](references/hourly-wakeup.md) | Recurring tick while the operator can answer |
| Unattended wakeup | [`references/unattended-wakeup.md`](references/unattended-wakeup.md) | Continuous tick while the operator is away |
| Deep compliance and omission audit | [`references/deep-compliance-audit.md`](references/deep-compliance-audit.md) | Milestone or release audit on the high-reasoning tier |
| Initialize always-ON T3-side supervisor | [`references/init-t3-supervisor.md`](references/init-t3-supervisor.md) | Init/initialize T3-side supervisor thread, `/goal` wakeup, and 15m schedule |

Route session handoffs and the 12-15 wakeup rollover directly to the `web-session-handoff` skill at [`../web-session-handoff/SKILL.md`](../web-session-handoff/SKILL.md), opening a brand-new session for every handoff instead of wrapping the protocol in a duplicate playbook.

## Lean Fast-Ship Operating Policy

- **Sub-5s inner loop:** routine commits and merges use the inner loop <5s: `git diff --check`, privacy scan, targeted tests for touched modules, and verbatim `docs/reference/requirements/operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates.
- **Fast-ship verifiers:** skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests. When a milestone/release/UI verifier runs, it is ONE task-first L3 pass with a strict stopping rule that blocks ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- **Content-anchored fresh artifacts:** keep tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) plus `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND the produced artifact SHA-256; never walk gitignored paths and never stamp or rely on HEAD SHA alone.
- **Always-ON 15m Single T3-Side Skeptical Supervisor:** keep one root-bound `projectId`-pinned supervisor thread per project (`workspaceStrategy: { type: "root" }`); default cadence 15 minutes (`everyMs: 900000`), continuous always-ON with no fixed expiry unless the operator adds one; `schedule_task` uses `bindToCurrentThread: true` + `freshSession: true` on the supervisor thread ONLY (never `freshSession: true` on the Main Orchestrator); `/goal` wakeup prompt, full playbook in `.cache/briefs/t3-supervisor.md`, minimal telemetry in `.cache/t3-supervisor/state.json` (`wakeups`, `lastWakeupUtc`, `lastReviewedHead`, `scheduledTaskId`); flexible model lock (100% bulk tier across supervisor+orchestrator+workers OR high-reasoning tier ONLY on the single supervisor with 100% bulk coding orchestrators/workers); anti-premature 1 wakeup = 1 turn and `ALL_MILESTONES_VERIFIED_IDLE` when all milestones are green; zero `Start-Sleep` / `t3_thread_wait` polling loops.
- **Worktree budget and integration:** Cap parallel feature worktrees at <=3 disjoint domain/vertical slices (never file-level micro-splits); single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist; clean `.cache/briefs/` after use.
- **KV-cache prefix stability:** keep static rules first at the top of prompts and templates, and keep volatile timestamps/counters out of prompt prefixes.

## Non-Negotiable Gates

- Open reports with `Verified against:` backed by live evidence; keep healthy wakeups delta-only `<= 12-15` lines, use `Always allow` Turn 1, and keep handoffs `<= 20` lines.
- Bind every single-project supervision chat to one explicit `projectId` in `t3_thread_list(projectId=..., includeSubagents=true)` even on short recovery messages; use `allProjects=true` only for an explicit cross-project fleet view.
- Prefer event-driven `delegate_task` with linked `parentThreadId` and automatic completion callbacks (`notifyOnCompletion: true`) over disconnected `t3_thread_launch` plus sleep or timer polling; keep each thread on explicit completion conditions and lean project gates.
- Resolve every `delegate_task`, `t3_thread_launch`, and `schedule_task` `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config; keep model providers enabled and never guess models. Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before `bulk tier` fails over to `high-reasoning tier`. Quota-lock one provider while keeping providers enabled.
- Follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` drain; keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry and clear it only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`; drain active wave first and confirm successor running via `t3_thread_list` before settle (`SUCCESSOR_NOT_RUNNING`). Escalate a 2-turn `VIOLATION` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; run Web supervision `1x/hour` beside the Always-ON 15m Single T3-Side Supervisor, keeping `4x` `15m` Web slots disabled.
- When project uses Drive/rclone, keep raw `.md` `INDEX.md` + mandatory `docs/` fresh with read-only workspace audits; treat `DRIVE_CODE_MIDWAVE_LAG` as advisory when clean `< 6h`, escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`. Use one-way git-whitelisted `code/` sync, atomic `_COMPLETE.json` last, and read-only `rclone dedupe --dedupe-mode list` instead of bare `rclone dedupe`.
- **Column-0 `/goal` on EVERY spawned session:** `t3_thread_launch`, `delegate_task`, rotations, and 15m supervisors start at column 0 with `/goal ` (zero attachments/leading whitespace; pointer `<= 500` chars, `< 4,000` max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or pass `role: "general"` (non-general prepends `Act as the <role> sub-agent...` and breaks `^/goal`), role rules inside `/goal`, keep `interactionMode: "plan"` for read-only reviewers; spawn without column-0 `/goal ` = `VIOLATION`.
- Keep worker prompts in `.cache/briefs/<lane>.md` (`<= 500`-char pointer), launch messages `< 1,500` chars, and `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, raw `.md` `INDEX.md` modular pointer maps with small docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`; clean `.cache/briefs/` after use.
- Keep `docs/reference/requirements/operator-words.md` human-only verbatim with highest precedence; keep privacy leaks and personal paths out of tracked files; treat `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers as blocking done (Anti-Substitution: mocks or degraded fallbacks stay `PARTIAL`).

## Legacy Fallback

Runtimes without skill loading can copy lean prompt cards from [`../../workflows/web-supervisor-prompts.md`](../../workflows/web-supervisor-prompts.md); semantic playbooks above are primary, cards a fallback.
