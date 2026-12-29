# Operator Prompting Guide

Write short, high-signal prompts for Web AI and T3 Code supervisors, audit them against current context-engineering research, and pull ready-to-use prompts from the canonical lean `@skill` library. Use this guide alongside [`web-supervisor-prompts.md`](web-supervisor-prompts.md) and the canonical catalog in [`orchestrator/workflows/web-supervisor-prompts.md`](../../orchestrator/workflows/web-supervisor-prompts.md).

## How to Write Lean & Mean Prompts

Start from the 4-part formula (`1-3` lines total - let the loaded `@skills` carry the rules):

```text
@<skill> + <PROJECT> ONLY + <exact action / file pointer> + <output cap & gate>
```

Apply these seven concrete rules on every prompt:

1. **Call `@skill`, and skip pasted manuals:** Mention the semantic skills that own the rules (`@supervisor-workflows`, `@t3-code-agent`, `@pc-dev-workspace`, `@project-drive-sync`, `@web-session-handoff`) and let progressive-disclosure references carry the detail. Use the 1-3 line catalog instead of pasting 200-line manuals into chat, because repeated manuals consume context on every turn and rot before the work finishes.
2. **Pin `<PROJECT> ONLY`:** Scope every prompt with a hard single-project lock (`projectId` on T3 calls; `allProjects=true` only when explicitly asked for a cross-project fleet view). State the exact placeholder (`<PROJECT>`, `<TOPIC>`, `<MILESTONE>`, `<PHASE_1>`, `<PHASE_2>`, `<SHARED_DATASET>`, `<HAZARD_OR_DEFECT>`) instead of pasting live identifiers.
3. **Pass `.cache/*.log` file pointers instead of raw terminal dumps:** Say `read .cache/<error>.log (do not guess)` so the supervisor inspects the real artifact on disk. Paste only the minimal failing command or symptom, and keep large logs, diffs, and JSON payloads in repo-local `.cache/` files.
4. **Use positive "use Y instead of X" phrasing:** Pair every prohibition with the positive replacement on the same line (for example, "use `t3_thread_send` explicit `mode: "steer"` for active timer-loop thread(s) instead of queueing behind timer wakeups"). Positive framing keeps instructions actionable and keeps the prompt-hygiene linter green.
5. **Request delta-only output:** Cap responses with `<= 8`, `<= 12`, or `<= 15` lines and ask for deltas since the last check plus blockers or `VIOLATION`s. Reserve long reports for real changes; healthy ticks stay delta-only (`<= 12` lines) with a `Verified against:` header.
6. **Open a brand-new chat on every handoff and every 12-15 turns:** Use `@web-session-handoff` to flush durable decisions into `docs/`, `research/`, and the raw `.md` `INDEX.md` plus mandatory `docs/` folder, then start a fresh chat for the continuation. Roll over long interactive threads every 12-15 turns and Web supervision threads every 12-15 wakeups so template inertia and context rot never accumulate.
7. **Match cadence & model tier to the work:** Use cheap fast tiers for routine `1x/hour` Web wakeups or the Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`; flexible lock 100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers; optional `cron` tier helper), and high-reasoning tiers for research, pre-live audits, deep compliance audits, and final verification. Resolve every tier deterministically with `node scripts/agent/overwatch.mjs models --tier <tier>` (local overrides in `.agent-harness.local.json`); quota-lock on provider exhaustion with `models --lock-tier <tier>` / `--provider-override <spec>` / `--unlock` keeping providers enabled; run Web supervision at `1x/hour` beside the Always-ON 15m Single T3-Side Supervisor.
**Approval friction:** in brand-new Web chats where MCP connectors activate starting on Turn 2, lock project scope and context on Turn 1 and click `Always allow` on Turn 2's first active MCP check (for example `@LocalPC @T3 Code check status`); keep handoffs `<= 20` lines and delta-only supervision replies `<= 12-15` lines (see rule 5) so repeated permission prompts (`100+`-click approval churn) and verbose updates do not accelerate early chat context rot.

**Runtime, escalation, and handoff expectations:** every milestone or release prompt should require when target hosts/accelerators/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`, linked required runtime capabilities, non-zero utilization when accelerator required, fail closed on `RUNTIME_CPU_FALLBACK`); inspect raw inputs/artifacts/logs (Never-Blame-Input); and prove cold-start launchability (real end-to-end startup and execution appropriate to the project type: CLI, library, service, UI, or app; fresh rendered UI/output artifacts when UI/visual output exists). The same `VIOLATION` across 2 consecutive turns is recorded with `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED` at `violationStreak >= 2`) and escalated to a bounded cleanup worker; before settlement confirm the successor is `running` via `t3_thread_list` (`session-record --successor-running true`, `SUCCESSOR_NOT_RUNNING`).

## Prompt Engineering Best-Practices Scorecard (Followed vs. Broken)

Use this scorecard before sending a prompt or merging a prompt-template change. It is grounded in Anthropic's *Context Engineering* guidance (context is a finite attention budget; load rules just in time through progressive disclosure), Chroma's *Context Rot* (2025) (accuracy degrades as input length grows even on simple tasks), Liu et al. *Lost in the Middle* (TACL 2024) (models attend best to the beginning and end of long contexts and miss middle instructions), and the ETH Zurich *Evaluating AGENTS.md* study (ICLR 2026) (redundant or conflicting always-on context files bloat tokens and can reduce task success).

| Practice | Followed | Broken |
| --- | --- | --- |
| Skill loading | Call `@skill` with 1-3 line intent; let loaded skills and `references/` carry detail | Paste 200-line manuals or duplicated boilerplate on every turn |
| Project scoping | Pin `<PROJECT> ONLY` and pass `projectId` | Mix multiple projects or use `allProjects=true` by default |
| Evidence pointers | Pass `.cache/<error>.log` and exact `file:line` pointers | Paste raw terminal dumps, cached status prose, or stale summaries |
| Instruction polarity | Pair every rule with a positive "use Y instead of X" alternative | Stack bare "NEVER / DO NOT" prohibition lines without a replacement |
| Output budget | Ask for delta-only `<= 12-15` lines with explicit caps and gates | Ask for open-ended full reports on every wakeup |
| Approval friction | Lock scope on Turn 1, click `Always allow` on Turn 2's first active MCP check, and use `<= 20`-line handoffs | Trigger `100+`-click approval churn, Turn-1 MCP stalls, and handoff bloat |
| Context lifecycle | Open a brand-new chat on handoff and roll over every 12-15 turns or wakeups | Keep extending one long chat until context rots |
| Cadence and tier | Match `1x/hour` Web or 15m T3 supervisor cadence (`everyMs: 900000`) and `models --tier <tier>` to the task | Run high-reasoning models on trivial pulses or fast models on deep audits |
| Duplicate instructions | Keep single-owner procedures in one skill and point to them (`t3-code-agent` owns steer and `t3_queue` rules) | Copy the same 400-600 character procedure into 20 templates |
| Living docs | Keep `INDEX.md`, `TODO.md`, and `_handoff/HANDOFF.md` as `<=1-page pointer maps` with small docs under `docs/` | Append per-turn or per-release narrative logs to one monolith |
| Verification gates | Demand `Verified against:`, cited research, and file:line proof | Accept "looks done" claims inferred from prior chat memory |

Concrete anti-pattern -> replacement pairs:

- **Broken:** "Keep going until everything is done, check logs if needed." -> **Replacement:** "`@supervisor-workflows` supervision-check for `<PROJECT>` ONLY. Delta since last check, blockers/VIOLATIONs, and 1 bounded steer if needed (`<=12` lines)."
- **Broken:** "Fix the build error from the terminal output above." -> **Replacement:** "`@pc-dev-workspace <PROJECT> ONLY`: read `.cache/<error>.log` (do not guess). Root-cause the failure, record my objection verbatim in `operator-words.md`, and steer a surgical fix + regression test."
- **Broken:** "Never edit frozen files. Never skip verification. Never spawn duplicate sessions. Never..." -> **Replacement:** "Keep frozen files read-only; verify live state with `t3_thread_list(includeSubagents=true)` and use `t3-code-agent` steer rules instead of spawning a colliding duplicate."
- **Broken:** "Paste the whole handoff into the same long chat." -> **Replacement:** "Flush durable state to `docs/`, `research/`, and `INDEX.md`; open a brand-new chat and emit a `<=20`-line pointer-only handoff."

## Ready-to-Use Lean `@skill` Prompt Library

The single source of truth is [`orchestrator/workflows/web-supervisor-prompts.md`](../../orchestrator/workflows/web-supervisor-prompts.md); the operator walkthrough is [`docs/how-to/web-supervisor-prompts.md`](web-supervisor-prompts.md). Use these category entry points and copy the exact 1-3 line example from the canonical catalog so this guide never drifts:

- **Start, Status & Pulse Checks (4 prompts):** cold-start takeover in a brand-new chat, standard `supervision-check`, ultra-fast `@t3-code-agent` pulse check, and ETA/live-testing readiness with a go/no-go checklist.
- **Research, Features & Pre-Live Hardening (4 prompts):** cited `research-and-plan`, `pre-live-audit` kickoff, verbatim operator requirement recording in `operator-words.md`, and strict `<PHASE_1>` headless/API before `<PHASE_2>` UI/preview build order.
- **Debugging, Failures & Recovery (4 prompts):** `.cache/<error>.log` root-cause fix, host network-blip retry on the exact same `modelSelection`, quota/account restoration recovery, and wrong-model/provider-drift `VIOLATION` catch via `overwatch.mjs models`.
- **Parallelism, Bookkeeping & Drive Hygiene (4 prompts; Drive prompts when project uses Drive/rclone):** `delegate_task` under-utilization audit, `t3_queue` and completed-thread cleanup, raw `.md` Drive receipt and `--audit-workspace` sync check, and test-asset generation prompts using `<SHARED_DATASET>` and `<HAZARD_OR_DEFECT>`.
- **Schedules, Audits & Handoff (4 prompts):** 1x hourly operator-gated `hourly-wakeup`, continuous always-ON `unattended-wakeup` with read-only T3 peer review, `deep-compliance-audit`, and clean brand-new-chat rollover with `@web-session-handoff`.

Minimal templates to adapt:

```text
@supervisor-workflows supervision-check for <PROJECT> ONLY. Delta since last check, blockers/VIOLATIONs, and 1 bounded steer if needed (<=12 lines).
```

```text
@supervisor-workflows pre-live-audit for <PROJECT> ONLY on <MILESTONE>. Cited edge cases first, then steer active orchestrator into parallel worktrees + Read-Only high-reasoning verification.
```

```text
@supervisor-workflows Run `hourly-wakeup` for <PROJECT> ONLY (1x/hr max). Emit all 5 fields non-empty; delta-only <=12 lines when healthy; pause for human decisions.
```

```text
@web-session-handoff @project-drive-sync Close <PROJECT> ONLY: flush unsaved decisions/research to Drive `.md` docs first, update `INDEX.md`, emit a <=20-line pointer-only handoff for a brand-new chat.
```

## Self-Check Command

Run the prompt-hygiene linter before shipping prompt or workflow changes:

```bash
node scripts/agent/overwatch.mjs audit --repo . --stage invariants --strict
```

Confirm `auditPromptHygiene()` reports `0` findings: zero `PROMPT_OVERSIZED_INLINE_CARD` cards above the default `maxInlinePromptChars` cap of `1800`, zero `PROMPT_NEGATIVE_CONSTRAINT_DENSITY` findings, and zero `PROMPT_FOREIGN_TERM_LEAK` findings. Also run `node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict` when changing active prompt surfaces or config defaults.

## Related Guides

- [Lean Web AI Supervisor Prompts (Canonical 21-Prompt Catalog + Fallback Cards)](../../orchestrator/workflows/web-supervisor-prompts.md)
- [Use Lean Web AI Supervisor Prompts](web-supervisor-prompts.md)
- [Supervisor Workflows Skill](../../orchestrator/skills/supervisor-workflows/SKILL.md)
- [Supervise Local Coding Harnesses from a Web AI](supervise-from-web-ai.md)
- [Schedule Generic Web Supervision Wakeups](web-supervision-schedule.md)
- [Set Up the Always-ON Single T3-Side Supervisor and Mechanical Self-Rotation](t3-self-rotation-and-cron.md)
- [Context Engineering, Thin Coordinators & Why Pre-Compaction Rotation Beats `/compact`](../explanation/context-engineering.md)
