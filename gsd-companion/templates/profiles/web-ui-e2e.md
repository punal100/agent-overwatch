# Opt-In Profile: Web UI & Live Interactive E2E (`web-ui-e2e`)

Optional project-agnostic profile for repositories shipping web applications or interactive UIs. Reference or copy into `.planning/codebase/TESTING.md` or project docs only when a repository builds user-facing web surfaces.

## 1. Authentic Human-Like Live Compiled-Stack Browser E2E Discipline

- **Real Production Stack Only:** Run browser-clicking E2E suites against the live compiled backend and built frontend bundle over real HTTP/WebSocket routes (zero injected-closure mocks substituting for production wiring).
- **Visible-Cursor Human-Like Interaction Standard:** Inject a non-intercepting DOM cursor overlay SVG with click ripples and paced interpolated pointer movement during recorded browser E2E runs so every video clearly reveals real human-paced navigation and click targets.
- **UI-Only User Flows & Rendered Media Continuity:** Drive all user-journey verification steps strictly through visible UI controls with zero database or REST backdoor seeding inside user flows; assert rendered pixels (`naturalWidth > 0` and non-uniform canvas pixel variance) plus `>= 5s` continuous live stream or state progression (eliminating `1s` static-flash or black-frame false greens).
- **Primary `1 -> N` User-Journey Ordering:** Order E2E specs along the core product value chain (`Primary 1 -> N`) first, exercising both primary completion paths and automated or manual error-recovery loops before auditing secondary admin/utility views. Treat synthetic or mock sandboxes strictly as test harnesses driving Primary `1 -> N` verification.
- **Pairwise Combinatorial & Cross-Surface DOM Contradiction Probes:** Cover roles, profiles, and resource states (pre-login, multi-role, disabled resources) with a pairwise covering array rather than admin-only happy paths, and run automated cross-surface DOM contradiction probes reconciling summary status pills/badges against actual table or list row counts and hydration state.
- **Autonomous Exploratory Self-Navigation & Portal Event Fidelity:** Pair deterministic Primary `1 -> N` specs with live exploratory crawling across every route, tab, modal, drawer, and form control -- clicking interactive elements with full pointer/focus user-event helpers (rather than synthetic single-event clicks on headless UI portal primitives) and asserting DOM state changes, clean console logs, expected HTTP statuses, accessibility landmarks, and responsive layout stability.

## 2. Micro-UX Ergonomics, Zero-Hidden-Feature, Auth & Startup-Gate Governance

- **Theme-Switch Layout Stability (`CLS === 0`):** Snapshot bounding rects of landmarks and toolbar controls across every declared theme (`light`, `dark`, `high-contrast`, `forced-colors`) and assert `Math.abs(delta) <= 1px` and `CLS === 0`, reserving uniform borders, outlines, and font metrics across themes.
- **Button/Control Text Overflow & Typography Scale:** Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across buttons, tabs, chips, badges, and nav labels; enforce per-role typography scale ceilings and floors (`>= 12px` chart labels) preventing oversized headings/controls, mid-word wraps, or clipped labels.
- **Navigation Click-Depth & Wayfinding Ergonomics:** Keep Primary `1 -> N` destinations reachable in `<= 2` clicks and secondary views in `<= 3` clicks with persistent visible active-route wayfinding, primary surface share `>= 55%`, dead panes `<= 15%`, and zero finishing CTAs buried below scroll overflow.
- **10-Method `ASKED`/`EXISTS`/`CLAIMED` Nitpick & Binary Oracles:** Apply all 10 micro-UX nitpick methods (including effective-background luminance contrast `>= 4.5:1`/`>= 3:1`, forced-colors icon visibility, `>= 24x24 px` targets, 12-point written-spec audit, and `2x`-`4x` P0/P1 crops) using drop-in `templates/testing-and-verification/` and local skill `gsd-e2e-human-verifier`, mapping 100% of findings 1:1 to numeric Binary Oracles.
- **Zero-Hidden-Feature Gate:** Verify 100% of required or advertised capabilities are visibly discoverable and executable through the UI rather than remaining CLI-only or API-only.
- **Outcome-Clarity & Typed Non-Pass Honesty:** Verify primary result views clearly communicate outcomes and supporting evidence, and confirm typed non-pass codes (`*_UNVERIFIED`, `*_UNAVAILABLE`) render visibly instead of collapsing into misleading green banners.
- **Explicit Sign-Off Before Blocking Startup Gates:** Require explicit verbatim operator approval before introducing any blocking startup gate, auth wall, or breaking default startup mode; configure E2E helpers to fail loudly whenever an unexpected blocking modal appears instead of silently bypassing it.
- **Fail-Closed Auth E2E:** Verify protected routes reject unauthorized requests cleanly (`401`/`403`) with zero leaked privileged navigation links, and verify positive role-based unlock journeys end-to-end.
- **Design-Token & Stylesheet Hygiene:** Keep styling grounded in the project's declared design tokens and apply a shrinking-allowlist cap on legacy stylesheet debt.

## 3. Native `@opengsd/gsd-core` Probing, Media & Anti-Livelock Rules

- **Native GSD Probing:** Keep `workflow.live_dom_uat: true`, `workflow.deep_verify: true`, `workflow.deep_verify_all_phases: true`, and `workflow.ui_interaction_capture: true` enabled in `.planning/config.json`, running `/gsd-ui-review` alongside `gsd-dom-verifier` and `gsd-behavior-verifier`.
- **Local Media Capture:** Store untracked screenshots, `2x`-`4x` crops, and E2E video recordings in `.cache/e2e-media/<run-id>/` and reference exact filenames and timestamps inside tracked `.planning/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS}.md`.
- **Continuous Merge & Bounded Critic Loops:** Merge finished UI branches promptly upon reaching verified `0 P0 / 0 P1` on live `HEAD`; cap visual-critic rounds at **max `2` rounds** before escalating to `/gsd-discuss-phase` or an operator decision; re-run live E2E on merged `HEAD` before Wave `N+1`.
- **Permanent Regression Coverage:** Every live UI or E2E bug fix updates BOTH product code AND a permanent regression test wired directly into the primary test runner and CI.

## 4. Safety Boundary

Never claim visual or interactive sign-off from unit tests or static prop checks alone, and keep raw screenshot or video binaries untracked outside git.
