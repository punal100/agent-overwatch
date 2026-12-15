# Harness Plane (PC-Installed Coding Agents)

The `harness/` directory contains the **zero-dependency, 100% harness-agnostic Node `.mjs` CLI suite**, canonical Thin-Coordinator subagent role specs, versioned managed-block repository governance templates, and optional non-T3 runtime adapters. **T3 Code (`cockpit: "t3"`, `t3.mode: "mcp"`)** is the default cockpit; optional adapters remain available for **OpenCode**, **Antigravity**, **Claude Code**, **Codex CLI**, **Kilo**, **Cursor**, and generic CLI harnesses.

## Layout

| Subdirectory | Role |
| --- | --- |
| `tools/` | Seventeen pure-ESM Node `>= 20` CLI tools (15 T3 core tools copied into `<target-repo>/scripts/agent/` by default under `cockpit: "t3"`, tracked via `.agent-harness.manifest.json`) |
| `skills/` | Five canonical global T3 role skills (`overwatch-orchestrator`, `overwatch-worker`, `overwatch-verifier`, `overwatch-cron-sweep`, `overwatch-drive-ship`) synced opt-in to `~/.agents/skills/` via `agent-overwatch skills sync --apply` |
| `agents/` | Canonical subagent definitions: `explorer.md` (parallel scout), `implementer.md` (single-writer), and `verifier.md` (`edit: deny` adversarial verifier) |
| `adapters/` | Optional non-T3 runtime projections (`opencode/`, `antigravity/`, `claude-code/`, `kilo/`, `generic/`) |
| `templates/` | Managed-block `AGENTS.md` & `AGENTS.t3.md`, `.agent-harness.example.json`, `agentScripts.test.mjs`, `HANDOFF.template.md`, `PROMPT.template.md`, `docs-scaffold/`, and per-project `.agents/skills/` starter scaffolds in `project-skills/` |

