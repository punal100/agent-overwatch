# truth-ro — Strict Read-Only Ground-Truth Inventory

**When to use:** Pure 1-click skeptical read-only ground-truth audit across `operator-words*.md` compliance, live production wiring, unwired gates, stale receipts, native GSD probing config, `EXTERNAL` honesty, and dropped action items while holding all mutations until approved.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and Drive mirror. Keep this turn strictly read-only: hold all repo edits, T3 steers/launches, queue mutations, and Drive writes until approved.

Run 1-2 batched read-only shell commands via `run_command` (`<= 20`-line summaries) auditing live disk reality:
1. Git, receipts & checklist: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md` (`<= 6 KB` freshness), and latest verification receipts (`receipt.headSha === HEAD`).
2. `operator-words*.md` & GSD config: inspect active `docs/reference/requirements/operator-words*.md` shards (multi-part compliance), `.planning/{STATE.md,ROADMAP.md,config.json}` (`deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`, `claude_md_assembly.mode: "link"`), `.planning/workstreams/`, active requirements, YAML `status:` on `VERIFICATION.md`, and `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`).
3. Production wiring & meta-gates: run targeted `git grep` confirming claimed features reach real production entrypoints (zero test-only closure stubs), check whether every meta-gate and tracked `tests/*` suite runs in the primary runner and active CI triggers, and check prior-turn action items for silent drops.
4. Fleet & read-only Drive parity: list active/completed T3 threads (full IDs), `t3_queue`, worktrees, and run read-only `rclone check --one-way --size-only` strictly when `rclone` count is `0`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, full thread IDs, and exit codes, then deliver this 5-section skeptical inventory:
1. **Verified Failures, Regressions, Unwired Gates & Dropped Items (FIRST):** Runtime/wiring defects, unwired meta-gates/runners, stale receipts, hollow passes, and dropped prior-turn action items BEFORE wins.
2. **`operator-words*.md` & `.planning/` Integrity:** Active shard compliance, `state.validate --strict` (`valid === true && scope === "complete"`), probing keys, YAML `status:`, and unaddressed directives.
3. **Fleet, Worktrees & Queues:** Active/completed T3 threads (full IDs), `t3_queue`, retired worktrees/merged branches.
4. **Docs, Tests & Drive Parity:** Green baseline, folder-wide doc freshness, evergreen `docs/research/`, and read-only Drive parity.
5. **Honest `EXTERNAL` Gates & Next Actions:** Open `EXTERNAL` rows (gate, reason, unblock command, owner; `software-complete; release blocked on EXTERNAL rows` strictly when warranted) and next prompt IDs awaiting approval.

Done when: all 5 skeptical read-only ground-truth sections are verified from live repo, `git grep`, GSD health, probing config, and Drive parity with zero mutations under `Verified against:`.
```
