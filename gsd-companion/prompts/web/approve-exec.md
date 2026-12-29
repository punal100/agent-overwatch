# approve-exec — Approve & Execute Agreed Plan Through GSD

**When to use:** Approving and executing the plan agreed in the immediately preceding turn strictly through Step-1 native `@opengsd/gsd-core` 3-tier commands inside owning `/gsd-workstreams` with zero Web plan fabrication (edit only Line 2 `Note (optional):`).

```text
@gsd-t3-cockpit @drive-research-sync
Note (optional): [SCOPE_OR_LEAVE_BLANK]

Assume the active locked project and Drive mirror. Execute every agreed-plan item from the preceding turn plus the Line-2 note strictly via repo `AGENTS.md`, `.planning/STATE.md` (sole sprint/wave authority), standing `.agents/local/checklist.md` (`<= 16 KB`/shard; zero status overwrites), and native `@opengsd/gsd-core` inside owning `/gsd-workstreams`. Confirm zero prior-turn items drop.

Execution Steps:
1. **Ground, check fleet & sync directives:** Run 1 compound read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), `.planning/{STATE.md,config.json}`, `.planning/workstreams/`, global `t3_thread_list` across ALL repos, `t3_queue`, and `.agents/local/models.json`. Log new directives verbatim in active `docs/reference/requirements/operator-words*.md` (`< 14 KB`; manual archive) and batch commit + Drive sync + `rclone check --one-way --size-only` same turn.
2. **Dispatch via Step-1 Native 3-Tier GSD (Zero Web Fabrication):** Require Step-1 native workflow load (`skill` on OpenCode; `read_file` `~/.gemini/config/skills/gsd-{name}/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/{name}.md` or MCP `gsd://workflows/{name}.md` on Antigravity) + `local-orchestrator` / `e2e-human-verifier` rather than writing `.planning/` docs from Web:
   - Tier 1 (`> 5` files): run `/gsd-spec-phase N` beforehand if needed, then `/gsd-autonomous --only N --text` or `/gsd-progress --next --auto` (invoke `/gsd-verify-work` explicitly for interactive UAT).
   - Tier 2 (`2-5` files): `/gsd-quick --discuss --validate` (or `--full`) & `/gsd-quick-batch --validate`.
   - Tier 3 (`1-2` files): `/gsd-fast`; unclear bugs -> `/gsd-debug --diagnose`; reviews -> `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix`.
   Confirm worktree idle/settled (`1` writer/worktree, `1` on root, ephemeral ports); pin `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, `--ws`, checklist pointer, and verbatim `modelSelection` honoring global `sessionCaps.maxActiveFrontierSessions: 1` (live E2E/visual only; bulk `max` default). Validate plain column-0 `/goal ` `<= 3,500` chars (`< 4,000` cap, zero link wrap). Check `t3_queue` (`interrupt and force-send` or fresh disjoint session).
3. **Verify receipts & boundaries:** Require `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `gaps_found -> /gsd-plan-phase N --gaps -> /gsd-execute-phase N --gaps-only -> /gsd-audit-fix`, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, and `EXTERNAL` rows. Emit mutation ledger on cap; hold `git push`, merges, tags, deletes, paid spend unless authorized on Line 2.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, full T3 IDs, and Drive exit codes, then map every agreed item to its GSD tier/thread, verdicts, and mutation ledger/holds.

Done when: every agreed item dispatches via Step-1 native 3-tier GSD (`<= 3,500`-char plain `/goal `, zero Web fabrication), directives sync to Drive, zero prior-turn items drop, and evidence appears under `Verified against:`.
```
