# truth-ro — Strict Read-Only Ground-Truth Inventory

**When to use:** Pure 1-click skeptical read-only ground-truth audit across `operator-words*.md` compliance, live production wiring, hooks/MCP readiness, verification receipts, unwired gates, `EXTERNAL` honesty, and dropped action items while holding all mutations until approved.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and Drive mirror. Keep this turn strictly read-only: hold all repo edits, T3 steers/launches, queue mutations, and Drive writes until approved.

Run 1-2 compound read-only shell commands via `run_command` (`<= 20`-line summaries) auditing live reality:
1. Git, receipts & standing checklist: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, standing `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`, `<= 16 KB`/shard; `.planning/STATE.md` + `HANDOFF.*.json` + `/gsd-audit-uat` own live state), and verification receipts (`receipt.headSha === HEAD`).
2. `operator-words*.md`, GSD hooks & browser MCPs: active `docs/reference/requirements/operator-words*.md` shards, `gsd-tools runtime-identity` (`@opengsd/gsd-core >= 1.26.0`), `.planning/{STATE.md,ROADMAP.md,config.json}` (`hooks.workflow_guard`, `hooks.community`, `workflow.text_mode`, `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`, `claude_md_assembly.mode: "link"`), browser MCP readiness (`could_not_look` = `NOT RUN`), `.planning/workstreams/`, `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), and `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`).
3. Wiring, breadth & meta-gates: targeted `git grep` confirming live prod wiring (zero closure stubs), per-file runner/CI wiring for tracked `tests/*` and meta-gates (reporting `executed_specs / total_specs` & zero silent `t.skip`/`.skip`), and prior-turn action-item continuity.
4. Global fleet & Drive parity: active/completed T3 threads across ALL repos via `t3_thread_list` (full IDs, global `sessionCaps.maxActiveFrontierSessions: 1`, `750`-item headroom), active schedules, `t3_queue`, worktrees, and read-only `rclone check --one-way --size-only` + case-collision check when `rclone` count is `0`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, full thread IDs, and exit codes, then deliver this 5-section skeptical inventory:
1. **Verified Failures, Unwired Gates & Dropped Items (FIRST):** Wiring defects, missing hooks/browser MCPs (`NOT RUN`), unwired runners/meta-gates, stale receipts, hollow passes, and dropped prior-turn items BEFORE wins.
2. **`operator-words*.md` & `.planning/` Integrity:** Active shard compliance, `state.validate --strict` (`valid === true && scope === "complete"`), `verification.status === "passed"` + `covered_digest`, hooks/probing keys, unaddressed directives.
3. **Global Fleet, Worktrees & Queues:** Active/completed T3 threads (full IDs), global session cap compliance, `t3_queue`, schedules, retired worktrees/merged branches.
4. **Docs, Tests & Drive Parity:** Green baseline, Full-Suite Breadth, folder-wide doc freshness, evergreen `docs/research/`, and read-only Drive parity + case-collision check.
5. **Honest `EXTERNAL` Gates & Next Actions:** Open `EXTERNAL` rows (gate, reason, unblock command, owner; `software-complete; release blocked on EXTERNAL rows` strictly when warranted) and next prompt IDs awaiting approval.

Done when: all 5 skeptical read-only sections verify from live repo, `git grep`, GSD health/hooks, global fleet, and Drive parity with zero mutations under `Verified against:`.
```
