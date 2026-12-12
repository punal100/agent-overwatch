# Scheduled Supervision Wakeup Workflow

Use this prompt inside a scheduled Web AI supervision task while an unattended local coding session runs:

- **Gemini Web (default):** Use a **recurring 1-hour (minimum interval), never-expiring schedule**. Gemini Web does not allow self-chaining schedulers from inside a scheduled run—it only offers either a single one-time schedule or a never-expiring recurring schedule with a 1-hour minimum. Leave it active for the milestone and pause/disable it cleanly once done or blocked.
- **Other Web AI hosts / external cron runners:** Use the shortest reliable recurring or self-chained interval supported by your platform (e.g., 5–15 minutes) and stop chaining once the milestone finishes or hits a blocker.

```text
Objective: Supervise my active coding session on `<REPO_PATH>` via @pc-dev-workspace and @<opencode-agent|antigravity-agent>.

Budget rules: use 0 Remote MCP calls while planning or drafting; use exactly 1 call for this wakeup. Confirm the ultra-minimal 3-tool profile (run_command, read_image, write_file) from the declared custom_mcp__* tools - never run a standalone get_system_info probe, and never poll or re-check a dispatched job immediately or back-to-back. Keep this bridge minimal: orientation, batched read-only telemetry, session dispatch/steering/rotation, quick `1-2` image spot-checks, and human-blocker triage only. Offload all deep codebase reading, multi-file edits, builds, test loops, planning, external research verification, auditing, cross-checking, and Drive live `code/` sync execution to the local coding harness.

Steps:
1. Run ONE batched read-only `run_command` for the entire wakeup (or read the tracked background job's log path inside that same command when a launch was already promoted - never both and never back-to-back polls):
   - System drive free GiB (`>= 25.0 GiB` floor) and project data-drive headroom folded into this same command
   - `git status -sb`, `git log -n 5 --oneline`, `git diff --stat`, `node scripts/agent/audit-guard.mjs --strict-diff`, and `docs/progress/GOAL.md` / `TODO.md` `HEAD` staleness vs. `git rev-parse --short HEAD`
   - `node scripts/agent/inbox-watchdog.mjs --check` (`_staging/`, settling packets, `watcher.alive`, and `staleReady.watcherMissing`) & `_handoff/HANDOFF.md` state
   - Drive Freshness Gate: compare Drive `INDEX`, the live `code/` copy, and the newest `results/` bundle against local `HEAD`, then dispatch the local harness freshness/sync job (`rclone listremotes` read-only; `rclone sync` for `code/` and `rclone copy` for `results/`/`data/`/`snapshots/` are the primary transports; `gws` CLI fallback only when `rclone` or the remote is unavailable) before dispatch or rotation; the Web AI never executes the sync itself
   - Operator-words commit freshness: `git log -1 --format=%s -- docs/reference/requirements/operator-words.md` must reflect the latest human directive (initial prompt AND substantive in-between follow-ups, corrections, `/btw` notes, and refinements recorded verbatim via `node scripts/agent/record-prompt.mjs`); older completed/superseded entries must be archived verbatim under `operator-words-archive/` rather than trimmed when nearing the 15 KB cap
   - Active harness session status, subagent delegation count, context token usage (`input + cache_read`), compaction count, coupled benchmark metrics (flagging 2-round flatlines, guardrail regressions, or low CPU/GPU utilization on long sweeps), and latest task/reply output
2. Apply the 5-Scenario Recovery & Rotation Rules:
   - When work must be dispatched, call `run_command` once with a repo-local `.cache/` scratch packet path; the bridge auto-promotes the long harness launch into a tracked background job, then return the `job_id` plus its log path and stop there. Never re-check or poll that job immediately or in consecutive turns; collect its output on the next scheduled wakeup. Trust clean `exit_code: 0` output without redundant re-verification.
   - Dispatch local harness/read-only verifier cross-check of new commits, coupled metrics, test logs, and visual outputs against `docs/reference/requirements/`—explicitly checking for guard-gaming (renamed magic-number constants or heuristic-only unit tests); the Web AI reviews the returned `<= 15`-bullet evidence and spot-checks `1-2` images with `read_image`.
   - If thrashing, flatlining across 2 rounds, brute-forcing locally, drifting from `/goal` or packet rules, or stopped with `watcher.alive: false` while `staleReady.count > 0`, execute the matching playbook in `orchestrator/workflows/recovery-playbooks.md`.
   - If the focused goal completed, wall-clock age reached 1.5-3h, or active context reached ~200K tokens, trigger clean `_handoff/HANDOFF.md` session rotation (direct CLI for OpenCode; in-session `conversations` self-rotation packet for Antigravity).
3. Continue on the active supervision cadence while milestone work remains (on Gemini Web, leave the recurring 1-hour never-expiring schedule running; on platforms supporting self-chaining, schedule at most ONE next wakeup). Once all gates pass or a human sign-off blocker is reached, pause/disable the recurring schedule (or stop chaining) and surface the blocker in the wakeup reply itself - the ultra-minimal 3-tool profile has no separate notification tool, so escalate only when a real decision is required.
```
