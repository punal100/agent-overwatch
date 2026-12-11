# Harness Plane (PC-Installed Coding Agents)

The `harness/` directory contains the **zero-dependency, 100% harness-agnostic Node `.mjs` CLI suite**, canonical Thin-Coordinator subagent role specs, repository governance templates, and runtime adapters for locally installed coding agents (**OpenCode**, **Antigravity**, **Claude Code**, **Codex CLI**, **Kilo**, **Cursor**, **Windsurf**, and **Kimi CLI**).

## Layout

| Subdirectory | Role |
| --- | --- |
| `tools/` | Six pure-ESM Node `>= 20` CLI tools copied into `<target-repo>/scripts/agent/` by `installer/install.mjs` |
| `agents/` | Canonical subagent definitions: `explorer.md` (parallel scout), `implementer.md` (single-writer), and `verifier.md` (`edit: deny` adversarial verifier) |
| `adapters/` | Runtime-specific projections (`opencode/`, `antigravity/`, `claude-code/`, `kilo/`, `generic/`) |
| `templates/` | Drop-in `AGENTS.md`, `.agent-harness.example.json`, `HANDOFF.template.md`, `PROMPT.template.md`, and `docs-scaffold/` |
