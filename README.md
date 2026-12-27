<h1 align="center">Agent Overwatch</h1>

<p align="center">
  <strong>v1.5.1 GSD Companion Edition: ultra-lean <code>@opengsd/gsd-core</code> Web companion kit plus two-plane context engineering, verification, and autonomous supervision.</strong>
</p>

<p align="center">
  <a href="https://github.com/punal100/agent-overwatch/releases/tag/v1.5.1"><img alt="Release v1.5.1" src="https://img.shields.io/github/v/release/punal100/agent-overwatch?label=release"></a>
  <img alt="Node 20+ zero dependencies" src="https://img.shields.io/badge/node-%3E%3D20.0.0%20%7C%20deps-0-brightgreen">
</p>

## GSD Companion Kit (`v1.5.1` Primary)

[`gsd-companion/`](gsd-companion/README.md) is the active, zero-boilerplate companion kit for global `@opengsd/gsd-core` across OpenCode and Antigravity inside T3 Code:

- **Link-mode template ([`gsd-companion/templates/AGENTS.md`](gsd-companion/templates/AGENTS.md)):** `<= 60` lines with `<!-- GSD:* -->` link markers plus Layer-1 research, Thin-Coordinator, atomic Git, `W019`, `< 4,000`-char T3 `/goal`, and interrupt/force-send unstick rules.
- **3 standalone Web skills ([`gsd-companion/web-skills/`](gsd-companion/web-skills/README.md)):** `gsd-t3-cockpit`, `drive-research-sync`, `visual-ui-audit`, plus Gemini Saved Info rules (`INSTRUCTIONS-FOR-GEMINI.md`).
- **22 two-surface short-ID prompts ([`gsd-companion/prompts/INDEX.md`](gsd-companion/prompts/INDEX.md)):** 15 Gemini Web prompts ([`ALL-WEB-PROMPTS.md`](gsd-companion/prompts/ALL-WEB-PROMPTS.md), incl. `thread-cleanup`, `experiment-launch`, `workstream-split`, `gsd-upgrade`) and 7 column-0 T3 `/goal` prompts ([`ALL-T3-GOALS.md`](gsd-companion/prompts/ALL-T3-GOALS.md), incl. `goal-research-exp`, `goal-workstream-split`), all `<= 3,500` chars (`<= 3,600`-char cap).
- **Playbook, schema & auditor:** [`gsd-companion/DO-AND-DONT.md`](gsd-companion/DO-AND-DONT.md) (positive-framed what-to-do/what-not-to-do reference), [`gsd-companion/docs/gdrive-project-schema.md`](gsd-companion/docs/gdrive-project-schema.md), and `node gsd-companion/scripts/build-and-check.mjs` (zero-dep compiler/22-check auditor). Evergreen research: [`docs/research/README.md`](docs/research/README.md).

## Quickstart

| Task | Copy-paste command |
| --- | --- |
| Build & audit GSD companion kit | `node gsd-companion/scripts/build-and-check.mjs` |
| Start a new repo (two-plane CLI) | `agent-overwatch init --repo . --cockpit t3` |
| Check health & rules | `agent-overwatch verify --repo .` |
| Coordinate T3 sessions | `node scripts/agent/overwatch.mjs wakeup --repo . --json` |
| Resolve a model tier | `node scripts/agent/overwatch.mjs models --repo . --tier orchestrator --json` |
| Sync canonical T3 skills | `agent-overwatch skills sync --apply` |
| Prepare a release | `node scripts/verify-release.mjs --allow-untagged` |

Use `agent-overwatch` on PATH or `node bin/agent-overwatch.mjs`; `--help` lists options. Preview `adopt --repo . --cockpit t3` (`--apply` writes); `--no-color`/`NO_COLOR` disable ANSI; `--json` outputs JSON.

## Why & Architecture

Long coding-agent sessions fail from context rot, self-grading bias, and polling waste. `gsd-companion/` plus the two-plane architecture solve all three:

- **GSD companion ([`gsd-companion/`](gsd-companion/README.md)):** link-mode `AGENTS.md`, 3 standalone Web skills, 22 two-surface prompts (`<= 3,500` chars / `<= 3,600` cap, parallel `/gsd-workstreams`, `workstream-split`/`goal-workstream-split`, `gsd-upgrade`, `thread-cleanup`, `experiment-launch`/`goal-research-exp`), single-flight `rclone` Drive schema, and interrupt/force-send unstick for busy `t3_queue` sessions.
- **Orchestrator plane ([`orchestrator/`](orchestrator/README.md)):** progressive-disclosure `SKILL.md` + `references/` ([`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md); 20 lean `@skill` prompts + cards). **2-tool** Remote MCP (`run_command`, `write_file`; `read_image` disabled/unreliable) removes job quartet, `read_image`, `read_file`, `notify_user`, `git_*`, GUI/browser/Obsidian (`~95%` less schema). Single-flight `rclone` (`--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8`) avoids `403 userRateLimitExceeded`.
- **Harness plane ([`harness/`](harness/README.md)):** **18** zero-dep `.mjs` tools (16 T3 core), Thin-Coordinator subagents (2-4 scouts, 1 single-writer per worktree, `edit: deny` verifier), five global T3 role skills, managed templates + `.agents/skills/`, and adapters.
- **Examples ([`examples/`](examples/README.md)):** [`theo-t3-recommended/`](examples/theo-t3-recommended/README.md), `single-harness-non-t3/`, `combined-harness-non-t3/`.

| Path | Role |
| --- | --- |
| [`gsd-companion/`](gsd-companion/README.md) | Ultra-lean `@opengsd/gsd-core` companion kit (`templates/`, `web-skills/`, `prompts/`, `docs/`, `scripts/build-and-check.mjs`) |
| [`bin/agent-overwatch.mjs`](bin/agent-overwatch.mjs) | CLI (`init`, `adopt`, `upgrade`, `verify`, `audit`, `doctor`, `prompt`, `session-record`, `models`, `skills`, `archive`, `version`) |
| [`installer/`](installer/install.mjs) | T3-first adoption: managed `AGENTS.md` blocks, SHA-256 manifests, Git guards, symlink refusal, `--force` backups |
| [`orchestrator/`](orchestrator/README.md) | 7 skills (`supervisor-workflows`, `web-session-handoff`, `t3-code-agent`, `pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`), workflows (`web-custom-instructions.md`, `web-session-handoff.md`), 20-prompt `@skill` catalog, 11-scenario recovery |
| [`harness/tools/`](harness/README.md) | 18 zero-dep `.mjs` CLI helpers (16 T3 core tools under `<repo>/scripts/agent/`) |
| [`harness/agents/`](harness/README.md) | Canonical `explorer`, `implementer`, read-only `verifier` (`edit: deny`) specs |
| [`harness/adapters/`](harness/README.md) | Optional adapters (`opencode`, `antigravity`, `claude-code`, `kilo`, `generic`) |
| [`harness/skills/`](harness/README.md) | Five global T3 role skills synced opt-in via `skills sync --apply` |
| [`harness/templates/`](harness/README.md) | Managed `AGENTS.md`/`AGENTS.t3.md`, `.agent-harness.example.json`, `HANDOFF`/`PROMPT` templates, `.agents/skills/` scaffolds (`repo-guardrails`, `repo-ui-audit`) |
| [`scripts/verify-release.mjs`](scripts/verify-release.mjs) | SemVer, `CHANGELOG.md`, release-notes, and 100% CLI/config doc coverage gate |
| [`docs/`](docs/README.md) | Diataxis docs, [`releases/`](docs/releases/v1.5.1.md), and evergreen [`research/`](docs/research/README.md) |

## Unified T3-First MCP & Canonical Skill Roots

Configure shared MCP servers once in T3 Code (`mcpGatewayEnabled: true`), disable duplicate MCPs/plugins in OpenCode and Antigravity, keep project skills in `<repo>/.agents/skills/` and global skills in `~/.agents/skills/` (one pointer in `~/.gemini/config/skills.json`), set OpenCode `permission.skill` rules, and clear `~/.t3/caches/{opencode,antigravity}.json`. Shared MCP: `${ENV_VAR}`, `antigravity-acp`, `t3_mcp_servers_read`; APIs via Context7. **Never disable OpenCode model providers.** Guide: [Unified T3-First MCP & Canonical Skill-Root Setup](docs/how-to/unified-t3-mcp-and-skills.md).

## Deterministic Model-Tier Resolver

Resolve launches from untracked local config instead of guessing from `orchestrator_capabilities`; pass `modelSelection` verbatim:

```bash
node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|cron|verifier-high|verifier-bulk> --json
node scripts/agent/overwatch.mjs models --repo . --all --redact --json
node scripts/agent/overwatch.mjs models --repo . --verify --tier bulk --actual <instanceId>/<model>
```

Precedence: `<repo>/.agent-harness.local.json` -> `~/.config/agent-overwatch/local.json` -> `~/.t3/userdata/settings.json`. Missing tiers fail closed (`MODEL_TIER_UNRESOLVED`); drift fails (`MODEL_TIER_MISMATCH`); `.agent-harness.local.json` stays gitignored (`LOCAL_CONFIG_TRACKED`).

## Global T3 Role Skills & Per-Project Skills

`agent-overwatch skills sync --apply` copies five global T3 role skills to `~/.agents/skills/` with `.overwatch-skills-manifest.json`:

| Skill | Use when |
| --- | --- |
| `overwatch-orchestrator` | Coordinating, pointer dispatch, queue drain, rotation |
| `overwatch-worker` | Isolated worktree slice with evidence, tests, atomic commit |
| `overwatch-verifier` | Read-only `edit: deny` adversarial verification |
| `overwatch-cron-sweep` | Always-ON 15m Single T3-Side Supervisor sweep |
| `overwatch-drive-ship` | Drive closeout, receipts, snapshots, error triage |

Per-project skills live in `<repo>/.agents/skills/` (`repo-guardrails`, optional `repo-ui-audit`); templates stay `<= 80` lines / `<= 4096` bytes.

## Lean @skill Prompts & Supervisor Workflows

Legacy Web supervision uses [`supervisor-workflows`](orchestrator/skills/supervisor-workflows/SKILL.md) with the 20-prompt lean `@skill` catalog (4-part formula + fallback cards < 1,800 chars) in [`orchestrator/workflows/web-supervisor-prompts.md`](orchestrator/workflows/web-supervisor-prompts.md), [`docs/how-to/web-supervisor-prompts.md`](docs/how-to/web-supervisor-prompts.md), and [`docs/how-to/operator-prompting-guide.md`](docs/how-to/operator-prompting-guide.md). Generate prompts via `overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>` (`web-handoff` uses [`web-session-handoff`](orchestrator/skills/web-session-handoff/SKILL.md)); upgrades: [`docs/how-to/upgrade-prompts.md`](docs/how-to/upgrade-prompts.md).

v1.5.1 expands `gsd-companion/` (`DO-AND-DONT.md`, `22` prompts incl. `workstream-split`/`goal-workstream-split`/`gsd-upgrade`, multi-part `operator-words*.md` Drive sync, `<= 3,500`-char prompts, interrupt/force-send unstick) + [`maintainer-coding-standard.md`](docs/reference/maintainer-coding-standard.md) alongside v1.4.0 Lean Fast-Ship, `swarmRequireVerifier: false`, `fresh-artifact`, Always-ON 15m Single T3-Side Supervisor, tool-agnostic Web skills, native `/goal`, de-hardcoded defaults, P29 column-0 `/goal`, and P30 2-tool Remote MCP. Releases: [v1.5.1](docs/releases/v1.5.1.md), [v1.5.0](docs/releases/v1.5.0.md), [v1.4.0](docs/releases/v1.4.0.md), [v1.3.11](docs/releases/v1.3.11.md), [v1.3.10](docs/releases/v1.3.10.md), [v1.3.9](docs/releases/v1.3.9.md), [v1.3.8](docs/releases/v1.3.8.md), [v1.3.7](docs/releases/v1.3.7.md), [v1.3.6](docs/releases/v1.3.6.md), [v1.3.5](docs/releases/v1.3.5.md), [v1.3.4](docs/releases/v1.3.4.md); all: [docs/README.md](docs/README.md).

## Safety, Governance & Invariants

- **Always-ON 15m Single T3-Side Supervisor:** root-bound `projectId`-pinned thread, `/goal` wakeup, `everyMs: 900000`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only (never Main Orchestrator), `ALL_MILESTONES_VERIFIED_IDLE`; see `init-t3-supervisor`.
- **2-tool Remote MCP & 530 recovery:** `run_command`, `write_file` (`read_image` disabled). Local T3 agents inspect visuals locally and archive bundles + `summary.md` to Drive `results/`; Web AI names exact image paths for operator paste. HTTP 530 (Error 1033): wait 30-60s, retry once, restart only `cloudflared` if local T3 is healthy. Spawned sessions start column-0 `/goal ` (`delegate_task` omit `role` or `general`; missing = `VIOLATION`).
- **Rotation & unstick:** rotate at `>= 150` min / `>= 800` items / `>= 30` runs / `~200K` tokens / `SESSION_COMPACTED`; drain `STALE_QUEUE_CALLBACKS` before `settle`; interrupt/force-send or launch a fresh file-disjoint T3 session instead of stacking passive `t3_queue` steers; keep dispatched `/goal` `< 4,000` chars.
- **Verification & hysteresis:** Lean Fast-Ship inner loop `<5s` (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`); heavy scans milestone/release only. `swarmRequireVerifier: false` skips per-branch verifiers on `<=5 files`/doc-only/R2+ fixups; task-first L3 (`edit: deny`) blocks only real bugs, failing tests, silent CPU fallback, unwired code, leaks, merge conflicts. `fresh-artifact` checks tracked-source mtime <= binary mtime + input tree hash + artifact SHA-256. Provider-Blip Hysteresis: `orchestrator_capabilities` + 1 retry before `bulk tier` -> `high-reasoning tier`.
- **Living docs & privacy:** keep `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, and raw `.md` Drive `INDEX.md` `<=1-page pointer map` (no narrative logs; route history to `docs/releases/`, `docs/decisions/`, `research/<topic>/`, `results/YYYY-MM-DD-<label>/`; `audit.maxLivingDocBytes`, `audit.livingDocs`); keep `>= 25 GiB` free on OS drive; zero personal paths, hostnames, model slugs, IDs, or secrets.

## Install

```bash
git clone --branch v1.5.1 https://github.com/punal100/agent-overwatch.git
cd agent-overwatch && node bin/agent-overwatch.mjs --version

# Verify the v1.5.1 GSD companion kit:
node gsd-companion/scripts/build-and-check.mjs

# Two-plane CLI onboarding (preview first; --apply writes):
node harness/tools/overwatch.mjs init --repo /path/to/repo --cockpit t3 --dry-run
node harness/tools/overwatch.mjs adopt --repo /path/to/repo --cockpit t3 --apply
node harness/tools/overwatch.mjs upgrade --repo /path/to/repo --cockpit t3 --apply
```

## Documentation

Full index: [`docs/README.md`](docs/README.md).

- **GSD Companion:** [GSD Companion Kit](gsd-companion/README.md) | [What to Do & Not to Do](gsd-companion/DO-AND-DONT.md) | [Prompt Index](gsd-companion/prompts/INDEX.md) | [Drive Project Schema](gsd-companion/docs/gdrive-project-schema.md)
- **Tutorial:** [Quickstart - Onboard a Repository](docs/tutorials/quickstart.md)
- **How-To:** [T3 MCP & Skills](docs/how-to/unified-t3-mcp-and-skills.md) | [Operator Prompting Guide](docs/how-to/operator-prompting-guide.md) | [Web Supervisor Prompts](docs/how-to/web-supervisor-prompts.md) | [Web Supervision Schedule](docs/how-to/web-supervision-schedule.md) | [Always-ON T3 Supervisor & Rotation](docs/how-to/t3-self-rotation-and-cron.md) | [Auto-Upgrade Prompts](docs/how-to/upgrade-prompts.md) | [Supervise from a Web AI](docs/how-to/supervise-from-web-ai.md) | [Rotate Sessions Safely](docs/how-to/rotate-sessions-safely.md) | [Opt-In Swarm](docs/how-to/run-an-opt-in-swarm.md)
- **Reference:** [Maintainer Coding Standard](docs/reference/maintainer-coding-standard.md) | [CLI Tools Index](docs/reference/cli-tools.md) | [Configuration](docs/reference/configuration.md)
- **Explanation:** [Why Dedicated Supervisor Threads & Rotation](docs/explanation/why-dedicated-cron-and-rotation.md) | [Context Engineering](docs/explanation/context-engineering.md) | [Context Architecture & Skills](docs/explanation/context-architecture-and-skills.md) | [Recovery Taxonomy](docs/explanation/recovery-taxonomy.md) | [Multi-Stage Audits & Invariants](docs/explanation/multi-stage-audit-and-invariants.md)
- **Example sets:** [Choose Your Cockpit](examples/README.md) | [Theo T3 Code Recommended](examples/theo-t3-recommended/README.md)

## Tests

```bash
node gsd-companion/scripts/build-and-check.mjs
npm test
npm run audit:docs
npm run pack:check
node scripts/verify-release.mjs --tag v1.5.1 --allow-untagged
```

Released under the [MIT License](LICENSE).
