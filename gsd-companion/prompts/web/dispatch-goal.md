# dispatch-goal — Dispatch a T3 Code GSD Goal from Web

**When to use:** Launching a T3 Code `/goal` thread from Gemini Web (edit only Line 2 `Goal:` and `Focus:`) after verifying live `.planning/` state, clearing `t3_queue`, and reading an explicit `modelSelection` from `.agents/local/models.json` (fallback: global `~/.agents/models.json`).

```text
@gsd-t3-cockpit
Goal: [goal-auto | goal-semi | goal-ask-first | goal-plan | drift-close] | Focus: [SCOPE]

Assume the active locked project and its configured worktrees or GSD workstreams. Dispatch the Line-2 goal template from `Drive _AI/Prompts/ALL-T3-GOALS.md` scoped to the Line-2 focus, isolating concurrent work in a dedicated worktree or `--ws` workstream.

Pre-Flight Verification & Launch Steps:
1. **Verify live repo, GSD state & queue:** Run one batched Windows PowerShell 5.1 check via `run_command` to inspect `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), `gsd-tools.cjs` `validate health`, `validate consistency`, `audit-open`, `init manager`, active T3 Code threads, `t3_queue` contents, and gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`).
2. **Clear stale queue items:** Inspect `t3_queue` before launching and clear any completed or stale queued entries so the new run starts with a clean queue.
3. **Select harness & explicit `modelSelection`:** Choose the harness matching the template (`opencode` for heavy autonomous execution in `goal-auto` or `goal-semi`; `antigravity` or `opencode` for `goal-ask-first`, `goal-plan`, or `drift-close`) and read an exact `modelSelection` string verbatim from `.agents/local/models.json` (falling back to global `~/.agents/models.json`).
4. **Assemble & dispatch the T3 `/goal` thread:** Load the Line-2 template from `Drive _AI/Prompts/ALL-T3-GOALS.md`, populate its Line-2 target and gate or workstream line when launching `goal-ask-first` or `goal-plan`, keep Line 1 at column 0 starting with `/goal `, keep the dispatched T3 `/goal` message strictly under `4,000` characters, and launch the T3 Code thread scoped strictly to its assigned worktree or workstream. When redirecting a busy or wedged T3 thread, interrupt and force-send or launch a fresh file-disjoint T3 session instead of stacking passive queued steers in `t3_queue`.
5. **Confirm launch health:** Verify the new thread started cleanly with the intended harness, `modelSelection`, and clean `t3_queue`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and dispatched T3 thread ID, then report:
- Dispatched T3 thread ID, harness, exact `modelSelection`, template ID, and worktree or workstream.
- Active milestone, current phase, and verified pre-flight GSD health status.
- Any stale `t3_queue` entries cleared plus open blockers, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.

Done when: pre-flight `.planning/STATE.md`, `git log --oneline -15`, and `t3_queue` cleanup pass, the T3 `/goal` thread is live with an explicit `modelSelection`, and launch details are reported under `Verified against:`.
```
