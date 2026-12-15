# Generic Harness Adapter (Codex CLI, Cursor, Windsurf, Kimi CLI)

1. Point your harness's workspace instructions at root `AGENTS.md`.
2. Use the zero-dependency `scripts/agent/*.mjs` CLI suite from any shell (`node >= 20`).
3. Inside T3 Code use native threads and schedules; never run `inbox-watchdog.mjs --wait`. Rotate sessions at `>= 150 min (2.5h)` or `~200K` tokens by writing `_handoff/HANDOFF.md` directly. Non-T3 legacy inbox watchdog playbooks are quarantined in [`docs/reference/cli/legacy-tools.md`](../../../docs/reference/cli/legacy-tools.md) (LEGACY - Non-T3 Only; banned inside T3 Code).
