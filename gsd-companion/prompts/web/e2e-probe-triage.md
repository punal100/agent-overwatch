# e2e-probe-triage — Iterative Live E2E Self-Navigation, Probing & 3-Tier GSD Triage

**When to use:** Running live Primary `1 -> N` E2E plus autonomous exploratory route/control self-navigation with local `.cache/e2e-media/` screenshots and video, classifying failures with the 8-code taxonomy, and routing verified defects into 3-tier `@opengsd/gsd-core` remediation (edit only Line 2).

```text
@visual-ui-audit @gsd-t3-cockpit
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | RunId: [RUN_ID_OR_AUTO]

Assume the active locked project and follow the bundled visual UI audit and cockpit skills. Orchestrate iterative live E2E probing, self-navigation, local media capture, 8-code triage, and 3-tier `@opengsd/gsd-core` routing for Line-2 target and run ID with zero Web fabrication of `.planning/` plans.

Live E2E Probe & 3-Tier Triage Steps:
1. **Verify probing config & dispatch live probe:** Run 1 batched read-only check (`run_command`): `git branch --show-current`, `git status --short`, short HEAD SHA, `.planning/config.json` (`live_dom_uat`, `deep_verify`, `deep_verify_all_phases`, `ui_interaction_capture`), and active T3 threads/worktrees (enforcing `sessionCaps.maxActiveFrontierSessions: 1` strictly for live E2E/visual). Dispatch `goal-e2e-triage` (`Drive _AI/Prompts/ALL-T3-GOALS.md` or `gsd-local-orchestrator`, `< 3,600` chars, verbatim `modelSelection`) against the live compiled stack so local sessions run:
   - **Authentic Human-Like Primary `1 -> N` journeys** first (visible DOM cursor overlay, click ripple, paced interpolated pointer; UI-only flows with zero database/REST backdoor seeding; `naturalWidth > 0` + non-uniform canvas + `>= 5s` continuous progression; fail loudly on unrequested blocking startup gates).
   - **Pairwise combinatorial, cross-surface & exploratory self-navigation:** cover pre-login/multi-role/disabled states, run cross-surface DOM contradiction probes (status pills vs table rows), and crawl routes/tabs/modals using full pointer/focus user-event portal helpers checking DOM/HTTP/console, fail-closed auth, Zero-Hidden-Feature, and Outcome-Clarity.
   - Save untracked screenshots, `2x`-`4x` crops, and visible-cursor E2E video to `.cache/e2e-media/` under Line-2 run ID (ask operator to paste key captures in chat).
2. **8-code classification & diagnosis:** Write `.planning/ui-reviews/` `FINDINGS.md` and 100%-mapped `FIX-PROPOSALS.md` with 8 codes (`UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`); run `/gsd-verify-work` and `/gsd-debug --diagnose` on unclear causes.
3. **3-tier GSD routing & bounded convergence:** Route Tier 1 (`/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-verify-work`), Tier 2 (`/gsd-quick --discuss`), or Tier 3 (`/gsd-fast` + wired E2E regression test). Enforce max `2` retries/tier, max `2` visual-critic rounds, `0` tracked binaries, and continuous merge at `0 P0 / 0 P1` on merged `HEAD`. Hold `git push`, merges, tags, and deletes for approval.

Open your reply with `Verified against:` listing checked configs, `.cache/e2e-media/` folder, report paths, full T3 IDs, and short HEAD SHA, then present the gaps-first 8-code table, 3-tier routing plan, and merge verdict.

Done when: visible-cursor Primary `1 -> N` + pairwise/cross-surface + exploratory self-navigation captures `.cache/e2e-media/` media, classifies 8-code findings, runs `/gsd-verify-work`/`/gsd-debug --diagnose`, and routes defects through 3-tier GSD under `Verified against:`.
```
