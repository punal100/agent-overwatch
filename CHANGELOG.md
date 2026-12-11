# Changelog

All notable changes to **Agent Overwatch** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-11

Full release notes: [`docs/releases/v1.0.1.md`](docs/releases/v1.0.1.md)

### Added

- **Remote MCP & Windows UTF-8 operational hygiene (`orchestrator/skills/pc-dev-workspace/SKILL.md`, `docs/how-to/supervise-from-web-ai.md`):** Codified workspace-scoped `allowedDirectories` + `fileWriteLineLimit: 1000` setup for zero-prompt `readOnlyHint: true` file inspection, `< 2.5s` consolidated checks and negative-offset `read_process_output` tail polling under the `3000ms` synchronous timeout cap, Windows PowerShell `$PROFILE` UTF-8 + `PYTHONUTF8=1` console/pipe initialization, disk-first context recovery over `4 KiB`-truncated tool history, PowerShell/`winreg` alternatives to blocklisted Windows diagnostic binaries, and stable version-managed CLI resolution.

## [1.0.0] - 2026-12-11

Full release notes: [`docs/releases/v1.0.0.md`](docs/releases/v1.0.0.md)

### Added

- **Two-plane architecture (`orchestrator/` and `harness/`):** Dedicated separation between external Web AI supervision (`orchestrator/skills/`, `orchestrator/workflows/`) and locally installed coding harnesses (`harness/tools/`, `harness/agents/`, `harness/adapters/`, `harness/templates/`).
- **Web AI Orchestrator skills & workflows:** Portable `SKILL.md` manuals for `pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, and `project-drive-sync`, paired with a self-chaining ~5-minute wakeup template (`scheduled-wakeup.md`) and 5-scenario failure/drift recovery playbooks (`recovery-playbooks.md`).
- **Six zero-dependency, harness-agnostic Node `.mjs` CLI tools (`harness/tools/`):**
  - `inbox-watchdog.mjs` — Single-instance PID+heartbeat-locked reactive `_handoff/inbox/` watcher (`--check`, `--wait`, `--stage`, `--write-handoff`) with `0` idle LLM token burn and atomic `.tmp`-to-`PROMPT.md` staging.
  - `query-reqs.mjs` — Five-tier ranked specification search prioritizing Rank-1 verbatim `operator-words.md` directives ahead of requirement tables, reference specs, `GOAL`/`TODO`/`HANDOFF`, and `AGENTS.md`.
  - `code-outline.mjs` — Bounded `start..end` symbol outliner for TypeScript/JavaScript, CSS, C/C++/CUDA, Go, Rust, Python, and CMake, plus `--tokens-check` CSS design-token auditing.
  - `record-prompt.mjs` — Numbered `/goal` provenance (`GP-NN`) and verbatim operator prompt (`P-NN`) recorder with dynamic identity/path redaction, nested-fence escaping, and `< 15 KB` auto-archiving.
  - `audit-guard.mjs` — Pre-commit discipline guard validating `< 15 KB` `operator-words.md`, GFM and HTML links/anchors, machine-local path/identity leaks, UTF-8 / HTML-`alt` / ASCII-pipe `?` encoding corruption, diff artifact rules, and optional CMake gates.
  - `harness-config.mjs` — Portable `.agent-harness.json` loader, symlink/case-safe `isMainModule`, and runtime OS/git identity detector.
- **Cross-harness CLI installer & diagnostics (`agent-overwatch`):** `init`, `doctor`, and `version` (`--version` / `-v`) commands supporting `opencode`, `antigravity`, `claude-code`, `kilo`, `codex`, `generic`, and `all` with timestamped `.temp/agent-overwatch-backups/` protection on `--force`.
- **Thin-Coordinator subagent roles & runtime adapters:** Canonical `explorer` (`2–4` parallel read-only scouts), `implementer` (single-writer slice executor), and `verifier` (`edit: deny` adversarial auditor) specs projected across OpenCode, Claude Code, Kilo, Antigravity, and generic harnesses.
- **Four-quadrant documentation & automated release verification:** Tutorials, how-to guides, reference tables, explanation essays, `scripts/verify-release.mjs` (`100%` CLI/config documentation coverage + SemVer/tag parity), and Linux/Windows Node `20`/`22`/`24` CI + tag-driven GitHub Release workflows.

### Security

- Enforced zero runtime npm dependencies, symlink-overwrite refusal in `install.mjs` and `inbox-watchdog.mjs`, strict `_handoff/inbox/` slug path-containment validation, atomic lockfile updates, and Terms-of-Service-compliant session rotation (`SECURITY.md`).

[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/punal100/agent-overwatch/releases/tag/v1.0.1
[1.0.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.0.0
