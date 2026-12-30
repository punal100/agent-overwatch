# Layered QA Pyramid, Fail-Closed Telemetry & Path A/B Split

On-demand reference for `verifying-live-ui`. Sequence deterministic verification before exploratory blind personas, validate observer and oracle integrity fail-closed, isolate via capabilities, and separate functional fixes from visual redesign.

## 1. 4-Layer Verification Pyramid (Blind Persona at Layer 4 Only)

Run verification strictly bottom-up so fast deterministic checks catch wiring, contract, and runtime faults in seconds before any exploratory persona runs:

1. **Layer 1 -- Unit & Contract Gates (`seconds`):** Execute fast unit, schema, and API contract suites fail-fast (bail on first failure) using real deterministic fixtures.
2. **Layer 2 -- Backend & Hardware Preflight Smoke (`< 30s`):** Verify required services, hardware capabilities, real dataset paths, and `HTTP 2xx` responses on primary endpoints before booting multi-minute browser suites. Abort immediately on precondition failure.
3. **Layer 3 -- Deterministic Compiled-Stack Browser E2E (`minutes`):** Execute scripted `Primary 1 -> N` journeys over real HTTP/WebSocket routes with visible pointer actionability and failure trace retention.
   Attach strict console, page-error, and unexpected `HTTP 4xx`/`5xx` response failure listeners on every journey.
4. **Layer 4 -- Bounded Blind Persona UX Polish (ONLY After L1-L3 Pass):** Run a naive-user exploratory persona strictly for usability polish and post-run debrief interviews once L1-L3 pass on `HEAD`.
   Enforce strict step, wall-clock, and identical-retry caps, and rely on screenshot-first visual perception rather than repeatedly dumping and re-reading massive accessibility-tree snapshots.

## 2. Fail-Closed Telemetry & Oracle Integrity

Validate every measurement instrument before accepting a green or zero-defect report:

- **Observer Attachment Assertion (`recorded_clicks > 0`):** Attach the observer/recorder to the exact driven browser debugging endpoint and require `recorded_clicks > 0` before trusting `0` errors or `0s` hesitation.
  Classify `clicks === 0` runs strictly as `TELEMETRY_DETACHED` / `NOT RUN`.
- **Null Score Equals `NOT RUN` (Zero False Credit):** Grade missing, empty, or `null` runtime inspection scores strictly as `NOT RUN` with `0` accuracy/recall credit rather than defaulting to `"fail"`.
- **Real Dataset Fixtures (Zero Silent Synthetic Fallbacks):** Fail closed with an explicit error whenever real test media or dataset directories are missing or misconfigured, rather than synthesizing placeholder assets.
- **Repo `.cache/` Artifact Storage:** Write all recordings, screenshots, scorecards, and debrief logs under repo-local `.cache/e2e-media/<run-id>/` rather than ephemeral provider scratch folders.
  Mirror complete scrubbed media bundles at closeout.

## 3. Capability-Based Isolation

Enforce blind-testing isolation mechanically through environment capabilities rather than prose restrictions:

- Launch blind personas inside a separate workspace root with scoped read/write permissions and dedicated browser MCP endpoints attached strictly to the test target.
- Keep source repositories, internal implementation docs, and global user profiles outside the blind workspace capability boundary.

## 4. Path A (Functional E2E Wiring) vs. Path B (UI/IA Redesign)

Keep functional defect repair distinct from visual architecture overhaul:

- **Path A -- Functional E2E Wiring:** Use L1-L3 E2E and targeted triage to fix broken routes, API errors, state hydration, auth, and control handlers inside the current UI shell.
- **Path B -- Information Architecture & Visual Shell Redesign:** Recognize that E2E and blind QA runs inside an unchanged cluttered shell only yield surgical bug patches while leaving navigation and visual ergonomics intact.
  When the shell itself is convoluted, launch a dedicated `/gsd-ui-phase` design contract (`UI-SPEC.md`) to redesign layout hierarchy, navigation, and density before running fresh E2E verification.

## 5. Safety Boundary

Never report `0` errors or improved UX deltas from a detached observer (`clicks === 0`), null scorecard, or synthetic placeholder fallback.
