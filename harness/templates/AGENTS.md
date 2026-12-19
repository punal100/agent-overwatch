<!-- overwatch:managed:start version="1.4.0" -->
# Repository Instructions for Coding Agents

T3 cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`); static first; stable prefix; no volatile dates/counts

## Entry & Models

- Precedence: `operator-words.md` > project `AGENTS.md` & `<repo>/.agents/skills/` > global `~/.agents/skills/` > generic defaults. Read `operator-words.md`; record directives verbatim via `record-prompt.mjs`, commit before edits; human-only `< 15 KiB`, no AI prose, scaffold if missing, no magic numbers.
- Models: `overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` -> `modelSelection` (`MODEL_TIER_UNRESOLVED`; `OVERWATCH_MODEL_CRON` + `.agent-harness.local.json` override). Never guess models/commit model slugs; `orchestrator_capabilities` = reachability; never disable providers.
- `/goal`: native in T3 (OpenCode/Codex/Claude); `/goal <pointer>` <=500 chars, <4,000 max; `/goal pause|resume|clear`; Antigravity `[/goal](slashCommand;goal) <Instructions>`.
- `overwatch.mjs prompt --kind <...> --brief-out .cache/briefs/<lane>.md`; clean `.cache/briefs/` after use.

## Lean Fast-Ship Rules

- **Inner loop (<5s) per commit/merge:** `git diff --check`, privacy scan, targeted tests of touched modules, verbatim `operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, Drive workspace scans (when project uses Drive/rclone) run ONLY at explicit milestone/release.
- **Fast-ship verifiers (`swarmRequireVerifier: false`):** skip per-branch verifiers on <=5 files, doc/comment-only, conflict syncs, R2+ fixups; merge on green compiled/targeted tests. Single task-first L3 review at milestone/release/UI (`edit: deny`) blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, merge conflicts - never comments/doc phrasing.
- **Fresh artifacts:** tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) AND `.cache/build-stamp.json` storing input tree/dirty hash AND artifact SHA-256; never walk gitignored paths, never stamp only HEAD SHA.
- **Worktrees & safety:** Thin-Coordinator; <=3 disjoint vertical slices; single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist. Return `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` block done.
- **Provider-Blip Hysteresis:** `orchestrator_capabilities` + 1 clean retry before `bulk tier` -> `high-reasoning tier`.
- **Supervisor, rotation & anti-polling:** Always-ON 15m Single T3-Side Supervisor (root-bound `projectId`-pinned thread, `everyMs: 900000`, `/goal`, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never Main Orchestrator, `ALL_MILESTONES_VERIFIED_IDLE`). No mid-wave rotation while child workers run: drain active wave, confirm successor `running` via `t3_thread_list` before settle. Zero `Start-Sleep`/`t3_thread_wait` polling loops.
- **Hygiene:** privacy-clean atomic commits; replies `<= 12-15` lines, `Always allow` Turn 1, `<= 20`-line handoffs; (if Drive/rclone used) raw `.md` `INDEX.md` `<=1-page pointer map` + `docs/` (ban native Google Docs).

## Annotated 1-Hop Skill Pointers

| Skill | Contains | Load when |
| --- | --- | --- |
| `overwatch-orchestrator` | Worktrees, verifier policy | Coordinate/rotate |
| `overwatch-worker` | Inner loop, fresh artifacts | Implement |
| `overwatch-verifier` | Task-first L3 verdict | Milestone/release/UI |
| `overwatch-cron-sweep` | Always-ON 15m root-bound supervisor tick | Supervisor tick |
| `overwatch-drive-ship` | Raw .md Drive sync | Closeout |
| `repo-guardrails` | Frozen files, guards | Task start |
| `repo-ui-audit` (optional) | Visual/a11y | UI verify |
<!-- overwatch:managed:end -->

## Project-Specific Rules

- Add repository build/test commands, domain conventions, and project-specific guardrails here.
