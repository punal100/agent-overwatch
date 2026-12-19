<!-- overwatch:managed:start version="1.4.0" -->
# Repository Instructions for Coding Agents

T3 Code cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`); project rules untouched. Static rules first; stable prompt prefixes, no volatile dates/counters. Managed block only; project rules below are preserved untouched by `overwatch upgrade`.

## Entry & Models

- Precedence: `docs/reference/requirements/operator-words.md` > project `AGENTS.md` & `<repo>/.agents/skills/` > global `~/.agents/skills/` > generic defaults. Read `operator-words.md`; record human directives verbatim via `record-prompt.mjs`; commit `docs(requirements): record P<NN> verbatim operator directive` before edits; human-only `< 15 KiB`, no AI prose, scaffold if missing; no magic numbers.
- Models: `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` -> `modelSelection` (`MODEL_TIER_UNRESOLVED`; `--verify` -> `MODEL_TIER_MISMATCH`; `OVERWATCH_MODEL_CRON` + untracked `.agent-harness.local.json` override). Never guess models or commit model slugs; `orchestrator_capabilities` = reachability only; never disable model providers.
- Read `docs/progress/GOAL.md`, `docs/progress/TODO.md`, `_handoff/HANDOFF.md`; `agent-overwatch skills sync` fills `~/.agents/skills/`; `overwatch.mjs prompt --kind <...> --brief-out .cache/briefs/<lane>.md`. T3 `/goal` is native on OpenCode/Codex/Claude: prefix `/goal <pointer>` (<=500 chars, <4,000 max; pause/resume/clear); Antigravity rotations use `[/goal](slashCommand;goal) <Instructions>`.
- **Universal column-0 `/goal` on EVERY spawned session:** `t3_thread_launch`, `delegate_task`, rotations, and 15m supervisors start column 0 with `/goal ` (zero attachments/leading whitespace; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or pass `role: "general"` (non-general prepends `Act as ...` and breaks `^/goal`), role rules inside `/goal`, `interactionMode: "plan"` read-only; missing column-0 `/goal ` = `VIOLATION`.

## Lean Fast-Ship Rules

- **Inner loop (<5s) per commit/merge:** `git diff --check`, privacy scan, targeted tests for touched modules, verbatim `operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, Drive workspace scans run ONLY at explicit milestone/release.
- **Fast-ship verifiers (`swarmRequireVerifier: false`):** skip per-branch read-only verifiers on <=5 files, doc/comment-only, conflict syncs, R2+ fixups; merge on green compiled/targeted tests. Single task-first L3 review at milestone/release/UI (`edit: deny`) blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, merge conflicts - never comments/doc phrasing.
- **Fresh artifacts:** tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) AND `.cache/build-stamp.json` storing git-tracked input tree/dirty hash AND artifact SHA-256; never walk gitignored paths, never stamp only HEAD SHA.
- **Worktrees & safety:** Thin-Coordinator; <=3 disjoint vertical slices (never file-level micro-splits); single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when separate frontend/backend or multiple remote build queues exist; clean `.cache/briefs/`; 1 writer/worktree; briefs `< 1,500` chars (`<= 500` `/goal`). Return `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` block done.
- **Provider-Blip Hysteresis:** `orchestrator_capabilities` + 1 clean retry before `bulk tier` -> `high-reasoning tier`; never log unverified outages in `_handoff/HANDOFF.md`.
- **Supervisor, rotation & anti-polling:** Always-ON 15m Single T3-Side Skeptical Supervisor on its own root-bound `projectId`-pinned thread (`workspaceStrategy: { type: "root" }`, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `everyMs: 900000`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never on the Main Orchestrator; flexible model lock 100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers; anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`). No mid-wave rotation while child workers run: drain active wave first, write `<= 40`-line `_handoff/HANDOFF.md`, launch successor with `modelSelection`, confirm it `running` via `t3_thread_list` + `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING`) before settle. Zero `Start-Sleep`/`t3_thread_wait` polling loops.
- **Hygiene:** privacy-clean atomic commits; replies `<= 12-15` lines, `Always allow` Turn 1, `<= 20`-line handoffs; raw `.md` Drive `INDEX.md` `<=1-page pointer map` + `docs/` (ban native Google Docs); honor `audit.maxLivingDocBytes`/`livingDocs`.

## Annotated 1-Hop Skill Pointers

| Skill (`~/.agents/skills/<name>/SKILL.md` or `.agents/skills/<name>/SKILL.md`) | Contains | Load when |
| --- | --- | --- |
| `overwatch-orchestrator` | Worktrees, verifier policy | Coordinate/rotate |
| `overwatch-worker` | Inner loop, fresh artifacts | Implement slice |
| `overwatch-verifier` | Task-first L3 verdict | Milestone/release/UI |
| `overwatch-cron-sweep` | Always-ON 15m root-bound supervisor sweep | Supervisor tick |
| `overwatch-drive-ship` | Raw .md Drive sync | Closeout |
| `repo-guardrails` | Frozen files, guards | Task start |
| `repo-ui-audit` (optional) | Visual/a11y | UI verify |
<!-- overwatch:managed:end -->

<!-- Project-owned rules below this line are preserved untouched by `overwatch upgrade`. -->
## Project-Specific Rules

- Add repository build/test commands and project guardrails here.
