# code-cleanup — Repo-Wide Dead Code, Shadow Script & Hygiene Cleanup

**When to use:** Auditing dead code, duplicate wrappers, unwired modules, orphan worktrees and merged branches, and folder-wide doc freshness (preserving landing `README.md` indexes, updating stale sibling guides, and verifying archive links) before approved cleanup (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Scope: [SUBDIR_OR_FULL_REPO]

Assume the active locked project (`AGENTS.md`, `.planning/STATE.md`, standing `.agents/local/checklist.md`, `.planning/` workstreams). Sweep the Line-2 scope for code, worktree, and documentation entropy (noting `/gsd-cleanup` archives `.planning/phases/` solely). Report a file-backed classification table and hold removals until approved via `approve-exec`.

Repo-Wide Hygiene & Docs Freshness Audit Steps:
1. **Ground in repo, worktrees & GSD state:** Run 1-2 compound read-only checks (`run_command`, `<= 20`-line summaries) checking `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `AGENTS.md`, standing `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), and `state.validate --strict` (`valid === true && scope === "complete"`, `validate consistency`, `validate health`).
2. **Sweep code, wrappers, legacy routes & git hygiene:** Inspect tracked source, scripts, and configs in the Line-2 scope for dead code, unused exports, duplicate wrappers, unwired production modules, orphaned unauthenticated legacy routes left mounted beside versioned API routes, unexplained magic numbers, oversized monoliths, lint/type/CRLF/BOM/encoding drift, orphan retired worktrees, and already-merged local branches. Preserve live entrypoints, verbatim active `docs/reference/requirements/operator-words*.md` shards, and evergreen `docs/research/` reports intact.
3. **Audit mandatory testing docs, folder-wide freshness & links:** Inspect every doc folder touched by the scope:
   - Verify canonical `docs/how-to/testing-and-verification/` exists and stays complete (landing `README.md`, Primary vs Secondary split, Operator-Word Verification Methods, Honesty Boundary table, full script/CI inventory).
   - Preserve useful landing `README.md` index files while flagging empty boilerplate stubs, stale sibling guides, broken path pointers referenced by `AGENTS.md`, and broken relative or anchor links across BOTH active docs AND `docs/archive/` (`broken = 0`).
   - Confirm a single consolidated `docs/archive/` layout and clean Diataxis separation where configured.
4. **Classify every candidate:** Emit a file-backed table assigning each item `Safe-to-Remove` | `Refactor` | `Update-Doc` | `Prune-Worktree-or-Branch` | `Keep-Wired`, with caller/reference evidence, risk, owning `/gsd-workstreams`, and GSD tier (`/gsd-fast`, `/gsd-quick --discuss --validate`, or `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only`). Hold all edits, removals, `git push`, tags, and merges until approved; require full tests + `fails_when` + zero silent `t.skip`/`.skip` + zero threshold weakening when cleanup executes.

Open your reply with `Verified against:` listing checked paths, `git grep` checks, worktree/branch lists, link-check counts, and short HEAD SHA, then deliver the gaps-first candidate table and recommended `approve-exec` cleanup slice.

Done when: dead code, duplicate wrappers, unwired modules, orphan worktrees/merged branches, and folder-wide doc/archive links are classified (`Safe-to-Remove` etc.) with holds intact under `Verified against:`.
```
