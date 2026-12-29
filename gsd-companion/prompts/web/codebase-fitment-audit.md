# codebase-fitment-audit — Skeptical 5-Archetype Codebase Fitment & Live Wiring Audit

**When to use:** Running a skeptical read-only audit across live code, stores, routes, math contracts, active `operator-words*.md` shards, `"Validated Baseline"` claims, mandatory `docs/how-to/testing-and-verification/`, and packaging parity to expose wiring gaps hidden behind green unit tests (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Scope: [FULL_REPO_OR_SUBSYSTEM]

Assume the active locked project and Drive mirror (`AGENTS.md`, `.planning/STATE.md`, standing `.agents/local/checklist.md`, `.planning/` workstreams). Run a strictly read-only skeptical 5-archetype codebase fitment audit across the Line-2 scope; hold edits until approved via `approve-exec` or dispatched via `goal-fitment-audit`.

Skeptical Fitment Audit Steps:
1. **Ground in directives & baseline claims:** Run 1-2 compound read-only checks (`run_command`, `<= 20`-line summaries) inspecting `git branch --show-current`, `git status --short`, `git log --oneline -15`, active `docs/reference/requirements/operator-words*.md` shards, active `REQUIREMENTS.md`, recent `"Validated Baseline"` or verification claims, and `state.validate --strict` (`valid === true && scope === "complete"`).
2. **Audit all 5 codebase fitment archetypes against live code:** Trace production entrypoints, live callers, stores, routes, and UI bindings (zero trust in unit-only mocks):
   - **Unit-Test-Only Islands:** Modules, workers, or services with `0` live non-test callers in production entrypoints.
   - **Split-Brain Store vs. Runtime:** Database, config, or UI state persisted cleanly yet disconnected from live runtime execution.
   - **Manual-CRUD Stubs Masquerading as Live Pipelines:** Endpoints or UI controls returning static CRUD records instead of executing the live processing pipeline.
   - **Cross-Layer Contract, Unit-Space & Sidecar-Metadata Math Mismatches:** Coordinate, unit, timestamp, schema, or sidecar metadata conversions drifting across backend, frontend, storage, and artifacts.
   - **Orphaned Unauthenticated Legacy vs. Versioned API Route Splits:** Unauthenticated legacy routes left mounted alongside newer authenticated versioned API routes.
3. **Verify mandatory testing docs, breadth, anti-evasion hygiene & config parity:** Check `docs/how-to/testing-and-verification/` (landing `README.md`, Primary vs Secondary split, Operator-Word Verification Methods, Honesty Boundary table, full script/CI inventory), Full-Suite Coverage Breadth (`executed_specs / total_specs`) & zero silent `t.skip`/`.skip`, extension-wide scratch hygiene (blocking `.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd` minus immutable shrinking baseline), local launcher source-mtime staleness checks, and secondary deployment/container/installer config + deploy-bundle parity in CI.
4. **Classify & route:** Map every finding to its archetype, live caller/route evidence, `"Validated Baseline"` contradiction, owning `/gsd-workstreams`, and Step-1 native 3-tier GSD route (`/gsd-fast`, `/gsd-quick --discuss --validate`, or `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only`) plus permanent AST/contract parity tests. Hold edits, `git push`, tags, and merges for approval.

Open your reply with `Verified against:` listing checked entrypoints, call-graph commands, `operator-words*.md` shards, testing docs, and short HEAD SHA, then present the gaps-first 5-archetype fitment table and recommended `goal-fitment-audit` / `approve-exec` dispatch.

Done when: all 5 fitment archetypes, `operator-words*.md` and `"Validated Baseline"` contradictions, `docs/how-to/testing-and-verification/`, anti-evasion/parity gates, and 3-tier GSD routes are reported read-only under `Verified against:`.
```
