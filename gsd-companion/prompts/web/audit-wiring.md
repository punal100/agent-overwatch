# audit-wiring — Skeptical Live Wiring, Store & Contract Audit

**When to use:** Running a skeptical read-only audit across live production callers, persisted stores, routes, cross-layer contracts, and testing docs to expose disconnects hidden behind green unit tests (edit Line 2).

```text
@LocalPC @supervising-cockpit
Scope: [FULL_REPO_OR_SUBSYSTEM]

Assume the locked project and follow `supervising-cockpit`. Audit Line-2 Scope skeptically for live wiring disconnects hidden behind passing unit tests (holding edits until approved, or dispatching `audit-wiring` on T3 Code when authorized).

Run 1 compound read-only check across all 5 failure patterns:
1. **Unreferenced Runtime Modules:** Modules passing unit tests with `0` live non-test callers.
2. **Disconnected Store vs. Runtime:** Persisted config or state saved in tests yet ignored by live runtime execution.
3. **Stubbed Pipelines:** Endpoints returning hardcoded or manually seeded rows instead of running real pipelines.
4. **Cross-Layer Contract Mismatches:** Schema, unit, coordinate-space, or sidecar-metadata disagreements across boundaries.
5. **Unauthenticated Legacy Routes & Packaging Parity:** Live mounted routes missing `401`/`403` enforcement, plus `docs/how-to/testing-and-verification/` and secondary deploy/container config parity.

Open with `Verified against:` (checked paths, grep/test commands, short `HEAD` SHA). List confirmed wiring gaps BEFORE passing checks and recommend exact GSD remediation (`audit-wiring` `/goal ` or Tier 1/2/3 command).

Done when: all 5 wiring checks are verified on `HEAD` with concrete remediation routes reported under `Verified against:`.
```
