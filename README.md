<h1 align="center">Agent Overwatch</h1>

<p align="center">
  <strong>Two-plane context engineering, autonomous supervision, and anti-context-rot tooling for Web AI orchestrators and PC coding harnesses.</strong><br>
  Scheduled Web AI supervision (1-hour minimum recurring default on Gemini Web), Thin-Coordinator subagents, reactive inbox watchdogs, ranked spec lookups, and clean pre-compaction session rotation.
</p>

<p align="center">
  <a href="https://github.com/punal100/agent-overwatch/releases/tag/v1.1.8"><img alt="Release v1.1.8" src="https://img.shields.io/github/v/release/punal100/agent-overwatch?label=release"></a>
  <a href="https://github.com/punal100/agent-overwatch/actions/workflows/test.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/punal100/agent-overwatch/test.yml?branch=main&label=tests"></a>
  <a href="https://github.com/punal100/agent-overwatch/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Node 20+" src="https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen">
  <img alt="Zero Dependencies" src="https://img.shields.io/badge/dependencies-0-success">
  <a href="https://github.com/punal100/agent-overwatch/issues"><img alt="Issues" src="https://img.shields.io/github/issues/punal100/agent-overwatch"></a>
</p>

<p align="center">
  <a href="#why">Why</a> |
  <a href="#architecture">Architecture</a> |
  <a href="#install">Install</a> |
  <a href="#cli-toolkit">CLI Toolkit</a> |
  <a href="#safety-and-tos-model">Safety &amp; ToS</a> |
  <a href="#documentation">Docs</a> |
  <a href="#tests">Tests</a>
</p>

---

## Why

Long coding-agent sessions fail in three predictable ways:

- **Context rot well before window limits:** Reading hundreds of files and build logs in one main thread pollutes attention past `~200K` tokens. Silent auto-compaction then summarizes a summary, quietly dropping earlier requirements and repeating ruled-out dead ends.
- **Self-grading bias:** When the same session writes code, runs checks, and summarizes visual quality, partial wins and subtle UI/geometry regressions get reported as complete.
- **Polling token waste vs. pickup lag:** Fixed 15–20 minute in-session cron timers burn tokens while idle yet still stall incoming handoff tasks for up to 20 minutes.

**Agent Overwatch** separates autonomous software engineering into two purpose-built planes:

- **[`orchestrator/`](orchestrator/README.md) — Web AI Supervisor Plane:** Portable `SKILL.md` manuals and recovery workflows for Web-based AI assistants (**Gemini Web**, **Claude Web**, **ChatGPT Web**) connected to a workstation via self-hosted Remote MCP (`gemini-pc-agent` / `LocalPC`) and Cloud Storage (Google Drive). Ships an **ultra-minimal 3-tool Remote MCP profile** (`run_command`, `read_image`, `write_file`) with the job quartet, `read_file`, `notify_user`, `git_*`/GUI/browser/Obsidian/redundant OS tools disabled (~`95%` less tool-schema context bloat, zero `git_*` single-writer overlap); `run_command` carries batched checks, git/log reads, and every harness launch (auto-promoted into tracked background jobs with a `job_id` and log path), `read_image` covers local visual spot-checks, `write_file` avoids shell quoting hazards, and a 2-tool `run_command` + `read_image` variant is also viable. Adds a strict **0-1 call-per-turn budget** with zero-probe / no-polling discipline, initial + in-between verbatim operator-words capture, and harness-first offload. Also codifies the **OpenCode v2.5+ native `opencode api` control surface** - `/api/...` routes only, `/api/session/active` checked before dispatch to prevent colliding duplicate turns, `POST /api/session/<id>/interrupt` before any PID hunting, durable-inbox `POST /api/session` + `/prompt` dispatch so long runs never block the wrapper into a timeout, `/api/experimental/session/<id>/context/usage` for live `~200K` checks, and `/inbox`, `/permission`, `/form`, `/background` probes - plus a **single-flight `rclone` rule** (verify zero active processes, one sequential sync at a time, `--transfers 4 --checkers 8 --fast-list`) so Google Drive's ~`2-3` files/sec write cap never causes `403 userRateLimitExceeded` collisions. Dispatches external research verification, adversarial `git diff`/pixel audits, and heavy repository work to the local harness; the Web AI keeps scheduled supervision wakeups (defaulting to a recurring 1-hour minimum never-expiring schedule on Gemini Web), minimal read-only telemetry/steering, `1-2` image spot-checks, and 5-scenario recovery steering.
- **[`harness/`](harness/README.md) — Local PC Coding Harness Plane:** Six zero-dependency, **100% harness-agnostic Node `.mjs` CLI tools**, Thin-Coordinator subagent definitions, `_handoff/` governance templates, and native adapters for **OpenCode**, **Antigravity**, **Claude Code**, **Codex CLI**, **Kilo**, **Cursor**, and generic harnesses.

---

## Architecture

```text
+------------------------------------------------------------------------------+
| ORCHESTRATOR PLANE  (orchestrator/ - Gemini Web / Claude Web + Remote MCP)   |
|  * Scheduled wakeups (1h min recurring on Gemini Web; 1 consolidated check)  |
|  * External upstream doc research + adversarial git-diff & pixel verification|
|  * 5-scenario recovery steering & ToS-clean session lifecycle orchestration  |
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
|  * Proactive 1.5-3h / ~200K-token rotation via 35-line _handoff/HANDOFF.md   |
+------------------------------------------------------------------------------+
```

### Repository Structure

| Path | Role |
| --- | --- |
| [`bin/agent-overwatch.mjs`](bin/agent-overwatch.mjs) | CLI entrypoint (`init`, `doctor`, `version`, `--version`) |
| [`installer/`](installer/install.mjs) | Idempotent cross-harness installer with symlink refusal and backup protection on `--force` |
| [`orchestrator/skills/`](orchestrator/README.md) | Web AI skills (`pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`) |
| [`orchestrator/workflows/`](orchestrator/README.md) | Scheduled supervision wakeup template (with Gemini Web 1-hour recurring default) & 5-scenario recovery playbooks |
| [`harness/tools/`](harness/README.md) | Six zero-dependency harness-agnostic `.mjs` CLI helpers installed into `<repo>/scripts/agent/` |
| [`harness/agents/`](harness/README.md) | Canonical `explorer`, `implementer`, and read-only `verifier` (`edit: deny`) subagent specs |
| [`harness/adapters/`](harness/README.md) | Runtime projections for `opencode`, `antigravity`, `claude-code`, `kilo`, and `generic` |
| [`harness/templates/`](harness/README.md) | Lean `AGENTS.md`, `.agent-harness.example.json`, `HANDOFF.template.md`, `PROMPT.template.md`, and `docs-scaffold/` |
| [`scripts/verify-release.mjs`](scripts/verify-release.mjs) | SemVer, `CHANGELOG.md`, release-notes, and `100%` CLI/config documentation coverage gate |
| [`docs/`](docs/README.md) | Four-quadrant documentation (`tutorials/`, `how-to/`, `reference/`, `explanation/`) and [`releases/`](docs/releases/v1.1.8.md) |

---

## Install

Clone a tagged release (or `main`) and scaffold any target repository:

```bash
git clone --branch v1.1.8 https://github.com/punal100/agent-overwatch.git
cd agent-overwatch

# Check installed version:
node bin/agent-overwatch.mjs --version

# Install harness-agnostic scripts/agent/*.mjs, _handoff/, and a runtime adapter:
node bin/agent-overwatch.mjs init --target /path/to/repo --harness opencode --with-docs
node bin/agent-overwatch.mjs init --target /path/to/repo --harness antigravity --with-docs
node bin/agent-overwatch.mjs init --target /path/to/repo --harness claude-code --with-docs
node bin/agent-overwatch.mjs init --target /path/to/repo --harness kilo --with-docs
node bin/agent-overwatch.mjs init --target /path/to/repo --harness generic --with-docs

# Verify an installed repository's Overwatch setup and health:
node bin/agent-overwatch.mjs doctor --target /path/to/repo
```

For the Web AI side, import the skills under [`orchestrator/skills/`](orchestrator/README.md) into your Web AI assistant's Skills Manager and follow [`docs/how-to/supervise-from-web-ai.md`](docs/how-to/supervise-from-web-ai.md).

---

## CLI Toolkit

Every script under [`harness/tools/`](harness/README.md) runs on Node.js `>= 20` with **zero external packages** and works identically inside any coding harness:

| Script | Purpose |
| --- | --- |
| `inbox-watchdog.mjs` | Single-instance PID+heartbeat-locked reactive `_handoff/inbox/` & health watcher with `30s` settle queue (`--min-age-sec`), `_handoff/inbox/_staging/` workspace (`--draft`, `--send`, `--recall`), `--stage`, `--check`, `--wait`, and `--write-handoff` |
| `query-reqs.mjs` | Ranked spec lookup: Rank 1 `operator-words.md` → Rank 2 requirement rows → Rank 3 specs → Rank 4 `GOAL`/`TODO`/`HANDOFF` → Rank 5 `AGENTS.md` |
| `code-outline.mjs` | Bounded symbol & `start..end` line-range outliner for TS/JS, CSS, C/C++/CUDA, Go, Rust, Python, and CMake, plus `--tokens-check` |
| `record-prompt.mjs` | Numbered `/goal` provenance (`GP-NN`) and verbatim operator prompt (`P-NN`) recorder with dynamic identity redaction and `< 15 KB` auto-archiving |
| `audit-guard.mjs` | Pre-commit discipline guard checking `< 15 KB` `operator-words.md`, GFM & HTML links/anchors, dynamic path/identity leaks, UTF-8 encoding corruption, and diff hygiene |
| `harness-config.mjs` | Symlink/case-safe `isMainModule`, `.agent-harness.json` loader, and runtime git/OS identity detector |

---

## Safety and ToS Model

- **Zero credential scraping or unauthorized API proxying:** Supervisors never read `auth.json`, OAuth stores, or `ANTIGRAVITY_CSRF_TOKEN` (see [`SECURITY.md`](SECURITY.md)).
- **Harness-native session rotation:**
  - **OpenCode Desktop (v2):** Rotates directly via `opencode-cli run --title ...` against OpenCode's official local shared service (`opencode service status`).
  - **Antigravity Desktop:** External supervision inspects SQLite strictly read-only (`?mode=ro`); **only the active Antigravity session itself** invokes its official built-in `conversations` skill (`ConversationService/CreateConversation`) from its own shell using `.agents/antigravity-self-rotate.ps1` / `.sh`.
- **System-drive floor:** Heavy build/test/temp caches redirect to `.cache/` on the project data drive, enforcing a `>= 25 GiB` system-drive floor without unapproved file deletions.

---

## Documentation

Full documentation lives in [`docs/README.md`](docs/README.md):

- **Releases:** [Agent Overwatch v1.1.8 Release Notes](docs/releases/v1.1.8.md) · [Changelog](CHANGELOG.md)
- **Tutorials:** [Quickstart — Onboard a Repository](docs/tutorials/quickstart.md)
- **How-To Guides:** [Supervise from a Web AI](docs/how-to/supervise-from-web-ai.md) · [Rotate Sessions Safely](docs/how-to/rotate-sessions-safely.md)
- **Reference:** [CLI Tools Reference](docs/reference/cli-tools.md) · [Configuration (`.agent-harness.json`)](docs/reference/configuration.md)
- **Explanation:** [Context Engineering & Subagent Isolation](docs/explanation/context-engineering.md) · [5-Scenario Recovery Taxonomy](docs/explanation/recovery-taxonomy.md)

---

## Tests

```bash
npm test
npm run audit:docs
npm run release:check
npm run pack:check
```

Released under the [MIT License](LICENSE).
