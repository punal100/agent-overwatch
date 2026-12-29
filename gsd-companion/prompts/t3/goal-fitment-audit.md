# goal-fitment-audit — 5-Archetype Codebase Fitment, Live Wiring & Testing Docs Audit

**When to use:** Running Step-1 native workflow loading + a skeptical 5-archetype codebase fitment audit directly in T3 Code to expose unwired modules, split-brain store/runtime state, stub pipelines, cross-layer math mismatches, unauthenticated legacy routes, and testing-docs or packaging drift, routing fixes via 3-tier `@opengsd/gsd-core` (edit only Line 2).

```text
/goal # Mission -- 5-Archetype Codebase Fitment & Live Wiring Audit
Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [WS_OR_MAIN]

Audit Line-2 scope across all 5 fitment archetypes, reconcile `operator-words*.md` & `"Validated Baseline"` claims against live code, verify `docs/how-to/testing-and-verification/`, and route via 3-tier `@opengsd/gsd-core`. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and `.agents/local/checklist.md` (`<= 16 KB`/shard via root pointer or `docs/reference/standing-checklist.md`).

# Step 0 -- Load Native Workflows & Resume
- Load native audit workflows first: OpenCode `skill` (`gsd-code-review`, `gsd-verify-work`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md`.
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws` (root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned).
- Collect `docs/reference/requirements/operator-words*.md`, `REQUIREMENTS.md`, and `"Validated Baseline"` claims via RO scouts (`<= 20`-line summaries) and compound read-only commands.

# Step 1 -- Audit All 5 Fitment Archetypes in Live Code
Trace prod entrypoints, live callers, UI triggers, store-to-runtime wiring, math contracts, and auth boundaries:
1. **Unit-Test-Only Islands:** Modules/workers/services with `0` live non-test callers.
2. **Split-Brain Store vs. Runtime:** Persisted DB/config/UI stores disconnected from live runtime state.
3. **Manual-CRUD Stubs Masquerading as Live Pipelines:** Routes/UI buttons returning static stubs instead of live pipelines.
4. **Cross-Layer Contract, Unit-Space & Sidecar-Metadata Math Mismatches:** Coordinate/unit/timestamp/schema/sidecar math disagreeing across layers.
5. **Orphaned Unauthenticated Legacy vs. Versioned API Route Splits:** Unauthenticated legacy routes mounted beside versioned API routes.

# Step 2 -- Testing Docs, Breadth, Anti-Evasion & Parity
- Verify `docs/how-to/testing-and-verification/` (`README.md`, Primary vs Secondary, Operator-Word Verification Methods, Honesty Boundary, script/CI inventory), Full-Suite Breadth (`executed_specs / total_specs`), and zero silent `t.skip`/`.skip`.
- Verify extension-wide scratch hygiene (blocking `.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus shrinking baseline), launcher source-mtime rebuilds, and secondary deployment/container/installer config + deploy-bundle parity in CI.

# Step 3 -- 3-Tier GSD Remediation & Verification
- Route Tier 3 (`1-2` files) -> `/gsd-fast`, Tier 2 (`2-5` files) -> `/gsd-quick --discuss --validate` (or `--full`), Tier 1 -> `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-audit-fix` (unclear -> `/gsd-debug --diagnose`).
- Add wired AST/contract tests + `fails_when`. Confirm `verification.status === "passed"`, `covered_digest`, `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, submit `goal_report`.

Done when: Step-1 workflows load, all 5 archetypes, `operator-words*.md` & baseline checks, `docs/how-to/testing-and-verification/`, anti-evasion/parity gates, 3-tier routing, `fails_when`, `state.validate --strict` (`valid === true && scope === "complete"`), and `goal_report` pass.
```
