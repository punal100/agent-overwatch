# approve-execution — Approve & Dispatch Agreed Plan Through GSD

**When to use:** Approving the plan agreed in the immediately preceding turn so execution runs strictly through local `@opengsd/gsd-core` commands and drains authorized software work continuously (edit Line 2 optionally).

```text
@LocalPC @T3 Code @supervising-cockpit
Note (optional): [SCOPE_OR_LEAVE_BLANK]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). The plan agreed in the immediately preceding turn is approved (incorporating Line-2 Note if filled).

Execute cleanly through local `@opengsd/gsd-core` sessions rather than authoring `.planning/` files from Web:
1. Confirm target worktree is idle and settled (`1` writer per worktree, `1` on root, ephemeral ports) and check global `t3_thread_list` so `maxActiveFrontierSessions: 1` holds across all repos.
2. Route to the lightest matching GSD tier (`/gsd-fast`, `/gsd-quick --validate`, or `/gsd-phase` + `--auto`) via concise `/goal ` blocks (`<= 2,400` chars) with Step-1 native loading and verbatim `modelSelection`.
3. Continue draining open automatable software steps across cycles without redundant permission prompts while holding `git push`, tags, publishes, destructive deletes, and paid spend.

Open with `Verified against:` (short `HEAD` SHA, worktree, global frontier count, full thread IDs) and report Automatable Software separately from External / Operator Gates.

Done when: agreed execution dispatches onto an idle worktree through native GSD workflows with live receipts reported under `Verified against:`.
```
