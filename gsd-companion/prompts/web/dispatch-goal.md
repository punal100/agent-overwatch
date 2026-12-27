# dispatch-goal — Dispatch a T3 Code GSD Goal from Web

**When to use:** Launching any of the 7 T3 Code `/goal` templates (`goal-auto`, `goal-semi`, `goal-ask-first`, `goal-plan`, `goal-research-exp`, `goal-workstream-split`, `drift-close`) onto a dedicated `--ws` workstream and isolated T3 worktree (or clean root checkout for `goal-workstream-split`) from Gemini Web (edit only Line 2 `Goal:` and `Focus:`).

```text
@gsd-t3-cockpit
Goal: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | drift-close] | Focus: [SCOPE]

Assume the active locked project; ground in repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, and formal `@opengsd/gsd-core` entry points. Dispatch Line-2 goal from `Drive _AI/Prompts/ALL-T3-GOALS.md` scoped to Line-2 focus onto a dedicated `--ws` workstream and isolated T3 worktree. Emit an exact mutation ledger on a tool-call cap.

Pre-Flight & Launch Steps:
1. **Verify repo, GSD & queue:** Run 1 batched PowerShell 5.1 check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, `.planning/{STATE,ROADMAP}.md`, `.planning/workstreams/`, active reqs (live `.planning/REQUIREMENTS.md`, else archived milestone reqs), `gsd-tools.cjs` (`state.validate --strict` checking `valid === true` + `scope === "complete"`, `validate health`, `validate consistency`, `audit-open`, `init manager`), T3 threads (full IDs), `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`).
2. **Isolate workstream & clear queue:** Pre-create target `--ws` stream on `main` if absent (disjoint phase band; stream `config.json` `workflow.use_worktrees: false`; `.planning/active-workstream` gitignored; root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned with `--no-transition` on parallel branches and `workstream.complete` on default branch post-merge; scratch in `.cache/`). Fork 1 isolated T3 worktree pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, and root `.agents/local/` pointer (or clean root checkout for `goal-workstream-split`); keep LocalPC lightweight by offloading heavy builds/sweeps to remote VMs; clear stale `t3_queue`.
3. **Select harness & `modelSelection`:** Pick harness (`opencode` for `goal-auto`, `goal-semi`, `goal-research-exp`; `antigravity`/`opencode` for `goal-ask-first`, `goal-plan`, `goal-workstream-split`, `drift-close`) with verbatim `modelSelection` from `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. **Assemble & dispatch `/goal`:** Load Line-2 template from `Drive _AI/Prompts/ALL-T3-GOALS.md`, fill Line-2 params if parameterized, keep column-0 `/goal ` `< 4,000` chars (`<= 3,600` cap), and launch scoped to its worktree and space-form `--ws` stream. Interrupt and force-send or launch a fresh file-disjoint T3 session on busy/wedged threads instead of stacking `t3_queue`.
5. **Confirm launch:** Verify thread reports `running` with intended harness, verbatim `modelSelection`, pinned workstream env, and clean `t3_queue`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full dispatched T3 thread ID, then report dispatched thread ID, harness, `modelSelection`, template, worktree, `--ws` stream, phase band, GSD health (`valid` + `scope`), cleared `t3_queue`, mutation ledger on cap, and open deferrals/`EXTERNAL` rows.

Done when: pre-flight `AGENTS.md`/`state.validate --strict` (`valid` + `scope`), workstream isolation, and `t3_queue` cleanup pass, T3 `/goal` thread is `running` with explicit `modelSelection`, and launch details are reported under `Verified against:`.
```
