# Live E2E Mechanics, Coverage Breadth & Visual Thresholds

On-demand reference for `auditing-visual-ui`. Load when enforcing numeric layout/usability checks, auditing E2E breadth and fixtures, classifying UI findings, or routing fixes into `@opengsd/gsd-core`.

## 1. Human-Like Interaction, Coverage Breadth & Test Integrity

- **Visible Pointer & Portal Events:** Inject a non-intercepting cursor overlay (`pointer-events: none`), click ripple ring, and paced pointer movement during recorded runs. Drive journeys strictly via UI controls without backend seeding, using full pointer/focus events on headless UI portals.
- **Full-Suite Coverage Breadth:** Report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` alongside pass rates; keep narrow subset loops flagged incomplete until full-suite sweeps pass.
- **Zero Skipped Regressions:** Preserve all existing tests and fail verification if a diff adds `t.skip` or `.skip` on regressions (record genuine non-local checks honestly as `EXTERNAL`).
- **Same-Scenario Fixtures & Continuity:** Source every fixture strictly from the target scenario (zero cross-scenario substitution, frozen frames, or silent synthetic fallbacks on missing real datasets).
  Verify `img.complete && img.naturalWidth > 0`, canvas variance, and `>= 5s` progression.
- **Layer-4 Blind Persona Gate & Fail-Closed Telemetry:** Run bounded Blind Persona UX passes strictly at Layer 4 after L1 unit, L2 preflight smoke, and L3 scripted E2E pass (screenshot-first with strict step/time/retry caps).
  Assert single-browser observer attachment (`recorded_clicks > 0`) before trusting `0` errors or `0s` hesitation, grade null runs as `NOT RUN`, and verify full scrubbed media bundle uploads (videos, screenshots, scorecards, debriefs, `_COMPLETE.json` last).
- **Path A vs. Path B Redesign Split:** Patch broken routes, APIs, and controls inside the current shell via Path A E2E triage; trigger a dedicated `/gsd-ui-phase` contract (`UI-SPEC.md`) for Path B IA and visual shell overhauls.
- **Startup-Gate & Browser-MCP Honesty:** Require explicit verbatim operator approval before adding any blocking startup modal or auth wall (helpers fail loudly on unexpected modals); verify `401`/`403` auth. Classify missing MCPs or `could_not_look` as `NOT RUN`.

## 2. Numeric Layout, Typography, Navigation & Contrast Checks

Verify every audited route, declared theme, viewport, and recording against concrete pass/fail thresholds:

- **Viewport Budget:** Primary working surface `>= 55%` of viewport/column height; dead empty panes `<= 15%`.
- **Theme-Switch Stability:** Snapshot landmark and toolbar rects across all declared themes (`light`, `dark`, `high-contrast`, `forced-colors`); require `Math.abs(delta) <= 1px` and `CLS === 0`.
- **Control Overflow & Horizontal Clipping (`overflow-x-auto`):** Require `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across buttons, tabs, badges, chips, and nav items.
  Inspect narrow rails, cards, and HTML tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`), flagging inner `scrollWidth > clientWidth` clipping.
- **Typography & Copy:** Enforce declared per-role `font-size` ceilings and `>= 12px` chart label floor; flag unintended `...` truncation, mixed formats, monospace prose, and internal jargon in user copy.
- **Navigation Click-Depth & Wayfinding:** Primary destinations in `<= 2` clicks, secondary views in `<= 3` clicks, persistent visible active-route state, and finishing CTAs visible above fold (`ctaRect.bottom <= window.innerHeight`).
- **Accessibility & Effective-Background Contrast:** Relative luminance contrast `>= 4.5:1` for text and `>= 3:1` for borders, focus rings, and icons across default, selected, hover, and disabled states; forced-colors icon visibility; targets `>= 24x24 px`.
- **Proof Freshness:** Complete a `viewport x theme x section` census, tag pre-fix captures `re-verify`, and attach `2x`-`4x` crops for every `P0`/`P1` finding.

## 3. 8-Code Finding Taxonomy & Triage Boundary

Tag every finding in tracked `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/FINDINGS.md` (`F-01`, `F-02`, ...) and map 100% 1:1 in `FIX-PROPOSALS.md` with target files, numeric pass/fail predicate, pixel budget (when relevant), and permanent regression test path:

| Code | Meaning | Default Severity |
| :--- | :--- | :--- |
| `UNWIRED_PROD_PATH` | Production UI control calls a stub, dead handler, or unmounted route. | `P0` |
| `HIDDEN_FEATURE` | Required capability exists only in CLI/API/config with zero visible UI control. | `P0` / `P1` |
| `BROKEN_INTERACTION` | Click, submit, modal, keyboard, or portal flow fails, stalls, or errors. | `P0` / `P1` |
| `USABILITY_CLARITY_DEFECT` | Buried CTA, click-depth `> 2`/`> 3`, theme shift `> 1px`, control overflow, oversized text, or unclear verdict. | `P1` / `P2` |
| `LAYOUT_ROLE_LEAK` | Unauthorized role sees protected controls/data, or layout/`overflow-x-auto` rail clips controls. | `P0` (auth) / `P1` (layout) |
| `E2E_BLIND_SPOT` | Real defect escaped tests due to subset looping, skipped tests, weak assertions, or unwired suite. | `P1` |
| `ENV_HARNESS_ISSUE` | Local build, port bind, fixture setup, or missing browser MCP prevented observation (`NOT RUN`). | `P1` |
| `EXTERNAL_HARDWARE_GATE` | Check genuinely requires non-local hardware, credentials, or external infrastructure. | `EXTERNAL` |

- **Harness Auto-Heal vs. Product Fix:** Auto-heal in test harness strictly for renamed locators on working controls, real-data hydration waits, or ephemeral port collisions.
  Route all broken features, pixel/continuity failures, layout/clipping/theme shifts, deep nav, unexpected modals, and auth errors to product fixes.
- **3-Tier GSD Routing:** Tier 3 (`1-2` files) -> `/gsd-fast`; Tier 2 (`2-5` files / test wiring) -> `/gsd-quick --validate` (`/gsd-quick-batch --validate`) or human-present `--discuss --validate`; unclear -> `/gsd-debug --diagnose`.
  Tier 1 (cross-layer / auth / nav) -> `/gsd-phase` + `--auto` + `--gaps`/`--gaps-only` + `/gsd-audit-fix`. Cap identical-signature retries at `2` and `/gsd-ui-review` polish at max `2` rounds.
