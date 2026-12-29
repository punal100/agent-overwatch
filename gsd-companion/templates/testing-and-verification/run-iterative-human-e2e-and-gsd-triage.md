# Run Iterative Human-Like E2E Probing & GSD Triage

Drop-in operational runbook for `<PROJECT>/docs/how-to/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md`. Execute this probing loop against the live compiled stack before wave merges, UI overhauls, and release sign-offs.

## 1. End-to-End Probing & Self-Healing Loop

Run every pass in strict order on exact current `HEAD`:

1. **Boot the Live Compiled Stack (Build Freshness & Browser Tool Check):**
   - Start the real compiled backend and built frontend bundle over live HTTP/WebSocket routes on ephemeral per-run test ports without closure-injected mocks substituting for production handlers.
   - Verify local launchers compare source and lockfile mtimes against built artifacts and rebuild stale bundles automatically before running probes.
   - Verify browser tools (`live_dom_uat` isolated DevTools MCP, `deep_verify` browser automation MCP, and `CHROME_BIN` for `ui_interaction_capture` when opted in) are live; classify `could_not_look` or missing browser MCP strictly as `NOT RUN`.
   - Confirm clean startup logs, expected health endpoints, and zero untracked `.cache/` fixture dependencies required for boot.

2. **Execute Primary `1 -> N`, Coverage Breadth, Exploratory, Pairwise & Cross-Surface Probes:**
   - **Primary `1 -> N` Journeys First:** Exercise every core workflow listed in [`README.md`](README.md) (happy paths + error-recovery loops) ahead of secondary settings/admin views; keep synthetic sandboxes strictly in a test-harness role.
   - **Full-Suite Coverage Breadth:** Report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` alongside every pass rate; keep narrow subset loops flagged incomplete until full-suite sweeps pass.
   - **Autonomous Exploratory Navigation:** Crawl every route, tab, modal, drawer, popover, menu, and form control using full pointer/focus user-event sequences (pointer-down -> focus -> pointer-up -> click) on headless UI portals.
   - **Pairwise Role/State Matrix & DOM Reconciliation:** Cover pre-login, multi-role, theme, viewport, and disabled-resource combinations via a pairwise covering array, and reconcile summary status pills against actual rendered table or list row counts.

3. **Harvest Local Viewable Media (`.cache/e2e-media/<run-id>/`):**
   - Inject a non-intercepting visible DOM cursor overlay SVG (`pointer-events: none`), click ripple ring, and paced interpolated pointer movement during recorded runs.
   - Write full-frame `.png` screenshots, `2x`-`4x` crops for dense controls or P0/P1 defects, `.webm`/`.mp4` recordings, DOM/a11y snapshots, and a JSON run manifest (`executed_specs`, `total_specs`, `tested_scenarios`, `declared_scenarios`) into untracked `.cache/e2e-media/<run-id>/`.
   - Confirm every capture file is non-empty and verify `git status --short` lists zero tracked media binaries.

4. **Enforce Authentic E2E, Coverage Integrity & Numeric Micro-UX Thresholds:**
   - **UI-Only Flows & Same-Scenario Fixtures:** Drive journeys strictly through visible UI controls without database/REST backdoor seeding; source every fixture, clip, and dataset strictly from the target scenario under test (zero cross-scenario substitution and zero frozen static frames).
   - **Zero Skipped Regressions:** Fail verification when a diff adds `t.skip` or `.skip` markers on regression or E2E checks (classify genuine non-local checks honestly as `EXTERNAL`).
   - **Rendered Media & `>= 5s` Continuity:** Assert `img.complete && img.naturalWidth > 0`, non-uniform canvas pixel variance, and `>= 5s` continuous live stream or state progression.
   - **Theme-Switch Stability (`CLS === 0`):** Snapshot landmark and toolbar rects across all declared themes; assert `Math.abs(after[k] - before[k]) <= 1` (`<= 1px`) and `CLS === 0`.
   - **Control Overflow & Horizontal Scroll-Container Clipping (`overflow-x-auto`):** Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across buttons, tabs, badges, chips, and nav items, AND inspect narrow rails, cards, and HTML tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`), flagging inner `scrollWidth > clientWidth` clipping whenever headers, columns, or controls hide off-edge.
   - **Typography, Click-Depth & Startup Gates:** Enforce declared per-role `font-size` ceilings (`>= 12px` chart labels), click-depth `<= 2` Primary / `<= 3` Secondary with active-route wayfinding and visible finishing CTAs, and fail loudly on unexpected blocking startup modals (require verbatim operator approval before adding any blocking startup gate).

5. **Classify Every Defect Using the 8-Code Finding Taxonomy:**

| Finding Code | Meaning | Default Severity | Required Evidence |
| :--- | :--- | :--- | :--- |
| `UNWIRED_PROD_PATH` | Production UI action or route calls a stub, dead handler, or unmounted endpoint. | `P0` | Route, click trace, live HTTP/console log, source file/symbol. |
| `HIDDEN_FEATURE` | Advertised or required capability exists only in CLI/API/config with zero visible UI control. | `P0` / `P1` | Requirement ID, route census, screenshot proving absent entry point. |
| `BROKEN_INTERACTION` | Click, submit, modal, keyboard, or portal flow fails, stalls, errors, or drops state. | `P0` / `P1` | Steps, `.cache/e2e-media/<run-id>/` video timestamp, console/network trace. |
| `USABILITY_CLARITY_DEFECT` | Buried CTA, click-depth `> 2`/`> 3`, control overflow, theme shift `> 1px`, oversized typography, or obscured verdicts. | `P1` / `P2` | Screenshot or `2x`-`4x` crop, numeric delta, video timestamp. |
| `LAYOUT_ROLE_LEAK` | Unauthorized role sees protected controls/data, or responsive layout (`overflow-x-auto` rails/tables) clips or overlaps controls. | `P0` (auth) / `P1` (layout) | Role/viewport, `401`/`403` trace, inner `scrollWidth > clientWidth` delta, `2x`-`4x` crop. |
| `E2E_BLIND_SPOT` | Real regression escaped E2E due to subset looping, skipped tests, fixture substitution, weak assertions, or unwired suite. | `P1` | Escaped finding ID, `executed_specs / total_specs` ratio, runner/CI gap. |
| `ENV_HARNESS_ISSUE` | Local build, port bind, fixture setup, or missing browser MCP prevented observation (`could_not_look` = `NOT RUN`). | `P1` | Exact command, stderr, exit code, harness log. |
| `EXTERNAL_HARDWARE_GATE` | Verification genuinely requires non-local hardware, credentials, or lab infrastructure. | `EXTERNAL` | Gate ID, reason unrunnable locally, exact unblock command, owner. |

6. **Apply the Harness Auto-Heal vs. Product-Bug Boundary:**

| Failure Signature | Classification | Permitted Action |
| :--- | :--- | :--- |
| Accessible selector or test-ID renamed on an intact, visibly working control | **Safe to Auto-Heal in Test Harness** | Update locator to stable semantic role/accessible-name query and log the heal in the run manifest. |
| Genuine async hydration wait on verified real backend data | **Safe to Auto-Heal in Test Harness** | Replace fixed sleeps with deterministic state/network readiness wait bounded by explicit timeout. |
| Clean ephemeral port or temp-dir startup collision in test bootstrap | **Safe to Auto-Heal in Test Harness** | Allocate isolated ephemeral port/temp directory and retry startup cleanly once. |
| Broken/missing UI feature, unwired handler, `HIDDEN_FEATURE`, failing pixel/continuity or fixture check, theme shift `> 1px`, control or `overflow-x-auto` clipping, oversized typography, click-depth `> 2`/`> 3`, unexpected blocking modal, or auth/contract mismatch | **Mandatory Product-Code Fix** | Route through the 3-tier `@opengsd/gsd-core` ladder to fix product code + add a permanent wired regression test. |

7. **Route Fixes Through `@opengsd/gsd-core` & Enforce Bounds (`verifying-live-ui`, `improving-autonomously`):**
   - **Tier 3 (`1-2` files):** `/gsd-fast` with a permanent wired regression test.
   - **Tier 2 (`2-5` files / single-view / E2E wiring):** Unattended `/gsd-quick --validate` (`/gsd-quick-batch --validate`), reserving interactive `/gsd-quick --discuss --validate` (`--full`) for human-present sessions.
   - **Tier 1 (cross-layer / auth / navigation redesign):** `/gsd-phase "<title>"` (or `--insert <N>`) -> `--auto` pipeline + `--gaps` / `--gaps-only` / `/gsd-audit-fix --max 10 --severity all`.
   - **Unclear Root Cause:** `/gsd-debug --diagnose` before patching.
   - **Fix Failures Before Broad Sweeps & Caps:** Land root-cause patches + wired tests BEFORE re-running broad multi-minute E2E sweeps; require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`); re-run full-breadth live E2E on merged `HEAD` before starting the next wave; cap `/gsd-ui-review` polish at **max `2` rounds** (merge at `0 P0 / 0 P1`) and identical-signature fix retries at **max `2`**.

## 2. Companion Audit Outputs

- Pair with [`ui-ux-nitpick-and-requirements-audit.md`](ui-ux-nitpick-and-requirements-audit.md) to write tracked Markdown reports under `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS,REQUIREMENTS-AUDIT,BACKLOG}.md` (`.planning/ui-reviews/` stays gitignored scratch).
- Record directive proofs and `EXTERNAL` rows in [`operator-word-verification-methods.md`](operator-word-verification-methods.md).

## 3. Safety Boundary

Never weaken pass assertions, add `t.skip`/`.skip` on regressions, substitute cross-scenario or frozen fixtures, treat `could_not_look` as passing, seed backend state to bypass UI flows, or silently dismiss unexpected blocking startup modals.
