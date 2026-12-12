# Antigravity Thin-Coordinator `/goal` Bootstrap Template

Use `[/goal](slashCommand;goal) <Instructions>` (not plain `/goal <Instructions>`) when handing off or spawning a successor session via `CreateConversation` so Antigravity registers `/goal` as an active slash command instead of literal text. Always invoke `.agents/antigravity-self-rotate.ps1` (or `.sh`) rather than raw `CreateConversation` calls: both helpers auto-normalize a leading `/goal` **and** auto-prepend `[/goal](slashCommand;goal) ` when omitted (pass `-NoGoal` / `--no-goal` only when intentionally opting out).

```text
[/goal](slashCommand;goal) Complete the active milestone in `docs/progress/GOAL.md` and `docs/progress/TODO.md` (resuming from `_handoff/HANDOFF.md` when present) while strictly enforcing `AGENTS.md` and `docs/reference/requirements/operator-words.md`.

Hard Constraints:
1. Thin-Coordinator mode: keep this main conversation lean. Use `scripts/agent/*.mjs` helpers for lookups, and delegate all multi-file scouting (>2 files), code edits, noisy build/test loops, and adversarial diff checks to `invoke_subagent` (2-4 parallel read-only scouts/verifiers; strictly 1 writer subagent at a time).
2. Arm `node scripts/agent/inbox-watchdog.mjs --wait --timeout-sec 1800` as a single background command (`WaitMsBeforeAsync: 1000`) so `_handoff/inbox/` packets wake you reactively with zero idle token burn, and re-arm after handling each wakeup.
3. Redirect heavy TEMP/TMP/build caches to `.cache/` on the project data drive and keep OS drive free space >= 25 GiB.
4. Anti-context-rot self-rotation: when your focused milestone batch finishes, runtime reaches 1.5-3h, or active context approaches ~200K tokens (before ~500K compaction), commit cleanly, write `_handoff/HANDOFF.md` (`node scripts/agent/inbox-watchdog.mjs --write-handoff`), cancel your background watchdog/timers, and invoke your built-in `conversations` skill (`.agents/antigravity-self-rotate.ps1` or `.sh` with explicit `projectId`, high-reasoning `model`, and a prompt starting with `[/goal](slashCommand;goal) `) to spawn your successor session.

Completion Conditions:
Never mark `/goal` completed merely because a single sub-step enters `review` or `_handoff/inbox/` is temporarily empty; advance continuously until all milestone gates pass or you hand off cleanly to a rotated successor session.
```
