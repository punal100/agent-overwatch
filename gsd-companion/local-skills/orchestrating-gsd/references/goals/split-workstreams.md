# split-workstreams -- Partition Planned Phases Into Parallel Workstreams

**When to use:** Migrating flat or sequential `.planning/phases/` into strictly file-disjoint parallel `/gsd-workstreams` on a clean default branch without losing phase artifacts (edit only Line 2).

```text
/goal # Mission -- Split Phases Into Parallel Workstreams
Phases: [PHASE_RANGE_OR_ALL] | Workstreams: [WS_LIST_OR_AUTO]

Partition Line-2 phases into strictly file-disjoint parallel `/gsd-workstreams` on a clean default branch following `AGENTS.md`, `orchestrating-gsd`, and `.planning/STATE.md`.

# Step 0 -- Pre-Flight & Dependency Analysis
- Confirm clean default branch (`git status --short` empty, no concurrent writers) and inspect `.planning/{ROADMAP.md,STATE.md,phases/}`.
- Load native GSD workflow first: OpenCode `skill` (`gsd-workstreams` + `gsd-manager`) + `@`-ref `.md`; Antigravity `read_file` `~/.gemini/antigravity/gsd-core/workflows/workstreams.md` + `SKILL.md` or MCP `gsd://workflows/workstreams.md`.
- Run `/gsd-manager --analyze-deps` to map file overlap and confirm every target workstream owns a strictly disjoint file boundary.

# Step 1 -- Atomic Workstream Migration
1. Create workstreams via `gsd-tools.cjs query workstream.create {first} --migrate-name {orig}` and subsequent `--ws {stream}` (space-form) calls.
2. Move phase directories cleanly with `git mv`, preserving globally unique `NN` phase numbers plus existing `SPEC.md`, `CONTEXT.md`, `PLAN.md`, and `VERIFICATION.md` receipts.
3. Ensure `.planning/active-workstream` is gitignored, run `workstream.set --clear`, and leave root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned.

# Step 2 -- Validate & Report
- Verify `ambiguous_matches = 0` and `gsd-tools.cjs query state.validate --strict --ws {stream}` (`valid === true && scope === "complete"`) across every stream.
- Commit atomically using concise technical Conventional Commits (`type(scope): summary`) and submit `goal_report` `complete` when registered (otherwise end with a concise summary of workstream names, phase maps, and disjoint file boundaries).

Done when: all target workstreams validate cleanly with zero file overlaps, zero ambiguous matches, clean `git status`, and final summary or `goal_report` is emitted.
```
