# GSD Companion Authoring & Operating Guide

Positive-framed engineering standard for maintaining and operating the [`gsd-companion`](../README.md) kit across `@opengsd/gsd-core >= 1.26.0` (Node.js `>= 24.0.0`), OpenCode, Antigravity, T3 Code, and Web supervisors. Keep this guide strictly inside `agent-overwatch` and `<DRIVE_ROOT>/Projects/agent-overwatch/` (completely outside live runtime `_AI/`).

## 1. Anti-Goodharting Design & Real Size Budgets

Static keyword checks verify token presence rather than real clarity or agent behavior. Keep every instruction surface lean, plain-English, and focused on one clear responsibility:

- **Gerund Skill Names & Concrete Triggers:** Name skills as active verb-gerunds (`skills/`: `supervising-cockpit`, `auditing-visual-ui`, `syncing-drive-research`; `local-skills/`: `orchestrating-gsd`, `verifying-live-ui`, `improving-autonomously`). Write YAML `description` fields with concrete user-intent trigger phrases in plain English.
- **True Byte, Line & Single-Line Budgets:** Enforce byte caps alongside line and single-line caps so dense multi-sentence walls stay impossible:
  - Every `SKILL.md`: `<= 4,500 B`, `<= 80` lines, max single line `<= 300` chars, `0` `../` links.
  - Every `references/*.md`: `<= 6,500 B`, `<= 120` lines, max single line `<= 300` chars (`references/goals/*.md <= 2,600 B` and `<= 50` lines).
  - Every Web prompt block (`prompts/web/*.md`): `<= 1,800` chars, max line `<= 260` chars (thin starter delegating rules to `@skill`).
  - Every T3 `/goal ` block (`prompts/t3/*.md`): `<= 2,400` chars, max line `<= 260` chars (matching `references/goals/*.md` 1:1).
  - Starter `templates/AGENTS.md`: `<= 4,096 B` with untouched verbatim `<!-- GSD:* -->` link blocks.
  - Gemini Saved Info (`skills/INSTRUCTIONS-FOR-GEMINI.md`): 3 entries `<= 650` chars each, total `<= 1,800` chars.
- **Positive Imperatives & Single-Owner Rules:** State each rule once in its owning skill or reference in direct positive English. Omit retired tokens, vendor names, version tags, internal warning/step codes, and invented buzzwords from core surfaces, reserving at most `1` hard-stop boundary sentence per file strictly for irreversible safety limits.

## 2. Runtime Global Skill Installs & Safe `@opengsd/gsd-core` Defaults

- **Install Local Skills Into Actual Runtime Directories:** Copy `local-skills/{orchestrating-gsd,verifying-live-ui,improving-autonomously}` into `~/.gemini/config/skills/` (Antigravity), `~/.config/opencode/skills/` (OpenCode), AND `~/.agents/skills/` so `.planning/config.json` `agent_skills` `global:<name>` resolves with `0` warnings (`gsd-tools.cjs query agent-skills`).
- **Safe Starter Config Schema (`templates/planning-config.json`):** Enable `mode: "yolo"`, `parallelization: true`, `model_profile: "adaptive"`, `claude_md_assembly.mode: "link"`, `hooks.{workflow_guard,community}: true`, `workflow.auto_advance: true`, `workflow.text_mode: true`, `human_verify_mode: "end-of-phase"`, `skip_discuss: false`, and `agent_skills` (`global:improving-autonomously`, `global:verifying-live-ui`). Keep `tdd_mode: false`, `context_guard_mode: "warn"`, and browser probing flags `false` by default, enabling probing via `templates/profiles/web-ui-e2e.md` when browser MCPs (`tier: "full"`) and `CHROME_BIN` are live. Omit `agent_tools`, `claude_md_path`, and forced `use_worktrees: false`.
- **Step-1 Native Workflow Loading:** Require every `/goal ` run to load the active native GSD workflow explicitly first (`skill` + `@`-ref `.md` on OpenCode; `read_file` `~/.gemini/config/skills/gsd-<name>/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/<name>.md` or MCP `gsd://workflows/<name>.md` on Antigravity).

## 3. Autonomous Self-Improvement With External Proof

- **Four-Part Stretch Frame:** In `improving-autonomously`, elevate incremental patches into root-cause leaps via (1) Tame Ceiling -> (2) 10x Stretch Lever -> (3) Hard Invariants -> (4) External Objective Proof Bar. Require deterministic external proof (compiled-stack tests, disk measurements, live DOM/media checks, independent read-only review) so self-delusion and reward hacking fail closed.
- **Non-Interactive Routing & Separate Gate Reporting:** Use non-interactive commands in unattended runs (`/gsd-fast`, `/gsd-quick --validate`, `/gsd-quick-batch --validate`, `/gsd-phase` + `--auto`, `/gsd-execute-phase <N> --no-transition`, `/gsd-audit-fix --max 10 --severity all`, `/gsd-debug --diagnose`), reserving interactive `--discuss --validate`, `--full`, `/gsd-verify-work`, and `/gsd-add-tests` for human-present sessions. Report Automatable Software progress separately from External / Operator Gates and continue draining authorized software work uninterrupted.
- **Live UI Verification & Wiring Checks:** Fix failing root causes and add permanent wired tests before re-running broad sweeps; report `executed_specs / total_specs` and `tested_scenarios / declared_scenarios`; check horizontal `overflow-x-auto` rail/table clipping and all 10 micro-UX thresholds; keep `.cache/e2e-media/` untracked and tracked audits in `docs/audits/ui-reviews/`; cap `/gsd-ui-review` polish at max `2` rounds.

## 4. Fleet Hygiene, Clean Commits & Runtime-Only Drive Sync

- **Global Caps, Rotation & Handoffs:** Enforce `sessionCaps.maxActiveFrontierSessions: 1` globally across all repos via `t3_thread_list`; keep 1 writer per worktree and ephemeral ports; rotate at `750` items and disable/retarget schedules before settling; write scrubbed 5-file handoffs to `.cache/handoffs/` + Drive `handoffs/` (`_COMPLETE.json` last) and emit a two-turn fresh-chat handoff (Turn 1 `<= 20`-line pointer + Turn 2 live MCP check, since Web MCP activates starting on Turn 2).
- **Clean Technical Commits:** Use concise technical Conventional Commits (`type(scope): summary`) describing only the code or documentation change.
- **Runtime-Only `_AI/` Boundary:** Mirror solely `Skills/`, `Prompts/`, `Templates/`, `Local-Skills/`, and `gdrive-project-schema.md` to live `_AI/` via single-flight additive `rclone copy` + `rclone check --one-way --size-only`; keep this guide, maintainer docs, and archives under `Projects/agent-overwatch/`.

## 5. Safety Boundary

Hold `git push`, release tags, package publishes, destructive deletes, and paid spend for explicit operator approval, and never weaken tests, fabricate verification receipts, or upload secrets to Google Drive.
