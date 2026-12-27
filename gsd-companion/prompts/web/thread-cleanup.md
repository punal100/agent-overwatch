# thread-cleanup — Audit, Settle & Archive Completed Threads + Prune Merged Worktrees

**When to use:** Auditing completed, done, rotated, or retired AI-owned T3 Code threads for unlogged directives or findings, settling and archiving safe candidates via T3 MCP, draining `t3_queue`, and pruning cleanly merged stale `W027` worktrees (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [ro-audit | settle-and-archive]

Inspect the Line-2 repo root and Drive mirror, applying the Line-2 mode (`ro-audit` prints the classification table while holding mutations; `settle-and-archive` extracts missed durable items, soft-settles/archives safe AI threads via T3 MCP, drains `t3_queue`, and prunes merged worktrees).

Thread Cleanup & Worktree Hygiene Steps:
1. **Inventory completed/rotated AI threads:** Call `t3_thread_list(projectId, settled=true, includeSubagents=true)` beside active threads using full untruncated IDs, and run one batched Windows PowerShell 5.1 check via `run_command` covering `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, and `t3_queue`. Isolate AI-owned completed, rotated, and retired threads while keeping operator-owned and active threads untouched.
2. **Audit each candidate before settling:** Inspect every candidate thread and worktree branch for unlogged operator directives, decisions, verified dead ends, unmerged commits, or open `EXTERNAL` rows. Classify each strictly as `Keep`, `Extract-First`, or `Safe-to-Settle-and-Archive`.
3. **Execute Line-2 mode safely (soft MCP settle/archive vs permanent UI delete):**
   - In `ro-audit` mode, hold every settlement, archive, queue mutation, and worktree removal for approval.
   - In `settle-and-archive` mode: extract missed operator directives verbatim into active `docs/reference/requirements/operator-words*.md` (rolling active shards around `14 KB`; archiving into `operator-words-archive/` strictly on explicit operator command) and missed findings into evergreen `docs/research/`, batching explicit-path commit + single-flight additive `rclone copy` + `rclone check --one-way --size-only` into one compound PowerShell 5.1 command; verify clean merged target branches; drain completed/stale `t3_queue`; apply reversible soft `t3_thread_organize(action="settle")` on un-settled finished AI threads and soft `t3_thread_organize(action="archive")` on verified settled AI threads by full ID (holding permanent thread deletion strictly for explicit operator UI approval); prune solely cleanly merged `W027` worktrees (`git worktree remove` + `git worktree prune`) preserving active worktrees and holding unmerged branches/remote deletes for approval. On a tool-call cap, emit an exact mutation ledger of every executed settlement, archive, queue drain, commit, and sync.

Open your reply with `Verified against:` listing checked paths, full thread IDs, rclone exit code when synced, and short HEAD SHA, then report:
- **Candidate Table:** Full ID, status, branch/worktree, merge state, verdict (`Keep`/`Extract-First`/`Safe-to-Settle-and-Archive`), action taken, and mutation ledger on cap.
- **Extracted Items & Drive Parity:** Directives/research committed and mirrored single-flight.
- **Queue, Worktree & Permanent-Delete Boundary:** Drained `t3_queue`, pruned merged `W027` worktrees, preserved active/operator threads, and permanent-delete candidates held for operator UI.

Done when: every candidate AI thread is classified by full ID, Line-2 actions (table or extraction, Drive sync, `t3_queue` drain, soft `settle`/`archive` via `t3_thread_organize`, merged `W027` pruning) complete with operator threads, active worktrees, and permanent deletes preserved under `Verified against:`.
```
