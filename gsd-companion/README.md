# agent-harness

Ultra-lean, project-agnostic companion kit for repositories running global `@opengsd/gsd-core` across parallel OpenCode and Antigravity sessions inside T3 Code, with zero per-repo boilerplate and zero hardcoded environment or stack assumptions.

## Why This Exists

- **Global `@opengsd/gsd-core` Sole Planning Authority & Generic Starter Templates:** Install `@opengsd/gsd-core` once per workstation and drop [`templates/AGENTS.md`](templates/AGENTS.md) (`<= 60` lines, link-mode `<!-- GSD:* -->` markers refreshed via `gsd-tools.cjs query generate-claude-md --auto`), [`templates/planning-config.json`](templates/planning-config.json) (`deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`), [`templates/checklist.md`](templates/checklist.md) (`<= 6 KB`), [`templates/models.json`](templates/models.json), and [`templates/testing-and-verification/`](templates/testing-and-verification/README.md) (`4` drop-in verification docs) into any repo. Pull stack, E2E, compute, or gate rules on demand from optional [`templates/profiles/`](templates/profiles/web-ui-e2e.md).
- **Thin Web Cockpit + 2 Local Skills + 31 Prompts (`22` Web / `9` T3):** Your Web supervisor carries 3 standalone skills under [`skills/`](skills/README.md) with 1-hop `references/`, while local sessions install 2 skills: [`local-skill/gsd-local-orchestrator/`](local-skill/gsd-local-orchestrator/SKILL.md) (`8` co-located `/goal ` templates) and [`local-skill/gsd-e2e-human-verifier/`](local-skill/gsd-e2e-human-verifier/SKILL.md) (iterative self-healing human-like browser E2E & 10-method micro-UX Binary Oracles). All `31` short-ID prompts (`32` blocks: `8` 1-click + `24` Line-2 parameterized) split across `22` Web (`prompts/web/`) and `9` T3 `/goal ` (`prompts/t3/`), all `<= 3,500` chars (`<= 3,600` checked cap), audited across `39` checks.
- **Deterministic Hygiene:** One zero-dependency Node.js `>= 20` script compiles `prompts/INDEX.md`, `prompts/ALL-WEB-PROMPTS.md`, and `prompts/ALL-T3-GOALS.md`, and verifies links, standalone skill safety, Line-1 headers, Line-2 fill-ins, zero angle tags or inline examples inside prompts, char caps, `Done when:` clauses, positive framing, surface separation, line limits, pure ASCII/LF hygiene, and zero leaks.

## Quick Setup

1. **Configure Gemini Saved Info:** Copy the 3 atomic rules (`<= 650` chars each, `<= 1,800` total) from [`skills/INSTRUCTIONS-FOR-GEMINI.md`](skills/INSTRUCTIONS-FOR-GEMINI.md) into Gemini Saved Info.
2. **Install Local Session Skills (`2` Skills):** Copy [`local-skill/gsd-local-orchestrator/`](local-skill/gsd-local-orchestrator/SKILL.md) into `~/.agents/skills/gsd-local-orchestrator/` and [`local-skill/gsd-e2e-human-verifier/`](local-skill/gsd-e2e-human-verifier/SKILL.md) into `~/.agents/skills/gsd-e2e-human-verifier/` so local OpenCode and Antigravity sessions discover both the `/goal ` orchestrator templates and the iterative human-like E2E / micro-UX verifier automatically.
3. **Mirror to Google Drive `_AI/`:** Copy [`skills/`](skills/README.md) -> `<DRIVE_ROOT>/_AI/Skills/`, [`prompts/`](prompts/INDEX.md) -> `<DRIVE_ROOT>/_AI/Prompts/`, `templates/` -> `<DRIVE_ROOT>/_AI/templates/`, `local-skill/` -> `<DRIVE_ROOT>/_AI/local-skill/`, [`DO-AND-DONT.md`](DO-AND-DONT.md) -> `<DRIVE_ROOT>/_AI/DO-AND-DONT.md`, [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md) -> `<DRIVE_ROOT>/_AI/gdrive-project-schema.md`, and `README.md` -> `<DRIVE_ROOT>/_AI/README.md` via [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md).
4. **Bootstrap Repos & Run Short-ID Prompts:** Copy [`templates/AGENTS.md`](templates/AGENTS.md) to repo root, [`templates/planning-config.json`](templates/planning-config.json) to `.planning/config.json`, [`templates/testing-and-verification/`](templates/testing-and-verification/README.md) to `docs/how-to/testing-and-verification/`, and [`templates/checklist.md`](templates/checklist.md) + [`templates/models.json`](templates/models.json) to gitignored `.agents/local/`. Use [`prompts/ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md) in Gemini Web, [`prompts/ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md) in T3 Code `/goal ` threads, and [`prompts/INDEX.md`](prompts/INDEX.md) to browse both surfaces.

## Repository Map

### Documentation & Schema
- [`DO-AND-DONT.md`](DO-AND-DONT.md) -- Positive-framed, project-agnostic playbook covering anti-parroting, sole GSD planning authority, 3-tier routing, native probing, parallel workstreams, `sessionCaps`, zero-zombie rotation, Authentic Human-Like E2E & 10-method micro-UX Binary Oracles, 5-archetype fitment audits, anti-livelock merge, scratch hygiene, drop-in `testing-and-verification/`, and bounded-retry Drive sync.
- [`docs/gdrive-project-schema.md`](docs/gdrive-project-schema.md) -- Canonical GSD-aligned Google Drive layout (`_AI/`, per-project trees, local `.cache/e2e-media/` vs Drive `results/`) and `3x` bounded-retry additive `rclone` workflow.

### Starter Templates & Opt-In Profiles (`templates/`)
- [`templates/AGENTS.md`](templates/AGENTS.md) -- Generic link-mode starter `AGENTS.md` (`<= 60` lines) with native `<!-- GSD:* -->` link markers and 7 standing Layer-1 rules.
- [`templates/checklist.md`](templates/checklist.md) -- Starter gitignored `.agents/local/checklist.md` board (`<= 6 KB` live cap).
- [`templates/models.json`](templates/models.json) -- Starter gitignored `.agents/local/models.json` routing map (`bulkVariantPolicy: "max"`, `sessionCaps.maxActiveFrontierSessions: 1` strictly for live E2E/visual, placeholder `<PROVIDER>/<MODEL>` slots).
- [`templates/planning-config.json`](templates/planning-config.json) -- Starter `.planning/config.json` with link mode, `skip_discuss: false`, and all 4 native probing keys enabled.
- [`templates/profiles/web-ui-e2e.md`](templates/profiles/web-ui-e2e.md) -- Optional profile for Authentic Human-Like visible-cursor web UI E2E, UI-only flows, pixel/`>= 5s` continuity, Primary `1 -> N` + pairwise/cross-surface probes, portal event fidelity, and startup-gate governance.
- [`templates/profiles/remote-compute-fleet.md`](templates/profiles/remote-compute-fleet.md) -- Optional profile for Gate-First / Fresh-HEAD remote compute fleets, lock lease expiry, failover, and honest `EXTERNAL` labeling.
- [`templates/profiles/repo-gates-and-docs.md`](templates/profiles/repo-gates-and-docs.md) -- Optional profile for 5-archetype codebase fitment audits, shrinking-allowlist ratchets, extension-wide scratch hygiene, source-mtime launcher staleness, secondary-config CI parity, and `docs/how-to/testing-and-verification/`.
- [`templates/testing-and-verification/README.md`](templates/testing-and-verification/README.md) -- Drop-in project testing hub (Primary `1 -> N` vs. Secondary map, runner/CI inventory, honesty boundary) paired with [`run-iterative-human-e2e-and-gsd-triage.md`](templates/testing-and-verification/run-iterative-human-e2e-and-gsd-triage.md), [`ui-ux-nitpick-and-requirements-audit.md`](templates/testing-and-verification/ui-ux-nitpick-and-requirements-audit.md) (10-method micro-UX nitpick & 12-point requirements audit with Binary Oracles), and [`operator-word-verification-methods.md`](templates/testing-and-verification/operator-word-verification-methods.md).

### Companion Skills (`skills/`)
- [`skills/README.md`](skills/README.md) -- Skill catalog, triggers, line caps, and Drive `_AI/Skills/` mirror layout.
- [`skills/INSTRUCTIONS-FOR-GEMINI.md`](skills/INSTRUCTIONS-FOR-GEMINI.md) -- 3 atomic ready-to-paste Gemini Saved Info entries (`<= 650` chars each, `<= 1,800` total).
- [`skills/gsd-t3-cockpit/SKILL.md`](skills/gsd-t3-cockpit/SKILL.md) + [`references/gsd-routing-and-gates.md`](skills/gsd-t3-cockpit/references/gsd-routing-and-gates.md) -- 2-tool remote bridge, anti-parroting truth checks, zero Web fabrication, 3-tier GSD routing, parallel workstreams, zero-zombie rotation, and pointer handoffs.
- [`skills/visual-ui-audit/SKILL.md`](skills/visual-ui-audit/SKILL.md) + [`references/e2e-and-media-protocol.md`](skills/visual-ui-audit/references/e2e-and-media-protocol.md) -- Primary `1 -> N` journeys, exploratory self-navigation, Zero-Hidden-Feature/Usability gates, `.cache/e2e-media/` captures, 8-code finding taxonomy, and max-2 visual-critic / continuous-merge discipline.
- [`skills/drive-research-sync/SKILL.md`](skills/drive-research-sync/SKILL.md) + [`references/rclone-sync-protocol.md`](skills/drive-research-sync/references/rclone-sync-protocol.md) -- `3x` bounded-retry single-flight additive `rclone` sync, sharded `operator-words*.md`, evergreen `docs/research/`, and untrusted-input wrapping.

### Local Session Skills (`local-skill/`)
- [`local-skill/gsd-local-orchestrator/SKILL.md`](local-skill/gsd-local-orchestrator/SKILL.md) -- Local T3 Code / OpenCode / Antigravity orchestration skill (install to `~/.agents/skills/gsd-local-orchestrator/`).
- [`local-skill/gsd-local-orchestrator/references/goal-templates.md`](local-skill/gsd-local-orchestrator/references/goal-templates.md) -- 8 co-located column-0 `/goal ` templates with `< 3,600`-char pre-flight guidance.
- [`local-skill/gsd-e2e-human-verifier/SKILL.md`](local-skill/gsd-e2e-human-verifier/SKILL.md) -- Local iterative self-healing human-like browser E2E & micro-UX nitpick verifier skill (install to `~/.agents/skills/gsd-e2e-human-verifier/`).
- [`local-skill/gsd-e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md`](local-skill/gsd-e2e-human-verifier/references/human-e2e-and-nitpick-oracles.md) -- Concrete DOM/pixel/video Binary Oracles (visible cursor, theme-switch `<= 1px`, control overflow, typography scale, click-depth, effective-background contrast, `>= 5s` continuity) and self-healing vs. product-bug decision tree.

### Prompts (`prompts/`)
- [`prompts/INDEX.md`](prompts/INDEX.md) -- Auto-generated two-surface index of all `31` short-ID prompts.
- [`prompts/ALL-WEB-PROMPTS.md`](prompts/ALL-WEB-PROMPTS.md) -- Auto-generated Web-chat-only copy-paste sheet (`22` prompts / `23` blocks).
- [`prompts/ALL-T3-GOALS.md`](prompts/ALL-T3-GOALS.md) -- Auto-generated T3 Code `/goal `-only copy-paste sheet (`9` prompts / `9` blocks).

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
- [`scripts/build-and-check.mjs`](scripts/build-and-check.mjs) -- Zero-dependency prompt compiler and repository hygiene auditor.

## Build & Verify

Run from the repository root with Node.js `>= 20`:

```bash
node scripts/build-and-check.mjs
```

The script deterministically rebuilds `prompts/INDEX.md`, `prompts/ALL-WEB-PROMPTS.md`, and `prompts/ALL-T3-GOALS.md`, and audits surface separation, zero `Context7` in Web prompts, standalone skill link safety, prompt char caps, Saved Info caps, Line-2-only fill-ins, zero angle tags or inline examples, `Done when:` exit criteria, positive framing, zero version tags or magic IDs, zero leaks, zero broken links, LF endings, and strict line caps.
