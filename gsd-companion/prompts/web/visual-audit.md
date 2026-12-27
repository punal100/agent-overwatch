# visual-audit — Screenshot-First Visual & UI Audit

**When to use:** Running a Gemini Web screenshot-first three-way disagreement visual audit (edit only Line 2 `Surface:`) with optional 3-run majority-rule black-box UX video review to emit raw findings and 100%-mapped root-cause fix proposals with binary pass/fail oracles.

```text
@visual-ui-audit @gsd-t3-cockpit
Surface: [PHASE_OR_SURFACE]

Assume the active locked project and audit the Line-2 surface, storing tracked reports in a dated scoped folder under `.planning/ui-reviews/` and keeping binary screenshots and UX video recordings untracked under `.cache/ui-reviews/` (plus optional Drive mirror under `results/ui-reviews/` with `_COMPLETE.json` copied last).

Three-Way Disagreement Audit Steps:
1. **Asked:** Read repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, the active requirement set (live `.planning/REQUIREMENTS.md` when present, else archived milestone requirements), phase `UI-SPEC.md`, design-token contract, and approved prototype or generated visual references (prototype refs = content/layout truth; generated refs = visual-quality target).
2. **Observed:** Inspect fresh Playwright or live-runtime screenshots across required viewports (offloading heavy Playwright capture/video suites from LocalPC to remote VMs to keep LocalPC lightweight) plus `2x`-`4x` zoomed crops on dense controls, typography, status badges, spacing, and alignment, backed by targeted source-file checks covering tokens, CSS/Tailwind classes, and component state. For interactive workflows or animations, run the optional **3-Run Majority-Rule Black-Box UX Video Review**: inspect 3 fresh end-to-end user-flow recordings strictly as a first-time user alongside static screenshots and crops, requiring majority agreement (`>= 2/3` clean runs) before passing interactive UX. When operating over the 2-tool Web MCP bridge, ask the operator to paste or attach fresh screenshots, crops, and recordings or keyframe strips in chat before judging visual compliance.
3. **Claimed:** Read the latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md` assertions, treating functional test passes and visual sign-off as distinct gates.
4. **Write `FINDINGS.md`:** Save every Asked vs Observed vs Claimed discrepancy to `FINDINGS.md` inside the dated `.planning/ui-reviews/` audit folder using sequential finding IDs, severity (`critical`, `major`, or `minor`), capture filename and crop region (plus run number and timestamp for video findings), source anchor, and verified root cause.
5. **Write 100%-mapped `FIX-PROPOSALS.md`:** Save `FIX-PROPOSALS.md` in the same audit folder with an exact 1:1 root-cause proposal for every finding ID, specifying target files, minimal design-system-compliant fix, and a **binary pass/fail oracle** measurable on re-capture.
6. **Verify binary hygiene, Git status & coverage:** Confirm 100% ID coverage between `FINDINGS.md` and `FIX-PROPOSALS.md`, then run `git status --short` to verify that `FINDINGS.md` and `FIX-PROPOSALS.md` are tracked cleanly while all PNG screenshots, crops, and video recordings remain untracked in `.cache/` or Drive `results/`.

Open your reply with `Verified against:` listing report paths, capture filenames, `git status --short`, and short HEAD SHA, then return a compact findings summary table and overall visual verdict (`PASS` or `GAPS_FOUND`, routing `GAPS_FOUND` fixes via `approve-exec` or `dispatch-goal` once approved).

Done when: `FINDINGS.md` and 100%-mapped `FIX-PROPOSALS.md` with binary pass/fail oracles are written under `.planning/ui-reviews/`, `git status --short` confirms zero tracked binary PNGs or video files, and the visual verdict is reported under `Verified against:`.
```
