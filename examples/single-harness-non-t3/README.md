# Single Harness Without T3 (Standalone)

Use this set when one local coding harness runs without T3 Code: OpenCode, Antigravity, or any generic CLI harness. The Web AI cannot message a T3 thread, so the **inbox compatibility boilerplate is required** here: atomic `_handoff/inbox/` packets plus one reactive `inbox-watchdog.mjs --wait` watcher.

## Files in This Set

| File | Purpose |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Full standalone instructions: inbox packet contract, single watcher, single writer, rotation, gates |
| [`.agent-harness.json`](.agent-harness.json) | T3 auto-detect off, OpenCode transport auto, swarm overlay off |
| [`SKILLS.md`](SKILLS.md) | Pick one harness skill and a copy-paste prompt starter |

## Setup

1. Copy `AGENTS.md` and `.agent-harness.json` into your repository root; merge keys if a config already exists.
2. Install the helpers with `agent-overwatch init --cockpit generic` (or `--cockpit opencode` / `--cockpit antigravity` matching your harness; omitting `--cockpit` also reads `cockpit` from an existing `.agent-harness.json`), or copy `harness/tools/*.mjs` into `scripts/agent/`.
3. Import `pc-dev-workspace` plus **one** matching harness skill (`opencode-agent`, `antigravity-agent`, or a generic adapter) as described in [`SKILLS.md`](SKILLS.md).
4. Run `node scripts/agent/overwatch.mjs doctor --repo .`, `node scripts/agent/overwatch.mjs verify --repo .`, and `node scripts/agent/overwatch.mjs wakeup --repo . --json`.
5. Arm exactly one watcher when you need unattended reactive wakeups: `node scripts/agent/inbox-watchdog.mjs --wait`.

## How Work Flows

- The supervisor writes an atomic packet in `_handoff/inbox/<task-id>/` (`PROMPT.md`, optional attachments) and stages drafts under `_handoff/inbox/_staging/<slug>/`.
- `inbox-watchdog.mjs --check` reports ready, stale, and unread packets; `--wait` arms one PID-locked reactive watcher with zero idle token burn.
- A harness consumes the packet, does the work, and writes `RESULT.md` only after its verification commands exit `0`.
- The supervisor verifies the result and archives the packet. There is no native thread messaging or scheduling, so `_handoff/HANDOFF.md` rotation remains mandatory.

## Standalone Harness Notes

- **OpenCode:** use `opencode-ctl.mjs` with `--transport auto|http|cli`; an explicit `--url` disables CLI fallback.
- **Antigravity:** strictly interactive and single-user. One human-driven conversation at a time; never an automated batch or swarm lane; in-session self-rotation only.
- **Generic CLI:** use the generic adapter and the same inbox, single-writer, verifier, and privacy rules.

If T3 becomes available, switch to [`../theo-t3-recommended/`](../theo-t3-recommended/README.md); the inbox loop is optional compatibility and can be retired for that cockpit.

See [`../README.md`](../README.md) for the comparison and [`../../orchestrator/skills/pc-dev-workspace/SKILL.md`](../../orchestrator/skills/pc-dev-workspace/SKILL.md) for the base operating manual.
