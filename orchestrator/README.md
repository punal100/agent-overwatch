# Orchestrator Plane (Web-Based AI Supervisors)

The `orchestrator/` directory equips a **Web-based AI assistant** (such as **Gemini Web**, **Claude Web**, or **ChatGPT Web** connected via a Remote MCP bridge like **Desktop Commander** and Cloud Storage like **Google Drive**) to act as external researcher, ~5-minute wakeup supervisor, adversarial diff/pixel cross-checker, and session steerer.

## Contents

| Path | Purpose |
| --- | --- |
| [`skills/pc-dev-workspace/SKILL.md`](skills/pc-dev-workspace/SKILL.md) | Base operating manual: Remote MCP `custom_mcp__*` discovery, Chat vs. Task mode split, Thin-Coordinator enforcement, ~5-min one-off wakeup loop, 1.5–3h rotation, and 5-scenario recovery matrix |
| [`skills/opencode-agent/SKILL.md`](skills/opencode-agent/SKILL.md) | Live CLI orchestration of OpenCode Desktop (v2) via its official local shared service, WAL-safe inspection, and direct session rotation |
| [`skills/antigravity-agent/SKILL.md`](skills/antigravity-agent/SKILL.md) | Read-only SQLite supervision of Antigravity Desktop, compaction monitoring, and ToS-compliant in-session self-rotation via Antigravity's built-in `conversations` skill |
| [`skills/project-drive-sync/SKILL.md`](skills/project-drive-sync/SKILL.md) | Five-folder Cloud Drive layout and zero-MCP-payload full-resolution visual inspection via `gws drive +upload` |
| [`workflows/scheduled-wakeup.md`](workflows/scheduled-wakeup.md) | Self-chaining ~5-minute one-off scheduled supervision prompt template |
| [`workflows/recovery-playbooks.md`](workflows/recovery-playbooks.md) | Preemptive guards and reactive steering templates across all 5 failure/drift scenarios |

## Operating Modes & Remote MCP Discovery

- **High-Reasoning Chat Mode vs. Scheduled Task Mode:** Both modes share live synchronous access to Remote MCP (`custom_mcp__*`) and Cloud Storage. Do heavy architecture, root-cause debugging, direct Remote MCP repository execution, and recovery-packet authoring in **Chat Mode** (maximum single-turn thinking depth, zero agent-loop token rationing), and reserve **Task Mode** strictly as the ~5-minute background `create_one_off` cron runner executing deterministic checklists ([`workflows/scheduled-wakeup.md`](workflows/scheduled-wakeup.md)).
- **Hashed Remote MCP Tool Discovery (`custom_mcp__*:list_devices`):** Web AI platforms mount custom Remote MCP bridges under opaque hashed prefixes (`custom_mcp__<hash>:list_devices`) rather than literal connector names. `pc-dev-workspace` promotes this rule directly into its always-visible frontmatter `description` so sessions always probe `list_devices` before claiming local PC access is unavailable.
