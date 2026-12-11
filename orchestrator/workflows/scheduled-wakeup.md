# Self-Chaining ~5-Minute One-Off Wakeup Workflow

Use this prompt inside a one-off scheduled action (`run_at = now + 5 minutes`) while actively supervising an unattended local coding session:

```text
Objective: Supervise my active coding session on `<REPO_PATH>` via @pc-dev-workspace and @<opencode-agent|antigravity-agent>.

Steps:
1. Verify my PC is reachable via Remote MCP (`get_system_info`). If offline, post a 1-line note and stop without chaining.
2. Run ONE consolidated read-only health & session check:
   - System & data drive free GiB (system drive `>= 25.0 GiB` floor)
   - `git status -sb`, `git log -n 5 --oneline`, `git diff --stat`, and `node scripts/agent/audit-guard.mjs --strict-diff`
   - `_handoff/inbox/` & `_handoff/HANDOFF.md` state
   - Active harness session status, subagent delegation count, context token usage (`input + cache_read`), compaction count, and latest task/reply output
3. Apply the 5-Scenario Recovery & Rotation Rules:
   - Cross-check any new commits, test logs, and visual outputs (`read_image` for quick local spot-checks or Drive `results/` full-res PNGs via `gws drive +upload`) independently against `docs/reference/requirements/`.
   - If thrashing, brute-forcing locally, drifting from `/goal` or packet rules, or stopped on an error, execute the matching playbook in `orchestrator/workflows/recovery-playbooks.md`.
   - If the focused goal completed, wall-clock age reached 1.5-3h, or active context reached ~200K tokens, trigger clean `_handoff/HANDOFF.md` session rotation (direct CLI for OpenCode; in-session `conversations` self-rotation packet for Antigravity).
4. Chain at most ONE next one-off wakeup (`+5 min`, or `+10-15 min` during long builds) ONLY while active work remains; stop cleanly once gates pass or a human sign-off blocker is reached.
```
