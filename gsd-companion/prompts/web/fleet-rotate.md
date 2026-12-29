# fleet-rotate — Rebalance T3 Fleet & Rotate Aging Threads

**When to use:** Pure 1-click fleet rotation and rebalance across active T3 Code threads to rotate at `750` items (`< 900` cap), disable/retarget schedules BEFORE settling, broadcast replacement IDs (`0` zombie wakeups), clear stale `t3_queue`, prune retired worktrees/merged branches, and verify global cross-project session caps.

```text
@gsd-t3-cockpit

Assume the active locked project; ground in `AGENTS.md`, `.planning/STATE.md` (sole sprint/wave authority), and standing `.agents/local/checklist.md` (`<= 16 KB`/shard; zero status overwrites). Audit active and completed T3 Code threads across ALL repos, workstreams, schedules, queues, and worktrees. Emit an exact mutation ledger on any cap.

Fleet Audit, Zero-Zombie Rotation & Hygiene Steps:
1. **Inspect global fleet, schedules & GSD health:** Run 1 compound read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `AGENTS.md`, standing `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`, `<= 16 KB`/shard), `.agents/local/models.json`, global `t3_thread_list` across ALL active repos by full ID (`itemCount`, status, tier, workstream, active schedules, `t3_queue`, global `sessionCaps.maxActiveFrontierSessions: 1`), `state.validate --strict` (`valid === true && scope === "complete"`), `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), and `npx @opengsd/gsd-core@latest --opencode --global` parity after `model_overrides`.
2. **Rotate aging/wedged threads at `750` items (`< 900` cap):** Proactively rotate sessions reaching `750` items (`< 900` cap) or `SESSION_COMPACTED`. Run provider-health preflight + `60s` backoff before bulk fan-out; confirm target worktree idle/settled (`1` writer/worktree, `1` writer on root, ephemeral ports). Spawn each successor FIRST with verbatim `modelSelection`, pinned `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` + repo-root checklist pointer, and plain column-0 `<= 3,500`-char `/goal ` (`< 4,000` ceiling, Step-1 native GSD workflow load, pointing to `.planning/STATE.md` + `git log --oneline -15`). Confirm successor is `running`.
3. **Disable/retarget schedules & broadcast replacement IDs BEFORE settling:** Update/disable every active schedule targeting a retiring thread (`>= 20m` reactive watchdogs only) AND broadcast the full replacement thread ID to active peers BEFORE settling so zero callbacks wake retired threads (`0` zombie wakeups).
4. **Unstick queues, settle & prune:** Check `t3_queue` (`interrupt and force-send` or fresh disjoint worktree session on wedged threads); drain stale `t3_queue`; soft-settle/archive verified AI threads by full ID (preserving operator threads); prune cleanly merged retired worktrees and merged local branches without overwriting permanent `<= 16 KB` `.agents/local/checklist.md`.
5. **Hysteresis & boundaries:** Apply Provider-Blip Hysteresis (`orchestrator_capabilities` + `1` clean retry before bulk failover); hold `git push`, merges, tags, deletes, and paid spend.

Open your reply with `Verified against:` listing short HEAD SHA, full thread IDs, global frontier count, and UTC time, then report rotation table, schedule teardown & peer-broadcast proof, queue/worktree cleanup, GSD health (`valid` + `scope`), and mutation ledger.

Done when: aging threads (`750` trigger / `< 900` cap) rotate with plain `<= 3,500`-char successors `running`, schedules disable/retarget and replacement IDs broadcast BEFORE settling (`0` zombies), queues/worktrees prune, and state appears under `Verified against:`.
```
