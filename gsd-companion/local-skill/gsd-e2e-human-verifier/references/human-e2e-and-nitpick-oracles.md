# Human-Like E2E & Micro-UX Binary Oracles Reference

1-hop framework-agnostic implementation reference for `gsd-e2e-human-verifier`. Adapt every blueprint below to the repository's native browser automation driver and test runner.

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

- **Paced Interpolation:** Move the pointer across `12`-`20` interpolated steps (`~12`-`18ms` per step) from the prior coordinates to target element center `(rect.left + rect.width / 2, rect.top + rect.height / 2)` before dispatching full pointer/focus user-event sequences (`pointerdown` -> `focus` -> `pointerup` -> `click`).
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

## 3. Button, Tab, Chip & Nav Text Overflow Oracle

Inspect every interactive label container at every declared viewport and theme:

```js
const CTRL_SEL = 'button, [role="button"], [role="tab"], a, nav li, [data-chip], [data-badge]';
// Binary Oracle per visible element:
// 1. el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1
// 2. For every non-empty text node inside el: Range.getBoundingClientRect() stays inside el.getBoundingClientRect() (+/- 1px).
```

- Flag unexpected `...` ellipsis truncation on primary actions, mid-word breaks, or single-row toolbar labels wrapping into `3+` stacked lines.

## 4. Typography Scale & Viewport Region-Budget Oracle

- **Typography Scale Ceilings & Floors:** Read `parseFloat(getComputedStyle(el).fontSize)` by role (`nav`, `button`, `body`, `h1`-`h3`, chart ticks). Enforce declared project ceilings (catching oversized headings or inflated button text) and floors (`>= 12px` for chart axis ticks and data labels).
- **Region Budget:** Compute `primaryRect.height / columnRect.height >= 0.55` for the primary working surface; flag stacked chrome eating `> 45%` of viewport height or empty dead panes covering `> 15%` of viewport area without content or an actionable CTA.

## 5. Navigation Click-Depth, Buried CTAs & Duplicate Controls Oracle

- **Click-Depth Bounds:** Starting from default landing route, assert every Primary `1 -> N` task entrypoint opens in `<= 2` clicks and every secondary settings/admin screen opens in `<= 3` clicks.
- **Wayfinding & Finishing CTA Visibility:** Assert active route indicator (`aria-current="page"` or active tab state) is visible on every route, finishing CTAs satisfy `ctaRect.bottom <= window.innerHeight` without scrolling, and zero regional containers render duplicate identical action labels.

## 6. Effective-Background Luminance Contrast & Accessibility Oracle

- **Effective Contrast:** Composite translucent overlays over ancestor background colors for default, selected, hover, and disabled states; compute WCAG relative luminance `(L_light + 0.05) / (L_dark + 0.05)` and assert `>= 4.5:1` for text and `>= 3:1` for borders, icons, and focus indicators.
- **Forced-Colors & Target Floors:** Assert icon-only buttons render non-transparent strokes/fills under forced-colors, interactive targets measure `>= 24x24 px`, and visible text labels are contained inside computed accessible names.

## 7. Rendered Media, Pixel Variance & `>= 5s` Continuity Oracle

- **UI-Only Flows:** Drive state strictly through rendered controls; assert `0` database or REST backdoor seeding calls inside user-journey tests.
- **Pixel & Stream Proof:** Assert `img.complete && img.naturalWidth > 0`, sample canvas `ImageData` confirming non-zero pixel variance across pixels (rejecting blank or solid black frames), and compare frames separated by `>= 5s` confirming live stream or state progression (plus fail-loud error on any unexpected blocking startup modal).

## 8. Local `.cache/e2e-media/<run-id>/` Manifest & Self-Healing Decision Tree

Write `manifest.json` inside untracked `.cache/e2e-media/<run-id>/`:

```json
{
  "run_id": "YYYY-MM-DD-scope",
  "head_sha": "<short-sha>",
  "viewports": ["1440x900", "1280x720"],
  "themes": ["light", "dark", "high-contrast"],
  "artifacts": [{ "route": "/primary", "theme": "dark", "viewport": "1440x900", "png": "primary-dark.png", "video": "primary.webm" }],
  "harness_heals": [{ "test": "primary-flow", "reason": "selector-rename", "old": "...", "new": "..." }],
  "oracle_failures": [{ "id": "F-01", "code": "USABILITY_CLARITY_DEFECT", "oracle": "theme_shift_px <= 1", "observed": 6 }]
}
```

**Decision Tree on Any Failure:**
1. *Is the underlying feature visibly working on screen and only the locator, genuine real-data async hydration wait, or temp port collided?* -> **Auto-Heal in Test Harness**, record entry under `harness_heals`, and re-run cleanly.
2. *Did a feature break, disappear, shift `> 1px` on theme switch, overflow button text, render oversized typography, exceed `<= 2`/`<= 3` click-depth, fail `naturalWidth > 0` / `>= 5s` progression, or show an unexpected blocking startup gate?* -> **Mandatory Product-Code Fix** via 3-tier `@opengsd/gsd-core` ladder + permanent wired regression test (max `2` retries on identical signature before `/gsd-debug --diagnose` or `/gsd-discuss-phase`).

Never suppress a failing numeric Binary Oracle inside the test harness or commit raw media files from `.cache/e2e-media/` into git.
