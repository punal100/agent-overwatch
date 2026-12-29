# goal-workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Running Step-1 native workflow loading + atomically migrating flat or monolithic `.planning/phases/` into strictly file-disjoint `/gsd-workstreams` (`--ws <name>` space-form) on a clean default branch while preserving `SPEC.md`/`CONTEXT.md` provenance and unique `NN` phase numbers (edit only Line 2).

```text
/goal # Mission -- Convert Flat Planned Phases to Separated Workstreams
Phases: [PHASE_RANGE_OR_ALL] | TargetWorkstreams: [WS_LIST_OR_AUTO]

Migrate Line-2 phases from flat `.planning/phases/` into file-disjoint `/gsd-workstreams` on a clean default-branch checkout ready for `N`-way worktree fan-out. Follow `AGENTS.md`, `local-orchestrator`, `.planning/STATE.md`, and standing nitpicks at `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`).

# Step 1 -- Load Native Workflow, Pre-Flight & Partition
- Load native GSD workflows first: OpenCode `skill` (`gsd-workstreams`, `gsd-manager`) + `@`-referenced `.md`; Antigravity `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `read_resource` `gsd://workflows/{name}.md`.
- Confirm clean default branch (`git status --short`; `git log --oneline -15`; `1` writer on root) and confirm via `git worktree list` that prior flat worktrees are merged and settled (return `blocked` otherwise; use `/gsd-workspace --new` for separate multi-repo `.planning/` roots).
- Ensure `.planning/active-workstream` is gitignored (`.gitignore` or `.git/info/exclude`).
- Run `/gsd-manager --analyze-deps` (file overlap, API/schema deps, data flow) plus `/gsd-phase` or `/gsd-mvp-phase` if phases bundle tracks. Partition Line-2 phases across Line-2 streams (or optimal `N`-way split on `auto`), keeping completed baseline in origin and reserving `none` and `milestones`.

# Step 2 -- Migrate & Move Phases Preserving `SPEC.md`/`CONTEXT.md`
- Run `gsd-tools.cjs query workstream.create` for the first stream with `--migrate-name` for origin, then create remaining streams.
- Move each stream's `phases/NN-slug/` via `git mv` preserving unique `NN` numbers + in-flight `SPEC.md`, `CONTEXT.md`, `DISCUSSION-LOG.md`, `SUMMARY.md`, `VERIFICATION.md`, and receipts (leaving root `onboarding/` and `research-exp/` intact).
- Split `ROADMAP.md` and `REQUIREMENTS.md` 1:1 across streams. Arm outer `.planning/.gsd-allow-shrink` ONLY right before a `> 60%` shrink of `>= 40`-line `ROADMAP.md`/`STATE.md`, and delete immediately if unconsumed (`0` `W019`).

# Step 3 -- Reconcile `STATE.md`, Config & Validate
- Sync each stream's `STATE.md` (`workstream`, `current_phase`, synced frontmatter/body, true plan counts, `YYYY-MM-DD` `last_activity`).
- Keep `skip_discuss: false`, `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content}`, and root-only hooks in root `.planning/config.json`; run `workstream.set --clear`.
- Verify every stream via `--ws`: `ambiguous_matches` = `0`, `state.validate --strict --ws` (`valid === true && scope === "complete"`), `validate.consistency --ws`, `validate.health --ws`, `workstream.progress` (`0` errors, `0` `W019`). Stage explicit paths, confirm clean `git status --short`, land `1` atomic technical Conventional Commit omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers (hold `git push`, tags, deletes), and submit `goal_report` `complete`.

Done when: Step-1 workflows load, `workstream.create --migrate-name`, `git mv` preserving `NN` + `SPEC.md`/`CONTEXT.md`, 1:1 split (`0` `W019`), `workstream.set --clear`, space-form `--ws` (`valid === true && scope === "complete"`), `1` commit, and `goal_report` pass.
```
