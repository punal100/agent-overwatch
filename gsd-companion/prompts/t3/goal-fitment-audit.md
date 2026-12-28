# goal-fitment-audit — 5-Archetype Codebase Fitment, Live Wiring & Testing Docs Audit

**When to use:** Executing a skeptical 5-archetype codebase fitment audit directly in T3 Code to expose unwired modules, split-brain store/runtime state, stub pipelines, cross-layer math mismatches, unauthenticated legacy routes, and testing-docs or packaging drift, routing fixes via 3-tier `@opengsd/gsd-core` (edit only Line 2).

```text
/goal # Mission -- 5-Archetype Codebase Fitment & Live Wiring Audit
Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [WS_OR_MAIN]

Audit the Line-2 scope skeptically across all 5 codebase fitment archetypes, verify active `operator-words*.md` and `"Validated Baseline"` claims against live production code, check mandatory `docs/how-to/testing-and-verification/`, and route findings through 3-tier `@opengsd/gsd-core`. Follow `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Pinning & Baseline Claims
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` (`workflow.use_worktrees: false`).
- Inspect active `docs/reference/requirements/operator-words*.md` shards, active `REQUIREMENTS.md`, and `"Validated Baseline"` claims via compact read-only scouts (`<= 20`-line summaries).

# Step 1 -- Audit All 5 Fitment Archetypes in Live Code
Trace production entrypoints, live non-test callers, UI controls, store-to-runtime wiring, cross-layer math, and auth boundaries:
1. **Unit-Test-Only Islands:** Modules, workers, or services with `0` live non-test callers.
2. **Split-Brain Store vs. Runtime:** Persisted database/config/UI stores disconnected from live runtime state.
3. **Manual-CRUD Stubs Masquerading as Live Pipelines:** Routes or UI buttons returning static CRUD stubs rather than invoking the live pipeline.
4. **Cross-Layer Contract, Unit-Space & Sidecar-Metadata Math Mismatches:** Coordinate, unit, timestamp, schema, or sidecar metadata math disagreeing across layers.
5. **Orphaned Unauthenticated Legacy vs. Versioned API Route Splits:** Unauthenticated legacy routes mounted alongside authenticated versioned API routes.

# Step 2 -- Testing Docs, Anti-Evasion Hygiene & Packaging Parity
- Verify `docs/how-to/testing-and-verification/` stays complete (landing `README.md`, Primary vs Secondary split, Operator-Word Verification Methods, Honesty Boundary table, full script/CI inventory).
- Verify extension-wide scratch hygiene (blocking `.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus immutable shrinking baseline), local launcher source-mtime staleness rebuilds, and secondary deployment/container/installer config + deploy-bundle parity in CI.

# Step 3 -- 3-Tier GSD Remediation & Verification
- Route Tier-3 `1-2` file fixes to `/gsd-fast`, Tier-2 `2-5` file wiring/contract fixes to `/gsd-quick --discuss`, and Tier-1 architectural/auth/pipeline gaps to `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work` (unclear causes -> `/gsd-debug --diagnose`).
- Pair every fix with permanent wired AST/contract parity tests and falsifiable `fails_when` (`check verify-failure-directions`). Confirm `state.validate --strict` (`valid === true && scope === "complete"`), clean `git status --short`, and submit `goal_report`.

Done when: all 5 fitment archetypes, `operator-words*.md` and `"Validated Baseline"` checks, `docs/how-to/testing-and-verification/`, anti-evasion/parity gates, 3-tier GSD routing, `fails_when`, `state.validate --strict` (`valid === true && scope === "complete"`), and `goal_report` pass.
```
