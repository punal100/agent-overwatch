---
name: visual-ui-audit
description: Perform a screenshot-first three-way disagreement visual/UX and requirements audit with optional 3-run majority-rule black-box UX video review, 100%-mapped root-cause fix proposals, and binary pass/fail oracles.
---

# Visual & UI Audit

## 1. Screenshot-First Three-Way Disagreement Method

Compare three independent sources of truth before signing off any user-facing UI surface:

1. **Asked:** Repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, active requirements (`.planning/REQUIREMENTS.md` or `.planning/milestones/vX.Y-REQUIREMENTS.md`), phase `UI-SPEC.md`, design-token contract, and approved prototype/generated visual references (prototype refs = content/layout truth; generated refs = visual-quality target).
2. **Observed:** Fresh Playwright or live-runtime screenshots across required viewports (offload heavy Playwright capture/video suites from LocalPC to remote VMs to keep LocalPC lightweight and T3 subagents responsive), `2x`-`4x` zoomed crops on dense controls, typography, badges, borders, and alignment, plus targeted source checks (tokens, CSS/Tailwind classes, component markup, and state handling for loading/empty/error/success).
3. **Claimed:** Latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md` assertions.

When operating through the 2-tool remote MCP bridge, ask the operator to paste or attach the fresh screenshots, `2x`-`4x` crops, and UX recordings or keyframe strips in chat so every claim is verified visually. Treat functional test passes and visual sign-off as separate gates and check four high-signal UI/UX nitpicks on every pass:
- **Dead/empty panes & layout:** Flag blank cards, orphaned panels, misaligned grids, overflow scrollbars, or dead-end empty states lacking clear guidance.
- **Clipped or truncated text:** Inspect `2x`-`4x` crops for cut-off labels, overlapping badges, wrapped controls, or unreadable micro-typography across breakpoints.
- **State & contrast legibility:** Verify hover, disabled, focus-ring, and forced-colors contrast plus keyboard focus visibility on every interactive control.
- **Primary CTA & UX clarity:** Surface buried primary CTAs, competing visual hierarchy, or ambiguous UX requirements needing explicit operator clarification.

## 2. Optional 3-Run Majority-Rule Black-Box UX Video Review

For interactive workflows, multi-step flows, modals, drag/drop, or animations, complement static screenshots and crops with black-box video review:

- Record **3 fresh end-to-end user-flow runs** (Playwright video or screen capture) and review each recording strictly as a **first-time black-box user** evaluating discoverability, responsiveness, layout stability, and state transitions.
- Require **majority agreement (`>= 2/3` clean runs)** across the 3 fresh runs before signing off interactive UX alongside static screenshot compliance.
- Cite run number (`run-1`/`run-2`/`run-3`) and timestamp for every interactive defect (jitter, flicker, dead click, stalled loader, focus trap) in `FINDINGS.md` and map each 1:1 to a binary pass/fail oracle in `FIX-PROPOSALS.md`.

## 3. Output Locations & Binary Hygiene

- **Tracked Markdown reports:** Write raw findings and fix proposals into:
  - `.planning/ui-reviews/YYYY-MM-DD-<scope>/FINDINGS.md`
  - `.planning/ui-reviews/YYYY-MM-DD-<scope>/FIX-PROPOSALS.md`
- **Untracked PNG & video captures:** Keep raw screenshots, `2x`-`4x` crops, and `.webm`/`.mp4` recordings untracked in `.cache/ui-reviews/YYYY-MM-DD-<scope>/` locally or mirrored to Drive `<DRIVE_ROOT>/<project>/results/ui-reviews/YYYY-MM-DD-<scope>/` with `_COMPLETE.json` uploaded last.
- **Git cleanliness check:** After writing tracked `.planning/ui-reviews/YYYY-MM-DD-<scope>/{FINDINGS,FIX-PROPOSALS}.md`, run `git status --short` to confirm only the tracked Markdown reports are modified or staged and zero binary PNGs or video files appear as tracked files.
- Reference exact capture filenames, crop coordinates, and video timestamps inside `FINDINGS.md` so every observation stays reproducible.

## 4. Finding Schema (`FINDINGS.md`)

Record every discrepancy between Asked, Observed, and Claimed with:

- **ID:** Sequential identifier (`UI-1`, `UI-2`, ...).
- **Severity:** `critical`, `major`, or `minor`.
- **Disagreement:** Exact contrast across `Asked` vs `Observed` (screenshot/crop or video run+timestamp + source line) vs `Claimed`.
- **Root Cause:** Concrete code/token/layout/state cause verified in source files.

## 5. 100%-Mapped Fix Proposals & Binary Oracles (`FIX-PROPOSALS.md`)

Guarantee a strict 1:1 mapping where every `UI-<N>` in `FINDINGS.md` has a matching root-cause proposal in `FIX-PROPOSALS.md`:

- **Target Files:** Explicit file paths and symbol/class anchors to edit.
- **Minimal Root-Cause Fix:** Concrete change grounded in the project's existing design system and tokens.
- **Binary Pass/Fail Oracle:** Objective assertion verifiable on re-capture (exact computed token/color, bounding-box alignment tolerance, visible state copy, contrast ratio, screenshot diff, or `>= 2/3` clean video-run pass).

Verify 100% ID coverage between `FINDINGS.md` and `FIX-PROPOSALS.md`, verify `git status --short`, and close every report with `Verified against: <captures, files, HEAD SHA>`.

## 6. Safety Boundary

Never mark a visual review passed from functional test output alone or overwrite approved baseline screenshots to silence an unexplained visual regression.
