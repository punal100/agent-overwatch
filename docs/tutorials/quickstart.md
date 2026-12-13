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

`doctor` verifies all ten `scripts/agent/*.mjs` tools, `_handoff/{inbox,archive}/`, system-drive free space (`>= 25 GiB`), and documentation integrity (`audit-guard.mjs`).

## 3. Draft, Promote & Test Reactive Watchdog Wakeup

```bash
cd /path/to/your-repo
# 1. Draft safely in _handoff/inbox/_staging/<slug>/ (ignored by --wait / cron)
node scripts/agent/inbox-watchdog.mjs --draft 2026-12-12-01-smoke --text "# Task: Run initial audit"

# 2. Promote atomically into _handoff/inbox/<slug>/ (30s settle queue by default; pass --immediate to skip)
node scripts/agent/inbox-watchdog.mjs --send 2026-12-12-01-smoke
node scripts/agent/inbox-watchdog.mjs --check

# Optional: Recall back into _staging/ during the 30s grace window if edits are still needed
node scripts/agent/inbox-watchdog.mjs --recall 2026-12-12-01-smoke
```

Drafting inside `_handoff/inbox/_staging/` lets users or Web AI sessions edit `PROMPT.md` and attach `refs/` files freely without triggering the watchdog early. Once promoted with `--send` (or manually copy-pasted into `_handoff/inbox/`), packets remain in a `30`-second quiescence queue (`minPacketAgeSec`) so partial copies or follow-up edits never fire a half-finished handoff.

