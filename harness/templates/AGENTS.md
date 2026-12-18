<!-- overwatch:managed:start version="1.3.10" -->
# Repository Instructions for Coding Agents

T3 Code cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`); project rules untouched.

## Entry

1. Precedence: `operator-words.md` > project `AGENTS.md` & `<repo>/.agents/skills/` > global `~/.agents/skills/` > generic defaults.
2. Read `operator-words.md`; record directives verbatim (`record-prompt.mjs`) and commit `docs(requirements): record P<NN> verbatim operator directive` before edits. Human-only `< 15 KiB`; scaffold if missing; no magic numbers.
3. Read `GOAL.md`/`TODO.md`/`_handoff/HANDOFF.md`; load owning skill.
4. `agent-overwatch skills sync` (`--apply` writes) fills `~/.agents/skills/`; project skills only in `<repo>/.agents/skills/`. Never disable OpenCode providers; resolve models via tools.

## Commands (`node scripts/agent/overwatch.mjs`)

- `models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` -> `modelSelection` (fail `MODEL_TIER_UNRESOLVED`; `models --verify` -> `MODEL_TIER_MISMATCH`; `OVERWATCH_MODEL_CRON` + untracked `.agent-harness.local.json` override; never commit model slugs). Never guess models; `orchestrator_capabilities` = reachability. Quota-lock: `models --lock-tier <bulk|...>`/`--provider-override <spec>`/`--unlock`.
- `wakeup --strict`, `audit --stage all --strict`, `doctor --redact-paths --strict`, `session-record` (`--compacted <true|false>`, `--queued-stale <n>`, `--successor-running <true|false>`, `--violation <code>`), `verify`.
- `overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier> --brief-out .cache/briefs/<lane>.md`; launch via pointer.

## Operating Invariants

- **Thin-Coordinator:** delegate slices; `1` writer/worktree (`<= 1`), `2-4` read-only scouts, `edit: deny` verifiers; briefs `< 1,500` chars (`<= 500` `/goal`), `1-2` T3 MCP calls/step. Return `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:`; verifiers run Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, Target-Host Runtime Proof, Never-Blame-Input raw artifacts, Cold-Start Launchability; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` block done.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` + 1 clean retry before failing `bulk tier` to `high-reasoning tier`; never log unverified outages in `_handoff/HANDOFF.md`.
- **Steering & queue:** `t3-code-agent` owns `t3_thread_send` `mode: "steer"` on active timer-loop thread(s), never on initial worker launches; `queue`/`restart` intentional only. Before `settle`, inspect `t3_queue` (`targetRunId`), cancel verified handled-callback/stale/duplicate only (never blind-cancel), promote live work, drain `STALE_QUEUE_CALLBACKS`/`queuedStaleCount`, clear `session-record --queued-stale 0` after drain.
- **Rotation & recovery:** at `>= 150` min, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED` (fails `wakeup --strict`): commit, write `<= 40`-line `_handoff/HANDOFF.md`, `t3_thread_launch` successor `modelSelection`, confirm `running` via `t3_thread_list` + `session-record --successor-running true` before settle (`SUCCESSOR_NOT_RUNNING`); escalate repeated `VIOLATION` 2 turns (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to cleanup worker. Dedicated T3 Cron Supervisor (`everyMs: 1200000`, `freshSession: true`), never Main Orchestrator; 11-scenario recovery, `25 min` watchdog.
- **Gates, privacy & docs:** privacy-clean, atomic commits; `agent-harness` gates (verify/audit/doctor `--strict`, tests); broken GPU binary -> halt queued runs, pre-stage next; replies `<= 12-15` lines, `Always allow` Turn 1, `<= 20`-line handoffs. `_handoff/HANDOFF.md`, raw `.md` Drive `INDEX.md` `<=1-page pointer map` + `docs/` (no narrative logs); archive to `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`; ban native Google Docs; honor `audit.maxLivingDocBytes`/`livingDocs`.

## Annotated 1-Hop Skill Pointers

| Skill | Contains | Load when |
| --- | --- | --- |
| `overwatch-orchestrator` | Loop, models, queue | Coordinate/rotate |
| `overwatch-worker` | Worktree slice | Implement |
| `overwatch-verifier` | Read-only gates | Verify |
| `overwatch-cron-sweep` | 20m sweep | Cron tick |
| `overwatch-drive-ship` | Drive sync | Closeout |
| `repo-guardrails` | Frozen files/guards | Task start |
| `repo-ui-audit` (optional) | Visual/a11y | UI verify |
<!-- overwatch:managed:end -->

## Project-Specific Rules

- Add repository build/test commands, domain conventions, and project-specific guardrails here.
