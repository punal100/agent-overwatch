# Quickstart — Onboard a Repository

This tutorial onboards a greenfield or brownfield repository with Agent Overwatch's default **T3 Code** cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`), runs composite `overwatch.mjs verify`, and shows how to upgrade safely without touching project-owned rules.

## 1. Onboard a Greenfield or Brownfield Repository

```bash
# Greenfield scaffold (preview first with --dry-run):
node harness/tools/overwatch.mjs init --repo /path/to/your-repo --cockpit t3 --dry-run
node harness/tools/overwatch.mjs init --repo /path/to/your-repo --cockpit t3

# Existing (brownfield) repository: preview safely first (default --dry-run), then --apply:
node harness/tools/overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3
node harness/tools/overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3 --apply
```

Supported `--cockpit` / `--harness` values: `t3` (default), `opencode`, `antigravity`, `claude-code`, `kilo`, `codex`, `generic`, or `all`. Under `cockpit: "t3"`, only the 10 T3 core tools are installed into `scripts/agent/` (omitting `opencode-ctl.mjs`, `inbox-watchdog.mjs`, and non-T3 adapters), tracked by `.agent-harness.manifest.json`.

## 2. Run Composite Verification & Diagnostics

```bash
cd /path/to/your-repo
node scripts/agent/overwatch.mjs verify --repo .
node scripts/agent/overwatch.mjs wakeup --repo . --json
node scripts/agent/overwatch.mjs doctor --repo .
```

`verify` runs `audit-guard`, `privacy-scan` (respecting `privacyAllow`), `doctor`, `tests/agentScripts.test.mjs`, and all declarative `verifyHooks` from `.agent-harness.json` with a single deterministic exit code.

## 3. Upgrade Safely

```bash
# Preview changes and detect any locally modified core scripts first (default --dry-run):
node /path/to/agent-overwatch/harness/tools/overwatch.mjs upgrade --repo /path/to/your-repo

# Apply updates to unmodified core tools + managed AGENTS.md block and run verify:
node /path/to/agent-overwatch/harness/tools/overwatch.mjs upgrade --repo /path/to/your-repo --apply
```

Project-owned sections outside `<!-- overwatch:managed:start ... -->` ... `<!-- overwatch:managed:end -->` in `AGENTS.md` and custom scripts under `scripts/agent/` are preserved untouched.

## 4. Optional Non-T3 Inbox Watchdog (Legacy Compatibility)

When opting into a non-T3 harness (`--harness opencode|antigravity|claude-code|kilo|generic|all` or `--include-legacy`), `_handoff/inbox/` and `inbox-watchdog.mjs` remain available:

```bash
cd /path/to/your-repo
node scripts/agent/inbox-watchdog.mjs --draft 2026-12-12-01-smoke --text "# Task: Run initial audit"
node scripts/agent/inbox-watchdog.mjs --send 2026-12-12-01-smoke
node scripts/agent/inbox-watchdog.mjs --check
node scripts/agent/inbox-watchdog.mjs --recall 2026-12-12-01-smoke
```

