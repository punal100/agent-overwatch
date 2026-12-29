# E2E Finding Taxonomy, Convergence Caps & Media Protocol

1-hop reference for `visual-ui-audit`. Use when classifying live E2E findings, enforcing Full-Suite Coverage Breadth, wiring 100%-mapped fix proposals, routing defects into `@opengsd/gsd-core`, or archiving `.cache/e2e-media/<run-id>/` bundles.

## 1. 8-Code Machine-Checkable Finding Taxonomy

Tag every discrepancy in tracked `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/FINDINGS.md` (reserving `.planning/ui-reviews/` strictly for gitignored screenshot scratch cleaned during `/gsd-complete-milestone`) with an explicit sequential ID (`F-01`, `F-02`, ...), severity (`P0` blocker, `P1` high, `P2` polish), and one of these 8 canonical codes:

| Finding Code | Meaning | Default Severity | Required Evidence |
| --- | --- | --- | --- |
| `UNWIRED_PROD_PATH` | Production UI action or route calls a stub, dead handler, or unmounted endpoint (only passing in closure-injected tests). | `P0` | Route, user click, live HTTP/console trace, source file/symbol. |
| `HIDDEN_FEATURE` | Advertised or required capability exists only in backend/CLI/config with zero visible UI entry point. | `P0` / `P1` | Requirement ID, route census, screenshot showing absent control. |
| `BROKEN_INTERACTION` | Live click, form submit, modal, drag/drop, or keyboard flow fails, stalls, throws console errors, or drops state. | `P0` / `P1` | Action sequence, `.cache/e2e-media/<run-id>/` video timestamp, error trace. |
| `USABILITY_CLARITY_DEFECT` | Primary workflow confuses a first-time user, buries the primary CTA, or obscures verdicts/evidence/typed non-pass states. | `P1` / `P2` | Screenshot or `2x`-`4x` crop, `Asked` vs `Observed` gap, clarity failure. |
| `LAYOUT_ROLE_LEAK` | Unauthorized role sees protected navigation/data, or responsive layout (including `overflow-x-auto` rails/tables) clips, overlaps, or overflows controls. | `P0` (auth) / `P1` (layout) | Role/viewport, `401`/DOM capture, inner `scrollWidth > clientWidth` delta, `2x`-`4x` crop. |
| `E2E_BLIND_SPOT` | Real defect escaped scripted E2E due to narrow subset looping, silent `t.skip`/`.skip`, cross-scenario fixture substitution, weak assertions, or unwired suite. | `P1` | Escaped bug ID, `executed_specs / total_specs` ratio, diff or runner config line. |
| `ENV_HARNESS_ISSUE` | Local server startup, test fixture bootstrap, port conflict, or missing browser MCP prevented observation (`could_not_look` = `NOT RUN`). | `P1` | Exact command, stderr/exit code, harness log path. |
| `EXTERNAL_HARDWARE_GATE` | Check genuinely requires non-local hardware, credentials, or external service unavailable in this environment. | `EXTERNAL` | Gate name, reason unrunnable locally, exact unblock command, owner. |

## 2. 3-Tier `@opengsd/gsd-core` Routing of E2E Findings

Every verified finding routes immediately to the exact matching GSD workflow and updates BOTH product code AND permanent E2E regression tests:

- **Tier 1 (`UNWIRED_PROD_PATH`, cross-layer `HIDDEN_FEATURE`, auth `LAYOUT_ROLE_LEAK`, architectural `USABILITY_CLARITY_DEFECT`):** Run `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` (`gsd-plan-checker`) -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work` (confirming `verification.status === "passed"` + `covered_digest`).
- **Tier 2 (Scoped `2-5` file `BROKEN_INTERACTION`, single-view `HIDDEN_FEATURE`, `E2E_BLIND_SPOT` suite wiring):** Run `/gsd-quick --discuss --validate` (or `--full`) or `/gsd-quick-batch --validate` for disjoint findings.
- **Tier 3 (Isolated `1-2` file copy/token/spacing/binding fix):** Run `/gsd-fast` with a permanent regression assertion wired into the primary test runner.
- **Root-Cause Diagnosis & UAT Remediation:** Run `/gsd-debug --diagnose` when an interaction or harness defect has an unclear root cause; run `/gsd-audit-fix` to close verified UAT gaps cleanly.

## 3. Convergence Stop Caps & Zero-Blind-Waves Rule

- **Per-Fix Retry Cap:** Cap retries at **max `2` attempts** per Tier-3 or Tier-2 fix; on failure #2, escalate up one tier or invoke `/gsd-debug --diagnose` / a fresh Planner.
- **Visual-Critic Loop Cap:** Cap visual-critic polish rounds at **max `2` rounds**; escalate unresolved subjective/layout disputes to `/gsd-discuss-phase` or an explicit operator decision.
- **Continuous Merge & Zero-Blind-Waves Stop:** Merge immediately on verified `0 P0 / 0 P1` on current `HEAD`; re-run live E2E on merged `HEAD` before launching Wave `N+1` so multi-wave regressions halt immediately.

## 4. Authentic Human-Like E2E Standard, Coverage Breadth & Media Schema

- **Visible-Cursor & UI-Only Flow Contract:** Inject a non-intercepting visible cursor overlay (`pointer-events: none`), click ripple animation, and paced interpolated pointer movement during recorded browser E2E runs; execute user-journey actions strictly through UI controls with zero database or REST backdoor seeding inside user flows.
- **Full-Suite Coverage Breadth Gate & Zero Silent Skipping:** Report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` alongside every pass rate; require full-suite breadth execution before sign-off so narrow subset loops stay flagged incomplete. Enforce a diff guard rejecting silent `t.skip` / `.skip` additions on regression tests (route non-local checks to `EXTERNAL` rows instead).
- **Same-Scenario Authentic Fixtures, Rendered Pixels & `>= 5s` Continuity:** Source every fixture, clip, or dataset strictly from the target scenario under test (zero cross-scenario substitution and zero frozen static frames). Verify rendered images report `naturalWidth > 0`, verify canvas elements exhibit non-uniform pixel variance, and assert `>= 5s` continuous live stream or state progression (eliminating `1s` static-flash false greens).
- **Pairwise Combinatorial & Cross-Surface DOM Contradiction Probes:** Cover roles, profiles, and resource states (pre-login, multi-role, disabled resources) via a pairwise covering array, and cross-check aggregate status pills/counters against actual rendered table or list row counts and hydration state.
- **Portal Event Fidelity, Startup-Gate Fail-Loud & Browser MCP Readiness:** Use full pointer/focus user-event interaction helpers (pointer-down -> focus -> pointer-up -> click) rather than synthetic single-event clicks on headless UI portal primitives; fail loudly whenever an unrequested blocking startup modal or auth wall appears instead of silently bypassing it (require explicit verbatim operator sign-off before adding any blocking startup gate). Verify an isolated DevTools browser MCP (`live_dom_uat`) and browser automation MCP (`deep_verify`) are live; record `could_not_look` strictly as `NOT RUN`.
- **Local Capture Layout:** Write all screenshots, `2x`-`4x` crops, DOM/a11y snapshots, and video recordings to untracked `.cache/e2e-media/<run-id>/` (mirrored optionally to Drive `<DRIVE_ROOT>/<project>/results/e2e-media/<run-id>/` with `_COMPLETE.json` copied last).
- **Optional 3-Run Majority-Rule UX Video Review:** For complex multi-step or animated flows, record `3` fresh end-to-end runs and require `>= 2/3` clean runs evaluated as a first-time black-box user, citing run index and timestamp for each defect.
- **100% 1:1 Oracle Mapping (`FIX-PROPOSALS.md`):** Map every finding ID in `FINDINGS.md` 1:1 to an entry in `FIX-PROPOSALS.md` specifying: (1) failing numeric constraint & root-cause class, (2) target files and shared token/component fix, (3) pixel budget at the `2` tightest viewports for layout changes, (4) permanent E2E regression test file, and (5) explicit numeric Binary Oracle verified on fresh re-capture.
- **Closure Stamp:** Confirm `git status --short` contains zero tracked binaries and close reports with `Verified against: <captures, files, executed_specs/total_specs, HEAD SHA>`.

## 5. 10-Method Micro-UX Nitpick, `ASKED`/`EXISTS`/`CLAIMED` Triangulation & Self-Healing Boundary

- **3-Way Triangulation:** Compare active specs + verbatim `operator-words*.md` quotes (`ASKED` -- verbatim quotes outrank derived rows) against freshest `.cache/e2e-media/<run-id>/` screenshots/videos + read-only source greps (`EXISTS`) and trackers/prior ledgers (`CLAIMED`, tagging `NEW`, `KNOWN`, `UNVERIFIED`, or `re-verify` when evidence predates a fix commit).
- **4 Core Micro-UX Video & DOM Oracles:**
  1. **Theme-Switch Layout Stability:** Snapshot landmark and toolbar rects across all declared themes (`light`, `dark`, `high-contrast`, `forced-colors`) and assert `Math.abs(after[k] - before[k]) <= 1` (`<= 1px`) and `CLS === 0`.
  2. **Button, Control & Horizontal Scroll-Container Clipping:** Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across buttons, tabs, chips, badges, and nav labels AND inspect narrow rails/tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`) flagging inner `scrollWidth > clientWidth` clipping whenever headers, columns, or controls hide off-edge.
  3. **Typography Role Scale Ceilings & Floors:** Enforce declared per-role `font-size` ceilings (eliminating oversized headings/buttons) and floors (`>= 12px` chart axis ticks/labels) plus clean copy (zero implementation jargon or monospace prose).
  4. **Navigation Click-Depth & Wayfinding:** Assert Primary `1 -> N` reachable in `<= 2` clicks, secondary views in `<= 3` clicks, persistent active-route wayfinding, zero finishing CTAs buried below viewport height, and zero duplicate regional controls.
- **Remaining 6 Nitpick Oracles & 12-Point Requirements Audit:** Enforce primary working surface share `>= 55%` and dead panes `<= 15%`; effective-background luminance contrast (`>= 4.5:1` text, `>= 3:1` borders/focus across default/selected/hover/disabled states, forced-colors icon visibility, `>= 24x24 px` targets); data/media/chart sanity (`naturalWidth > 0`, `>= 5s` progression, same-scenario authentic fixtures); cross-section consistency; reference-target diffs; full `viewport x theme x section` census + `executed_specs / total_specs` + `2x`-`4x` P0/P1 crops; and 12-point written-spec audit written to tracked `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS,REQUIREMENTS-AUDIT,BACKLOG}.md`.
- **Self-Healing vs. Product-Bug Boundary:** Auto-heal in the test harness strictly for renamed selectors on intact visible controls, genuine real-data async hydration waits, or clean ephemeral port/temp-dir collisions; route broken/missing UI features, failing pixel/continuity checks, theme-switch shifts `> 1px`, button/table horizontal clipping (`overflow-x-auto` inner `scrollWidth > clientWidth`), oversized typography, buried/deep navigation (`> 2`/`> 3` clicks), unexpected blocking startup gates, and auth/contract mismatches strictly to product-code fixes via the 3-tier GSD ladder with permanent wired Binary Oracle tests.
