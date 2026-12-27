# dispatch-goal — Dispatch a T3 Code GSD Goal from Web

**When to use:** Launching any of the 7 T3 Code `/goal` templates (`goal-auto`, `goal-semi`, `goal-ask-first`, `goal-plan`, `goal-research-exp`, `goal-workstream-split`, `drift-close`) onto a dedicated `--ws` workstream and isolated T3 worktree (or clean root checkout for `goal-workstream-split`) from Gemini Web (edit only Line 2 `Goal:` and `Focus:`).

```text
@gsd-t3-cockpit
Goal: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | drift-close] | Focus: [SCOPE]

Assume the active locked project and its configured worktrees and GSD workstreams. Dispatch the Line-2 goal template from `Drive _AI/Prompts/ALL-T3-GOALS.md` scoped to the Line-2 focus onto a dedicated `--ws` workstream and isolated T3 worktree.

Pre-Flight Verification & Launch Steps:
1. **Verify live repo, GSD state & queue:** Run one batched Windows PowerShell 5.1 check via `run_command` covering `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/workstreams/`, active requirements (live `.planning/REQUIREMENTS.md`, else archived milestone requirements), `gsd-tools.cjs` (`validate health`, `validate consistency`, `audit-open`, `init manager`), active T3 threads (full untruncated IDs), `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`).
2. **Prepare workstream isolation & clear stale queue items:** Pre-create the target `--ws` workstream on `main` if absent with a disjoint phase band and stream-local `config.json` (`workflow.use_worktrees: false`; `.planning/active-workstream` gitignored; root `.planning/` Coordinator-owned), fork one isolated T3 worktree pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, and root `.agents/local/` pointer (or clean root checkout for `goal-workstream-split`), and clear stale `t3_queue` items.
3. **Select harness & explicit `modelSelection`:** Choose the harness (`opencode` for `goal-auto`, `goal-semi`, `goal-research-exp`; `antigravity` or `opencode` for `goal-ask-first`, `goal-plan`, `goal-workstream-split`, `drift-close`) and read verbatim `modelSelection` from `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. **Assemble & dispatch the T3 `/goal` thread:** Load the Line-2 template from `Drive _AI/Prompts/ALL-T3-GOALS.md`, populate Line-2 parameters for `goal-ask-first`, `goal-plan`, `goal-research-exp`, or `goal-workstream-split`, keep Line 1 column-0 `/goal ` strictly under `4,000` characters (`<= 3,600` cap), and launch scoped strictly to its worktree and `--ws` stream (or clean root checkout for `goal-workstream-split`). When redirecting a busy or wedged T3 thread, interrupt and force-send or launch a fresh file-disjoint T3 session instead of stacking passive queued steers in `t3_queue`.
5. **Confirm launch health:** Verify the new thread reports `running` with the intended harness, verbatim `modelSelection`, pinned workstream env, and clean `t3_queue`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full untruncated dispatched T3 thread ID, then report:
- Dispatched T3 thread ID, harness, exact `modelSelection`, template ID, worktree path, `--ws` workstream, and disjoint phase band.
- Active milestone, current phase, and verified pre-flight GSD health status.
- Any stale `t3_queue` entries cleared plus open blockers, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.

Done when: pre-flight `.planning/STATE.md`, `git log --oneline -15`, workstream isolation, and `t3_queue` cleanup pass, the T3 `/goal` thread is confirmed `running` with an explicit `modelSelection`, and launch details are reported under `Verified against:`.
```
