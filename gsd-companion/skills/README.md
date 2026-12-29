# Companion Skills (`skills/`)

Three lean, project-agnostic operational skills for a Web-based AI supervisor steering parallel local `@opengsd/gsd-core` coding sessions over a 2-tool remote bridge, plus concise Saved Info rules and 1-hop references.

## Setup

1. Copy the 3 atomic Saved Info entries from [`INSTRUCTIONS-FOR-GEMINI.md`](INSTRUCTIONS-FOR-GEMINI.md) into Gemini Saved Info (`<= 650` chars each, `<= 1,800` chars total).
2. Mirror this `skills/` folder to `<DRIVE_ROOT>/_AI/Skills/` and [`../prompts/`](../prompts/INDEX.md) to `<DRIVE_ROOT>/_AI/Prompts/` on Google Drive.
3. Let the Web supervisor load only the skill matching the active task, pulling 1-hop `references/` files on demand to keep context lean.

## Skill Catalog

| Skill | Entry File | 1-Hop Reference | Trigger | Line Cap |
| :--- | :--- | :--- | :--- | :--- |
| `gsd-t3-cockpit` | [`gsd-t3-cockpit/SKILL.md`](gsd-t3-cockpit/SKILL.md) | [`gsd-t3-cockpit/references/gsd-routing-and-gates.md`](gsd-t3-cockpit/references/gsd-routing-and-gates.md) | Supervising parallel `/gsd-workstreams` T3 Code sessions, anti-parroting truth checks, 3-tier GSD routing, queues, rotation, and fresh-chat handoffs | `<= 90` |
| `visual-ui-audit` | [`visual-ui-audit/SKILL.md`](visual-ui-audit/SKILL.md) | [`visual-ui-audit/references/e2e-and-media-protocol.md`](visual-ui-audit/references/e2e-and-media-protocol.md) | Auditing live Primary `1 -> N` user journeys, exploratory self-navigation, Zero-Hidden-Feature checks, `.cache/e2e-media/` captures, and bounded anti-livelock merges | `<= 85` |
| `drive-research-sync` | [`drive-research-sync/SKILL.md`](drive-research-sync/SKILL.md) | [`drive-research-sync/references/rclone-sync-protocol.md`](drive-research-sync/references/rclone-sync-protocol.md) | Running bounded-retry single-flight additive Google Drive mirrors (`operator-words*.md`, `.planning/`, `results/`) and official-docs-first live Web research into evergreen `docs/research/` | `<= 90` |

## Related References

- [`../README.md`](../README.md) -- Companion kit overview and quick start.
- [`../templates/AGENTS.md`](../templates/AGENTS.md) -- Generic starter project `AGENTS.md` (`<= 4 KB`, verbatim `generate-claude-md --auto` link-mode skeleton).
- [`../local-skill/local-orchestrator/SKILL.md`](../local-skill/local-orchestrator/SKILL.md) -- Local-session orchestrator skill and co-located `/goal` templates.
- [`../local-skill/e2e-human-verifier/SKILL.md`](../local-skill/e2e-human-verifier/SKILL.md) -- Local-session iterative human-like E2E and micro-UX nitpick verifier skill.
- [`../templates/testing-and-verification/README.md`](../templates/testing-and-verification/README.md) -- Drop-in project testing, E2E triage, micro-UX nitpick, and verification hub.
- [`../docs/gdrive-project-schema.md`](../docs/gdrive-project-schema.md) -- Canonical Drive layout and `rclone` schema.
- [`../prompts/ALL-WEB-PROMPTS.md`](../prompts/ALL-WEB-PROMPTS.md) -- Copy-paste sheet for Web supervisor prompts.
- [`../prompts/ALL-T3-GOALS.md`](../prompts/ALL-T3-GOALS.md) -- Copy-paste sheet for T3 Code `/goal` prompts.
- [`../prompts/INDEX.md`](../prompts/INDEX.md) -- Two-surface prompt index.
