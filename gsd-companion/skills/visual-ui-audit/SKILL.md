---
name: visual-ui-audit
description: Verify live user-facing applications through Primary 1-to-N user journeys, Full-Suite Coverage Breadth, autonomous exploratory self-navigation, 10-method micro-UX nitpick Binary Oracles, Zero-Hidden-Feature checks, local E2E media capture, and bounded anti-livelock merge discipline.
---

# Visual & Interactive UI Audit

## 1. Authentic Human-Like Primary `1 -> N` E2E, Coverage Breadth & Exploratory Probing

Verify every user-facing application in live runtime order before signing off any release or wave:

- **Authentic Human-Like E2E Standard & Same-Scenario Fixtures:** Record live browser E2E runs with an injected non-intercepting visible cursor overlay, click ripple, and paced interpolated pointer movement; drive user flows strictly through the UI (zero database or REST backdoor seeding for user actions); source every fixture/clip strictly from the target scenario under test (zero cross-scenario fixture substitution and zero frozen static frames); assert rendered media pixels (`naturalWidth > 0`, non-uniform canvas pixel variance) and `>= 5s` continuous live stream or state progression (eliminating `1s` static-flash or black-frame passes).
- **Full-Suite Coverage Breadth Gate & Zero Silent Skipping:** Report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` alongside pass rates on every verification run so narrow subset loops stay flagged as incomplete until full-suite breadth sweeps pass; guard diffs against newly added `t.skip` / `.skip` markers hiding regressions (record non-local checks honestly as `EXTERNAL`).
- **4 Mandatory Micro-UX Video & DOM Checks (+ Horizontal Scroll-Container Clipping):** Verify on every recorded screen, theme, and viewport: (1) **Theme-Switch Layout Stability** (`Math.abs(delta) <= 1px`, `CLS === 0` across all declared themes), (2) **Button, Control & Horizontal Scroll-Container Clipping** (`scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across controls AND inspecting narrow rails/tables inside `overflow-x-auto` containers where inner `scrollWidth > clientWidth` hides headers, columns, or controls), (3) **Typography Role Scale Bounds** (declared ceilings preventing oversized headings/controls and `>= 12px` chart label floor), and (4) **Navigation Click-Depth & Wayfinding** (Primary `1 -> N` reachable in `<= 2` clicks, secondary in `<= 3` clicks, persistent active-route wayfinding, zero buried finishing CTAs).
- **Primary `1 -> N` & Pairwise Combinatorial Coverage:** Execute core workflows (`Primary 1 -> N`) first (happy paths + recovery loops) ahead of secondary views or synthetic harnesses; run pairwise combinatorial covering-array E2E across roles, profiles, and resource states (pre-login, multi-role, disabled resources) plus automated cross-surface DOM contradiction probes reconciling status pills against actual table row counts.
- **Autonomous Exploratory Self-Navigation & Portal Fidelity:** Crawl every route, tab, modal, drawer, and interactive control using full pointer/focus user-event helpers (rather than synthetic single-event clicks on headless UI portals), asserting real state transitions, HTTP responses, clean console logs, accessibility, and rendered layout.
- **Native `@opengsd/gsd-core` Live Probing & Browser MCP Readiness:** Run with `workflow.live_dom_uat: true` (`gsd-dom-verifier` via isolated DevTools browser MCP, `tier: "full"`, advisory `onError: "skip"`), `workflow.deep_verify: true` + `workflow.deep_verify_all_phases: true` (`gsd-behavior-verifier` via browser automation MCP, `tier: "full"`, advisory `onError: "skip"`), and `workflow.ui_interaction_capture: true` (invokes local `chrome-devtools` CLI via Bash using `CHROME_BIN`, separate from browser MCPs) paired with `/gsd-ui-review` (`gsd-ui-auditor`). Record `could_not_look` or missing browser MCP strictly as `NOT RUN` rather than passing.

## 2. 3-Way Triangulation (`ASKED` vs. `EXISTS` vs. `CLAIMED`) & 10-Method Nitpick

Compare three independent sources of truth on exact current `HEAD`, reporting disagreements first:

1. **`ASKED`:** Active specs, `UI-SPEC.md`, design-token contract, and verbatim `operator-words*.md` quotes (verbatim operator directives outrank written rows).
2. **`EXISTS`:** Freshest full-frame screenshots, `2x`-`4x` zoomed crops, visible-cursor E2E videos in `.cache/e2e-media/<run-id>/`, live DOM metrics, and read-only source greps.
3. **`CLAIMED`:** Trackers, checklist `[x]` marks, `SUMMARY.md`, `VERIFICATION.md`, `UI-REVIEW.md`, and prior audit ledgers (used strictly as coverage maps tagging `KNOWN` vs. `NEW`).

Apply all **10 micro-UX nitpick methods** plus **5 usability gates** on every pass:
- **10 Nitpick Methods:** (1) Region & viewport budget (primary surface `>= 55%`, dead panes `<= 15%`), (2) Text overflow, horizontal `overflow-x-auto` rail/table clipping, typography scale & copy hygiene, (3) Theme-switch layout stability (`<= 1px` / `CLS === 0`), (4) Navigation ergonomics, click-depth (`<= 2` Primary / `<= 3` Secondary) & wayfinding, (5) State, affordance & visual hierarchy (`0` duplicate regional controls or contradictory verdicts), (6) Accessibility & effective-background luminance contrast (`>= 4.5:1` text / `>= 3:1` borders/focus, forced-colors icon visibility, `>= 24x24 px` targets), (7) Data, media & chart sanity (`naturalWidth > 0`, `>= 5s` progression, same-scenario fixtures), (8) Cross-section consistency, (9) Reference-target diff, and (10) Proof integrity (`viewport x theme x section` census, `executed_specs / total_specs` breadth ratio, fix-commit freshness tagging `re-verify`, `2x`-`4x` crops on every P0/P1).
- **Zero-Hidden-Feature & Outcome-Clarity:** Prove 100% of required capabilities are visibly executable via UI and confirm primary views communicate verdicts, evidence, and typed non-pass codes clearly.
- **Explicit Sign-Off Before Blocking Startup Gates & Fail-Closed Auth:** Require explicit verbatim operator sign-off before adding any blocking startup gate or breaking default startup mode (fail loudly on unexpected modals); verify unauthorized routes reject cleanly with zero leaked nav controls.
- **Binary Oracle Rule:** Map 100% of findings 1:1 to explicit numeric Binary Oracles (`<= 1px`, `scrollWidth <= clientWidth`, `>= 55%`, `<= 2` clicks, `>= 4.5:1`) verified on fresh `HEAD`.

## 3. Local E2E Media Capture & Web Visual Review

- **Local Media Directory:** Save every untracked screenshot, `2x`-`4x` crop, full E2E video, and run manifest into `.cache/e2e-media/<run-id>/` so the operator can inspect captures directly.
- **Tracked Reports & Binary Hygiene:** Write tracked Markdown reports (`<= 45 KB`/file) to `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS,REQUIREMENTS-AUDIT,BACKLOG}.md` (or phase directories; `.planning/ui-reviews/` is gitignored screenshot scratch cleaned during `/gsd-complete-milestone`), citing exact `.cache/e2e-media/<run-id>/` filenames, crop regions, and video timestamps; confirm `git status --short` lists zero tracked media binaries.
- **Operator Image-Paste Workflow:** When supervising from Web chat over the 2-tool remote bridge, ask the operator to paste or attach fresh screenshots, crops, or keyframe strips directly in chat for visual verification.

## 4. Anti-Livelock, Continuous Merge & Structured Triage

- **Continuous Merge Rule:** Merge finished branches promptly upon reaching verified `0 P0 / 0 P1` on current `HEAD` so integration stays continuous and unblocked.
- **Max-2 Visual-Critic Cap:** Cap visual-critic polish rounds at **max `2` rounds**. Escalate remaining subjective or structural disagreements to a fresh `/gsd-discuss-phase` or an explicit operator decision so finished branches move forward cleanly.
- **Taxonomy & GSD Routing:** Load [`references/e2e-and-media-protocol.md`](references/e2e-and-media-protocol.md) for the 8-code machine-checkable finding taxonomy, 10-method nitpick Binary Oracles, convergence stop caps, and 3-tier GSD routing.

## 5. Safety Boundary

Never mark a visual or interactive audit passed from static prop inspection, unit tests, narrow spec subsets, silent `t.skip` weakening, or `could_not_look` no-ops alone, or overwrite approved baseline captures to conceal an unexplained regression.
