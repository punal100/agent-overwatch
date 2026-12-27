# Web Skills (`web-skills/`)

Three ultra-lean operational skills for a Web-based AI supervisor (Gemini or another Web LLM) steering parallel local `@opengsd/gsd-core` coding harnesses through a 2-tool remote MCP bridge.

## Setup

1. Copy the 3 concise Saved Info entries from [`INSTRUCTIONS-FOR-GEMINI.md`](INSTRUCTIONS-FOR-GEMINI.md) into Gemini Saved Info.
2. Mirror this `web-skills/` folder to `<DRIVE_ROOT>/_AI/Web-Skills/` and [`../prompts/`](../prompts/INDEX.md) to `<DRIVE_ROOT>/_AI/Prompts/` on Google Drive.
3. Let the Web supervisor load only the skill matching the active task to keep Web context sharp.

## Skill Catalog

| Skill | File | Trigger | Line Cap |
| :--- | :--- | :--- | :--- |
| `gsd-t3-cockpit` | [`gsd-t3-cockpit/SKILL.md`](gsd-t3-cockpit/SKILL.md) | Steering parallel `/gsd-workstreams` T3 Code fleets, queues, thread settling, zero-idle GPU/R&D tracks, global `gsd-core`, SSH/GPU probes, or chat handoffs | `<= 100` |
| `drive-research-sync` | [`drive-research-sync/SKILL.md`](drive-research-sync/SKILL.md) | Mirroring GSD artifacts, multi-part `operator-words*.md` shards, and results to Google Drive single-flight via `rclone`, or running official-docs-first live Web research into evergreen `docs/research/` | `<= 100` |
| `visual-ui-audit` | [`visual-ui-audit/SKILL.md`](visual-ui-audit/SKILL.md) | Auditing rendered UI screenshots/crops and optional 3-run UX videos against `UI-SPEC.md` and claims with root-cause fix oracles | `<= 90` |

## Related References

- [`../README.md`](../README.md) -- Repository overview and quick start.
- [`../docs/gdrive-project-schema.md`](../docs/gdrive-project-schema.md) -- Canonical Drive layout and `rclone` flags.
- [`../prompts/ALL-WEB-PROMPTS.md`](../prompts/ALL-WEB-PROMPTS.md) -- Copy-paste sheet for all 15 Gemini Web supervisor prompts.
- [`../prompts/ALL-T3-GOALS.md`](../prompts/ALL-T3-GOALS.md) -- Copy-paste sheet for all 7 T3 Code `/goal` prompts.
- [`../prompts/INDEX.md`](../prompts/INDEX.md) -- Two-surface index of all 22 short-ID prompts.
