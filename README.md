<h1 align="center">Agent Overwatch</h1>

<p align="center">
  <strong>Safe onboarding, verification, multi-stage audits, and autonomous supervision for Web AI orchestrators and PC coding harnesses.</strong>
</p>

<p align="center">
  <a href="https://github.com/punal100/agent-overwatch/releases/tag/v1.3.9"><img alt="Release v1.3.9" src="https://img.shields.io/github/v/release/punal100/agent-overwatch?label=release"></a>
  <img alt="Node 20+ zero dependencies" src="https://img.shields.io/badge/node-%3E%3D20.0.0%20%7C%20deps-0-brightgreen">
</p>

## Quickstart

Commands assume `agent-overwatch` is on your PATH; from a fresh clone use `node bin/agent-overwatch.mjs`, or `node scripts/agent/overwatch.mjs` inside an onboarded repository.

| Task | Copy-paste command |
| --- | --- |
| Start a new repo | `agent-overwatch init --repo . --cockpit t3` |
| Check health & rules | `agent-overwatch verify --repo .` |
| Coordinate T3 sessions | `node scripts/agent/overwatch.mjs wakeup --repo . --json` |
| Resolve a model tier | `node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json` |
| Sync canonical T3 skills | `agent-overwatch skills sync --apply` |
| Prepare a release | `node scripts/verify-release.mjs --allow-untagged` |

Run `agent-overwatch --help` for usage and `<command> --help` for focused options, examples, and exit codes. Preview `adopt --repo . --cockpit t3` (`--apply` writes). `--no-color` and `NO_COLOR` disable ANSI color; `--json` cleans stdout for scripts.

## Why

Long coding-agent sessions fail predictably: context rot well before window limits, self-grading bias when one session writes and reviews its own work, and polling token waste versus pickup lag. Two-plane context engineering and deterministic tooling address all three.

- **Orchestrator plane ([`orchestrator/`](orchestrator/README.md)):** progressive-disclosure `SKILL.md` bundles with per-skill `references/` ([`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) is the primary routing path; 8 fallback copy-paste prompts cover runtimes without skill loading). The ultra-minimal **3-tool** Remote MCP profile (`run_command`, `read_image`, `write_file`) removes the **job quartet**, `read_file`, `notify_user`, `git_*`, GUI/browser/Obsidian, and redundant OS tools (about `95%` less tool-schema context bloat and zero `git_*` single-writer overlap); a **2-tool** variant (`run_command` + `read_image`) is also viable. Heavy work is offloaded to the local harness, `1-2` image spot-checks stay on the Web side, and the OpenCode v2.5+ `/api/...` control surface plus single-flight `rclone` rules (`--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8`) avoid colliding turns and `403 userRateLimitExceeded` back-pressure.
- **Harness plane ([`harness/`](harness/README.md)):** **18** zero-dependency, 100% harness-agnostic Node `.mjs` CLI tools (with a lean **16** T3 core tools installed by default under `cockpit: "t3"`), Thin-Coordinator subagent definitions, five canonical global T3 role skills, managed-block `_handoff/`/`AGENTS.md` governance templates with per-project `.agents/skills/` starter scaffolds, optional adapters for OpenCode, Antigravity, Claude Code, and Kilo, and a generic CLI projection for Codex CLI, Cursor, Windsurf, Kimi CLI, and other harnesses.
- **Examples ([`examples/`](examples/README.md)):** [`theo-t3-recommended/`](examples/theo-t3-recommended/README.md) for pure T3 Code, plus `single-harness-non-t3/` and `combined-harness-non-t3/`.

## Two-Plane Architecture

```text
ORCHESTRATOR PLANE (orchestrator/ - Web AI + Remote MCP bridge)
  supervisor-workflows skill + 8 fallback prompts | scheduled wakeups (1h Web floor; 20m T3 cron)
  atomic _handoff/ pointers + Drive (rclone primary, gws fallback visuals) + 11-scenario recovery
        |
        v
HARNESS PLANE (harness/ - T3 Code default; adapters for other harnesses)
  Thin-Coordinator main session (delegates bulk reads/builds)
  subagents: 2-4 read-only scouts, 1 single-writer per worktree, read-only verifier (edit: deny)
  script-first .mjs suite | rotation: 150 min / 800 items / 30 runs / ~200K + SESSION_COMPACTED
```

| Path | Role |
| --- | --- |
| [`bin/agent-overwatch.mjs`](bin/agent-overwatch.mjs) | CLI (`init`, `adopt`, `upgrade`, `verify`, `audit`, `doctor`, `prompt`, `session-record`, `models`, `skills`, `archive`, `version`) |
| [`installer/`](installer/install.mjs) | T3-first adoption engine: managed `AGENTS.md` blocks, SHA-256 manifests, Git safety guards, symlink refusal, `--force` backups |
| [`orchestrator/`](orchestrator/README.md) | Skills (`supervisor-workflows`, `web-session-handoff`, `t3-code-agent`, `pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`), workflows (`web-custom-instructions.md`, `web-session-handoff.md`), 8 lean prompts, 11-scenario recovery playbooks |
| [`harness/tools/`](harness/README.md) | 18 zero-dependency harness-agnostic `.mjs` CLI helpers (16 T3 core tools installed by default into `<repo>/scripts/agent/`) |
| [`harness/agents/`](harness/README.md) | Canonical `explorer`, `implementer`, and read-only `verifier` (`edit: deny`) subagent specs |
| [`harness/adapters/`](harness/README.md) | Optional non-T3 adapters for `opencode`, `antigravity`, `claude-code`, `kilo`, and `generic` |
| [`harness/skills/`](harness/README.md) | Five canonical global T3 role skills synced opt-in to `~/.agents/skills/` via `agent-overwatch skills sync --apply` |
| [`harness/templates/`](harness/README.md) | Slim managed-block `AGENTS.md` & `AGENTS.t3.md`, `.agent-harness.example.json`, `agentScripts.test.mjs`, `HANDOFF.template.md`, `PROMPT.template.md`, `docs-scaffold/`, and `.agents/skills/` scaffolds (`repo-guardrails`, `repo-ui-audit`) |
| [`scripts/verify-release.mjs`](scripts/verify-release.mjs) | SemVer, `CHANGELOG.md`, release-notes, and 100% CLI/config documentation coverage gate |
| [`docs/`](docs/README.md) | Strict Diataxis four-quadrant documentation and [`releases/`](docs/releases/v1.3.9.md) |

## Unified T3-First MCP & Canonical Skill Roots

T3 Code is the default cockpit and the recommended single control plane for Antigravity and OpenCode. Configure shared MCP servers once in T3 Code (`mcpGatewayEnabled: true`), disable duplicate user-added MCPs/plugins in OpenCode (`~/.config/opencode/opencode.json`) and Antigravity (`~/.gemini/config/config.json`, `~/.gemini/config/mcp_config.json`), keep project skills only in `<repo>/.agents/skills/`, and keep global skills only in `~/.agents/skills/` (OpenCode native discovery; one absolute-path pointer in `~/.gemini/config/skills.json` for Antigravity). Add explicit OpenCode `permission.skill` deny rules, `~/.agents/skills/*` allow rules in `permission.read` / `permission.external_directory`, and clear `~/.t3/caches/{opencode,antigravity}.json` to remove lingering skills. Keep only skills matching active MCP tools, and verify T3-spawned OpenCode subagents inherit T3 MCPs plus both shared skill roots.

MCP setup uses `${ENV_VAR}` secret references, the `antigravity-acp` connector, and `t3_mcp_servers_read` checks; look up unfamiliar APIs with Context7 (`resolve-library-id` -> `query-docs`).

**Never disable OpenCode model providers.** Skills and MCP configuration are recommendations; provider entries are user assets and stay enabled. Full setup: [Unified T3-First MCP & Canonical Skill-Root Setup](docs/how-to/unified-t3-mcp-and-skills.md).

## Deterministic Model-Tier Resolver

Rotated orchestrators must not guess providers from the `orchestrator_capabilities` catalog. Resolve every launch from untracked local sources and pass `modelSelection` verbatim:

```bash
node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk> --json
node scripts/agent/overwatch.mjs models --repo . --all --redact --json
node scripts/agent/overwatch.mjs models --repo . --verify --tier bulk --actual <instanceId>/<model>
```

Precedence: `<repo>/.agent-harness.local.json` -> `~/.config/agent-overwatch/local.json` -> `~/.t3/userdata/settings.json`. Missing tiers fail closed with `MODEL_TIER_UNRESOLVED`; drift fails with `MODEL_TIER_MISMATCH`; `.agent-harness.local.json` must stay gitignored/untracked (`LOCAL_CONFIG_TRACKED` under `doctor --strict`) and excluded from Drive mirrors. Never disable OpenCode providers to "fix" routing.

## Global T3 Role Skills & Per-Project Skills

`agent-overwatch skills sync` previews the opt-in sync of five lean global T3 role skills to `~/.agents/skills/`; `--apply` writes real files (no symlinks) and records hashes in `.overwatch-skills-manifest.json`:

| Skill | Use when |
| --- | --- |
| `overwatch-orchestrator` | Coordinating, pointer dispatch, queue drain, rotation |
| `overwatch-worker` | Isolated worktree slice with evidence, tests, perf proof, atomic commit |
| `overwatch-verifier` | Read-only `edit: deny` adversarial verification |
| `overwatch-cron-sweep` | Dedicated 20-minute T3 Cron Supervisor sweep |
| `overwatch-drive-ship` | Drive closeout, receipts, snapshots, error triage |

Per-project skills live only in `<repo>/.agents/skills/` (`repo-guardrails` plus optional `repo-ui-audit` installed by `init`/`adopt`/`upgrade`). Templates stay `<= 100` lines and point to skills with an annotated 1-hop table instead of duplicating rules.

## 8 Lean Prompts & Supervisor Workflows

[`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) is the primary Web supervision path; its `references/` cover hourly wakeup, supervision checks, deep audits, research/planning, unattended wakeups, and harness upgrades. For runtimes without skill loading, use the 8 lean copy-paste prompts in [`orchestrator/workflows/web-supervisor-prompts.md`](orchestrator/workflows/web-supervisor-prompts.md) and the guide [`docs/how-to/web-supervisor-prompts.md`](docs/how-to/web-supervisor-prompts.md). Generate prompts with `overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>`; `web-handoff` pairs with [`web-session-handoff`](orchestrator/skills/web-session-handoff/SKILL.md) and [`web-session-handoff.md`](orchestrator/workflows/web-session-handoff.md). Upgrading older projects? Use [`docs/how-to/upgrade-prompts.md`](docs/how-to/upgrade-prompts.md).

v1.3.9 adds unified T3 MCP/skills, `models` tiers, 5 global role skills, anti-smell guards, and living-doc archiving plus the P15 Option A 8-prompt Web AI supervisor pack. Releases: [v1.3.9](docs/releases/v1.3.9.md), [v1.3.8](docs/releases/v1.3.8.md), [v1.3.7](docs/releases/v1.3.7.md), [v1.3.6](docs/releases/v1.3.6.md), [v1.3.5](docs/releases/v1.3.5.md), [v1.3.4](docs/releases/v1.3.4.md); all: [docs/README.md](docs/README.md).

## Safety, Governance & Invariants

- **Dedicated T3 Cron Supervisor:** schedules run on their own thread at 20 minutes (`everyMs: 1200000`), rediscover the live orchestrator via `t3_thread_list`, and never use `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator.
- **Rotation & recovery:** rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`; write a `<= 40`-line `_handoff/HANDOFF.md`; drain `STALE_QUEUE_CALLBACKS` before `settle`; steer active timer-loop threads with explicit `mode: "steer"`; follow the 11-scenario recovery playbooks.
- **Verification & lane control:** Split-by-Audit-Type verifier routing keeps mechanical per-slice checks on the `bulk tier` (escalating Round-2+ bugs to the `high-reasoning tier`), while all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits run on an independent Read-Only high-reasoning tier auditor applying Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check. Every diff gates on `agent-harness` checks; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers block completion.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` and spend 1 clean retry before failing a `bulk tier` lane to the `high-reasoning tier`; never write unverified transient outages into `_handoff/HANDOFF.md`.
- **System-drive floor & privacy:** keep at least `25 GiB` free on the OS drive, redirect heavy caches to data-drive scratch, and never commit personal paths, hostnames, model slugs, private IDs, or secrets.

## Living Docs & Anti-Bloat

Keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, and the Drive `INDEX` a strict `<=1-page pointer map` (current identity, active topology, links only; no narrative logs). Route growing history into small docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/`. Deterministic guards use `audit.maxLivingDocBytes` and `audit.livingDocs` (advisory `WARN`, `FAIL` under `--strict`) to flag over-limit docs before they bloat startup context. See [Context Architecture & Skills](docs/explanation/context-architecture-and-skills.md) for the research behind slim templates, single-hop progressive-disclosure skills, and deterministic tier resolution.

## Install

```bash
git clone --branch v1.3.9 https://github.com/punal100/agent-overwatch.git
cd agent-overwatch && node bin/agent-overwatch.mjs --version

# Greenfield / brownfield / upgrade (preview first; --apply writes):
node harness/tools/overwatch.mjs init --repo /path/to/repo --cockpit t3 --dry-run
node harness/tools/overwatch.mjs adopt --repo /path/to/repo --cockpit t3 --apply
node harness/tools/overwatch.mjs upgrade --repo /path/to/repo --cockpit t3 --apply
node scripts/agent/overwatch.mjs verify --repo /path/to/repo
node scripts/agent/overwatch.mjs audit --repo /path/to/repo --stage all
```

## Documentation

Full index: [`docs/README.md`](docs/README.md).

- **Tutorial:** [Quickstart - Onboard a Repository](docs/tutorials/quickstart.md)
- **How-To:** [Unified T3 MCP & Skills](docs/how-to/unified-t3-mcp-and-skills.md) · [Use Lean Web AI Supervisor Prompts](docs/how-to/web-supervisor-prompts.md) · [Schedule Generic Web Supervision](docs/how-to/web-supervision-schedule.md) · [Dedicated T3 Cron Supervisor & Self-Rotation](docs/how-to/t3-self-rotation-and-cron.md) · [Drop-In Auto-Upgrade Prompts](docs/how-to/upgrade-prompts.md) · [Supervise from a Web AI](docs/how-to/supervise-from-web-ai.md) · [Rotate Sessions Safely](docs/how-to/rotate-sessions-safely.md) · [Run an Opt-In Swarm](docs/how-to/run-an-opt-in-swarm.md)
- **Reference:** [CLI Tools Index](docs/reference/cli-tools.md) · [Configuration](docs/reference/configuration.md)
- **Explanation:** [Why Dedicated Cron Threads & Rotation](docs/explanation/why-dedicated-cron-and-rotation.md) · [Context Engineering](docs/explanation/context-engineering.md) · [Context Architecture & Skills](docs/explanation/context-architecture-and-skills.md) · [Recovery Taxonomy](docs/explanation/recovery-taxonomy.md) · [Multi-Stage Audits & Invariants](docs/explanation/multi-stage-audit-and-invariants.md)
- **Example sets:** [Choose Your Cockpit](examples/README.md) · [Theo T3 Code Recommended](examples/theo-t3-recommended/README.md)

## Tests

```bash
npm test
npm run audit:docs
node harness/tools/overwatch.mjs audit --repo .
node harness/tools/overwatch.mjs verify --repo .
npm run pack:check
node scripts/verify-release.mjs --tag v1.3.9
```

Released under the [MIT License](LICENSE).
