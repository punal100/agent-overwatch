# visual-audit — Screenshot-First Visual & UI Audit

**When to use:** Auditing live Primary `1 -> N` screens, Zero-Hidden-Feature and Outcome-Clarity gates, and local `.cache/e2e-media/` screenshots or video recordings with max-2 visual-critic cap and continuous merge on `0 P0 / 0 P1` (edit only Line 2).

```text
@visual-ui-audit @gsd-t3-cockpit
Target: [SCREENS_OR_URL_OR_RUN_ID]

Assume the active locked project and follow the bundled visual UI audit skill (including its 1-hop `e2e-and-media-protocol.md` reference) to audit the Line-2 target against exact current `HEAD`. Store tracked reports under `.planning/ui-reviews/` and keep all raw screenshots, crops, and E2E video recordings untracked under local `.cache/e2e-media/`.

Primary `1 -> N` Visual & Usability Audit Steps:
1. **Asked (contract & requirements):** Read `AGENTS.md`, `.agents/local/checklist.md`, active requirements, `UI-SPEC.md`, design-token contract, and approved visual references.
2. **Observed (live Primary `1 -> N` + local media + operator paste):** Inspect fresh live screenshots, `2x`-`4x` zoomed crops on dense controls, and E2E video recordings from local `.cache/e2e-media/` covering core Primary `1 -> N` user journeys first (before secondary views or synthetic harnesses), backed by live DOM/network/console telemetry and source checks. When supervising over the 2-tool Web bridge, ask the operator to paste or attach fresh screenshots, crops, or keyframe strips in chat before issuing a pass verdict.
3. **Claimed & Mandatory Gates:** Cross-check `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md`, enforcing:
   - **Zero-Hidden-Feature Gate:** 100% of advertised capabilities visibly exposed and reachable through the UI.
   - **End-to-End Usability & Outcome-Clarity Gate:** First-time operator can complete Primary `1 -> N` tasks strictly via UI with unmistakable verdicts, evidence, and visible typed non-pass states.
   - **Fail-Closed Auth & Visual Fidelity:** Clean unauthorized rejection (`401`/`403`, zero leaked nav) plus zero clipping, overlap, dead panes, or weak contrast.
4. **Emit 8-code `FINDINGS.md` & 100%-mapped `FIX-PROPOSALS.md`:** Classify every discrepancy (`F-01`, `F-02`, ...) using the 8-code taxonomy (`P0`/`P1`/`P2`), exact `.cache/e2e-media/` filenames/timestamps, and 1:1 binary pass/fail oracles; confirm `git status --short` contains zero tracked media binaries.
5. **Anti-livelock & continuous merge:** Enforce **max `2` visual-critic polish rounds** (escalating unresolved disputes to `/gsd-discuss-phase` or operator decision) and mark branches ready for **continuous merge immediately at verified `0 P0 / 0 P1`** on current `HEAD`.

Open your reply with `Verified against:` listing report paths, `.cache/e2e-media/` capture filenames, `git status --short`, critic round count, and short HEAD SHA, then present the gaps-first findings summary (`P0`/`P1`/`P2`) and merge/escalation verdict.

Done when: Primary `1 -> N` + Zero-Hidden-Feature/Usability audit emits 8-code `FINDINGS.md` and 100%-mapped `FIX-PROPOSALS.md`, `git status --short` confirms zero tracked binaries, max-2 critic / `0 P0 / 0 P1` merge status is stated, and evidence appears under `Verified against:`.
```
