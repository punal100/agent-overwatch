# Generic Harness Adapter (Codex CLI, Cursor, Windsurf, Kimi CLI)

1. Point your harness's workspace instructions at root `AGENTS.md`.
2. Use the zero-dependency `scripts/agent/*.mjs` CLI suite from any shell (`node >= 20`).
3. Keep `node scripts/agent/inbox-watchdog.mjs --wait` running as a background task during unattended sessions, and rotate sessions every `1.5–3h` or `~200K` tokens via `node scripts/agent/inbox-watchdog.mjs --write-handoff`.
