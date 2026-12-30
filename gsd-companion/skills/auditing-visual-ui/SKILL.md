---
name: auditing-visual-ui
description: Audit live web UIs and visual captures for layout, clipping, usability, and interactive regressions. Trigger whenever auditing a frontend, checking screenshots or E2E videos, verifying themes or responsive rails, or triaging UI defects into @opengsd/gsd-core.
---

# Auditing Live Visual & Interactive UIs

Verify every user-facing application against the live compiled backend and built frontend bundle over real HTTP/WebSocket routes before signing off a wave or release.

## 1. Live Compiled-Stack Verification Flow

1. **Core Journeys First (`Primary 1 -> N`):** Run primary user workflows and error-recovery loops strictly through visible UI controls before secondary settings or admin views.
2. **Broad Exploratory & Cross-Surface Probing:** Crawl routes, tabs, modals, drawers, and form controls across declared themes, viewports, and roles. Verify every required capability is reachable through the UI and reconcile summary pills against rendered rows.
3. **3-Way Triangulation:** Compare requested requirements (specs, `UI-SPEC.md`, verbatim `operator-words*.md`) against live captures/DOM metrics and claimed tracker status, reporting disagreements first.
4. **Fix Failures First & Gate Blind QA to Layer 4:** Land root-cause code fixes paired with wired regression tests BEFORE re-running broad E2E sweeps.
   Reserve bounded Blind Persona UX runs strictly for Layer 4 after L1 unit, L2 smoke, and L3 scripted E2E pass, separating functional fixes (Path A) from `/gsd-ui-phase` IA redesign (Path B).
5. **Bounded Polish & Continuous Merge:** Cap `/gsd-ui-review` polish rounds at **max `2` rounds** before escalating unresolved subjective questions to `/gsd-discuss-phase` or the operator; merge promptly at verified `0 P0 / 0 P1` on `HEAD`.

## 2. Captures, Tracked Reports & Web Visual Review

- **Untracked Media & Full Bundle Closeout (`.cache/e2e-media/<run-id>/`):** Store `.png` screenshots, `2x`-`4x` crops, `.webm`/`.mp4` recordings, scorecards, debriefs, and a JSON manifest outside git (`0` tracked binaries).
  Mirror the full scrubbed media bundle (beyond summary `.md` files, `_COMPLETE.json` last) at closeout.
- **Fail-Closed Observer & Fixture Integrity:** Assert single-browser observer attachment (`recorded_clicks > 0` before trusting `0` errors or `0s` hesitation), grade null scores as `NOT RUN`, and fail closed on missing real fixtures.
- **Tracked Reports (`docs/audits/ui-reviews/YYYY-MM-DD-<scope>/`):** Write tracked Markdown (`<= 45 KB`/file) to `FINDINGS.md`, `FIX-PROPOSALS.md`, `REQUIREMENTS-AUDIT.md`, and `BACKLOG.md`, citing exact capture filenames and timestamps (`.planning/ui-reviews/` stays scratch).
- **Web Chat Visual Review:** Over the 2-tool remote bridge, ask the operator to attach fresh screenshots, crops, or keyframe strips in chat before signing off visual details.
- **Opt-In Probing & Missing Tools:** Enable `live_dom_uat`, `deep_verify`, and `ui_interaction_capture` via the repo UI profile when browser MCPs (`tier: "full"`) and `CHROME_BIN` are live; classify missing browser MCPs or `could_not_look` strictly as `NOT RUN`.

## 3. On-Demand Reference

Load [`references/live-e2e-and-media.md`](references/live-e2e-and-media.md) for human-like pointer/portal mechanics, full-suite coverage breadth, horizontal `overflow-x-auto` clipping checks, numeric thresholds, the 8-code taxonomy, and 3-tier GSD triage.

## 4. Safety Boundary

Never claim visual or interactive sign-off from unit tests, static prop checks, narrow spec subsets, skipped regressions, or `could_not_look` results alone, and keep screenshot and video binaries untracked outside git.
