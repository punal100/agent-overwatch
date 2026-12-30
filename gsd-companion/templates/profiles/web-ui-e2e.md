# Opt-In Profile: Web UI & Live Interactive E2E (`web-ui-e2e`)

Optional project-agnostic profile for repositories shipping web applications or interactive UIs. Reference or copy into `.planning/codebase/TESTING.md` only when a repository builds user-facing web surfaces.

## 1. Live Compiled-Stack Human-Like Browser E2E

- **Real Production Stack & Ephemeral Ports:** Run browser E2E suites against the live compiled backend and built frontend bundle over real HTTP/WebSocket routes on ephemeral per-run test ports (zero injected-closure mocks substituting for production wiring).
- **Visible-Cursor Human-Like Interaction:** Inject a non-intercepting DOM cursor overlay SVG with click ripples and paced interpolated pointer movement during recorded runs so every video shows real human-paced traversal and click targets.
- **UI-Only Flows, Same-Scenario Fixtures & Media Continuity:** Drive all user-journey steps strictly through visible UI controls without database or REST backdoor seeding; source every fixture, clip, and dataset strictly from the target scenario under test (zero cross-scenario substitution and zero frozen static frames); verify rendered pixels (`naturalWidth > 0` and non-uniform canvas pixel variance) plus `>= 5s` continuous live stream or state progression.
- **Full-Suite Coverage Breadth & Zero Skipped Regressions:** Report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` alongside pass rates so narrow subset loops stay flagged incomplete until full-suite sweeps pass; reject diffs adding `t.skip` or `.skip` markers on regressions (record non-local checks honestly as `EXTERNAL`).
- **Core Journeys First (`Primary 1 -> N`) & Combinatorial Probes:** Order E2E specs along the core product value chain first (happy paths and error-recovery loops ahead of secondary settings/admin views), cover role/profile/resource states with a pairwise covering array, reconcile summary badges against actual rendered table or list row counts, and click headless UI portals with full pointer/focus user-event helpers.

## 2. Micro-UX Thresholds, Discoverability, Auth & Startup-Gate Rules

- **Theme-Switch Layout Stability (`CLS === 0`):** Snapshot bounding rects of landmarks and toolbar controls across every declared theme (`light`, `dark`, `high-contrast`, `forced-colors`) and require `Math.abs(delta) <= 1px` and `CLS === 0`.
- **Control Overflow, Horizontal Scroll-Container Clipping (`overflow-x-auto`) & Typography:** Require `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across buttons, tabs, chips, badges, and nav labels; inspect narrow rails, cards, and HTML tables wrapped in `overflow-x-auto` (`overflow-x: auto`/`scroll`) flagging inner `scrollWidth > clientWidth` clipping whenever headers, columns, or controls hide off-edge; enforce per-role typography scale ceilings and `>= 12px` chart labels.
- **Navigation Click-Depth & Wayfinding:** Keep `Primary 1 -> N` destinations reachable in `<= 2` clicks and secondary views in `<= 3` clicks with persistent visible active-route wayfinding, primary surface share `>= 55%`, dead panes `<= 15%`, and zero finishing CTAs buried below scroll overflow.
- **10 Micro-UX Checks & Numeric Pass/Fail Thresholds:** Apply all 10 micro-UX checks (including effective-background luminance contrast `>= 4.5:1` text / `>= 3:1` borders and focus, forced-colors icon visibility, `>= 24x24 px` targets, 12-point written-spec audit, and `2x`-`4x` P0/P1 crops) using `templates/testing-and-verification/` and local skill `verifying-live-ui`, mapping 100% of findings 1:1 to numeric pass/fail checks.
- **UI Discoverability & Outcome Clarity:** Verify 100% of required or advertised capabilities are visibly reachable through the UI, confirm primary views communicate verdicts and evidence clearly, and render typed non-pass codes visibly.
- **Startup-Gate Approval & Fail-Closed Auth:** Require explicit verbatim operator approval before adding any blocking startup gate, auth wall, or breaking startup default; configure E2E helpers to fail loudly on unexpected blocking modals; verify protected routes return `401`/`403` cleanly with zero leaked privileged nav links.

## 3. Opt-In `@opengsd/gsd-core` Live Probing Keys, Media & Polish Caps

Starter `templates/planning-config.json` keeps live browser probing keys `false` by default for non-UI repos. When adopting this profile with live browser MCPs (`tier: "full"`) and `CHROME_BIN` configured, explicitly enable these opt-in keys in `.planning/config.json`:

```json
{
  "workflow": {
    "deep_verify": true,
    "deep_verify_all_phases": false,
    "live_dom_uat": true,
    "ui_interaction_capture": true
  }
}
```

- **Probing Notes:** `deep_verify` (`gsd-behavior-verifier`, browser automation MCP) and `live_dom_uat` (`gsd-dom-verifier`, isolated DevTools browser MCP) require `tier: "full"` and run advisory (`onError: "skip"`). `ui_interaction_capture` invokes the local `chrome-devtools` CLI via Bash using `CHROME_BIN` (separate from browser MCPs). Enable `deep_verify_all_phases: true` only when every phase in the repo modifies user-facing web surfaces. Classify `could_not_look` or missing browser MCPs strictly as `NOT RUN`.
- **Local Media & Tracked Audits:** Keep untracked screenshots, `2x`-`4x` crops, and E2E videos in `.cache/e2e-media/<run-id>/` and write tracked reports in `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS}.md` (`.planning/ui-reviews/` stays gitignored scratch).
- **Fix First, Bounded Polish & Continuous Merge:** Land root-cause fixes + permanent wired regression tests BEFORE re-running broad multi-minute E2E sweeps; merge promptly at verified `0 P0 / 0 P1` on current `HEAD`; cap `/gsd-ui-review` polish rounds at **max `2` rounds** before escalating to `/gsd-discuss-phase` or an operator decision; pair with `improving-autonomously` for unattended triage.

## 4. Fail-Fast & Single-Browser Telemetry Recipes

Apply these stack-specific fail-fast patterns to eliminate detached observers, silent synthetic fallbacks, and wasted multi-minute browser retries:

- **Playwright Preflight & Fail-Fast E2E:** Gate heavy suites behind a fast preflight project (`dependencies: ['setup']`), set `maxFailures: 1` on smoke runs, retain failure bundles (`trace: 'retain-on-failure'`), attach `page.on('response', ...)` assertions that fail immediately on unexpected `HTTP 4xx`/`5xx` API responses, and use visible pointer actionability (`locator.click()`) instead of synthetic `dispatchEvent('click')` or `{ force: true }`.
- **Single-Browser MCP & Observer Attachment:** Launch `@playwright/mcp` with `--isolated` and `--caps=vision,testing` (using screenshot-first visual checks over repeated raw accessibility-tree YAML dumps). Attach `chrome-devtools-mcp` directly to the exact running browser debugging endpoint via `--browserUrl` (or `--cdp-endpoint`) so observer telemetry and MCP actions share one browser session, inspecting `list_network_requests`, `list_console_messages`, and `performance_start_trace`, and asserting `recorded_clicks > 0` before trusting `0` errors or `0s` hesitation metrics.
- **Fail-Fast Unit, Smoke & MCP Tool Boundaries:** Run fast unit/contract layers with `Vitest --bail 1` and `pytest -x`, calling `pytest.exit(reason="...", returncode=1)` immediately when backend health, hardware preflight, or real dataset fixture paths fail. Return `{ isError: true }` from `@modelcontextprotocol/sdk` tools on missing real fixtures or detached targets so harnesses fail closed instead of synthesizing placeholder data.

## 5. Safety Boundary

Never claim visual or interactive sign-off from unit tests, static prop checks, narrow spec subsets, skipped regressions, or `could_not_look` results alone, and keep raw screenshot or video binaries untracked outside git.
