# audit-wiring -- Skeptical Live Wiring, Store & Contract Audit

**When to use:** Auditing live production callers, persisted stores, routes, cross-layer contracts, and testing docs to expose disconnects hidden behind green unit tests and routing fixes via `@opengsd/gsd-core` (edit only Line 2).

```text
/goal # Mission -- Live Wiring & Contract Audit
Scope: [FULL_REPO_OR_SUBSYSTEM] | Workstream: [NAMED_WORKSTREAM_OR_FLAT]

Audit Line-2 scope skeptically for runtime disconnects hidden behind passing unit tests and close confirmed gaps via `@opengsd/gsd-core`.
Follow `AGENTS.md`, `orchestrating-gsd`, `improving-autonomously`, `.planning/STATE.md`, and active `operator-words*.md` shards.

# Step 0 -- Load Workflow & Ground
- Load native GSD workflow first: OpenCode `skill` (`gsd-code-review` / `gsd-quick`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/antigravity/gsd-core/workflows/code-review.md` + `SKILL.md` or MCP `gsd://workflows/code-review.md`.
- Delegate read-only caller-graph, route, and schema scans to subagents (`edit: deny`) returning `<= 20`-line summaries.

# Step 1 -- Audit All 5 Failure Patterns
1. **Unreferenced Runtime Modules:** Check production modules passing unit tests with `0` live non-test callers.
2. **Disconnected Store vs. Runtime:** Verify persisted settings and state actually drive live execution across reload/restart.
3. **Stubbed Pipelines:** Verify endpoints execute real pipelines rather than returning hardcoded or manually seeded responses.
4. **Cross-Layer Contract Mismatches:** Verify shared schemas, units, coordinate spaces, and sidecar metadata agree across boundaries.
5. **Unauthenticated Legacy Routes & Packaging Parity:** Enumerate live mounted routes for strict `401`/`403` enforcement, check `docs/how-to/testing-and-verification/` parity, and check secondary deploy/container configs.

# Step 2 -- Remediate & Lock Permanent Checks
- Fix confirmed wiring gaps + add permanent executable contract/wiring tests in the primary test runner and CI before re-running broad sweeps (`/gsd-fast`, `/gsd-quick --validate`, or `/gsd-phase` + `--auto`).
- Use concise technical Conventional Commits (`type(scope): summary`), verify `state.validate --strict` and clean `git status`, and submit `goal_report` `complete` when registered (otherwise end with a concise summary of counts and verified proof).

Done when: all 5 wiring checks are verified on `HEAD`, gaps are fixed with wired tests, and final summary or `goal_report` is emitted.
```
