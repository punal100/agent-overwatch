# UI/UX Micro-Check & 12-Point Requirements Audit Playbook

Drop-in operational playbook for `<PROJECT>/docs/how-to/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md`. Audit live UI screenshots, visible-cursor E2E videos, themes, viewports, and written UI/UX specifications using deterministic numeric pass/fail thresholds.

## 1. Core Principle: 3-Way Triangulation (`ASKED` vs. `EXISTS` vs. `CLAIMED`)

Cross-check three independent sources of truth on exact current `HEAD` and report every disagreement first:

1. **`ASKED`:** Active UI/UX specifications, design-token contracts, `UI-SPEC.md`, and verbatim `docs/reference/requirements/operator-words*.md` quotes (verbatim operator directives outrank derived rows).
2. **`EXISTS`:** Freshest full-frame rendered screenshots, `2x`-`4x` zoomed crops, visible-cursor E2E videos inside `.cache/e2e-media/<run-id>/`, live DOM metrics, and read-only source greps.
3. **`CLAIMED`:** Trackers, checklist `[x]` marks, `SUMMARY.md`, `VERIFICATION.md`, `UI-REVIEW.md`, and prior audit ledgers (treated strictly as coverage maps tagging `KNOWN` vs. `NEW`).

## 2. Pre-Audit Parameter Sheet

| Parameter | Project Value |
| :--- | :--- |
| Primary viewport | `[Replace per project: 1440x900]` |
| Full viewport matrix | `[Replace per project: 1920x1080, 1440x900, 1280x720, 768x1024]` |
| Declared themes | `[Replace per project: light, dark, high-contrast, forced-colors]` |
| Audited routes / sections | `[Replace per project: Primary 1 -> N routes + secondary views]` |
| Suite breadth ratios | `[Replace per project: executed_specs / total_specs ; tested_scenarios / declared_scenarios]` |
| Fix-closure commit SHA & UTC timestamp | `[Replace per project: <short-sha> @ YYYY-MM-DDTHH:MM:SSZ]` |
| Local media bundle path | `.cache/e2e-media/<run-id>/` |
| Tracked report output directory | `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/` |

## 3. All 10 Micro-UX Checks

Apply every check below to every audited screen, declared theme, viewport, and recorded E2E video:

1. **Region & Viewport Budget:** Primary working surface occupies `>= 55%` of viewport/column height (`primarySurface / column >= 0.55`); sum stacked chrome height and flag dead empty panes occupying `> 15%` with zero content and zero actionable CTA.
2. **Text Overflow, Horizontal Scroll-Container Clipping, Typography & Copy:**
   - Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` on every button, tab, badge, chip, and nav label, with each non-empty text node's `Range.getBoundingClientRect()` inside its element rect (`+/- 1px`).
   - **Horizontal Scroll-Container Clipping (`overflow-x-auto`):** Inspect narrow rails, cards, and HTML tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`) and flag inner `scrollWidth > clientWidth` whenever headers, columns, or controls clip off-edge.
   - Enforce declared per-role `font-size` ceilings and `>= 12px` chart label floor; flag unintended `...` truncation, mixed formats, monospace prose, and internal jargon in user copy.
3. **Theme-Switch Layout Stability (`CLS === 0`):** Snapshot bounding rects of landmarks and toolbar controls across every pair of declared themes; assert `Math.abs(after[k] - before[k]) <= 1` (`<= 1px`) and `CLS === 0`.
4. **Navigation Click-Depth & Wayfinding:** Primary `1 -> N` actions reachable in `<= 2` clicks, secondary views in `<= 3` clicks, persistent visible active-route state, and finishing CTAs visible inside viewport height (`ctaRect.bottom <= window.innerHeight`).
5. **State, Affordance & Visual Hierarchy:** Clear distinction across enabled, hover, active, focus, disabled, and non-interactive status pills; zero duplicate regional controls; zero contradictions between summary pills and rendered row counts.
6. **Accessibility & Effective-Background Contrast:** Compute relative luminance contrast `(L_light + 0.05) / (L_dark + 0.05)` against effective rendered backgrounds across default, selected, hover, and disabled states (`>= 4.5:1` text, `>= 3:1` borders/focus/icons); visible icons in forced-colors mode; interactive targets `>= 24x24 px`.
7. **Data, Media, Same-Scenario Fixtures & Chart Sanity:** Assert `img.complete && img.naturalWidth > 0`, non-uniform canvas pixel variance, `>= 5s` continuous live progression, and same-scenario authentic fixtures (zero cross-scenario substitution and zero frozen static frames); check chart axes and legends.
8. **Cross-Section Consistency:** Uniform navigation rails, heading hierarchy, button/chip tokens, modal chrome, formatting, and brand lockup across routes.
9. **Reference-Target Diff:** Element-by-element comparison against approved visual references when tracked targets exist.
10. **Proof Integrity & Full-Suite Coverage Breadth:** Complete a `viewport x theme x section` census, report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios`, enforce zero skipped regressions (`t.skip`/`.skip`), treat `could_not_look` as `NOT RUN`, tag pre-fix captures `re-verify`, and attach `2x`-`4x` crops on every `P0`/`P1`.

## 4. 12-Point Requirements Self-Audit

| # | Check | Core Audit Question | Typical Defect to Surface |
| :--- | :--- | :--- | :--- |
| `1` | Topology | Does each normative UI rule have one canonical owner? | Same layout threshold duplicated with drift across files |
| `2` | Supersession | Are retired screen or navigation rules cleanly removed? | Superseded layout rules left active alongside current specs |
| `3` | Numeric Conflicts | Do all documents agree on every pixel, ratio, or timing number? | Nav height listed differently across docs and code |
| `4` | Checkability | Does every requirement state a measurable pass/fail threshold? | Subjective prose (`"clean"`, `"polished"`) with no threshold |
| `5` | Granularity | Is each requirement atomic enough to verify cleanly? | Single row packing `10+` unrelated clauses |
| `6` | Rule Tensions | Do competing rules declare an explicit tie-break? | Compact chrome conflicting with visible-controls rule |
| `7` | Spec Gaps | Are empty, error, min-height, unit, date, modal, and shortcut states specified? | Undocumented empty-state CTA or modal close behavior |
| `8` | Note Pollution | Are patch narratives kept out of canonical visual contracts? | Bug-fix diaries mixed into design-token tables |
| `9` | `HEAD` Currency | Does each spec match current `HEAD` routes, labels, and layout? | Spec references renamed sections or stale SHAs |
| `10` | Target Verifiability | Can reviewers inspect approved reference targets from tracked files? | Missing or unreachable mockups |
| `11` | Closed vs. Evidence | Does every `[x]` closed UI row have current-`HEAD` capture proof? | Checked-off requirement contradicted by latest capture |
| `12` | Operator-Quote Coverage | Is every verbatim UI directive in `operator-words*.md` mapped to a check? | Logged UX complaint with zero automated check |

## 5. Systematic Fix Derivation & Pixel Budgets

1. **State the Failing Numeric Constraint:** Quote exact observed vs required metric (height share `32%` vs `>= 55%`, theme shift `6px` vs `<= 1px`, click-depth `4` vs `<= 2`, rail table `scrollWidth 420 > clientWidth 310`).
2. **Fix Shared Tokens or Primitives:** Resolve layout, theme, typography, or navigation defects once at the shared token or component layer.
3. **Declare an Executable Pass/Fail Predicate:** Every fix states a concrete machine-checkable assertion (`Math.abs(delta) <= 1px`, `scrollWidth <= clientWidth`, `primarySurface / column >= 0.55`, `clickDepth <= 2`, `contrast >= 4.5`).
4. **Prove Layout Pixel Budgets:** Include a pixel budget table summing exact component heights at the `2` tightest supported viewports confirming primary working surface `>= 55%`.
5. **Check 100% Finding-to-Fix Mapping:** Verify every sequential ID (`F-01`, `F-02`, ...) from `FINDINGS.md` appears 1:1 in `FIX-PROPOSALS.md` with a numeric predicate and permanent wired test path.

## 6. Tracked Output Layout (`docs/audits/ui-reviews/YYYY-MM-DD-<scope>/`)

Write raw UTF-8 Markdown files (`<= 45 KB`/file) into tracked `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/` (`.planning/ui-reviews/` stays gitignored scratch), keeping all `.png`, `.webm`, and `.mp4` binaries strictly inside untracked `.cache/e2e-media/<run-id>/`:

- `FINDINGS.md` -- Verdict, coverage matrix + breadth ratios, severity counts, credit list, honest limits, and sequential finding table (`| ID | Sev | Code | Status | Finding | Evidence | Rule Violated |`).
- `FIX-PROPOSALS.md` -- 100% 1:1 mapping from every finding ID to target file/symbol, shared fix, pixel budget, permanent regression test path, and numeric pass/fail predicate.
- `REQUIREMENTS-AUDIT.md` -- 12-point self-audit results plus `operator-words*.md` quote -> rule -> live verdict table.
- `BACKLOG.md` -- Impact-ordered remediation queue routed to the 3-tier `@opengsd/gsd-core` ladder.

## 7. Safety Boundary

Never commit screenshot or video binaries into `docs/audits/ui-reviews/`, mix unverified inferences into observed facts, or close a UI finding without a passing numeric check captured on fresh current `HEAD`.
