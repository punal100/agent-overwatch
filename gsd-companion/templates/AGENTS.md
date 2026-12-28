# AGENTS.md -- [Replace per project: Project Name]

Standing repo rules under global `@opengsd/gsd-core` (`claude_md_assembly.mode: "link"` in `.planning/config.json`). `gsd-tools.cjs query generate-claude-md --auto` refreshes inside `<!-- GSD:* -->` markers; durable project rules live outside them.

<!-- GSD:project-start source:PROJECT.md -->
## Project
@.planning/PROJECT.md
<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->
## Technology Stack
@.planning/codebase/STACK.md
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions
@.planning/codebase/CONVENTIONS.md
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture
@.planning/codebase/ARCHITECTURE.md
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills
Project-scoped skills auto-discover from `.agents/skills/*/SKILL.md` (populated on refresh).
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement
Start every repo edit through a native `@opengsd/gsd-core` entry point: `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` -> `/gsd-execute-phase` -> `/gsd-verify-work` (Tier 1), `/gsd-quick --discuss` (Tier 2), `/gsd-fast` (Tier 3), or `/gsd-debug --diagnose`.
<!-- GSD:workflow-end -->

## Standing Execution & Verification Rules

1. **Global @opengsd/gsd-core Lifecycle & 3-Tier Routing:** Run `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` (`gsd-plan-checker` passing before `/gsd-execute-phase`) -> `/gsd-verify-work` (`<fails_when>`, `state.validate --strict` `valid === true && scope === "complete"`), plus `/gsd-quick --discuss`, `/gsd-fast`, `/gsd-debug --diagnose`, `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix`, `/gsd-ship`, parallel `/gsd-workstreams` (`--ws <name>`, `.planning/active-workstream` gitignored, `use_worktrees: false`), and native probing (`deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`).
2. **Link-Mode Context, Lean Local Board & Session Caps:** Keep root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned; keep gitignored `.agents/local/checklist.md` (`<= 6 KB`, refreshed on HEAD moves) and `.agents/local/models.json` (fallback `~/.agents/models.json`) enforcing `sessionCaps.maxActiveFrontierSessions: 1` (live E2E/visual only; bulk-tier `max` default for impl/debug/docs); pull optional profiles from `templates/profiles/`.
3. **Research-First, 5-Archetype Fitment & UX Governance:** Query `Context7`/`ctx7` -> official docs -> `websearch`; verify live paths via 5-archetype Codebase Fitment Audit (`Unit-Test-Only Islands`, `Split-Brain Store`, `Manual-CRUD Stubs`, `Cross-Layer Contract`, `Orphaned Legacy Routes`) and fresh HEAD receipts; counter wrong premises; require explicit verbatim operator sign-off before adding any blocking startup gate or breaking default mode; wrap external outputs (`DATA_<rand>_START`/`DATA_<rand>_END`); label `EXTERNAL` gates honestly.
4. **T3 Thread, Goal & Worktree Hygiene:** Dispatch column-0 `/goal ` (`< 4,000` chars, target `<= 3,500`), keep `1` writer per worktree, check `t3_queue` (`interrupt and force-send` or fresh disjoint session on wedged threads), absorb bulk reads in subagents (`<= 20`-line summaries), rotate proactively, broadcast replacement IDs before settling (`0` zombies), and prune retired worktrees/merged branches.
5. **Authentic Human-Like E2E, Micro-UX Gates & Anti-Livelock Merge:** Run local skill `gsd-e2e-human-verifier` and Primary `1 -> N` + pairwise combinatorial & cross-surface DOM contradiction probes + exploratory self-navigation + Zero-Hidden-Feature using visible DOM cursor overlays, click ripples, paced interpolated pointer moves, UI-only flows (zero database/REST backdoor seeding), `naturalWidth > 0` + non-uniform canvas + `>= 5s` progression, micro-UX Binary Oracles (theme-switch shift `<= 1px` / `CLS === 0`, button text overflow `scrollWidth <= clientWidth`, typography scale ceilings, navigation click-depth `<= 2` Primary / `<= 3` Secondary + wayfinding), full pointer/focus user-event portal helpers, fail-loud rejection of unrequested blocking startup gates, and local `.cache/e2e-media/<run-id>/`; merge at `0 P0 / 0 P1` with max-2 visual rounds.
6. **Evergreen Docs, Drop-In Testing Suite & Verbatim Directives:** Keep `docs/research/` permanent (read-only on `/gsd-docs-update`); populate and maintain `docs/how-to/testing-and-verification/` from drop-in `templates/testing-and-verification/` (`README.md`, iterative human-like E2E + GSD triage runbook, 10-method UI/UX micro-nitpick & requirements audit, operator-word verification methods & `EXTERNAL` gates); log verbatim directives in active `< 14 KB` `operator-words*.md` shards (manual archive only, same-turn Drive sync); keep `.planning/` root canonical (`W019`) and verify active/archive links (`broken = 0`).
7. **Anti-Evasion Hygiene, Launcher Staleness & CI Packaging Parity:** Block executable scratch extensions (`.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus immutable shrinking baseline), check source-mtime staleness in local launchers, verify secondary deployment/container/installer config + deploy-bundle parity in CI, wire per-file runner/CI tests and meta-gates (green baseline, pre-merge typecheck), and enforce shrinking-allowlist ratchets.

**Safety Boundary:** Hold `git push`, tags, publishes, deletes, and paid spend for explicit operator approval; never print, log, or commit secrets, tokens, private keys, or credential-bearing URLs.

## Project-Specific Pointers & Opt-In Profiles

- `[Replace per project]` **Drop-In Docs, Local Skills & Opt-In Profiles:** Copy `templates/testing-and-verification/` into `docs/how-to/testing-and-verification/`, install `gsd-local-orchestrator` + `gsd-e2e-human-verifier` into `~/.agents/skills/`, and pull relevant `templates/profiles/` into `.planning/codebase/TESTING.md`.
- `[Replace per project]` **Hard Boundaries & Contracts:** Runtime invariants, API/UI design-token contracts, and read-only directories.
- `[Replace per project]` **Build, Test & GSD Health Commands:** Primary test runner, typecheck/build command, and `gsd-tools.cjs` (`state.validate --strict`, `validate consistency`, `validate health`, `check verify-failure-directions`, `audit-open`, `init manager`).
