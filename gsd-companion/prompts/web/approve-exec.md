# approve-exec — Approve & Execute Agreed Plan Through GSD

**When to use:** Approving and executing the plan agreed in the immediately preceding turn strictly through native `@opengsd/gsd-core` 3-tier commands inside owning `/gsd-workstreams` with zero Web plan fabrication (edit only Line 2 `Note (optional):`).

```text
@gsd-t3-cockpit @drive-research-sync
Note (optional): [SCOPE_OR_LEAVE_BLANK]

Assume the active locked project and Drive mirror. Execute every item in the agreed plan from the immediately preceding turn plus the Line-2 note strictly via repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, and native `@opengsd/gsd-core` commands inside owning `/gsd-workstreams`. Verify zero action items from the prior turn are dropped silently.

Execution Steps:
1. **Ground, check continuity & sync directives:** Run 1 batched read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, `.planning/{STATE.md,config.json}`, `.planning/workstreams/`, `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`). Record any substantive new directive verbatim in active `docs/reference/requirements/operator-words*.md` shards (`< 14 KB`; manual archive only) and batch commit + bounded-retry single-flight Drive mirror + `rclone check --one-way --size-only` in the same turn.
2. **Dispatch via Native 3-Tier GSD Commands (Zero Web Fabrication):** Dispatch all spec, discussion, planning, and verification work into local sessions rather than writing `.planning/` plan or verification artifacts from Web:
   - Tier 1 (`> 5` files / cross-layer / ambiguous): `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` (`gsd-plan-checker` green) -> `/gsd-execute-phase` -> `/gsd-verify-work`.
   - Tier 2 (`2-5` files / scoped choices): `/gsd-quick --discuss` (or `--full`).
   - Tier 3 (`1-2` files / trivial): `/gsd-fast`; unclear bugs -> `/gsd-debug --diagnose`.
   Pin isolated T3 worktrees with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, root `.agents/local/` pointer, and verbatim `modelSelection`, enforcing `sessionCaps.maxActiveFrontierSessions: 1` (strictly for live E2E/visual; bulk-tier `max` default for implementation, debugging, and docs). Pre-flight measure every dispatched `/goal ` payload to confirm `< 3,600` chars (strictly under the `4,000`-char ceiling). Check `t3_queue` first; use `interrupt and force-send` or spawn a fresh file-disjoint worktree session on busy/wedged threads instead of stacking queued steers.
3. **Verify & enforce boundaries:** Require `state.validate --strict` (`valid === true && scope === "complete"`), valid YAML `status:` on `VERIFICATION.md`, falsifiable `fails_when` (`check verify-failure-directions`), and honest `EXTERNAL` rows. Emit an exact mutation ledger on any tool-call cap; hold `git push`, default-branch merges, tags, deletes, and paid spend unless explicitly authorized on Line 2.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, full T3 IDs, and Drive exit codes, then report every agreed-plan item mapped to its dispatched GSD tier/thread (confirming zero drops), verification verdicts (`valid` + `scope`, `fails_when`, `EXTERNAL`), and mutation ledger/holds.

Done when: every agreed-plan item and Line-2 note dispatches via native 3-tier `@opengsd/gsd-core` commands (`< 3,600`-char `/goal ` payloads, zero Web fabrication), directives sync to Drive, zero prior-turn items drop, and evidence appears under `Verified against:`.
```
