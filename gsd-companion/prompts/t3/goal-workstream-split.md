# goal-workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Atomically migrating flat or monolithic `.planning/phases/` into strictly file-disjoint `/gsd-workstreams` (`--ws <name>` space-form) on a clean default branch while preserving `SPEC.md`/`CONTEXT.md` provenance and unique `NN` phase numbers (edit only Line 2).

```text
/goal # Mission -- Convert Flat Planned Phases to Separated Workstreams
Phases: [PHASE_RANGE_OR_ALL] | TargetWorkstreams: [WS_LIST_OR_AUTO]

Migrate Line-2 phases from flat `.planning/phases/` into strictly file-disjoint `/gsd-workstreams` on a clean default-branch checkout ready for `N`-way worktree fan-out. Follow repo `AGENTS.md`, `gsd-local-orchestrator`, and `.agents/local/checklist.md`.

# Step 1 -- Pre-Flight, Overlap & Partition
- Confirm clean default branch (`git status --short`; `git log --oneline -15`) and confirm via `git worktree list` that prior flat worktrees are merged and settled (return `blocked` if any remain; use `/gsd-workspace --new` for separate multi-repo `.planning/` roots).
- Ensure `.planning/active-workstream` is gitignored (`.gitignore` or `.git/info/exclude`).
- Run `/gsd-manager --analyze-deps` (file overlap, API/schema deps, data flow) plus `/gsd-phase` CRUD or `/gsd-mvp-phase` SPIDR if phases bundle tracks. Partition Line-2 phases across Line-2 streams (or optimal `N`-way split on `auto`), keeping completed baseline in origin and reserving `none` and `milestones`.

# Step 2 -- Migrate & Move Phases Preserving `SPEC.md`/`CONTEXT.md`
- Run `gsd-tools.cjs query workstream.create` for the first new stream with `--migrate-name` for origin, then create remaining streams.
- Move each stream's `phases/NN-slug/` via `git mv` preserving unique `NN` numbers plus in-flight `SPEC.md`, `CONTEXT.md`, `DISCUSSION-LOG.md`, `SUMMARY.md`, `VERIFICATION.md`, and receipt files (leaving root `ui-reviews/`, `onboarding/`, and `research-exp/` intact).
- Split `ROADMAP.md` and `REQUIREMENTS.md` 1:1 across streams. Arm outer `.planning/.gsd-allow-shrink` ONLY right before a `> 60%` shrink of `>= 40`-line `ROADMAP.md`/`STATE.md`, and delete it immediately afterward if unconsumed (`0` `W019`).

# Step 3 -- Reconcile `STATE.md`, Config & Active Pointer
- Sync each stream's `STATE.md` (`workstream`, existing `current_phase`, synced frontmatter/body, true plan counts, `YYYY-MM-DD` `last_activity`).
- Keep `workflow.use_worktrees: false`, `skip_discuss: false`, and root-only hooks in root `.planning/config.json`; put stream overrides in stream `config.json`; run `gsd-tools.cjs query workstream.set --clear`.

# Step 4 -- Validate All Streams, Commit & Report
- Verify every stream via space-form `--ws`: `ambiguous_matches` = `0`, `state.validate --strict --ws` (`valid === true && scope === "complete"`), `validate.consistency --ws`, `validate.health --ws`, and `workstream.progress` (`0` errors, `0` `W019`).
- Stage explicit paths (`git add`), verify clean `git status --short`, land `1` atomic commit ready for `N`-way fan-out (hold `git push`, tags, deletes), and submit `goal_report` `complete`.

Done when: `workstream.create --migrate-name`, `git mv` preserving `NN` + `SPEC.md`/`CONTEXT.md`, 1:1 split (`0` `W019`), `workstream.set --clear`, space-form `--ws` (`valid === true && scope === "complete"`), `1` commit, and `goal_report` pass.
```
