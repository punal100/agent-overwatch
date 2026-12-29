# audit-visual-ui — Screenshot & Live Visual UI Audit

**When to use:** Auditing live screenshots, `2x`-`4x` crops, or browser E2E videos in `.cache/e2e-media/` against specs and `operator-words*.md` using numeric micro-UX thresholds and bounded polish caps (edit Line 2).

```text
@LocalPC @auditing-visual-ui
Target: [SCREENS_OR_URL_OR_RUN_ID]

Assume the locked project and follow `auditing-visual-ui` (`references/live-e2e-and-media.md`). Audit Line-2 Target against current `HEAD`.

1. **Gather Fresh Captures:** Inspect `.cache/e2e-media/` manifests and captures matching current `HEAD` (tagging older captures `re-verify`); ask the operator to attach fresh screenshots, crops, or keyframe strips in chat for visual review.
2. **Triangulate & Measure:** Compare specs and verbatim `operator-words*.md` vs live captures/DOM vs claimed status across all 10 micro-UX checks (`>= 55%` surface, `<= 1px` theme shift, `CLS === 0`, control + `overflow-x-auto` clipping).
3. **Verify Continuity & Breadth:** Check typography ceilings, click-depth (`<= 2`/`<= 3`), contrast (`>= 4.5:1`/`>= 3:1`), `naturalWidth > 0`, `>= 5s` live progression, and `executed_specs / total_specs`.
4. **Report & Route:** Write tracked `FINDINGS.md` and 1:1 `FIX-PROPOSALS.md` in `docs/audits/ui-reviews/YYYY-MM-DD-{scope}/` using the 8-code taxonomy. Fix failing root causes first and cap `/gsd-ui-review` polish at max `2` rounds.

Open with `Verified against:` (captures, breadth ratio, short `HEAD` SHA), listing `P0`/`P1` findings before passing checks.

Done when: findings map 1:1 to numeric pass/fail thresholds and GSD routes under `Verified against:`.
```
