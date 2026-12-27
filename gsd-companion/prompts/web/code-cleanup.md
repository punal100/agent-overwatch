# code-cleanup — Repo-Wide Dead Code, Shadow Script & Hygiene Cleanup

**When to use:** Sweeping tracked repository source, scripts, and configs for dead code, unreachable files, superseded shadow copies, magic numbers, internal IDs, oversized monoliths, and lint/type/encoding drift (beyond `.planning/phases/` archival by `/gsd-cleanup`), then optionally cleaning up via formal `@opengsd/gsd-core` plans (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [ro-audit | cleanup]

Audit Line-2 repo root (`AGENTS.md`, `.agents/local/checklist.md`, `.planning/` workstreams, tracked source/scripts/configs), noting `/gsd-cleanup` archives `.planning/phases/` solely while this sweeps repo-wide code hygiene. Apply Line-2 mode (`ro-audit`: file-backed candidate table holding edits/launches for `approve-exec`; `cleanup`: formal `@opengsd/gsd-core` cleanup plans in owning `/gsd-workstreams` + isolated T3 worktrees).

Steps:
1. **Ground in repo & GSD state:** Run 1-2 batched PowerShell 5.1 calls (`run_command`, `<= 20`-line Thin-Coordinator summaries) checking `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, `.planning/STATE.md`, `.planning/workstreams/`, T3 threads (full untruncated IDs), and `gsd-tools.cjs` `state.validate --strict` (`valid === true` AND `scope === "complete"`, `validate consistency`, `validate health`).
2. **Sweep tracked source, scripts & configs:** Inspect tracked code, CLI helpers, scripts, and configs for dead code, unused exports/files, superseded shadow copies, unexplained magic numbers, internal prompt/wave IDs, oversized monoliths needing clean decomposition, and lint/type/CRLF/BOM/encoding drift. Preserve live runtime contracts, active entrypoints, verbatim `docs/reference/requirements/operator-words*.md` shards, and evergreen `docs/research/` reports intact.
3. **Classify every candidate:** Emit a file-backed table mapping each item to `Safe-to-Remove` | `Refactor` | `Keep-Wired` with file path, caller/reference evidence, risk, and owning `/gsd-workstreams`.
4. **Execute Line-2 mode:**
   - `ro-audit`: present the candidate table mapped to owning `/gsd-workstreams`; hold all edits, removals, and launches; pause for `approve-exec`.
   - `cleanup`: dispatch formal `@opengsd/gsd-core` cleanup plans in owning `/gsd-workstreams` + isolated T3 worktrees pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, root `.agents/local/` pointer, verbatim `modelSelection`, and `< 3,500`-char `/goal ` from `Drive _AI/Prompts/ALL-T3-GOALS.md`; keep root `PROJECT.md` untouched (`--no-transition`, `workflow.use_worktrees: false`); require full test verification with `fails_when` (`check verify-failure-directions`), YAML `status:` on `VERIFICATION.md`, `state.validate --strict` (`valid === true` + `scope === "complete"`), and zero silent test or threshold weakening; keep LocalPC lightweight via VM offload; hold destructive deletes of user data, `git push`, tags, and default-branch merges for approval. Emit an exact mutation ledger on a tool-call cap.

Open your reply with `Verified against:` listing checked paths, commands, full T3 IDs, and short HEAD SHA, then deliver the candidate table, owning `/gsd-workstreams`, and executed actions or holds (plus mutation ledger on cap).

Done when: dead code, shadow copies, magic numbers, monoliths, and hygiene drift are classified with live contracts and `docs/research/` preserved, Line-2 actions verify cleanly with full tests and holds intact, and evidence appears under `Verified against:`.
```
