# agent-harness

Ultra-lean Web-side companion kit for repositories running global `@opengsd/gsd-core` across OpenCode and Antigravity inside T3 Code, with zero per-repo boilerplate.

## Why This Exists

- **Global coding harness & link-mode `AGENTS.md` template:** Install `@opengsd/gsd-core` once per workstation and drop [`templates/AGENTS.md`](templates/AGENTS.md) (`<= 60` lines, `claude_md_assembly.mode: "link"` with native `<!-- GSD:* -->` markers refreshed via `gsd-tools.cjs query generate-claude-md --auto`) into any repo alongside `.planning/` and evergreen `docs/research/`. Standing Layer-1 discipline lives once in `AGENTS.md` so every dispatched T3 `/goal` prompt stays strictly under `4,000` chars (`<= 3,600` checked cap).
- **Thin Web cockpit & 1-click / Line-2-only prompt ergonomics:** Your Web supervisor (Gemini or another Web LLM connected through a minimal 2-tool MCP bridge) carries 3 focused standalone skills and 16 short-ID copy-paste prompts split cleanly into 11 Gemini Web chat prompts (`prompts/web/`) and 5 T3 Code `/goal` prompts (`prompts/t3/`). Eight prompt blocks are pure 1-click copy-paste (zero placeholders anywhere) and nine expose a single editable Line 2 directly under Line 1 (zero placeholders or inline examples on Line 3+).
- **Deterministic hygiene:** One zero-dependency Node.js `>= 20` script compiles the prompt index and two dedicated copy-paste sheets (`ALL-WEB-PROMPTS.md` and `ALL-T3-GOALS.md`) and verifies links, standalone skill safety, `@skill` Line-1 headers, zero Line-3+ body placeholders, zero inline examples inside fenced prompt blocks, `<= 3,600`-char T3 `/goal` block caps, `Done when:` exit criteria, positive framing, surface separation, line limits (including `templates/AGENTS.md`), encoding, and zero secret/path leaks.

## Quick Setup

1. **Configure Gemini Saved Info:** Copy the 3 short rules from [`web-skills/INSTRUCTIONS-FOR-GEMINI.md`](web-skills/INSTRUCTIONS-FOR-GEMINI.md) into Gemini Saved Info.
2. **Mirror to Google Drive `_AI/`:** Copy [`web-skills/`](web-skills/README.md) -> `<DRIVE_ROOT>/_AI/Web-Skills/`, [`prompts/`](prompts/INDEX.md) -> `<DRIVE_ROOT>/_AI/Prompts/`, [`templates/`](templates/AGENTS.md) -> `<DRIVE_ROOT>/_AI/templates/`, [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md) -> `<DRIVE_ROOT>/_AI/gdrive-project-schema.md`, and `README.md` -> `<DRIVE_ROOT>/_AI/README.md` using the additive workflow in [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md).
3. **Bootstrap repos & run short-ID prompts:** Copy [`templates/AGENTS.md`](templates/AGENTS.md) into each project root (filling only the concise `[Replace per project]` pointer slots and setting `claude_md_assembly.mode: "link"` in `.planning/config.json`), then use [`prompts/ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md) in Gemini Web, [`prompts/ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md) in T3 Code `/goal` threads, and [`prompts/INDEX.md`](prompts/INDEX.md) to browse both surfaces cleanly.

## Repository Map

### Documentation & Schema
- [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md) — Canonical GSD-aligned Google Drive per-project layout (`_AI/Web-Skills/`, `_AI/Prompts/`, `_AI/gdrive-project-schema.md`, `_AI/README.md`) and single-flight additive `rclone` workflow.

### Templates (`templates/`)
- [`templates/AGENTS.md`](templates/AGENTS.md) — Link-mode starter `AGENTS.md` (`<= 60` lines) with native `<!-- GSD:* -->` link markers (`@.planning/PROJECT.md`, `@.planning/codebase/{STACK,CONVENTIONS,ARCHITECTURE}.md`, `.agents/skills/*/SKILL.md`, GSD entry points) plus standing Layer-1 rules (3-tier research, Thin-Coordinator & `1` writer discipline, 2-fail escalation breaker, atomic Git / `EXTERNAL` / typed deferrals, `.planning/` `W019` guard) and concise project pointers.

### Web Skills (`web-skills/`)
- [`web-skills/README.md`](web-skills/README.md) — Skill overview, triggers, line budgets, and Drive `_AI/Web-Skills/` mirror layout.
- [`web-skills/INSTRUCTIONS-FOR-GEMINI.md`](web-skills/INSTRUCTIONS-FOR-GEMINI.md) — 3 ready-to-paste Gemini Saved Info rules.
- [`web-skills/gsd-t3-cockpit/SKILL.md`](web-skills/gsd-t3-cockpit/SKILL.md) — Remote 2-tool MCP cockpit, Thin-Coordinator isolation, lightweight fast path, Provider-Blip Hysteresis, Two-Fail Baseline Bisect, `freshSession != itemCount` rotation, `.planning/` `W019` root guard, exact `gsd-tools.cjs` flags, GPU/SSH checks, and pointer handoffs.
- [`web-skills/drive-research-sync/SKILL.md`](web-skills/drive-research-sync/SKILL.md) — Single-flight additive `rclone` sync, Drive project schema, and official-docs-first live Web research pipeline into evergreen `docs/research/` (reserving `Context7` MCP strictly for local T3 Code sessions).
- [`web-skills/visual-ui-audit/SKILL.md`](web-skills/visual-ui-audit/SKILL.md) — Screenshot-first three-way disagreement visual/UX audit plus optional 3-run majority-rule black-box UX video review with 100%-mapped root-cause fix proposals and binary oracles.

### Prompts (`prompts/`)
- [`prompts/INDEX.md`](prompts/INDEX.md) — Auto-generated two-surface index of all 16 short-ID prompts.
- [`prompts/ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md) — Auto-generated Web-chat-only copy-paste sheet (11 prompts).
- [`prompts/ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md) — Auto-generated T3 Code `/goal`-only copy-paste sheet (5 prompts).

#### Gemini Web Chat Prompts (`prompts/web/`)
- [`prompts/web/takeover.md`](prompts/web/takeover.md) — `takeover — Fresh Web Chat Takeover & Pointer Handoff`
- [`prompts/web/status-steer.md`](prompts/web/status-steer.md) — `status-steer — Interactive Status, Realistic ETAs & Safe Steer`
- [`prompts/web/truth-ro.md`](prompts/web/truth-ro.md) — `truth-ro — Strict Read-Only Ground-Truth Inventory`
- [`prompts/web/discuss-ro.md`](prompts/web/discuss-ro.md) — `discuss-ro — Grounded Read-Only Discussion Until Approved`
- [`prompts/web/dispatch-goal.md`](prompts/web/dispatch-goal.md) — `dispatch-goal — Dispatch a T3 Code GSD Goal from Web`
- [`prompts/web/unattended-launch.md`](prompts/web/unattended-launch.md) — `unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch`
- [`prompts/web/debrief.md`](prompts/web/debrief.md) — `debrief — Return Debrief, Queue Cleanup & Read-Only Audit`
- [`prompts/web/fleet-rotate.md`](prompts/web/fleet-rotate.md) — `fleet-rotate — Rebalance T3 Fleet/GPUs & Rotate Aging Threads`
- [`prompts/web/web-research.md`](prompts/web/web-research.md) — `web-research — Cited Research to Evergreen docs/research/ & Drive`
- [`prompts/web/drive-sync.md`](prompts/web/drive-sync.md) — `drive-sync — GSD-Aligned Google Drive Mirror & Parity Check`
- [`prompts/web/visual-audit.md`](prompts/web/visual-audit.md) — `visual-audit — Screenshot-First Visual & UI Audit`

#### T3 Code `/goal` Prompts (`prompts/t3/`)
- [`prompts/t3/goal-auto.md`](prompts/t3/goal-auto.md) — `goal-auto — Automated GSD Delivery`
- [`prompts/t3/goal-semi.md`](prompts/t3/goal-semi.md) — `goal-semi — Semi-Automated GSD Delivery (4 Checkpoints)`
- [`prompts/t3/goal-ask-first.md`](prompts/t3/goal-ask-first.md) — `goal-ask-first — Asset & Visual-Gated GSD Delivery`
- [`prompts/t3/goal-plan.md`](prompts/t3/goal-plan.md) — `goal-plan — Plan-Only GSD Research & Planning`
- [`prompts/t3/drift-close.md`](prompts/t3/drift-close.md) — `drift-close — Planning-Drift Audit & Safe Milestone Close`

### Tooling (`scripts/`)
- [`scripts/build-and-check.mjs`](scripts/build-and-check.mjs) — Zero-dependency compiler and repository auditor.

## Build & Verify

Run from the repository root with Node.js `>= 20`:

```bash
node scripts/build-and-check.mjs
```

The script deterministically rebuilds `prompts/INDEX.md`, `prompts/ALL-WEB-PROMPTS.md`, and `prompts/ALL-T3-GOALS.md`, then confirms strict two-sheet surface separation, zero `Context7` MCP invocations in Gemini Web prompts, zero `../../` links inside standalone skills, strict `@skill` Line-1 Web headers and column-0 `/goal ` T3 headers, `<= 3,600`-char caps on all T3 `/goal` blocks, zero Line-3+ body placeholders (allowing Line-2 placeholders strictly in the 9 parameterized prompts), zero inline examples inside fenced prompt blocks, `Done when:` exit criteria across all prompts, zero off-policy terms, zero leaks, zero broken links, LF line endings, and strict line caps on skills and `templates/AGENTS.md`.
