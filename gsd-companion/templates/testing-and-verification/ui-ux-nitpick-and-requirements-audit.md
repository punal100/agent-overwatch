# UI/UX Micro-Nitpick & 12-Point Requirements Audit Playbook

Drop-in operational playbook for `<PROJECT>/docs/how-to/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md`. Use this method to audit live UI screenshots, visible-cursor E2E videos, themes, viewports, and written UI/UX specifications with deterministic numeric Binary Oracles.

## 1. Core Principle: 3-Way Triangulation (`ASKED` vs. `EXISTS` vs. `CLAIMED`)

Cross-check three independent sources of truth on exact current `HEAD` and report every disagreement first:

1. **`ASKED`:** Active UI/UX specifications, design-token contracts, `UI-SPEC.md`, and verbatim `docs/reference/requirements/operator-words*.md` quotes. Verbatim operator directives outrank derived requirement rows whenever they conflict.
2. **`EXISTS`:** Freshest full-frame rendered screenshots, `2x`-`4x` zoomed crops, visible-cursor E2E videos inside `.cache/e2e-media/<run-id>/`, live DOM metrics, and read-only source greps (verifying labels, accessible names, theme tokens, and brand strings that stills alone leave ambiguous).
3. **`CLAIMED`:** Trackers, checklist `[x]` marks, `SUMMARY.md`, `VERIFICATION.md`, `UI-REVIEW.md`, and prior audit ledgers. Treat prior ledgers strictly as coverage maps (tagging findings `KNOWN` vs. `NEW`), verifying every claimed pass directly against fresh `EXISTS` evidence.

## 2. Pre-Audit Parameter Sheet

Fill in these parameters before opening captures so coverage gaps and stale proofs surface immediately:

| Parameter | Project Value |
| --- | --- |
| Primary viewport | `[Replace per project: e.g., 1440x900]` |
| Full viewport matrix | `[Replace per project: e.g., 1920x1080, 1440x900, 1280x720, 768x1024]` |
| Declared themes | `[Replace per project: e.g., light, dark, high-contrast, forced-colors]` |
| Audited routes / sections | `[Replace per project: Primary 1 -> N routes + secondary views]` |
| Suite breadth ratios | `[Replace per project: executed_specs / total_specs ; tested_scenarios / declared_scenarios]` |
| Fix-closure commit SHA & UTC timestamp | `[Replace per project: <short-sha> @ YYYY-MM-DDTHH:MM:SSZ]` |
| Local media bundle path | `.cache/e2e-media/<run-id>/` |
| Tracked report output directory | `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/` |

## 3. All 10 Mandatory Micro-UX Nitpick Methods

Apply every method below to every audited screen, declared theme, viewport, and recorded E2E video:

1. **Region & Viewport Budget:**
   - Measure the rendered bounding rectangle of the primary working surface (canvas, workspace, feed, table, or editor) divided by viewport/column height; require `primarySurface / column >= 0.55` (`>= 55%` height share) unless an explicit spec states otherwise.
   - Sum stacked chrome height (top bars, sub-navs, toolbars, status strips), count toolbar rows, count duplicate help/readiness widgets, and flag any dead empty pane occupying `> 15%` of screen area with zero content and zero actionable CTA.

2. **Text Overflow, Horizontal Scroll-Container Clipping, Typography Scale & Copy:**
   - Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` on every button, tab, badge, chip, and nav label, and verify every non-empty text node's `Range.getBoundingClientRect()` stays inside `el.getBoundingClientRect()` (`+/- 1px`) with zero unintended wrapping collapse or clipped glyphs.
   - **Horizontal Scroll-Container Clipping Oracle:** Inspect narrow rails, cards, and HTML tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`) containers and flag inner `scrollWidth > clientWidth` whenever headers, data columns, or interactive controls clip off-edge behind horizontal scroll wrappers.
   - Enforce per-role typography scale ceilings and floors (headings, section titles, toolbar controls, body copy, table cells, chart labels `>= 12px`) so oversized display headings or giant buttons stop breaking layout rhythm and micro-labels stay legible.
   - Flag unexpected `...` truncation, mid-word breaks, hyphen splits, rails wrapping labels onto `3+` lines, walls of modal prose, implementation jargon leaking into user copy (internal identifiers, CLI flags, raw stage names), mixed casing/date/unit formats, and prose set in monospace.

3. **Theme-Switch Layout Stability (`CLS === 0`):**
   - Snapshot bounding rectangles (`x`, `y`, `width`, `height`) of shell landmarks (`header`, `nav`, `main`, `aside`), active toolbar controls, and primary CTAs before and after switching between every pair of declared themes (light, dark, high-contrast, forced-colors).
   - Assert `Math.abs(after[k] - before[k]) <= 1` (`delta <= 1px`) and `CLS === 0`; reserve uniform border widths, focus-ring offsets, font weights, and icon box sizes across all themes so switching themes causes zero jitter.

4. **Navigation Ergonomics, Click-Depth & Wayfinding:**
   - Measure live interaction click-depth from default landing view: require Primary `1 -> N` actions reachable in `<= 2` clicks and secondary admin/settings actions reachable in `<= 3` clicks.
   - Verify persistent visible active-route state, clear breadcrumb or parent-context wayfinding, task-ordered workflow grouping matching `Primary 1 -> N`, and zero finishing CTAs buried below scroll overflow (`ctaRect.bottom <= window.innerHeight`).

5. **State, Affordance & Visual Hierarchy:**
   - Verify enabled, hover, active, focus, disabled, and ghost states are immediately distinguishable across every theme.
   - Verify non-interactive status pills are visually distinct from clickable buttons (different shape, weight, or elevation).
   - Flag duplicate controls or duplicate labels inside one region, contradictory on-screen verdicts (header badge vs. table row count or summary text), and permanently lit alarm badges that desensitize operators.

6. **Accessibility & Effective-Background Contrast:**
   - Compute relative luminance contrast `(L_light + 0.05) / (L_dark + 0.05)` against the *effective* rendered background of default, selected, hover, and disabled rows/controls: require `>= 4.5:1` for normal text and `>= 3:1` for borders, focus rings, icons, and large controls.
   - Verify icon-only buttons, chevrons, and dividers remain visibly rendered under high-contrast and forced-colors modes (`currentColor` / explicit stroke).
   - Enforce interactive target size floor `>= 24x24 px`, chart axis/tick label floor `>= 12px`, and visible label inclusion inside each control's computed accessible name.

7. **Data, Media, Same-Scenario Fixtures & Chart Sanity:**
   - Verify every rendered `<img>` reports `img.complete && img.naturalWidth > 0`, canvas surfaces exhibit non-uniform pixel variance (zero blank or solid black frames), and live streams/animations show `>= 5s` continuous progression.
   - Enforce the **Same-Scenario Authentic Fixture Rule:** verify every test fixture, media clip, and dataset originates authentically from the target scenario under test (zero cross-scenario fixture substitution and zero frozen static frames).
   - Check chart axis ranges, tick intervals, axis label clipping, legend overlap, and fixture realism.

8. **Cross-Section Consistency:**
   - Audit uniformity across routes for navigation rails, heading hierarchy, button/chip token mapping, modal widths/scrims/close affordances, numeric/date/unit formatting, and a single consistent brand lockup.

9. **Reference-Target Diff:**
   - When approved visual reference targets exist, perform an element-by-element comparison across toolbar vocabulary, table columns, control placement, and spacing density, calling out silent vocabulary or hierarchy drift.

10. **Proof Integrity, Full-Suite Breadth & Evidence Discipline:**
    - Run a full `viewport x theme x section` coverage census AND report **Full-Suite Coverage Breadth** (`executed_specs / total_specs` and `tested_scenarios / declared_scenarios`), marking every uncaptured cell `UNVERIFIED` and treating `could_not_look` strictly as `NOT RUN`.
    - Enforce a **zero silent test-skipping diff guard** (`t.skip` / `.skip` rejected on regressions).
    - Compare capture timestamps against the fix-closure commit SHA; tag any defect seen only in pre-fix captures as `re-verify` rather than confirmed current.
    - Back every `P0` or `P1` defect with a `2x`-`4x` nearest-neighbor crop, numeric DOM/luminance measurement, video timestamp, or exact source line; credit working patterns worth preserving; state honest limits of still images versus recorded live videos; keep observed facts cleanly separated from inferred causes.

## 4. 12-Point Requirements Self-Audit

Audit written UI/UX specs and requirement documents as code under review across all 12 checks:

| # | Check | Core Audit Question | Typical Defect to Surface |
| --- | --- | --- | --- |
| `1` | Topology | Does each normative UI rule have one canonical owner? | Same layout threshold duplicated with drift across multiple files |
| `2` | Supersession | Are retired screen or navigation rules cleanly removed from active normative rows? | Superseded layout descriptions left active alongside current specs |
| `3` | Numeric Conflicts | Do all documents agree on every shared pixel, ratio, or timing number? | Nav bar defined as `48px` in one doc, `44px` in another, `38px` in code |
| `4` | Checkability | Does every requirement state an objective Binary Oracle? | Subjective prose (`"clean"`, `"polished"`) with zero measurable threshold |
| `5` | Granularity | Is each requirement atomic enough to verify cleanly? | Single bundled row packing `10+` unrelated clauses blocks honest sign-off |
| `6` | Rule Tensions | Do competing rules declare an explicit tie-break? | Compact-by-default chrome conflicting with zero-buried-controls rule |
| `7` | Spec Gaps | Are empty states, error states, min-heights, units, dates, modals, and shortcuts specified? | Undocumented empty-state CTA or modal dismissal contract |
| `8` | Engineering-Note Pollution | Are ad-hoc bug-fix notes kept out of the canonical visual-system contract? | Patch narratives mixed into design-token tables |
| `9` | `HEAD` Currency | Does each spec match current `HEAD` routes, labels, and layout? | Spec references renamed sections or stale commit SHAs |
| `10` | Design-Source Verifiability | Can any reviewer verify approved target references from tracked assets? | Referenced mockups missing or unreachable from the workspace |
| `11` | Closed vs. Evidence | Does every `[x]` closed UI row have current `HEAD` screenshot/video proof? | Checked-off requirement contradicted by latest capture |
| `12` | Verbatim Operator-Quote Coverage | Is every verbatim UI complaint in `operator-words*.md` mapped to a testable rule? | Operator ergonomics complaint logged in prose with zero automated check |

## 5. Systematic Fix Derivation, Binary Oracle Contract & Pixel Budgets

Derive every fix deterministically rather than brainstorming ad-hoc patches:

1. **State the Failing Numeric Constraint:** Quote exact observed vs. required metric (height share `32%` vs. `>= 55%`, theme shift `6px` vs. `<= 1px`, click-depth `4` vs. `<= 2`, rail table `scrollWidth 420 > clientWidth 310`).
2. **Identify the Root-Cause Class:** Classify as layout priority, shared component default, theme/token mapping, typography scale, navigation hierarchy, copy formatting, or spec conflict.
3. **Fix the Shared Token or Component:** Resolve the defect once at the shared token, layout primitive, or component layer so all affected routes stay aligned.
4. **Declare an Assertable Binary Oracle:** Every fix entry MUST state an explicit machine-checkable pass/fail predicate using numeric comparisons (`Math.abs(delta) <= 1px`, `scrollWidth <= clientWidth`, `primarySurface / column >= 0.55`, `clickDepth <= 2`, `contrast >= 4.5`, `0` regex matches, command exits non-zero on regression).
5. **Prove Layout Pixel Budgets:** For shell, toolbar, or viewport-share fixes, include a pixel budget table summing exact component heights at the `2` tightest supported viewports (confirming every component + primary working surface `>= 55%` fits cleanly within viewport height).
6. **Verify 100% Finding-to-Fix Coverage by Script:** Extract every sequential finding ID (`F-01`, `F-02`, ...) from `FINDINGS.md` and assert via script that 100% appear 1:1 in `FIX-PROPOSALS.md` with a Binary Oracle and wired regression test path.

## 6. Tracked Output Layout (`docs/audits/ui-reviews/YYYY-MM-DD-<scope>/`)

Write raw UTF-8 Markdown files (`<= 45 KB` per file) into tracked `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/` (or the active phase directory, reserving `.planning/ui-reviews/` strictly for gitignored screenshot scratch cleaned during `/gsd-complete-milestone`), keeping all `.png`, `.webm`, and `.mp4` binaries strictly inside untracked `.cache/e2e-media/<run-id>/`:

- `FINDINGS.md` -- Verdict, coverage matrix + breadth ratios (`executed_specs / total_specs`, `tested_scenarios / declared_scenarios`), severity counts, credit list, honest limits, and sequential finding table (`| ID | Sev | Code | Status | Finding (Observed + Numbers) | Evidence (.cache/e2e-media/ file & timestamp) | Rule Violated |`).
- `FIX-PROPOSALS.md` -- 100% 1:1 mapping from every finding ID to target file/symbol, shared token/component fix, pixel budget (for layout changes), permanent E2E regression test path, and exact numeric Binary Oracle.
- `REQUIREMENTS-AUDIT.md` -- Results of the 12-point requirements self-audit plus `operator-words*.md` quote -> rule -> live verdict table.
- `BACKLOG.md` -- Impact-ordered remediation queue (`Tier 0` blocking/blind -> `Tier 1` visible violations -> `Tier 2` consistency -> `Tier 3` spec hygiene) routed to the 3-tier `@opengsd/gsd-core` ladder.

## 7. Safety Boundary

Never commit screenshot or video binaries into `docs/audits/ui-reviews/`, mix unverified inferences into observed facts, or close a UI finding without a passing numeric Binary Oracle captured on fresh current `HEAD`.
