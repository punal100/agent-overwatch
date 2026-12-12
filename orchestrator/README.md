# Orchestrator Plane (Web-Based AI Supervisors)

The `orchestrator/` directory equips a **Web-based AI assistant** (such as **Gemini Web**, **Claude Web**, or **ChatGPT Web** connected via a self-hosted Remote MCP bridge like **gemini-pc-agent** (`LocalPC`) and Cloud Storage like **Google Drive**) to act as orchestrator, scheduled supervision runner, dispatcher, evidence reviewer, and session steerer.

## Contents

| Path | Purpose |
| --- | --- |
| [`skills/pc-dev-workspace/SKILL.md`](skills/pc-dev-workspace/SKILL.md) | Base operating manual: self-hosted Remote MCP `custom_mcp__*:get_system_info` discovery, Chat vs. Task mode split, PowerShell backtick-quoting safety, Thin-Coordinator enforcement, platform-aware supervision schedules (1-hour minimum never-expiring default on Gemini Web), 1.5–3h rotation, and 5-scenario recovery matrix |
| [`skills/opencode-agent/SKILL.md`](skills/opencode-agent/SKILL.md) | Live CLI orchestration of OpenCode Desktop (v2) via its official local shared service, single-quoted PowerShell dispatch, WAL-safe inspection, and direct session rotation |
| [`skills/antigravity-agent/SKILL.md`](skills/antigravity-agent/SKILL.md) | Read-only SQLite supervision of Antigravity Desktop, compaction monitoring, and ToS-compliant in-session self-rotation via Antigravity's built-in `conversations` skill |
| [`skills/project-drive-sync/SKILL.md`](skills/project-drive-sync/SKILL.md) | Six-part Cloud Drive layout with one-way live `code/` sync and immutable `snapshots/`, Drive Freshness Gate, native `read_image` `1-2` image spot-checks, and local-harness full-resolution audits with zero-MCP-payload transport (`rclone` primary, `gws` CLI fallback only) |
| [`workflows/scheduled-wakeup.md`](workflows/scheduled-wakeup.md) | Scheduled supervision wakeup prompt template (with Gemini Web 1-hour minimum never-expiring schedule guidance) |
| [`workflows/recovery-playbooks.md`](workflows/recovery-playbooks.md) | Preemptive guards and reactive steering templates across all 5 failure/drift scenarios |

## Operating Modes & Remote MCP Discovery

- **High-Reasoning Chat Mode vs. Scheduled Task Mode:** Both modes share live synchronous access to Remote MCP (`custom_mcp__*`) and Cloud Storage. Do heavy architecture, root-cause debugging, minimal read-only Remote MCP repository inspection/steering, and recovery-packet authoring in **Chat Mode** (maximum single-turn thinking depth, zero agent-loop token rationing); dispatch heavy repository execution, builds, audits, and Drive sync to the local harness, and reserve **Task Mode** strictly for scheduled supervision executing deterministic checklists ([`workflows/scheduled-wakeup.md`](workflows/scheduled-wakeup.md)). **Gemini Web note:** Gemini Web does not allow self-chaining schedulers (only single one-time schedules or never-expiring recurring schedules with a **1-hour minimum interval**), so default to a recurring 1-hour never-expiring schedule on Gemini Web.
- **Hashed Remote MCP Tool Discovery (`custom_mcp__*:get_system_info`):** Web AI platforms mount custom Remote MCP connectors under opaque hashed prefixes (`custom_mcp__<hash>:get_system_info`) rather than literal connector names. `pc-dev-workspace` promotes this rule directly into its always-visible frontmatter `description` so sessions always probe `get_system_info` before claiming local PC access is unavailable.
