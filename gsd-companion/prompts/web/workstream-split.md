# workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Converting an already-planned flat `.planning/phases/` monolith into strictly file-disjoint separated `/gsd-workstreams` for immediate parallel T3 worktree fan-out (edit only Line 2 `Repo:` and `Mode:` -- choosing `plan-only` to inspect and propose a partition or `execute-split` to migrate, validate, and fan out).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [plan-only | execute-split]

Inspect the Line-2 repo root and Drive mirror, applying Line-2 mode (`plan-only` proposes a file-disjoint partition holding mutations; `execute-split` dispatches `goal-workstream-split` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, validates streams, fans out T3 worktrees, and syncs Drive).

Flat-to-Workstreams Conversion Steps:
1. **Pre-flight, 3-dimension overlap & worktrees:** Run one batched PowerShell 5.1 check via `run_command`: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/{ROADMAP,STATE}.md`, active reqs, `.planning/phases/NN-slug/*-PLAN.md`, T3 threads (full IDs), `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`). Run `/gsd-manager --analyze-deps` (3-dimension overlap: file, semantic API/schema, data flow) plus `/gsd-phase` CRUD (`--insert`/`--sibling`/`--remove`/`--edit`) or `/gsd-mvp-phase` SPIDR splitting if bundled phases overlap. Flag flat-branched worktrees to merge/settle first; use `/gsd-workspace --new` when separate multi-repo `.planning/` roots are needed.
2. **Partition design:** Propose `N` file-disjoint streams keeping completed baseline phases in origin stream (`none` is code-reserved; keep `milestones` reserved by convention), preserving globally unique `NN` numbers + in-flight `SUMMARY.md`/`VERIFICATION.md`/`*-RECEIPT.md` via `git mv` (leaving root `ui-reviews/`, `onboarding/`, `research-exp/` untouched; keeping root-only `hooks.context_*` in root `config.json`), with 1:1 phase + `REQUIREMENTS.md` ownership.
3. **Line-2 mode execution:**
   - `plan-only`: present `N`-stream partition table, 3-dimension disjointness proof, and flat worktrees needing settlement; pause for approval.
   - `execute-split` (clean default branch, flat worktrees settled): clear stale `t3_queue`, dispatch `goal-workstream-split` (`Drive _AI/Prompts/ALL-T3-GOALS.md`, verbatim `modelSelection`, column-0 `/goal ` `< 4,000` chars / `<= 3,600` cap) on root checkout -> verify `ambiguous_matches` = `0`, `state.validate --strict` reporting BOTH `valid === true` AND `scope === "complete"`, `validate.consistency`, `validate.health`, `workstream.progress` (`0` errors; `C001` advisory), outer `.planning/.gsd-allow-shrink` armed solely before `>60%` shrinks of `>= 40`-line `ROADMAP.md`/`STATE.md` and deleted if unconsumed (`0` `W019`), and `.planning/active-workstream` cleared -> confirm 1 root commit -> fan out `N` pinned T3 worktrees (`GSD_WORKSTREAM`, `GSD_SESSION_KEY`, `--ws`, root `.agents/local/` pointers) -> sync `planning/` + `operator-words*.md` single-flight to Drive (`rclone check --one-way --size-only` exit `0`). Hold `git push`, tags, deletes, paid spend for approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, worktree status, and full T3 IDs, then report partition manifest, 3-dimension overlap & validation (`valid` + `scope`), dispatched `N`-way threads, and Drive parity.

Done when: flat phases partition into `N` file-disjoint streams preserving `NN` + 1:1 reqs, and either plan awaits approval (`plan-only`) or `goal-workstream-split` passes with `valid === true`, `scope === "complete"`, `0` `W019`, 1 root commit, `N` worktrees `running`, and Drive parity under `Verified against:`.
```
