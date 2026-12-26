# Standing Decisions & Verified Dead Ends: Clean Web Skills & Simple Model Catalogue

- **Date (UTC):** `2026-12-26T15:05Z`
- **Authority:** Operator directives `P49`, `P50`, `P51`, `P52` (plus consolidated `P01`–`P48` prompt-engineering standards)
- **Applies to:** Global shared Web skills root (`_AI/_Web-Skills/`) and all supervised project repositories

## Locked Standing Decisions

1. **Simple gitignored `.agents/models.json` catalogue across every project (`P49`–`P51`):**
   - Each repository keeps a local, gitignored `.agents/models.json` file listing exact `providerInstanceId`, `model`, and `options` per role while keeping all T3 providers enabled.
   - Bulk-tier reasoning variant uses its provider-supported `max` effort (never unsupported effort flags).
   - Prefer lightweight, direct execution over over-engineered multi-hour critic pipelines.
2. **Clean, positive-framed, version-free Web skills (`P16`, `P20`, `P32`, `P34`, `P46`, `P52`):**
   - Active `SKILL.md` and `references/*.md` files state current operational standards cleanly without internal rollout version labels (`v12`/`v14`), positional prompt IDs (`00`–`20`, `11b`), magic-number threshold walls, or `SCREAMING_SNAKE_CASE` error-code dumps. Executable repo scripts (`scripts/agent/*.mjs`) own numeric thresholds and validation codes; archived snapshots live strictly under `archive/`.
   - Frame workflows, routing, and style rules positively; reserve crisp `Never` lines strictly for non-negotiable irreversible safety and privacy boundaries.
   - Maintain single-owner boundaries across the 5 standing skills (`15` files total) with annotated single-hop `references/*.md` pointers and a `<= 20`-line pointer-only handoff template.
3. **Optional, parallel TODO planning (`P40`, `P51`):**
   - Keep `research.md` and `plan.md` inside `docs/progress/todos/pending/<slug>/` lean, optional when straightforward, and parallelizable via subagent while coding runs; keep `verification.md` and `summary.md` strictly opt-in.
4. **Repo parking boundary (`P41`, `P43`, `P51`):**
   - Keep `agent-overwatch` `main` clean and untouched (`v1.4.0`), and keep `feat/v1.5.0` parked locally for operator-words and docs tracking only until explicitly resumed.

## Verified Dead Ends (Do Not Repeat)

- **Telegraphic rule-wall skills (`32` files, `33 KB` mega-references, duplicated `supervisor-workflows` copies):** Caused context bloat, contradictory rules across skills, Pink Elephant priming, and workflow failures; replaced by the 15-file positive-framed skill architecture.
- **Over-engineered multi-hour rollout critic pipelines (`P51`):** Wasted hours over-validating prompt prose while introducing regressions (`P40` mandatory TODO ceremony, version-tag pollution, magic numbers) instead of following direct operator standards.
