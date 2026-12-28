# Run Iterative Human-Like E2E Probing & GSD Triage

Drop-in operational runbook for `<PROJECT>/docs/how-to/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md`. Execute this iterative self-healing probing loop against the live compiled stack before wave merges, UI overhauls, and release sign-offs.

## 1. End-to-End Iterative Probing & Self-Healing Loop

Run every pass in strict order on exact current `HEAD`:

1. **Boot the Live Compiled Stack (Fresh-Build Parity):**
   - Start the real compiled backend and built frontend bundle over live HTTP/WebSocket routes with zero closure-injected mocks substituting for production handlers.
   - Verify local launchers compare source and lockfile mtimes against built artifacts and rebuild stale bundles automatically before running probes.
   - Confirm clean startup logs, expected health endpoints, and zero untracked `.cache/` fixture dependencies required for baseline boot.

2. **Execute Primary `1 -> N`, Exploratory, Pairwise & Cross-Surface Probes:**
   - **Primary `1 -> N` User Journeys First:** Exercise every core workflow listed in [`README.md`](README.md) (happy paths + error-recovery loops) ahead of secondary settings/admin views; keep synthetic sandboxes strictly in a test-harness role.
   - **Autonomous Exploratory Self-Navigation:** Crawl every route, tab, modal, drawer, popover, menu, and form control using full pointer/focus user-event sequences (pointer-down -> focus -> pointer-up -> click) on headless UI portals rather than synthetic single-event clicks.
   - **Pairwise Combinatorial Role/State Matrix:** Cover pre-login, multi-role, theme, viewport, and disabled-resource combinations via a pairwise covering array rather than privileged admin-only happy paths.
   - **Cross-Surface DOM Contradiction Probes:** Reconcile aggregate status badges, summary counters, and header verdicts against actual rendered table or list row counts and live hydration state across every screen.

3. **Harvest Local Viewable Media (`.cache/e2e-media/<run-id>/`):**
   - Inject a non-intercepting visible DOM cursor overlay SVG (`pointer-events: none`), click ripple ring, and paced interpolated pointer movement so recorded videos visibly demonstrate real human-paced navigation and click targets.
   - Write full-frame screenshots (`.png`), `2x`-`4x` zoomed crops for dense controls or P0/P1 defects, full-run video recordings (`.webm` or `.mp4`), DOM/a11y snapshots, and a JSON run manifest into untracked `.cache/e2e-media/<run-id>/`.
   - Confirm every capture file is non-empty and verify `git status --short` lists zero tracked media binaries.

4. **Enforce Authentic E2E & Micro-UX Binary Oracles:**
   - **UI-Only User Flows:** Drive user journeys strictly through visible UI controls with zero database or REST API backdoor seeding inside user flows under test.
   - **Rendered Pixel & `>= 5s` Continuity:** Assert `img.complete && img.naturalWidth > 0`, verify canvas elements show non-uniform pixel variance (zero solid black or blank surfaces), and confirm `>= 5s` continuous live stream or state progression (eliminating `1s` static-flash false greens).
   - **Theme-Switch Layout Stability (`CLS === 0`):** Snapshot bounding rectangles of landmarks and toolbar controls before and after every theme switch across all declared themes; assert `Math.abs(after[k] - before[k]) <= 1` (`delta <= 1px`) and `CLS === 0`.
   - **Button & Control Text Overflow:** Assert `scrollWidth <= clientWidth` and `scrollHeight <= clientHeight` across buttons, tabs, badges, chips, and nav items, and assert every non-empty text node's `Range.getBoundingClientRect()` stays inside `el.getBoundingClientRect()` (`+/- 1px`) with zero unexpected clipping or wrapping collapse.
   - **Typography Scale Bounds:** Enforce declared minimum and maximum `font-size` ceilings per role (nav, body, label, chart tick `>= 12px`, headings) to catch oversized display typography or unreadable micro-labels.
   - **Navigation Click-Depth & Zero Buried CTAs:** Assert Primary `1 -> N` destinations are reachable in `<= 2` clicks and secondary views in `<= 3` clicks with persistent active-route wayfinding and zero finishing CTAs buried below scroll overflow.
   - **Fail-Loud Unexpected Startup Gates:** Configure E2E helpers to fail loudly whenever an unexpected blocking startup modal or auth wall appears instead of silently clicking past it (require explicit verbatim operator approval before adding any blocking startup gate).

5. **Classify Every Defect Using the 8-Code Machine-Checkable Taxonomy:**

| Finding Code | Meaning | Default Severity | Required Evidence |
| --- | --- | --- | --- |
| `UNWIRED_PROD_PATH` | Production UI action or route calls a stub, dead handler, or unmounted endpoint. | `P0` | Route, click trace, live HTTP/console log, source file/symbol. |
| `HIDDEN_FEATURE` | Advertised or required capability exists only in CLI/API/config with zero visible UI control. | `P0` / `P1` | Requirement ID, route census, screenshot proving absent entry point. |
| `BROKEN_INTERACTION` | Click, submit, modal, keyboard, or portal flow fails, stalls, errors, or drops state. | `P0` / `P1` | Steps, `.cache/e2e-media/<run-id>/` video timestamp, console/network trace. |
| `USABILITY_CLARITY_DEFECT` | Primary flow buries the finishing CTA, breaks click-depth (`> 2` Primary / `> 3` Secondary), overflows control text, shifts `> 1px` on theme switch, uses oversized typography, or obscures verdicts. | `P1` / `P2` | Screenshot or `2x`-`4x` crop, numeric Binary Oracle delta, video timestamp. |
| `LAYOUT_ROLE_LEAK` | Unauthorized role sees protected navigation/data, or responsive layout clips/overlaps controls. | `P0` (auth) / `P1` (layout) | Role/viewport, `401`/`403` trace, DOM rect measurements, `2x`-`4x` crop. |
| `E2E_BLIND_SPOT` | Real regression escaped existing E2E due to missing selectors, weak assertions, or unwired suite. | `P1` | Escaped finding ID, missing assertion file, primary runner/CI gap. |
| `ENV_HARNESS_ISSUE` | Local build, port bind, fixture bootstrap, or browser harness failure prevented observation (`could_not_look`). | `P1` | Exact command, stderr, exit code, harness log. |
| `EXTERNAL_HARDWARE_GATE` | Verification genuinely requires non-local hardware, credentials, or lab infrastructure. | `EXTERNAL` | Gate ID, reason unrunnable locally, exact unblock command, owner. |

6. **Apply the Self-Healing vs. Product-Bug Boundary:**

| Failure Signature | Classification | Permitted Action | Prohibited Shortcut |
| --- | --- | --- | --- |
| Accessible selector or test-ID renamed on an intact, visibly working control | **Safe to Auto-Heal in Test Harness** | Update locator to stable semantic role/accessible-name query and log the heal in the run manifest | Weakening assertions or skipping the click step |
| Genuine async hydration wait on verified real backend data | **Safe to Auto-Heal in Test Harness** | Replace fixed sleeps with deterministic state/network readiness wait bounded by explicit timeout | Increasing arbitrary `sleep` timers to mask hangs or dead streams |
| Clean ephemeral port or temp-dir startup collision in test bootstrap | **Safe to Auto-Heal in Test Harness** | Allocate isolated ephemeral port/temp directory and retry startup cleanly once | Killing unrelated host processes or reusing dirty shared state |
| Broken/missing UI feature, unwired handler, or `HIDDEN_FEATURE` | **Mandatory Product-Code Fix** | Route through 3-tier GSD ladder to fix product code + add permanent regression test | Commenting out test step or seeding backend state directly |
| Failing pixel/media check (`naturalWidth === 0`, uniform canvas, `< 5s` progression) | **Mandatory Product-Code Fix** | Fix live rendering/streaming pipeline + keep strict pixel and continuity assertions intact | Downgrading check to DOM element presence or `1s` snapshot |
| Theme-switch layout shift `> 1px` (`CLS > 0`), button text overflow, oversized text, or buried/deep navigation (`> 2`/`> 3` clicks) | **Mandatory Product-Code Fix** | Fix shared layout/token/typography/navigation CSS & components + lock numeric Binary Oracle | Widening tolerance (`> 1px`), hiding overflow silently, or dropping theme/viewport matrix |
| Unexpected blocking startup gate or auth/contract mismatch | **Mandatory Product-Code Fix** | Remove unrequested gate or align contract with explicit verbatim operator spec | Adding silent modal-dismiss helper in E2E harness |

7. **Route Fixes Through the 3-Tier `@opengsd/gsd-core` Ladder:**
   - **Tier 3 (Isolated `1-2` files, zero ambiguity):** Run `/gsd-fast` for targeted token, spacing, overflow, typography, or binding fixes paired with a permanent regression test.
   - **Tier 2 (Scoped `2-5` files, single-view features, new E2E or blind-spot wiring):** Run `/gsd-quick --discuss` (or `--full`, or `/gsd-quick-batch` for file-disjoint findings).
   - **Tier 1 (Multi-module, cross-layer `UNWIRED_PROD_PATH`, auth `LAYOUT_ROLE_LEAK`, navigation/architecture redesign):** Run `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` (`gsd-plan-checker` passing) -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work`.
   - **Unclear Root Cause:** Run `/gsd-debug --diagnose` before patching code.

8. **Lock Permanent Regression Coverage & Enforce Convergence Stop Caps:**
   - Every product-code fix lands alongside a permanent regression test carrying an explicit numeric Binary Oracle wired into the primary test runner and active CI (`push`/`pull_request`).
   - Re-run the live compiled-stack E2E suite on merged `HEAD` before starting Wave `N+1` (Zero-Blind-Waves stop).
   - **Hard Convergence Caps:** Enforce **max `2` visual-critic rounds** (merge promptly on verified `0 P0 / 0 P1` on current `HEAD`; escalate remaining subjective or structural disputes to `/gsd-discuss-phase` or an explicit operator decision) and **max `2` consecutive fix retries** on an identical failure signature before escalating to `/gsd-debug --diagnose` or `/gsd-discuss-phase`.

## 2. Companion Audit & Tracking Outputs

- Pair this runbook with [`ui-ux-nitpick-and-requirements-audit.md`](ui-ux-nitpick-and-requirements-audit.md) to write tracked Markdown reports under `.planning/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS,REQUIREMENTS-AUDIT,BACKLOG}.md`.
- Record verified directive proofs and `EXTERNAL` rows in [`operator-word-verification-methods.md`](operator-word-verification-methods.md).

## 3. Safety Boundary

Never auto-heal a real product defect by weakening test assertions, skipping theme/viewport coverage, injecting database/API backdoor state into UI flows, or silently dismissing unexpected blocking startup modals.
