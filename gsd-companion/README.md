# GSD Companion Kit

Ultra-lean, project-agnostic companion kit for repositories running global `@opengsd/gsd-core >= 1.26.0` (Node.js `>= 24.0.0`) across parallel OpenCode and Antigravity sessions inside T3 Code, with zero boilerplate and zero hardcoded environment or stack assumptions.

## Why This Exists

- **Global `@opengsd/gsd-core` Authority & Native Hygiene:** Install `@opengsd/gsd-core >= 1.26.0` (Node.js `>= 24.0.0`) once per workstation and drop [`templates/AGENTS.md`](templates/AGENTS.md) (`<= 4 KB`, verbatim `generate-claude-md --auto` link-mode skeleton + crisp rules outside untouched markers), [`templates/planning-config.json`](templates/planning-config.json) (`model_profile: "adaptive"`, `hooks.*`, `ai_integration_phase`, `windows_enforce`, `compact_content`, `code_review`, `ui_phase`, all 4 probing keys, `skip_discuss: false`, letting each runtime resolve its native instruction file and preserving default parallel worktree isolation), [`templates/checklist.md`](templates/checklist.md) (`<= 16 KB`/shard permanent nitpicks; `STATE.md` owns live state), [`templates/models.json`](templates/models.json) (global `sessionCaps`), and [`templates/testing-and-verification/`](templates/testing-and-verification/README.md) (`4` drop-in docs) into any repo. Pull optional stack/compute rules from [`templates/profiles/`](templates/profiles/web-ui-e2e.md).
- **Thin Web Cockpit + 2 Non-`gsd-` Local Skills + 31 Prompts (`22` Web / `9` T3):** Web supervisors carry 3 standalone skills under [`skills/`](skills/README.md) with 1-hop `references/`, while local sessions install 2 non-`gsd-` skills (kept off reserved `gsd-*` so `generate-claude-md` & `/gsd-health` discover them cleanly): [`local-skill/local-orchestrator/`](local-skill/local-orchestrator/SKILL.md) (`8` Step-1 native `/goal ` templates + native GSD features like `WINDOWS.md`, `agent_skills`, `--role` handoffs, `/gsd-autopause`, `uat classify-coverage`, `/gsd-next`, `/gsd-thread`, MCP `prompts/get` + `gsd://{commands,references}/`) and [`local-skill/e2e-human-verifier/`](local-skill/e2e-human-verifier/SKILL.md) (human-like E2E, Coverage Breadth, `overflow-x-auto` clipping, zero silent `t.skip`, 10-method micro-UX Binary Oracles). All `31` prompts (`32` blocks: `8` 1-click + `24` Line-2 parameterized) split across `22` Web (`prompts/web/`) and `9` T3 `/goal ` (`prompts/t3/`), all `<= 3,500` chars (`<= 3,600` checked cap), audited across `45` checks.
- **Deterministic Hygiene:** One zero-dependency Node.js `>= 20` script compiles `prompts/INDEX.md`, `prompts/ALL-WEB-PROMPTS.md`, and `prompts/ALL-T3-GOALS.md`, and runs `45` deterministic checks covering links, standalone skill safety, headers, Line-2 fill-ins, char caps, positive framing, surface separation, ASCII/LF hygiene, Step-1 native loading, checklist split, hooks/MCP readiness, Coverage Breadth, global session caps, native `AGENTS.md` hygiene (`#43`), `@opengsd/gsd-core` usage accuracy (`#44`), Clean Commit-Message Hygiene (`#45`: technical Conventional Commits omitting model/provider names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers), and zero leaks.

## Quick Setup

1. **Configure Gemini Saved Info:** Copy the 3 atomic rules (`<= 650` chars each, `<= 1,800` total) from [`skills/INSTRUCTIONS-FOR-GEMINI.md`](skills/INSTRUCTIONS-FOR-GEMINI.md) into Gemini Saved Info.
2. **Install & Explicitly Activate Local Skills (`2`):** Copy [`local-skill/local-orchestrator/`](local-skill/local-orchestrator/SKILL.md) and [`local-skill/e2e-human-verifier/`](local-skill/e2e-human-verifier/SKILL.md) into `~/.agents/skills/` and load explicitly (`skill(...)` on OpenCode; `read_file` on Antigravity) before dispatching `/goal ` prompts or live UI/E2E runs.
3. **Mirror to Google Drive `_AI/`:** Copy [`skills/`](skills/README.md) -> `<DRIVE_ROOT>/_AI/Skills/`, [`prompts/`](prompts/INDEX.md) -> `<DRIVE_ROOT>/_AI/Prompts/`, `templates/` -> `<DRIVE_ROOT>/_AI/Templates/`, `local-skill/` -> `<DRIVE_ROOT>/_AI/local-skill/`, [`DO-AND-DONT.md`](DO-AND-DONT.md), [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md), and `README.md` -> `<DRIVE_ROOT>/_AI/`, running read-only case-collision checks.
4. **Bootstrap Repos & Run Short-ID Prompts:** Copy [`templates/AGENTS.md`](templates/AGENTS.md), [`templates/planning-config.json`](templates/planning-config.json) (`.planning/config.json`), [`templates/testing-and-verification/`](templates/testing-and-verification/README.md) (`docs/how-to/testing-and-verification/`), and [`templates/checklist.md`](templates/checklist.md) + [`templates/models.json`](templates/models.json) (`.agents/local/`, or mirror standing nitpicks to `docs/reference/standing-checklist.md`). Use [`prompts/ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md) in Gemini Web, [`prompts/ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md) in T3 Code, and [`prompts/INDEX.md`](prompts/INDEX.md) to browse both.

## Repository Map

### Documentation & Schema
- [`DO-AND-DONT.md`](DO-AND-DONT.md) -- Positive-framed playbook: anti-parroting, Step-1 native loading, hooks/probing accuracy (`tier: "full"`, `CHROME_BIN`), `--validate`/`--full` + `--gaps-only` loops, native GSD features (`WINDOWS.md`, `agent_skills`, `--role`, `uat classify-coverage`), `<= 16 KB` checklist split, global `sessionCaps`, `750`-item rotation, Human-Like E2E, micro-UX oracles, 5-archetype fitment, and Drive parity.
- [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md) -- Canonical Drive layout (`_AI/`, per-project parity incl. `docs/audits/ui-reviews/`, `results/e2e-media/`, release `INDEX.md`/`data/`, case-collision check) and `3x` bounded-retry additive `rclone`.

### Starter Templates & Opt-In Profiles (`templates/`)
- [`templates/AGENTS.md`](templates/AGENTS.md) -- Slim generic starter `AGENTS.md` (`<= 4 KB`, verbatim `generate-claude-md --auto` link skeleton + crisp rules outside markers).
- [`templates/checklist.md`](templates/checklist.md) -- Permanent operator nitpicks (`<= 16 KB`/shard; `STATE.md` owns live state; optional mirror at `docs/reference/standing-checklist.md`).
- [`templates/models.json`](templates/models.json) -- Gitignored `.agents/local/models.json` (`bulkVariantPolicy: "max"`, global `sessionCaps.maxActiveFrontierSessions: 1`, `<PROVIDER>/<MODEL>` slots).
- [`templates/planning-config.json`](templates/planning-config.json) -- Starter `.planning/config.json` (`model_profile: "adaptive"`, `hooks.*`, `ai_integration_phase`, `windows_enforce`, `compact_content`, `code_review`, `ui_phase`, `skip_discuss: false`, all 4 probing keys).
- [`templates/profiles/web-ui-e2e.md`](templates/profiles/web-ui-e2e.md) -- Optional web UI E2E profile (visible cursor, Coverage Breadth, `overflow-x-auto` clipping, zero `t.skip`, same-scenario fixtures, tracked `docs/audits/ui-reviews/`).
- [`templates/profiles/remote-compute-fleet.md`](templates/profiles/remote-compute-fleet.md) -- Optional Gate-First / Fresh-HEAD remote compute fleet, lock lease expiry, failover, and `EXTERNAL` profile.
- [`templates/profiles/repo-gates-and-docs.md`](templates/profiles/repo-gates-and-docs.md) -- Optional 5-archetype fitment, shrinking-allowlist ratchets, scratch hygiene, mtime staleness, secondary-config CI parity, and testing-docs profile.
- [`templates/testing-and-verification/README.md`](templates/testing-and-verification/README.md) -- Drop-in hub paired with [`run-iterative-human-e2e-and-gsd-triage.md`](templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md), [`ui-ux-nitpick-and-requirements-audit.md`](templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md), and [`operator-word-verification-methods.md`](templates/testing-and-verification/operator-word-verification-methods.md).

### Companion Skills (`skills/`)
- [`skills/README.md`](skills/README.md) -- Skill catalog, triggers, line caps, and Drive `_AI/Skills/` layout.
- [`skills/INSTRUCTIONS-FOR-GEMINI.md`](skills/INSTRUCTIONS-FOR-GEMINI.md) -- 3 atomic Gemini Saved Info entries (`<= 650` chars each, `<= 1,800` total).
- [`skills/gsd-t3-cockpit/SKILL.md`](skills/gsd-t3-cockpit/SKILL.md) + [`references/gsd-routing-and-gates.md`](skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md) -- 2-tool bridge, anti-parroting, Step-1 native loading, native GSD features, global `sessionCaps`, `750`-item rotation, schedule teardown, and handoffs.
- [`skills/visual-ui-audit/SKILL.md`](skills/visual-ui-audit/SKILL.md) + [`references/e2e-and-media-protocol.md`](skills/visual-ui-audit/references/e2e-and-media-protocol.md) -- Primary `1 -> N`, Coverage Breadth, `overflow-x-auto` clipping, zero `t.skip`, `.cache/e2e-media/`, tracked `docs/audits/ui-reviews/`, 8-code taxonomy, and max-2 / continuous-merge discipline.
- [`skills/drive-research-sync/SKILL.md`](skills/drive-research-sync/SKILL.md) + [`references/rclone-sync-protocol.md`](skills/drive-research-sync/references/rclone-sync-protocol.md) -- `3x` bounded-retry additive `rclone`, full Drive parity, case-collision check, sharded `operator-words*.md`, and evergreen `docs/research/`.

### Local Session Skills (`local-skill/`)
- [`local-skill/local-orchestrator/SKILL.md`](local-skill/local-orchestrator/SKILL.md) + [`references/goal-templates.md`](local-skill/local-orchestrator/references/goal-templates.md) -- Local orchestration skill and 8 co-located Step-1 native `/goal ` templates (`<= 3,500` chars).
- [`local-skill/e2e-human-verifier/SKILL.md`](local-skill/e2e-human-verifier/SKILL.md) + [`references/human-e2e-and-nitpick-oracles.md`](local-skill/e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md) -- Local iterative human-like E2E, Coverage Breadth, horizontal clipping, and micro-UX Binary Oracles skill.

### Prompts (`prompts/`)
- [`prompts/INDEX.md`](prompts/INDEX.md) -- Auto-generated two-surface index (`31` prompts).
- [`prompts/ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md) -- Auto-generated Web-chat sheet (`22` prompts / `23` blocks).
- [`prompts/ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md) -- Auto-generated T3 Code `/goal ` sheet (`9` prompts / `9` blocks).

#### Gemini Web Chat Prompts (`prompts/web/` -- `22` Files)
- [`prompts/web/takeover.md`](prompts/web/takeover.md) -- `takeover -- Fresh Web Chat Takeover & Pointer Handoff`
- [`prompts/web/status-steer.md`](prompts/web/status-steer.md) -- `status-steer -- Interactive Status, Realistic ETAs & Safe Steer`
- [`prompts/web/truth-ro.md`](prompts/web/truth-ro.md) -- `truth-ro -- Strict Read-Only Ground-Truth Inventory`
- [`prompts/web/discuss-ro.md`](prompts/web/discuss-ro.md) -- `discuss-ro -- Grounded Read-Only Discussion Until Approved`
- [`prompts/web/approve-exec.md`](prompts/web/approve-exec.md) -- `approve-exec -- Approve & Execute Agreed Plan Through GSD`
- [`prompts/web/dispatch-goal.md`](prompts/web/dispatch-goal.md) -- `dispatch-goal -- Dispatch a T3 Code GSD Goal from Web`
- [`prompts/web/unattended-launch.md`](prompts/web/unattended-launch.md) -- `unattended-launch -- Pre-Autonomous Sweep & Unattended Window Launch`
- [`prompts/web/experiment-launch.md`](prompts/web/experiment-launch.md) -- `experiment-launch -- Launch Parallel Autonomous R&D & Experimentation Workstream`
- [`prompts/web/workstream-split.md`](prompts/web/workstream-split.md) -- `workstream-split -- Convert Flat Planned Phases to Separated Workstreams`
- [`prompts/web/gsd-upgrade.md`](prompts/web/gsd-upgrade.md) -- `gsd-upgrade -- Upgrade @opengsd/gsd-core Runtime & Legacy Projects`
- [`prompts/web/debrief.md`](prompts/web/debrief.md) -- `debrief -- Return Debrief, Queue Cleanup & Read-Only Audit`
- [`prompts/web/fleet-rotate.md`](prompts/web/fleet-rotate.md) -- `fleet-rotate -- Rebalance T3 Fleet & Rotate Aging Threads`
- [`prompts/web/thread-cleanup.md`](prompts/web/thread-cleanup.md) -- `thread-cleanup -- Audit, Settle & Archive Completed Threads + Prune Merged Worktrees`
- [`prompts/web/test-cache-audit.md`](prompts/web/test-cache-audit.md) -- `test-cache-audit -- Test Suite, .cache/ Graduation & Runner Wiring Audit`
- [`prompts/web/fresh-pc-readiness.md`](prompts/web/fresh-pc-readiness.md) -- `fresh-pc-readiness -- Clean-Room Fresh-PC Cold-Start & Installer Readiness`
- [`prompts/web/code-cleanup.md`](prompts/web/code-cleanup.md) -- `code-cleanup -- Repo-Wide Dead Code, Shadow Script & Hygiene Cleanup`
- [`prompts/web/web-research.md`](prompts/web/web-research.md) -- `web-research -- Cited Research to Evergreen docs/research/ & Drive`
- [`prompts/web/drive-sync.md`](prompts/web/drive-sync.md) -- `drive-sync -- GSD-Aligned Google Drive Mirror & Parity Check`
- [`prompts/web/visual-audit.md`](prompts/web/visual-audit.md) -- `visual-audit -- Screenshot-First Visual & UI Audit`
- [`prompts/web/e2e-probe-triage.md`](prompts/web/e2e-probe-triage.md) -- `e2e-probe-triage -- Iterative Live E2E Self-Navigation, Probing & 3-Tier GSD Triage`
- [`prompts/web/req-reconstruct.md`](prompts/web/req-reconstruct.md) -- `req-reconstruct -- Requirements Reconstruction & Operator-Words Reconciliation`
- [`prompts/web/codebase-fitment-audit.md`](prompts/web/codebase-fitment-audit.md) -- `codebase-fitment-audit -- Skeptical 5-Archetype Codebase Fitment & Live Wiring Audit`

#### T3 Code `/goal ` Prompts (`prompts/t3/` -- `9` Files)
- [`prompts/t3/goal-auto.md`](prompts/t3/goal-auto.md) -- `goal-auto -- Automated GSD Delivery`
- [`prompts/t3/goal-semi.md`](prompts/t3/goal-semi.md) -- `goal-semi -- Semi-Automated GSD Delivery (Decision & EXTERNAL Checkpoints)`
- [`prompts/t3/goal-ask-first.md`](prompts/t3/goal-ask-first.md) -- `goal-ask-first -- Research-First Spec & Discussion Before Editing`
- [`prompts/t3/goal-plan.md`](prompts/t3/goal-plan.md) -- `goal-plan -- Plan-Only GSD Research, Spec, Discussion & Plan Check`
- [`prompts/t3/goal-research-exp.md`](prompts/t3/goal-research-exp.md) -- `goal-research-exp -- Autonomous Time-Boxed R&D & Experimentation Loop`
- [`prompts/t3/goal-workstream-split.md`](prompts/t3/goal-workstream-split.md) -- `goal-workstream-split -- Convert Flat Planned Phases to Separated Workstreams`
- [`prompts/t3/drift-close.md`](prompts/t3/drift-close.md) -- `drift-close -- Verification Drift Audit, 3-Tier Gap Closure & Milestone Close`
- [`prompts/t3/goal-e2e-triage.md`](prompts/t3/goal-e2e-triage.md) -- `goal-e2e-triage -- Live Primary 1-to-N E2E Probing & 3-Tier GSD Triage`
- [`prompts/t3/goal-fitment-audit.md`](prompts/t3/goal-fitment-audit.md) -- `goal-fitment-audit -- 5-Archetype Codebase Fitment, Live Wiring & Testing Docs Audit`

### Tooling (`scripts/`)
- [`scripts/build-and-check.mjs`](scripts/build-and-check.mjs) -- Zero-dependency prompt compiler and repository hygiene auditor (`45` checks).

## Build & Verify

Run from the `agent-overwatch` repository root with Node.js `>= 20` (global `@opengsd/gsd-core >= 1.26.0` requires Node.js `>= 24.0.0`):

```bash
node gsd-companion/scripts/build-and-check.mjs
```

Deterministically rebuilds `prompts/INDEX.md`, `prompts/ALL-WEB-PROMPTS.md`, and `prompts/ALL-T3-GOALS.md`, and audits all `45` checks (`#43` native `AGENTS.md` hygiene, `#44` `@opengsd/gsd-core` usage accuracy, `#45` Clean Commit-Message Hygiene, surface separation, links, standalone skill safety, caps, positive framing, ASCII/LF, and zero leaks).
