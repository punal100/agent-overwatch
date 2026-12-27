# approve-exec — Approve & Execute Agreed Plan Through GSD

**When to use:** Approving and executing the plan agreed in the immediately preceding turn strictly per repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, and formal `@opengsd/gsd-core` workflows inside owning `/gsd-workstreams` (edit only Line 2 `Note:` to add an instruction, or leave as `none`).

```text
@gsd-t3-cockpit @drive-research-sync
Note: [OPTIONAL_ADDITION_OR_NONE]

Assume the active locked project and Drive mirror. Execute the agreed plan from the immediately preceding turn plus Line-2 note strictly via repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, `.planning/STATE.md`, and formal `@opengsd/gsd-core` commands inside owning `/gsd-workstreams`, covering every named sub-item with zero silent drops.

Execution Steps:
1. **Ground & capture directives:** Run 1 batched PowerShell 5.1 check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, `.planning/STATE.md`, `.planning/workstreams/`, `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`). Record any substantive new directive verbatim in active `docs/reference/requirements/operator-words*.md` (rolling around `14 KB`; archiving solely on explicit command) and batch explicit-path commit + single-flight `rclone copy` (excluding `/decisions/**`, `/releases/**` on doc syncs plus `.env*`, `*.key`, `*.pem`, `node_modules/**`, `.cache/**`) + `rclone check --one-way --size-only` into 1 compound PowerShell 5.1 command same turn.
2. **Execute via `@opengsd/gsd-core` & `/gsd-workstreams`:** Route bounded `<= 2`-file trivial fixes via `/gsd-fast` or `/gsd-quick`. Route multi-file/phase work via isolated T3 worktrees pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, root `.agents/local/` pointer, and verbatim `modelSelection`, dispatching column-0 `/goal ` `< 4,000` chars (`<= 3,600` cap) from `Drive _AI/Prompts/ALL-T3-GOALS.md`. Keep root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned (`workflow.use_worktrees: false`; `--no-transition` on parallel branches; `workstream.complete` on default branch post-merge) and scratch in `.cache/`. Keep LocalPC lightweight by offloading heavy builds, sweeps, and Playwright suites to remote VMs (checking live `nvidia-smi` PIDs + `/tmp/*gpu*.lock`; failing over to an idle VM if primary is offline). Interrupt and force-send or launch a fresh file-disjoint worktree session on busy/wedged threads instead of stacking `t3_queue`, and settle completed/rotated AI threads promptly by full untruncated ID.
3. **Verify & enforce boundaries:** Confirm `state.validate --strict` (`valid === true` + `scope === "complete"`), `VERIFICATION.md` YAML `status:` (`passed`, `gaps_found`, `human_needed`; `stale`/`human_needed` -> `/gsd-verify-work`, `missing` -> `/gsd-execute-phase`), `fails_when` (`check verify-failure-directions`), and honest `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows`). Emit an exact mutation ledger on a tool-call cap; hold `git push`, default-branch merges, tags, deletes, and paid spend unless authorized on Line 2.

Open your reply with `Verified against:` listing paths, commands, short HEAD SHA, full T3 IDs, and rclone exit codes, then report executed items, threads, verification verdicts (`valid` + `scope`, `status:`, `fails_when`, `EXTERNAL`), and ledger/holds.

Done when: every agreed-plan item and Line-2 note executes via `AGENTS.md`, `.agents/local/checklist.md`, and formal `@opengsd/gsd-core` commands in owning `/gsd-workstreams`, directives sync to Drive same turn, gates pass honestly, and evidence is reported under `Verified against:`.
```
