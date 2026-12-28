# fleet-rotate — Rebalance T3 Fleet & Rotate Aging Threads

**When to use:** Pure 1-click fleet rotation and rebalance across active T3 Code threads to rotate sessions before context ceilings (`< 900` items), broadcast replacement thread IDs before settling (`0` zombie wakeups), clear stale `t3_queue` items, prune retired worktrees and merged branches, and refresh `<= 6 KB` `.agents/local/checklist.md`.

```text
@gsd-t3-cockpit

Assume the active locked project; ground in repo `AGENTS.md` and gitignored `.agents/local/checklist.md` (`<= 6 KB`). Audit active and completed T3 Code threads, workstreams, queues, and worktrees. Emit an exact mutation ledger on any tool-call cap.

Fleet Audit, Zero-Zombie Rotation & Hygiene Steps:
1. **Inspect fleet, GSD health & checklist:** Run 1 batched read-only check (`run_command`): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `AGENTS.md`, `.agents/local/checklist.md` size and commit age, `.agents/local/models.json` (fallback `~/.agents/models.json`), all T3 threads by full untruncated ID (`itemCount`, status, tier, workstream, `t3_queue`), `state.validate --strict` (`valid === true && scope === "complete"`), YAML `status:` on `VERIFICATION.md`, and `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides` edits.
2. **Rotate aging or wedged threads (`< 900` items):** Proactively rotate sessions approaching context ceiling (`< 900` items) or showing `SESSION_COMPACTED`. Spawn each successor FIRST with verbatim `modelSelection`, pinned `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` + root `.agents/local/` pointer, and a `< 3,500`-char rotated `/goal ` prompt (strictly under the `4,000`-char ceiling, pointing to `.planning/STATE.md` + `git log --oneline -15`). Confirm successor status is `running`.
3. **Broadcast replacement IDs BEFORE settling (zero zombie wakeups):** Post or update active peer threads and `.agents/local/checklist.md` with the new full replacement thread ID BEFORE settling the predecessor so zero peer callbacks wake retired threads (`0` zombie wakeups).
4. **Unstick queues, settle & prune:** Check `t3_queue` before steering; use `interrupt and force-send` or spawn a fresh file-disjoint worktree session on wedged threads instead of stacking `t3_queue`. Drain stale `t3_queue`, soft-settle/archive verified completed or rotated AI threads by full ID (preserving operator-owned threads), prune cleanly merged retired worktrees and merged local branches, and refresh `.agents/local/checklist.md` strictly `<= 6 KB`.
5. **Hysteresis & boundaries:** Apply Provider-Blip Hysteresis (`orchestrator_capabilities` + `1` clean retry before failing bulk lanes over to high-reasoning); hold `git push`, default-branch merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing short HEAD SHA, full thread IDs, checklist byte size, and UTC time, then report the T3 thread rotation table, peer-broadcast confirmation, queue/worktree/branch cleanup, GSD health (`valid` + `scope`), and mutation ledger on cap.

Done when: aging threads (`< 900` items) rotate cleanly with `< 3,500`-char successors confirmed `running`, replacement IDs broadcast BEFORE settling (`0` zombie wakeups), `t3_queue` and retired worktrees/merged branches are pruned, `<= 6 KB` checklist is refreshed, and state appears under `Verified against:`.
```
