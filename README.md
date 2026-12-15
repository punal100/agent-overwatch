<h1 align="center">Agent Overwatch</h1>

<p align="center">
  <strong>Safe onboarding, verification, multi-stage audits, and autonomous supervision for Web AI orchestrators and PC coding harnesses.</strong>
</p>

<p align="center">
  <a href="https://github.com/punal100/agent-overwatch/releases/tag/v1.3.8"><img alt="Release v1.3.8" src="https://img.shields.io/github/v/release/punal100/agent-overwatch?label=release"></a>
  <a href="https://github.com/punal100/agent-overwatch/actions/workflows/test.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/punal100/agent-overwatch/test.yml?branch=main&label=tests"></a>
  <a href="https://github.com/punal100/agent-overwatch/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Node 20+" src="https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen">
  <img alt="Zero Dependencies" src="https://img.shields.io/badge/dependencies-0-success">
  <a href="https://github.com/punal100/agent-overwatch/issues"><img alt="Issues" src="https://img.shields.io/github/issues/punal100/agent-overwatch"></a>
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> |
  <a href="#why">Why</a> |
  <a href="#architecture">Architecture</a> |
  <a href="#install">Install</a> |
  <a href="#cli-toolkit">CLI Toolkit</a> |
  <a href="#safety-and-tos-model">Safety &amp; ToS</a> |
  <a href="#documentation">Docs</a> |
  <a href="#tests">Tests</a>
</p>

---

## Quickstart

**What do you want to do?** Pick a task and copy one command. Commands assume `agent-overwatch` is on your PATH; from a fresh clone, substitute `node bin/agent-overwatch.mjs` for `agent-overwatch`, or run `node scripts/agent/overwatch.mjs` inside an onboarded repository.

| Task | Copy-paste command |
| --- | --- |
| Start a new repo | `agent-overwatch init --repo . --cockpit t3` |
| Check health & rules | `agent-overwatch verify --repo .` |
| Coordinate T3 sessions | `node scripts/agent/overwatch.mjs wakeup --repo . --json` |
| Sync to Drive | `node scripts/agent/overwatch.mjs sync --repo . --remote <remote>:Projects/<project>/code --dry-run` |
| Prepare a release | `node scripts/verify-release.mjs --allow-untagged` |

Run `agent-overwatch --help` for the same task-oriented index plus the full command reference, and `agent-overwatch <command> --help` (or `-h`) for focused purpose, options, examples, and exit codes. First time here? Follow the [Quickstart tutorial](docs/tutorials/quickstart.md) or preview an existing repository with `node bin/agent-overwatch.mjs adopt --repo . --cockpit t3` (add `--apply` to write). `--no-color` and `NO_COLOR` disable ANSI color; `--json` keeps stdout clean for scripts.

---

## Why

> **Detailed positioning:** Two-plane context engineering, autonomous supervision, and anti-context-rot tooling for Web AI orchestrators and PC coding harnesses. Scheduled Web AI supervision (1-hour minimum recurring default on Gemini Web) alongside a 20-minute (`everyMs: 1200000`) Dedicated T3 Cron Supervisor, mechanical self-rotation (`150 min` / `800` items / `30` runs / `~200K` tokens), Thin-Coordinator subagents with a `25 min` stall watchdog, reactive inbox watchdogs, ranked spec lookups, and clean pre-compaction session rotation.

Long coding-agent sessions fail in three predictable ways:

- **Context rot well before window limits:** Reading hundreds of files and build logs in one main thread pollutes attention past `~200K` tokens. Silent auto-compaction then summarizes a summary, quietly dropping earlier requirements and repeating ruled-out dead ends.
- **Self-grading bias:** When the same session writes code, runs checks, and summarizes visual quality, partial wins and subtle UI/geometry regressions get reported as complete.
- **Polling token waste vs. pickup lag:** Fixed 15–20 minute in-session cron timers burn tokens while idle yet still stall incoming handoff tasks for up to 20 minutes.

**Agent Overwatch** separates autonomous software engineering into two purpose-built planes:

- **[`orchestrator/`](orchestrator/README.md) - Web AI Supervisor Plane:** Progressive-disclosure `SKILL.md` bundles with per-skill `references/` (the semantic [`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) routing skill is the primary path for supervisor workflows; the 8 copy-paste prompt cards remain the fallback for runtimes without skill loading) and recovery workflows for Web-based AI assistants (**Gemini Web**, **Claude Web**, **ChatGPT Web**) connected to a workstation via a self-hosted Remote MCP bridge and Cloud Storage (Google Drive). Ships an **ultra-minimal 3-tool Remote MCP profile** (`run_command`, `read_image`, `write_file`) with the job quartet, `read_file`, `notify_user`, `git_*`/GUI/browser/Obsidian/redundant OS tools disabled (~`95%` less tool-schema context bloat, zero `git_*` single-writer overlap); `run_command` carries batched checks, git/log reads, and every harness launch (auto-promoted into tracked background jobs with a `job_id` and log path), `read_image` covers local visual spot-checks, `write_file` avoids shell quoting hazards, and a 2-tool `run_command` + `read_image` variant is also viable. Adds a strict **0-1 call-per-turn budget** with zero-probe / no-polling discipline, initial + in-between verbatim operator-words capture, and harness-first offload. Also codifies the **OpenCode v2.5+ native `opencode api` control surface** - `/api/...` routes only, `/api/session/active` intersected with `directory`-scoped listings to prevent colliding duplicate turns, `POST /api/session/<id>/interrupt` before any PID hunting, durable-inbox `POST /api/session` + `/prompt` dispatch so long runs never block the wrapper into a timeout, `/api/experimental/session/<id>/context/usage` for live window-relative checks, and `/inbox`, `/permission`, `/form`, `/background` probes - plus a **single-flight `rclone` rule** (verify zero active processes, one sequential sync at a time, `--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8`) so Google Drive's ~`2-3` files/sec write cap never causes `403 userRateLimitExceeded` collisions. Dispatches external research verification, adversarial `git diff`/pixel audits, and heavy repository work to the local harness; the Web AI keeps scheduled supervision wakeups (defaulting to a recurring 1-hour minimum never-expiring schedule on Gemini Web), minimal read-only telemetry/steering, `1-2` image spot-checks, and 11-scenario recovery steering.
- **[`harness/`](harness/README.md) - Local PC Coding Harness Plane:** Seventeen zero-dependency, **100% harness-agnostic Node `.mjs` CLI tools** (with a lean 15-tool T3-first default core installed when `cockpit: "t3"`), Thin-Coordinator subagent definitions, five canonical global T3 role skills in `harness/skills/`, managed-block `_handoff/`/`AGENTS.md` governance templates with per-project `.agents/skills/` starter scaffolds, and optional runtime adapters for **OpenCode**, **Antigravity**, **Claude Code**, and **Kilo**, plus a generic CLI projection for **Codex CLI**, **Cursor**, **Windsurf**, **Kimi CLI**, and other harnesses. v1.3.2 adds a 4-stage adversarial audit engine (`overwatch.mjs audit` covering privacy/hygiene, `hardcodeAudit`, strict Diataxis docs, and formal invariants), zero-dependency property-based tests (`tests/properties.test.mjs`), profiled performance wins, and `clig.dev` CLI ergonomics on top of v1.3.1's T3 MCP-first managed `AGENTS.md` blocks, SHA-256 manifest-checked `init`/`adopt`/`upgrade`, Git safety guards, and composite `overwatch.mjs verify`. v1.3.3 adds a Dedicated T3 Cron Supervisor lifecycle, mechanical self-rotation (`wakeup` `sessionHealth` with `rotationDue`), canonical `prompt --kind` generation with `--brief-out` file-backed briefs, `session-record` telemetry, and `requirementBlockAudit` wired into `wakeup` and `audit` Stage 4 (`invariants`). v1.3.4 adds the `web-handoff` prompt kind plus the `web-session-handoff` skill and template for manual Web session handoff. v1.3.5 adds three deterministic `doctor` hardening detectors (`cron-governance`, `build-cache-env`, `stale-worktrees`) that emit advisory `WARN` findings by default and promote them to `FAIL` under `doctor --strict`. v1.3.6 hardens ten Drive sync edge cases (clean-tree `_DRIVE_SYNC_RECEIPT.json` receipts, atomic `_COMPLETE.json` markers, read-only `rclone dedupe --dedupe-mode list`, 3-way error classification), preserves Node 24/25 ranked failure headlines in `trimSnippet()`, guards POSIX runner shutdown from `kill(0, SIGTERM)`, syncs sanitized multi-project Skills across the four core T3/Web bundles, adds six lean Web AI supervisor prompts, and ships three new shared modules (`fs-git-safety.mjs`, `control-plane.mjs`, `cli-ux.mjs`) for FS/Git lock safety, MAST thrash/oscillation gates, real-disk 2x-5x scan acceleration, and first-time-user CLI UX. v1.3.7 hardens scheduled supervision: early auto-compaction rotation (`SESSION_COMPACTED` via `session-record --compacted <true|false>`), stale `t3_queue` callback drain (`STALE_QUEUE_CALLBACKS` via `--queued-stale <n>`), the forced 5-field scheduled wakeup checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH` / `NO_NEW_WAVE_DELTA`), 1x hourly max cadence with 12-15 wakeup `web-handoff` thread rotation, `RESEARCH_EVIDENCE` / `RESEARCH_NEEDED:` plus before/after performance measurements on worker slices, the three verifier gates (Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check), Provider-Blip Hysteresis, strict Thin-Coordinator enforcement, and the P15 Option A 8-prompt Web AI supervisor pack (fast/scheduled-tier hardened Prompts 5-6 with the forced 5-field checklist, high-reasoning Prompt 7 deep compliance/omission audit, and zero-interference `chore/overwatch-v<ver>` harness upgrade Prompt 8).
- **[`examples/`](examples/README.md) - Ready-to-Use Cockpit Sets:** `theo-t3-recommended/` for a pure Theo T3 Code cockpit, `single-harness-non-t3/` for one local harness, and `combined-harness-non-t3/` for OpenCode plus Antigravity. `inbox-watchdog.mjs` wait loops and `_handoff/inbox/` polling remain optional compatibility boilerplate for non-T3 harnesses.

### Release Hardening Highlights

**v1.3.4 supervision invariants:** scheduled supervision now runs on a **Dedicated T3 Cron Supervisor** thread that rediscovers the live orchestrator through `t3_thread_list` (never `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator), rotates on hard mechanical cutoffs (`>= 150` minutes / `>= 800` items / `>= 30` runs / `~200K` tokens), passes an explicit `modelSelection` on every `delegate_task`/`t3_thread_launch`/`schedule_task`, enforces a `25 min` stall watchdog over the `2-4` parallel worktree floor (`<= 1` writer per worktree), and gates every merge behind an independent read-only adversarial verifier (`edit: deny`) under **Split-by-Audit-Type verifier routing** - mechanical per-slice build/test verifiers stay on the bulk tier (escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier), while all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits run on an independent Read-Only high-reasoning tier auditor - that refuses to hide `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` markers. Generate the prompts with `overwatch.mjs prompt --kind web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier`, use the vendor-neutral [`orchestrator/workflows/web-custom-instructions.md`](orchestrator/workflows/web-custom-instructions.md) drop-in block via `overwatch.mjs prompt --kind web-instructions`, close a session with the pointer-only [`orchestrator/skills/web-session-handoff/SKILL.md`](orchestrator/skills/web-session-handoff/SKILL.md) protocol and [`web-session-handoff.md`](orchestrator/workflows/web-session-handoff.md) template via `overwatch.mjs prompt --kind web-handoff`, and record rotation telemetry with `overwatch.mjs session-record`.
**v1.3.5 doctor hardening:** `overwatch.mjs doctor` now audits stale cron governance (`cron-governance`: positive `freshSession: true` bindings on the Main Orchestrator and `everyMs` intervals above `1200000` ms), build-cache environment pitfalls (`build-cache-env`: empty, relative, OS-drive, or missing cache directories plus missing or unquoted `RUSTC_WRAPPER`/`CMAKE_*_COMPILER_LAUNCHER` values and `sccache` without `SCCACHE_DIR`), and stale worktrees (`stale-worktrees`: prunable, removable, and dirty superseded worktrees). Findings stay advisory `WARN` (exit `0`) unless `doctor --strict` is passed, and `--redact-paths` keeps every detail line path-free. The same release codifies Option B **Split-by-Audit-Type verifier routing** across templates, skills, and prompts.
**v1.3.6 pre-live hardening (reliability, Drive, Skills/Prompts, FS/control-plane/perf/UX):** `trimSnippet()` keeps Node 24/25 ranked diagnostic headlines alongside tail context; `isKillableChildProcess()` and `cleanupTrackedProbes()` guard POSIX runner shutdown against `kill(0, SIGTERM)`; `drive-code-sync.mjs` covers ten edge cases with clean-tree `_DRIVE_SYNC_RECEIPT.json` receipts, atomic `_COMPLETE.json` markers, `--drive-stop-on-upload-limit`, fail-closed read-only `--check-dedupe`, and 3-way error classification; the four core T3/Web bundles (`project-drive-sync`, `t3-code-agent`, `pc-dev-workspace`, `web-session-handoff`) sync sanitized multi-project rules alongside six lean Web AI supervisor prompts (`orchestrator/workflows/web-supervisor-prompts.md`); and `fs-git-safety.mjs`, `control-plane.mjs`, and `cli-ux.mjs` add cross-platform lock/path/process-tree safety (`git-locks`), unknown config-key detection (`config-keys`), `git-hooks` and `controlCoverage` enforcement, MAST thrash/oscillation gates (`THRASH_TWO_STRIKE`, `STATE_OSCILLATION_LOOP`), real-disk 2x-5x scan speedups (`scripts/bench-scale.mjs`), task-oriented `--help` reverse indexes, and clean `EPIPE` exit.
**v1.3.7 supervision hardening (scheduled-tier discipline, compaction/stale-queue telemetry, verifier gates):** `session-record --compacted <true|false> --queued-stale <n>` records `compacted` and `queuedStaleCount`; `SESSION_COMPACTED` is critical, forces immediate rotation even below `150m` / `800` / `30`, and fails `wakeup --strict`; `STALE_QUEUE_CALLBACKS` warns to drain stale `t3_queue` callbacks before `settle`; `drive.receipt` checks the live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`); scheduled Web supervision emits the forced 5-field checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH` with `NO_NEW_WAVE_DELTA`) at most 1x hourly max and rotates its thread every 12-15 wakeups via `web-handoff`; worker slices return `RESEARCH_EVIDENCE` / `RESEARCH_NEEDED:` plus before/after performance measurements; and independent verifiers apply Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check alongside Provider-Blip Hysteresis and strict Thin-Coordinator enforcement across templates, workflows, skills, and Diataxis docs ([`docs/releases/v1.3.7.md`](docs/releases/v1.3.7.md)).
**v1.3.8 extensibility, structured audit & prompt-engineering hardening:** declarative fail-closed `privacy` (`privacy.allowRules`, `privacy.ignorePathRegexes`), `audit` (`audit.customChecks`, `audit.maxLivingDocBytes`, `audit.livingDocs`), and `requirements` (configurable `operatorWordsPath`/`archiveDir`/`requirementDir`/`goalPromptsPath`/`ignorePathRegexes`) config hooks with nested unknown-key suggestions; structured `requirementBlockAudit` parsing of status fields, line-leading labels, bracket/table/shields/HTML badges with zero prose false positives; `mode: "steer"` default steering for active timer-loop thread(s) plus safe handled-callback `t3_queue` hygiene before `settle`; strictly read-only Drive `--dedupe-mode list --dry-run` preflight with `schemaVersion: 1` receipt migration (`DRIVE_CODE_RECEIPT_LEGACY_SCHEMA`); `manifest-clean` upgrade verify tier on `0` conflicts + `100%` upstream `upstreamShaParity`; P16/P17/P20 generic `Skills` terminology, version-neutral `agent-harness` gates, the `supervisor-workflows` skill as primary path with semantic `references/` slugs, lean progressive-disclosure `SKILL.md` bundles plus per-skill references, and the anti-bloat living-doc guard (`maxLivingDocBytes`/`livingDocs`, `<=1-page pointer map` Drive `INDEX` and modular docs) ([`docs/releases/v1.3.8.md`](docs/releases/v1.3.8.md)).
**Modular living docs & anti-bloat:** `overwatch.mjs audit --stage invariants` includes a `living-docs` check backed by `audit.maxLivingDocBytes` (default `12288`; `null` disables) and `audit.livingDocs` (default `["_handoff/HANDOFF.md", "docs/progress/TODO.md"]`). It is advisory (`WARN`) by default and fails under `audit --strict`. Keep `_handoff/HANDOFF.md` and the Drive `INDEX` a strict `<=1-page pointer map` (current identity, active branch/HEAD, active session topology, links only; never per-turn/per-release narrative logs) and route growing history into small single-purpose docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/`. The lean [`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) skill plus its semantic `references/` files are the modular pattern.

---

## Architecture

```text
+------------------------------------------------------------------------------+
| ORCHESTRATOR PLANE  (orchestrator/ - Gemini Web / Claude Web + Remote MCP)   |
|  * Scheduled wakeups (1h min recurring on Gemini Web; 1 consolidated check)  |
|  * External upstream doc research + adversarial git-diff & pixel verification|
|  * 11-scenario recovery steering & ToS-clean session lifecycle orchestration  |
+-------------------+----------------------------------------+-----------------+
                    | Atomic _handoff/inbox/<slug>/PROMPT.md | Official CLI or
                    | + rclone primary / gws fallback visuals | read-only SQLite
                    v                                        v
+------------------------------------------------------------------------------+
| HARNESS PLANE  (harness/ - OpenCode, Antigravity, Claude Code, Codex, Kilo)  |
|  * Thin-Coordinator Main Session (never runs bulk reads/builds inline)       |
|  * Subagents: 2-4 parallel read-only scouts/verifiers, 1 single-writer       |
|  * Singular PID-locked inbox-watchdog.mjs (0 idle tokens, ~1-2s wakeup)      |
|  * Script-first .mjs suite: query-reqs, code-outline, record-prompt, audit   |
|  * Rotation: 150 min / 800 items / 30 runs / ~200K -> 40-line HANDOFF        |
+------------------------------------------------------------------------------+
```

### Repository Structure

| Path | Role |
| --- | --- |
| [`bin/agent-overwatch.mjs`](bin/agent-overwatch.mjs) | CLI entrypoint (`init`, `adopt`, `upgrade`, `verify`, `audit`, `doctor`, `prompt`, `session-record`, `version`, `--version`) |
| [`installer/`](installer/install.mjs) | Idempotent T3-first greenfield/brownfield adoption engine with managed `AGENTS.md` blocks, SHA-256 tool manifests, Git safety guards, symlink refusal, and `--force` backup protection |
| [`orchestrator/skills/`](orchestrator/README.md) | Skills (`supervisor-workflows`, `web-session-handoff`, `t3-code-agent`, `pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`) |
| [`orchestrator/workflows/`](orchestrator/README.md) | Generic skill-anchored Web Supervision Schedule prompt + Dedicated T3 Cron Supervisor arming steps (Gemini Web 1-hour recurring default), the vendor-neutral `web-custom-instructions.md` and `web-session-handoff.md` copy-paste blocks, `web-supervisor-prompts.md` (8 lean copy-paste Web AI prompts), & 11-scenario recovery playbooks |
| [`harness/tools/`](harness/README.md) | Seventeen zero-dependency harness-agnostic `.mjs` CLI helpers (15 T3 core tools installed by default into `<repo>/scripts/agent/`) |
| [`harness/agents/`](harness/README.md) | Canonical `explorer`, `implementer`, and read-only `verifier` (`edit: deny`) subagent specs |
| [`harness/adapters/`](harness/README.md) | Optional non-T3 runtime projections for `opencode`, `antigravity`, `claude-code`, `kilo`, and `generic` |
| [`harness/skills/`](harness/README.md) | Five canonical global T3 role skills synced opt-in to `~/.agents/skills/` via `agent-overwatch skills sync --apply` |
| [`harness/templates/`](harness/README.md) | Managed-block `AGENTS.md` & `AGENTS.t3.md`, `.agent-harness.example.json`, `agentScripts.test.mjs`, `HANDOFF.template.md`, `PROMPT.template.md`, `docs-scaffold/`, and per-project `.agents/skills/` starter scaffolds (`repo-guardrails`, `repo-ui-audit`) |
| [`examples/`](examples/README.md) | Three copy-ready cockpit sets: Theo T3 recommended, single non-T3 harness, and combined non-T3 harnesses |
| [`scripts/verify-release.mjs`](scripts/verify-release.mjs) | SemVer, `CHANGELOG.md`, release-notes, and `100%` CLI/config documentation coverage gate |
| [`docs/`](docs/README.md) | Strict Diataxis four-quadrant documentation (`tutorials/`, `how-to/`, `reference/`, `explanation/`) and [`releases/`](docs/releases/v1.3.8.md) |

---

## Install

Clone a tagged release (or `main`) and scaffold any target repository:

```bash
git clone --branch v1.3.8 https://github.com/punal100/agent-overwatch.git
cd agent-overwatch

# Check installed version and grouped everyday CLI help:
node bin/agent-overwatch.mjs --version
node bin/agent-overwatch.mjs --help

# Greenfield T3-first scaffold (preview with --dry-run, or write directly):
node harness/tools/overwatch.mjs init --repo /path/to/repo --cockpit t3 --dry-run
node harness/tools/overwatch.mjs init --repo /path/to/repo --cockpit t3

# Non-destructive brownfield adoption (defaults to --dry-run preview; pass --apply to write):
node harness/tools/overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3
node harness/tools/overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3 --apply

# SHA-256 manifest-checked upgrade (updates unmodified core tools + managed AGENTS.md block; runs verify on --apply):
node harness/tools/overwatch.mjs upgrade --repo /path/to/existing-repo --cockpit t3 --apply

# Composite verification and 4-stage adversarial audit inside an adopted repository:
node scripts/agent/overwatch.mjs verify --repo /path/to/repo
node scripts/agent/overwatch.mjs audit --repo /path/to/repo --stage all

# Optional legacy / non-T3 harness adapter install:
node bin/agent-overwatch.mjs init --target /path/to/repo --harness opencode --with-docs
```

For the Web AI side, import the skills under [`orchestrator/skills/`](orchestrator/README.md) into your Web AI assistant's Skills Manager and use [`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) as the primary skill path, then follow [`docs/how-to/supervise-from-web-ai.md`](docs/how-to/supervise-from-web-ai.md). For runtimes without skill loading — or for day-to-day interactive checks, handoffs, operator-gated schedules, unattended runs with T3 peer review, high-reasoning deep compliance and omission audits, and zero-interference `chore/overwatch-v<ver>` harness upgrades — use the 8 lean copy-paste fallback prompt cards in [`orchestrator/workflows/web-supervisor-prompts.md`](orchestrator/workflows/web-supervisor-prompts.md) (see [`docs/how-to/web-supervisor-prompts.md`](docs/how-to/web-supervisor-prompts.md)).

Already using an older release? Paste the ready-to-run prompts in **[`docs/how-to/upgrade-prompts.md`](docs/how-to/upgrade-prompts.md)** to auto-upgrade your adopted project repositories and Web AI orchestrator skills in one step.

---

## CLI Toolkit

Every script under [`harness/tools/`](harness/README.md) runs on Node.js `>= 20` with **zero external packages** and works identically inside any coding harness:

| Script | Purpose |
| --- | --- |
| `inbox-watchdog.mjs` | Single-instance PID+heartbeat-locked reactive `_handoff/inbox/` & health watcher with `30s` settle queue (`--min-age-sec`), `_handoff/inbox/_staging/` workspace (`--draft`, `--send`, `--recall`), `--stage`, `--check` (stale-draft/unread warnings), `--wait` (`--timeout-sec 3600`, clean-expiry status), and `--write-handoff` |
| `query-reqs.mjs` | Ranked spec lookup: Rank 1 `operator-words.md` → Rank 2 requirement rows → Rank 3 specs → Rank 4 `GOAL`/`TODO`/`HANDOFF` → Rank 5 `AGENTS.md` |
| `code-outline.mjs` | Bounded symbol & `start..end` line-range outliner for TS/JS, CSS, C/C++/CUDA, Go, Rust, Python, and CMake, plus `--tokens-check` |
| `record-prompt.mjs` | Numbered `/goal` provenance (`GP-NN`) and verbatim operator prompt (`P-NN`) recorder with dynamic identity redaction, `15 KiB` hysteresis archiving (`> 15 KiB` → `~10.5 KiB`), and a high-precision AI-packet guard (`--allow-ai-packet` override) |
| `audit-guard.mjs` | Pre-commit discipline guard checking the `15 KiB` cap, GFM & HTML links/anchors, tracked-tree privacy leaks, `forbiddenHarnessTerms`, AI-packet pollution, UTF-8 encoding corruption, and diff hygiene |
| `privacy-scan.mjs` | Standalone tracked-tree privacy scanner shared by `audit-guard.mjs` and `verify-release.mjs` (`--json`, `--all-files`, declarative `privacyAllow`, synthetic Windows verbatim fixture handling, zero-tolerance on real identities, hostnames, `*.t3.codes`, secrets, and private routers) |
| `opencode-ctl.mjs` | Optional non-T3 repo-scoped, schema-aware OpenCode control (omitted by default in `cockpit: "t3"`): `active`, `spawn`, `steer`, `interrupt`, `approve-safe`, `dedup`, `context`, and `--transport auto\|http\|cli` |
| `t3-ctl.mjs` | Host-local Theo T3 Code cockpit: `status`, `threads`, `launch` (pinned model, shared lease, `--plan` dry run), `send`, `wait`, `read`, `interrupt`, `worktrees`, `env`; refuses Windows `.cmd` shims and cross-repo threads |
| `swarm-plan.mjs` | Deterministic opt-in swarm dry run: demand-driven roster (`--tasks`, `--scouts`), `--phase`/`--pressure`, configured/CLI caps, verifier gate, and fail-closed `SWARM_TOS_VIOLATION` |
| `drive-code-sync.mjs` | `git ls-files` whitelist Drive sync: JS secret/binary filtering, UTF-8 no-BOM list, anti-wipe guards, machine-wide lock, explicit `rclone.conf`, safe pacing, opt-in `--prune-remote` preflight |
| `overwatch.mjs` | Unified `init` / `adopt` / `upgrade` / `verify` / `audit` / `doctor` / `wakeup` / `prompt` / `session-record` / `t3` / `sync` / `oc` / `ag` CLI: composite verification with `verifyHooks`, 4-stage adversarial audit (`privacy`, `hardcodes`, `diataxis`, `invariants`), T3 MCP-first wakeup with `sessionHealth` rotation meter and `requirementBlockAudit`, canonical `prompt --kind` generation, session telemetry records, manifest & managed-block checks, and safe greenfield/brownfield adoption with Git safety guards |
| `harness-config.mjs` | Symlink/case-safe `isMainModule`, `.agent-harness.json` loader, fail-closed `validateHarnessConfig()` schema (`cockpit`, `t3.mode`, `verifyHooks`, `privacyAllow`, `forbiddenHarnessTerms`, swarm/T3), managed `AGENTS.md` block reconciler, LF-normalized SHA-256 manifest helpers, and runtime git/OS identity detector |
| `fs-git-safety.mjs` | Shared cross-platform FS/Git/process-tree safety: `cleanGitEnv()`, `runGitSync()` (`-c core.quotepath=false`, lock/`ENOBUFS` retry), Windows-safe `writeFileAtomicSync()` rename retry, `killProcessTree()` (`pid > 0`), Windows reserved-device/ADS/traversal path guards, `detectGitLockFiles()`, and `classifyWorktreeSafety()` |
| `control-plane.mjs` | Deterministic control-plane enforcement: unknown `.agent-harness.json` key detection with typo suggestions, `inspectGitHooksEnforcement()`, hard-vs-advisory `buildControlCoverageSummary()` with `MISSING_VERIFICATION_EVIDENCE` gating, verified checkpoint SHAs, and MAST thrash/oscillation gates (`THRASH_TWO_STRIKE`, `STATE_OSCILLATION_LOOP`) |
| `cli-ux.mjs` | Shared `clig.dev` CLI ergonomics: `installEpipeHandler()` (clean exit `0` on broken pipe), `NO_COLOR`/`--no-color`/non-TTY/`--json` color policy, Levenshtein typo suggestions, remediation/`Next:` hints, task-oriented reverse indexes, and focused per-subcommand `--help` registry |

---

## Recommended Workflow: Theo T3 Code Cockpit

Use [`examples/theo-t3-recommended/`](examples/theo-t3-recommended/README.md) when Theo T3 Code is available. T3 supplies native threads, server-assigned worktrees, cross-provider messages, completion callbacks, schedules, and PR watches; `agent-overwatch` keeps the governance layer (verbatim operator words, single-writer discipline, read-only scouts, verifier gates, privacy scanning, and release checks).

> **Prerequisite — Configure Shared MCP Servers Inside T3 Code:** Shared MCP servers (for example, docs/search MCPs such as Context7) **must** be configured inside **T3 Code** (**Settings → MCP Servers**, using `${ENV_VAR}` references or T3 secret storage — never plaintext secrets). Because T3 Code isolates provider userdata directories (for example, Antigravity `antigravity-acp`), MCP servers configured only in standalone Antigravity or OpenCode setups cannot be used reliably across providers inside T3. Verify the live T3 MCP registry early with `t3_mcp_servers_read` (and manage shared entries through **Settings → MCP Servers** or `t3_mcp_server_update`).

1. **Launch one scoped thread per task** with `projectId` (or `scratch: true`), a self-contained `message`, `clientRequestId`, and a pinned `modelSelection` from `orchestrator_capabilities`. Use `workspaceStrategy: { type: "worktree", baseRef, branch, startFromOrigin }` for implementation slices and commit first: T3 does not copy uncommitted edits.
2. **Keep one writer per worktree.** Read-only scouts report findings; the verifier runs with `edit: deny`. `t3_thread_send` steers or queues follow-ups, `t3_thread_read` reads only new work, and a timed-out `t3_thread_wait` with `next` ends the turn instead of polling.
3. **Schedule supervision from a Dedicated T3 Cron Supervisor thread** - run `schedule_task` at the **20-minute (`everyMs: 1200000`) default** (distinct from Gemini Web's 1-hour floor), and never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator. The cron thread carries an explicit `modelSelection`, discovers the live orchestrator through `t3_thread_list` plus `_handoff/HANDOFF.md`, runs one-shot `overwatch.mjs wakeup --repo . --json`, then stops. Generate both prompts with `overwatch.mjs prompt --kind web-schedule|cron-supervisor`, and use `web-instructions` for the vendor-neutral custom instructions block. Arm `watch_pull_request` for PR-gated work and end the turn.
4. **Do not arm the inbox loop.** `inbox-watchdog.mjs --wait` and `_handoff/inbox/` polling are optional compatibility for non-T3 sets; a pure T3 cockpit uses native messaging and schedules.
5. **Fall back cleanly:** when T3 MCP is not declared, run host-local `t3-ctl.mjs launch --plan` first, then launch. The CLI is host-local, cannot bind an existing worktree, and cannot reach a linked machine; those cases stay on MCP.

Read the full manual in [`orchestrator/skills/t3-code-agent/SKILL.md`](orchestrator/skills/t3-code-agent/SKILL.md) and compare all three sets in [`examples/README.md`](examples/README.md).

---

## Safety and ToS Model

- **Zero credential scraping or unauthorized API proxying:** Supervisors never read `auth.json`, OAuth stores, or `ANTIGRAVITY_CSRF_TOKEN` (see [`SECURITY.md`](SECURITY.md)).
- **Dedicated T3 Cron Supervisor:** supervision schedules live on their own cron thread that rediscovers the orchestrator via `t3_thread_list`; never `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator (Thread Hijack + Idle Trap + Orphaned Schedule after rotation).
- **Mechanical rotation cutoffs:** `>= 150` minutes, `>= 800` items, `>= 30` runs, or `~200K` tokens - whichever hits first - with `wakeup --json` `sessionHealth.rotationDue` as the auditable trigger for the mechanical age/items/runs cutoffs and harness context usage monitoring `~200K` active token pressure before forced compaction. Early auto-compaction (`SESSION_COMPACTED` via `session-record --compacted true`) is critical, forces immediate rotation even below the cutoffs, and fails `wakeup --strict`; stale `t3_queue` callbacks (`STALE_QUEUE_CALLBACKS` / `queuedStaleCount`) are drained before `settle`.
- **Lane control and independent proof:** explicit `modelSelection` on every launch, the `2-4` parallel worktree floor with `<= 1` writer per worktree, a `25 min` stall watchdog, strict Thin-Coordinator delegation (no solo-coding), Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before bulk-to-high-reasoning failover; never write unverified transient outages to `_handoff/HANDOFF.md`), and an independent read-only adversarial verifier (`edit: deny`) under **Split-by-Audit-Type verifier routing** - mechanical per-slice build/test verifiers stay on the bulk tier (escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier), while all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits run on an independent Read-Only high-reasoning tier auditor applying Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check - before any merge. Any `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` marker blocks `DONE`.
- **Scheduled supervision discipline:** the forced 5-field checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH` with `NO_NEW_WAVE_DELTA` when `HEAD` and lanes are unchanged) runs at most 1x hourly max cadence, rotates the Web supervision thread every 12-15 wakeups via `web-handoff`, and verifies the live `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), not just `INDEX`.
- **Harness-native session rotation:**
  - **OpenCode Desktop (v2):** Rotates directly via `opencode-cli run --title ...` against OpenCode's official local shared service (`opencode service status`).
  - **Antigravity Desktop:** External supervision inspects SQLite strictly read-only (`?mode=ro`); **only the active Antigravity session itself** invokes its official built-in `conversations` skill (`ConversationService/CreateConversation`) from its own shell using `.agents/antigravity-self-rotate.ps1` / `.sh`.
- **System-drive floor:** Heavy build/test/temp caches redirect to `.cache/` on the project data drive, enforcing a `>= 25 GiB` system-drive floor without unapproved file deletions.

---

## Documentation

Full documentation lives in [`docs/README.md`](docs/README.md):

- **Releases:** [Agent Overwatch v1.3.8 Release Notes](docs/releases/v1.3.8.md) · [Agent Overwatch v1.3.7 Release Notes](docs/releases/v1.3.7.md) · [Agent Overwatch v1.3.6 Release Notes](docs/releases/v1.3.6.md) · [v1.3.5 Release Notes](docs/releases/v1.3.5.md) · [v1.3.4 Release Notes](docs/releases/v1.3.4.md) · [v1.3.3 Release Notes](docs/releases/v1.3.3.md) · [v1.3.2 Release Notes](docs/releases/v1.3.2.md) · [v1.3.1 Release Notes](docs/releases/v1.3.1.md) · [v1.3.0 Release Notes](docs/releases/v1.3.0.md) · [Changelog](CHANGELOG.md)
- **Example sets:** [Choose Your Cockpit](examples/README.md) · [Theo T3 Code Recommended](examples/theo-t3-recommended/README.md) · [Single Non-T3 Harness](examples/single-harness-non-t3/README.md) · [Combined Non-T3 Harnesses](examples/combined-harness-non-t3/README.md)
- **Tutorials:** [Quickstart — Onboard a Repository](docs/tutorials/quickstart.md)
- **How-To Guides:** [Use Lean Web AI Supervisor Prompts](docs/how-to/web-supervisor-prompts.md) · [Drop-In Auto-Upgrade Prompts](docs/how-to/upgrade-prompts.md) · [Schedule Generic Web Supervision](docs/how-to/web-supervision-schedule.md) · [Dedicated T3 Cron Supervisor & Self-Rotation](docs/how-to/t3-self-rotation-and-cron.md) · [Supervise from a Web AI](docs/how-to/supervise-from-web-ai.md) · [Rotate Sessions Safely](docs/how-to/rotate-sessions-safely.md) · [Run an Opt-In Swarm](docs/how-to/run-an-opt-in-swarm.md)
- **Reference:** [CLI Tools Reference](docs/reference/cli-tools.md) · [Configuration (`.agent-harness.json`)](docs/reference/configuration.md)
- **Explanation:** [Why Dedicated Cron Threads & Rotation Exist](docs/explanation/why-dedicated-cron-and-rotation.md) · [Multi-Stage Audits, Invariants, Perf & Diataxis](docs/explanation/multi-stage-audit-and-invariants.md) · [Context Engineering & Subagent Isolation](docs/explanation/context-engineering.md) · [8-scenario Recovery Taxonomy](docs/explanation/recovery-taxonomy.md) · [Opt-In Swarm Overlay](docs/explanation/swarm-overlay.md)

---

## Tests

```bash
npm test
npm run audit:docs
node harness/tools/privacy-scan.mjs --repo .
node harness/tools/overwatch.mjs audit --repo .
node harness/tools/overwatch.mjs verify --repo .
npm run pack:check
node scripts/verify-release.mjs --tag v1.3.8
```

Released under the [MIT License](LICENSE).
