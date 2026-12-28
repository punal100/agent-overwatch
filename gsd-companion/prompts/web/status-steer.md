# status-steer — Interactive Status, Realistic ETAs & Safe Steer

**When to use:** Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to run a gaps-first anti-spin check across repo HEAD, GSD health, queues, and workstreams, receive calibrated ETAs, and execute safe reversible steers while holding irreversible actions for approval.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and Drive mirror; ground every check in repo `AGENTS.md`, gitignored `.agents/local/checklist.md` (`<= 6 KB`), and native `@opengsd/gsd-core` workflows inside owning `/gsd-workstreams`, honoring any steer note below.

Run 1-2 batched read-only shell commands via `run_command` (`<= 20`-line summaries) to verify live ground truth:
1. Git, checklist & directives: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md` freshness, active `docs/reference/requirements/operator-words*.md` shards, and Drive parity when `rclone` count is `0`.
2. GSD & wiring health: `.planning/{STATE.md,ROADMAP.md,config.json}` (probing keys + `skip_discuss: false`), `.planning/workstreams/`, active requirements, YAML `status:` on `VERIFICATION.md`, receipt `headSha === HEAD`, and `gsd-tools.cjs` (`state.validate --strict` confirming `valid === true && scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`).
3. Fleet, queues & prior-turn continuity: active and completed T3 threads (full untruncated IDs), `t3_queue` items, worktree state, `.agents/local/models.json` (fallback `~/.agents/models.json`), and every action item promised in the immediately preceding turn.

Anti-Spin, Steering & Zero-Fabrication Rules:
- Counter inaccurate premises, stale counts, optimistic timelines, or premature pass claims immediately with live evidence; calibrate every ETA as `open_gates x measured_cycle_time`.
- Execute safe reversible steers only: check `t3_queue` first and use `interrupt and force-send` or spawn a fresh file-disjoint worktree session on busy/wedged threads instead of stacking queued steers; keep every dispatched `/goal ` strictly `< 4,000` chars (`<= 3,600` cap) with verbatim `modelSelection` enforcing `sessionCaps.maxActiveFrontierSessions: 1` (strictly for live E2E/visual verification; bulk-tier `max` default for implementation, debugging, and docs); route all `.planning/` spec, discussion, plan, and verification edits to native `@opengsd/gsd-core` commands in local sessions (zero Web fabrication of `.planning/` plans).
- Record any new operator directive verbatim in active `operator-words*.md` shards (`< 14 KB`; manual archive only) and batch commit + single-flight bounded-retry Drive sync in the same turn.
- Hold `git push`, default-branch merges, tags, deletes, and paid spend for approval; emit an exact mutation ledger on a tool-call cap.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full T3 IDs. Lead strictly with **Gaps First**: verified failures, regressions, unwired gates, stale receipts, dropped prior-turn action items, `t3_queue` wedges, and open `EXTERNAL` rows BEFORE wins, followed by calibrated ETAs and safe steers executed vs holds (`approve-exec` or `thread-cleanup` when ready).

Done when: gaps-first anti-spin truth check, prior-turn continuity, GSD health (`valid === true && scope === "complete"`), `t3_queue` status, calibrated ETAs, and safe steers/holds are reported under `Verified against:`.
```
