# Human-Like E2E & Micro-UX Binary Oracles Reference

1-hop framework-agnostic implementation reference for `e2e-human-verifier`. Adapt every blueprint below to the repository's native browser automation driver and test runner.

## 1. Visible Cursor Overlay, Click Ripple & Paced Pointer Movement

Inject an isolated non-intercepting overlay before executing journeys so recorded `.webm`/`.mp4` videos verify authentic human-paced interaction:

```js
// Inject once per page load; pointer-events: none guarantees zero hit-test interference.
const cursor = document.createElement('div');
cursor.id = '__e2e_cursor__';
Object.assign(cursor.style, {
  position: 'fixed', top: '0px', left: '0px', width: '20px', height: '20px',
  zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(-2px, -2px)',
});
cursor.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20"><path d="M2 2 L16 10 L10 11 L8 17 Z" fill="#ff3b30" stroke="#ffffff" stroke-width="1.5"/></svg>';
document.documentElement.appendChild(cursor);
```

- **Paced Interpolation:** Move the pointer across `12`-`20` interpolated steps (`~12`-`18ms` per step) to target element center `(rect.left + rect.width / 2, rect.top + rect.height / 2)` before dispatching full pointer/focus user-event sequences (`pointerdown` -> `focus` -> `pointerup` -> `click`).
- **Click Ripple:** On every click, append a `pointer-events: none` circular ring expanding `8px -> 36px` over `300ms` and fading to `opacity: 0`, then remove the node so video playback highlights exact click coordinates.

## 2. Theme-Switch Layout Stability Oracle (`delta <= 1px`, `CLS === 0`)

Snapshot layout geometry before and after cycling every declared theme (`light`, `dark`, `high-contrast`, `forced-colors`):

```js
const LANDMARK_SEL = 'header, nav, main, aside, [role="toolbar"], [data-primary-cta]';
const snap = () => [...document.querySelectorAll(LANDMARK_SEL)].map((el) => {
  const r = el.getBoundingClientRect();
  return { tag: el.tagName, id: el.id || el.getAttribute('aria-label') || '', x: r.x, y: r.y, w: r.width, h: r.height };
});
// Binary Oracle: after switching themes, every matched rect satisfies Math.abs(after[k] - before[k]) <= 1 and CLS === 0.
```

- Reserve constant border widths, focus outlines, font weights, and icon box sizes across themes so high-contrast or forced-colors swaps produce zero shift (`<= 1px`).

## 3. Button, Control & Horizontal Scroll-Container Clipping Oracle

Inspect every interactive label container AND every narrow rail, card, or HTML table wrapped in `overflow-x-auto` (`overflow-x: auto` or `scroll`) at every declared viewport and theme:

```js
const CTRL_SEL = 'button, [role="button"], [role="tab"], a, nav li, [data-chip], [data-badge]';
// Control Binary Oracle: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1
// and every non-empty text node Range.getBoundingClientRect() stays inside el.getBoundingClientRect() (+/- 1px).
const RAIL_TABLE_SEL = '[class*="overflow-x-auto"], aside table, [data-rail] table';
// Horizontal Scroll-Container Clipping Oracle: flag when getComputedStyle(el).overflowX in ['auto','scroll']
// and el.scrollWidth > el.clientWidth + 1 hides interactive controls, column headers, or required cells off-edge.
```

- Flag unexpected `...` ellipsis truncation on primary actions, mid-word breaks, single-row toolbar labels wrapping onto `3+` lines, and chopped narrow-rail tables masked by `overflow-x-auto`.

## 4. Typography Scale, Region Budget & Click-Depth Oracles

- **Typography Scale Ceilings & Floors:** Read `parseFloat(getComputedStyle(el).fontSize)` by role (`nav`, `button`, `body`, `h1`-`h3`, chart ticks); enforce declared project ceilings and floors (`>= 12px` chart ticks/labels).
- **Region Budget & Click-Depth:** Compute `primaryRect.height / columnRect.height >= 0.55` and dead panes `<= 15%`. Assert Primary `1 -> N` task entrypoints open in `<= 2` clicks and secondary views in `<= 3` clicks with visible active-route wayfinding (`aria-current="page"`), finishing CTAs inside `window.innerHeight`, and zero duplicate regional action labels.

## 5. Effective-Background Contrast, Rendered Media & Coverage Integrity Oracles

- **Effective Contrast & Accessibility:** Composite translucent overlays over ancestor backgrounds for default, selected, hover, and disabled states; assert WCAG relative luminance `>= 4.5:1` text and `>= 3:1` borders/icons/focus rings, non-transparent forced-colors icon strokes, `>= 24x24 px` targets, and visible labels inside computed accessible names.
- **UI-Only Flows, Same-Scenario Fixtures & `>= 5s` Continuity:** Drive state strictly through rendered controls (`0` database/REST backdoor seeding); source every fixture/clip strictly from the target scenario under test (zero cross-scenario substitution and zero frozen static frames); assert `img.complete && img.naturalWidth > 0`, non-zero canvas `ImageData` pixel variance, `>= 5s` live frame progression, and fail-loud errors on unexpected blocking startup modals.
- **Full-Suite Coverage Breadth Gate & Zero Silent `t.skip`/`.skip`:** Record `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` in the run manifest; require full-suite sweeps before claiming green; fail CI/review diffs adding silent `t.skip` or `.skip` to regression tests (route non-local checks to `EXTERNAL` rows); treat `could_not_look` or missing browser MCP strictly as `NOT RUN`.

## 6. Local `.cache/e2e-media/<run-id>/` Manifest & Self-Healing Decision Tree

Write `manifest.json` inside untracked `.cache/e2e-media/<run-id>/`:

```json
{
  "run_id": "YYYY-MM-DD-scope",
  "head_sha": "<short-sha>",
  "executed_specs": 23,
  "total_specs": 23,
  "tested_scenarios": 12,
  "declared_scenarios": 12,
  "viewports": ["1440x900", "1280x720"],
  "themes": ["light", "dark", "high-contrast"],
  "artifacts": [{ "route": "/primary", "theme": "dark", "viewport": "1440x900", "png": "primary-dark.png", "video": "primary.webm" }],
  "harness_heals": [{ "test": "primary-flow", "reason": "selector-rename", "old": "...", "new": "..." }],
  "oracle_failures": [{ "id": "F-01", "code": "LAYOUT_ROLE_LEAK", "oracle": "overflow-x-auto scrollWidth <= clientWidth", "observed": 420 }]
}
```

**Decision Tree on Any Failure:**
1. *Is the underlying feature visibly working on screen and only the locator, genuine real-data async hydration wait, or ephemeral port collided?* -> **Auto-Heal in Test Harness**, record entry under `harness_heals`, and re-run cleanly.
2. *Did a feature break, shift `> 1px` on theme switch, overflow controls or clip inside `overflow-x-auto`, render oversized typography, exceed `<= 2`/`<= 3` click-depth, fail `naturalWidth > 0` / `>= 5s` progression, use wrong-scenario/frozen fixtures, or show an unexpected blocking startup gate?* -> **Mandatory Product-Code Fix** via 3-tier `@opengsd/gsd-core` ladder (`/gsd-fast`, `/gsd-quick --discuss --validate`, or `--gaps`/`--gaps-only`) + permanent wired regression test (max `2` retries on identical signature before `/gsd-debug --diagnose` or `/gsd-discuss-phase`).

Never suppress a failing numeric Binary Oracle, introduce silent `t.skip`/`.skip`, or commit raw media files from `.cache/e2e-media/` into git.
