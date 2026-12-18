<!-- overwatch:managed:start version="1.3.11" -->
# Repository Instructions for Coding Agents

T3 Code cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`); managed block only, project rules untouched.

## Precedence & Entry

1. Precedence: `docs/reference/requirements/operator-words.md` > project `AGENTS.md` & `<repo>/.agents/skills/` > global `~/.agents/skills/` > generic defaults.
2. Read `operator-words.md`; record directives verbatim (`record-prompt.mjs`) and commit `docs(requirements): record P<NN> verbatim operator directive` before edits. Human-only `< 15 KiB`; scaffold if missing; no magic numbers.
3. Read `docs/progress/GOAL.md`, `docs/progress/TODO.md`, `_handoff/HANDOFF.md`, then load the owning skill below.
4. `agent-overwatch skills sync` (`--apply` writes) fills `~/.agents/skills/`; project skills only in `<repo>/.agents/skills/`. Never disable model providers; resolve models with tools.

## Commands (`node scripts/agent/overwatch.mjs`)

- `models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` returns `modelSelection` (fail closed `MODEL_TIER_UNRESOLVED`; `models --verify` catches `MODEL_TIER_MISMATCH`; `OVERWATCH_MODEL_CRON` env + untracked `.agent-harness.local.json` override tiers; never commit model slugs). Never guess models; `orchestrator_capabilities` checks reachability only.
- `wakeup --strict`, `audit --stage all --strict`, `doctor --redact-paths --strict`, `session-record` (`--compacted <true|false>`, `--queued-stale <n>`), `verify`.
- `overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier> --brief-out .cache/briefs/<lane>.md` writes the brief; launch via printed pointer.

## Operating Invariants

- **Thin-Coordinator:** delegate slices; `1` writer/worktree (`<= 1`), `2-4` read-only scouts, `edit: deny` verifiers; pointer briefs `< 1,500` chars (`<= 500` `/goal`), `1-2` T3 MCP calls/step. Return `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`; verifiers run Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` block done.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` + 1 clean retry before failing `bulk tier` to `high-reasoning tier`; never log unverified outages in `_handoff/HANDOFF.md`.
- **Steering & queue:** `t3_thread_send` explicit `mode: "steer"` for active timer-loop thread(s), never on initial worker launches; `queue`/`restart` only when intentional. Before `settle`, inspect `t3_queue` (`targetRunId`), cancel only verified handled-callback/stale/duplicate callbacks (never blind-cancel live work), promote live work, drain `STALE_QUEUE_CALLBACKS` / `queuedStaleCount`, clear `session-record --queued-stale 0` after drain.
- **Gates, privacy & living docs:** privacy-clean, clean tree, atomic commits; run `agent-harness` gates (`verify`, `audit --strict`, `doctor --strict`, tests) before done. Keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, raw `.md` Drive `INDEX.md` `<=1-page pointer map` (no narrative logs) + `docs/`; archive to `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`; ban native Google Docs; honor `audit.maxLivingDocBytes`/`livingDocs`.

## Native Scheduling

- Rotate at `>= 150 min (2.5h)`, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED` (immediate; fails `wakeup --strict`); commit, write `<= 40`-line `_handoff/HANDOFF.md`, `t3_thread_launch` successor `modelSelection`, settle old.
- Dedicated T3 Cron Supervisor uses its own thread (`schedule_task` `everyMs: 1200000`, `freshSession: true`), never the Main Orchestrator; `t3_thread_list` rediscovers it. Use 11-scenario recovery and a `25 min` watchdog.

## Annotated 1-Hop Skill Pointers

| Skill (`~/.agents/skills/<name>/SKILL.md` or `.agents/skills/<name>/SKILL.md`) | Contains | Load when |
| --- | --- | --- |
| `overwatch-orchestrator` | Loop, models, queue, rotation | Coordinate/rotate |
| `overwatch-worker` | Worktree slice, evidence, commit | Implement slice |
| `overwatch-verifier` | Read-only gates, verdict | Verify |
| `overwatch-cron-sweep` | 20m sweep, wakeup, drift, steer | Cron tick |
| `overwatch-drive-ship` | Drive sync, complete, snapshots | Drive closeout |
| `repo-guardrails` | Frozen files, cache env, copies, guards | Task start/checks |
| `repo-ui-audit` (optional) | Visual/a11y checks, screenshots | UI verify |
<!-- overwatch:managed:end -->

<!-- Project-owned rules below this line are preserved untouched by `overwatch upgrade`. -->
## Project-Specific Rules

- Add repository build/test commands and project guardrails here.
