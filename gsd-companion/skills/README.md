# Web Supervisor Skills (`skills/`)

Three lean, project-agnostic skills for a Web-based AI supervisor steering parallel local `@opengsd/gsd-core` coding sessions over a 2-tool remote bridge, plus concise Saved Info rules and focused 1-hop references.

## Setup

1. Copy the 3 atomic Saved Info entries from [`INSTRUCTIONS-FOR-GEMINI.md`](INSTRUCTIONS-FOR-GEMINI.md) into Gemini Saved Info (`<= 650` chars each, `<= 1,800` chars total).
2. Mirror this `skills/` folder to `<DRIVE_ROOT>/_AI/Skills/`, [`../prompts/`](../prompts/INDEX.md) to `<DRIVE_ROOT>/_AI/Prompts/`, and [`../local-skills/`](../local-skills/orchestrating-gsd/SKILL.md) to `<DRIVE_ROOT>/_AI/Local-Skills/` on Google Drive.
3. Let the Web supervisor load only the skill matching the active task and pull 1-hop `references/` files strictly on demand.
4. In a brand-new Web chat, MCP connectors (`@LocalPC`, `@T3 Code`, or any MCP) activate starting on **Turn 2**: lock project scope and context on Turn 1, then run live MCP checks on Turn 2 (for example `@LocalPC @T3 Code check status`).

## Skill Catalog

| Skill | Entry File | 1-Hop Reference(s) | Trigger |
| :--- | :--- | :--- | :--- |
| `supervising-cockpit` | [`supervising-cockpit/SKILL.md`](supervising-cockpit/SKILL.md) | [`supervising-cockpit/references/routing-and-gates.md`](supervising-cockpit/references/routing-and-gates.md), [`supervising-cockpit/references/session-handoff.md`](supervising-cockpit/references/session-handoff.md) | Checking status, verifying claims, steering or dispatching T3 Code goals, coordinating parallel workstreams, cleaning up threads, and generating lean fresh-chat handoffs |
| `auditing-visual-ui` | [`auditing-visual-ui/SKILL.md`](auditing-visual-ui/SKILL.md) | [`auditing-visual-ui/references/live-e2e-and-media.md`](auditing-visual-ui/references/live-e2e-and-media.md) | Auditing live web UIs, reviewing screenshots or browser recordings, running live compiled-stack E2E, checking layout/clipping thresholds, and triaging UI defects |
| `syncing-drive-research` | [`syncing-drive-research/SKILL.md`](syncing-drive-research/SKILL.md) | [`syncing-drive-research/references/rclone-sync.md`](syncing-drive-research/references/rclone-sync.md) | Running single-flight additive Google Drive mirrors, checking Drive parity and duplicate folders, logging verbatim `operator-words*.md` shards, and saving cited research to `docs/research/` |

## Related References

- [`../README.md`](../README.md) -- Companion kit overview and setup.
- [`../local-skills/orchestrating-gsd/SKILL.md`](../local-skills/orchestrating-gsd/SKILL.md) -- Local session orchestrator and individual `/goal` templates.
- [`../local-skills/verifying-live-ui/SKILL.md`](../local-skills/verifying-live-ui/SKILL.md) -- Local live browser UI and micro-UX verifier.
- [`../local-skills/improving-autonomously/SKILL.md`](../local-skills/improving-autonomously/SKILL.md) -- Local autonomous self-improvement loop with 4-part stretch framing.
- [`../docs/gdrive-project-schema.md`](../docs/gdrive-project-schema.md) -- Canonical Drive layout and `rclone` schema.
- [`../prompts/INDEX.md`](../prompts/INDEX.md) -- Optional quick-reference prompt index (`24` Web, `10` T3).
