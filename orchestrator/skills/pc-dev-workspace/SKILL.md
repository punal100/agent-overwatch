---
name: pc-dev-workspace
description: Use when orchestrating a local PC workspace or answering casual, leading, or observational project, dataset, asset, requirement, or status questions via Remote MCP and harness-agnostic CLI tools.
---
> **MANDATORY PRE-RESPONSE GATE (ZERO-PARROT):** Before answering any project, dataset, asset, requirement, or status question -- including leading or observational prompts without explicit mentions (`"should we / shouldn't we"`, `"could we / can we / can't we"`, `"is it / is X"`, `"i assume..."`, `"wait so..."`, `"did you..."`, `"why is..."`, `"which is better"`, `"seems like / looks idle / i noticed"`, `"question..."`, `"..., yes?"`) -- verify claims against live repo, Drive, or tool evidence, begin with a 1-line `Verified against:` header, never say features are "complete" without checking `TODO.md` + active roadmaps for unwired/deferred/blocked items, always inspect live T3 threads including child subagents (`t3_thread_list(includeSubagents=true)`) before claiming idle or recommending a rotation, let the newest `docs/reference/requirements/operator-words.md` override superseded terms, and flag hard governance violations (such as `freshSession: true` on the Main Orchestrator) directly as `VIOLATION`.
# PC Dev Workspace (Web Orchestrator Base Skill)

Supervise a PC workspace while offloading heavy lifting to the local harness; load the five standing Skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`).

## Cockpit Precedence

1. **T3 Code MCP first:** use `t3_thread_*`/`t3_queue`/`orchestrator_capabilities` for launch, steer, read, interrupt, and inventory; follow [`../t3-code-agent/SKILL.md`](../t3-code-agent/SKILL.md).
2. **Minimal Remote MCP bridge:** `run_command`, `read_image`, and `write_file` for OS diagnostics, disk/RAM, Drive sync, and non-project files; confirm declared tools, keep 0-1 call-per-turn.
3. **Harness-native CLI fallback:** use the local harness's own CLI only when the T3 MCP cockpit is absent.

## Every Session, in Order

- Read `AGENTS.md`, `operator-words.md`, `GOAL.md`/`TODO.md`, and `_handoff/HANDOFF.md`; declare Objective, Scope, Constraints, and Evidence-Backed Completion Conditions before dispatch. Keep `docs/reference/requirements/operator-words.md` human-only verbatim with highest precedence and keep AI prose out of it.
- Load the five standing Skills each scheduled wakeup. Wakeups emit the 5 fields (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH`), run at most `1x hourly max`, rotate every 12-15 wakeups via `web-session-handoff`, keep healthy ticks delta-only `<= 12-15` lines with `Always allow` Turn 1 + `<= 20`-line handoffs.
- **Hard single-project scope lock:** pin explicit `projectId` on every `t3_thread_list(projectId=..., includeSubagents=true)` and launch/query in a single-project chat, including short recovery messages. Use `allProjects=true` only for an explicit cross-project fleet view.
- Spend one cited research action on a `>= 90`min blocker (`researchStale`); workers return `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after measurements on runtime changes; follow sole-owner `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain; run Web supervision `1x/hour` beside the Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`, root-bound, `projectId`-pinned, `/goal` wakeup), keeping `4x` `15m` slots disabled.
- **Model selection:** resolve every launch/delegate `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config; keep providers enabled and never guess models or disable providers. Quota-lock one provider while keeping providers enabled; keep the flexible supervisor model lock (100% bulk tier on supervisor+orchestrator+workers OR high-reasoning tier ONLY on the single supervisor with 100% bulk coding orchestrators/workers), use the optional `cron` tier as a supervisor helper, and reserve high-reasoning for escalations, visual/UI, Diataxis, and release.
- **Event-driven delegation:** prefer in-thread `delegate_task` with linked `parentThreadId` and completion callbacks (`notifyOnCompletion: true`) over `t3_thread_launch` plus sleep timers or polling loops; keep one writer per worktree and zero `Start-Sleep` / `t3_thread_wait` polling loops.
- **Drive gates (when project uses Drive/rclone):** verify raw `.md` `INDEX.md` + mandatory `docs/` freshness and clean-tree `_DRIVE_SYNC_RECEIPT.json` SHA vs `HEAD`; treat `DRIVE_CODE_MIDWAVE_LAG` as advisory when clean `< 6h`, then `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`. Keep the 7-part raw `.md` layout, upload `_COMPLETE.json` strictly last, and use read-only `rclone dedupe --dedupe-mode list` instead of bare `rclone dedupe`.

## Lean Fast-Ship Policy

- **Sub-5s inner loop:** routine commits/merges use the inner loop <5s: `git diff --check`, privacy scan, targeted tests for touched modules, and verbatim `operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only on explicit milestone/release gates.
- **Fast-ship verifiers:** skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests. When a milestone/release/UI verifier runs, it is ONE task-first L3 pass with a strict stopping rule blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- **Fresh-artifact verification:** never walk gitignored paths and never stamp or rely on HEAD SHA alone; combine tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) with `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND the produced artifact SHA-256.
- **Supervisor, rotation and polling:** Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`) root-bound and `projectId`-pinned on its own thread with `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only (never on Main Orchestrator), anti-premature 1 wakeup = 1 turn / `ALL_MILESTONES_VERIFIED_IDLE`; ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` warnings from frozen local telemetry when no session is active (`sessionActive: false`). No mid-wave rotation while child workers are running: drain active wave first, confirm successor running via `t3_thread_list` before settle. Zero `Start-Sleep` / `t3_thread_wait` polling loops.
- **Worktree and integration budget:** cap parallel feature worktrees at <=3 disjoint domain/vertical slices (never file-level micro-splits); single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when separate frontend/backend or multiple remote build queues exist; clean `.cache/briefs/` after use.
- **KV-cache prefix stability:** keep static rules first at the top of prompts and templates, and keep volatile timestamps/counters out of prompt prefixes.

## Gates

- Rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED` with a clean commit, `<= 40`-line `_handoff/HANDOFF.md`, and successor `modelSelection`; drain active wave first and confirm successor running via `t3_thread_list` before settle (`SUCCESSOR_NOT_RUNNING`); escalate a repeated `VIOLATION` on 2 consecutive turns (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; keep living docs modular (`<=1-page pointer map`, history under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`).
- Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`) root-bound thread stays off the Main Orchestrator with `freshSession: true` supervisor-only; when target hosts/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`, required runtime capability utilization when declared, fail closed on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw inputs/artifacts/logs, and cold-start launchability (real end-to-end startup/execution for the project type; fresh UI/output when UI exists); treat every `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` marker and Anti-Substitution proxy as blocking done.
- Keep briefs in `.cache/briefs/<lane>.md` (`<= 500`-char pointer), messages `< 1,500` chars, `/goal` `< 4,000` chars, `1-2` T3 MCP calls/step; when project uses Drive/rclone, use single-host `rclone` with `--drive-stop-on-upload-limit`, atomic `_COMPLETE.json`, 3-way Drive error classification (`rateLimitExceeded`, `userRateLimitExceeded`, `invalid_grant`), and no privacy leaks or personal paths in tracked files.
- Apply Provider-Blip Hysteresis: verify `orchestrator_capabilities` and spend one clean retry before `bulk tier` fails over to `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`.

## Reference Index

| Reference | Owns |
| --- | --- |
| [`references/mcp-profile-and-hygiene.md`](references/mcp-profile-and-hygiene.md) | MCP profile, turn budget, PowerShell quoting, OS drive hygiene |
| [`references/supervision-and-rotation.md`](references/supervision-and-rotation.md) | Scheduling, operator words, rotation, verifier stack, caps |
| [`references/research-and-verification.md`](references/research-and-verification.md) | Research, lean verification gates, fresh artifacts, runtime proof |
| [`references/recovery-matrix.md`](references/recovery-matrix.md) | Failure, drift, and missed-rotation recovery scenarios |
| [`references/never-rules.md`](references/never-rules.md) | Hard prohibition table with rationale |
