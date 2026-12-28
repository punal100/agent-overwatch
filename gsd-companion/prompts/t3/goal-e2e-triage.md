# goal-e2e-triage — Live Primary 1-to-N E2E Probing & 3-Tier GSD Triage

**When to use:** Running live compiled-stack Primary `1 -> N` plus autonomous exploratory self-navigation E2E, capturing local screenshots and video recordings, classifying defects with the 8-code taxonomy, diagnosing via `/gsd-verify-work` and `/gsd-debug --diagnose`, and routing fixes through the 3-tier GSD ladder (edit only Line 2).

```text
/goal # Mission -- Live E2E Probing & 3-Tier GSD Triage
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | MediaDir: [E2E_MEDIA_RUN_DIR]

Verify Line-2 target live on the compiled stack, save untracked media in Line-2 dir, classify defects with the 8-code taxonomy, and close them via 3-tier `@opengsd/gsd-core` routing. Follow `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 0 -- Resume, Probing Config & Live Stack
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` (`workflow.use_worktrees: false`).
- Confirm `.planning/config.json` enables `live_dom_uat`, `deep_verify`, `deep_verify_all_phases`, `ui_interaction_capture`, `skip_discuss: false`. Boot real compiled backend and built frontend (zero closure-injection mocks).

# Step 1 -- Authentic Human-Like Primary `1 -> N`, Combinatorial & Exploratory Capture
1. Run **Primary `1 -> N` journeys** first (happy path + recovery) with a visible DOM cursor overlay, click ripple, and paced interpolated pointer; use UI-only flows (zero database/REST backdoor seeding); assert `naturalWidth > 0`, non-uniform canvas variance, and `>= 5s` continuous progression; fail loudly on unrequested blocking startup modals.
2. Run **pairwise combinatorial** E2E (pre-login, multi-role, disabled resources), **cross-surface DOM contradiction probes** (status pills vs table rows), and **exploratory self-navigation** via `gsd-dom-verifier`, `gsd-behavior-verifier`, and `/gsd-ui-review` using full pointer/focus user-event portal helpers asserting DOM/HTTP/console, fail-closed auth (`401`/`403`, zero leaked nav), **Zero-Hidden-Feature**, and **Outcome-Clarity**.
3. Save untracked screenshots, `2x`-`4x` crops, and visible-cursor E2E video in Line-2 dir under `.cache/e2e-media/` (`0` tracked binaries in `git status --short`).

# Step 2 -- 8-Code Triage, Diagnosis & 3-Tier GSD Routing
1. Write `.planning/ui-reviews/` `FINDINGS.md` and 100%-mapped `FIX-PROPOSALS.md` with `P0`/`P1`/`P2`, 8 codes (`UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`), media timestamps, and `fails_when` oracles.
2. Run `/gsd-verify-work` and `/gsd-debug --diagnose` on unclear causes. Route Tier 3 (`1-2` files) to `/gsd-fast` + wired E2E test, Tier 2 (`2-5` files) to `/gsd-quick --discuss`, Tier 1 (cross-layer/auth/wiring) to `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work`.
3. Enforce max `2` retries/tier and max `2` visual-critic rounds (escalate to `/gsd-discuss-phase` or operator). Re-run E2E on new `HEAD`, confirm `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, clean `git status --short`, continuous merge at `0 P0 / 0 P1`, and submit `goal_report` `complete`.

Done when: visible-cursor Primary `1 -> N` + pairwise/cross-surface + self-navigation captures `.cache/e2e-media/` media, 8-code reports + 3-tier fixes + wired E2E tests + `fails_when` + `state.validate --strict` (`valid === true && scope === "complete"`) pass at `0 P0 / 0 P1` with `goal_report` submitted.
```
