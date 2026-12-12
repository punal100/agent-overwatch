# Scheduled Supervision Wakeup Workflow

Use this prompt inside a scheduled Web AI supervision task while an unattended local coding session runs:

- **Gemini Web (default):** Use a **recurring 1-hour (minimum interval), never-expiring schedule**. Gemini Web does not allow self-chaining schedulers from inside a scheduled run—it only offers either a single one-time schedule or a never-expiring recurring schedule with a 1-hour minimum. Leave it active for the milestone and pause/disable it cleanly once done or blocked.
- **Other Web AI hosts / external cron runners:** Use the shortest reliable recurring or self-chained interval supported by your platform (e.g., 5–15 minutes) and stop chaining once the milestone finishes or hits a blocker.

```text
Objective: Supervise my active coding session on `<REPO_PATH>` via @pc-dev-workspace and @<opencode-agent|antigravity-agent>.

Steps:
1. Verify my PC is reachable via Remote MCP (`get_system_info`). Keep this bridge minimal: orientation, read-only telemetry, session dispatch/steering/rotation, quick `1-2` image spot-checks, and human-blocker triage only. Offload all deep codebase reading, multi-file edits, builds, test loops, planning, external research verification, auditing, cross-checking, and Drive live `code/` sync execution to the local coding harness.
2. Run ONE consolidated read-only health & session check:
   - System & data drive free GiB (system drive `>= 25.0 GiB` floor)
   - `git status -sb`, `git log -n 5 --oneline`, `git diff --stat`, `node scripts/agent/audit-guard.mjs --strict-diff`, and `docs/progress/GOAL.md` / `TODO.md` `HEAD` staleness vs. `git rev-parse --short HEAD`
   - `node scripts/agent/inbox-watchdog.mjs --check` (`_staging/`, settling packets, `watcher.alive`, and `staleReady.watcherMissing`) & `_handoff/HANDOFF.md` state
   - Drive Freshness Gate: compare Drive `INDEX`, the live `code/` copy, and the newest `results/` bundle against local `HEAD`, then dispatch the local harness freshness/sync job (`rclone listremotes` read-only; `rclone sync` for `code/` and `rclone copy` for `results/`/`data/`/`snapshots/` are the primary transports; `gws` CLI fallback only when `rclone` or the remote is unavailable) before dispatch or rotation; the Web AI never executes the sync itself
   - Operator-words commit freshness: `git log -1 --format=%s -- docs/reference/requirements/operator-words.md` must match the latest human directive (recorded verbatim via `node scripts/agent/record-prompt.mjs`)
   - Active harness session status, subagent delegation count, context token usage (`input + cache_read`), compaction count, coupled benchmark metrics (flagging 2-round flatlines, guardrail regressions, or low CPU/GPU utilization on long sweeps), and latest task/reply output
3. Apply the 5-Scenario Recovery & Rotation Rules:
   - Dispatch local harness/read-only verifier cross-check of new commits, coupled metrics, test logs, and visual outputs against `docs/reference/requirements/`—explicitly checking for guard-gaming (renamed magic-number constants or heuristic-only unit tests); the Web AI reviews the returned `<= 15`-bullet evidence and spot-checks `1-2` images.
   - If thrashing, flatlining across 2 rounds, brute-forcing locally, drifting from `/goal` or packet rules, or stopped with `watcher.alive: false` while `staleReady.count > 0`, execute the matching playbook in `orchestrator/workflows/recovery-playbooks.md`.
   - If the focused goal completed, wall-clock age reached 1.5-3h, or active context reached ~200K tokens, trigger clean `_handoff/HANDOFF.md` session rotation (direct CLI for OpenCode; in-session `conversations` self-rotation packet for Antigravity).
4. Continue on the active supervision cadence while milestone work remains (on Gemini Web, leave the recurring 1-hour never-expiring schedule running; on platforms supporting self-chaining, schedule at most ONE next wakeup). Once all gates pass or a human sign-off blocker is reached, pause/disable the recurring schedule (or stop chaining) and alert the operator cleanly.
```
