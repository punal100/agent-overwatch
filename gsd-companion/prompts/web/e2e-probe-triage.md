# e2e-probe-triage — Iterative Live E2E Self-Navigation, Probing & 3-Tier GSD Triage

**When to use:** Running live Full-Suite Coverage Breadth + Primary `1 -> N` + exploratory self-navigation E2E with horizontal scroll-container clipping checks, local `.cache/e2e-media/` media, 8-code triage, and 3-tier `@opengsd/gsd-core` remediation (edit only Line 2).

```text
@visual-ui-audit @gsd-t3-cockpit
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | RunId: [RUN_ID_OR_AUTO]

Assume the active locked project and follow the bundled visual UI audit and cockpit skills. Orchestrate live E2E probing, self-navigation, local media capture, 8-code triage, and 3-tier `@opengsd/gsd-core` routing for Line-2 target and run ID with zero Web `.planning/` plan fabrication.

Live E2E Probe & 3-Tier Triage Steps:
1. **Verify hooks, MCPs, global cap & dispatch probe:** Run 1 compound read-only check (`run_command`): branch, `git status --short`, HEAD SHA, `.planning/config.json` (`hooks.workflow_guard`, `hooks.community`, `workflow.text_mode`, `live_dom_uat`, `deep_verify`, `deep_verify_all_phases`, `ui_interaction_capture`), isolated DevTools + browser automation MCPs (`tier: "full"`, `onError: "skip"`, `could_not_look` = `NOT RUN`), `CHROME_BIN`, and global `t3_thread_list` (`sessionCaps.maxActiveFrontierSessions: 1`). Dispatch plain column-0 `goal-e2e-triage` (`Drive _AI/Prompts/ALL-T3-GOALS.md`, `<= 3,500` chars, `modelSelection`, Step-1 native workflow + `e2e-human-verifier` load) on ephemeral ports so local runs execute:
   - **Authentic Primary `1 -> N` journeys** first (visible cursor overlay, click-ripple, paced pointer; UI-only flows, zero backdoor seeding; same-scenario fixtures, zero frozen frames; `naturalWidth > 0`, non-uniform canvas, `>= 5s` progression; fail loudly on unrequested blocking startup gates).
   - **Full-Suite Coverage Breadth, clipping & zero skips:** report `executed_specs / total_specs` & `tested_scenarios / declared_scenarios`, flag `overflow-x-auto` rail/table inner `scrollWidth > clientWidth` clipping, reject silent `t.skip`/`.skip`.
   - **Pairwise combinatorial, cross-surface & self-navigation:** cover pre-login/multi-role/disabled states, cross-surface DOM contradiction probes (status pills vs table rows), crawl routes/tabs/modals via full user-event portal helpers checking fail-closed auth, Zero-Hidden-Feature, Outcome-Clarity. Save untracked media in `.cache/e2e-media/` under Line-2 run ID (ask operator to paste key frames).
2. **8-code triage & diagnosis:** Write tracked `docs/audits/ui-reviews/` `FINDINGS.md` & 100%-mapped `FIX-PROPOSALS.md` (`UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`); run `/gsd-verify-work` & `/gsd-debug --diagnose`.
3. **3-tier GSD routing & convergence:** Route Tier 1 (`/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-audit-fix`), Tier 2 (`/gsd-quick --discuss --validate` or `--full`), Tier 3 (`/gsd-fast` + wired test). Require `verification.status === "passed"` + `covered_digest`, max `2` retries/tier, max `2` visual-critic rounds, `0` tracked binaries, merge at `0 P0 / 0 P1` on `HEAD`. Hold `git push`, merges, tags, deletes.

Open your reply with `Verified against:` listing configs, breadth ratios, `.cache/e2e-media/`, reports, T3 IDs, and HEAD SHA, then present the gaps-first 8-code table, 3-tier plan, and merge verdict.

Done when: visible-cursor full-breadth Primary `1 -> N` + `overflow-x-auto` clipping + pairwise/cross-surface + self-navigation captures `.cache/e2e-media/`, classifies 8 codes, runs `/gsd-verify-work`/`/gsd-debug --diagnose`, and routes via 3-tier GSD under `Verified against:`.
```
