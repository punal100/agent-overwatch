# launch-unattended — Preflight Sweep & Unattended Window Launch

**When to use:** Running pre-launch health and provider checks, then launching parallel workstream-isolated T3 Code sessions for an unattended execution window under global session caps (edit Line 2).

```text
@LocalPC @T3 Code @supervising-cockpit
Window: [HOURS_OR_SCOPE] | Workstreams: [WS_LIST_OR_ALL]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Launch an unattended window covering Line-2 Workstreams within Line-2 Window.

1. **Preflight Check:** Run 1 compound read-only check for clean default branch, `git worktree list`, `.planning/{STATE.md,ROADMAP.md,config.json}` (`mode: "yolo"`, `hooks.*`, `agent_skills`), `state.validate --strict`, and provider health.
2. **Global Caps & Dispatch:** Check global `t3_thread_list` (`maxActiveFrontierSessions: 1`), confirm idle worktrees (`1` writer/worktree, ephemeral ports), drain stale `t3_queue`, and dispatch `autonomous-phase` or `improve-autonomously` (`<= 2,400` chars).
3. **Monitor & Bounds:** Set reactive wakeups (`>= 20m` bounded watchdogs), keep draining automatable software continuously while isolating non-local `EXTERNAL` rows, and hold `git push`, tags, publishes, destructive deletes, and paid spend.

Open with `Verified against:` (short `HEAD` SHA, full thread IDs, global frontier count, measured-cycle ETAs) and separate Automatable Software vs External / Operator Gate counts.

Done when: preflight passes, workstream sessions are `running` within global caps, and live monitoring details appear under `Verified against:`.
```
