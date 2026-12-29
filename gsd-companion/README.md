# GSD Companion Kit

Lean, project-agnostic companion kit for repositories running global `@opengsd/gsd-core >= 1.26.0` (Node.js `>= 24.0.0`) across parallel OpenCode and Antigravity sessions inside T3 Code, built with gerund skill names, progressive disclosure, plain English, and zero hardcoded stack or hardware assumptions.

## What Is Included

- **3 Gerund Web Skills (`skills/`):** [`supervising-cockpit`](skills/supervising-cockpit/SKILL.md) (proactive intent routing, 2-tool remote bridge, GSD routing/gates, `<= 20`-line fresh-chat handoffs + 5-file Drive dumps), [`auditing-visual-ui`](skills/auditing-visual-ui/SKILL.md) (live compiled-stack visual & interaction checks, coverage breadth, horizontal clipping, bounded polish), and [`syncing-drive-research`](skills/syncing-drive-research/SKILL.md) (runtime-only `_AI/` guard, single-flight additive `rclone`, verbatim `operator-words*.md`, evergreen `docs/research/`), plus 3 concise Gemini Saved Info rules in [`skills/INSTRUCTIONS-FOR-GEMINI.md`](skills/INSTRUCTIONS-FOR-GEMINI.md).
- **3 Gerund Local Skills (`local-skills/`):** [`orchestrating-gsd`](local-skills/orchestrating-gsd/SKILL.md) (Step-1 native GSD workflow loading, non-interactive Tier 1/2/3 routing, global session caps, and `10` individual goal templates under `references/goals/`), [`verifying-live-ui`](local-skills/verifying-live-ui/SKILL.md) (human-like live browser E2E, `10` micro-UX thresholds, horizontal `overflow-x-auto` clipping, zero skipped regressions), and [`improving-autonomously`](local-skills/improving-autonomously/SKILL.md) (4-part Delusional Prompting stretch frame bounded by external deterministic proof, `gsd-planner`/`gsd-verifier` `agent_skills` guidance, and closed-loop non-interactive self-creation).
- **Starter Templates & Opt-In Profiles (`templates/`):** [`templates/AGENTS.md`](templates/AGENTS.md) (`<= 4 KB`, untouched verbatim `<!-- GSD:* -->` link blocks), [`templates/planning-config.json`](templates/planning-config.json) (`mode: "yolo"`, `parallelization: true`, `model_profile: "adaptive"`, `hooks.*`, `agent_skills`, safe opt-in probing defaults), [`templates/checklist.md`](templates/checklist.md) (`<= 16 KB`/shard permanent preferences), [`templates/models.json`](templates/models.json) (global `sessionCaps`), `3` opt-in profiles (`templates/profiles/`), and `4` drop-in testing guides (`templates/testing-and-verification/`).
- **Lean Optional Quick-Reference Prompts (`prompts/`):** `24` concise Web prompts (`25` blocks, `<= 1,800` chars each) in `prompts/web/` and `10` column-0 T3 `/goal ` prompts (`<= 2,400` chars each, aligned 1:1 with `local-skills/orchestrating-gsd/references/goals/`) in `prompts/t3/`, compiled into [`prompts/INDEX.md`](prompts/INDEX.md), [`prompts/ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md), and [`prompts/ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md).

## Quick Setup

1. **Install Global `@opengsd/gsd-core` (Node.js `>= 24.0.0`):**
   ```bash
   npx @opengsd/gsd-core@latest --antigravity --opencode --global
   ```
2. **Install Local Skills Into Runtime Global Skill Directories:**
   Copy `local-skills/{orchestrating-gsd,verifying-live-ui,improving-autonomously}` into ALL three global skill directories so both runtimes and `agent_skills` (`global:<name>`) resolve with zero warnings:
   - `~/.gemini/config/skills/` (Antigravity)
   - `~/.config/opencode/skills/` (OpenCode)
   - `~/.agents/skills/` (shared cross-harness directory)
   Verify resolution with `gsd-tools.cjs query agent-skills`.
3. **Configure Gemini Saved Info:** Copy the 3 entries (`<= 650` chars each, `<= 1,800` total) from [`skills/INSTRUCTIONS-FOR-GEMINI.md`](skills/INSTRUCTIONS-FOR-GEMINI.md). In a brand-new Web chat, MCP connectors (`@LocalPC`, `@T3 Code`) activate starting on **Turn 2**: lock project and context on Turn 1, then run live MCP checks on Turn 2 (for example `@LocalPC @T3 Code check status`).
4. **Mirror Runtime-Only Assets to Google Drive `_AI/`:** Mirror strictly [`skills/`](skills/README.md) -> `_AI/Skills/`, [`prompts/`](prompts/INDEX.md) -> `_AI/Prompts/`, `templates/` -> `_AI/Templates/`, `local-skills/` -> `_AI/Local-Skills/`, and [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md) -> `_AI/gdrive-project-schema.md`. Keep [`docs/authoring-guide.md`](docs/authoring-guide.md), this maintainer `README.md`, and archives strictly under `<DRIVE_ROOT>/Projects/agent-overwatch/`.
5. **Bootstrap a Repository:** Copy [`templates/AGENTS.md`](templates/AGENTS.md), [`templates/planning-config.json`](templates/planning-config.json) (to `.planning/config.json`), [`templates/checklist.md`](templates/checklist.md) + [`templates/models.json`](templates/models.json) (to `.agents/local/`), and [`templates/testing-and-verification/`](templates/testing-and-verification/README.md) (to `docs/how-to/testing-and-verification/`). Opt into [`templates/profiles/web-ui-e2e.md`](templates/profiles/web-ui-e2e.md), [`templates/profiles/remote-compute-fleet.md`](templates/profiles/remote-compute-fleet.md), or [`templates/profiles/repo-gates-and-docs.md`](templates/profiles/repo-gates-and-docs.md) only when applicable.

## Repository Map

- **Docs:** [`docs/authoring-guide.md`](docs/authoring-guide.md) (maintainer authoring standard) | [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md) (canonical Drive layout & single-flight `rclone`)
- **Web Skills (`skills/`):** [`README.md`](skills/README.md) | [`INSTRUCTIONS-FOR-GEMINI.md`](skills/INSTRUCTIONS-FOR-GEMINI.md) | [`supervising-cockpit`](skills/supervising-cockpit/SKILL.md) | [`auditing-visual-ui`](skills/auditing-visual-ui/SKILL.md) | [`syncing-drive-research`](skills/syncing-drive-research/SKILL.md)
- **Local Skills (`local-skills/`):** [`orchestrating-gsd`](local-skills/orchestrating-gsd/SKILL.md) (`10` files in `references/goals/`) | [`verifying-live-ui`](local-skills/verifying-live-ui/SKILL.md) | [`improving-autonomously`](local-skills/improving-autonomously/SKILL.md)
- **Templates (`templates/`):** [`AGENTS.md`](templates/AGENTS.md) | [`planning-config.json`](templates/planning-config.json) | [`checklist.md`](templates/checklist.md) | [`models.json`](templates/models.json) | [`profiles/web-ui-e2e.md`](templates/profiles/web-ui-e2e.md) | [`profiles/remote-compute-fleet.md`](templates/profiles/remote-compute-fleet.md) | [`profiles/repo-gates-and-docs.md`](templates/profiles/repo-gates-and-docs.md) | [`testing-and-verification/README.md`](templates/testing-and-verification/README.md)
- **Prompts (`prompts/`):** [`INDEX.md`](prompts/INDEX.md) | [`ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md) (`24` Web prompts / `25` blocks) | [`ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md) (`10` T3 `/goal ` prompts)
- **Tooling (`scripts/`):** [`scripts/build-and-check.mjs`](scripts/build-and-check.mjs) (zero-dependency prompt compiler and hygiene auditor)

## Build & Verify

Run from the repository root with Node.js `>= 20`:

```bash
node gsd-companion/scripts/build-and-check.mjs
```

Deterministically compiles `prompts/INDEX.md`, `prompts/ALL-WEB-PROMPTS.md`, and `prompts/ALL-T3-GOALS.md` and audits size/line budgets, links, positive framing, pure ASCII/LF, clean commits, surface separation, and zero leaks.
