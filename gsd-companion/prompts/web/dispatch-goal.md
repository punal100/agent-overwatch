# dispatch-goal — Dispatch a T3 Code GSD Goal from Web

**When to use:** Launching any of the 9 T3 Code `/goal` prompts (`goal-auto`, `goal-semi`, `goal-ask-first`, `goal-plan`, `goal-research-exp`, `goal-workstream-split`, `goal-e2e-triage`, `goal-fitment-audit`, `drift-close`) or `local-orchestrator` templates onto an idle, pinned `/gsd-workstreams` worktree from Gemini Web (edit only Line 2).

```text
@gsd-t3-cockpit
Prompt: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | goal-e2e-triage | goal-fitment-audit | drift-close] | Workstream: [WS_OR_PHASE] | Scope: [ONE_LINE_GOAL]

Assume the active locked project; ground in `AGENTS.md`, `.planning/STATE.md`, standing `.agents/local/checklist.md` (`<= 16 KB`/shard), and native `@opengsd/gsd-core`. Dispatch the Line-2 `/goal` prompt scoped to Line-2 workstream and scope with zero Web fabrication of `.planning/` plans or verification docs. Emit an exact mutation ledger on any cap.

Pre-Flight & Launch Steps:
1. **Verify repo, global fleet & idle worktree:** Run 1 compound read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.planning/{STATE.md,ROADMAP.md,config.json}`, `.planning/workstreams/`, `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate health`, `audit-open`, `init manager`), global `t3_thread_list` across ALL active repos (full IDs), `t3_queue`, and `.agents/local/models.json`. Verify target worktree is idle & settled before dispatch (`1` writer/worktree, `1` writer on root, ephemeral ports).
2. **Isolate workstream & clean queue:** Pre-create Line-2 `--ws` workstream on default branch if absent (disjoint phase band, `.planning/active-workstream` gitignored, root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned). Fork `1` isolated worktree pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, and repo-root `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`) pointer (or clean root checkout for `goal-workstream-split`). Drain stale `t3_queue`.
3. **Assemble & validate plain column-0 `/goal `:** Load the template from `Drive _AI/Prompts/ALL-T3-GOALS.md` or `local-orchestrator`, ensuring Step-1 native GSD workflow loading (`skill` tool on OpenCode; `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md` on Antigravity) and explicit local skill activation (`local-orchestrator` / `e2e-human-verifier`). Fill Line-2 parameters, pick verbatim `modelSelection` enforcing global `sessionCaps.maxActiveFrontierSessions: 1` (live E2E/visual only; bulk-tier `max` default), and pre-flight verify plain column-0 `/goal ` (zero link wrap) and length `<= 3,500` chars (`< 4,000` ceiling).
4. **Launch & verify:** Dispatch `/goal `; on busy/wedged threads use `interrupt and force-send` or spawn a fresh disjoint worktree session instead of stacking `t3_queue`. Confirm thread is `running` with pinned env and clean `t3_queue`. Hold `git push`, merges, tags, deletes, and paid spend.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, payload char count, global frontier count, and full T3 ID, then report harness, `modelSelection`, template ID, worktree, `--ws`, GSD health (`valid` + `scope`), `t3_queue`, and mutation ledger.

Done when: pre-flight (`state.validate --strict` `valid === true && scope === "complete"`, idle target worktree, global session cap), plain `<= 3,500`-char `/goal ` check, pinning, and `t3_queue` cleanup pass, thread is `running`, and evidence appears under `Verified against:`.
```
