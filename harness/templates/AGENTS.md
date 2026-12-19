<!-- overwatch:managed:start version="1.4.0" -->
# Repository Instructions for Coding Agents

T3 cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`); static first; stable prefix

## Entry & Models

- Precedence: `operator-words.md` > `AGENTS.md` & `<repo>/.agents/skills/` > `~/.agents/skills/` > generic defaults. Record directives verbatim via `record-prompt.mjs`, commit before edits; human-only `< 15 KiB`, no AI prose, scaffold if missing, no magic numbers.
- Models: `overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` -> `modelSelection` (`MODEL_TIER_UNRESOLVED`; `OVERWATCH_MODEL_CRON` + `.agent-harness.local.json`). Never guess models/commit model slugs; `orchestrator_capabilities` reachability; never disable model providers.
- `/goal`: EVERY spawn at column-0 `/goal ` (no attachments/leading whitespace; `/goal <pointer>` <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; native T3 OpenCode/Codex/Claude `/goal pause`; `[/goal](slashCommand;goal)` rotations. `delegate_task` omit role or role: "general" (non-general prepends `Act as ...`, breaks `^/goal`); role instructions inside `/goal`, `interactionMode: "plan"` read-only; spawn without column-0 `/goal` = VIOLATION.
- `overwatch.mjs prompt --kind <...> --brief-out .cache/briefs/<lane>.md`; clean `.cache/briefs/` after use.

## Lean Fast-Ship Rules

- **Inner loop (<5s) per commit/merge:** `git diff --check`, privacy scan, targeted tests touched modules, verbatim `operator-words.md` check. Heavy `audit --strict`, `doctor --strict`, Diataxis, Drive workspace scans (when project uses Drive/rclone) ONLY at explicit milestone/release.
- **Fast-ship verifiers (`swarmRequireVerifier: false`):** skip per-branch verifiers on <=5 files, doc/comment-only, conflict syncs, R2+ fixups; merge on green compiled/targeted tests. task-first L3 (`edit: deny`) blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF, privacy/frozen-surface leaks, merge conflicts - never comments/doc phrasing.
- **Fresh artifacts:** tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) plus `.cache/build-stamp.json` input tree/dirty hash, artifact SHA-256; never walk gitignored paths, never stamp only HEAD SHA.
- **Worktrees & safety:** Thin-Coordinator; <=3 disjoint slices; single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist. `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` block done.
- **Provider-Blip Hysteresis:** `orchestrator_capabilities` + 1 clean retry before `bulk tier` -> `high-reasoning tier`.
- **Supervisor, rotation & anti-polling:** Always-ON 15m Single T3-Side Supervisor (root-bound `projectId`-pinned, `everyMs: 900000`, `/goal`, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never Main Orchestrator, `ALL_MILESTONES_VERIFIED_IDLE`). No mid-wave rotation while child workers run: drain active wave, confirm successor `running` via `t3_thread_list` before settle. Zero `Start-Sleep`/`t3_thread_wait` polling loops.
- **Hygiene:** privacy-clean commits; replies `<= 12-15` lines, `Always allow` Turn 1, `<= 20`-line handoffs; (if Drive/rclone) raw `.md` `INDEX.md` `<=1-page pointer map` + `docs/` (ban native Google Docs).

## Annotated 1-Hop Skill Pointers

| Skill | Contains | Load when |
| --- | --- | --- |
| `overwatch-orchestrator` | Worktrees | Coordinate |
| `overwatch-worker` | Inner loop | Implement |
| `overwatch-verifier` | L3 verdict | Review |
| `overwatch-cron-sweep` | 15m supervisor | Tick |
| `overwatch-drive-ship` | Drive sync | Closeout |
| `repo-guardrails` | Guards | Start |
| `repo-ui-audit` (optional) | Visual/a11y | UI |
<!-- overwatch:managed:end -->

## Project-Specific Rules

- Add repository build/test commands, domain conventions, and project-specific guardrails here.
