---
name: e2e-human-verifier
description: Run iterative self-healing human-like simulated browser E2E, Full-Suite Coverage Breadth, horizontal scroll-container clipping, and micro-UX nitpick verification against live compiled stacks, capturing local .cache/e2e-media/ screenshots and videos, enforcing numeric Binary Oracles, and routing product bugs through 3-tier @opengsd/gsd-core workflows.
---

# Human-Like E2E & Micro-UX Verifier

Install into `~/.agents/skills/e2e-human-verifier/` (kept off the reserved `gsd-*` prefix so `generate-claude-md` and `/gsd-health` discover it cleanly and GSD uninstall leaves it intact) and activate explicitly before every live UI/E2E run (`skill("e2e-human-verifier")` on OpenCode; `read_file` `~/.agents/skills/e2e-human-verifier/SKILL.md` + [`references/human-e2e-and-nitpick-oracles.md`](references/human-e2e-and-nitpick-oracles.md) on Antigravity) alongside Step-1 native GSD workflow loading (`/gsd-verify-work`, `/gsd-ui-review`).

## 1. Boot Live Compiled Stack, Verify Browser MCPs & Capture Human-Like Media

1. **Verify Fresh Live Stack & Ephemeral Ports:** Boot the real compiled backend and built frontend bundle over live HTTP/WebSocket routes on ephemeral per-run test ports after checking source/lockfile mtimes against built artifacts so stale builds rebuild automatically.
2. **Confirm Browser MCP & CLI Probing Readiness:** Verify an isolated DevTools browser MCP (`live_dom_uat`, requires `tier: "full"`, advisory `onError: "skip"`), a browser automation MCP (`deep_verify`, requires `tier: "full"`, advisory `onError: "skip"`), and local `chrome-devtools` CLI via Bash (`CHROME_BIN`, used by `workflow.ui_interaction_capture` separately from browser MCPs); record `could_not_look` or missing browser MCP strictly as `NOT RUN` rather than passing.
3. **Inject Visible Human-Like Pointer Telemetry:** Render a non-intercepting DOM cursor overlay SVG (`pointer-events: none`), click ripple ring, and paced interpolated pointer movement so every recorded video shows exact human-paced traversal and targets.
4. **Run Full Coverage Matrix & Coverage Breadth Gate:** Execute Primary `1 -> N` user journeys (happy paths + recovery loops) first, followed by autonomous exploratory self-navigation across every route, tab, modal, drawer, and form control using full pointer/focus user-event sequences on headless UI portals, pairwise combinatorial role/state/theme/viewport coverage, and cross-surface DOM contradiction probes reconciling status pills against table/list row counts. Report **`executed_specs / total_specs`** and **`tested_scenarios / declared_scenarios`** alongside every pass rate so narrow subset loops stay flagged incomplete until full-suite breadth sweeps pass.
5. **Harvest Local Untracked Media:** Write full-frame `.png` screenshots, `2x`-`4x` crops for dense controls or P0/P1 defects, `.webm`/`.mp4` recordings, and a JSON run manifest into `.cache/e2e-media/<run-id>/`; verify `git status --short` lists zero tracked media binaries.

## 2. Enforce Authentic E2E, Coverage Integrity & 10 Micro-UX Nitpick Oracles

Verify every screen, declared theme, viewport, and video against numeric Binary Oracles (`references/human-e2e-and-nitpick-oracles.md`):

- **UI-Only Flows, Same-Scenario Fixtures & Rendered Media Continuity:** Drive user journeys strictly through visible UI controls with zero database or REST backdoor seeding; source every fixture/clip strictly from the target scenario under test (zero cross-scenario fixture substitution and zero frozen static frames); assert `img.complete && img.naturalWidth > 0`, non-uniform canvas pixel variance, and `>= 5s` continuous live stream or state progression.
- **Zero Silent Test-Skipping Diff Guard:** Fail verification when any diff introduces silent `t.skip` / `.skip` markers on regression or E2E checks (record genuine non-local checks honestly as `EXTERNAL`).
- **Theme-Switch Layout Stability (`CLS === 0`):** Snapshot landmark and toolbar rects before and after switching across all declared themes; assert `Math.abs(after[k] - before[k]) <= 1` (`delta <= 1px`) and `CLS === 0`.
- **Button/Control Overflow, Horizontal Scroll-Container Clipping & Typography Scale:** Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across buttons, tabs, chips, badges, and nav items; inspect narrow rails, cards, and HTML tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`) flagging inner `scrollWidth > clientWidth` clipping whenever headers, columns, or controls hide off-edge; enforce per-role typography scale ceilings/floors (`>= 12px` chart ticks).
- **Navigation Click-Depth & Wayfinding:** Assert Primary `1 -> N` flows stay within `<= 2` clicks and secondary views within `<= 3` clicks with persistent active-route wayfinding, primary surface share `>= 55%`, dead panes `<= 15%`, and finishing CTAs visible inside viewport height.
- **Accessibility, Effective-Background Contrast & Startup Gates:** Verify `>= 4.5:1` text and `>= 3:1` border/focus luminance contrast on default, selected, hover, and disabled backgrounds; confirm forced-colors icon visibility and `>= 24x24 px` targets; fail loudly on unexpected blocking startup modals (requiring explicit verbatim operator sign-off before adding any blocking startup gate).
- **3-Way Triangulation (`ASKED` vs. `EXISTS` vs. `CLAIMED`):** Compare active specs and verbatim `operator-words*.md` quotes against fresh `.cache/e2e-media/<run-id>/` evidence and tracker claims; tag findings `NEW`, `KNOWN`, `UNVERIFIED`, or `re-verify`.

## 3. Classify, Respect Self-Healing Boundary & Route Through GSD

1. **8-Code Taxonomy:** Tag every finding in tracked `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/FINDINGS.md` (reserving `.planning/ui-reviews/` strictly for gitignored screenshot scratch cleaned during `/gsd-complete-milestone`) with sequential ID, severity (`P0`/`P1`/`P2`), numeric delta, video timestamp, and exact code (`UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`), mapping 100% 1:1 to Binary Oracles in `FIX-PROPOSALS.md`.
2. **Self-Healing vs. Product-Bug Boundary:**
   - *Safe Harness Auto-Heal:* Renamed selector on an intact visibly working control, deterministic async hydration wait on real backend data, or clean ephemeral port/temp-dir startup collision.
   - *Mandatory Product-Code Fix:* Broken/missing UI feature, failing pixel/continuity check, theme-switch shift `> 1px`, button/control overflow or `overflow-x-auto` rail/table horizontal clipping, oversized typography, buried/deep navigation (`> 2`/`> 3` clicks), unexpected blocking startup gate, or auth/contract mismatch.
3. **3-Tier `@opengsd/gsd-core` Routing (with Step-1 Native Workflow Load):**
   - Tier 3 (`1-2` files): `/gsd-fast`.
   - Tier 2 (`2-5` files / single-view / E2E blind-spot): `/gsd-quick --discuss --validate` (or `--full`; `/gsd-quick-batch --validate` for disjoint batches).
   - Tier 1 (multi-module / unwired prod path / auth leak / nav redesign): `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work` + `/gsd-audit-fix`.
   - Unclear root cause: `/gsd-debug --diagnose`.
4. **Lock Regression & Stop Caps:** Wire every fix with a permanent regression test + Binary Oracle in the primary test runner and CI; require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`); re-run full-breadth live E2E on merged `HEAD`; enforce **max `2` visual-critic rounds** (merge at `0 P0 / 0 P1`) and **max `2` retries** per identical failure signature before escalating.

## 4. Safety Boundary

Never weaken Binary Oracle assertions, add silent `t.skip`/`.skip` markers on regressions, substitute cross-scenario or frozen fixtures, treat `could_not_look` as passing, seed backend state to bypass UI flows, auto-dismiss unexpected blocking startup modals, or commit `.cache/e2e-media/` binaries into git.
