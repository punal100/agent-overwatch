# experiment-launch — Launch Parallel Autonomous R&D & Experimentation Workstream

**When to use:** Spinning up an isolated parallel `exp-` GSD workstream and T3 worktree running the autonomous `goal-research-exp` R&D loop concurrently alongside main coding and GPU tracks (edit only Line 2 `Repo:`, `Slug:`, and `Hypothesis:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Slug: [EXP_SLUG] | Hypothesis: [HYPOTHESIS_OR_GAP]

Assume the Line-2 repo root and Drive mirror; ground in repo `AGENTS.md` and gitignored `.agents/local/checklist.md`. Launch a dedicated parallel autonomous experimentation workstream for Line-2 slug and hypothesis using `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md`. Emit an exact mutation ledger on a tool-call cap.

Parallel R&D Workstream Launch Steps:
1. **Pre-flight & main-branch workstream setup:** Run 1 batched PowerShell 5.1 check via `run_command` on Line-2 repo root: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.planning/workstreams/`, `gsd-tools.cjs` (`state.validate --strict` verifying BOTH `valid === true` AND `scope === "complete"`, `validate health`), `t3_queue`, `.agents/local/models.json` (fallback `~/.agents/models.json`), and remote GPU headroom (`nvidia-smi` PIDs + all `/tmp/*gpu*.lock` files) when GPU benchmarks apply. Keep LocalPC lightweight by offloading heavy benchmarks to remote VMs (fail over and bootstrap tools on an available idle VM if primary host is offline). Pre-create the `exp-` stream on `main` if absent with disjoint phase band, gitignored `.planning/active-workstream`, and stream `config.json` (`workflow.use_worktrees: false`, `skip_discuss: true`, `research: true`, `verifier: true`, `code_review: true`, `planning.pr_strict: true`), keeping root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned (`--no-transition` on parallel branch; `workstream.complete` on default branch post-merge).
2. **Fork isolated T3 worktree & pin env:** Create 1 isolated T3 worktree on dedicated `exp/` branch for Line-2 slug, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` to the `exp-` stream, pass space-form `--ws` on every GSD call, and pass explicit root-repo path pointers to gitignored `.agents/local/{models.json,checklist.md,ingest/}`.
3. **Dispatch `goal-research-exp` concurrently:** Clear stale `t3_queue`, load `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, populate Line-2 stream/hypothesis/metric, keep column-0 `/goal ` strictly `< 4,000` chars (`<= 3,600` cap), pass verbatim `modelSelection`, and launch concurrently alongside main coding and GPU tracks.
4. **Confirm sandbox isolation & Drive parity:** Verify thread reports `running`, sandboxed experiments stay in repo `.cache/research-exp/` or remote GPU scratch (preserving root `.planning/spikes/`), learnings land in evergreen `docs/research/`, and batch single-flight Drive sync when operator words or research update. Hold `git push`, `main` merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing checked paths, short HEAD SHA, full untruncated thread ID, and worktree/workstream names, then report pre-created `exp-` stream/band/branch/`config.json`, `state.validate --strict` (`valid` + `scope`), dispatched thread (`modelSelection`, metric, GPU/VM failover status), scratch path, mutation ledger on cap, and holds.

Done when: `exp-` workstream exists on `main`, `state.validate --strict` (`valid === true` + `scope === "complete"`) passes, isolated T3 worktree is pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, and root `.agents/local/` pointer, `goal-research-exp` is `running` (`< 4,000` chars), and evidence is reported under `Verified against:`.
```
