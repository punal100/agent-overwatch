# goal-workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Atomically migrating an already-planned flat `.planning/phases/` monolith into strictly file-disjoint `/gsd-workstreams` on a clean default-branch root checkout ready for immediate `N`-way parallel T3 worktree fan-out (edit only Line 2 `Origin:` and `Partition:`).

```text
/goal # Mission — Convert Flat Planned Phases to Separated Workstreams
Origin: [ORIG_STREAM] | Partition: [PARTITION_PLAN_OR_AUTO]

Migrate flat `.planning/phases/` into `N` file-disjoint `/gsd-workstreams` on clean default branch via `@opengsd/gsd-core`. Follow `AGENTS.md` Layer-1 rules (`1` writer, atomic commit, `W019`, `EXTERNAL`/deferrals, secrets).

# Step 1 — Pre-Flight, 3-Dimension Overlap & Partition
- Confirm clean default branch (`git status --short`; `git log --oneline -15`) and via `git worktree list` that flat-branched worktrees merged/settled (halt `blocked` if any remain; use `/gsd-workspace --new` for separate multi-repo `.planning/` roots).
- Gitignore `.planning/active-workstream` (`.gitignore` or `.git/info/exclude`).
- Run `/gsd-manager --analyze-deps` (3-dimension overlap: file, semantic API/schema, data flow) plus `/gsd-phase` CRUD (`--insert`/`--sibling`/`--remove`/`--edit`) or `/gsd-mvp-phase` SPIDR splitting if phases bundle tracks. Inspect `ROADMAP.md`, `STATE.md`, active reqs, `phases/NN-slug/*-PLAN.md`. Apply Line-2 partition (or optimal `N`-way on `auto`): keep completed baseline phases in origin stream, lock file-disjoint 1:1 phase/req coverage (`none` code-reserved; `milestones` reserved by convention).

# Step 2 — Migrate & Create Streams
- Run `gsd-tools.cjs query workstream.create` for first new stream with `--migrate-name` set to Line-2 origin (moves flat `ROADMAP.md`, `STATE.md`, `REQUIREMENTS.md`, `phases/` under `.planning/workstreams/`, keeping root `PROJECT.md`, `config.json`, `codebase/`, `milestones/`, `research/`, leaving `ui-reviews/`, `onboarding/`, `research-exp/` untouched).
- Run `gsd-tools.cjs query workstream.create` for remaining streams.

# Step 3 — Move Phases (`git mv`) & Partition Docs
- Move each stream's `phases/NN-slug/` via `git mv` keeping unique `NN` numbers and `SUMMARY.md`, `VERIFICATION.md`, `*-RECEIPT.md` (unique `/gsd-undo` scopes; prevents `PHASE_DIR_REUSED`).
- Split `ROADMAP.md` and `REQUIREMENTS.md` 1:1. Arm outer `.planning/.gsd-allow-shrink` (target relative path line 1, single-use, 15m TTL) solely before `>60%` whole-file shrink of `>= 40`-line `ROADMAP.md`/`STATE.md`; remove afterward if unconsumed (`0` `W019`).

# Step 4 — `STATE.md`, Config & Pointer
- Set each stream `STATE.md`: `workstream`, existing `current_phase` (`S004`), synced frontmatter/body (`S003`), `total_plans_in_phase` (`S005`), `YYYY-MM-DD` `last_activity` (`S008`), true counts.
- Keep root `workflow.use_worktrees: false` and root-only `hooks.context_*` in root `config.json`; put stream overrides in stream `config.json` (`C001` advisory). Run `gsd-tools.cjs query workstream.set --clear`.

# Step 5 — Validate, Commit & `goal_report`
- Verify every stream: `ambiguous_matches` = `0`, `state.validate --strict --ws` returning BOTH `valid === true` AND `scope === "complete"`, `validate.consistency --ws`, `validate.health --ws`, `workstream.progress` (`0` errors; `0` `W019`/`W006`/`W007`/`C002`/`C003`/`C004`; `C001` advisory).
- Stage explicit paths (`git add`), confirm clean `git status --short`, land 1 atomic commit ready for `N`-way fan-out (hold `git push`, tags, deletes), call `goal_report` `complete` (`blocked` solely on unsettled flat worktrees or external blockers).

Done when: `workstream.create --migrate-name`, `git mv` preserving `NN` + in-flight files, 1:1 split (`0` `W019`), `workstream.set --clear`, `valid === true` + `scope === "complete"`, 1 commit, and `goal_report` pass.
```
