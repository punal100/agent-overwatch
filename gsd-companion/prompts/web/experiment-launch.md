# experiment-launch — Launch Parallel Autonomous R&D & Experimentation Workstream

**When to use:** Spinning up an isolated parallel `exp-` GSD workstream and T3 worktree running the autonomous `goal-research-exp` R&D loop concurrently alongside main coding and GPU tracks (edit only Line 2 `Repo:`, `Slug:`, and `Hypothesis:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Slug: [EXP_SLUG] | Hypothesis: [HYPOTHESIS_OR_GAP]

Assume the Line-2 repo root and its Google Drive mirror. Launch a dedicated parallel autonomous experimentation workstream for the Line-2 slug and hypothesis using `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md`.

Parallel R&D Workstream Launch Steps:
1. **Pre-flight & main-branch workstream setup:** Run one batched Windows PowerShell 5.1 check via `run_command` on the Line-2 repo root to inspect `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/workstreams/`, `t3_queue`, gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`), and live remote GPU headroom (`nvidia-smi` compute PIDs plus all `/tmp/*gpu*.lock` files) when GPU benchmarks apply. Pre-create the dedicated `exp-` workstream for the Line-2 slug on `main` if absent, assign a disjoint phase-number band, confirm `.planning/active-workstream` is gitignored, and write stream-local `config.json` under `.planning/workstreams/` (`workflow.use_worktrees: false`, `skip_discuss: true`, `research: true`, `verifier: true`, `code_review: true`, `planning.pr_strict: true`) while keeping root `.planning/` (`PROJECT.md`, `STATE.md`, `config.json`) Coordinator-owned.
2. **Fork isolated T3 worktree & pin environment:** Create one isolated T3 worktree on a dedicated `exp/` branch for the Line-2 slug, pin `GSD_WORKSTREAM` and `GSD_SESSION_KEY` to the `exp-` workstream name, pass space-form `--ws` on every GSD command, and pass explicit root-repo path pointers so the worktree reads gitignored `.agents/local/` (`models.json`, `checklist.md`, `ingest/`) cleanly.
3. **Dispatch `goal-research-exp` concurrently:** Clear stale `t3_queue` items, load `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, populate its Line-2 workstream, hypothesis, and target metric, keep column-0 `/goal ` strictly under `4,000` characters (`<= 3,600` checked cap), pass verbatim `modelSelection` from `.agents/local/models.json`, and launch the T3 thread concurrently alongside main coding and GPU tracks.
4. **Confirm sandbox isolation & Drive parity:** Confirm the launched thread reports `running`, verify sandboxed experiments run strictly in repo `.cache/research-exp/` or remote GPU scratch (preserving root `.planning/spikes/`), confirm learnings land in evergreen `docs/research/`, and batch single-flight Drive sync whenever operator words or research update. Hold `git push`, merges to `main`, tags, deletes, and paid quota spend for approval.

Open your reply with `Verified against:` listing checked paths, short HEAD SHA, full untruncated thread ID, and worktree/workstream names, then report:
- Pre-created `exp-` workstream name, disjoint phase band, isolated `exp/` branch/worktree path, and stream-local `config.json` flags.
- Dispatched T3 thread ID, harness, verbatim `modelSelection`, target metric, and concurrent fleet/GPU saturation status.
- Sandbox scratch path (`.cache/research-exp/` or remote GPU scratch) and approval holds.

Done when: the `exp-` workstream is pre-created on `main`, the isolated T3 worktree is pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, and root `.agents/local/` pointer, `goal-research-exp` is confirmed `running` under `4,000` characters, and full launch evidence is reported under `Verified against:`.
```
