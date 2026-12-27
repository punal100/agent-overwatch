# thread-cleanup — Audit, Settle & Archive Completed Threads + Prune Merged Worktrees

**When to use:** Auditing completed, done, rotated, or retired AI-owned T3 Code threads for unlogged directives or findings, settling and archiving safe candidates via T3 MCP, draining `t3_queue`, and pruning cleanly merged stale `W027` worktrees (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [ro-audit | settle-and-archive]

Inspect Line-2 repo root (`AGENTS.md`) and Drive mirror, applying Line-2 mode (`ro-audit` prints the classification table holding mutations; `settle-and-archive` extracts missed durable items, soft-settles/archives safe AI threads via T3 MCP, drains `t3_queue`, and prunes merged worktrees).

Thread Cleanup & Worktree Hygiene Steps:
1. **Inventory completed/rotated AI threads:** Call `t3_thread_list(projectId, settled=true, includeSubagents=true)` beside active threads by full untruncated ID, and run 1 batched PowerShell 5.1 check via `run_command`: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `AGENTS.md`, `t3_queue`, and (when touching `.planning/` or closing branches) `gsd-tools.cjs` `state.validate --strict` verifying BOTH `valid === true` AND `scope === "complete"`. Isolate AI-owned completed/rotated/retired threads while keeping operator-owned and active threads untouched.
2. **Audit each candidate before settling:** Inspect each candidate thread/branch for unlogged directives, decisions, verified dead ends, unmerged commits, or open `EXTERNAL` rows. Classify strictly as `Keep`, `Extract-First`, or `Safe-to-Settle-and-Archive`.
3. **Execute Line-2 mode safely (soft MCP settle/archive vs permanent UI delete):**
   - `ro-audit`: hold every settlement, archive, queue mutation, and worktree removal for approval.
   - `settle-and-archive`: extract missed directives verbatim into active `docs/reference/requirements/operator-words*.md` (rolling active shards around `14 KB`; archiving into `operator-words-archive/` solely on explicit operator command) and missed findings into evergreen `docs/research/`, batching explicit-path commit + single-flight `rclone copy` + `rclone check --one-way --size-only` into 1 compound PowerShell 5.1 command; verify clean merged branches + `state.validate --strict` (`valid === true` + `scope === "complete"`) if closing branches; drain stale `t3_queue`; apply reversible soft `t3_thread_organize(action="settle")` on finished AI threads and `t3_thread_organize(action="archive")` on settled AI threads by full ID (permanent delete strictly for operator UI); prune solely cleanly merged `W027` worktrees (`git worktree remove` + `git worktree prune`) preserving active worktrees and holding unmerged/remote deletes for approval. Emit an exact mutation ledger on a tool-call cap.

Open your reply with `Verified against:` listing checked paths, full thread IDs, rclone exit code when synced, and short HEAD SHA, then report candidate table (plus mutation ledger on cap), extracted items + Drive parity, and queue/worktree/permanent-delete boundary.

Done when: candidate AI threads are classified by full ID, Line-2 actions (table or extraction, Drive sync, `state.validate --strict` if `.planning/` touched, `t3_queue` drain, soft `t3_thread_organize`, merged `W027` pruning) complete with operator threads, active worktrees, and permanent deletes preserved under `Verified against:`.
```
