---
name: pc-dev-workspace
description: Use when orchestrating a local PC workspace or answering casual, leading, or observational project, dataset, asset, requirement, or status questions via Remote MCP and harness-agnostic CLI tools.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# PC Dev Workspace (Web Orchestrator Base Skill)

Supervise a PC workspace while offloading heavy lifting to the local harness; load standing `Skills` and synced `overwatch-*` skills.

## Cockpit Precedence

1. **T3 Code MCP first:** use `t3_thread_*`/`t3_queue`/`orchestrator_capabilities` for launch, steer, read, interrupt, and inventory; follow [`../t3-code-agent/SKILL.md`](../t3-code-agent/SKILL.md).
2. **Minimal Remote MCP bridge:** `run_command`, `read_image`, and `write_file` for OS diagnostics, disk/RAM, Drive sync, and non-project files; confirm declared tools, keep 0-1 call-per-turn.
3. **Harness-native CLI fallback:** OpenCode `run`/`api` or `t3-ctl.mjs` only when T3 MCP is absent.

## Every Session, in Order

- Read `AGENTS.md`, `operator-words.md`, `GOAL.md`/`TODO.md`, and `_handoff/HANDOFF.md`; declare `/goal` Objective, Scope, Constraints, Evidence-Backed Completion Conditions before dispatch.
- Load standing Skills each scheduled wakeup plus `overwatch-*` role skills (`agent-overwatch skills sync`; resolve `duplicate-skill-dirs`). Wakeups emit 5 fields, run at most `1x hourly max`, rotate every 12-15 wakeups via `web-session-handoff`, keep healthy ticks delta-only `<= 12-15` lines.
- **Hard single-project scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query in a single-project chat, including short recovery messages. Use `allProjects=true` only for an explicit cross-project fleet view.
- Spend one cited research action on a `>= 90`min blocker (`researchStale`); follow sole-owner `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain; use `1x/hour` Web cadence beside a 20m T3 Cron Supervisor, not `4x` `15m` slots.
- **Model tiers:** resolve every launch/delegate `modelSelection` via `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` with `.agent-harness.local.json` overrides; quota-lock one provider via `models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock`, keeping providers enabled; `cron` covers 20m sweeps; high-reasoning covers escalations, visual/UI, Diataxis, release.
- **Event-driven delegation:** prefer in-thread `delegate_task` with linked `parentThreadId` and completion callbacks (`notifyOnCompletion: true`) over `t3_thread_launch` plus `sleep`/timer polling (`360s` timers); keep one writer per worktree.
- **Drive gates:** verify raw `.md` `INDEX.md` + `docs/` via `drive-code-sync.mjs --audit-workspace`, clean-tree `_DRIVE_SYNC_RECEIPT.json` SHA vs `HEAD`; treat `DRIVE_CODE_MIDWAVE_LAG` as advisory clean `< 6h`, then `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`.

## Gates

- Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED` with a clean commit, `<= 40`-line `_handoff/HANDOFF.md`, and successor `modelSelection`; confirm successor `running` via `t3_thread_list` (`session-record --successor-running true`) before settle; escalate a repeated `VIOLATION` on 2 consecutive turns (`session-record --violation <code>`) to a bounded cleanup worker. Run `overwatch.mjs archive` for living-doc bloat (`maxLivingDocBytes`, `livingDocs`), keeping a `<=1-page pointer map`.
- Dedicated T3 Cron Supervisor `everyMs: 1200000` stays off the Main Orchestrator; workers return `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:`; independent `edit: deny` verifiers apply Omission Audit, Wiring & Default-Path Check (default-ON production wiring: verified features default ON; reject parked `default = false`/legacy dual-path), Fresh-Artifact Check, Anti-Substitution, Zero-Silent-Block, Target-Host Runtime Proof, Never-Blame-Input, Cold-Start Launchability; Provider-Blip Hysteresis spends one clean retry before `bulk tier` fails over.
- Keep `2-4` disjoint worktrees (`<= 1` writer each), a `25 min` watchdog, briefs in `.cache/briefs/<lane>.md` (`<= 500`-char pointer), messages `< 1,500` chars, `/goal` `< 4,000` chars, `1-2` T3 MCP calls/step, single-host `rclone` with `--drive-stop-on-upload-limit`, read-only `rclone dedupe --dedupe-mode list`, atomic `_COMPLETE.json`, and 3-way Drive error classification; run upgrades via [`docs/how-to/upgrade-prompts.md`](../../../docs/how-to/upgrade-prompts.md) with `agent-harness` gates green.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/mcp-profile-and-hygiene.md`](references/mcp-profile-and-hygiene.md) | MCP, budget, quote |
| [`references/supervision-and-rotation.md`](references/supervision-and-rotation.md) | Schedule, rotation |
| [`references/research-and-verification.md`](references/research-and-verification.md) | Research, audits |
| [`references/recovery-matrix.md`](references/recovery-matrix.md) | 11-scenario recovery |
| [`references/never-rules.md`](references/never-rules.md) | Never list |
