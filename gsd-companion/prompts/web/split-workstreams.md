# split-workstreams — Partition Planned Phases Into Parallel Workstreams

**When to use:** Splitting flat or sequential planned phases into strictly file-disjoint parallel `/gsd-workstreams` on a clean default branch before fanning out isolated worktrees (edit Line 2).

```text
@LocalPC @T3 Code @supervising-cockpit
Phases: [PHASE_RANGE_OR_ALL]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Partition Line-2 Phases into strictly file-disjoint parallel `/gsd-workstreams`.

1. **Pre-Flight Check:** Run 1 compound read-only check verifying the default branch is clean (`git status --short` empty, zero active writers on root), listing `.planning/{ROADMAP.md,STATE.md,phases/}`, and checking `t3_thread_list`.
2. **Dispatch `split-workstreams`:** Launch plain column-0 `split-workstreams` (`<= 2,400` chars) to run `/gsd-manager --analyze-deps`, migrate via `workstream.create` + `--ws` (space-form), preserve `NN` phases with `git mv`, and clear active workstream.
3. **Verify Parity:** Confirm `ambiguous_matches = 0` and `state.validate --strict --ws {stream}` (`valid === true && scope === "complete"`) across every stream before authorizing worktree fan-out.

Open with `Verified against:` (short `HEAD` SHA, phase inventory, full thread ID) and present the proposed disjoint file boundaries.

Done when: `split-workstreams` completes or launches cleanly with disjoint boundaries and validation plan reported under `Verified against:`.
```
