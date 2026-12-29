# Micro-UX Checks, Horizontal Clipping & E2E Integrity Thresholds

On-demand reference for `verifying-live-ui`. Apply all 10 micro-UX checks, numeric thresholds, coverage breadth rules, and triage boundaries on every live UI audit.

## 1. Exact 10 Micro-UX Checks & Numeric Thresholds

1. **Viewport & Region Budget:** Primary working surface occupies `>= 55%` of viewport/column height; dead empty panes without content or CTA occupy `<= 15%`.
2. **Control Overflow, Horizontal Clipping & Typography:**
   - Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` on buttons, tabs, chips, badges, and nav items, with each text node's `Range.getBoundingClientRect()` inside its element rect (`+/- 1px`).
   - **Horizontal `overflow-x-auto` Rail/Table Clipping:** Inspect narrow rails, cards, and HTML tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`) and flag inner `scrollWidth > clientWidth` whenever headers, columns, or controls clip off-edge.
   - Enforce declared per-role `font-size` ceilings and `>= 12px` chart label floor; flag unintended `...` truncation, mixed formats, monospace prose, and internal identifiers in user copy.
3. **Theme-Switch Layout Stability (`CLS === 0`):** Snapshot landmark and toolbar rects across every declared theme (`light`, `dark`, `high-contrast`, `forced-colors`); require `Math.abs(delta) <= 1px` and `CLS === 0`.
4. **Navigation Click-Depth & Wayfinding:** Primary `1 -> N` destinations in `<= 2` clicks, secondary views in `<= 3` clicks, persistent active-route indicator, and finishing CTAs visible above fold (`ctaRect.bottom <= window.innerHeight`).
5. **State, Affordance & Visual Hierarchy:** Clear distinction across enabled, hover, active, focus, disabled, and status pills; zero duplicate controls per region; zero contradictions between summary pills and rendered row counts.
6. **Accessibility & Effective-Background Contrast:** Relative luminance contrast `>= 4.5:1` for text and `>= 3:1` for borders, focus rings, and icons across default, selected, hover, and disabled backgrounds; visible icons in forced-colors mode; targets `>= 24x24 px`.
7. **Media, Same-Scenario Fixtures & Continuity:** Source every fixture and clip strictly from the target scenario (zero cross-scenario substitution or frozen frames); verify `img.complete && img.naturalWidth > 0`, canvas variance, and `>= 5s` progression.
8. **Cross-Section Consistency:** Uniform navigation rails, heading hierarchy, button/chip tokens, modal chrome, formatting, and brand lockup across routes.
9. **Reference-Target Diff:** Compare element-by-element against approved visual targets (toolbar vocabulary, columns, placement, spacing) when reference assets exist.
10. **Proof Integrity & Breadth:** Run a `viewport x theme x section` census, report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios`, tag pre-fix captures `re-verify`, attach `2x`-`4x` crops on `P0`/`P1`, and compare specs vs captures vs claims.

## 2. Coverage Integrity, Startup-Gate & Missing Browser MCP Guards

- **Zero Skipped Regressions:** Fail verification if a diff introduces `t.skip` or `.skip` markers on regression or E2E checks; classify genuine non-local checks honestly as `EXTERNAL`.
- **Fail-Loud Startup Gates & Fail-Closed Auth:** Require explicit verbatim operator approval before adding any blocking startup gate or auth wall (E2E helpers fail loudly on unexpected blocking modals); verify unauthorized routes return `401`/`403` with zero leaked links.
- **Missing Browser MCP = `NOT RUN`:** Classify missing browser MCPs, missing `CHROME_BIN`, or `could_not_look` strictly as `NOT RUN`, keeping sign-off open until live observation succeeds.

## 3. Finding Taxonomy, Harness vs. Product Triage & Tracked Reports

Write tracked reports (`<= 45 KB`/file) to `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/` (`FINDINGS.md`, `FIX-PROPOSALS.md`, `REQUIREMENTS-AUDIT.md`, `BACKLOG.md`; `.planning/ui-reviews/` stays scratch).
Map 100% of finding IDs (`F-01`, `F-02`, ...) 1:1 from `FINDINGS.md` to `FIX-PROPOSALS.md` with target files, numeric pass/fail predicate, pixel budget (for layout edits), and permanent regression test path.

- **8 Finding Codes:** `UNWIRED_PROD_PATH` (`P0`), `HIDDEN_FEATURE` (`P0`/`P1`), `BROKEN_INTERACTION` (`P0`/`P1`), `USABILITY_CLARITY_DEFECT` (`P1`/`P2`), `LAYOUT_ROLE_LEAK` (`P0` auth / `P1` layout), `E2E_BLIND_SPOT` (`P1`), `ENV_HARNESS_ISSUE` (`P1`), `EXTERNAL_HARDWARE_GATE` (`EXTERNAL`).
- **Safe Harness Auto-Heal:** Renamed locator on an intact working control, deterministic real-data hydration wait, or ephemeral port collision.
- **Mandatory Product-Code Fix:** Broken/missing UI feature, failing pixel/continuity or fixture check, theme shift `> 1px`, control or `overflow-x-auto` clipping, oversized typography, click-depth `> 2`/`> 3`, unexpected blocking modal, or auth/contract mismatch.
