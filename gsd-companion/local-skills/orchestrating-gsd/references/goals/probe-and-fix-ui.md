# probe-and-fix-ui -- Live Compiled-Stack UI Probe & 3-Tier Remediation

**When to use:** Loading `verifying-live-ui` and `improving-autonomously` to run live compiled-stack browser verification, horizontal clipping checks, local `.cache/e2e-media/` captures, and GSD UI fixes (edit only Line 2).

```text
/goal # Mission -- Live UI Probe & Remediation
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | MediaDir: [E2E_MEDIA_RUN_DIR]

Verify Line-2 target against the live compiled stack and fix confirmed UI defects via `@opengsd/gsd-core` following `AGENTS.md`, `verifying-live-ui`, `improving-autonomously`, `orchestrating-gsd`, and `.agents/local/checklist.md`.

# Step 0 -- Load Skills, Workflows & Boot Stack
- Load `verifying-live-ui`, `improving-autonomously`, `orchestrating-gsd`, and native GSD workflow (`gsd-ui-review` / `gsd-quick` via `skill` on OpenCode or `read_file` / MCP `gsd://workflows/` on Antigravity).
- Check source/lockfile mtimes against built bundles, rebuild stale artifacts, and boot compiled backend + frontend on ephemeral ports; mark missing browser MCPs or `could_not_look` as `NOT RUN`.

# Step 1 -- Probe & Capture Media
1. Run human-like visible-cursor browser E2E via UI controls covering `Primary 1 -> N`, exploratory crawling, pairwise role/theme/viewport checks, and DOM consistency; report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios`.
2. Check all 10 micro-UX thresholds (`>= 55%` primary surface, theme shift `<= 1px` & `CLS === 0`, control overflow, horizontal `overflow-x-auto` rail/table clipping, click-depth `<= 2`/`<= 3`, contrast `>= 4.5:1`/`>= 3:1`).
3. Verify `naturalWidth > 0`, `>= 5s` live progression, same-scenario authentic fixtures, and zero skipped regressions (`t.skip`/`.skip`).
4. Save untracked captures in `.cache/e2e-media/` (Line-2 MediaDir) and write tracked `FINDINGS.md` and `FIX-PROPOSALS.md` in `docs/audits/ui-reviews/YYYY-MM-DD-{scope}/` using the 8-code taxonomy.

# Step 2 -- Fix Root Causes First & Re-Verify
- Patch failing product root causes + permanent wired tests BEFORE broad sweeps (`/gsd-fast`, `/gsd-quick --validate`, or `/gsd-phase` + `--auto`; max `2` `/gsd-ui-review` polish rounds).
- Use concise Conventional Commits (`type(scope): summary`), confirm `0` tracked binaries and `0 P0 / 0 P1` on `HEAD`, and submit `goal_report` when registered (else emit counts and verified proof).

Done when: live UI sweeps pass with full breadth, `0 P0 / 0 P1`, wired tests, clean `git status`, and summary or `goal_report` is emitted.
```
