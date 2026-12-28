# dispatch-goal — Dispatch a T3 Code GSD Goal from Web

**When to use:** Launching any of the 9 T3 Code `/goal` prompts (`goal-auto`, `goal-semi`, `goal-ask-first`, `goal-plan`, `goal-research-exp`, `goal-workstream-split`, `goal-e2e-triage`, `goal-fitment-audit`, `drift-close`) or `gsd-local-orchestrator` templates onto a pinned `/gsd-workstreams` worktree from Gemini Web (edit only Line 2).

```text
@gsd-t3-cockpit
Prompt: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | goal-e2e-triage | goal-fitment-audit | drift-close] | Workstream: [WS_OR_PHASE] | Scope: [ONE_LINE_GOAL]

Assume the active locked project; ground in repo `AGENTS.md`, `.agents/local/checklist.md`, and native `@opengsd/gsd-core` workflows. Dispatch the Line-2 `/goal` prompt scoped to Line-2 workstream and scope with zero Web fabrication of `.planning/` plans or verification reports. Emit an exact mutation ledger on any tool-call cap.

Pre-Flight & Launch Steps:
1. **Verify repo, GSD & queue:** Run 1 batched read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, `.planning/{STATE.md,ROADMAP.md,config.json}`, `.planning/workstreams/`, `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate health`, `audit-open`, `init manager`), T3 threads (full untruncated IDs), `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`).
2. **Isolate workstream & clean queue:** Pre-create the Line-2 `--ws` workstream on the default branch if absent (disjoint phase band, `workflow.use_worktrees: false`, `.planning/active-workstream` gitignored, root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned). Fork `1` isolated T3 worktree pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, and root `.agents/local/` pointer (or clean default-branch root checkout for `goal-workstream-split`). Clear stale `t3_queue` items.
3. **Assemble & pre-flight measure `/goal `:** Load the matching template from `Drive _AI/Prompts/ALL-T3-GOALS.md` or `local-skill/gsd-local-orchestrator`, populate Line-2 parameters cleanly, select the matching harness + verbatim `modelSelection` from `.agents/local/models.json` honoring `sessionCaps.maxActiveFrontierSessions: 1` (strictly for live E2E/visual; bulk-tier `max` default), and run an explicit pre-flight length check confirming the final column-0 `/goal ` string is strictly `< 3,600` characters (under the `4,000`-char dispatch ceiling).
4. **Launch & verify live state:** Dispatch the `/goal ` payload; if redirecting a busy or wedged thread, use `interrupt and force-send` or launch a fresh file-disjoint worktree session instead of stacking `t3_queue`. Confirm the thread transitions to `running` with pinned env and clean `t3_queue`. Hold `git push`, merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, payload char count, and full dispatched T3 thread ID, then report harness, `modelSelection`, template ID, worktree, `--ws` stream, GSD health (`valid` + `scope`), `t3_queue` status, and mutation ledger on cap.

Done when: pre-flight checks (`state.validate --strict` `valid === true && scope === "complete"`), `< 3,600`-char payload check, workstream pinning, and `t3_queue` cleanup pass, the T3 `/goal` thread is `running`, and evidence appears under `Verified against:`.
```
