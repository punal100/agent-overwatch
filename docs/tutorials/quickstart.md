# Quickstart - Onboard a Repository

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

Under the default `cockpit: "t3"`, Agent Overwatch installs the 16 T3 core tools under `scripts/agent/`, records their SHA-256 hashes in `.agent-harness.manifest.json`, writes `.agent-harness.json`, scaffolds per-project `.agents/skills/repo-guardrails/SKILL.md` and `.agents/skills/repo-ui-audit/SKILL.md` (preserving any existing copies), and inserts a versioned managed governance block into `AGENTS.md` while keeping all project-owned content outside the markers intact.

> **T3 Shared MCP Setup:** Before launching research or audit threads in T3 Code, configure any shared MCP servers (such as Context7 for live documentation lookups) inside **T3 Code** (**Settings -> MCP Servers**, using `${ENV_VAR}` or T3 secret storage rather than plaintext secrets) and verify them early via `t3_mcp_servers_read`. T3 isolates provider userdata (for example, Antigravity `antigravity-acp`), so MCP entries configured only in standalone Antigravity or OpenCode installs cannot be relied on across providers inside T3.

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
- **v1.3.8/v1.3.9 extensibility hooks and anti-smell guardrails:** configure optional fail-closed `privacy.allowRules`/`privacy.ignorePathRegexes`, `audit.customChecks`, `requirements` paths, `audit.maxAgentsMdBytes` (default `6144`), `audit.maxSkillLines`/`audit.maxSkillBytes` (defaults `150`/`6144`), and the living-doc guard (`audit.maxLivingDocBytes` default `15360`, `audit.livingDocs` default `["TODO.md", "GOAL.md", "docs/progress/TODO.md", "docs/progress/GOAL.md"]`) in `.agent-harness.json`. `audit --stage all` runs structured `requirementBlockAudit` parsing (status fields/tables/badges with zero prose false positives), `custom:<name>` checks (required failures fail; optional `required: false` failures `WARN`, then fail under `--strict`), `living-docs`/`living-doc-bloat`, `duplicate-skill-dirs`, `agents-md-hygiene`, and `skill-spec-hygiene` (`WARN` advisory by default, `FAIL` under `--strict`). Archive completed living-doc history with `overwatch.mjs archive --file TODO.md --apply`. Keep living docs and the raw `.md` Drive `INDEX.md` (with mandatory `docs/`) a strict `<=1-page pointer map` and split growing history into modular docs.
- **v1.3.11 runtime proof, default-ON wiring, and quota-lock config:** add opt-in `runtimeProof` (`enabled`, `hosts`, `requireAccelerator`, `requiredRuntimes`, `minGpuUtilizationPercent`, `proofPath`, `maxProofAgeHours`; disabled by default, declare hosts/capabilities to enforce) and `audit.defaultOnWiring` (`enabled`, `include`, `exclude`, `allowPatterns`) to `.agent-harness.json`; `audit --stage all --strict` and `doctor --redact-paths --strict` enforce both gates (`DEFAULT_ON_WIRING_VIOLATION`, `RUNTIME_PROOF_MISSING`/`RUNTIME_PROOF_INVALID`/`RUNTIME_PROOF_MISSING_HOST`/`RUNTIME_PROOF_STALE`/`RUNTIME_ACCELERATOR_UNLINKED`/`RUNTIME_GPU_IDLE`/`RUNTIME_CPU_FALLBACK`). Run `wakeup --strict` to check configured `runtimeProof` and session drift warnings; non-accelerator repos stay `not-configured` with zero warnings.
- **v1.4.0 Lean Fast-Ship, content-anchored fresh-artifact, and de-hardcoded defaults:** keep the inner loop `<5s` per commit/merge (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md` check); run heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans ONLY at milestone/release. Fast-ship verifiers default to `swarmRequireVerifier: false` and skip per-branch read-only verifiers on `<=5 files`, doc/comment-only, conflict syncs, and R2+ fixups (merge on green compiled/targeted tests); a single task-first L3 review (`edit: deny`) blocks only functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, and merge conflicts - never comments/doc phrasing. Stamp and verify build artifacts with `node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --write --json` / `fresh-artifact --repo . --artifact <path> [--stamp <path>] [--exclude <glob>] --json`: `.cache/build-stamp.json` records the `git ls-files` input tree/dirty hash plus artifact SHA-256 while tracked-source mtime <= binary mtime is enforced (never walk gitignored paths; never stamp only HEAD SHA; codes `FRESH_ARTIFACT_OK`, `BUILD_STAMP_MISSING`, `BUILD_STAMP_INVALID`, `ARTIFACT_MISSING`, `ARTIFACT_SHA_MISMATCH`, `INPUT_TREE_CHANGED`, `SOURCE_NEWER_THAN_ARTIFACT`). De-hardcoded defaults: opt-in `runtimeProof` (`enabled: false`, `hosts: []`, `requireAccelerator: false`, `requiredRuntimes: []`, `minGpuUtilizationPercent: 0`) with generic declared hosts/runtime capabilities and no GPU assumptions unless accelerator checks are enabled or `requiredRuntimes` includes `"gpu"`; opt-in `forbiddenArtifactExts: []`; primary `buildGateScripts` with deprecated `cmakeGateScripts` alias; generic generated-build exclusions. Tool-agnostic bundled Web skills stay free of `agent-overwatch`/`overwatch.mjs`/`agent-harness` coupling with seven semantic `supervisor-workflows` references (`init-t3-supervisor.md` added; `harness-upgrade.md` removed) and relaxed caps (SKILL 240 lines / 12288 bytes; references 120 lines / 8192 bytes). T3 Code native `/goal` support works on OpenCode/Codex/Claude: `/goal <pointer>` <=500 chars and <4,000 max; Antigravity rotations use `[/goal](slashCommand;goal)`; `/goal pause`, `/goal resume`, and `/goal clear` control goals. The Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`, root-bound, `projectId`-pinned, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never on Main Orchestrator, flexible model lock 100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers, anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`, zero-sleep) is always ON; frozen telemetry suppresses `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` unless `sessionActive` is true; no mid-wave rotation while child workers run - confirm successor running via `t3_thread_list` before settle; zero `Start-Sleep`/`t3_thread_wait` polling loops; `<=3` disjoint vertical slices per wave with single-owner hotspot config files, dependency-ordered sequential merges, conditional frontend/backend remote build locks, and `.cache/briefs/` cleanup.

## 3. Record Your First Operator Directive & Verify Wakeup

```bash
cd /path/to/your-repo
node scripts/agent/record-prompt.mjs --kind operator --text "Keep all build verification commands deterministic."
node scripts/agent/overwatch.mjs session-record --repo . --compacted false --queued-stale 0 --successor-running false --json
node scripts/agent/overwatch.mjs session-record --repo . --violation DRIVE_NON_MARKDOWN_DOC --json
node scripts/agent/overwatch.mjs wakeup --repo . --strict --json
```

**Expected output:** the recorder prints a numbered `P-NN` confirmation, and `wakeup --json` returns a report with `"sessionHealth"` telemetry (including `compacted`, `queuedStaleCount`, `successorRunning`/`successorGap`, `violationCode`/`violationStreak`, and `runtimeProof`) and a healthy `T3: MCP` state (zero legacy polling noise). Missing successor confirmation surfaces `SUCCESSOR_NOT_RUNNING`; a repeated same `VIOLATION` reaches `violationStreak >= 2` and `VIOLATION_ESCALATION_REQUIRED` (bounded cleanup worker). Your directive is stored verbatim in `docs/reference/requirements/operator-words.md`. If `sessionHealth.compacted` becomes `true`, `SESSION_COMPACTED` forces immediate rotation through `_handoff/HANDOFF.md` and fails `wakeup --strict`; if `queuedStaleCount > 0`, `STALE_QUEUE_CALLBACKS` warns you to drain stale `t3_queue` callbacks before `settle`. Scheduled Web supervision uses the forced 5-field checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH`), at most `1x hourly max` cadence, and rotates its thread every 12-15 wakeups via `web-handoff`. For Web supervisor workflows, import the progressive-disclosure `Skills` bundles under `orchestrator/skills/` and invoke `supervisor-workflows` by semantic intent as the primary path (session handoffs route directly to `web-session-handoff`); active timer-loop thread(s) are steered with explicit `mode: "steer"` and handled-callback `t3_queue` hygiene drains verified stale/duplicate callbacks safely before `settle`.

## 4. First-Run Troubleshooting

- **`Missing .agent-harness.json`** (`MISSING_CONFIG`): preview an existing repository with `node bin/agent-overwatch.mjs adopt --repo . --cockpit t3` and add `--apply` to write, or scaffold a new one with `node bin/agent-overwatch.mjs init --repo . --cockpit t3`.
- **`Not a git repository`** (`NOT_GIT_REPO`): run `git init && node bin/agent-overwatch.mjs init --repo . --cockpit t3`, then re-run verification.
- **`rclone is not installed`** (`MISSING_RCLONE`): when the project uses Drive sync, install `rclone` and run `rclone config`; everything else works without it.
- **Command or flag typo:** the CLI prints `Did you mean ...?` on stderr and exits non-zero; run `node bin/agent-overwatch.mjs <command> --help` for focused options, examples, and exit codes.
- **Piped output:** piping help into a pager or `head` exits cleanly with code `0` and no `EPIPE` stack trace; add `--no-color` or set `NO_COLOR` for plain text.

## 5. Next Steps

- Upgrade an existing installation safely or manage non-T3 adapters/inbox watchdogs: see [`../reference/cli-tools.md`](../reference/cli-tools.md) and [`../how-to/rotate-sessions-safely.md`](../how-to/rotate-sessions-safely.md). Run `node scripts/agent/overwatch.mjs upgrade --repo . --apply --json` and confirm `upstreamShaParity.exact: true` and `manifestClean: true` for the `manifest-clean` verify tier when there are `0` conflicts and `100%` upstream SHA parity; conflicts still exit `2`.
- Configure `verifyHooks`, `privacyAllow`, `privacy.allowRules`/`privacy.ignorePathRegexes`, `audit.customChecks`/`audit.maxLivingDocBytes`/`audit.livingDocs`/`audit.defaultOnWiring`, `runtimeProof`, `requirements` paths, `hardcodeAudit`, or strict Diataxis enforcement: see [`../reference/configuration.md`](../reference/configuration.md). Generic `Skills` terminology and version-neutral `agent-harness` gates apply across active prompts and the seven progressive-disclosure skill bundles (`supervisor-workflows` primary path with semantic `references/`).
- Manage model tiers and quota locks with `node scripts/agent/overwatch.mjs models --repo . --lock-tier <tier> --dry-run --json`, `--provider-override <spec>`, and `--unlock`; verify the release metadata with `node scripts/verify-release.mjs --tag v1.4.0 --allow-untagged`, `node --test tests/v140-core.test.mjs tests/v140-templates-skills.test.mjs tests/v140-web-skills.test.mjs tests/v140-release.test.mjs`, `npm test`, `npm run audit:docs`, and `npm run pack:check`.
- Understand why the governance architecture separates two planes and uses 4-stage audits: see [`../explanation/multi-stage-audit-and-invariants.md`](../explanation/multi-stage-audit-and-invariants.md).
