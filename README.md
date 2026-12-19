<h1 align="center">Agent Overwatch</h1>

<p align="center">
  <strong>Safe onboarding, verification, multi-stage audits, and autonomous supervision for Web AI orchestrators and PC coding harnesses.</strong>
</p>

<p align="center">
  <a href="https://github.com/punal100/agent-overwatch/releases/tag/v1.4.0"><img alt="Release v1.4.0" src="https://img.shields.io/github/v/release/punal100/agent-overwatch?label=release"></a>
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

Long coding-agent sessions fail predictably: context rot before window limits, self-grading bias when one session writes and reviews its own work, and polling token waste versus pickup lag. Two-plane context engineering and deterministic tooling address all three.

- **Orchestrator plane ([`orchestrator/`](orchestrator/README.md)):** progressive-disclosure `SKILL.md` bundles + `references/` ([`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) primary; 20 lean `@skill` prompts + cards). **2-tool** Remote MCP profile (`run_command`, `write_file`; `read_image` disabled/unreliable) removes job quartet, `read_image`, `read_file`, `notify_user`, `git_*`, GUI/browser/Obsidian (about `95%` less schema bloat). Single-flight `rclone` rules (when project uses Drive/rclone: `--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8`) avoid `403 userRateLimitExceeded`.
- **Harness plane ([`harness/`](harness/README.md)):** **18** zero-dependency, 100% harness-agnostic Node `.mjs` CLI tools (16 T3 core tools by default under `cockpit: "t3"`), Thin-Coordinator subagents, five canonical global T3 role skills, managed `_handoff/`/`AGENTS.md` templates with `.agents/skills/` scaffolds, optional adapters for OpenCode, Antigravity, Claude Code, and Kilo, and a generic CLI projection for Codex CLI, Cursor, Windsurf, Kimi CLI.
- **Examples ([`examples/`](examples/README.md)):** [`theo-t3-recommended/`](examples/theo-t3-recommended/README.md) for pure T3 Code, plus `single-harness-non-t3/` and `combined-harness-non-t3/`.

## Two-Plane Architecture

```text
ORCHESTRATOR PLANE (orchestrator/ - Web AI + Remote MCP bridge)
supervisor-workflows skill + 20-prompt @skill catalog + fallback cards | scheduled wakeups (1h Web; 15m T3 supervisor)
  atomic _handoff/ pointers + optional Drive sync when project uses Drive/rclone (rclone primary, gws fallback visuals) + 11-scenario recovery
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
| [`orchestrator/`](orchestrator/README.md) | Skills (`supervisor-workflows`, `web-session-handoff`, `t3-code-agent`, `pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`), workflows (`web-custom-instructions.md`, `web-session-handoff.md`), 20-prompt `@skill` catalog + fallback cards, 11-scenario recovery playbooks |
| [`harness/tools/`](harness/README.md) | 18 zero-dependency harness-agnostic `.mjs` CLI helpers (16 T3 core tools installed by default into `<repo>/scripts/agent/`) |
| [`harness/agents/`](harness/README.md) | Canonical `explorer`, `implementer`, and read-only `verifier` (`edit: deny`) subagent specs |
| [`harness/adapters/`](harness/README.md) | Optional non-T3 adapters for `opencode`, `antigravity`, `claude-code`, `kilo`, and `generic` |
| [`harness/skills/`](harness/README.md) | Five canonical global T3 role skills synced opt-in to `~/.agents/skills/` via `agent-overwatch skills sync --apply` |
| [`harness/templates/`](harness/README.md) | Slim managed-block `AGENTS.md` & `AGENTS.t3.md`, `.agent-harness.example.json`, `agentScripts.test.mjs`, `HANDOFF.template.md`, `PROMPT.template.md`, `docs-scaffold/`, and `.agents/skills/` scaffolds (`repo-guardrails`, `repo-ui-audit`) |
| [`scripts/verify-release.mjs`](scripts/verify-release.mjs) | SemVer, `CHANGELOG.md`, release-notes, and 100% CLI/config documentation coverage gate |
| [`docs/`](docs/README.md) | Strict Diataxis four-quadrant documentation and [`releases/`](docs/releases/v1.4.0.md) |

## Unified T3-First MCP & Canonical Skill Roots

T3 Code is the default cockpit: configure shared MCP servers once (`mcpGatewayEnabled: true`), disable duplicate MCPs/plugins in OpenCode (`~/.config/opencode/opencode.json`) and Antigravity (`~/.gemini/config/config.json`, `mcp_config.json`), keep project skills only in `<repo>/.agents/skills/` and global skills in `~/.agents/skills/` (one absolute pointer in `~/.gemini/config/skills.json`), add OpenCode `permission.skill` deny + `permission.read`/`permission.external_directory` allow rules, and clear `~/.t3/caches/{opencode,antigravity}.json`. Verify T3-spawned OpenCode subagents inherit T3 MCPs + both skill roots. Setup: [Unified T3 MCP & Skills](docs/how-to/unified-t3-mcp-and-skills.md).


Shared MCP: `${ENV_VAR}`, `antigravity-acp`, `t3_mcp_servers_read`; APIs via Context7. **Never disable OpenCode model providers.** Skills/MCP config are recommendations; provider entries stay enabled. Full setup: [Unified T3-First MCP & Canonical Skill-Root Setup](docs/how-to/unified-t3-mcp-and-skills.md).

## Deterministic Model-Tier Resolver

Rotated orchestrators must not guess providers from the `orchestrator_capabilities` catalog. Resolve every launch from untracked local sources and pass `modelSelection` verbatim:

```bash
node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|cron|verifier-high|verifier-bulk> --json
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
| `overwatch-cron-sweep` | Always-ON 15m Single T3-Side Supervisor sweep |
| `overwatch-drive-ship` | Drive closeout, receipts, snapshots, error triage |

Per-project skills live only in `<repo>/.agents/skills/` (`repo-guardrails` plus optional `repo-ui-audit` installed by `init`/`adopt`/`upgrade`). Templates stay `<= 80` lines / `<= 4096` bytes and point to skills with an annotated 1-hop table instead of duplicating rules.

## Lean @skill Prompts & Supervisor Workflows

[`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) is the primary Web supervision path. Use the 20-prompt lean `@skill` catalog (4-part formula + fallback cards < 1,800 chars) in [`orchestrator/workflows/web-supervisor-prompts.md`](orchestrator/workflows/web-supervisor-prompts.md), [`docs/how-to/web-supervisor-prompts.md`](docs/how-to/web-supervisor-prompts.md), and [`docs/how-to/operator-prompting-guide.md`](docs/how-to/operator-prompting-guide.md). Generate with `overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>`; `web-handoff` uses [`web-session-handoff`](orchestrator/skills/web-session-handoff/SKILL.md); upgrades: [`docs/how-to/upgrade-prompts.md`](docs/how-to/upgrade-prompts.md).

v1.4.0 delivers Lean Fast-Ship, `swarmRequireVerifier: false`, content-anchored `fresh-artifact`, Always-ON 15m Single T3-Side Supervisor, tool-agnostic Web skills, native `/goal`, de-hardcoded defaults, P29 universal column-0 `/goal`, and P30 2-tool Remote MCP profile. Releases: [v1.4.0](docs/releases/v1.4.0.md), [v1.3.11](docs/releases/v1.3.11.md), [v1.3.10](docs/releases/v1.3.10.md), [v1.3.9](docs/releases/v1.3.9.md), [v1.3.8](docs/releases/v1.3.8.md), [v1.3.7](docs/releases/v1.3.7.md), [v1.3.6](docs/releases/v1.3.6.md), [v1.3.5](docs/releases/v1.3.5.md), [v1.3.4](docs/releases/v1.3.4.md); all: [docs/README.md](docs/README.md).

## Safety, Governance & Invariants

- **Always-ON 15m Single T3-Side Supervisor:** root-bound `projectId`-pinned thread, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `everyMs: 900000`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never Main Orchestrator, `ALL_MILESTONES_VERIFIED_IDLE`; see `init-t3-supervisor`.
- **2-tool Remote MCP profile & 530 recovery:** profile: `run_command`, `write_file`; `read_image` disabled/unreliable. Local T3/coding agents inspect full-resolution visuals locally and archive bundles + `summary.md` to Drive `results/`; Web AI MUST explicitly name and ask the operator which exact image filename(s)/Drive path(s) to paste into chat - never call `read_image` or base64-stream binaries over MCP stdout. After reboot/sleep HTTP 530 (Error 1033): wait 30-60s, retry once, restart only `cloudflared` if local T3 is healthy. Spawned sessions start column-0 `/goal ` (`delegate_task` omit `role` or `general`; violation = `VIOLATION`).
- **Rotation & recovery:** rotate at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or `SESSION_COMPACTED`; write a `<= 40`-line `_handoff/HANDOFF.md`; drain `STALE_QUEUE_CALLBACKS` before `settle`; steer active timer-loop threads with explicit `mode: "steer"`; follow the 11-scenario recovery playbooks.
- **Verification & lane control:** Lean Fast-Ship keeps inner loop `<5s` (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`) per commit; heavy scans milestone/release only. `swarmRequireVerifier: false` skips per-branch verifiers on `<=5 files`, doc/comment-only, conflict syncs, R2+ fixups; single task-first L3 audit (`edit: deny`) blocks only functional bugs, failing tests, silent CPU fallback, unwired code, privacy leaks, merge conflicts. `fresh-artifact` checks tracked-source mtime <= binary mtime, input tree/dirty hash, artifact SHA-256; `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` block completion.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` and spend 1 clean retry before failing a `bulk tier` lane to the `high-reasoning tier`; never write unverified transient outages into `_handoff/HANDOFF.md`.
- **System-drive floor & privacy:** keep at least `25 GiB` free on the OS drive, redirect heavy caches to data-drive scratch, and never commit personal paths, hostnames, model slugs, private IDs, or secrets.

## Living Docs & Anti-Bloat

Keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, and raw `.md` Drive `INDEX.md` (with mandatory `docs/`) `<=1-page pointer map` (no narrative logs), routing history to `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/`. `audit.maxLivingDocBytes` and `audit.livingDocs` (advisory `WARN`, `FAIL` under `--strict`) flag over-limit. See [Context Architecture & Skills](docs/explanation/context-architecture-and-skills.md).

## Install

```bash
git clone --branch v1.4.0 https://github.com/punal100/agent-overwatch.git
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
- **How-To:** [T3 MCP & Skills](docs/how-to/unified-t3-mcp-and-skills.md) | [Operator Prompting Guide](docs/how-to/operator-prompting-guide.md) | [Web Supervisor Prompts](docs/how-to/web-supervisor-prompts.md) | [Web Supervision Schedule](docs/how-to/web-supervision-schedule.md) | [Always-ON T3 Supervisor & Rotation](docs/how-to/t3-self-rotation-and-cron.md) | [Auto-Upgrade Prompts](docs/how-to/upgrade-prompts.md) | [Supervise from a Web AI](docs/how-to/supervise-from-web-ai.md) | [Rotate Sessions Safely](docs/how-to/rotate-sessions-safely.md) | [Opt-In Swarm](docs/how-to/run-an-opt-in-swarm.md)
- **Reference:** [CLI Tools Index](docs/reference/cli-tools.md) | [Configuration](docs/reference/configuration.md)
- **Explanation:** [Why Dedicated Supervisor Threads & Rotation](docs/explanation/why-dedicated-cron-and-rotation.md) | [Context Engineering](docs/explanation/context-engineering.md) | [Context Architecture & Skills](docs/explanation/context-architecture-and-skills.md) | [Recovery Taxonomy](docs/explanation/recovery-taxonomy.md) | [Multi-Stage Audits & Invariants](docs/explanation/multi-stage-audit-and-invariants.md)
- **Example sets:** [Choose Your Cockpit](examples/README.md) | [Theo T3 Code Recommended](examples/theo-t3-recommended/README.md)

## Tests

```bash
npm test
npm run audit:docs
node harness/tools/overwatch.mjs audit --repo .
node harness/tools/overwatch.mjs verify --repo .
npm run pack:check
node scripts/verify-release.mjs --tag v1.4.0
```

Released under the [MIT License](LICENSE).
