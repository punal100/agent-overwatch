# unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch

**When to use:** Running a pre-autonomous Gate-First sweep and launching parallel workstream-isolated T3 Code sessions for an unattended window with Fresh-HEAD checks, calibrated ETAs, and bounded critic/merge guardrails (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Window: [HOURS_OR_SCOPE] | Workstreams: [WS_LIST_OR_ALL]

Assume the active locked project and Drive mirror; ground in `AGENTS.md` and `.agents/local/checklist.md` (`<= 6 KB`). Run a pre-autonomous Gate-First sweep for the Line-2 window and workstreams, then present the launch manifest or dispatch per operator authorization. Emit an exact mutation ledger on any tool-call cap.

Pre-Autonomous Sweep & Guardrail Steps:
1. **Clean baseline, checklist & queue hygiene:** Run 1 batched read-only check (`run_command`): clean root `git status --short`, `git branch --show-current`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md` (refresh if `> 6 KB` or `> 10` commits stale), T3 threads (full IDs), and `t3_queue`. Drain stale `t3_queue`, settle completed AI threads, and prune cleanly merged retired worktrees while preserving active worktrees.
2. **Gate-First & `.planning/config.json` readiness:** Inspect `.planning/{STATE.md,ROADMAP.md,config.json}` confirming native probing keys (`deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`) are enabled with `skip_discuss: false` and `claude_md_assembly.mode: "link"`. Run `gsd-tools.cjs` (`state.validate --strict` verifying `valid === true && scope === "complete"`, `validate consistency`/`health`, `audit-open`, `init manager`), confirm YAML `status:` on `VERIFICATION.md`, verify blocking requirement and wiring gates are prioritized ahead of auxiliary runs (Gate-First), and verify `job.headSha === HEAD` (Fresh-HEAD rule).
3. **Workstream isolation, session caps & merge guardrails:** Confirm target `/gsd-workstreams` exist on default branch with disjoint phase bands, gitignored `.planning/active-workstream`, `workflow.use_worktrees: false`, and `1` isolated worktree (`1` writer) per stream pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, root `.agents/local/` pointers, and verbatim `modelSelection` (`.agents/local/models.json` or `~/.agents/models.json`). Enforce `sessionCaps.maxActiveFrontierSessions: 1` (live E2E/visual only; bulk-tier `max` default for impl/debug/docs). Embed continuous merge at `0 P0 / 0 P1` and max-2 visual-critic cap inside dispatched goals (`< 3,600` chars from `Drive _AI/Prompts/ALL-T3-GOALS.md`).
4. **Calibrated ETA & launch:** Compute realistic window throughput using `open_gates x measured_cycle_time`. Dispatch or stage each column-0 `/goal ` thread confirming `running`; if a watchdog is armed, keep its prompt `< 3,500` chars pointing to disk state and auto-expiring at window end. Hold `git push`, default-branch merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, checklist size, and full thread IDs, then report Gate-First status, probing config check, calibrated ETA, fleet table, mutation ledger on cap, and return step (`debrief` first).

Done when: Gate-First + Fresh-HEAD + `state.validate --strict` (`valid === true && scope === "complete"`) + probing keys (`skip_discuss: false`) + `<= 6 KB` checklist checks pass, isolated `< 3,600`-char `/goal ` threads are staged or `running`, and honest ETA + `debrief` return step appear under `Verified against:`.
```
