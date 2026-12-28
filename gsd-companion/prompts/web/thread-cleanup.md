# thread-cleanup — Audit, Settle & Archive Completed Threads + Prune Merged Worktrees

**When to use:** Auditing settled or retired AI-owned T3 Code threads, writing a compact settled-thread docs-ledger, verifying zero zombie wakeups, pruning clean retired worktrees and merged branches, and keeping `< 14 KB` `operator-words*.md` shards mirrored to Drive (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Scope: [ALL_SETTLED_OR_FILTER]

Assume the active locked project and Drive mirror; audit AI-owned completed, rotated, and settled T3 threads matching the Line-2 scope while keeping operator-owned and active threads untouched. Emit an exact mutation ledger on any tool-call cap.

Thread Cleanup, Docs-Ledger & Hygiene Steps:
1. **Inventory threads, queues & worktrees:** List active and settled T3 threads by full untruncated ID (`t3_thread_list` with settled and subagents included), and run 1 batched read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `AGENTS.md`, `.agents/local/checklist.md`, `t3_queue`, active `docs/reference/requirements/operator-words*.md` shard sizes (`< 14 KB`), and `gsd-tools.cjs` `state.validate --strict` (`valid === true && scope === "complete"`).
2. **Audit candidates & verify zero zombie wakeups:** Inspect each candidate thread for unlogged directives, architectural decisions, dead-end findings, unmerged commits, or open `EXTERNAL` rows. Classify strictly as `Keep`, `Extract-First`, or `Safe-to-Settle-and-Archive`. Confirm zero active peers or `t3_queue` entries reference a thread being retired so zero zombie wakeups occur.
3. **Write compact docs-ledger, extract & mirror:** Record settled thread outcomes (full ID, workstream, landed SHAs, verified status, disposition) in a concise settled-thread **docs-ledger** alongside refreshed `<= 6 KB` `.agents/local/checklist.md`. Extract any missed verbatim operator directives into active `docs/reference/requirements/operator-words*.md` shards (rolling around `< 14 KB`; manual archive only) and missed findings into evergreen `docs/research/`, mirroring additively to Drive in the same turn via bounded-retry single-flight `rclone copy` + `rclone check --one-way --size-only` (`0` diffs).
4. **Settle, archive & prune cleanly:** Drain stale `t3_queue`, apply reversible soft `t3_thread_organize` (`settle` then `archive`) by full untruncated ID (leaving permanent delete strictly to operator UI), and prune solely clean retired worktrees (`git worktree remove` + `git worktree prune`) and fully merged local branches (`git branch -d`) while preserving active worktrees and holding unmerged/remote deletes for approval.

Open your reply with `Verified against:` listing checked paths, full thread IDs, docs-ledger path, Drive exit code, and short HEAD SHA, then report the candidate table, zero-zombie check, extracted items, Drive parity, pruned worktrees/branches, and mutation ledger on cap.

Done when: Line-2 settled/retired AI threads are audited by full ID, docs-ledger and `< 14 KB` `operator-words*.md` Drive mirror are updated, zero zombie wakeups are confirmed, clean retired worktrees/merged branches are pruned, and evidence appears under `Verified against:`.
```
