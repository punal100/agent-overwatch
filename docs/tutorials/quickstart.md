# Quickstart — Onboard a Repository

This tutorial walks you through onboarding your first repository with Agent Overwatch's default **T3 Code** cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`) and running your first verification and multi-stage audit pass.

## 1. Preview and Onboard a Repository

```bash
# Greenfield scaffold (preview first with --dry-run, then apply):
node bin/agent-overwatch.mjs init --repo /path/to/your-repo --cockpit t3 --dry-run
node bin/agent-overwatch.mjs init --repo /path/to/your-repo --cockpit t3

# Existing (brownfield) repository (default --dry-run preview, then --apply):
node bin/agent-overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3
node bin/agent-overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3 --apply
```

Under the default `cockpit: "t3"`, Agent Overwatch installs the 10 T3 core tools under `scripts/agent/`, records their SHA-256 hashes in `.agent-harness.manifest.json`, writes `.agent-harness.json`, and inserts a versioned managed governance block into `AGENTS.md` while keeping all project-owned content outside the markers intact.

> **T3 Shared MCP Setup:** Before launching research or audit threads in T3 Code, configure any shared MCP servers (such as Context7 for live documentation lookups) inside **T3 Code** (**Settings → MCP Servers**, using `${ENV_VAR}` or T3 secret storage rather than plaintext secrets) and verify them early via `t3_mcp_servers_read`. T3 isolates provider userdata (for example, Antigravity `antigravity-acp`), so MCP entries configured only in standalone Antigravity or OpenCode installs cannot be relied on across providers inside T3.

## 2. Run Composite Verification & Multi-Stage Audit

```bash
cd /path/to/your-repo
node scripts/agent/overwatch.mjs verify --repo .
node scripts/agent/overwatch.mjs audit --repo . --stage all
node scripts/agent/overwatch.mjs doctor --repo .
```

- `verify` runs `audit-guard`, `privacy-scan`, `doctor`, `tests/agentScripts.test.mjs`, and configured `verifyHooks` with one deterministic exit code.
- `audit` runs stage-by-stage diagnostics (`privacy`, `hardcodes`, `diataxis`, `invariants`) with per-stage millisecond timings.
- `doctor` confirms Node/git versions, tool manifest integrity, `AGENTS.md` markers, disk headroom, and clean docs.

## 3. Record Your First Operator Directive & Verify Wakeup

```bash
cd /path/to/your-repo
node scripts/agent/record-prompt.mjs --kind operator --text "Keep all build verification commands deterministic."
node scripts/agent/overwatch.mjs wakeup --repo . --json
```

Your directive is stored verbatim in `docs/reference/requirements/operator-words.md`, and `wakeup` confirms a healthy `T3: MCP` state with zero legacy polling noise.

## 4. Next Steps

- Upgrade an existing installation safely or manage non-T3 adapters/inbox watchdogs: see [`../reference/cli-tools.md`](../reference/cli-tools.md) and [`../how-to/rotate-sessions-safely.md`](../how-to/rotate-sessions-safely.md).
- Configure `verifyHooks`, `privacyAllow`, `hardcodeAudit`, or strict Diataxis enforcement: see [`../reference/configuration.md`](../reference/configuration.md).
- Understand why the governance architecture separates two planes and uses 4-stage audits: see [`../explanation/multi-stage-audit-and-invariants.md`](../explanation/multi-stage-audit-and-invariants.md).
