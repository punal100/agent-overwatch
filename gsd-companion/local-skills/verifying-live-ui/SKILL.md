---
name: verifying-live-ui
description: Verify live compiled web apps with human-like browser interaction, layout and clipping checks, full-suite coverage breadth, and micro-UX thresholds. Trigger when testing a live frontend stack, auditing themes or layout, or triaging E2E UI bugs.
---

# Verifying Live Compiled UIs

Install into `~/.gemini/config/skills/`, `~/.config/opencode/skills/`, and `~/.agents/skills/`, and wire into `.planning/config.json` `agent_skills` alongside `improving-autonomously`.

## 1. Boot Live Stack & Run Human-Like Browser Checks

1. **Fresh Compiled Stack:** Compare source and lockfile mtimes against built bundles, rebuild stale artifacts automatically, and boot the real compiled backend + frontend over live HTTP/WebSocket routes on ephemeral per-run ports (stopping probe servers cleanly once checks finish).
2. **Browser Tool Readiness:** Check isolated DevTools MCP (`live_dom_uat`), browser automation MCP (`deep_verify`), and `CHROME_BIN` (`ui_interaction_capture`) when opted in; classify missing browser MCPs or `could_not_look` strictly as `NOT RUN`.
3. **Human-Like Pointer & UI-Only Flows:** Inject a non-intercepting visible cursor overlay (`pointer-events: none`), click ripple ring, and paced pointer movement. Drive all flows strictly through visible UI controls using full pointer/focus user events on portals.
4. **Core Journeys & Breadth:** Run `Primary 1 -> N` flows and recovery loops first, then crawl routes, tabs, modals, and controls across roles, themes, and viewports reconciling pills against rows.
   Report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios` alongside pass rates.
5. **Local Untracked Media:** Write `.png` screenshots, `2x`-`4x` crops for dense controls or P0/P1 findings, `.webm`/`.mp4` videos, and a JSON manifest in `.cache/e2e-media/<run-id>/`, confirming `0` tracked media binaries in `git status --short`.

## 2. Thresholds, Root-Cause Fixes & Tracked Reports

- **Detailed Thresholds:** Load [`references/ui-checks-and-thresholds.md`](references/ui-checks-and-thresholds.md) for all 10 micro-UX checks, horizontal `overflow-x-auto` clipping, same-scenario fixtures, zero skipped regressions, 8-code taxonomy, and triage rules.
- **Layered Pyramid & Telemetry Integrity:** Load [`references/layered-qa-and-telemetry.md`](references/layered-qa-and-telemetry.md) for the 4-layer pyramid (Blind Persona at Layer 4 only) and capability isolation.
  Covers fail-closed observer attachment (`recorded_clicks > 0`), real-fixture enforcement, null-score `NOT RUN`, and Path A vs. Path B (`/gsd-ui-phase`) separation.
- **Fix Failures Before Broad Sweeps:** Land root-cause product fixes paired with permanent regression tests wired into the primary runner and CI BEFORE re-running broad multi-minute E2E sweeps.
- **Tracked Reports & Bounded Polish:** Write tracked reports (`<= 45 KB`/file) to `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/` (`.planning/ui-reviews/` stays scratch).
  Cap `/gsd-ui-review` polish at **max `2` rounds**, identical-signature retries at **max `2`**, and merge at `0 P0 / 0 P1` on `HEAD`.
- **GSD Routing:** Route via `/gsd-fast` (`1-2` files), unattended `/gsd-quick --validate` (`2-5` files / test wiring), `/gsd-phase` + `--auto` / `--gaps` / `--gaps-only` / `/gsd-audit-fix` (cross-layer), or `/gsd-debug --diagnose` (unclear root cause).

## 3. Safety Boundary

Never weaken numeric thresholds, add `t.skip` or `.skip` on regressions, substitute frozen or wrong-scenario fixtures, treat `could_not_look` as passing, seed backend state to bypass UI flows, auto-dismiss unexpected blocking modals, or commit `.cache/e2e-media/` binaries.
