# dispatch-goal — Dispatch a T3 Code GSD Goal from Web

**When to use:** Launching any of the 10 T3 Code `/goal ` prompts (`autonomous-phase`, `guided-phase`, `spec-and-discuss`, `plan-phase`, `run-experiment`, `split-workstreams`, `close-drift`, `probe-and-fix-ui`, `audit-wiring`, `improve-autonomously`) (edit Line 2).

```text
@LocalPC @T3 Code @supervising-cockpit
Goal: [GOAL_SLUG] | Workstream: [NAMED_WORKSTREAM_OR_FLAT] | Scope: [ONE_LINE_GOAL]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`).

Before dispatching Line-2 Goal onto Line-2 Workstream for Line-2 Scope:
1. Run 1 compound read-only check verifying branch, `git status --short`, target worktree idle (`1` writer/worktree, `1` on root), clean `t3_queue`, and global `t3_thread_list` (`maxActiveFrontierSessions: 1`; bulk-tier `max` default).
2. Load `prompts/t3/{slug}.md` (or `Drive _AI/Prompts/ALL-T3-GOALS.md`), fill Line 2 cleanly, verify plain column-0 `/goal ` and `<= 2,400` chars (`< 4,000` limit), and pass verbatim `modelSelection` from `.agents/local/models.json`.
3. Check `workstream list --raw`; keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode, pinning `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, and `--ws` (space-form) only for a real named workstream, and confirm the new thread enters `running`.

Open with `Verified against:` (short `HEAD` SHA, worktree path, payload char count, global frontier count, full thread ID) and report next check condition.

Done when: validated `/goal ` payload (`<= 2,400` chars) is `running` on an idle worktree with full thread ID verified under `Verified against:`.
```
