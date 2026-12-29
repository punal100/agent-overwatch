# handoff-dump — Structured Drive Context Dump & Lean Fresh-Chat Pointer

**When to use:** Pure 1-click starter (or ask in plain English to handoff / context dump) to write a secret-scrubbed 5-file dump locally and to Drive `handoffs/`, returning the two-turn fresh-chat handoff (Turn 1 `<= 20`-line pointer + Turn 2 live MCP check).

```text
@LocalPC @T3 Code @supervising-cockpit @syncing-drive-research

Assume the locked project and Google Drive mirror. Execute `references/session-handoff.md` in `supervising-cockpit` and single-flight additive sync in `syncing-drive-research`:

1. Run 1 read-only check for branch, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/{STATE.md,ROADMAP.md,config.json}`, `VERIFICATION.md`, and `state.validate --strict`.
2. Include `.agents/local/checklist.md`, active `operator-words*.md`, global `t3_thread_list` (full IDs), `t3_queue`, and active schedules in the same check.
3. Write the secret-scrubbed 5-file dump under `.cache/handoffs/YYYY-MM-DD-session-NN/` (`00-index-and-resume.md`, `01-git-and-gsd-state.md`, `02-directives-and-gates.md`, `03-active-fleet-and-infra.md`, `04-verify-and-next-actions.md`).
4. Mirror additively via bounded-retry `rclone copy` to `gdrive:Projects/{project}/handoffs/YYYY-MM-DD-session-NN/` with `_COMPLETE.json` copied last, confirming `rclone check --one-way --size-only` (`0` diffs) and post-flight `rclone` count `0`.

Open with `Verified against:` (checked paths, short `HEAD` SHA, local/Drive dump paths, parity exit `0`), then emit ONLY the two-turn format in `references/session-handoff.md`: the `<= 20`-line Turn-1 pointer and Turn-2 live MCP check line.

Done when: all 5 scrubbed dump files + `_COMPLETE.json` mirror to Drive (`0` diffs) and ONLY the two-turn `<= 20`-line pointer + Turn-2 MCP check print under `Verified against:`.
```
