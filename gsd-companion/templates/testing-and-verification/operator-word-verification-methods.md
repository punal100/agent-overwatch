# Operator-Word Verification Methods, Fitment Matrix & EXTERNAL Gates

Drop-in operational reference for `<PROJECT>/docs/how-to/testing-and-verification/operator-word-verification-methods.md`. Map every verbatim directive in `docs/reference/requirements/operator-words*.md` to an executable verification method, audit all 5 codebase fitment archetypes, and track every non-local `EXTERNAL` gate honestly.

## 1. Verbatim `operator-words*.md` Directive-to-Proof Mapping

Keep every active verbatim operator requirement linked to an executable suite, a fresh `HEAD` proof artifact, and an objective Binary Oracle. Re-verify whenever directives or primary code paths change.

| Directive ID | Verbatim Requirement Summary | Verification Method | Target Suite / Command | Live-`HEAD` Proof Artifact | Pass/Fail Binary Oracle |
| --- | --- | --- | --- | --- | --- |
| `[Replace: P01]` | `[Replace per project: Core user workflow works end-to-end strictly via UI]` | `Live Compiled-Stack E2E` | `[Replace: npm run test:e2e]` | `.cache/e2e-media/<run-id>/primary-flow.webm` | `exit 0`, `naturalWidth > 0`, `>= 5s` progression, `0` console/HTTP `5xx` errors |
| `[Replace: P02]` | `[Replace per project: Zero UI shift across theme switches & zero control overflow]` | `Micro-UX DOM & Video Oracle` | `[Replace: npm run test:e2e -- ux-oracles]` | `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/FINDINGS.md` | `Math.abs(delta) <= 1px`, `CLS === 0`, `scrollWidth <= clientWidth`, `scrollHeight <= clientHeight` |
| `[Replace: P03]` | `[Replace per project: Production runtime fully wired without stubs or split stores]` | `5-Archetype Fitment Audit` | `[Replace: npm run test:contract]` | `[Replace: Fresh contract/AST test receipt on HEAD]` | `0` unreferenced prod modules, `0` split-brain store mismatches, `0` legacy auth bypasses |
| `[Replace: P04]` | `[Replace per project: Hardware / external lab workflow verified on target device]` | `EXTERNAL` | `[Replace: Exact unblock command]` | `[Replace: Lab sign-off receipt / bundle]` | `EXTERNAL` until target hardware command exits `0` on current `HEAD` |

## 2. 5-Archetype Codebase Fitment Verification Table

Unit and mock suites frequently report green while live production pipelines remain disconnected. Verify every archetype below skeptically against live callers, runtime stores, routes, and schemas before declaring any baseline validated.

| Fitment Archetype | What Green Unit Tests Hide | Skeptical Live Verification Method | Required Wired Gate / Proof |
| --- | --- | --- | --- |
| **1. `Unit-Test-Only Islands`** | Modules, helpers, or detectors pass unit tests yet have `0` live non-test production callers. | Run static import/caller-graph grep across production entrypoints and execute the live compiled workflow triggering the symbol. | Caller-graph parity test failing closed when any shipped runtime module has `0` production callers. |
| **2. `Split-Brain Store vs. Runtime`** | Persisted config, settings, or database state saves cleanly in CRUD tests yet fails to drive live runtime execution. | Mutate settings strictly through the UI, reload/restart the live service, and verify live runtime behavior changes accordingly. | End-to-end persistence-to-runtime assertion verifying persisted values alter live execution output (`0` stale-default drift). |
| **3. `Manual-CRUD Stubs Masquerading as Live Pipelines`** | Endpoints return hardcoded or manually seeded rows while the automated processing pipeline remains unwired or stubbed. | Trigger the real end-to-end processing action strictly via UI with zero backdoor seeding and inspect live state transitions + logs. | Zero-stub shrinking allowlist (`unexpected === []` AND `stale === []`) + live compiled-stack pipeline E2E test. |
| **4. `Cross-Layer Contract / Unit-Space / Sidecar-Metadata Math Mismatches`** | Backend, frontend, and sidecar artifacts pass isolated unit tests using conflicting units, coordinate spaces, field names, or schemas. | Execute cross-layer schema/round-trip contract tests comparing serialized payloads and numeric outputs across boundaries. | Shared contract parity test verifying exact field names, unit conversions, and tolerance bounds across every boundary. |
| **5. `Orphaned Unauthenticated Legacy vs. Versioned Route Splits`** | New versioned routes enforce auth cleanly while forgotten legacy routes remain mounted with weak or absent access control. | Enumerate every live mounted route from the running server router and send unauthenticated + wrong-role probes to every endpoint. | Live router inventory test asserting `0` unauthenticated legacy endpoints and strict `401`/`403` enforcement across protected routes. |

## 3. Explicit `EXTERNAL` Gate Registry

Record every check that genuinely requires physical hardware, lab equipment, production credentials, or non-local external infrastructure. Report status honestly as `software-complete; release blocked on EXTERNAL rows` strictly after all local automated and live compiled-stack E2E gates pass on exact `HEAD`.

| Gate ID | Description | Reason Unrunnable Locally | Exact Unblock Command | Owner | Status (`OPEN` / `VERIFIED`) |
| --- | --- | --- | --- | --- | --- |
| `EXT-01` | `[Replace per project: Target hardware / device integration smoke test]` | `[Replace: Physical peripheral unavailable in local dev/CI environment]` | `[Replace: npm run verify:hardware -- --device <id>]` | `[Replace: Hardware / Release Owner]` | `OPEN` |
| `EXT-02` | `[Replace per project: External production credential / live webhook validation]` | `[Replace: Production secrets excluded from local developer workstations]` | `[Replace: npm run verify:external-api -- --env staging]` | `[Replace: Platform Owner]` | `OPEN` |

## 4. Safety Boundary

Never mark an `operator-words*.md` directive, fitment archetype, or `EXTERNAL` gate verified without fresh `HEAD`-matched execution evidence or by substituting mocked unit tests for live production wiring.
