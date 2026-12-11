# Quickstart — Onboard a Repository

This tutorial installs Agent Overwatch into a target repository, verifies health with `doctor`, arms the reactive inbox watchdog, and stages your first atomic task packet.

## 1. Install into Your Project

```bash
node bin/agent-overwatch.mjs init --target /path/to/your-repo --harness opencode --with-docs
```

Supported `--harness` values: `opencode`, `antigravity`, `claude-code`, `kilo`, `codex`, `generic`, or `all`.

## 2. Run Diagnostics

```bash
node bin/agent-overwatch.mjs doctor --target /path/to/your-repo
```

`doctor` verifies all six `scripts/agent/*.mjs` tools, `_handoff/{inbox,archive}/`, system-drive free space (`>= 25 GiB`), and documentation integrity (`audit-guard.mjs`).

## 3. Stage an Atomic Task Packet & Test Reactive Wakeup

```bash
cd /path/to/your-repo
node scripts/agent/inbox-watchdog.mjs --stage 2026-12-11-01-smoke --text "# Task: Run initial audit"
node scripts/agent/inbox-watchdog.mjs --check
```

Because `--stage` writes a hidden `.tmp` file first and atomically renames it to `PROMPT.md`, an active `--wait` watcher wakes immediately without ever seeing a half-written prompt.
