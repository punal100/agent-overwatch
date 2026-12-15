---
name: repo-ui-audit
description: Use when a UI worker or visual verifier captures screenshots and checks layout, copy, and accessibility in this repository.
---
# Repository UI Audit

Optional project template loaded only by UI workers and visual verifiers. Replace `<placeholder>` values with repository-specific commands, keep the procedure deterministic, and keep this file lean (`<= 90` lines and `<= 4 KB`).

## When to Load

- Load for visual, layout, responsive, copy, or accessibility changes and for visual verification gates.
- Skip for pure backend, CLI, build, or documentation changes with no user-visible surface.
- Pair with `repo-guardrails` for frozen files, forbidden copy, and repository guard commands.

## Launch & Preview

- Start command: `<command>`
- Preview URL or entry point: `<url-or-path>`
- Required fixture or seeded data: `<fixture command or dataset>`
- Teardown command: `<command>`

## Screenshot Capture

Capture deterministic screenshots for every changed surface and store them under an untracked cache directory.

- Output directory: `.cache/ui-audit/`
- Capture command: `<command> --output .cache/ui-audit/<case>.png`
- Required viewports: `<width>x<height>`, `<width>x<height>`
- Required states: default, loading, empty, error, and `<repo-specific state>`
- Required themes or variants: `<light|dark|locale or none>`

## Visual Checklist

- Layout holds at every required viewport with no clipping, overlap, or unexpected scroll.
- Text and icons respect spacing, alignment, truncation, and long-content behavior.
- Loading, empty, error, and disabled states are visually distinct and actionable.
- Copy matches the repository terminology and contains none of the forbidden strings.
- Focus, hover, active, and selected states are visible and consistent.

## Accessibility Checklist

- Every interactive control is reachable and operable by keyboard in a logical order.
- Focus is visible and returns predictably after dialogs, menus, or navigation.
- Images, icons, inputs, and regions expose correct names, roles, and states.
- Text and UI contrast meet the repository target; color is not the only signal.
- Motion respects reduced-motion preferences and no animation blocks interaction.

## Evidence & Verdict

- Attach screenshot paths, viewport sizes, commands run, and exit codes to the handback or verifier report.
- Report each issue with exact `file:line`, affected viewport or state, and expected versus observed behavior.
- Mark the UI gate PASS only when required screenshots are fresh from the current tree and all checklist items pass.
- Mark the UI gate PARTIAL or FAIL when a state, viewport, or accessibility check is missing or substituted.
