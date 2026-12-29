# goal-e2e-triage — Live Primary 1-to-N E2E Probing & 3-Tier GSD Triage

**When to use:** Loading `e2e-human-verifier` + native GSD workflows to run live compiled-stack Full-Suite Breadth + Primary `1 -> N` + exploratory self-navigation E2E with horizontal clipping checks, `.cache/e2e-media/` captures, 8-code triage, and 3-tier GSD remediation (edit only Line 2).

```text
/goal # Mission -- Live E2E Probing & 3-Tier GSD Triage
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | MediaDir: [E2E_MEDIA_RUN_DIR]

Verify Line-2 target on compiled stack, save media in Line-2 dir, classify with 8 codes, and fix via 3-tier `@opengsd/gsd-core`. Follow `AGENTS.md`, `local-orchestrator`, `e2e-human-verifier`, and `.agents/local/checklist.md` (`<= 16 KB`/shard or `docs/reference/standing-checklist.md`).

# Step 0 -- Load Local Verifier + Native Workflows & Boot Stack
- Load `e2e-human-verifier` + native workflows: OpenCode `skill` (`e2e-human-verifier`, `gsd-verify-work`, `gsd-ui-review`) + `@`-ref `.md`; Antigravity `read_file` `~/.agents/skills/e2e-human-verifier/SKILL.md`, `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md`, or MCP `gsd://workflows/{name}.md`.
- Resume from `STATE.md` + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`.
- Check `.planning/config.json` (`hooks.{workflow_guard,community}`, `workflow.{text_mode,live_dom_uat,deep_verify,deep_verify_all_phases,ui_interaction_capture}`, `skip_discuss: false`), MCPs (`tier: "full"`, `onError: "skip"`, `could_not_look` = `NOT RUN`), and `CHROME_BIN`. Boot real stack on ephemeral ports.

# Step 1 -- Authentic E2E, Breadth & Clipping Capture
1. Run Primary `1 -> N` journeys first (visible cursor overlay, click-ripple, paced pointer; UI-only flows, zero backdoor seeding; same-scenario fixtures, zero frozen frames; `naturalWidth > 0`, canvas variance, `>= 5s` progression; fail loud on unexpected blocking startup modals).
2. Enforce Full-Suite Breadth (`executed_specs / total_specs`, `tested_scenarios / declared_scenarios`), horizontal clipping (`overflow-x-auto` rail/table `scrollWidth > clientWidth`), and zero silent `t.skip`/`.skip`.
3. Run pairwise combinatorial E2E (pre-login, multi-role, disabled states), cross-surface DOM contradiction probes (pills vs table rows), and self-navigation (`gsd-dom-verifier`, `gsd-behavior-verifier`, `/gsd-ui-review`) with user-event portal helpers checking auth (`401`/`403`), Zero-Hidden-Feature, Outcome-Clarity. Save in `.cache/e2e-media/` (`0` tracked binaries).

# Step 2 -- 8-Code Triage & 3-Tier GSD Routing
1. Write tracked `docs/audits/ui-reviews/` `FINDINGS.md` & `FIX-PROPOSALS.md` (`P0`/`P1`/`P2`, `UNWIRED_PROD_PATH`, `HIDDEN_FEATURE`, `BROKEN_INTERACTION`, `USABILITY_CLARITY_DEFECT`, `LAYOUT_ROLE_LEAK`, `E2E_BLIND_SPOT`, `ENV_HARNESS_ISSUE`, `EXTERNAL_HARDWARE_GATE`, breadth, timestamps, `fails_when`).
2. Run `/gsd-verify-work` & `/gsd-debug --diagnose`. Route Tier 3 (`1-2` files) -> `/gsd-fast` + test, Tier 2 (`2-5` files) -> `/gsd-quick --discuss --validate` (or `--full`), Tier 1 -> `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` -> `/gsd-audit-fix`.
3. Max `2` retries/tier & max `2` critic rounds. Re-run full-breadth E2E on `HEAD`; verify `verification.status === "passed"` + `covered_digest` + `state.validate --strict` (`valid === true && scope === "complete"`) + `fails_when` + clean `git status` + `0 P0 / 0 P1`; submit `goal_report`.

Done when: Step-1 workflows load, visible-cursor full-breadth E2E + `overflow-x-auto` clipping + `.cache/e2e-media/` + 8-code reports + 3-tier fixes + wired tests + `fails_when` + `state.validate --strict` (`valid === true && scope === "complete"`) pass.
```
