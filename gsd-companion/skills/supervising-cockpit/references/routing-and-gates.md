# GSD Workflow Routing, Verification & Fleet Governance

On-demand reference for `supervising-cockpit`. Load when dispatching T3 Code goals, checking GSD receipts, auditing config/hooks, or managing workstreams and rotation.

## 1. Step-1 Native `@opengsd/gsd-core` Loading

Mid-body `/gsd-*` mentions inside a `/goal ` prompt stay plain text until loaded explicitly. Require Step-1 native workflow loading in every local goal:

- **OpenCode:** Call the `skill` tool for `gsd-<name>` and read each `@`-referenced workflow `.md`.
- **Antigravity:** Call `read_file` on `~/.gemini/config/skills/gsd-<name>/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/<name>.md`, or MCP `read_resource` `gsd://workflows/<name>.md` (`PostToolUse` advisories are silent on Antigravity).
- **Global Custom Skill Directories:** Install `orchestrating-gsd`, `verifying-live-ui`, and `improving-autonomously` into `~/.gemini/config/skills/`, `~/.config/opencode/skills/`, and `~/.agents/skills/` so `agent_skills` `global:<name>` resolves cleanly.

## 2. Non-Interactive Tier 1 / Tier 2 / Tier 3 Routing

Use strictly non-interactive native commands in unattended loops so runs stay free of `AskUserQuestion` stalls; reserve interactive commands for human-present sessions:

- **Tier 3 (`1-2` files, `<= 3` edits):** `/gsd-fast "<fix + wired regression test>"` (atomic fix + permanent wired regression test).
- **Tier 2 (`2-5` files, scoped fix, tests, R&D):**
  - *Unattended:* `/gsd-quick --validate "<task>"`, `--research --validate`, or `/gsd-quick-batch --validate` (also replaces interactive `/gsd-add-tests`).
  - *Human-present:* `/gsd-quick --discuss --validate "<task>"` or `--full`.
- **Tier 1 (`> 5` files, cross-layer, defect cluster):**
  - *Unattended:* Self-create via `/gsd-phase "<title>"` (or `--insert <N>`), then drive via `/gsd-autonomous --only <N> --text` or the `--auto` pipeline:
    `/gsd-spec-phase <N> --auto` -> `/gsd-discuss-phase <N> --auto` -> `/gsd-ui-phase <N> --auto` -> `/gsd-plan-phase <N> --auto --no-reversibility-gates --tdd` -> `/gsd-execute-phase <N> --no-transition` -> `/gsd-code-review <N> --fix --auto`.
  - *Human-present:* Interactive `/gsd-spec-phase`, `/gsd-discuss-phase`, `/gsd-plan-phase`, `/gsd-execute-phase`, and `/gsd-verify-work`.
- **Diagnosis & Reviews:** `/gsd-debug --diagnose`, `/gsd-forensics`, `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix --max 10 --severity all`, and `/gsd-ship`.

## 3. Verification Receipts, Partitioning & Config Baseline

- **Strict State & Receipts:** Check BOTH `valid === true && scope === "complete"` on `gsd-tools.cjs query state.validate --strict` (`"unscoped"` on fresh repos), `VERIFICATION.md` (`passed` + `covered_digest`), and `check verify-failure-directions <N> --raw`.
- **Receipt Routing:**
  - `stale` or `missing` -> `/gsd-execute-phase <N> --no-transition` (regenerates fresh `covered_digest` on `HEAD`).
  - `gaps_found` -> `/gsd-plan-phase <N> --gaps --auto` -> `/gsd-execute-phase <N> --gaps-only --no-transition` -> `/gsd-audit-fix --max 10 --severity all`.
  - Unattended `human_needed` -> partition into **Automatable Software** (UI, DOM, API, runtime, state, concurrency, `backstop` -> fix + wired tests + `--no-transition`) vs **External / Operator Gates** (hardware, OAuth, destructive approvals, gallery -> `WINDOWS.md` / `audit-open acknowledge`).
- **Starter Config Baseline:** Confirm `.planning/config.json` enables `mode: "yolo"`, `parallelization: true`, `model_profile: "adaptive"`, `claude_md_assembly.mode: "link"`, `hooks.{workflow_guard,community}: true`, `workflow.{auto_advance,text_mode,code_review,ui_phase}: true`.
  Keep `human_verify_mode: "end-of-phase"`, `skip_discuss: false`, and `agent_skills` (`global:improving-autonomously`, `global:verifying-live-ui`); enable probing flags via the UI profile when browser MCPs (`tier: "full"`) and `CHROME_BIN` are live (`could_not_look` = `NOT RUN`).
  Re-run `npx @opengsd/gsd-core@latest --opencode --global` after editing `model_overrides`.

## 4. Parallel Workstreams, Global Caps, Rotation & Commits

- **Host Headroom & Parallel Fan-Out:** Measure live CPU, RAM, and compute headroom before dispatching; fan out parallel file-disjoint workstreams and concurrent test shards within safe headroom and `sessionCaps` rather than trickling 1 worker while open phases sit idle.
- **Global Cross-Project `sessionCaps`:** Check `t3_thread_list` across ALL active repos so `maxActiveFrontierSessions: 1` holds globally (live UI/visual only; default impl/debug/docs to bulk-tier `max` in `.agents/local/models.json`).
- **Worktree & Port Isolation:** Pre-create `/gsd-workstreams` (`--ws <stream>` space-form) on the default branch before forking 1 worktree per stream.
  Confirm target worktree idle, keep 1 writer/worktree and 1 on root, bind ephemeral test ports, and gitignore `.planning/active-workstream`.
  Check `workstream list --raw` first: keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode, pinning `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws <stream>` ONLY when `workstream list --raw` shows a real named workstream.
- **Rotation & Schedule Teardown:** Prefer reactive wakeups (`>= 20m` watchdogs). Rotate at `750` items (`< 900` cap), confirm successor `running`, **disable or retarget active schedules and broadcast replacement IDs BEFORE settling**, clear stale `t3_queue`, and prune merged worktrees and branches.
- **Transient Provider Resilience:** Verify provider capabilities and spend `1` clean retry (`60s` backoff before bulk fan-out) before failing bulk lanes over to high-reasoning; escalate after `2` consecutive failures on the same signature.
- **State Split & Clean Commits:** Keep live sprint state in `.planning/STATE.md` and permanent preferences in `.agents/local/checklist.md` (`<= 16 KB`/shard; or `docs/reference/standing-checklist.md`).
  Use concise technical Conventional Commits (`type(scope): summary`) describing only the code or documentation change.
- **Wiring Audits & ETAs:** Audit live code for unreferenced modules, ignored persisted config, stub pipelines, cross-layer contract drift, and unauthenticated legacy routes; compute ETAs as `open_gates x measured_cycle_time`.
