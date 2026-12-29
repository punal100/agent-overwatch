# visual-audit — Screenshot-First Visual & UI Audit

**When to use:** Auditing live Primary `1 -> N` screens, Full-Suite Coverage Breadth, horizontal scroll-container clipping (`overflow-x-auto`), Zero-Hidden-Feature and Outcome-Clarity gates, and local `.cache/e2e-media/` screenshots or videos via native `/gsd-ui-review` with max-2 visual-critic cap and continuous merge on `0 P0 / 0 P1` (edit only Line 2).

```text
@visual-ui-audit @gsd-t3-cockpit
Target: [SCREENS_OR_URL_OR_RUN_ID]

Assume the active locked project and follow the bundled visual UI audit skill (and 1-hop `e2e-and-media-protocol.md`) alongside native `/gsd-ui-review` to audit Line-2 target against current `HEAD`. Store tracked reports in `docs/audits/ui-reviews/` (reserving `.planning/ui-reviews/` for gitignored screenshot scratch cleaned during `/gsd-complete-milestone`) and keep raw screenshots, crops, and E2E videos untracked in `.cache/e2e-media/`.

Primary `1 -> N` Visual, Breadth & Usability Audit Steps:
1. **Asked (contract & requirements):** Read `AGENTS.md`, standing `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), active requirements, `UI-SPEC.md`, design-token contract, `operator-words*.md` quotes, and visual references.
2. **Observed (live Primary `1 -> N` + local media + operator paste):** Inspect fresh screenshots, `2x`-`4x` crops, and visible-cursor E2E videos in `.cache/e2e-media/` covering Primary `1 -> N` journeys first (same-scenario authentic fixtures, zero frozen static frames), backed by live DOM/network/console telemetry. Treat `could_not_look` or missing browser MCP strictly as `NOT RUN`. Over the 2-tool Web bridge, ask the operator to paste fresh captures or keyframe strips in chat before issuing a pass verdict.
3. **Claimed & Mandatory Gates:** Cross-check `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md`, enforcing:
   - **Full-Suite Coverage Breadth & Zero Silent Skipping:** Report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` alongside pass rates; flag silent `t.skip`/`.skip`.
   - **Zero-Hidden-Feature & Outcome-Clarity:** 100% of advertised capabilities visibly reachable via UI; first-time user completes Primary `1 -> N` tasks strictly via UI with clear verdicts, evidence, and typed non-pass states.
   - **Fail-Closed Auth, Control Overflow & Horizontal Clipping:** Unauthorized rejection (`401`/`403`, zero leaked nav), theme stability (`<= 1px` / `CLS === 0`), control `scrollWidth <= clientWidth`, AND inspection of narrow rails/tables in `overflow-x-auto` where inner `scrollWidth > clientWidth` clips headers, columns, or controls.
4. **Emit 8-code `FINDINGS.md` & 100%-mapped `FIX-PROPOSALS.md`:** Classify findings (`F-01`, `F-02`, ...) with 8 codes (`P0`/`P1`/`P2`), breadth ratios, `.cache/e2e-media/` filenames/timestamps, and 1:1 Binary Oracles; confirm zero tracked binaries in `git status --short`.
5. **Anti-livelock & continuous merge:** Enforce **max `2` visual-critic rounds** (escalate unresolved disputes to `/gsd-discuss-phase` or operator) and mark ready for **continuous merge at verified `0 P0 / 0 P1`** on `HEAD`.

Open your reply with `Verified against:` listing report paths, `.cache/e2e-media/` filenames, breadth ratios, `git status --short`, critic round count, and short HEAD SHA, then present the gaps-first findings (`P0`/`P1`/`P2`) and merge/escalation verdict.

Done when: Primary `1 -> N` + Full-Suite Breadth + `overflow-x-auto` clipping + Zero-Hidden-Feature/Usability audit emits 8-code `FINDINGS.md` & `FIX-PROPOSALS.md`, zero tracked binaries confirm, max-2 / `0 P0 / 0 P1` merge verdict states, and evidence appears under `Verified against:`.
```
