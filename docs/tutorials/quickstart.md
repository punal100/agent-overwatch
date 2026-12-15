# Quickstart — Onboard a Repository

> **At a glance (about 5 minutes):** Preview and apply the default **T3 Code** cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`), run composite verification and the 4-stage audit, record your first operator directive, and confirm wakeup health. Prerequisites: Node.js `>= 20` and `git`. Pass `--no-color` (or set `NO_COLOR`) for plain output, `--json` for machine-readable output, and `agent-overwatch <command> --help` whenever you need focused help.

## 1. Preview and Onboard a Repository

```bash
# Greenfield scaffold (preview first with --dry-run, then apply):
node bin/agent-overwatch.mjs init --repo /path/to/your-repo --cockpit t3 --dry-run
node bin/agent-overwatch.mjs init --repo /path/to/your-repo --cockpit t3

# Existing (brownfield) repository (default --dry-run preview, then --apply):
node bin/agent-overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3
node bin/agent-overwatch.mjs adopt --repo /path/to/existing-repo --cockpit t3 --apply
```

**Expected output:** the `--dry-run` preview ends with `Preview only - no files were modified. Re-run without --dry-run to apply changes.` and creates nothing. The applied run prints `Agent Overwatch init (APPLIED) - ...`, `[CREATE] scripts/agent/...` entries, a `Summary:` line, and a `Next: run ... verify` hint.

Under the default `cockpit: "t3"`, Agent Overwatch installs the 13 T3 core tools under `scripts/agent/`, records their SHA-256 hashes in `.agent-harness.manifest.json`, writes `.agent-harness.json`, and inserts a versioned managed governance block into `AGENTS.md` while keeping all project-owned content outside the markers intact.

> **T3 Shared MCP Setup:** Before launching research or audit threads in T3 Code, configure any shared MCP servers (such as Context7 for live documentation lookups) inside **T3 Code** (**Settings → MCP Servers**, using `${ENV_VAR}` or T3 secret storage rather than plaintext secrets) and verify them early via `t3_mcp_servers_read`. T3 isolates provider userdata (for example, Antigravity `antigravity-acp`), so MCP entries configured only in standalone Antigravity or OpenCode installs cannot be relied on across providers inside T3.

## 2. Run Composite Verification & Multi-Stage Audit

```bash
cd /path/to/your-repo
node scripts/agent/overwatch.mjs verify --repo .
node scripts/agent/overwatch.mjs audit --repo . --stage all
node scripts/agent/overwatch.mjs doctor --repo .
```

**Expected output:** `verify` ends with `Verify: OK`, `audit` ends with `Audit: OK`, and a healthy `doctor` ends with `Doctor: OK`. A failing check prints the exact next command to re-run.

- `verify` runs `audit-guard`, `privacy-scan`, `doctor`, `tests/agentScripts.test.mjs`, and configured `verifyHooks` with one deterministic exit code.
- `audit` runs stage-by-stage diagnostics (`privacy`, `hardcodes`, `diataxis`, `invariants`) with per-stage millisecond timings.
- `doctor` confirms Node/git versions, tool manifest integrity, `AGENTS.md` markers, disk headroom, and clean docs.

## 3. Record Your First Operator Directive & Verify Wakeup

```bash
cd /path/to/your-repo
node scripts/agent/record-prompt.mjs --kind operator --text "Keep all build verification commands deterministic."
node scripts/agent/overwatch.mjs session-record --repo . --compacted false --queued-stale 0 --json
node scripts/agent/overwatch.mjs wakeup --repo . --json
```

**Expected output:** the recorder prints a numbered `P-NN` confirmation, and `wakeup --json` returns a report with `"sessionHealth"` telemetry (including `compacted` and `queuedStaleCount`) and a healthy `T3: MCP` state (zero legacy polling noise). Your directive is stored verbatim in `docs/reference/requirements/operator-words.md`. If `sessionHealth.compacted` becomes `true`, `SESSION_COMPACTED` forces immediate rotation through `_handoff/HANDOFF.md` and fails `wakeup --strict`; if `queuedStaleCount > 0`, `STALE_QUEUE_CALLBACKS` warns you to drain stale `t3_queue` callbacks before `settle`. Scheduled Web supervision uses the forced 5-field checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH`), at most `1x hourly max` cadence, and rotates its thread every 12-15 wakeups via `web-handoff`.

## 4. First-Run Troubleshooting

- **`Missing .agent-harness.json`** (`MISSING_CONFIG`): preview an existing repository with `node bin/agent-overwatch.mjs adopt --repo . --cockpit t3` and add `--apply` to write, or scaffold a new one with `node bin/agent-overwatch.mjs init --repo . --cockpit t3`.
- **`Not a git repository`** (`NOT_GIT_REPO`): run `git init && node bin/agent-overwatch.mjs init --repo . --cockpit t3`, then re-run verification.
- **`rclone is not installed`** (`MISSING_RCLONE`): install `rclone` and run `rclone config` before syncing to Drive; everything else works without it.
- **Command or flag typo:** the CLI prints `Did you mean ...?` on stderr and exits non-zero; run `node bin/agent-overwatch.mjs <command> --help` for focused options, examples, and exit codes.
- **Piped output:** piping help into a pager or `head` exits cleanly with code `0` and no `EPIPE` stack trace; add `--no-color` or set `NO_COLOR` for plain text.

## 5. Next Steps

- Upgrade an existing installation safely or manage non-T3 adapters/inbox watchdogs: see [`../reference/cli-tools.md`](../reference/cli-tools.md) and [`../how-to/rotate-sessions-safely.md`](../how-to/rotate-sessions-safely.md).
- Configure `verifyHooks`, `privacyAllow`, `hardcodeAudit`, or strict Diataxis enforcement: see [`../reference/configuration.md`](../reference/configuration.md).
- Understand why the governance architecture separates two planes and uses 4-stage audits: see [`../explanation/multi-stage-audit-and-invariants.md`](../explanation/multi-stage-audit-and-invariants.md).
