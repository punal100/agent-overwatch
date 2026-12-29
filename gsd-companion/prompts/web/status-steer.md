# status-steer — Interactive Status, Realistic ETAs & Safe Steer

**When to use:** Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to run a gaps-first anti-spin check across repo HEAD, GSD health, global session caps, queues, and workstreams, receive calibrated ETAs, and execute safe reversible steers while holding irreversible actions for approval.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and Drive mirror; ground every check in `AGENTS.md`, `.planning/STATE.md` + `HANDOFF.*.json` + `/gsd-audit-uat` (sole sprint/wave authority), standing `.agents/local/checklist.md` (`<= 16 KB`/shard; zero status overwrites), and native `@opengsd/gsd-core` inside owning `/gsd-workstreams`, honoring any steer note below.

Run 1-2 compound read-only shell commands via `run_command` (`<= 20`-line summaries) to verify live truth:
1. Git, checklist & directives: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), active `docs/reference/requirements/operator-words*.md` shards, and Drive parity when `rclone` count is `0`.
2. GSD, hooks & receipts: `.planning/{STATE.md,ROADMAP.md,config.json}` (`hooks.{workflow_guard,community}`, `workflow.text_mode`, probing keys, `skip_discuss: false`), `.planning/workstreams/`, `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), `receipt.headSha === HEAD`, and `gsd-tools.cjs` (`state.validate --strict` confirming `valid === true && scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`).
3. Global fleet, schedules & continuity: active/completed T3 threads across ALL repos via `t3_thread_list` (full IDs, global `sessionCaps.maxActiveFrontierSessions: 1`, `750`-item rotation trigger), active schedules (`>= 20m` reactive watchdogs), `t3_queue`, worktree idle state, `.agents/local/models.json`, and prior-turn action items.

Anti-Spin, Steering & Zero-Fabrication Rules:
- Counter wrong premises, stale counts, optimistic timelines, or premature pass claims immediately; calibrate ETAs as `open_gates x measured_cycle_time`; run native GSD reviews exclusively (`/gsd-verify-work`, `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix`).
- Execute safe reversible steers only: verify target worktree idle/settled and check `t3_queue` (`interrupt and force-send` or fresh disjoint worktree on wedged threads); provider-health preflight + `60s` backoff before bulk fan-out; require Step-1 native GSD loading + local skill load in plain column-0 `/goal ` (`<= 3,500` chars, `< 4,000` ceiling) with verbatim `modelSelection` enforcing global `sessionCaps.maxActiveFrontierSessions: 1` (live E2E/visual only; bulk-tier `max` default). Route `.planning/` edits to local native GSD commands (zero Web fabrication).
- Enforce technical Conventional Commits omitting model names, session/harness IDs, private metadata, and AI `Co-Authored-By:` trailers. Log new directives verbatim in active `operator-words*.md` shards (`< 14 KB`; manual archive only) with same-turn commit + bounded-retry Drive sync. Hold `git push`, merges, tags, deletes, paid spend; emit mutation ledger on cap.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full T3 IDs. Lead strictly with **Gaps First**: verified failures, unwired gates, stale receipts, dropped prior-turn items, `t3_queue` wedges, and `EXTERNAL` rows BEFORE wins, then calibrated ETAs and safe steers vs holds (`approve-exec` or `thread-cleanup`).

Done when: gaps-first truth check, continuity, GSD health (`valid === true && scope === "complete"`), global session cap & `t3_queue`, calibrated ETAs, and safe steers/holds appear under `Verified against:`.
```
