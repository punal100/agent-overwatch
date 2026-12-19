# CLI Tools Reference

All tools use Node.js `>= 20.0.0` standard library modules (`0` external npm dependencies) and reject unknown flags with exit code `1` before modifying files. Every script that launches a subprocess uses `execFile`/`spawn` with an argv array - never a shell string.

This page is the annotated index. Each domain has a focused reference; open only the file that matches the task.

| Domain | Reference | What it contains | When to open it |
| --- | --- | --- | --- |
| Installer, lifecycle & shared modules | [`installer-and-lifecycle.md`](cli/installer-and-lifecycle.md) | `agent-overwatch init/adopt/upgrade/verify/audit/doctor/prompt/session-record/archive/version`, `skills sync`/`list`, flags, exit codes, shared runtime modules, release gate, scale benchmark | Onboarding, upgrading, syncing global skills, archiving living docs, or debugging exit codes |
| Overwatch CLI, models & repo helpers | [`overwatch-and-models.md`](cli/overwatch-and-models.md) | `overwatch.mjs wakeup`, `doctor`, `status`, `verify`, `audit`, `models` (`--tier`, `--all`, `--verify`, `--redact`, `--local-config`, `--t3-settings`), `session-record`, `prompt`, `skills`, `archive`, `fresh-artifact` (`--artifact`, `--stamp`, `--write`, `--exclude`, `--strict-mtime`), payload caps | Running verification, audits, deterministic tier resolution, archiving living docs, checking build freshness, or prompt generation |
| T3 cockpit & swarm planner | [`t3-and-swarm.md`](cli/t3-and-swarm.md) | `t3-ctl.mjs` host-local control (`status`, `threads`, `launch`, `send`, `wait`, `read`, `interrupt`, `worktrees`, `env`) and `swarm-plan.mjs` dry-run roster planning | Driving the host-local T3 fallback or planning an opt-in swarm |
| Drive sync, privacy & helpers | [`drive-sync-and-privacy.md`](cli/drive-sync-and-privacy.md) | `drive-code-sync.mjs`, `privacy-scan.mjs`, `audit-guard.mjs` (`buildGateScripts` primary, `cmakeGateScripts` deprecated alias), `record-prompt.mjs`, `query-reqs.mjs`, `code-outline.mjs` | Syncing a clean tree to Drive, scanning privacy/link hygiene, recording directives, or querying requirements |
| Legacy non-T3 tools | [`legacy-tools.md`](cli/legacy-tools.md) | `inbox-watchdog.mjs` and `opencode-ctl.mjs` (**LEGACY - Non-T3 Only; banned inside T3 Code**) | Maintaining an explicitly opted-in non-T3 legacy harness only |

## Repository Fit

- The harness ships **18** zero-dependency tools; `cockpit: "t3"` installs the **16** T3 core tools by default and omits the two legacy non-T3 helpers.
- T3 Code supervision uses the Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`, one root-bound `projectId`-pinned thread per project, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only (never Main Orchestrator), `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`), initialized via [`init-t3-supervisor`](../../orchestrator/skills/supervisor-workflows/references/init-t3-supervisor.md), native `t3_thread_*` control, and the five global T3 role skills synced to `~/.agents/skills/` via `agent-overwatch skills sync --apply` (plus per-project `<repo>/.agents/skills/`).
- Prompt generation covers all seven skill-anchored kinds (`web-schedule`, `web-instructions`, `web-handoff`, `cron-supervisor`, `orchestrator-goal`, `worker-slice`, `adversarial-verifier`); `web-instructions` and `web-handoff` keep byte-for-byte parity with `orchestrator/workflows/web-custom-instructions.md` and `orchestrator/workflows/web-session-handoff.md`.
- Deterministic model-tier resolution (`overwatch.mjs models`) reads untracked local sources and fails closed with `MODEL_TIER_UNRESOLVED`; it never asks users to disable OpenCode providers.
- Content-anchored `overwatch.mjs fresh-artifact` verification uses `--artifact`, `--stamp`, `--write`, `--exclude`, and `--strict-mtime` with `.cache/build-stamp.json` (`inputTreeHash`, `dirty`, artifact SHA-256, tracked-source mtime <= binary mtime via `git ls-files` excluding generated build manifests; never walks gitignored paths; never stamps only HEAD SHA). Gitlink/submodule entries hash their commit OID, tracked-source mtimes use `lstatSync` (symlink-safe), files >4 MiB stream-hash in chunks, content-identical mtime drift yields `mtimeDriftOnly: true` + `FRESH_ARTIFACT_OK` while hash mismatches or `strictMtime: true` / `--strict-mtime` fail closed. Exit `0` on `FRESH_ARTIFACT_OK`; exit `1` on `BUILD_STAMP_MISSING`, `BUILD_STAMP_INVALID`, `ARTIFACT_MISSING`, `ARTIFACT_SHA_MISMATCH`, `INPUT_TREE_CHANGED`, or `SOURCE_NEWER_THAN_ARTIFACT`. Standard Remote MCP profile is 2-tool (`run_command`, `write_file`; `read_image` disabled).
- Opt-in de-hardcoded defaults: `runtimeProof` (`enabled: false`, generic declared hosts/runtime capabilities, `requireAccelerator: false`, `requiredRuntimes: []`, no GPU assumptions), `forbiddenArtifactExts: []`, `buildGateScripts` primary with `cmakeGateScripts` deprecated alias, and `swarmRequireVerifier: false` fast-ship default.

## Related References

- [Configuration Reference](configuration.md) - `.agent-harness.json` keys, defaults, hooks, privacy/audit/requirements config.
- [Orchestrator Skills & Progressive Disclosure](../../orchestrator/README.md) - `supervisor-workflows` primary path and [references/pre-live-audit.md](../../orchestrator/skills/supervisor-workflows/references/pre-live-audit.md).
- [Unified T3 MCP & Skills Setup](../how-to/unified-t3-mcp-and-skills.md) - single control plane, canonical skill roots, and verification.
- [Context Architecture & Skills](../explanation/context-architecture-and-skills.md) - why always-on context rots and how progressive disclosure and deterministic tools replace it.
