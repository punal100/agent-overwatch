# Context Engineering & Thin-Coordinator Isolation

Large nominal context windows (`200K–1M` tokens) do not prevent **context rot**. As raw file reads, failed stack traces, and superseded plans accumulate in a single thread, attention spreads across stale reasoning alongside current facts. Auto-compaction worsens this on multi-hour runs because the model writes an unverified lossy summary of its own noisy history.

Agent Overwatch keeps active reasoning sharp through four structural invariants:

1. **Thin-Coordinator main thread:** The main session never absorbs raw grep dumps or multi-round compiler output. Subagents start with fresh `0`-token windows, perform one bounded scout, edit, or verification job, and return `<= 15` verified bullets.
2. **Parallel read-only scouts, sequential single-writer edits:** Read-only exploration and verification scale safely to `2–4` concurrent subagents, whereas code edits stay strictly single-writer per working tree (unless isolated in separate `git worktree` checkouts) to prevent build and file collisions.
3. **Checked pre-compaction rotation (`_handoff/HANDOFF.md`):** Rotating at `1.5–3 hours` or `~200K` tokens — *before* compaction triggers — replaces an opaque self-summary with an inspectable 35-line engineering handoff anchored to `git log` and deterministic checks.
4. **One authoritative `Main Coordinator Session` per project, rotating at `1.5–3 hours` / `~200K` tokens / milestone completion:** It tracks companion and worker sessions, records active sessions/roles/harnesses/worktrees under `Active Sessions & Harness Topology` in `_handoff/HANDOFF.md`, owns integration/merge order, and hands off the full topology to its successor. This session-level hierarchy never replaces each session's own `2–4` parallel read-only explorer/verifier `subagent swarm` and `<= 1` scoped writer per worktree.
