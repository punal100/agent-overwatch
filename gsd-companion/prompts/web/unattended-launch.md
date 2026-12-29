# unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch

**When to use:** Running a pre-autonomous Gate-First sweep, hooks/MCP + provider-health preflight, and launching parallel workstream-isolated T3 Code sessions for an unattended window with global cross-project session caps, calibrated ETAs, and reactive watchdogs (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Window: [HOURS_OR_SCOPE] | Workstreams: [WS_LIST_OR_ALL]

Assume the active locked project and Drive mirror; ground in `AGENTS.md`, `.planning/STATE.md` (sole sprint/wave authority), and standing `.agents/local/checklist.md` (`<= 16 KB`/shard; zero status overwrites). Run a pre-autonomous Gate-First sweep for Line-2 window and workstreams, then stage or dispatch per authorization. Emit a mutation ledger on cap.

Pre-Autonomous Sweep & Guardrail Steps:
1. **Baseline, global fleet & idle-worktree hygiene:** Run 1 compound RO check (`run_command`): clean root `git status --short`, branch, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`, `<= 16 KB`/shard), global `t3_thread_list` across ALL repos (full IDs, `750`-item headroom), active schedules, `t3_queue`. Drain stale `t3_queue`, disable/retarget schedules BEFORE settling retired threads, confirm target worktrees idle/settled, and prune merged retired worktrees.
2. **Hooks, MCPs, Gate-First & config:** Confirm `@opengsd/gsd-core >= 1.26.0`, `.planning/config.json` enables `hooks.{workflow_guard,community}`, `workflow.{text_mode,ai_integration_phase,windows_enforce,compact_content,deep_verify,deep_verify_all_phases,live_dom_uat,ui_interaction_capture}`, `skip_discuss: false`, `claude_md_assembly.mode: "link"`, and DevTools + automation MCPs (`tier: "full"`, `onError: "skip"`, `could_not_look` = `NOT RUN`) + `CHROME_BIN` ready. Run `state.validate --strict` (`valid === true && scope === "complete"`), `validate consistency`/`health`, `audit-open`, `init manager`; prioritize blocking gates (Gate-First) and verify `job.headSha === HEAD` (Fresh-HEAD).
3. **Isolation, global session caps & clean commits:** Confirm `/gsd-workstreams` on default branch (disjoint bands, gitignored `.planning/active-workstream`, `1` worktree/`1` writer per stream, `1` on root, ephemeral ports, pinned `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws`, root checklist pointer, verbatim `modelSelection`). Enforce GLOBAL `sessionCaps.maxActiveFrontierSessions: 1` (live E2E/visual only; bulk-tier `max` default for impl/debug/docs). Run provider-health preflight + `60s` backoff before bulk fan-out. Embed Step-1 native GSD loading (`/gsd-autonomous` / `/gsd-progress --next`), `verification.status === "passed"` + `--gaps`/`--gaps-only`, continuous merge (`0 P0 / 0 P1`), max-2 visual cap, and technical Conventional Commits omitting model names, session/harness IDs, private metadata, & AI `Co-Authored-By:` trailers in plain column-0 `/goal ` (`<= 3,500` chars).
4. **Calibrated ETA, reactive watchdogs & launch:** Compute ETA via `open_gates x measured_cycle_time`. Dispatch/stage confirming `running`; use reactive wakeups (`>= 20m` bounded watchdogs, `< 3,500` chars pointing to disk, auto-expiring at window end). Hold `git push`, merges, tags, deletes, paid spend.

Open your reply with `Verified against:` listing paths, commands, HEAD SHA, global frontier count, and full thread IDs, then report Gate-First/hooks/MCP status, ETA, fleet table, ledger, and return step (`debrief`).

Done when: Gate-First + Fresh-HEAD + hooks/MCP + `state.validate --strict` (`valid === true && scope === "complete"`) + global session cap + provider preflight pass, plain `<= 3,500`-char `/goal ` threads stage/run, and ETA + `debrief` appear under `Verified against:`.
```
